import { getJson } from './http.js'
import { RARITY, RARITY_FIX } from './rarity.js'
import type {
  AugmentRankEntry,
  BuildCore,
  BuildFirst,
  BuildSet,
  BuildShoes,
  BuildStart,
  HeroHex,
  HeroRankEntry,
  HexAugmentEntry,
  Partner,
  SkillOrder,
  SkillSequence,
} from './types.js'
import { fieldValues, parseJsonField, seqToKeys, toFloat, toInt } from './util.js'

/** 腾讯统计源（mlol.qt.qq.com / 101.qq.com 同源），按天更新。 */
export const MLOL = 'https://mlol.qt.qq.com/go'
export const ODP = `${MLOL}/battle_info/odp_proxy`
export const REFERER = 'https://101.qq.com/'

// ---------- 抓取 ----------

export function fetchVersions(): Promise<unknown[]> {
  return getJson(`${MLOL}/database/versionlist?zone=lol&from=h5`, { referer: REFERER }).then(
    (r) => ((r as { data?: unknown }).data ?? []) as unknown[],
  )
}

/** 英雄榜。必须带统计日期（yyyymmdd）；当天数据未生成时返回空。 */
export function fetchHeroRank(dtstatdate: string): Promise<{ date: string; entries: Record<string, HeroRankEntry> }> {
  return getJson(`${ODP}/fuwen_aram_hero_rank_v2?dtstatdate=${dtstatdate}`, { referer: REFERER }).then(parseHeroRank)
}

export function fetchAugmentRank(): Promise<{ date: string; entries: Record<string, AugmentRankEntry> }> {
  return getJson(`${ODP}/fuwen_aram_rune_rank_v2?augmentid_level=255`, { referer: REFERER }).then(parseAugmentRank)
}

export function fetchHeroHex(heroId: string): Promise<HeroHex> {
  return getJson(`${ODP}/fuwen_hero_rank?championid=${heroId}`, { referer: REFERER }).then(parseHeroHex)
}

/** 英雄榜：当天未生成则往前一天重试（对齐 aramhex「调用方应往前一天重试」）。 */
export async function fetchLatestHeroRank(maxDaysBack = 3): Promise<{ date: string; entries: Record<string, HeroRankEntry> }> {
  let lastErr: unknown = null
  for (let d = 0; d <= maxDaysBack; d++) {
    const date = dateStamp(d)
    try {
      const r = await fetchHeroRank(date)
      if (Object.keys(r.entries).length > 0) return r
    } catch (e) {
      lastErr = e
    }
  }
  if (lastErr) throw lastErr instanceof Error ? lastErr : new Error(String(lastErr))
  return { date: dateStamp(maxDaysBack), entries: {} }
}

