// 拉取 aramhex-data 的「英雄 × 海克斯胜率」并转成客户端可直接加载的 bundle。
// 用法：node --import tsx scripts/fetch-aramhex-data.mts [patch] [outPath]
import { mkdirSync, writeFileSync } from 'node:fs'

const patch = process.argv[2] ?? '16.23'
const out = process.argv[3] ?? 'data/bundle/aramhex.json'

const BASE = `https://raw.githubusercontent.com/czgreat/aramhex-data/main/patches/${patch}/normal`

const heroAugmentsRaw = (await (await fetch(`${BASE}/hero_augments.json`)).json()) as Record<
  string,
  Record<string, { games: number; wins: number; win_rate: number; low_sample: boolean }>
>
const metaRaw = (await (await fetch(`${BASE}/meta.json`)).json()) as { patch: string; snapshot_at: string }

const heroAugments: Record<string, Record<string, { games: number; wins: number; winRate: number; lowSample: boolean }>> = {}
for (const [h, augs] of Object.entries(heroAugmentsRaw)) {
  const m: Record<string, { games: number; wins: number; winRate: number; lowSample: boolean }> = {}
  for (const [a, row] of Object.entries(augs)) {
    m[a] = { games: row.games, wins: row.wins, winRate: row.win_rate, lowSample: row.low_sample }
  }
  heroAugments[h] = m
}

const bundle = { patch: metaRaw.patch, snapshotAt: metaRaw.snapshot_at, heroAugments }
mkdirSync(out.slice(0, out.lastIndexOf('/')), { recursive: true })
writeFileSync(out, JSON.stringify(bundle))
console.log(`patch=${bundle.patch} heroes=${Object.keys(heroAugments).length} snapshotAt=${bundle.snapshotAt}`)
console.log('->', out)
