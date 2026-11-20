/** 海克斯选择轮次（1..4），第 5 轮为“额外轮” */
export const STAGES = [1, 2, 3, 4] as const;
export const EXTRA_STAGE = 5;

/** 样本量低于该值不参与排名（与“样本太小”提示一致） */
export const MIN_GAMES = 500;

/** 经验贝叶斯先验强度（伪样本数）的夹取区间 */
export const PRIOR_MIN = 300;
export const PRIOR_MAX = 8000;
export const PRIOR_DEFAULT = 1500;

/** 估计先验强度所需的最小合格样本行数 */
export const PRIOR_MIN_ROWS = 8;

/** 强度分位（“优于比例”的累计阈值，降序，映射为 S/A/B/C，其余为 D） */
export const TIER_BREAKS: ReadonlyArray<readonly [number, "S" | "A" | "B" | "C"]> = [
  [0.95, "S"],
  [0.8, "A"],
  [0.6, "B"],
  [0.3, "C"],
];

/** 客户端本地数据缓存文件名 */
export const STATS_FILE = "stats-builds.json";
export const META_FILE = "client-data.json";
export const MANIFEST_FILE = "manifest.json";
export const STATS_GZ_FILE = "stats-builds.json.gz";

/** 客户端下载数据的安全上限 */
export const MAX_DATA_BYTES = 20 * 1024 * 1024;
export const DATA_TIMEOUT_MS = 30_000;
