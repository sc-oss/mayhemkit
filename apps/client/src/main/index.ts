import { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, screen, shell, type NativeImage } from 'electron'
import { join } from 'node:path'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dict, type Locale } from '@mayhemkit/shared'
import * as lcu from './lcu'
import * as data from './data'
import { captureScreen, captureScreenPng, gameWindowRect } from './capture'
import { createRecognizer, DEFAULT_TITLE_REGIONS, ensureOcr, type RecognitionResult } from './recognizer'
import * as account from './account'
import { deviceId, prefs, setPrefs } from './store'
import { closeOverlays, ensureOverlay, getLastOverlay, sendOverlay, showOverlay } from './overlay'
import type { HeroHex } from '@mayhemkit/tencent'

let mainWin: BrowserWindow | null = null
let tray: Tray | null = null
const recognizer = createRecognizer(() => data.augmentDict())

// ---------- 状态机 ----------

interface CardView {
  slot: number
  augmentId: number
  name: string
  rarity: string
  rank: number | null
  tier: string | null
  pick: number | null
  winRate: number | null
  games: number | null
  lowSample: boolean
  recommended: boolean
}

interface OverlayPayload {
  visible: boolean
  preview: boolean
  championId: number | null
  championName: string
  championStanding: { winRate: number; rank: number; total: number; tier: string } | null
  cards: CardView[]
  stage: number | null
}

interface Status {
  locale: Locale
  dataLoaded: boolean
  dataVersion: string
  lcuConnected: boolean
  lcuBlocked: boolean
  phase: string | null
  stage: string
  championId: number | null
  championName: string
  itemSetStatus: string | null
  account: account.AccountState
  recognizerReady: boolean
}

let status: Status = {
  locale: 'zh-CN',
  dataLoaded: false,
  dataVersion: '',
  lcuConnected: false,
  lcuBlocked: false,
  phase: null,
  stage: 'disconnected',
  championId: null,
  championName: '',
  itemSetStatus: null,
  account: account.getState(),
  recognizerReady: false,
}

let lastChampionId: number | null = null
let itemSetWritePending = false
/** 选人阶段锁定的英雄：对局中 2999 不可用时兜底显示浮窗（与配装去重变量分开）。 */
let pickedChampionId: number | null = null

function resolveLocale(clientLocale: string | null): Locale {
  const p = prefs().language
  if (p !== 'auto') return p
  return clientLocale?.toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN'
}

function buildStatus(partial?: Partial<Status>): Status {
  status = { ...status, account: account.getState(), ...partial }
  return status
}

function broadcast(): void {
  const s = buildStatus()
  if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('status:changed', s)
}

// ---------- 配装写入（官方出装） ----------

function demoItemSet(championId: number, championName: string): Record<string, unknown> {
  return {
    title: `hexvv · ${championName}`,
    type: 'custom',
    map: 'any',
    mode: 'any',
    priority: false,
    sortrank: 0,
    startedFrom: 'blank',
    associatedChampions: [championId],
    associatedMaps: [12],
    uid: `hexvv-${championId}`,
    blocks: [{ type: '核心装', items: [{ id: '3078', count: 1 }, { id: '3153', count: 1 }] }],
  }
}

function itemSetsFromHex(championId: number, championName: string, hex: HeroHex | null): Record<string, unknown>[] {
  if (!hex) return [demoItemSet(championId, championName)]
  const blocks: Array<Record<string, unknown>> = []
  const start = hex.builds.start[0]
  if (start?.items.length) blocks.push({ type: '出门装', items: start.items.map((id) => ({ id, count: 1 })) })
  const core = hex.builds.core[0]
  if (core?.items.length) blocks.push({ type: '核心装', items: core.items.map((id) => ({ id, count: 1 })) })
  const shoes = hex.builds.shoes[0]
  if (shoes?.item) blocks.push({ type: '鞋子', items: [{ id: shoes.item, count: 1 }] })
  const full = hex.builds.full[0]
  if (full?.items.length) blocks.push({ type: '完整装', items: full.items.map((id) => ({ id, count: 1 })) })
  if (!blocks.length) return [demoItemSet(championId, championName)]
  return [
    {
      title: `hexvv · ${championName}`,
      type: 'custom',
      map: 'any',
      mode: 'any',
      priority: false,
      sortrank: 0,
      startedFrom: 'blank',
      associatedChampions: [championId],
      associatedMaps: [12],
      uid: `hexvv-${championId}`,
      blocks,
    },
  ]
}

