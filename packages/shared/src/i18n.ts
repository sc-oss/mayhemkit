import type { Locale } from "./types.js";

export type DictKey =
  | "brand"
  | "topAugments"
  | "topChampions"
  | "winRate"
  | "pickRate"
  | "games"
  | "sampleTooSmall"
  | "stage"
  | "rankOf"
  | "recommended"
  | "unknownAugment"
  | "unknownChampion"
  | "overlayTop"
  | "itemSetStatus"
  | "overlayOff"
  | "fullscreen"
  | "dataChecking"
  | "dataUpToDate"
  | "dataUpdated"
  | "networkError"
  | "notActivated"
  | "trial"
  | "month"
  | "lifetime"
  | "expired";

export type Dict = Record<DictKey, string>;

export const zhCN: Dict = {
  brand: "MayhemKit",
  topAugments: "海克斯 TOP",
  topChampions: "英雄 TOP",
  winRate: "胜率",
  pickRate: "选取率",
  games: "局",
  sampleTooSmall: "样本太小",
  stage: "第 {n} 轮",
  rankOf: "#{rank}/{total}",
  recommended: "推荐",
  unknownAugment: "未知海克斯",
  unknownChampion: "未知英雄",
  overlayTop: "胜率 TOP{rank}",
  itemSetStatus: "{champion}：{message}",
  overlayOff: "浮窗已关闭，识别到海克斯也不会弹出。点这里重新打开",
  fullscreen: "检测到游戏处于全屏，请切换为无边框",
  dataChecking: "检查数据更新中…",
  dataUpToDate: "数据已是最新",
  dataUpdated: "数据已更新",
  networkError: "网络错误，稍后重试",
  notActivated: "未开通",
  trial: "体验卡",
  month: "月卡",
  lifetime: "永久",
  expired: "已过期",
};

export const enUS: Dict = {
  brand: "ARAM: Mayhem Helper",
  topAugments: "Top Augments",
  topChampions: "Top Champions",
  winRate: "Win rate",
  pickRate: "Pick rate",
  games: "games",
  sampleTooSmall: "Too few games",
  stage: "Round {n}",
  rankOf: "#{rank}/{total}",
  recommended: "Recommended",
  unknownAugment: "Unknown augment",
  unknownChampion: "Unknown champion",
  overlayTop: "#{rank} win rate",
  itemSetStatus: "{champion}: {message}",
  overlayOff: "Overlay is off. Click here to turn it back on",
  fullscreen: "Game is fullscreen. Switch to borderless",
  dataChecking: "Checking data…",
  dataUpToDate: "Data is up to date",
  dataUpdated: "Data updated",
  networkError: "Network error, retry later",
  notActivated: "Not activated",
  trial: "Trial pass",
  month: "Monthly pass",
  lifetime: "Lifetime",
  expired: "Expired",
};

export function dict(locale: Locale): Dict {
  return locale === "en-US" ? enUS : zhCN;
}

/** 极简模板：把 {name} 占位符替换成值 */
export function format(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) =>
    k in vars ? String(vars[k]) : `{${k}}`,
  );
}