function dateStamp(daysBack: number): string {
  const d = new Date(Date.now() - daysBack * 86_400_000)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}${m}${day}`
}

// ---------- 解析（纯函数） ----------

export function parseHeroRank(raw: unknown): { date: string; entries: Record<string, HeroRankEntry> } {
  const fv = fieldValues(raw)
  const out: Record<string, HeroRankEntry> = {}
  // 记录用 # 分隔，字段用 _ 分隔：heroId_rank_排名变化_胜率_选取率_…_推荐海克斯(逗号分隔)
  for (const rec of String(fv.listcollect ?? '').split('#')) {
    const f = rec.split('_')
    if (f.length < 5) continue
    const hid = f[0] ?? ''
    if (!hid) continue
    out[hid] = {
      rank: toInt(f[1]),
      rankChange: f[2] ?? '',
      win: toFloat(f[3]),
      pick: toFloat(f[4]),
      topAugments: f.length > 10 ? (f[10] ?? '').split(',').filter(Boolean) : [],
    }
  }
  return { date: String(fv.dtstatdate ?? ''), entries: out }
}

export function parseAugmentRank(raw: unknown): { date: string; entries: Record<string, AugmentRankEntry> } {
  const fv = fieldValues(raw)
  const out: Record<string, AugmentRankEntry> = {}
  // augId_level_选取率_选取排名_变化_胜率_胜率排名_变化_常用英雄
  for (const rec of String(fv.augmentlist ?? '').split('#')) {
    const f = rec.split('_')
    if (f.length < 7) continue
    const aid = f[0] ?? ''
    if (!aid) continue
    out[aid] = {
      pick: toFloat(f[2]),
      pickRank: toInt(f[3]),
      win: toFloat(f[5]),
      winRank: toInt(f[6]),
      heroes: f.length > 8 ? (f[8] ?? '').split(',').filter(Boolean) : [],
    }
  }
  return { date: String(fv.dtstatdate ?? ''), entries: out }
}

export function parseHeroHex(raw: unknown): HeroHex {
  const fv = fieldValues(raw)
  const out: HeroHex = {
    date: String(fv.dtstatdate ?? ''),
    augments: [],
    builds: { full: [], core: [], first: [], shoes: [], start: [] },
    skills: [],
    partners: [],
  }

  // 海克斯：分段 "255:…&kGold:…&kPrismatic:…&kSilver:…"；255 是不分稀有度的总排名。
  const byId: Record<string, HexAugmentEntry> = {}
  for (const section of String(fv.augment_json_irank ?? '').split('&')) {
    const idx = section.indexOf(':')
    const key = idx >= 0 ? section.slice(0, idx) : section
    const body = idx >= 0 ? section.slice(idx + 1) : ''
    for (const rec of body.split('#')) {
      const f = rec.split('|')
      if (f.length < 6) continue
      const aid = f[2] ?? ''
      if (!aid) continue
      const a = (byId[aid] ??= {
        id: aid,
        rarity: null,
        rank: null,
        tier: null,
        pick: toFloat(f[4]),
        overallRank: null,
        overallTier: null,
      })
      if (key === '255') {
        a.overallRank = toInt(f[0])
        a.overallTier = (f[5] ?? '').trim() || null
      } else {
        a.rarity = RARITY_FIX[aid] ?? RARITY[key] ?? key
        a.rank = toInt(f[0])
        a.tier = (f[5] ?? '').trim() || null
      }
    }
  }
  out.augments = Object.values(byId).sort(
    (a, b) => (a.rarity ?? '').localeCompare(b.rarity ?? '') || (a.rank ?? 999) - (b.rank ?? 999),
  )

  // 出装
  const full: BuildSet[] = []
  for (const rec of String(fv.itemover_rec ?? '').split(';')) {
    const f = rec.split('_')
    if (f.length >= 4) {
      full.push({ items: (f[1] ?? '').split(',').filter(Boolean), pick: toFloat(f[2]), win: toFloat(f[3]) })
    }
  }
  out.builds.full = full

  const core: BuildCore[] = []
  const coreJson = parseJsonField(fv.itemcore_json)
  for (const k of Object.keys(coreJson).sort((a, b) => (toInt(a) ?? 0) - (toInt(b) ?? 0))) {
    const v = coreJson[k] as Record<string, unknown>
    core.push({
      items: String(v.itemcore ?? '').split('&').filter(Boolean),
      win: (toInt(v.winrate) ?? 0) / 10000,
      pick: (toInt(v.showrate) ?? 0) / 10000,
    })
  }
  out.builds.core = core

  const first: BuildFirst[] = []
  const firstJson = parseJsonField(fv.itemone_json)
  for (const k of Object.keys(firstJson).sort((a, b) => (toInt(a) ?? 0) - (toInt(b) ?? 0))) {
    const v = firstJson[k] as Record<string, unknown>
    first.push({
      item: String(v.itemone ?? ''),
      win: (toInt(v.winrate) ?? 0) / 10000,
      pick: (toInt(v.showrate) ?? 0) / 10000,
    })
  }
  out.builds.first = first

  out.builds.shoes = dollarList(fv.itemshoes, false) as BuildShoes[]
  out.builds.start = dollarList(fv.itemout, true) as BuildStart[]

  // 技能：先按主升顺序聚合，再给出逐级加点。
  const skills: SkillOrder[] = []
  const skillJson = parseJsonField(fv.skill_json)
  for (const k of Object.keys(skillJson).sort((a, b) => (toInt(a) ?? 0) - (toInt(b) ?? 0))) {
    const v = skillJson[k] as Record<string, unknown>
    const sks = (v.sks ?? {}) as Record<string, Record<string, unknown>>
    const sequences: SkillSequence[] = []
    for (const sk of Object.keys(sks).sort((a, b) => (toInt(a) ?? 0) - (toInt(b) ?? 0))) {
      const s = sks[sk] ?? {}
      sequences.push({ seq: seqToKeys(String(s.sk ?? '')), games: toInt(s.sk_s), win: (toInt(s.sk_w) ?? 0) / 10000 })
    }
    skills.push({
      max: seqToKeys(String(v.qwe ?? '')),
      games: toInt(v.qwe_s),
      win: (toInt(v.qwe_w) ?? 0) / 10000,
      sequences,
    })
  }
  out.skills = skills

  const partners: Partner[] = []
  for (const rec of String(fv.championid_json ?? '').split('#')) {
    const f = rec.split('|')
    if (f.length >= 4) {
      partners.push({ hero: f[0] ?? '', win: toFloat(f[1]), pick: toFloat(f[2]), rank: toInt(f[3]) })
    }
  }
  out.partners = partners

  return out
}

/** 对齐 _dollar_list：按 # 分记录、$ 分字段。 */
function dollarList(key: unknown, multi: boolean): Array<BuildShoes | BuildStart> {
  const res: Array<BuildShoes | BuildStart> = []
  for (const rec of String(key ?? '').split('#')) {
    const f = rec.split('$')
    if (f.length >= 3) {
      const items = (f[0] ?? '').split(',').filter(Boolean)
      if (multi) res.push({ items, pick: toFloat(f[1]), win: toFloat(f[2]) })
      else res.push({ item: items[0] ?? '', pick: toFloat(f[1]), win: toFloat(f[2]) })
    }
  }
  return res
}
