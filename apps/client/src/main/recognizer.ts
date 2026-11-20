import { existsSync, readFileSync } from 'node:fs'
import type { CapturedFrame, Rect } from './capture'
import {
  matchAugment,
  gateBrightness,
  gateLikely,
  type AugmentDictEntry,
  type GateRegion,
  DEFAULT_TITLE_REGIONS,
} from './match'

export type {
  AugmentDictEntry,
  GateRegion,
} from './match'
export {
  normalize,
  levenshtein,
  similarity,
  matchAugment,
  gateBrightness,
  gateLikely,
  DEFAULT_TITLE_REGIONS,
} from './match'

export interface RecognizedAugment {
  augmentId: number
  slot: number
  name: string
  confidence: number
}

export interface RecognitionResult {
  augments: RecognizedAugment[]
  diagnostics: string[]
}

// ---------- OCR 模型布局（paddleocr v1.2.x + PP-OCRv5_mobile） ----------

const MODEL_FILES = {
  det: 'PP-OCRv5_mobile_det_infer.onnx',
  rec: 'PP-OCRv5_mobile_rec_infer.onnx',
  dict: 'ppocrv5_dict.txt',
} as const

interface OcrLine {
  text: string
  score: number
  /** 行中心 y（相对输入图） */
  y: number
}

interface OcrEngine {
  recognize(width: number, height: number, data: Uint8Array): Promise<OcrLine[]>
}

interface LoadedOcr {
  engine: OcrEngine
  sharp: any
}

let loaded: LoadedOcr | null = null
let ocrState: 'unloaded' | 'ready' | 'unavailable' = 'unloaded'

function toArrayBuffer(buf: Buffer): ArrayBuffer {
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer
}

/** 取行中心 y：box 是四角点数组时求平均；是 Box 对象时取 y + height/2。 */
function lineY(l: any): number {
  const box = l?.box
  if (Array.isArray(box) && box.length) {
    if (Array.isArray(box[0])) {
      let ys = 0
      let n = 0
      for (const p of box) {
        if (Array.isArray(p) && typeof p[1] === 'number') {
          ys += p[1]
          n++
        }
      }
      if (n) return ys / n
    } else if (typeof box[1] === 'number' && typeof box[3] === 'number') {
      return (box[1] + box[3]) / 2
    }
  }
  if (box && typeof box === 'object') {
    const y = Number(box.y)
    const h = Number(box.height)
    if (Number.isFinite(y)) return Number.isFinite(h) ? y + h / 2 : y
  }
  return 0
}

function resolveModelDir(): string {
  const candidates = [
    process.env.HEXVV_PADDLEOCR_MODEL_DIR,
    `${process.cwd()}/resources/paddleocr`,
    `${process.cwd()}/apps/client/resources/paddleocr`,
  ].filter(Boolean) as string[]
  return (
    candidates.find(
      (d) => existsSync(`${d}/${MODEL_FILES.det}`) && existsSync(`${d}/${MODEL_FILES.rec}`) && existsSync(`${d}/${MODEL_FILES.dict}`),
    ) ?? (candidates[0] as string)
  )
}

async function tryLoadOcr(): Promise<LoadedOcr | null> {
  try {
    const paddle = 'paddleocr'
    const ort = 'onnxruntime-node'
    const sharpName = 'sharp'
    const [paddleOcr, onnx, sharpMod] = await Promise.all([import(paddle), import(ort), import(sharpName)])
    return buildLoadedOcr(paddleOcr, onnx, sharpMod)
  } catch {
    return null
  }
}

function buildLoadedOcr(paddleOcr: any, onnx: any, sharpMod: any): LoadedOcr {
  const modelDir = resolveModelDir()
  const { PaddleOcrService, parseRecognitionDictionary } = paddleOcr

  // 单线程执行，避免跟游戏抢 CPU（对齐 aramhex 的做法）。
  const ort = new Proxy(onnx, {
    get(t, k) {
      if (k !== 'InferenceSession') return Reflect.get(t, k)
      const create = t.InferenceSession.create.bind(t.InferenceSession)
      return new Proxy(t.InferenceSession, {
        get(tt, kk) {
          if (kk !== 'create') return Reflect.get(tt, kk)
          return (m: unknown, o: Record<string, unknown>) =>
            create(m, { ...o, intraOpNumThreads: 1, interOpNumThreads: 1, executionMode: 'sequential' })
        },
      })
    },
  })

  const dict = parseRecognitionDictionary(readFileSync(`${modelDir}/${MODEL_FILES.dict}`, 'utf8'))

  let service: any
  const ready = (async () => {
    service = await PaddleOcrService.createInstance({
      ort,
      modelPreset: 'PP-OCRv5_mobile',
      detection: { modelBuffer: toArrayBuffer(readFileSync(`${modelDir}/${MODEL_FILES.det}`)) },
      recognition: {
        modelBuffer: toArrayBuffer(readFileSync(`${modelDir}/${MODEL_FILES.rec}`)),
        charactersDictionary: dict,
      },
    })
  })()

  const engine: OcrEngine = {
    async recognize(width, height, data) {
      await ready
      const res = await service.recognize({ width, height, data })
      if (!Array.isArray(res)) return []
      return res
        .map((l: any) => ({
          text: String(l.text ?? '').replace(/\s+/g, ' ').trim(),
          score: Number(l.score ?? l.confidence ?? 0),
          y: lineY(l),
        }))
        .filter((l: OcrLine) => l.text)
    },
  }

  return { engine, sharp: sharpMod.default ?? sharpMod }
}

