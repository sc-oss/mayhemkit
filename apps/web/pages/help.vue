<script setup lang="ts">
const { pick } = useI18n()

const items = computed(() => [
  {
    q: pick('这个网站是做什么的？', 'What is this site?'),
    a: pick(
      '它是一个数据站，展示英雄与海克斯的胜率、选取率与强度分级，帮助你在海克斯大乱斗中做出更好的选择。',
      'It is a data site showing win rate, pick rate and tier for champions and augments, to help you make better choices in the ARAM mayhem mode.',
    ),
  },
  {
    q: pick('数据多久更新一次？', 'How often does the data update?'),
    a: pick(
      '当前为静态演示数据，由本地模拟引擎在构建期生成，不会实时更新。',
      'This is static demo data generated at build time by a local simulation engine; it does not update in real time.',
    ),
  },
  {
    q: pick('如何阅读英雄详情页？', 'How do I read a champion page?'),
    a: pick(
      '页面顶部是综合战力，下面是每一轮的海克斯 TOP 列表以及跨轮次的聚合海克斯列表。',
      'The top shows standing; below are per-round augment top lists and the cross-round aggregated augment list.',
    ),
  },
  {
    q: pick('遇到问题怎么办？', 'Where can I get help?'),
    a: pick(
      '可以查看攻略页了解思路，或前往下载页查看数据说明。',
      'See the Guide page for strategy, or the Download page for data notes.',
    ),
  },
])
</script>

<template>
  <div class="page">
    <div class="page-head">
      <h1>{{ pick('帮助', 'Help') }}</h1>
      <p class="page-desc">{{ pick('常见问题与使用说明。', 'Frequently asked questions and usage notes.') }}</p>
    </div>

    <section class="section">
      <div class="faq">
        <details v-for="(it, i) in items" :key="i" class="faq-item">
          <summary>{{ it.q }}</summary>
          <p class="prose">{{ it.a }}</p>
        </details>
      </div>
    </section>
  </div>
</template>
