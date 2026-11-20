import { app } from 'electron'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { Locale } from '@mayhemkit/shared'

export interface GateRegionPref {
  x: number
  y: number
  w: number
  h: number
}

export interface Prefs {
  language: 'auto' | Locale
  autoBorderless: boolean
  overlay: boolean
  sidePanel: boolean
  useDxgi: boolean
  apiBase: string
  licensePublicKey: string
  dataUrl: string
  gameDir: string | null
  /** 三张海克斯卡标题条的归一化区域（标定后写入，未标定为 null） */
  titleRegions: GateRegionPref[] | null
}

const defaults: Prefs = {
  language: 'auto',
  autoBorderless: true,
  overlay: true,
  sidePanel: true,
  useDxgi: true,
  apiBase: 'http://127.0.0.1:3000',
  licensePublicKey: '',
  dataUrl: 'http://127.0.0.1:3000',
  gameDir: null,
  titleRegions: null,
}

let cached: Prefs | null = null

function prefsFile(): string {
  return join(app.getPath('userData'), 'prefs.json')
}

export function loadPrefs(): Prefs {
  try {
    const raw = JSON.parse(readFileSync(prefsFile(), 'utf8')) as Partial<Prefs>
    return { ...defaults, ...raw }
  } catch {
    return { ...defaults }
  }
}

export function prefs(): Prefs {
  return (cached ??= loadPrefs())
}

export function setPrefs(patch: Partial<Prefs>): Prefs {
  const next = { ...prefs(), ...patch }
  cached = next
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    writeFileSync(prefsFile(), JSON.stringify(next, null, 2))
  } catch (e) {
    console.error('[prefs] save failed', e)
  }
  return next
}

/** 设备标识：安装时生成一次并持久化，用于单设备在线与授权绑定（不读硬件序列号） */
export function deviceId(): string {
  const file = join(app.getPath('userData'), 'device-id')
  try {
    const v = readFileSync(file, 'utf8').trim()
    if (v) return v
  } catch {
    /* 首次运行 */
  }
  const id = randomUUID()
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    writeFileSync(file, id)
  } catch {
    /* 忽略写失败，本次运行仍可用 */
  }
  return id
}
