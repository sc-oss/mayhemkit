import type { Tier } from "@mayhemkit/shared";
import { TIER_BREAKS } from "@mayhemkit/shared";

/**
 * 由“优于比例 better ∈ [0,1]”映射为强度分级。
 * better=1 表示比同组所有都强，better=0 表示最弱。
 */
export function tierFromBetterFrac(better: number): Tier {
  for (const [cut, t] of TIER_BREAKS) {
    if (better >= cut) return t;
  }
  return "D";
}

export interface RankEntry {
  rank: number;
  total: number;
}

/**
 * 按数值（默认降序）给键排序并赋 1-based 名次。
 * 同分不并列，按稳定顺序排。
 */
export function rankMap<K>(
  items: ReadonlyArray<readonly [K, number]>,
  desc = true,
): Map<K, RankEntry> {
  const sorted = [...items].sort((a, b) => (desc ? b[1] - a[1] : a[1] - b[1]) || 0);
  const out = new Map<K, RankEntry>();
  for (let i = 0; i < sorted.length; i++) {
    const k = sorted[i]![0];
    out.set(k, { rank: i + 1, total: sorted.length });
  }
  return out;
}
