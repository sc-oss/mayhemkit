import type { AugmentMeta, ChampionMeta, Rarity } from '@mayhemkit/shared'
import type { TencentAugment, TencentHero } from './types.js'

/** 腾讯英雄 → shared.ChampionMeta。 */
export function toChampionMeta(h: TencentHero): ChampionMeta {
  return {
    id: Number(h.id),
    name: h.name,
    nameEn: h.alias,
    alias: h.alias,
    title: h.nick,
    titleEn: '',
    roles: h.roles,
    iconUrl: h.icon,
    splashUrl: undefined,
  }
}

/** 腾讯海克斯 → shared.AugmentMeta。 */
export function toAugmentMeta(a: TencentAugment): AugmentMeta {
  return {
    id: Number(a.id),
    name: a.name,
    nameEn: a.en,
    rarity: (a.rarity || 'unknown') as Rarity,
    iconUrl: a.icon,
  }
}

export function toChampionMetaMap(heroes: Record<string, TencentHero>): Record<number, ChampionMeta> {
  const out: Record<number, ChampionMeta> = {}
  for (const h of Object.values(heroes)) {
    const id = Number(h.id)
    if (Number.isInteger(id)) out[id] = toChampionMeta(h)
  }
  return out
}

export function toAugmentMetaMap(augments: Record<string, TencentAugment>): Record<number, AugmentMeta> {
  const out: Record<number, AugmentMeta> = {}
  for (const a of Object.values(augments)) {
    const id = Number(a.id)
    if (Number.isInteger(id)) out[id] = toAugmentMeta(a)
  }
  return out
}
