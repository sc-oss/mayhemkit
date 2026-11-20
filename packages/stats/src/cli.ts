#!/usr/bin/env node
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { RawChampionGame } from "@mayhemkit/shared";
import { MANIFEST_FILE, META_FILE, STATS_FILE } from "@mayhemkit/shared";
import { buildDataset } from "./pipeline.js";

export interface CliResult {
  manifestPath: string;
  gzPath: string;
  snapshotPath: string;
  metaPath: string;
  manifest: ReturnType<typeof buildDataset>["manifest"];
}

/** 数据管道：原始对局 JSON → 快照 + gz 产物 + manifest（目录结构与线上 /client-data 一致） */
export function runPipeline(
  inputPath: string,
  outDir: string,
  meta: { gameVersion?: string; dataDate?: string } = {},
): CliResult {
  const raw = JSON.parse(readFileSync(inputPath, "utf8")) as RawChampionGame[];
  if (!Array.isArray(raw)) throw new Error("输入必须是 RawChampionGame 数组");

  const now = new Date();
  const generatedAt = now.toISOString();
  const gameVersion = meta.gameVersion ?? "0.0.0";
  const dataDate = meta.dataDate ?? now.toISOString().slice(0, 10);

  const dataset = buildDataset(raw, { gameVersion, dataDate, generatedAt });
  const dataDir = join(outDir, "client-data", dataset.manifest.dataId);
  mkdirSync(dataDir, { recursive: true });

  const gzPath = join(dataDir, "stats-builds.json.gz");
  const manifestPath = join(outDir, "client-data", MANIFEST_FILE);
  const snapshotPath = join(outDir, STATS_FILE);
  const metaPath = join(outDir, META_FILE);

  writeFileSync(gzPath, dataset.gzBuffer);
  writeFileSync(manifestPath, JSON.stringify(dataset.manifest, null, 2) + "\n");
  writeFileSync(snapshotPath, JSON.stringify(dataset.snapshot, null, 2) + "\n");
  writeFileSync(metaPath, JSON.stringify({ dataId: dataset.manifest.dataId }, null, 2) + "\n");

  return { manifestPath, gzPath, snapshotPath, metaPath, manifest: dataset.manifest };
}

function main(): void {
  const args = process.argv.slice(2);
  const input = args[0];
  const out = args[1];
  if (!input || !out) {
    console.error("用法: mayhem-stats <input.json> <outDir> [--gameVersion X] [--dataDate YYYY-MM-DD]");
    process.exit(2);
  }
  const meta: { gameVersion?: string; dataDate?: string } = {};
  for (let i = 2; i < args.length; i++) {
    if (args[i] === "--gameVersion" && args[i + 1]) meta.gameVersion = args[++i];
    else if (args[i] === "--dataDate" && args[i + 1]) meta.dataDate = args[++i];
  }
  const r = runPipeline(input, out, meta);
  console.log("dataId:", r.manifest.dataId);
  console.log("gz:", r.gzPath, `(${r.manifest.size} B)`);
  console.log("snapshot:", r.snapshotPath);
  console.log("manifest:", r.manifestPath);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
