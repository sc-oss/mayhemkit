// 拉取 aramhex-data 的「英雄 × 海克斯胜率」并转成客户端可直接加载的 bundle。
// 用法：node --import tsx scripts/fetch-aramhex-data.mts [patch|patches/xxx/normal] [outPath]
// 不传 patch 时自动读 latest.json，永远拿最新常规数据，不需要手改。
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const REPO = 'https://raw.githubusercontent.com/czgreat/aramhex-data/main'
const arg = process.argv[2]
const out = process.argv[3] ?? 'data/bundle/aramhex.json'

/** raw.githubusercontent.com 不通时，自动改用 GitHub Contents API 兜底。 */
async function getJson(url: string): Promise<any> {
  const r = await fetch(url)
  if (r.ok) return r.json()
  const m = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/.exec(url)
  if (m) {
    const [, owner, repo, ref, path] = m
    const api = `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${ref}`
    const ar = await fetch(api, { headers: { Accept: 'application/vnd.github.raw' } })
    if (ar.ok) return ar.json()
  }
  throw new Error(`拉取失败 HTTP ${r.status}: ${url}`)
}

let base: string
if (arg && arg.startsWith('patches/')) {
  base = `${REPO}/${arg}`
} else if (arg) {
  base = `${REPO}/patches/${arg}/normal`
} else {
  const latest = (await getJson(`${REPO}/latest.json`)) as { path: string; patch: string; seq: number }
  base = `${REPO}/${latest.path}`
  console.log(`latest.json -> ${latest.path}（patch ${latest.patch}，seq ${latest.seq}）`)
}

const heroAugmentsRaw = (await getJson(`${base}/hero_augments.json`)) as Record<
  string,
  Record<string, { games: number; wins: number; win_rate: number; low_sample: boolean }>
>
const metaRaw = (await getJson(`${base}/meta.json`)) as { patch: string; snapshot_at: string }

const heroAugments: Record<string, Record<string, { games: number; wins: number; winRate: number; lowSample: boolean }>> = {}
for (const [h, augs] of Object.entries(heroAugmentsRaw)) {
  const m: Record<string, { games: number; wins: number; winRate: number; lowSample: boolean }> = {}
  for (const [a, row] of Object.entries(augs)) {
    m[a] = { games: row.games, wins: row.wins, winRate: row.win_rate, lowSample: row.low_sample }
  }
  heroAugments[h] = m
}

const bundle = { patch: metaRaw.patch, snapshotAt: metaRaw.snapshot_at, heroAugments }
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify(bundle))
console.log(`patch=${bundle.patch} heroes=${Object.keys(heroAugments).length} snapshotAt=${bundle.snapshotAt}`)
console.log('->', out)
