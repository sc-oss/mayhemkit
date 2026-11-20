import { getJson } from './http.js'
import { RARITY, RARITY_FIX } from './rarity.js'
import type {
  TencentAugment,
  TencentHero,
  TencentHeroSpell,
  TencentItem,
  TencentSummonerSpell,
} from './types.js'
import { stripTags, toInt } from './util.js'

/** 腾讯静态资料源（101.qq.com / 掌盟同源）。 */
export const GTIMG = 'https://game.gtimg.cn/images/lol/act/img'

// ---------- 抓取 ----------

export function fetchHeroList(): Promise<Record<string, TencentHero>> {
  return getJson(`${GTIMG}/js/heroList/hero_list.js`).then(parseHeroList)
}

export function fetchKiwiAugments(): Promise<Record<string, TencentAugment>> {
  return getJson(`${GTIMG}/js/kiwi/kiwi_augments.json`).then(parseKiwiAugments)
}

export function fetchItems(): Promise<Record<string, TencentItem>> {
  return getJson(`${GTIMG}/js/items/items.js`).then(parseItems)
}

export function fetchSummonerSpells(): Promise<Record<string, TencentSummonerSpell>> {
  return getJson(`${GTIMG}/js/summonerskillList/summonerskill_list.js`).then(parseSummonerSpells)
}

/** 单个英雄的原始文件（含皮肤原画、技能）。 */
export function fetchHeroFile(heroId: string): Promise<unknown> {
  return getJson(`${GTIMG}/js/hero/${heroId}.js`)
}

// ---------- 解析（纯函数） ----------

export function parseHeroList(raw: unknown): Record<string, TencentHero> {
  const heroes = (raw as { hero?: Array<Record<string, unknown>> } | null)?.hero ?? []
  const out: Record<string, TencentHero> = {}
  for (const h of heroes) {
    const hid = String(h.heroId)
    // 腾讯的 name 是称号（迅捷斥候），title 是英雄名（提莫）；这里反过来存更直观。
    out[hid] = {
      id: hid,
      name: (h.title as string) || (h.name as string) || '',
      nick: (h.name as string) ?? '',
      alias: (h.alias as string) ?? '',
      icon: `${GTIMG}/champion/${h.alias}.png`,
      keywords: (h.keywords as string) ?? '',
      roles: Array.isArray(h.roles) ? (h.roles as string[]) : [],
    }
  }
  return out
}

export function parseKiwiAugments(raw: unknown): Record<string, TencentAugment> {
  const list = Array.isArray(raw) ? (raw as Array<Record<string, unknown>>) : []
  const out: Record<string, TencentAugment> = {}
  for (const a of list) {
    const aid = String(a.augmentID)
    const modes = String(a.mode ?? '')
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean)
    out[aid] = {
      id: aid,
      name: String(a.name_cn ?? '').trim(),
      en: String(a.name_en ?? ''),
      rarity: RARITY_FIX[aid] ?? RARITY[String(a.level ?? '')] ?? 'unknown',
      desc: stripTags(String(a.tooltip || a.desc || '')),
      icon: String(a.small_Icon || a.large_Icon || ''),
      modes,
      isNew: Boolean(a.isPBE || a.isNew),
    }
  }
  return out
}

export function parseItems(raw: unknown): Record<string, TencentItem> {
  const items = (raw as { items?: Array<Record<string, unknown>> } | null)?.items ?? []
  const out: Record<string, TencentItem> = {}
  for (const it of items) {
    const iid = String(it.itemId)
    out[iid] = {
      id: iid,
      name: String(it.name ?? ''),
      icon: String(it.iconPath ?? ''),
      desc: String(it.plaintext ?? ''),
      price: toInt(it.total),
    }
  }
  return out
}

export function parseSummonerSpells(raw: unknown): Record<string, TencentSummonerSpell> {
  const map = (raw as { summonerskill?: Record<string, Record<string, unknown>> } | null)?.summonerskill ?? {}
  const out: Record<string, TencentSummonerSpell> = {}
  for (const [sid, s] of Object.entries(map)) {
    if (s.name && s.icon) {
      out[sid] = { id: sid, name: String(s.name), icon: String(s.icon) }
    }
  }
  return out
}

/** 英雄原画（默认皮肤大图）。 */
export function parseHeroSplash(raw: unknown): string | null {
  const skins = (raw as { skins?: Array<Record<string, unknown>> } | null)?.skins ?? []
  for (const s of skins) {
    if (s.mainImg) return String(s.mainImg)
  }
  return null
}

export function parseHeroSpells(raw: unknown): Record<string, TencentHeroSpell> {
  const spells = (raw as { spells?: Array<Record<string, unknown>> } | null)?.spells ?? []
  const out: Record<string, TencentHeroSpell> = {}
  for (const s of spells) {
    const key = String(s.spellKey ?? '').toUpperCase()
    if (key === 'Q' || key === 'W' || key === 'E' || key === 'R' || key === 'PASSIVE') {
      out[key] = { name: String(s.name ?? ''), icon: String(s.abilityIconPath ?? '') }
    }
  }
  return out
}
