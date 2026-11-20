import { app } from 'electron'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { verifyLicense, type LicenseClaims, type Plan } from '@mayhemkit/account'
import { deviceId, prefs } from './store'

interface AuthFile {
  token: string | null
  license: string | null
  name: string
  clockOffset: number
}

export interface AccountState {
  signedIn: boolean
  name: string
  plan: Plan | 'none'
  expiresAt: number | null
  entitled: boolean
  offline: boolean
  reason: string | null
}

let state: AuthFile = { token: null, license: null, name: '', clockOffset: 0 }
let loaded = false
let offline = false

function authFile(): string {
  return join(app.getPath('userData'), 'auth.json')
}

function load(): void {
  if (loaded) return
  loaded = true
  try {
    state = { ...state, ...(JSON.parse(readFileSync(authFile(), 'utf8')) as Partial<AuthFile>) }
  } catch {
    /* 首次运行 */
  }
}

function save(): void {
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    writeFileSync(authFile(), JSON.stringify(state))
  } catch {
    /* 忽略写失败 */
  }
}

/** 服务器时间（本地时间 + 最近一次同步到的时差），防改系统表 */
function serverNow(): number {
  load()
  return Date.now() + state.clockOffset
}

interface ApiResult {
  status: number
  body: Record<string, unknown> | null
  serverTime: number
}

async function request(path: string, method = 'GET', body?: unknown, auth = false): Promise<ApiResult> {
  load()
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-hexvv-device': deviceId() }
  if (auth && state.token) headers.authorization = `Bearer ${state.token}`
  let res: Response
  try {
    res = await fetch(prefs().apiBase + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    return { status: 0, body: null, serverTime: NaN }
  }
  const serverTime = Date.parse(res.headers.get('date') ?? '')
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
  return { status: res.status, body: data, serverTime }
}

function applyServerTime(serverTime: number): void {
  if (Number.isFinite(serverTime)) state.clockOffset = serverTime - Date.now()
}

function applyAccount(body: Record<string, unknown> | null): void {
  const account = (body?.account ?? {}) as { name?: string; plan?: Plan }
  state.name = account.name ?? ''
  state.license = (body?.license as string | null) ?? null
  save()
}

export function verify(): { ok: boolean; payload: LicenseClaims | null; reason: string | null } {
  load()
  if (!state.license) return { ok: false, payload: null, reason: 'missing' }
  const pub = prefs().licensePublicKey
  if (!pub) return { ok: false, payload: null, reason: 'no-public-key' }
  const r = verifyLicense(state.license, pub, deviceId(), serverNow())
  return r.ok ? { ok: true, payload: r.payload, reason: null } : { ok: false, payload: null, reason: r.reason }
}

export function getState(): AccountState {
  load()
  const v = verify()
  const payload = v.payload
  return {
    signedIn: !!state.token,
    name: payload?.name ?? state.name,
    plan: payload?.plan ?? 'none',
    expiresAt: payload?.expiresAt ?? null,
    entitled: v.ok,
    offline,
    reason: state.token ? (v.ok ? null : v.reason) : 'missing',
  }
}

export async function refresh(): Promise<void> {
  load()
  if (!state.token) return
  const r = await request('/account/me', 'GET', undefined, true)
  if (r.status === 200 && r.body) {
    offline = false
    applyServerTime(r.serverTime)
    applyAccount(r.body)
  } else if (r.status === 401 || r.status === 403) {
    state.token = null
    state.license = null
    save()
  } else if (r.status === 0) {
    offline = true
  }
}

export async function register(name: string, password: string): Promise<{ ok: boolean; error?: string; recoveryKey?: string }> {
  const r = await request('/account/register', 'POST', { name, password, deviceId: deviceId() })
  if (r.status === 201 && r.body) {
    state.token = (r.body.token as string) ?? null
    applyServerTime(r.serverTime)
    applyAccount(r.body)
    save()
    return { ok: true, recoveryKey: (r.body.recoveryKey as string) ?? '' }
  }
  return { ok: false, error: (r.body?.error as string) ?? 'register failed' }
}

export async function login(name: string, password: string): Promise<{ ok: boolean; error?: string }> {
  const r = await request('/account/login', 'POST', { name, password, deviceId: deviceId() })
  if (r.status === 200 && r.body) {
    state.token = (r.body.token as string) ?? null
    applyServerTime(r.serverTime)
    applyAccount(r.body)
    save()
    return { ok: true }
  }
  return { ok: false, error: (r.body?.error as string) ?? 'login failed' }
}

export async function reset(name: string, recoveryKey: string, password: string): Promise<{ ok: boolean; error?: string }> {
  const r = await request('/account/reset', 'POST', { name, recoveryKey, password, deviceId: deviceId() })
  if (r.status === 200 && r.body) {
    state.token = (r.body.token as string) ?? null
    applyServerTime(r.serverTime)
    applyAccount(r.body)
    save()
    return { ok: true }
  }
  return { ok: false, error: (r.body?.error as string) ?? 'reset failed' }
}

export async function redeem(code: string): Promise<{ ok: boolean; error?: string }> {
  const r = await request('/account/redeem', 'POST', { code }, true)
  if (r.status === 200 && r.body) {
    applyServerTime(r.serverTime)
    applyAccount(r.body)
    save()
    return { ok: true }
  }
  return { ok: false, error: (r.body?.error as string) ?? 'redeem failed' }
}

export async function logout(): Promise<void> {
  await request('/account/logout', 'POST', undefined, true)
  state.token = null
  state.license = null
  save()
}

export async function changePassword(oldPassword: string, newPassword: string): Promise<{ ok: boolean; error?: string }> {
  const r = await request('/account/password', 'POST', { oldPassword, newPassword }, true)
  return r.status === 200 ? { ok: true } : { ok: false, error: (r.body?.error as string) ?? 'failed' }
}

export async function deleteAccount(password: string): Promise<{ ok: boolean; error?: string }> {
  const r = await request('/account/delete', 'POST', { password }, true)
  if (r.status === 200) {
    state.token = null
    state.license = null
    save()
    return { ok: true }
  }
  return { ok: false, error: (r.body?.error as string) ?? 'failed' }
}
