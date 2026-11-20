// 生成 mock 原始对局并跑通数据管道，产出可被 web/client/api 消费的产物。
// 用法：node --import tsx scripts/gen-data.mts
import { writeFileSync, mkdirSync } from 'node:fs'
import { generateMockGames, runPipeline } from '@mayhemkit/stats'

mkdirSync('data', { recursive: true })
const raw = generateMockGames({ championCount: 24, augmentCount: 40, gamesPerChampion: 3000, seed: 7 })
writeFileSync('data/raw-mock.json', JSON.stringify(raw))
const r = runPipeline('data/raw-mock.json', 'data/out', { gameVersion: '16.22', dataDate: '2026-11-15' })
console.log('dataId:', r.manifest.dataId)
console.log('gz size:', r.manifest.size)
console.log('snapshot:', r.snapshotPath)