async function maybeWriteItemSets(auth: lcu.LcuAuth, championId: number): Promise<void> {
  if (itemSetWritePending || championId === lastChampionId) return
  itemSetWritePending = true
  try {
    const summonerId = await lcu.getCurrentSummonerId(auth)
    if (summonerId == null) {
      buildStatus({ itemSetStatus: '读不到当前召唤师' })
      return
    }
    const meta = data.championMeta(championId)
    const hex = await data.loadHeroHex(championId)
    const sets = itemSetsFromHex(championId, meta.name, hex)
    const r = await lcu.writeItemSets(auth, summonerId, sets)
    lastChampionId = championId
    buildStatus({ itemSetStatus: r.ok ? `已写入 ${r.written} 套（官方出装）` : '写入失败' })
  } finally {
    itemSetWritePending = false
  }
}

// ---------- 浮窗 ----------

function championStanding(id: number): OverlayPayload['championStanding'] {
  const s = data.standingOf(id)
  return s ? { winRate: s.winRate, rank: s.rank, total: s.total, tier: s.tier } : null
}

function cardView(championId: number, slot: number, augmentId: number, rank: number | null, tier: string | null, pick: number | null, recommended: boolean): CardView {
  const m = data.augmentMeta(augmentId)
  const wr = data.heroAugmentWinRate(championId, augmentId)
  return {
    slot,
    augmentId,
    name: m.name,
    rarity: m.rarity,
    rank,
    tier,
    pick,
    winRate: wr?.winRate ?? null,
    games: wr?.games ?? null,
    lowSample: wr?.lowSample ?? false,
    recommended,
  }
}

/** 由识别出的 3 个海克斯 id + 官方 hex + aramhex 胜率，按整体排名排序并标记推荐。 */
function buildCards(championId: number, hex: HeroHex | null, recognizedIds: number[]): CardView[] {
  if (recognizedIds.length > 0 && hex) {
    const byId = new Map(hex.augments.map((a) => [Number(a.id), a]))
    const rows = recognizedIds.map((id) => ({ id, a: byId.get(id) }))
    const ranked = rows
      .map((r) => ({ id: r.id, overallRank: r.a?.overallRank ?? 999 }))
      .sort((a, b) => a.overallRank - b.overallRank)
    return rows.map((r, i) => {
      const pos = ranked.findIndex((k) => k.id === r.id)
      return cardView(championId, i, r.id, r.a?.overallRank ?? null, r.a?.overallTier ?? r.a?.tier ?? null, r.a?.pick ?? null, pos === 0)
    })
  }
  if (hex) {
    return data.heroHexTopAugments(hex, 3).map((a, i) => cardView(championId, i, a.augmentId, a.overallRank, a.overallTier ?? a.tier, a.pick, i === 0))
  }
  return []
}

async function previewOverlay(): Promise<void> {
  const id = 1
  const meta = data.championMeta(id)
  const hex = await data.loadHeroHex(id)
  const payload: OverlayPayload = {
    visible: true,
    preview: true,
    championId: id,
    championName: meta.name,
    championStanding: championStanding(id),
    cards: buildCards(id, hex, []),
    stage: null,
  }
  sendOverlay(payload)
  showOverlay({ x: 200, y: 120, width: 900, height: 240 })
}

// ---------- LCU 轮询 ----------

/**
 * 浮窗位置：用标定区域算 3 张卡的水平跨度，把浮窗放在卡片标题条正上方。
 * 区域是相对整屏截图的归一化坐标，所以基准用主屏 bounds。
 */
function overlayBounds(): { x: number; y: number; width: number; height: number } {
  const regions = prefs().titleRegions ?? DEFAULT_TITLE_REGIONS
  const b = screen.getPrimaryDisplay().bounds
  // 用 3 个区域的中心点算列宽，窗口正好覆盖“中间列 + 左右各半列”，让 3 个条目对准 3 张卡
  const centers = regions.map((r) => r.x + r.w / 2)
  const first = centers[0] ?? 0.5
  const last = centers[centers.length - 1] ?? 0.5
  const colW = centers.length > 1 ? (last - first) / (centers.length - 1) : 0.2
  // 抬高：卡片顶端约在标题条上方 3 倍标题高度处，浮窗底边贴卡片顶端
  const minY = Math.min(...regions.map((r) => r.y))
  const titleH = Math.max(...regions.map((r) => r.h))
  const cardTop = Math.max(0.02, minY - titleH * 3)
  const height = 120
  // 宽度收窄 15%，仍以 3 张卡的中线居中
  const spanPx = (last - first + colW) * b.width
  const width = Math.max(320, Math.round(spanPx * 0.85))
  const cx = ((first + last) / 2) * b.width
  const x = Math.max(b.x, Math.round(b.x + cx - width / 2))
  // 浮窗底边贴卡片顶端，再上移 45px
  const y = Math.max(b.y, Math.round(b.y + cardTop * b.height - height - 45))
  return { x, y, width, height }
}

