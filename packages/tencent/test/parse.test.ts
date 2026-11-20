import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  parseHeroList,
  parseKiwiAugments,
  parseItems,
  parseSummonerSpells,
  parseHeroSpells,
  parseHeroSplash,
} from '../src/static.ts'
import { parseHeroRank, parseAugmentRank, parseHeroHex } from '../src/stats.ts'
import { fieldValues, toFloat, toInt, seqToKeys } from '../src/util.ts'

test('toFloat/toInt 对齐 Python float/int 语义', () => {
  assert.equal(toFloat('0.5234'), 0.5234)
  assert.equal(toFloat(null), null)
  assert.equal(toFloat(''), null)
  assert.equal(toFloat('abc'), null)
  assert.equal(toInt('5.9'), 5)
  assert.equal(toInt('abc'), null)
  assert.deepEqual(seqToKeys('1&2&3'), ['Q', 'W', 'E'])
})

test('parseHeroList 反转腾讯 name/title 存法', () => {
  const raw = {
    hero: [
      { heroId: '157', name: '疾风剑豪', title: '亚索', alias: 'Yasuo', roles: ['战士', '刺客'], keywords: '风' },
    ],
  }
  const out = parseHeroList(raw)
  assert.equal(out['157'].name, '亚索')
  assert.equal(out['157'].nick, '疾风剑豪')
  assert.equal(out['157'].alias, 'Yasuo')
  assert.deepEqual(out['157'].roles, ['战士', '刺客'])
})

test('parseKiwiAugments 映射稀有度并去 HTML', () => {
  const raw = [
    { augmentID: '1134', name_cn: '亮出你的剑', name_en: 'Show Your Sword', level: 'kGold', tooltip: '<p>描述</p>', small_Icon: 'i.png', mode: '12,13' },
    { augmentID: '2078', name_cn: '连锁反应', name_en: '', level: 'kPrismatic', tooltip: '', small_Icon: 'j.png', mode: '12' },
  ]
  const out = parseKiwiAugments(raw)
  assert.equal(out['1134'].rarity, 'gold')
  assert.equal(out['1134'].desc, '描述')
  assert.deepEqual(out['1134'].modes, ['12', '13'])
  // 腾讯标错棱彩，人工修正为金色
  assert.equal(out['2078'].rarity, 'gold')
})

test('parseItems / parseSummonerSpells / parseHeroSpells / parseHeroSplash', () => {
  const items = parseItems({ items: [{ itemId: '3078', name: '三相之力', iconPath: 'x.png', plaintext: 'd', total: '3333' }] })
  assert.equal(items['3078'].price, 3333)

  const ss = parseSummonerSpells({ summonerskill: { '4': { name: '闪现', icon: 'f.png' } } })
  assert.equal(ss['4'].name, '闪现')

  const spells = parseHeroSpells({ spells: [{ spellKey: 'Q', name: 'Q', abilityIconPath: 'q.png' }] })
  assert.equal(spells['Q'].name, 'Q')

  const splash = parseHeroSplash({ skins: [{ mainImg: 's.png' }] })
  assert.equal(splash, 's.png')
})

test('fieldValues 合并 _fieldValues 的 JSON 字符串', () => {
  const fv = fieldValues({ code: 0, data: { _fieldValues: { R1: '{"a":1,"b":"x"}' } } })
  assert.deepEqual(fv, { a: 1, b: 'x' })
  assert.throws(() => fieldValues({ code: 1, data: {} }))
})

test('parseHeroRank 解析 #/_ 分隔记录', () => {
  const fv = { dtstatdate: '20261116', listcollect: '157_1_0_0.5234_0.1154_a_b_c_d_e_1134,1095#4_2_0_0.52_0.1' }
  const out = parseHeroRank({ code: 0, data: { _fieldValues: { R1: JSON.stringify(fv) } } })
  assert.equal(out.date, '20261116')
  assert.equal(out.entries['157'].rank, 1)
  assert.equal(out.entries['157'].win, 0.5234)
  assert.deepEqual(out.entries['157'].topAugments, ['1134', '1095'])
  assert.equal(out.entries['4'].topAugments.length, 0)
})

test('parseAugmentRank 解析 augId_level_…记录', () => {
  const fv = { dtstatdate: '20261116', augmentlist: '1134_kGold_0.05_1_0_0.574_1_0_157,4' }
  const out = parseAugmentRank({ code: 0, data: { _fieldValues: { R1: JSON.stringify(fv) } } })
  const e = out.entries['1134']
  assert.equal(e.pick, 0.05)
  assert.equal(e.pickRank, 1)
  assert.equal(e.win, 0.574)
  assert.equal(e.winRank, 1)
  assert.deepEqual(e.heroes, ['157', '4'])
})

test('parseHeroHex 解析二次编码的复杂字段', () => {
  const inner = {
    dtstatdate: '20261116',
    augment_json_irank: '255:1|157|1134|kGold|0.05|S#2|157|1095|kSilver|0.03|A&kGold:1|157|1134|kGold|0.05|S',
    itemover_rec: 'full_3078,3153_0.5_0.6;full_3078_0.4_0.55',
    itemcore_json: JSON.stringify({ '1': { itemcore: '3078&3153', winrate: 5234, showrate: 234 } }),
    itemone_json: JSON.stringify({ '1': { itemone: '3078', winrate: 5100, showrate: 300 } }),
    itemshoes: '3006$0.2$0.5#3111$0.1$0.52',
    itemout: '1055,1056$0.3$0.6',
    skill_json: JSON.stringify({ '1': { qwe: '1&2&3', qwe_s: 1000, qwe_w: 5100, sks: { '1': { sk: '1&2&3', sk_s: 800, sk_w: 5200 } } } }),
    championid_json: '157|0.55|0.2|1#4|0.5|0.15|2',
  }
  const out = parseHeroHex({ code: 0, data: { _fieldValues: { R1: JSON.stringify(inner) } } })

  assert.equal(out.date, '20261116')

  const a1134 = out.augments.find((a) => a.id === '1134')!
  assert.equal(a1134.rarity, 'gold')
  assert.equal(a1134.rank, 1)
  assert.equal(a1134.tier, 'S')
  assert.equal(a1134.overallRank, 1)
  assert.equal(a1134.overallTier, 'S')
  const a1095 = out.augments.find((a) => a.id === '1095')!
  assert.equal(a1095.rarity, null)
  assert.equal(a1095.overallRank, 2)

  assert.deepEqual(out.builds.full, [
    { items: ['3078', '3153'], pick: 0.5, win: 0.6 },
    { items: ['3078'], pick: 0.4, win: 0.55 },
  ])
  assert.deepEqual(out.builds.core[0], { items: ['3078', '3153'], win: 0.5234, pick: 0.0234 })
  assert.deepEqual(out.builds.first[0], { item: '3078', win: 0.51, pick: 0.03 })
  assert.deepEqual(out.builds.shoes, [
    { item: '3006', pick: 0.2, win: 0.5 },
    { item: '3111', pick: 0.1, win: 0.52 },
  ])
  assert.deepEqual(out.builds.start, [{ items: ['1055', '1056'], pick: 0.3, win: 0.6 }])

  assert.equal(out.skills[0].max.join(''), 'QWE')
  assert.equal(out.skills[0].sequences[0].seq.join(''), 'QWE')
  assert.equal(out.skills[0].sequences[0].win, 0.52)

  assert.equal(out.partners.length, 2)
  assert.equal(out.partners[0].hero, '157')
})
