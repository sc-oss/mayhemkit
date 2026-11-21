import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AramhexDataset, AugmentMeta, ChampionMeta, ChampionStanding, Tier } from '@mayhemkit/shared'
import { TIER_BREAKS } from '@mayhemkit/shared'
import {
  fetchAugmentRank,
  fetchHeroHex,
  fetchHeroList,
  fetchItems,
  fetchKiwiAugments,
  fetchLatestHeroRank,
  toAugmentMeta,
  toChampionMeta,
  type HeroHex,
  type OfficialDataset,
} from '@mayhemkit/tencent'

let dataset: OfficialDataset | null = null
let aramhex: AramhexDataset | null = null
const heroHexCache = new Map<number, HeroHex>()

function cacheFile(): string {
  return join(app.getPath('userData'), 'official-data.json')
}

function loadFromCache(): OfficialDataset | null {
  try {
    const j = JSON.parse(readFileSync(cacheFile(), 'utf8')) as OfficialDataset
    return j && j.heroes && j.augments ? j : null
  } catch {
    return null
  }
}

function saveToCache(d: OfficialDataset): void {
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    writeFileSync(cacheFile(), JSON.stringify(d))
  } catch {
    /* 忽略写失败 */
  }
}

/** 读仓库里的官方数据包（scripts/fetch-official-data.mts 生成，优先使用）。 */
function loadBundled(): OfficialDataset | null {
  const candidates = [
    process.env.HEXVV_OFFICIAL_PATH,
    join(process.cwd(), 'data/bundle/official-data.json'),
    join(process.cwd(), '../../data/bundle/official-data.json'),
    join(__dirname, '../../../data/bundle/official-data.json'),
  ].filter(Boolean) as string[]
  for (const p of candidates) {
    try {
      const j = JSON.parse(readFileSync(p, 'utf8')) as OfficialDataset
      if (j && j.heroes && j.augments) return j
    } catch {
      /* 尝试下一个 */
    }
  }
  return null
}

/** 拉取官方数据（数据包 > 本地缓存 > 联网），失败保持空（走 mock 兜底）。 */
export async function initData(): Promise<void> {
  if (dataset) return
  // 1) 仓库数据包：脚本刷新过就是最新的，优先用并同步到缓存
  const bundled = loadBundled()
  if (bundled) {
    dataset = bundled
    saveToCache(bundled)
    return
  }
  // 2) 本地缓存
  const cached = loadFromCache()
  if (cached) {
    dataset = cached
    return
  }
  // 3) 联网
  try {
    const [heroes, augments, items, heroRank, augmentRank] = await Promise.all([
      fetchHeroList(),
      fetchKiwiAugments(),
      fetchItems(),
      fetchLatestHeroRank(),
      fetchAugmentRank(),
    ])
    dataset = {
      gameVersion: '',
      dataDate: heroRank.date || augmentRank.date,
      heroes,
      augments,
      items,
      heroRank: heroRank.entries,
      augmentRank: augmentRank.entries,
    }
    saveToCache(dataset)
  } catch {
    dataset = null
  }
}

export function hasData(): boolean {
  return dataset !== null
}

// ---------- aramhex-data（英雄 × 海克斯胜率，CC BY-NC 4.0） ----------

function aramhexCandidates(): string[] {
  return [
    process.env.HEXVV_ARAMHEX_PATH,
    join(process.cwd(), 'data/bundle/aramhex.json'),
    // dev 模式 cwd 是 apps/client，bundle 在仓库根 data/ 下
    join(process.cwd(), '../../data/bundle/aramhex.json'),
    // 打包后 __dirname 是 apps/client/out/main
    join(__dirname, '../../../data/bundle/aramhex.json'),
    join(app.getPath('userData'), 'aramhex.json'),
  ].filter(Boolean) as string[]
}

/** 加载 aramhex 数据（优先本地文件，不联网）。 */
export async function initAramhex(): Promise<void> {
  if (aramhex) return
  for (const p of aramhexCandidates()) {
    try {
      const j = JSON.parse(readFileSync(p, 'utf8')) as AramhexDataset
      if (j && j.heroAugments) {
        aramhex = j
        return
      }
    } catch {
      /* 尝试下一个 */
    }
  }
  aramhex = null
}

export function hasAramhex(): boolean {
  return aramhex !== null
}