/** 对局内浮窗：截屏 → 识别 → 只在识别到 3 张卡时显示，否则隐藏。 */
async function pushOverlay(championId: number, championName: string): Promise<void> {
  const rect = gameWindowRect()
  const frame = await captureScreen()
  const res: RecognitionResult = await recognizer.recognize(
    frame ?? { buffer: Buffer.alloc(0), width: 0, height: 0 },
    rect,
    prefs().titleRegions ?? undefined,
  )
  if (res.augments.length === 0) {
    // 不在三选一（或识别不到卡片）：收起浮窗，避免残留“推荐”
    closeOverlays()
    return
  }
  const hex = await data.loadHeroHex(championId)
  const payload: OverlayPayload = {
    visible: true,
    preview: false,
    championId,
    championName,
    championStanding: championStanding(championId),
    cards: buildCards(championId, hex, res.augments.map((a) => a.augmentId)),
    stage: null,
  }
  sendOverlay(payload)
  showOverlay(overlayBounds())
}

/** 对局中但没识别出英雄：也显示一条，至少证明浮窗活着（便于排查）。 */
function pushPlainOverlay(text: string): void {
  const payload: OverlayPayload = {
    visible: true,
    preview: false,
    championId: null,
    championName: text,
    championStanding: null,
    cards: [],
    stage: null,
  }
  sendOverlay(payload)
  showOverlay(overlayBounds())
}

async function pollLcu(): Promise<void> {
  const p = prefs()
  const d = lcu.discover(p.gameDir)
  if (!d.auth) {
    // 没有 LCU 凭据（常见于权限不足）：仍用 Live Client Data API（2999）兜底对局内浮窗
    const liveName = await lcu.getLiveClientChampion()
    const liveId = liveName ? data.championIdByName(liveName) : null
    if (liveId) {
      const meta = data.championMeta(liveId)
      buildStatus({ lcuConnected: false, lcuBlocked: true, phase: 'InProgress', stage: 'in-game', championId: liveId, championName: meta.name })
      await pushOverlay(liveId, meta.name)
    } else {
      buildStatus({ lcuConnected: false, lcuBlocked: d.processCount > 0, phase: null, stage: 'disconnected', championId: null })
      closeOverlays()
    }
    broadcast()
    return
  }
  const phase = await lcu.getGameflowPhase(d.auth)
  if (phase === 'ChampSelect') {
    const championId = await lcu.getChampSelectChampion(d.auth)
    if (championId) pickedChampionId = championId
    const meta = championId ? data.championMeta(championId) : null
    buildStatus({ lcuConnected: true, lcuBlocked: false, phase, stage: 'champ-select', championId, championName: meta?.name ?? '' })
    if (championId && p.autoBorderless) {
      void maybeWriteItemSets(d.auth, championId)
      void lcu.setBorderless(d.auth)
    }
    broadcast()
  } else if (phase === 'InProgress') {
    // 对局中 champ-select session 已不存在，改用 Live Client Data API 取英雄
    let championId = await lcu.getChampSelectChampion(d.auth)
    if (!championId) {
      const liveName = await lcu.getLiveClientChampion()
      if (liveName) championId = data.championIdByName(liveName)
    }
    if (!championId) championId = pickedChampionId
    const meta = championId ? data.championMeta(championId) : null
    buildStatus({ lcuConnected: true, lcuBlocked: false, phase, stage: 'in-game', championId, championName: meta?.name ?? '' })
    if (championId) await pushOverlay(championId, meta?.name ?? '')
    else closeOverlays()
    broadcast()
  } else {
    // 阶段为 "None"/"GameStart"/null 等：再用 Live Client Data 兜底判断是否真在对局
    const liveName = await lcu.getLiveClientChampion()
    const liveId = liveName ? data.championIdByName(liveName) : null
    if (liveId) {
      const meta = data.championMeta(liveId)
      buildStatus({ lcuConnected: true, lcuBlocked: false, phase: 'InProgress', stage: 'in-game', championId: liveId, championName: meta.name })
      await pushOverlay(liveId, meta.name)
    } else {
      buildStatus({ lcuConnected: true, lcuBlocked: false, phase, stage: phase ?? 'idle' })
      closeOverlays()
    }
    broadcast()
  }
}

