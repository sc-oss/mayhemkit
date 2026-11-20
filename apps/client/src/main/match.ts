/** 纯函数：OCR 文本模糊匹配 + 门禁亮度统计。不依赖 electron，便于单测。 */

export interface AugmentDictEntry {
  id: number
  name: string
  nameEn: string
}

export interface FrameBuffer {
  buffer: Buffer
  width: number
  height: number
}

export interface GateRegion {
  x: number
  y: number
  w: number
  h: number
}

// ---------- 模糊匹配（对齐 aramhex 的 rapidfuzz） ----------

/** 归一化：小写 + 去空格与常见标点，降低 OCR 噪声影响。 */
export function normalize(s: string): string {
  return s.toLowerCase().replace(/[\s·，。,:：、'"“”‘’\-—()（）]/g, '')
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (a.length === 0) return b.length
  if (b.length === 0) return a.length
  let prev = new Array<number>(b.length + 1)
  let curr = new Array<number>(b.length + 1)
  for (let j = 0; j <= b.length; j++) prev[j] = j
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost)
    }
    const tmp = prev
    prev = curr
    curr = tmp
  }
  return prev[b.length] as number
}

/** 归一化相似度 0..1（1=完全相同）。 */
export function similarity(a: string, b: string): number {
  const na = normalize(a)
  const nb = normalize(b)
  const d = levenshtein(na, nb)
  const m = Math.max(na.length, nb.length)
  return m === 0 ? 1 : 1 - d / m
}

/** 在海克斯字典里找最相似项（中英文名都试；标题后常跟分类标签，用包含关系兜底）。 */
export function matchAugment(
  text: string,
  dict: AugmentDictEntry[],
  minSim = 0.6,
): { id: number; name: string; confidence: number } | null {
  const nt = normalize(text)
  let best: { id: number; name: string; confidence: number } | null = null
  for (const e of dict) {
    let s = 0
    for (const n of [normalize(e.name), normalize(e.nameEn)]) {
      if (!n) continue
      // 精确命中给 1；OCR 常把标题下方的分类标签一起读进来（如「大腕 伤害」），包含即 0.95
      s = Math.max(s, nt === n ? 1 : n.length >= 2 && nt.includes(n) ? 0.95 : similarity(nt, n))
    }
    if (s >= minSim && (!best || s > best.confidence)) {
      best = { id: e.id, name: e.name, confidence: s }
    }
  }
  return best
}

// ---------- 门禁（标题区域亮度统计，省 CPU） ----------

/** 三张海克斯卡标题条的默认归一化区域（1080p 标定值，可在设置里覆盖）。 */
export const DEFAULT_TITLE_REGIONS: GateRegion[] = [
  { x: 0.16, y: 0.2, w: 0.18, h: 0.07 },
  { x: 0.415, y: 0.2, w: 0.18, h: 0.07 },
  { x: 0.67, y: 0.2, w: 0.18, h: 0.07 },
]

interface RegionStats {
  /** 平均亮度 0..1 */
  mean: number
  /** 亮像素（>0.55）占比 0..1，白字卡面靠它识别 */
  brightFrac: number
}

function regionStats(buf: Buffer, width: number, height: number, r: GateRegion): RegionStats {
  const x0 = Math.max(0, Math.round(r.x * width))
  const y0 = Math.max(0, Math.round(r.y * height))
  const x1 = Math.min(width, Math.round((r.x + r.w) * width))
  const y1 = Math.min(height, Math.round((r.y + r.h) * height))
  let sum = 0
  let bright = 0
  let n = 0
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const i = (y * width + x) * 4
      if (i + 2 >= buf.length) continue
      const lum = (buf[i]! + buf[i + 1]! + buf[i + 2]!) / 3 / 255
      sum += lum
      if (lum > 0.55) bright++
      n++
    }
  }
  return { mean: n ? sum / n : 0, brightFrac: n ? bright / n : 0 }
}

export interface GateResult {
  strong: number
  weak: number
  faint: number
}

/**
 * 门禁：统计标题区域“有内容 / 中等 / 空”的数量。
 * 卡面既可能是「亮底深字」也可能是「深底白字」，所以除了平均亮度，
 * 还看亮像素占比（白字）——两者任一达标都算“有卡片”。
 */
export function gateBrightness(frame: FrameBuffer, regions: GateRegion[], bright = 0.32, faint = 0.08, textFrac = 0.015): GateResult {
  const out: GateResult = { strong: 0, weak: 0, faint: 0 }
  for (const r of regions) {
    const s = regionStats(frame.buffer, frame.width, frame.height, r)
    if (s.mean >= bright || s.brightFrac >= textFrac) out.strong++
    else if (s.mean <= faint) out.faint++
    else out.weak++
  }
  return out
}

export function gateLikely(g: GateResult, minWeak = 2): boolean {
  return g.weak >= minWeak || g.strong >= minWeak
}
