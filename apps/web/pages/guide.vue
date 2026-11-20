<script setup lang="ts">
const { t, pick } = useI18n()

const sections = computed(() => [
  {
    title: pick('海克斯选择', 'Augment picking'),
    body: pick(
      '优先选择样本量充足的 S/A 级海克斯。同一海克斯在不同轮次的表现差异很大，请按轮次查看数据，而不是只看聚合。样本低于 500 局的海克斯排名不可靠，不要盲信。',
      'Prefer S/A-tier augments with enough samples. The same augment can differ a lot by round, so check per-round data instead of only the aggregate. Rankings below 500 games are unreliable — do not trust them blindly.',
    ),
  },
  {
    title: pick('出装思路', 'Itemization'),
    body: pick(
      '先保证核心装备成型，再根据对方阵容补防御装或穿透。商店中写入的出装方案按胜率排序，可一键应用，适合新手快速上手。',
      'Finish your core items first, then adapt with defensive or penetration items based on the enemy comp. Item sets in the shop are ordered by win rate and can be applied in one click.',
    ),
  },
  {
    title: pick('轮次节奏', 'Stage rhythm'),
    body: pick(
      '第 1 轮偏向通用选择，第 2–3 轮是拉开差距的关键，第 4 轮补足短板。额外轮（第 5 轮）样本较少，仅作参考。',
      'Round 1 is generic, rounds 2–3 decide most games, and round 4 fills gaps. The extra round has fewer samples and is reference-only.',
    ),
  },
])
</script>

<template>
  <div class="page">
    <div class="page-head">
      <h1>{{ pick('攻略', 'Guide') }}</h1>
      <p class="page-desc">{{ pick('怎么选海克斯与出装，快速上手。', 'How to pick augments and items, quickly.') }}</p>
    </div>

    <section v-for="(s, i) in sections" :key="i" class="section">
      <h2>{{ s.title }}</h2>
      <p class="prose">{{ s.body }}</p>
    </section>

    <section class="section">
      <h2>{{ pick('关于本站数据', 'About the data') }}</h2>
      <p class="prose">
        {{ t.brand }} ——
        {{ pick(
          '数据来自本地模拟引擎（seed=7），通过经验贝叶斯收缩对低样本海克斯做正则化，再按「优于比例」给出 S/A/B/C/D 强度分级。',
          'data comes from a local simulation engine (seed=7), regularizes low-sample augments via empirical Bayes shrinkage, and assigns S/A/B/C/D tiers by the "better-than" fraction.',
        ) }}
      </p>
    </section>
  </div>
</template>
