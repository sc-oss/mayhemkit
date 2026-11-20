import type { RawChampionGame } from "@mayhemkit/shared";

/** mulberry32：小而稳的确定性 PRNG */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MockOptions {
  seed?: number;
  championCount?: number;
  augmentCount?: number;
  gamesPerChampion?: number;
}

function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

/**
 * 生成确定性的 mock 对局，用于本地开发、测试与演示。
 * 结构：每个英雄有基础强度；每个 (英雄,海克斯) 有一个固定协同效应，
 * 胜负由 基础强度 + 平均协同 + 噪声 决定，因此数据里存在可被收缩模型捕捉的信号。
 */
export function generateMockGames(opts: MockOptions = {}): RawChampionGame[] {
  const seed = opts.seed ?? 1;
  const championCount = opts.championCount ?? 24;
  const augmentCount = opts.augmentCount ?? 40;
  const gamesPerChampion = opts.gamesPerChampion ?? 3000;

  const rand = mulberry32(seed);
  const synergyRand = mulberry32(seed + 0x9e3779b9);

  // (champion, augment) 协同效应矩阵，范围约 [-0.05, 0.05]
  const synergy: number[][] = [];
  for (let c = 0; c < championCount; c++) {
    const row: number[] = [];
    for (let a = 0; a < augmentCount; a++) {
      row.push((synergyRand() - 0.5) * 0.1);
    }
    synergy.push(row);
  }

  const games: RawChampionGame[] = [];
  for (let cid = 1; cid <= championCount; cid++) {
    const base = 0.4 + rand() * 0.2; // 0.4..0.6
    for (let g = 0; g < gamesPerChampion; g++) {
      const augments: RawChampionGame["augments"] = [];
      for (let s = 1; s <= 4; s++) {
        const augmentId = 1 + Math.floor(rand() * augmentCount);
        augments.push({ stage: s, augmentId });
      }
      const meanSynergy =
        augments.reduce((acc, p) => acc + synergy[cid - 1]![p.augmentId - 1]!, 0) / augments.length;
      const pWin = clamp01(base + meanSynergy + (rand() - 0.5) * 0.1);
      games.push({ championId: cid, won: rand() < pWin, augments });
    }
  }
  return games;
}
