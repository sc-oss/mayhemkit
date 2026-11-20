import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import type {
  AugmentRow,
  ChampionAugments,
  ChampionStanding,
  Manifest,
  RawChampionGame,
  StatsSnapshot,
  Tier,
} from "@mayhemkit/shared";
import { MIN_GAMES, STATS_GZ_FILE } from "@mayhemkit/shared";
import { aggregate, type ChampionAggregated, type Counts } from "./aggregate.js";
import { estimatePrior, shrink, type ShrinkRow } from "./shrink.js";
import { rankMap, tierFromBetterFrac, type RankEntry } from "./rank.js";

/** 英雄整体胜率的收缩先验（对全局均值的伪样本数） */
const CHAMPION_PRIOR = 500;

export interface DatasetMeta {
  gameVersion: string;
  dataDate: string;
  generatedAt: string;
}

export interface Dataset {
  snapshot: StatsSnapshot;
  manifest: Manifest;
  gzBuffer: Buffer;
}

function wr(c: Counts): number {
  return c.games > 0 ? c.wins / c.games : 0;
}

function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function dateStamp(iso: string): string {
  const d = new Date(iso);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

function buildRow(
  cnt: Counts,
  championWR: number,
  prior: number,
  championGames: number,
  rankEntry: RankEntry | undefined,
  total: number,
): AugmentRow {
  const games = cnt.games;
  const rawWinRate = wr(cnt);
  const winRate = shrink(games, rawWinRate, championWR, prior);
  let tier: Tier = "";
  let rank = 0;
  if (games >= MIN_GAMES && rankEntry) {
    rank = rankEntry.rank;
    const better = total > 1 ? 1 - (rankEntry.rank - 1) / (total - 1) : 1;
    tier = tierFromBetterFrac(better);
  }
  const pickRate = championGames > 0 ? games / championGames : null;
  return { games, winRate, rawWinRate, rank, tier, pickRate };
}

function buildStanding(
  c: ChampionAggregated,
  overallWR: number,
  globalGames: number,
  rankEntry: RankEntry | undefined,
): ChampionStanding {
  let rank = 0;
  let total = 0;
  let tier: Tier = "";
  if (rankEntry) {
    rank = rankEntry.rank;
    total = rankEntry.total;
    const better = total > 1 ? 1 - (rankEntry.rank - 1) / (total - 1) : 1;
    tier = tierFromBetterFrac(better);
  }
  const pickRate = globalGames > 0 ? c.games / globalGames : null;
  return { winRate: overallWR, rank, total, tier, games: c.games, pickRate };
}

/** 原始对局 → 统计快照（含分轮次、聚合、收缩、排名与分级） */
export function buildSnapshot(raw: RawChampionGame[], meta: DatasetMeta): StatsSnapshot {
  const agg = aggregate(raw);

  let globalGames = 0;
  let globalWins = 0;
  for (const c of agg.values()) {
    globalGames += c.games;
    globalWins += c.wins;
  }
  const globalWR = globalGames > 0 ? globalWins / globalGames : 0.5;

  // 英雄整体胜率：向全局均值收缩，用于 standing 排序与海克斯收缩的锚点
  const championOverall = new Map<number, number>();
  for (const [id, c] of agg) {
    championOverall.set(id, shrink(c.games, wr(c), globalWR, CHAMPION_PRIOR));
  }
  const standingRank = rankMap([...championOverall.entries()]);

  const champions: Record<number, ChampionAugments> = {};
  for (const [id, c] of agg) {
    const champWR = championOverall.get(id) ?? globalWR;

    // 用该英雄全部 (海克斯,轮次) 行估计先验强度
    const rows: ShrinkRow[] = [];
    for (const stage of c.stages.values()) {
      for (const cnt of stage.values()) {
        rows.push({ games: cnt.games, stageWinRate: wr(cnt), aggregateWinRate: champWR });
      }
    }
    const prior = estimatePrior(rows);

    const stages: Record<number, Record<number, AugmentRow>> = {};
    for (const [stage, map] of c.stages) {
      const entries = [...map.entries()];
      const ranked = rankMap(entries.map(([aid, cnt]) => [aid, shrink(cnt.games, wr(cnt), champWR, prior)] as const));
      const perStage: Record<number, AugmentRow> = {};
      for (const [aid, cnt] of entries) {
        perStage[aid] = buildRow(cnt, champWR, prior, c.games, ranked.get(aid), ranked.size);
      }
      stages[stage] = perStage;
    }

    const aggregateMap: Record<number, AugmentRow> = {};
    const aggEntries = [...c.augment.entries()];
    const aggRanked = rankMap(aggEntries.map(([aid, cnt]) => [aid, shrink(cnt.games, wr(cnt), champWR, prior)] as const));
    for (const [aid, cnt] of aggEntries) {
      aggregateMap[aid] = buildRow(cnt, champWR, prior, c.games, aggRanked.get(aid), aggRanked.size);
    }

    champions[id] = {
      championId: id,
      standing: buildStanding(c, champWR, globalGames, standingRank.get(id)),
      stages,
      aggregate: aggregateMap,
    };
  }

  return {
    schemaVersion: 1,
    gameVersion: meta.gameVersion,
    dataDate: meta.dataDate,
    generatedAt: meta.generatedAt,
    champions,
  };
}

/** 构建完整数据集：快照 + 压缩产物 + 自描述 manifest（含完整性校验字段） */
export function buildDataset(raw: RawChampionGame[], meta: DatasetMeta): Dataset {
  const snapshot = buildSnapshot(raw, meta);
  const json = JSON.stringify(snapshot);
  const gzBuffer = gzipSync(json);
  const contentHash = sha256Hex(json);
  const dataId = `${dateStamp(meta.generatedAt)}-${meta.gameVersion}-${contentHash.slice(0, 6)}`;
  const file = `${dataId}/${STATS_GZ_FILE}`;
  const manifest: Manifest = {
    format: 1,
    dataId,
    gameVersion: meta.gameVersion,
    dataDate: meta.dataDate,
    builtAt: meta.generatedAt,
    file,
    size: gzBuffer.byteLength,
    sha256: sha256Hex(gzBuffer),
    contentHash,
  };
  return { snapshot, manifest, gzBuffer };
}
