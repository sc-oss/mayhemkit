import { test } from "node:test";
import assert from "node:assert/strict";
import { estimatePrior, shrink } from "../src/shrink.ts";
import { PRIOR_DEFAULT, PRIOR_MAX, PRIOR_MIN } from "@mayhemkit/shared";

test("shrink with zero games returns the aggregate", () => {
  assert.equal(shrink(0, 1, 0.5, 1500), 0.5);
});

test("shrink pulls low-sample winrate toward the aggregate", () => {
  const r = shrink(10, 1.0, 0.5, 1500);
  assert.ok(r > 0.5 && r < 1.0);
});

test("shrink barely moves large samples", () => {
  const r = shrink(100_000, 0.7, 0.5, 1500);
  assert.ok(Math.abs(r - 0.7) < 0.005);
});

test("estimatePrior defaults when too few qualified rows", () => {
  const rows = Array.from({ length: 5 }, () => ({
    games: 1000,
    stageWinRate: 0.5,
    aggregateWinRate: 0.5,
  }));
  assert.equal(estimatePrior(rows), PRIOR_DEFAULT);
});

test("estimatePrior stays within the clamp range", () => {
  const big = Array.from({ length: 20 }, (_, i) => ({
    games: 1000,
    stageWinRate: i % 2 ? 0.9 : 0.1,
    aggregateWinRate: 0.5,
  }));
  const rBig = estimatePrior(big);
  assert.ok(rBig >= PRIOR_MIN && rBig <= PRIOR_MAX);

  // 无层间差异 → 方差全被二项方差解释 → 先验封顶
  const tiny = Array.from({ length: 20 }, () => ({
    games: 1000,
    stageWinRate: 0.5,
    aggregateWinRate: 0.5,
  }));
  assert.equal(estimatePrior(tiny), PRIOR_MAX);
});