export async function ensureOcr(): Promise<boolean> {
  if (ocrState === 'unloaded') {
    loaded = await tryLoadOcr()
    ocrState = loaded ? 'ready' : 'unavailable'
  }
  return ocrState === 'ready'
}

// ---------- 识别器 ----------

export interface Recognizer {
  recognize(frame: CapturedFrame, gameRect: Rect | null, regions?: GateRegion[]): Promise<RecognitionResult>
}

export function createRecognizer(dictProvider: () => AugmentDictEntry[]): Recognizer {
  return {
    async recognize(frame, _gameRect, regions = DEFAULT_TITLE_REGIONS) {
      if (frame.width === 0 || frame.height === 0) {
        return { augments: [], diagnostics: ['截图为空'] }
      }
      const gate = gateBrightness(frame, regions)
      if (!gateLikely(gate)) {
        return { augments: [], diagnostics: ['未检测到三选一'] }
      }
      if (!(await ensureOcr())) {
        return { augments: [], diagnostics: ['识别模型未加载（未安装 onnxruntime-node/paddleocr 或缺少模型文件）'] }
      }

      const texts = await ocrTitleStrips(frame, regions, loaded!)
      const dict = dictProvider()
      const used = new Set<number>()
      const augments: RecognizedAugment[] = []
      for (let slot = 0; slot < texts.length; slot++) {
        const m = matchAugment(texts[slot] ?? '', dict)
        if (m && !used.has(m.id)) {
          used.add(m.id)
          augments.push({ augmentId: m.id, slot, name: m.name, confidence: m.confidence })
        }
      }
      return { augments, diagnostics: augments.length ? [] : ['识别到文字但未匹配到海克斯'] }
    },
  }
}

/** 裁剪 3 条标题 → 纵向拼到一张白底画布 → 单次 OCR → 按 y 切回槽位。 */
async function ocrTitleStrips(frame: CapturedFrame, regions: GateRegion[], ocr: LoadedOcr): Promise<string[]> {
  const sharp = ocr.sharp
  const strips: Array<{ top: number; bottom: number; buffer: Buffer; width: number; height: number }> = []
  let maxW = 0
  let totalH = 0
  const gap = Math.max(24, Math.round(frame.height * 0.02))
  for (const r of regions) {
    const left = Math.round(r.x * frame.width)
    const top = Math.round(r.y * frame.height)
    const w = Math.max(1, Math.round(r.w * frame.width))
    const h = Math.max(1, Math.round(r.h * frame.height))
    const { data, info } = await sharp(frame.buffer, { raw: { width: frame.width, height: frame.height, channels: 4 } })
      .extract({ left, top, width: w, height: h })
      .resize({ width: Math.max(120, w * 2) })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    strips.push({ top: totalH, bottom: totalH + info.height, buffer: data, width: info.width, height: info.height })
    maxW = Math.max(maxW, info.width)
    totalH += info.height + gap
  }

  const canvas = await sharp({ create: { width: maxW, height: totalH, channels: 4, background: '#ffffff' } })
    .composite(
      strips.map((s) => ({
        input: s.buffer,
        // 关键：s.buffer 是原始像素，不是编码图片，必须显式告诉 sharp 它是 raw
        raw: { width: s.width, height: s.height, channels: 4 },
        left: Math.round((maxW - s.width) / 2),
        top: s.top,
      })),
    )
    .raw()
    .toBuffer({ resolveWithObject: true })

  const lines = await ocr.engine.recognize(canvas.info.width, canvas.info.height, new Uint8Array(canvas.data))
  return strips.map((s) =>
    lines
      .filter((l) => l.y >= s.top && l.y <= s.bottom)
      .map((l) => l.text)
      .join(' '),
  )
}
