import { buildDataset, generateMockGames } from "@mayhemkit/stats";
import type { Dataset } from "@mayhemkit/stats";

let cache: Dataset | null = null;

/** 开发期统计数据集：启动一次生成、进程内缓存。 */
export function getDataset(): Dataset {
  if (!cache) {
    const raw = generateMockGames({ championCount: 24, augmentCount: 40, gamesPerChampion: 3000 });
    const now = new Date();
    cache = buildDataset(raw, {
      gameVersion: "16.22",
      dataDate: now.toISOString().slice(0, 10),
      generatedAt: now.toISOString(),
    });
  }
  return cache;
}
