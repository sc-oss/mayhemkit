import type { SiteData } from '~/server/utils/data'

/**
 * 站点数据（快照 + 元信息）。SSG 期间由 /api/data 生成并内联进每个页面的 payload，
 * 客户端不会在运行时发起该请求。
 */
export function useData() {
  return useAsyncData<SiteData>('site-data', () => $fetch<SiteData>('/api/data'))
}
