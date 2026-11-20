import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { buildDataset, buildSnapshot } from "../src/pipeline.ts";
import { generateMockGames } from "../src/mock.ts";
import { MIN_GAMES } from "@mayhemkit/shared";

test("buildSnapshot produces a valid schema over mock data", () => {
  const raw = generateMockGames({ championCount: 6, augmentCount: 10, gamesPerChampion: 6000, seed: 42 });
  const snap = buildSnapshot(raw, {
    gameVersion: "16.22",
    dataDate: "2026-11-15",
    generatedAt: new Date().toISOString(),
  });
  assert.equal(snap.schemaVersion, 1);
  assert.equal(Object.keys(snap.champions).length, 6);
  for (const [id, c] of Object.entries(snap.champions)) {
    assert.equal(c.championId, Number(id));
    assert.ok(c.standing.games > 0);
    assert.ok(c.standing.winRate >= 0 && c.standing.winRate <= 1);
    for (const [stageKey, stage] of Object.entries(c.stages)) {
      const totalInStage = Object.keys(stage).length;
      assert.ok(totalInStage > 0, `stage ${stageKey} should have rows`);
      for (const row of Object.values(stage)) {
        assert.ok(row.games > 0);
        assert.ok(row.winRate >= 0 && row.winRate <= 1);
        assert.ok(row.rawWinRate >= 0 && row.rawWinRate <= 1);
        if (row.games >= MIN_GAMES) {
          assert.ok(row.rank >= 1 && row.rank <= totalInStage);
          assert.ok(row.tier !== "");
        } else {
          assert.equal(row.rank, 0);
          assert.equal(row.tier, "");
        }
      }
    }
  }
});

test("buildDataset manifest integrity matches gz and snapshot", () => {
  const raw = generateMockGames({ championCount: 4, augmentCount: 8, gamesPerChampion: 600, seed: 7 });
  const ds = buildDataset(raw, {
    gameVersion: "16.22",
    dataDate: "2026-11-15",
    generatedAt: "2026-11-16T00:00:00.000Z",
  });
  const json = JSON.stringify(ds.snapshot);
  assert.equal(ds.manifest.size, ds.gzBuffer.byteLength);
  assert.equal(ds.manifest.sha256, createHash("sha256").update(ds.gzBuffer).digest("hex"));
  assert.equal(ds.manifest.contentHash, createHash("sha256").update(json).digest("hex"));
  assert.equal(gunzipSync(ds.gzBuffer).toString("utf8"), json);
  assert.match(ds.manifest.dataId, /^\d{8}-16\.22-[0-9a-f]{6}$/);
  assert.equal(ds.manifest.file, `${ds.manifest.dataId}/stats-builds.json.gz`);
});

test("shrinkage pulls tiny-sample extreme winrate toward champion mean", () => {
  // 一个英雄：2000 局 70% 胜（海克斯 A），2 局 100% 胜（海克斯 B）
  const raw: { championId: number; won: boolean; augments: { stage: number; augmentId: number }[] }[] = [];
  for (let i = 0; i < 2000; i++) {
    raw.push({ championId: 1, won: i < 1400, augments: [{ stage: 1, augmentId: 100 }] });
  }
  raw.push({ championId: 1, won: true, augments: [{ stage: 1, augmentId: 200 }] });
  raw.push({ championId: 1, won: true, augments: [{ stage: 1, augmentId: 200 }] });

  const snap = buildSnapshot(raw, {
    gameVersion: "x",
    dataDate: "d",
    generatedAt: "2026-11-16T00:00:00.000Z",
  });
  const c = snap.champions[1]!;
  const b = c.stages[1]![200]!;
  const a = c.stages[1]![100]!;

  assert.equal(b.games, 2);
  assert.equal(b.rawWinRate, 1);
  assert.ok(b.winRate < b.rawWinRate, "tiny sample must be pulled down toward the mean");
  assert.ok(b.winRate > 0.6 && b.winRate < 0.8, "shrunk value should sit near the champion mean");
  assert.equal(b.rank, 0, "ineligible rows have no rank");

  assert.equal(a.games, 2000);
  assert.ok(Math.abs(a.winRate - 0.7) < 0.01, "large sample barely moves");
});
