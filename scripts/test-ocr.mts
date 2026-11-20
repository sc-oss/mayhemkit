// OCR 自检：渲染一张带文字的图 → 跑 PP-OCRv5_mobile 识别 → 打印结果。
// 用法：node --import tsx scripts/test-ocr.mts
import { readFileSync, existsSync } from 'node:fs'

const modelDir = 'apps/client/resources/paddleocr'
const det = `${modelDir}/PP-OCRv5_mobile_det_infer.onnx`
const rec = `${modelDir}/PP-OCRv5_mobile_rec_infer.onnx`
const dictFile = `${modelDir}/ppocrv5_dict.txt`
if (![det, rec, dictFile].every(existsSync)) {
  console.error('模型缺失，先跑 scripts/fetch-ocr-models.mts')
  process.exit(1)
}

const { PaddleOcrService, parseRecognitionDictionary } = await import('paddleocr')
const ort = await import('onnxruntime-node')
const sharp = (await import('sharp')).default

const toAB = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer

const ocr = await PaddleOcrService.createInstance({
  ort,
  modelPreset: 'PP-OCRv5_mobile',
  detection: { modelBuffer: toAB(readFileSync(det)) },
  recognition: { modelBuffer: toAB(readFileSync(rec)), charactersDictionary: parseRecognitionDictionary(readFileSync(dictFile, 'utf8')) },
})

// 渲染文字图（英文，避免依赖中文字体；OCR 字典含 ASCII）
const svg = `<svg width="480" height="96" xmlns="http://www.w3.org/2000/svg"><rect width="480" height="96" fill="#ffffff"/><text x="20" y="64" font-size="44" font-family="sans-serif" fill="#000000">HELLO 123</text></svg>`
const png = await sharp(Buffer.from(svg)).png().toBuffer()
const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })

const res = await ocr.recognize({ width: info.width, height: info.height, data: new Uint8Array(data) })
console.log('OCR 行数:', res.length)
for (const r of res) console.log('  -', r.text)
await ocr.destroy?.()
