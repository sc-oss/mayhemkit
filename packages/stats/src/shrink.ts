import {
  MIN_GAMES,
  PRIOR_DEFAULT,
  PRIOR_MAX,
  PRIOR_MIN,
  PRIOR_MIN_ROWS,
} from "@mayhemkit/shared";

/** 参与先验强度估计的单行样本 */
export interface ShrinkRow {
  games: number;
  /** 该轮该海克斯的原始胜率，0..1 */
  stageWinRate: number;
  /** 该英雄整体胜率，0..1 */
  aggregateWinRate: number;
}

function clamp(n: number, lo: number, hi: number): number {
  return n < lo ? lo : n > hi ? hi : n;
}

/**
 * 矩估计法估计经验贝叶斯先验强度 r（伪样本数）。
 *
 * 思想：把每个 (英雄,海克斯,轮次) 的胜率视为该英雄整体胜率的带噪声观察，
 * 层间方差 = 观察到的 (stageWR - aggregateWR) 方差 − 二项抽样方差。
 * 由剩余的真实方差反推 Beta 先验的样本量 r = p̄(1−p̄)/var，并夹取到安全区间。
 *
 * 与 hexvv 原版 main.js 的 za() 逻辑一致，这里做了参数化与注释。
 */
export function estimatePrior(rows: ShrinkRow[]): number {
  const qualified = rows.filter((r) => r.games >= MIN_GAMES);
  if (qualified.length < PRIOR_MIN_ROWS) return PRIOR_DEFAULT;

  let total = 0;
  let sampling = 0;
  let mean = 0;
  for (const r of qualified) {
    const d = r.stageWinRate - r.aggregateWinRate;
    total += d * d;
    sampling += (r.aggregateWinRate * (1 - r.aggregateWinRate)) / r.games;
    mean += r.aggregateWinRate;
  }
  total /= qualified.length;
  sampling /= qualified.length;
  mean /= qualified.length;

  const between = total - sampling;
  if (between <= 1e-6) return PRIOR_MAX;
  return Math.round(clamp((mean * (1 - mean)) / between, PRIOR_MIN, PRIOR_MAX));
}

/**
 * 收缩：把样本胜率向该英雄整体胜率收缩，样本越少收缩越强。
 * (games·wr + r·prior) / (games + r)
 */
export function shrink(
  games: number,
  winRate: number,
  aggregateWinRate: number,
  prior: number,
): number {
  if (games <= 0) return aggregateWinRate;
  return (winRate * games + prior * aggregateWinRate) / (games + prior);
}
