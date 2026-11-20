// 拉取全量腾讯官方数据，落盘为客户端/官网共享的 official-data.json。
// 用法：node --import tsx scripts/fetch-official-data.mts [outPath]
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import {
  fetchAugmentRank,
  fetchItems,
  fetchKiwiAugments,
  fetchLatestHeroRank,
  fetchHeroList,
  type OfficialDataset,
} from '@mayhemkit/tencent'

const out = process.argv[2] ?? 'data/bundle/official-data.json'

const [heroes, augments, items, heroRank, augmentRank] = await Promise.all([
  fetchHeroList(),
  fetchKiwiAugments(),
  fetchItems(),
  fetchLatestHeroRank(),
  fetchAugmentRank(),
])

const ds: OfficialDataset = {
  gameVersion: '',
  dataDate: heroRank.date || augmentRank.date,
  heroes,
  augments,
  items,
  heroRank: heroRank.entries,
  augmentRank: augmentRank.entries,
}

mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify(ds))
console.log(`heroes=${Object.keys(heroes).length} augments=${Object.keys(augments).length} items=${Object.keys(items).length}`)
console.log(`heroRank=${Object.keys(heroRank.entries).length} augmentRank=${Object.keys(augmentRank.entries).length} date=${ds.dataDate}`)
console.log('->', out)
