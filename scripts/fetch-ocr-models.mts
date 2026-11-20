// 下载 PP-OCRv5_mobile 的 ONNX 模型 + 字典，供客户端 OCR 识别用。
// 来源：paddleocr-js 官方转换仓（x3zvawq/paddleocr-js-onnx），走 hf-mirror 镜像（国内可访问）。
// 用法：node --import tsx scripts/fetch-ocr-models.mts [outDir]
import { mkdirSync, writeFileSync } from 'node:fs'

const MIRRORS = [
  'https://hf-mirror.com/x3zvawq/paddleocr-js-onnx/resolve/main',
  'https://huggingface.co/x3zvawq/paddleocr-js-onnx/resolve/main',
]
const FILES = [
  ['ppocr_v5_mobile/PP-OCRv5_mobile_det_infer.onnx', 'PP-OCRv5_mobile_det_infer.onnx'],
  ['ppocr_v5_mobile/PP-OCRv5_mobile_rec_infer.onnx', 'PP-OCRv5_mobile_rec_infer.onnx'],
  ['ppocr_v5_mobile/ppocrv5_dict.txt', 'ppocrv5_dict.txt'],
] as const

const outDir = process.argv[2] ?? 'apps/client/resources/paddleocr'
mkdirSync(outDir, { recursive: true })

for (const [path, name] of FILES) {
  let ok = false
  for (const base of MIRRORS) {
    const url = `${base}/${path}`
    process.stdout.write(`下载 ${name} … `)
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(120_000) })
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer())
        writeFileSync(`${outDir}/${name}`, buf)
        console.log(`OK ${(buf.length / 1024 / 1024).toFixed(1)} MB`)
        ok = true
        break
      }
      console.log(`失败 HTTP ${res.status}`)
    } catch (e) {
      console.log(`失败 ${(e as Error).message}`)
    }
  }
  if (!ok) console.log(`[跳过] ${name}`)
}
console.log('完成 ->', outDir)
