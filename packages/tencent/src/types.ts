/** 对齐 aramhex 腾讯数据源的输出类型。 */

export interface TencentHero {
  id: string
  /** 英雄名（腾讯 title，如「提莫」） */
  name: string
  /** 称号（腾讯 name，如「迅捷斥候」） */
  nick: string
  /** 英文别名（如「Teemo」） */
  alias: string
  icon: string
  keywords: string
  /** 中文定位：战士/法师/刺客/坦克/射手/辅助，主定位在前 */
  roles: string[]
}

export interface TencentAugment {
  id: string
  name: string
  en: string
  rarity: string
  desc: string
  icon: string
  modes: string[]
  isNew: boolean
}

export interface TencentItem {
  id: string
  name: string
  icon: string
  desc: string
  price: number | null
}

export interface TencentSummonerSpell {
  id: string
  name: string
  icon: string
}

export interface TencentHeroSpell {
  name: string
  icon: string
}

export interface HeroRankEntry {
  rank: number | null
  rankChange: string
  win: number | null
  pick: number | null
  topAugments: string[]
}

export interface AugmentRankEntry {
  pick: number | null
  pickRank: number | null
  win: number | null
  winRank: number | null
  heroes: string[]
}

export interface HexAugmentEntry {
  id: string
  rarity: string | null
  rank: number | null
  tier: string | null
  pick: number | null
  overallRank: number | null
  overallTier: string | null
}

export interface BuildSet {
  items: string[]
  pick: number | null
  win: number | null
}

export interface BuildCore {
  items: string[]
  win: number | null
  pick: number | null
}

export interface BuildFirst {
  item: string
  win: number | null
  pick: number | null
}

export interface BuildShoes {
  item: string
  pick: number | null
  win: number | null
}

export interface BuildStart {
  items: string[]
  pick: number | null
  win: number | null
}

export interface SkillSequence {
  seq: string[]
  games: number | null
  win: number | null
}

export interface SkillOrder {
  max: string[]
  games: number | null
  win: number | null
  sequences: SkillSequence[]
}

export interface Partner {
  hero: string
  win: number | null
  pick: number | null
  rank: number | null
}

export interface HeroHex {
  date: string
  augments: HexAugmentEntry[]
  builds: {
    full: BuildSet[]
    core: BuildCore[]
    first: BuildFirst[]
    shoes: BuildShoes[]
    start: BuildStart[]
  }
  skills: SkillOrder[]
  partners: Partner[]
}
