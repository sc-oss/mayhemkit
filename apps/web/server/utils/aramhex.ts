import type { AramhexDataset } from '@mayhemkit/shared'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** aramhex-data（czgreat/aramhex-data，CC BY-NC 4.0）加载器。 */
const BASE = 'https://raw.githubusercontent.com/czgreat/aramhex-data/main/patches'

let cached: AramhexDataset | null | undefined

/** 优先读本地 bundle（data/bundle/aramhex.json），否则联网拉取；失败返回 null。 */
export async function getAramhexDataset(patch = '16.23'): Promise<AramhexDataset | null> {
  if (cached !== undefined) return cached
  const local = loadLocal()
  if (local) {
    cached = local
    return local
  }
  const fetched = await fetchRemote(patch).catch(() => null)
  cached = fetched
  return fetched
}

function loadLocal(): AramhexDataset | null {
  const candidates = [
    process.env.MAYHEMKIT_ARAMHEX_PATH,
    join(process.cwd(), 'data/bundle/aramhex.json'),
    join(process.cwd(), '../../data/bundle/aramhex.json'),
  ].filter(Boolean) as string[]
  for (const p of candidates) {
    try {
      if (!existsSync(p)) continue
      const j = JSON.parse(readFileSync(p, 'utf8')) as AramhexDataset
      if (j && j.heroAugments) return j
    } catch {
      /* 尝试下一个 */
    }
  }
  return null
}

async function fetchRemote(patch: string): Promise<AramhexDataset | null> {
  const [heroAugmentsRaw, metaRaw] = (await Promise.all([
    fetch(`${BASE}/${patch}/normal/hero_augments.json`).then((r) => r.json()),
    fetch(`${BASE}/${patch}/normal/meta.json`).then((r) => r.json()),
  ])) as [
    Record<string, Record<string, { games: number; wins: number; win_rate: number; low_sample: boolean }>>,
    { patch: string; snapshot_at: string },
  ]

  const heroAugments: AramhexDataset['heroAugments'] = {}
  for (const [h, augs] of Object.entries(heroAugmentsRaw)) {
    const m: Record<string, { games: number; wins: number; winRate: number; lowSample: boolean }> = {}
    for (const [a, row] of Object.entries(augs)) {
      m[a] = { games: row.games, wins: row.wins, winRate: row.win_rate, lowSample: row.low_sample }
    }
    heroAugments[h] = m
  }
  return { patch: metaRaw.patch, snapshotAt: metaRaw.snapshot_at, heroAugments }
}
