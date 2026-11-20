/** 海克斯稀有度 */
export type Rarity = "gold" | "silver" | "prismatic" | "unknown";

/** 强度分级（由胜率分位数推导） */
export type Tier = "S" | "A" | "B" | "C" | "D" | "";

/** 界面语言 */
export type Locale = "zh-CN" | "en-US";

/** 英雄元信息 */
export interface ChampionMeta {
  id: number;
  name: string;
  nameEn: string;
  alias: string;
  title: string;
  titleEn: string;
  roles: string[];
  iconUrl: string;
  splashUrl?: string;
}

/** 海克斯元信息 */
export interface AugmentMeta {
  id: number;
  name: string;
  nameEn: string;
  rarity: Rarity;
  iconUrl: string;
}

/** 某个海克斯在“特定英雄 × 特定轮次”下的统计行 */
export interface AugmentRow {
  /** 原始对局数（未收缩） */
  games: number;
  /** 收缩后胜率，0..1 */
  winRate: number;
  /** 收缩前胜率，0..1 */
  rawWinRate: number;
  /** 组内名次（1-based，样本不足为 0） */
  rank: number;
  tier: Tier;
  pickRate: number | null;
}

/** 英雄整体战力（排名依据） */
export interface ChampionStanding {
  winRate: number;
  rank: number;
  total: number;
  tier: Tier;
  games: number;
  pickRate: number | null;
}

/** 一套出装方案（写入商店用） */
export interface BuildStyle {
  key: string;
  label: string;
  winRate: number | null;
  games: number;
  starters: number[];
  cores: number[];
  boots: number[];
  later: number[];
}

export interface ChampionBuild {
  championId: number;
  styles: BuildStyle[];
}

/** 单个英雄的海克斯统计（含分轮次与聚合） */
export interface ChampionAugments {
  championId: number;
  standing: ChampionStanding;
  /** stage（1..4，可选 5=额外轮）→ augmentId → row */
  stages: Record<number, Record<number, AugmentRow>>;
  /** 跨轮次聚合：augmentId → row */
  aggregate: Record<number, AugmentRow>;
}

/** stats-builds.json 的快照结构 */
export interface StatsSnapshot {
  schemaVersion: 1;
  gameVersion: string;
  dataDate: string;
  generatedAt: string;
  champions: Record<number, ChampionAugments>;
}

/** client-data/manifest.json 结构 */
export interface Manifest {
  format: 1;
  dataId: string;
  gameVersion: string;
  dataDate: string;
  builtAt: string;
  file: string;
  size: number;
  sha256: string;
  contentHash: string;
}

/** 单次海克斯选择（原始数据契约） */
export interface RawAugmentPick {
  /** 轮次：1..4，5 表示额外轮 */
  stage: number;
  augmentId: number;
}

/** 采集器产出的一条原始记录：某个英雄的一整局（含每轮选择的海克斯） */
export interface RawChampionGame {
  championId: number;
  won: boolean;
  augments: RawAugmentPick[];
}
