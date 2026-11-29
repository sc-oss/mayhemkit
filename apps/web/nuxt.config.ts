export default defineNuxtConfig({
  ssr: true,
  compatibilityDate: '2024-11-01',

  css: ['~/assets/css/main.css'],

  app: {
    head: {
      title: 'MayhemKit · ARAM Mayhem Helper',
      htmlAttrs: { lang: 'zh-CN' },
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'theme-color', content: '#0e141b' },
        { name: 'color-scheme', content: 'dark' },
        {
          name: 'description',
          content: 'MayhemKit —— 基于数据的海克斯与出装推荐',
        },
      ],
    },
  },

  nitro: {
    prerender: {
      // 英雄/海克斯的 id 来自腾讯官方数据，不再是 1..N，路由靠链接爬取。
      crawlLinks: true,
    },
  },
})
