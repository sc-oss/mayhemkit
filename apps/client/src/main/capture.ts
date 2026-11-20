import { desktopCapturer, screen } from 'electron'
import { spawnSync } from 'node:child_process'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface CapturedFrame {
  buffer: Buffer
  width: number
  height: number
}

const WINRECT_PS = [
  '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8',
  'Add-Type -Namespace Hexvv -Name Win -MemberDefinition @\'',
  '[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);',
  '[System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }',
  '\'@',
  'Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -match "League of Legends" } | ForEach-Object {',
  '  $r = New-Object Hexvv.Win+RECT',
  '  if ([Hexvv.Win]::GetWindowRect($_.MainWindowHandle, [ref]$r)) {',
  '    [pscustomobject]@{ Left=$r.Left; Top=$r.Top; Right=$r.Right; Bottom=$r.Bottom }',
  '  }',
  '} | ConvertTo-Json -Compress',
].join('\n')

/** 用 user32 GetWindowRect 拿游戏窗口矩形（比 screen 更准，供浮窗定位） */
export function gameWindowRect(): Rect | null {
  const now = Date.now()
  if (rectCache && now - rectCache.at < 8000) return rectCache.rect
  const rect = queryGameWindowRect()
  rectCache = { at: now, rect }
  return rect
}

/** 每次查都要跑 PowerShell，很重；缓存 8 秒。 */
let rectCache: { at: number; rect: Rect | null } | null = null

function queryGameWindowRect(): Rect | null {
  const out = (
    spawnSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', WINRECT_PS],
      { encoding: 'utf8', windowsHide: true, timeout: 5000 },
    ).stdout ?? ''
  ).trim()
  if (!out) return null
  try {
    const parsed = JSON.parse(out) as Record<string, unknown> | Record<string, unknown>[] | null
    const arr = Array.isArray(parsed) ? parsed : parsed ? [parsed] : []
    const w = arr[0]
    if (!w || typeof w !== 'object') return null
    const x = Number(w.Left)
    const y = Number(w.Top)
    const r = Number(w.Right)
    const b = Number(w.Bottom)
    if (![x, y, r, b].every(Number.isFinite)) return null
    return { x, y, width: r - x, height: b - y }
  } catch {
    return null
  }
}

/** 截屏（Electron desktopCapturer，多分辨率：返回真实尺寸，缩放交给识别层） */
export async function captureScreen(targetWidth = 1920, targetHeight = 1080): Promise<CapturedFrame | null> {
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: targetWidth, height: targetHeight },
    fetchWindowIcons: false,
  })
  const primary = screen.getPrimaryDisplay().id
  const src = sources.find((s) => s.display_id === String(primary)) ?? sources[0]
  if (!src) return null
  const img = src.thumbnail
  if (img.isEmpty()) return null
  return { buffer: img.toBitmap(), width: img.getSize().width, height: img.getSize().height }
}

/** 截屏并返回 PNG（供标定界面展示）。 */
export async function captureScreenPng(targetWidth = 1920, targetHeight = 1080): Promise<{ png: Buffer; width: number; height: number } | null> {
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: targetWidth, height: targetHeight },
    fetchWindowIcons: false,
  })
  const primary = screen.getPrimaryDisplay().id
  const src = sources.find((s) => s.display_id === String(primary)) ?? sources[0]
  if (!src) return null
  const img = src.thumbnail
  if (img.isEmpty()) return null
  return { png: img.toPNG(), width: img.getSize().width, height: img.getSize().height }
}
