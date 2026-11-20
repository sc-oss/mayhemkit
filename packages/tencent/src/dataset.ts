import { readFile } from 'node:fs/promises'
import type {
  AugmentRankEntry,
  HeroRankEntry,
  TencentAugment,
  TencentHero,
  TencentItem,
} from './types.js'

/** 打包给客户端/官网消费的官方数据快照（不含 hero_hex，后者按英雄按需拉取）。 */
export interface OfficialDataset {
  gameVersion: string
  /** 统计日期（dtstatdate，yyyymmdd） */
  dataDate: string
  heroes: Record<string, TencentHero>
  augments: Record<string, TencentAugment>
  items: Record<string, TencentItem>
  heroRank: Record<string, HeroRankEntry>
  augmentRank: Record<string, AugmentRankEntry>
}

export async function readOfficialDataset(path: string): Promise<OfficialDataset> {
  const j = JSON.parse(await readFile(path, 'utf8')) as OfficialDataset
  if (!j || typeof j !== 'object' || !j.heroes || !j.augments) {
    throw new Error('官方数据格式不对')
  }
  return j
}
