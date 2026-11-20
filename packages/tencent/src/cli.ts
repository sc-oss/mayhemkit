#!/usr/bin/env node
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { fetchHeroList, fetchKiwiAugments, fetchItems, fetchSummonerSpells } from './static.js'
import { fetchAugmentRank, fetchHeroHex, fetchLatestHeroRank } from './stats.js'

export interface FetchAllResult {
  files: Record<string, string>
  counts: Record<string, number>
}

/** 拉取腾讯公开数据并落盘 JSON（对齐 aramhex 的 bundled 数据生成）。 */
export async function fetchAll(outDir: string, opts: { heroHexId?: string } = {}): Promise<FetchAllResult> {
  mkdirSync(outDir, { recursive: true })
  const [heroes, augments, items, summoners, heroRank, augmentRank] = await Promise.all([
    fetchHeroList(),
    fetchKiwiAugments(),
    fetchItems(),
    fetchSummonerSpells(),
    fetchLatestHeroRank(),
    fetchAugmentRank(),
  ])

  const files: Record<string, string> = {}
  const counts: Record<string, number> = {}
  const w = (name: string, data: unknown, count?: number) => {
    const p = join(outDir, name)
    writeFileSync(p, JSON.stringify(data, null, 2) + '\n')
    files[name] = p
    counts[name] = count ?? 0
  }

  w('heroes.json', heroes, Object.keys(heroes).length)
  w('augments.json', augments, Object.keys(augments).length)
  w('items.json', items, Object.keys(items).length)
  w('summoners.json', summoners, Object.keys(summoners).length)
  w('hero_rank.json', heroRank, Object.keys(heroRank.entries).length)
  w('augment_rank.json', augmentRank, Object.keys(augmentRank.entries).length)
  if (opts.heroHexId) w('hero_hex.json', await fetchHeroHex(opts.heroHexId))

  return { files, counts }
}

function main(): void {
  const args = process.argv.slice(2)
  const out = args[0] ?? 'data/tencent'
  const hexIdx = args.indexOf('--hex')
  const heroHexId = hexIdx >= 0 && args[hexIdx + 1] ? args[hexIdx + 1] : undefined
  fetchAll(out, { heroHexId })
    .then((r) => {
      for (const [name, p] of Object.entries(r.files)) {
        console.log(`${name} (${r.counts[name] ?? '-'}) -> ${p}`)
      }
    })
    .catch((e) => {
      console.error('fetch failed:', e)
      process.exit(1)
    })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
}
