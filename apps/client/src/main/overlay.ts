import { BrowserWindow, type BrowserWindowConstructorOptions } from 'electron'
import { join } from 'node:path'

let overlayWin: BrowserWindow | null = null
let sideWin: BrowserWindow | null = null

/** 最近一次浮窗数据：窗口刚创建时页面还没订阅，先缓存，等它加载完再拉。 */
let lastPayload: unknown = null

const devUrl = process.env['ELECTRON_RENDERER_URL']

function overlayOptions(): BrowserWindowConstructorOptions {
  return {
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    fullscreenable: false,
    focusable: false,
    hasShadow: false,
    alwaysOnTop: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  }
}

function loadRoute(win: BrowserWindow, route: string): void {
  if (devUrl) win.loadURL(`${devUrl}#${route}`)
  else win.loadFile(join(__dirname, '../renderer/index.html'), { hash: route })
}

export function ensureOverlay(): BrowserWindow {
  if (overlayWin && !overlayWin.isDestroyed()) return overlayWin
  overlayWin = new BrowserWindow(overlayOptions())
  overlayWin.setAlwaysOnTop(true, 'screen-saver')
  overlayWin.setIgnoreMouseEvents(true)
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  overlayWin.on('closed', () => {
    overlayWin = null
  })
  loadRoute(overlayWin, '/overlay')
  return overlayWin
}

export function ensureSide(): BrowserWindow {
  if (sideWin && !sideWin.isDestroyed()) return sideWin
  sideWin = new BrowserWindow(overlayOptions())
  sideWin.setAlwaysOnTop(true, 'screen-saver')
  sideWin.setIgnoreMouseEvents(true)
  sideWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  sideWin.on('closed', () => {
    sideWin = null
  })
  loadRoute(sideWin, '/side')
  return sideWin
}

export function sendOverlay(payload: unknown): void {
  lastPayload = payload
  const w = ensureOverlay()
  if (!w.isDestroyed()) w.webContents.send('overlay:changed', payload)
}

/** 浮窗页面加载后主动拉取最近一次数据（解决首帧丢消息）。 */
export function getLastOverlay(): unknown {
  return lastPayload
}

export function sendSide(payload: unknown): void {
  const w = ensureSide()
  if (!w.isDestroyed()) w.webContents.send('overlay:changed', payload)
}

export function showOverlay(bounds: { x: number; y: number; width: number; height: number }): void {
  const w = ensureOverlay()
  w.setBounds(bounds)
  if (!w.isVisible()) w.showInactive()
}

export function showSide(bounds: { x: number; y: number; width: number; height: number }): void {
  const w = ensureSide()
  w.setBounds(bounds)
  if (!w.isVisible()) w.showInactive()
}

export function closeOverlays(): void {
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.hide()
  if (sideWin && !sideWin.isDestroyed()) sideWin.hide()
}
