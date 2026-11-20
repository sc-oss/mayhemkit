import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { request as httpsRequest } from 'node:https'

export interface LcuAuth {
  port: number
  token: string
}

export interface LcuDiscovery {
  auth: LcuAuth | null
  gameDir: string | null
  processCount: number
  commandLineOk: boolean
}

export interface LcuResponse {
  status: number
  data: unknown
}

const PS_QUERY =
  "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; " +
  "Get-CimInstance Win32_Process -Filter \"Name='LeagueClientUx.exe' OR Name='LeagueClient.exe'\" | " +
  "Select-Object Name,ProcessId,ExecutablePath,CommandLine | ConvertTo-Json -Compress"

function runPs(script: string): string {
  const r = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
    { encoding: 'utf8', windowsHide: true, timeout: 8000 },
  )
  return (r.stdout ?? '').trim()
}

function parseToken(port: string, token: string): LcuAuth | null {
  const p = Number(port)
  if (!Number.isInteger(p) || p <= 0 || !token) return null
  return { port: p, token }
}

export function fromCommandLine(cl: string | undefined): LcuAuth | null {
  if (!cl) return null
  const port = /--app-port=(\d+)/.exec(cl)?.[1] ?? ''
  const token = /--remoting-auth-token=([^\s"]+)/.exec(cl)?.[1] ?? ''
  return parseToken(port, token)
}

export function fromLockfile(gameDir: string | null): LcuAuth | null {
  const bases = gameDir ? [join(gameDir, 'lockfile'), join(dirname(gameDir), 'lockfile')] : []
  for (const f of bases) {
    try {
      const parts = readFileSync(f, 'utf8').trim().split(':')
      // 形如 name:pid:port:password:protocol
      if (parts.length >= 4) return parseToken(parts[2] ?? '', parts[3] ?? '')
    } catch {
      /* 继续尝试 */
    }
  }
  return null
}

/** LCU 发现：进程命令行 → lockfile → 手动目录，逐级回退 */
export function discover(gameDirHint: string | null): LcuDiscovery {
  const now = Date.now()
  if (discoverCache && discoverCache.hint === gameDirHint && now - discoverCache.at < 15000) {
    return discoverCache.result
  }
  const result = doDiscover(gameDirHint)
  discoverCache = { at: now, hint: gameDirHint, result }
  return result
}

/** 进程查询要跑 PowerShell，很重；缓存 15 秒，避免每 1.5 秒都启一次。 */
let discoverCache: { at: number; hint: string | null; result: LcuDiscovery } | null = null

function doDiscover(gameDirHint: string | null): LcuDiscovery {
  const out = runPs(PS_QUERY)
  let processCount = 0
  let commandLineOk = false
  let auth: LcuAuth | null = null
  let gameDir: string | null = null
  if (out) {
    try {
      const parsed = JSON.parse(out) as Record<string, unknown> | Record<string, unknown>[] | null
      const arr = Array.isArray(parsed) ? parsed : parsed ? [parsed] : []
      for (const p of arr) {
        if (!p || typeof p !== 'object') continue
        processCount++
        const cl = typeof p.CommandLine === 'string' ? p.CommandLine : undefined
        if (cl) commandLineOk = true
        const a = fromCommandLine(cl)
        if (a && !auth) auth = a
        if (typeof p.ExecutablePath === 'string' && !gameDir) gameDir = dirname(p.ExecutablePath)
      }
    } catch {
      /* 忽略解析失败 */
    }
  }
  if (!auth) auth = fromLockfile(gameDirHint ?? gameDir)
  return { auth, gameDir, processCount, commandLineOk }
}

/** LCU 本地 HTTPS 调用（自签证书 + riot:token Basic 鉴权） */
export function lcuRequest(
  auth: LcuAuth,
  method: string,
  path: string,
  body?: unknown,
  timeoutMs = 2000,
): Promise<LcuResponse> {
  return new Promise((resolve) => {
    const payload = body === undefined ? null : Buffer.from(JSON.stringify(body), 'utf8')
    const req = httpsRequest(
      {
        host: '127.0.0.1',
        port: auth.port,
        path,
        method,
        rejectUnauthorized: false,
        timeout: timeoutMs,
        headers: {
          accept: 'application/json',
          ...(payload ? { 'content-type': 'application/json', 'content-length': payload.byteLength } : {}),
          authorization: `Basic ${Buffer.from(`riot:${auth.token}`).toString('base64')}`,
        },
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8')
          let data: unknown = raw
          try {
            data = JSON.parse(raw)
          } catch {
            /* 非 JSON 返回原文 */
          }
          resolve({ status: res.statusCode ?? 0, data })
        })
        res.on('error', () => resolve({ status: 0, data: null }))
      },
    )
    req.on('timeout', () => req.destroy())
    req.on('error', () => resolve({ status: 0, data: null }))
    req.end(payload ?? undefined)
  })
}

// ---------- 高层 LCU 操作 ----------

export async function getGameflowPhase(auth: LcuAuth): Promise<string | null> {
  const r = await lcuRequest(auth, 'GET', '/lol-gameflow/v1/gameflow-phase')
  return r.status < 400 && typeof r.data === 'string' ? r.data : null
}

