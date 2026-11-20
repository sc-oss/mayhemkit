import { SKILL_KEYS } from './rarity.js'

const TAG_RE = /<[^>]+>/g

/** 对齐 Python float()：null/空串/不可解析 → null，其余转 number。 */
export function toFloat(x: unknown): number | null {
  if (x == null) return null
  const s = String(x)
  if (s.trim() === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** 对齐 Python int(float())：先浮点再向零取整。 */
export function toInt(x: unknown): number | null {
  const n = toFloat(x)
  return n == null ? null : Math.trunc(n)
}

/** 去掉 HTML 标签并 trim。 */
export function stripTags(s: string): string {
  return s.replace(TAG_RE, '').trim()
}

/** 对齐 _field_values：合并 data._fieldValues 里每个（JSON 字符串）值。 */
export function fieldValues(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null) throw new Error('odp_proxy 返回异常')
  const r = raw as Record<string, unknown>
  if (r.code !== 0 && r.code !== '0') throw new Error('odp_proxy 返回异常')
  const fv = ((r.data as Record<string, unknown> | undefined)?._fieldValues ?? {}) as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const v of Object.values(fv)) {
    let inner: unknown = v
    if (typeof v === 'string') {
      try {
        inner = JSON.parse(v)
      } catch {
        continue
      }
    }
    if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
      Object.assign(out, inner as Record<string, unknown>)
    }
  }
  return out
}

/** 对齐 _json()：二次编码的 JSON 字符串字段 → 对象；失败回退 {}。 */
export function parseJsonField(x: unknown): Record<string, unknown> {
  try {
    const j = typeof x === 'string' ? JSON.parse(x) : x ?? '{}'
    return j && typeof j === 'object' && !Array.isArray(j) ? (j as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** 对齐 _seq_to_keys：把 "1&2&3" 之类按 SKILL_KEYS 映射为 Q/W/E/R。 */
export function seqToKeys(seq: string): string[] {
  return seq.split('&').filter(Boolean).map((x) => SKILL_KEYS[x] ?? x)
}
