import { fetchHeroHex, type HeroHex } from '@mayhemkit/tencent'

// 按英雄按需拉取腾讯官方出装/加点，带内存缓存（避免构建期 173 次请求）。
const cache = new Map<string, HeroHex | null>()

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) return null
  if (cache.has(id)) return cache.get(id)
  let hex: HeroHex | null = null
  try {
    hex = await fetchHeroHex(id)
  } catch {
    hex = null
  }
  cache.set(id, hex)
  return hex
})
