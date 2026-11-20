import { TIER_BREAKS } from '@mayhemkit/shared'
import type { Rarity, Tier } from '@mayhemkit/shared'
import type { SiteData } from '~/server/utils/data'

export interface RankedHero {
  championId: number
  rank: number | null
  win: number | null
  pick: number | null
  topAugments: string[]
}

export interface RankedAugment {
  augmentId: number
  win: number | null
  pick: number | null
  winRank: number | null
  pickRank: number | null
  heroes: string[]
}

export interface HeroAugmentRef {
  augmentId: number
  name: string
  rarity: Rarity
}

export interface AugmentHeroRef {
  championId: number
  name: string
}

export function indexById<T extends { id: number }>(list: T[]): Map<number, T> {
  return new Map(list.map((x) => [x.id, x]))
}

// 与 @mayhemkit/stats 的 tierFromBetterFrac 同源，但避免把 node:* 依赖引入客户端 bundle。
// 按「优于比例」映射 S/A/B/C/D，其余为 D。
export function tierFor(better: number): Tier {
  for (const [cut, t] of TIER_BREAKS) {
    if (better >= cut) return t
  }
  return 'D'
}

/** 名次 → 优于比例（1-based rank，1=最强）；无有效名次时返回空 tier。 */
export function tierForRank(rank: number | null, total: number): Tier {
  if (rank == null || rank <= 0 || total <= 1) return ''
  return tierFor(1 - (rank - 1) / (total - 1))
}

/** 英雄按 heroRank.rank 升序（名次小的在前，无排名的排最后）。 */
export function rankedHeroes(site: SiteData): RankedHero[] {
  return Object.entries(site.heroRank)
    .map(([idStr, entry]) => ({
      championId: Number(idStr),
      rank: entry.rank,
      win: entry.win,
      pick: entry.pick,
      topAugments: entry.topAugments,
    }))
    .sort(
      (a, b) =>
        (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER),
    )
}

/** 海克斯按 augmentRank.winRank 升序（无排名的排最后）。 */
export function rankedAugments(site: SiteData): RankedAugment[] {
  return Object.entries(site.augmentRank)
    .map(([idStr, entry]) => ({
      augmentId: Number(idStr),
      win: entry.win,
      pick: entry.pick,
      winRank: entry.winRank,
      pickRank: entry.pickRank,
      heroes: entry.heroes,
    }))
    .sort(
      (a, b) =>
        (a.winRank ?? Number.MAX_SAFE_INTEGER) -
        (b.winRank ?? Number.MAX_SAFE_INTEGER),
    )
}

/** 某英雄的推荐海克斯：heroRank.topAugments → 名字 + 稀有度。 */
export function heroAugmentList(
  site: SiteData,
  championId: number,
): HeroAugmentRef[] {
  const entry = site.heroRank[championId]
  if (!entry) return []
  const byId = indexById(site.augments)
  return entry.topAugments.map((aidStr) => {
    const id = Number(aidStr)
    const meta = byId.get(id)
    return {
      augmentId: id,
      name: meta?.name ?? `#${aidStr}`,
      rarity: meta?.rarity ?? 'unknown',
    }
  })
}

/** 某海克斯的常用英雄：augmentRank.heroes → 名字。 */
export function bestHeroesForAugment(
  site: SiteData,
  augmentId: number,
): AugmentHeroRef[] {
  const entry = site.augmentRank[augmentId]
  if (!entry) return []
  const byId = indexById(site.heroes)
  return entry.heroes.map((hidStr) => {
    const id = Number(hidStr)
    return { championId: id, name: byId.get(id)?.name ?? `#${hidStr}` }
  })
}

export interface HeroAugmentWinRate {
  augmentId: number
  name: string
  rarity: Rarity
  winRate: number
  games: number
  lowSample: boolean
}

/** 某英雄选各海克斯的真实胜率（aramhex-data），按胜率降序。 */
export function heroAugmentWinRates(
  site: SiteData,
  championId: number,
): HeroAugmentWinRate[] {
  const rows = site.aramhex?.heroAugments[String(championId)]
  if (!rows) return []
  const byId = indexById(site.augments)
  return Object.entries(rows)
    .map(([aidStr, row]) => {
      const id = Number(aidStr)
      const meta = byId.get(id)
      return {
        augmentId: id,
        name: meta?.name ?? `#${aidStr}`,
        rarity: meta?.rarity ?? 'unknown',
        winRate: row.winRate,
        games: row.games,
        lowSample: row.lowSample,
      }
    })
    .sort((a, b) => b.winRate - a.winRate)
}
