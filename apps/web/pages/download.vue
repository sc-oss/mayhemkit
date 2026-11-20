<script setup lang="ts">
const { t, pick } = useI18n()
</script>

<template>
  <div class="page">
    <div class="page-head">
      <h1>{{ pick('下载', 'Download') }}</h1>
      <p class="page-desc">{{ pick('数据与离线使用说明。', 'Data and offline usage notes.') }}</p>
    </div>

    <section class="section">
      <h2>{{ pick('数据快照', 'Data snapshot') }}</h2>
      <p class="prose">
        {{ pick(
          '本站在构建期生成全静态页面，所有数据已内联到页面中，无需额外下载即可离线浏览。',
          'This site generates fully static pages at build time; all data is inlined into the pages, so you can browse offline without extra downloads.',
        ) }}
      </p>
    </section>

    <section class="section">
      <h2>{{ pick('数据结构', 'Data format') }}</h2>
      <p class="prose">
        {{ pick(
          '数据快照包含每个英雄的综合战力、分轮次海克斯统计与跨轮次聚合统计；每行记录对局数、收缩后胜率、名次与强度分级。',
          'The snapshot contains per-champion standing, per-round augment stats and cross-round aggregate stats; each row records games, shrunk win rate, rank and tier.',
        ) }}
      </p>
    </section>

    <section class="section">
      <h2>{{ pick('获取方式', 'How to obtain') }}</h2>
      <p class="prose">
        {{ pick(
          '这是静态演示站，不提供独立数据包下载。正式数据接口与客户端缓存策略可参考项目文档。',
          'This is a static demo site and does not provide a standalone data package. See the project docs for the production data API and client caching strategy.',
        ) }}
      </p>
    </section>
  </div>
</template>