export function aramhexPatch(): string {
  return aramhex?.patch ?? ''
}

/** 某英雄选某海克斯的真实胜率（来自 aramhex-data）。 */
export function heroAugmentWinRate(
  championId: number,
  augmentId: number,
): { winRate: number; games: number; lowSample: boolean } | null {
  const row = aramhex?.heroAugments[String(championId)]?.[String(augmentId)]
  return row ? { winRate: row.winRate, games: row.games, lowSample: row.lowSample } : null
}

export function dataVersion(): string {
  return dataset?.dataDate ?? ''
}

export function championMeta(id: number): ChampionMeta {
  const h = dataset?.heroes[String(id)]
  if (h) return toChampionMeta(h)
  return { id, name: `英雄 ${id}`, nameEn: `Champion ${id}`, alias: `champion-${id}`, title: '', titleEn: '', roles: [], iconUrl: `color:${id}` }
}

/** 按英雄名（中文名 / 英文 alias / 称号 nick，忽略大小写）反查 champion id。 */
export function championIdByName(name: string): number | null {
  if (!dataset || !name) return null
  const n = name.trim().toLowerCase()
  for (const h of Object.values(dataset.heroes)) {
    if (h.name.toLowerCase() === n || h.alias.toLowerCase() === n || h.nick.toLowerCase() === n) {
      return Number(h.id)
    }
  }
  return null
}

export function augmentMeta(id: number): AugmentMeta {
  const a = dataset?.augments[String(id)]
  if (a) return toAugmentMeta(a)
  const rarities = ['gold', 'silver', 'prismatic'] as const
  return { id, name: `海克斯 ${id}`, nameEn: `Augment ${id}`, rarity: rarities[(id - 1) % 3] ?? 'gold', iconUrl: `color:${id}` }
}

/** OCR 匹配用的海克斯字典（id + 中英文名）。 */
export function augmentDict(): Array<{ id: number; name: string; nameEn: string }> {
  if (!dataset) return []
  return Object.values(dataset.augments).map((a) => ({ id: Number(a.id), name: a.name, nameEn: a.en }))
}

/** 物品 id → 名称（找不到返回 null）。 */
export function itemName(id: string): string | null {
  const it = dataset?.items?.[id]
  return it ? it.name : null
}

/** 由“排名优于比例”映射强度分级（与 shared.TIER_BREAKS 同源）。 */
export function tierFromBetterFrac(better: number): Tier {
  for (const [cut, t] of TIER_BREAKS) if (better >= cut) return t
  return 'D'
}

/** 英雄整体战力（腾讯英雄榜：官方 win/rank/pick）。 */
export function standingOf(id: number): ChampionStanding | null {
  if (!dataset) return null
  const r = dataset.heroRank[String(id)]
  if (!r) return null
  const total = Object.keys(dataset.heroRank).length
  const rank = r.rank ?? total
  const better = total > 1 ? 1 - (rank - 1) / (total - 1) : 1
  return {
    winRate: r.win ?? 0,
    rank,
    total,
    tier: tierFromBetterFrac(better),
    games: 0,
    pickRate: r.pick ?? null,
  }
}

/** 按需拉取单英雄的 hex（海克斯推荐 + 官方出装/加点），带内存缓存。 */
export async function loadHeroHex(championId: number): Promise<HeroHex | null> {
  const cached = heroHexCache.get(championId)
  if (cached) return cached
  try {
    const hex = await fetchHeroHex(String(championId))
    heroHexCache.set(championId, hex)
    return hex
  } catch {
    return null
  }
}

export interface AugmentRecommendation {
  augmentId: number
  rank: number | null
  tier: string | null
  pick: number | null
  overallRank: number | null
  overallTier: string | null
}

/** 该英雄的海克斯推荐（腾讯官方：按整体排名取前 limit 个）。 */
export function heroHexTopAugments(hex: HeroHex, limit = 3): AugmentRecommendation[] {
  const augs = hex.augments
    .filter((a) => a.overallRank != null)
    .sort((a, b) => (a.overallRank ?? 999) - (b.overallRank ?? 999))
    .slice(0, limit)
  return augs.map((a) => ({
    augmentId: Number(a.id),
    rank: a.rank,
    tier: a.tier,
    pick: a.pick,
    overallRank: a.overallRank,
    overallTier: a.overallTier,
  }))
}
