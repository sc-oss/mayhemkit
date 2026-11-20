import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  normalize,
  levenshtein,
  similarity,
  matchAugment,
  gateBrightness,
  gateLikely,
  type AugmentDictEntry,
  type FrameBuffer,
} from '../src/main/match.ts'

const dict: AugmentDictEntry[] = [
  { id: 1134, name: '亮出你的剑', nameEn: 'Show Your Sword' },
  { id: 1095, name: '风语者的祝福', nameEn: "Windwalker's Blessing" },
  { id: 3048, name: '弹跳蜜蜂', nameEn: 'Bouncing Bee' },
]

function frame(w: number, h: number, fill: number): FrameBuffer {
  const buf = Buffer.alloc(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = fill
    buf[i * 4 + 1] = fill
    buf[i * 4 + 2] = fill
    buf[i * 4 + 3] = 255
  }
  return { buffer: buf, width: w, height: h }
}

test('normalize 去掉空格与标点并小写', () => {
  assert.equal(normalize(' 亮出你的剑 · A，B '), '亮出你的剑ab')
})

test('levenshtein / similarity', () => {
  assert.equal(levenshtein('abc', 'abc'), 0)
  assert.equal(levenshtein('abc', 'abd'), 1)
  assert.ok(similarity('亮出你的剑', '亮出你的剑') === 1)
  assert.ok(similarity('亮出你的剑', '亮出你的剑') > similarity('亮出你的剑', '亮出你的刀'))
})

test('matchAugment 精确与模糊匹配', () => {
  const exact = matchAugment('亮出你的剑', dict)
  assert.equal(exact?.id, 1134)
  assert.equal(exact?.confidence, 1)

  // OCR 常见噪声：多一个标点
  const fuzzy = matchAugment('亮出你的剑，', dict)
  assert.equal(fuzzy?.id, 1134)
  assert.ok((fuzzy?.confidence ?? 0) > 0.6)

  // 英文名匹配
  const en = matchAugment('Bouncing Bee', dict)
  assert.equal(en?.id, 3048)

  // 低于阈值不匹配
  assert.equal(matchAugment('完全不同的东西', dict), null)

  // 标题后带分类标签（OCR 常见），用包含关系兜底
  assert.equal(matchAugment('亮出你的剑 伤害', dict)?.id, 1134)
  assert.equal(matchAugment('大腕 伤害', [{ id: 1, name: '大腕', nameEn: 'Big Arm' }])?.id, 1)
})

test('gateBrightness 区分亮/中/暗区域', () => {
  const regions = [
    { x: 0, y: 0, w: 1, h: 0.33 },
    { x: 0, y: 0.34, w: 1, h: 0.33 },
    { x: 0, y: 0.67, w: 1, h: 0.33 },
  ]
  // 三块分别是 亮 / 中 / 暗（中=40/255≈0.157，落在 faint 0.08 与 bright 0.32 之间 → weak）
  const bright = frame(60, 9, 255)
  const mid = frame(60, 9, 40)
  const dark = frame(60, 9, 0)
  const buf = Buffer.concat([bright.buffer, mid.buffer, dark.buffer])
  const g = gateBrightness({ buffer: buf, width: 60, height: 27 }, regions)
  assert.equal(g.strong, 1)
  assert.equal(g.weak, 1)
  assert.equal(g.faint, 1)
  assert.equal(gateLikely(g), false) // 只有 1 个 weak/strong，不足以判为三选一
})

test('gateBrightness 深底白字也算有卡片（海克斯卡面）', () => {
  const w = 60
  const h = 9
  const buf = Buffer.alloc(w * h * 4)
  // 深紫底
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = 25
    buf[i * 4 + 1] = 20
    buf[i * 4 + 2] = 35
    buf[i * 4 + 3] = 255
  }
  // 中间一条白字带（约 1/3 行是亮的）
  for (let y = 3; y < 6; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      buf[i] = 255
      buf[i + 1] = 255
      buf[i + 2] = 255
    }
  }
  const regions = [
    { x: 0, y: 0, w: 0.33, h: 1 },
    { x: 0.33, y: 0, w: 0.33, h: 1 },
    { x: 0.66, y: 0, w: 0.34, h: 1 },
  ]
  const g = gateBrightness({ buffer: buf, width: w, height: h }, regions)
  assert.ok(g.strong >= 2)
  assert.equal(gateLikely(g), true)
})