// ---------- 主窗口 / 托盘 ----------

/** 资源目录里的图标路径（dev / 打包后都能找到）。 */
function iconPath(name: string): string | null {
  const candidates = [
    join(process.cwd(), 'assets', name),
    join(process.cwd(), '../../assets', name),
    join(__dirname, '../../../../assets', name),
    join(process.resourcesPath ?? '', 'assets', name),
  ]
  return candidates.find((p) => existsSync(p)) ?? null
}

function loadIcon(name: string, size: number): NativeImage | null {
  const p = iconPath(name)
  if (!p) return null
  try {
    const img = nativeImage.createFromPath(p)
    return img.isEmpty() ? null : img.resize({ width: size, height: size })
  } catch {
    return null
  }
}

function trayIcon(): NativeImage {
  const real = loadIcon('icon-32.png', 16)
  if (real) return real
  // 兜底：纯色方块（图标文件缺失时）
  const size = 16
  const buf = Buffer.alloc(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    buf[i * 4] = 0x6c
    buf[i * 4 + 1] = 0x8c
    buf[i * 4 + 2] = 0xff
    buf[i * 4 + 3] = 0xff
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size })
}

function createMainWindow(): void {
  mainWin = new BrowserWindow({
    width: 420,
    height: 720,
    minWidth: 360,
    minHeight: 560,
    show: false,
    title: '海克斯大乱斗助手',
    backgroundColor: '#0e141b',
    autoHideMenuBar: true,
    icon: loadIcon('icon-256.png', 256) ?? trayIcon(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  mainWin.once('ready-to-show', () => mainWin?.show())
  mainWin.on('closed', () => {
    mainWin = null
  })
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) mainWin.loadURL(`${devUrl}#/`)
  else mainWin.loadFile(join(__dirname, '../renderer/index.html'), { hash: '/' })
}

function createTray(): void {
  tray = new Tray(trayIcon())
  tray.setToolTip('海克斯大乱斗助手')
  const menu = Menu.buildFromTemplate([
    { label: '打开', click: () => mainWin?.show() },
    { label: '预览浮窗', click: () => void previewOverlay() },
    { label: '退出', click: () => app.quit() },
  ])
  tray.setContextMenu(menu)
  tray.on('click', () => mainWin?.show())
}

// ---------- IPC ----------

function registerIpc(): void {
  ipcMain.handle('status:get', () => buildStatus())
  ipcMain.handle('prefs:get', () => prefs())
  ipcMain.handle('prefs:set', (_e, patch: Record<string, unknown>) => setPrefs(patch))
  ipcMain.handle('overlay:get', () => getLastOverlay())
  ipcMain.handle('account:register', (_e, name: string, password: string) => account.register(name, password))
  ipcMain.handle('account:login', (_e, name: string, password: string) => account.login(name, password))
  ipcMain.handle('account:reset', (_e, name: string, key: string, password: string) => account.reset(name, key, password))
  ipcMain.handle('account:redeem', (_e, code: string) => account.redeem(code))
  ipcMain.handle('account:logout', () => account.logout())
  ipcMain.handle('account:change-password', (_e, oldP: string, newP: string) => account.changePassword(oldP, newP))
  ipcMain.handle('account:delete', (_e, password: string) => account.deleteAccount(password))
  ipcMain.handle('account:refresh', () => account.refresh())
  ipcMain.handle('overlay:preview', () => previewOverlay())
  ipcMain.handle('game:fix-window-mode', async () => {
    const d = lcu.discover(prefs().gameDir)
    return d.auth ? lcu.setBorderless(d.auth) : false
  })
  ipcMain.handle('capture:manual', async () => {
    const frame = await captureScreen()
    const rect = gameWindowRect()
    return frame ? { width: frame.width, height: frame.height, rect } : null
  })
  ipcMain.handle('calibrate:capture', async () => {
    const r = await captureScreenPng()
    if (!r) return null
    return { dataUrl: `data:image/png;base64,${r.png.toString('base64')}`, width: r.width, height: r.height }
  })
  ipcMain.handle('recognize:debug', async () => {
    const rect = gameWindowRect()
    const frame = await captureScreen()
    if (!frame) return { ok: false, error: '截屏失败' }
    const regions = prefs().titleRegions ?? DEFAULT_TITLE_REGIONS
    const res = await recognizer.recognize(frame, rect, regions)
    const dir = join(app.getPath('userData'), 'debug')
    mkdirSync(dir, { recursive: true })
    const png = await captureScreenPng()
    if (png) writeFileSync(join(dir, 'frame.png'), png.png)
    const sharp = (await import('sharp')).default
    for (let i = 0; i < regions.length; i++) {
      const r = regions[i]!
      const left = Math.round(r.x * frame.width)
      const top = Math.round(r.y * frame.height)
      const w = Math.max(1, Math.round(r.w * frame.width))
      const h = Math.max(1, Math.round(r.h * frame.height))
      await sharp(frame.buffer, { raw: { width: frame.width, height: frame.height, channels: 4 } })
        .extract({ left, top, width: w, height: h })
        .png()
        .toFile(join(dir, `crop${i}.png`))
    }
    return { ok: true, dir, frameW: frame.width, frameH: frame.height, rect, regions, diagnostics: res.diagnostics, augments: res.augments }
  })
  ipcMain.handle('lcu:detect', () => {
    const d = lcu.discover(prefs().gameDir)
    return { authFound: !!d.auth, gameDir: d.gameDir, processCount: d.processCount, commandLineOk: d.commandLineOk }
  })
  ipcMain.handle('champion:detail', async (_e, championId: number) => {
    const id = Number(championId)
    if (!Number.isInteger(id) || id <= 0) return null
    const meta = data.championMeta(id)
    const hex = await data.loadHeroHex(id).catch(() => null)
    const builds = {
      start: hex?.builds.start[0]?.items ?? [],
      core: hex?.builds.core[0]?.items ?? [],
      shoes: hex?.builds.shoes[0]?.item ?? null,
      full: hex?.builds.full[0]?.items ?? [],
    }
    const items: Record<string, string> = {}
    const used = new Set<string>([...builds.start, ...builds.core, ...builds.full])
    if (builds.shoes) used.add(builds.shoes)
    for (const iid of used) {
      const n = data.itemName(iid)
      if (n) items[iid] = n
    }
    const skill = hex?.skills[0] ?? null
    const skills = skill ? { max: skill.max, sequence: skill.sequences[0]?.seq ?? [] } : null
    // 按稀有度分组，各取英雄胜率前 5
    const groups: Record<string, Array<{ id: number; name: string; winRate: number; games: number; lowSample: boolean }>> = {
      prismatic: [],
      gold: [],
      silver: [],
    }
    for (const entry of data.augmentDict()) {
      const am = data.augmentMeta(entry.id)
      const rarity = am.rarity
      if (rarity !== 'prismatic' && rarity !== 'gold' && rarity !== 'silver') continue
      const wr = data.heroAugmentWinRate(id, entry.id)
      // 过滤掉个位数样本，避免「1 局 100%」霸榜
      if (!wr || wr.games < 100) continue
      groups[rarity]!.push({ id: entry.id, name: am.name, winRate: wr.winRate, games: wr.games, lowSample: wr.lowSample })
    }
    for (const k of Object.keys(groups)) {
      groups[k] = groups[k]!.sort((a, b) => b.winRate - a.winRate).slice(0, 5)
    }
    return { championId: id, championName: meta.name, standing: championStanding(id), builds, skills, items, augments: groups }
  })
  ipcMain.handle('app:quit', () => app.quit())
  ipcMain.handle('app:open-logs', () => shell.openPath(app.getPath('userData')))
}

// ---------- 启动 ----------

app.whenReady().then(async () => {
  registerIpc()
  createMainWindow()
  createTray()

  void data.initData().then(() => {
    buildStatus({ dataLoaded: data.hasData(), dataVersion: data.dataVersion() })
    broadcast()
  })

  void data.initAramhex().then(() => broadcast())

  ensureOcr().then((ready) => {
    buildStatus({ recognizerReady: ready })
    broadcast()
  })

  void account.refresh().then(() => broadcast())

  const timer = setInterval(() => void pollLcu(), 1500)
  app.on('before-quit', () => clearInterval(timer))

  if (process.argv.includes('--smoke')) {
    setTimeout(() => {
      console.log('SMOKE_OK')
      app.quit()
    }, 1500)
  }
})

app.on('window-all-closed', () => {
  // 常驻托盘：不退出
})

app.on('activate', () => {
  if (!mainWin) createMainWindow()
  else mainWin.show()
})
