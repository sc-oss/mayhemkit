/** 按 id 做确定性哈希取色（HSL），用于 CSS 色块图标。 */
export function hashColor(id: number): string {
  let h = Math.imul(id, 2654435761) >>> 0
  h = Math.imul(h ^ (h >>> 16), 2246822519) >>> 0
  h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0
  h = (h ^ (h >>> 16)) >>> 0
  const hue = h % 360
  return `hsl(${hue}, 62%, 46%)`
}

/** 短标签：取名字前两个字符作为图标占位。 */
export function shortLabel(name: string): string {
  return name ? [...name].slice(0, 2).join('') : ''
}

/** 0..1 的小数 → 百分比字符串；空值返回 —。 */
export function pct(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—'
  return `${(value * 100).toFixed(1)}%`
}
