import { buildSnapshot, generateMockGames } from '@mayhemkit/stats'
import type { AramhexDataset, AugmentMeta, ChampionMeta, Rarity } from '@mayhemkit/shared'
import {
  fetchAugmentRank,
  fetchHeroList,
  fetchItems,
  fetchKiwiAugments,
  fetchLatestHeroRank,
  toAugmentMeta,
  toChampionMeta,
} from '@mayhemkit/tencent'
import type {
  AugmentRankEntry,
  HeroRankEntry,
  TencentItem,
} from '@mayhemkit/tencent'
import { getAramhexDataset } from './aramhex'

export interface SiteData {
  gameVersion: string
  /** dtstatdate，如 "20261116" */
  dataDate: string
  /** 按 heroRank.rank 升序（名次小的在前） */
  heroes: ChampionMeta[]
  /** 按 augmentRank.winRank 升序 */
  augments: AugmentMeta[]
  items: TencentItem[]
  /** key=champion id（number） */
  heroRank: Record<number, HeroRankEntry>
  augmentRank: Record<number, AugmentRankEntry>
  /** aramhex-data 英雄×海克斯胜率（可能为 null） */
  aramhex: AramhexDataset | null
}

const GAME_VERSION = '25.24.1'
const RARITY_CYCLE: Rarity[] = ['gold', 'silver', 'prismatic']

function rarityFor(id: number): Rarity {
  return RARITY_CYCLE[(id - 1) % RARITY_CYCLE.length]
}

let cached: SiteData | null = null
let pending: Promise<SiteData> | null = null

/**
 * 构建/预渲染期生成一次站点数据并缓存：优先拉取腾讯官方数据，
 * 任何一步失败都回退到 mock 路径，保证页面不崩、构建不失败。
 */
export function getSiteData(): Promise<SiteData> {
  if (cached) return Promise.resolve(cached)
  if (!pending) {
    pending = buildSiteData()
      .then((data) => {
        cached = data
        return data
      })
      .finally(() => {
        pending = null
      })
  }
  return pending
}

async function buildSiteData(): Promise<SiteData> {
  try {
    const [heroesMap, augmentsMap, itemsMap, heroRankRes, augmentRankRes] =
      await Promise.all([
        fetchHeroList(),
        fetchKiwiAugments(),
        fetchItems(),
        fetchLatestHeroRank(),
        fetchAugmentRank(),
      ])

    const heroRank: Record<number, HeroRankEntry> = {}
    for (const [hid, entry] of Object.entries(heroRankRes.entries)) {
      const id = Number(hid)
      if (Number.isInteger(id)) heroRank[id] = entry
    }

    const augmentRank: Record<number, AugmentRankEntry> = {}
    for (const [aid, entry] of Object.entries(augmentRankRes.entries)) {
      const id = Number(aid)
      if (Number.isInteger(id)) augmentRank[id] = entry
    }

    const heroes = Object.values(heroesMap)
      .map(toChampionMeta)
      .sort(
        (a, b) =>
          (heroRank[a.id]?.rank ?? Number.MAX_SAFE_INTEGER) -
          (heroRank[b.id]?.rank ?? Number.MAX_SAFE_INTEGER),
      )

    const augments = Object.values(augmentsMap)
      .map(toAugmentMeta)
      .sort(
        (a, b) =>
          (augmentRank[a.id]?.winRank ?? Number.MAX_SAFE_INTEGER) -
          (augmentRank[b.id]?.winRank ?? Number.MAX_SAFE_INTEGER),
      )

    const aramhex = await getAramhexDataset().catch(() => null)

    return {
      gameVersion: GAME_VERSION,
      dataDate: heroRankRes.date || augmentRankRes.date || '',
      heroes,
      augments,
      items: Object.values(itemsMap),
      heroRank,
      augmentRank,
      aramhex,
    }
  } catch (err) {
    console.warn('[site-data] 腾讯官方数据拉取失败，回退 mock：', err)
    return buildMockSiteData()
  }
}

function buildMockSiteData(): SiteData {
  const raw = generateMockGames({
    championCount: 24,
    augmentCount: 40,
    gamesPerChampion: 3000,
    seed: 7,
  })

  const generatedAt = new Date().toISOString()
  const snapshot = buildSnapshot(raw, {
    gameVersion: GAME_VERSION,
    dataDate: generatedAt.slice(0, 10).replace(/-/g, ''),
    generatedAt,
  })

  const heroes: ChampionMeta[] = Object.values(snapshot.champions)
    .map((c) => ({
      id: c.championId,
      name: `英雄 ${c.championId}`,
      nameEn: `Champion ${c.championId}`,
      alias: '',
      title: '',
      titleEn: '',
      roles: [],
      iconUrl: '',
    }))
    .sort(
      (a, b) =>
        (snapshot.champions[a.id]?.standing.rank ?? Number.MAX_SAFE_INTEGER) -
        (snapshot.champions[b.id]?.standing.rank ?? Number.MAX_SAFE_INTEGER),
    )

  const heroRank: Record<number, HeroRankEntry> = {}
  for (const c of Object.values(snapshot.champions)) {
    const topAugments = Object.entries(c.aggregate)
      .sort((x, y) => y[1].winRate - x[1].winRate)
      .slice(0, 3)
      .map(([aid]) => aid)
    heroRank[c.championId] = {
      rank: c.standing.rank,
      rankChange: '',
      win: c.standing.winRate,
      pick: c.standing.pickRate ?? 0,
      topAugments,
    }
  }

  // 海克斯全局统计，用于 mock 的 winRank 排序。
  const acc = new Map<number, { weighted: number; games: number }>()
  for (const c of Object.values(snapshot.champions)) {
    for (const [aid, row] of Object.entries(c.aggregate)) {
      const id = Number(aid)
      const cur = acc.get(id) ?? { weighted: 0, games: 0 }
      cur.weighted += row.winRate * row.games
      cur.games += row.games
      acc.set(id, cur)
    }
  }
  const global = [...acc.entries()]
    .map(([id, s]) => ({ id, win: s.games > 0 ? s.weighted / s.games : 0 }))
    .sort((a, b) => b.win - a.win)

  const augments: AugmentMeta[] = []
  const augmentRank: Record<number, AugmentRankEntry> = {}
  global.forEach((e, i) => {
    augments.push({
      id: e.id,
      name: `海克斯 ${e.id}`,
      nameEn: `Augment ${e.id}`,
      rarity: rarityFor(e.id),
      iconUrl: '',
    })
    augmentRank[e.id] = {
      pick: 0,
      pickRank: i + 1,
      win: e.win,
      winRank: i + 1,
      heroes: [],
    }
  })

  return {
    gameVersion: GAME_VERSION,
    dataDate: generatedAt.slice(0, 10).replace(/-/g, ''),
    heroes,
    augments,
    items: [],
    heroRank,
    augmentRank,
    aramhex: null,
  }
}