export async function getCurrentSummonerId(auth: LcuAuth): Promise<number | null> {
  const r = await lcuRequest(auth, 'GET', '/lol-summoner/v1/current-summoner')
  const s = r.data as { summonerId?: number } | null
  return r.status < 400 && s && Number.isInteger(Number(s.summonerId)) ? Number(s.summonerId) : null
}

/** 选人阶段我锁定的英雄 id（未锁定则尝试 pick intent） */
export async function getChampSelectChampion(auth: LcuAuth): Promise<number | null> {
  const r = await lcuRequest(auth, 'GET', '/lol-champ-select/v1/session')
  const s = r.data as {
    localPlayerCellId?: number
    myTeam?: Array<{ cellId?: number; championId?: number; championPickIntent?: number }>
  } | null
  if (r.status >= 400 || !s || !Array.isArray(s.myTeam)) return null
  const me = s.myTeam.find((m) => m.cellId === s.localPlayerCellId)
  if (!me) return null
  const id = me.championId ?? me.championPickIntent
  return Number.isInteger(Number(id)) && Number(id) > 0 ? Number(id) : null
}

export async function getRegionLocale(auth: LcuAuth): Promise<string | null> {
  const r = await lcuRequest(auth, 'GET', '/riotclient/region-locale')
  const d = r.data as { locale?: string } | null
  return r.status < 400 && d && typeof d.locale === 'string' ? d.locale : null
}

/** 一键把游戏改成无边框（只 PATCH General.WindowMode，再保存并回读确认） */
export async function setBorderless(auth: LcuAuth): Promise<boolean> {
  const patch = await lcuRequest(auth, 'PATCH', '/lol-game-settings/v1/game-settings', { General: { WindowMode: 2 } })
  if (patch.status >= 300) return false
  const save = await lcuRequest(auth, 'POST', '/lol-game-settings/v1/save')
  return save.status < 300
}

/** 读取当前账号的装备方案，只替换 hexvv 自己写过的（uid 前缀），用户自己的不动 */
export async function writeItemSets(auth: LcuAuth, summonerId: number, sets: unknown[]): Promise<{ ok: boolean; written: number; removed: number }> {
  const path = `/lol-item-sets/v1/item-sets/${summonerId}/sets`
  const existing = await lcuRequest(auth, 'GET', path)
  if (existing.status >= 400) return { ok: false, written: 0, removed: 0 }
  const cur = (existing.data ?? {}) as { itemSets?: Array<{ uid?: string; title?: string }> }
  const keep = (Array.isArray(cur.itemSets) ? cur.itemSets : []).filter((s) => !(s.uid ?? '').startsWith('hexvv-'))
  const payload = { ...cur, accountId: summonerId, itemSets: [...sets, ...keep], timestamp: Date.now() }
  const put = await lcuRequest(auth, 'PUT', path, payload)
  return put.status >= 300
    ? { ok: false, written: 0, removed: 0 }
    : { ok: true, written: sets.length, removed: (cur.itemSets?.length ?? 0) - keep.length }
}

// ---------- Live Client Data API（对局内，端口 2999，无需鉴权） ----------

function liveRequest(path: string, timeoutMs = 1500): Promise<Record<string, any> | null> {
  return new Promise((resolve) => {
    const req = httpsRequest(
      { host: '127.0.0.1', port: 2999, path, method: 'GET', rejectUnauthorized: false, timeout: timeoutMs },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, any>)
          } catch {
            resolve(null)
          }
        })
        res.on('error', () => resolve(null))
      },
    )
    req.on('timeout', () => req.destroy())
    req.on('error', () => resolve(null))
    req.end()
  })
}

/** 对局进行中，从 Live Client Data API 取本地玩家英雄名（优先 rawChampionName 的英文 alias）。 */
export async function getLiveClientChampion(): Promise<string | null> {
  const data = await liveRequest('/liveclientdata/allgamedata')
  if (!data) return null
  const players = Array.isArray(data.allPlayers) ? (data.allPlayers as Array<Record<string, any>>) : []
  if (!players.length) return null
  const ap = data.activePlayer ?? {}
  const summoner = typeof ap.summonerName === 'string' ? ap.summonerName : null
  const riotId = typeof ap.riotId === 'string' ? ap.riotId : null
  const gameName = typeof ap.riotIdGameName === 'string' ? ap.riotIdGameName : null
  const me =
    players.find(
      (p) =>
        (summoner && p.summonerName === summoner) ||
        (riotId && p.riotId === riotId) ||
        (gameName && p.riotIdGameName === gameName),
    ) ?? players[0]
  if (!me) return null
  // rawChampionName 形如 game_character_displayname_Heimerdinger，后缀是稳定的英文 alias
  const raw = typeof me.rawChampionName === 'string' ? me.rawChampionName : ''
  const alias = raw.replace(/^game_character_displayname_/, '')
  if (alias) return alias
  return typeof me.championName === 'string' && me.championName ? me.championName : null
}
