/** 腾讯国服公开数据的最小 HTTP 封装：UA、节流、重试、Referer、utf-8-sig。 */

export class FetchError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FetchError'
  }
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36'

// 两次请求之间至少间隔的毫秒数；所有数据源共用，保证低频（对齐 aramhex 的 MIN_INTERVAL=0.35s）。
const MIN_INTERVAL_MS = 350
let lastRequest = 0

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

async function throttle(): Promise<void> {
  const wait = lastRequest + MIN_INTERVAL_MS - Date.now()
  if (wait > 0) await sleep(wait)
  lastRequest = Date.now()
}

export interface GetOptions {
  timeoutMs?: number
  retries?: number
  referer?: string | null
}

/** 带重试/超时/Referer 的 GET，成功返回文本；403/404 直接放弃。 */
export async function get(url: string, opts: GetOptions = {}): Promise<string> {
  const timeoutMs = opts.timeoutMs ?? 20_000
  const retries = opts.retries ?? 2
  let last: unknown = null
  for (let attempt = 0; attempt <= retries; attempt++) {
    await throttle()
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'User-Agent': UA,
          Accept: 'application/json,*/*',
          ...(opts.referer ? { Referer: opts.referer } : {}),
        },
      })
      if (res.status === 200) return await res.text()
      last = new FetchError(`HTTP ${res.status} ${url}`)
      if (res.status === 403 || res.status === 404) break
    } catch (e) {
      last = e
    }
    await sleep(800 * (attempt + 1))
  }
  throw last instanceof Error ? last : new FetchError(String(last))
}

/** 腾讯部分 .js 文件本身就是 JSON；统一按 utf-8-sig 解码后 JSON.parse。 */
export async function getJson(url: string, opts: GetOptions = {}): Promise<unknown> {
  const text = await get(url, opts)
  return JSON.parse(text.replace(/^\uFEFF/, ''))
}
