import type { RawChampionGame } from "@mayhemkit/shared";

export interface Counts {
  games: number;
  wins: number;
}

export interface ChampionAggregated {
  championId: number;
  games: number;
  wins: number;
  /** stage → augmentId → counts */
  stages: Map<number, Map<number, Counts>>;
  /** augmentId → counts（跨轮次，每个海克斯每局只计一次） */
  augment: Map<number, Counts>;
}

export function newCounts(): Counts {
  return { games: 0, wins: 0 };
}

/** 把原始对局聚合成 英雄×轮次×海克斯 的胜负计数 */
export function aggregate(games: RawChampionGame[]): Map<number, ChampionAggregated> {
  const byChampion = new Map<number, ChampionAggregated>();

  const ensure = (id: number): ChampionAggregated => {
    let c = byChampion.get(id);
    if (!c) {
      c = { championId: id, games: 0, wins: 0, stages: new Map(), augment: new Map() };
      byChampion.set(id, c);
    }
    return c;
  };

  for (const g of games) {
    const c = ensure(g.championId);
    c.games += 1;
    if (g.won) c.wins += 1;

    const pickedThisGame = new Set<number>();
    for (const p of g.augments) {
      let stage = c.stages.get(p.stage);
      if (!stage) {
        stage = new Map();
        c.stages.set(p.stage, stage);
      }
      let row = stage.get(p.augmentId);
      if (!row) {
        row = newCounts();
        stage.set(p.augmentId, row);
      }
      row.games += 1;
      if (g.won) row.wins += 1;

      if (!pickedThisGame.has(p.augmentId)) {
        pickedThisGame.add(p.augmentId);
        let a = c.augment.get(p.augmentId);
        if (!a) {
          a = newCounts();
          c.augment.set(p.augmentId, a);
        }
        a.games += 1;
        if (g.won) a.wins += 1;
      }
    }
  }

  return byChampion;
}
