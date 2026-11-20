<script setup lang="ts">
import { indexById, rankedAugments, rankedHeroes, tierForRank } from '~/utils/stats'

const { data } = useData()
const { t, tr, ui, pick } = useI18n()

const championMeta = computed(() => indexById(data.value?.heroes ?? []))
const augmentMeta = computed(() => indexById(data.value?.augments ?? []))

const topChampions = computed(() => {
  if (!data.value) return []
  const total = Object.keys(data.value.heroRank).length
  const meta = championMeta.value
  return rankedHeroes(data.value)
    .slice(0, 5)
    .flatMap((h) => {
      const m = meta.get(h.championId)
      return m
        ? [
            {
              meta: m,
              rank: h.rank,
              win: h.win,
              tier: tierForRank(h.rank, total),
            },
          ]
        : []
    })
})

const topAugments = computed(() => {
  if (!data.value) return []
  const meta = augmentMeta.value
  return rankedAugments(data.value)
    .slice(0, 5)
    .flatMap((a) => {
      const m = meta.get(a.augmentId)
      return m ? [{ meta: m, win: a.win, pick: a.pick }] : []
    })
})

const faqs = computed(() => [
  {
    q: pick('数据是怎么来的？', 'Where does the data come from?'),
    a: pick(
      '数据来自腾讯官方公开数据源（101.qq.com / mlol.qt.qq.com），每日更新，构建期拉取并内联到静态页面。',
      'Data comes from Tencent official public sources (101.qq.com / mlol.qt.qq.com), updated daily, fetched and inlined into static pages at build time.',
    ),
  },
  {
    q: pick('胜率与选取率怎么理解？', 'What do win rate and pick rate mean?'),
    a: pick(
      '胜率、选取率均为 0–1 的小数（页面显示为百分比）。胜率越高代表该英雄/海克斯越强势，选取率反映热度。',
      'Win rate and pick rate are decimals in 0–1 (shown as percentages). Higher win rate means stronger; pick rate reflects popularity.',
    ),
  },
  {
    q: pick('强度分级 S/A/B/C/D 怎么理解？', 'What do tiers S/A/B/C/D mean?'),
    a: pick(
      '分级由胜率排名在同组中的「优于比例」推导，S 最强、D 最弱。',
      'Tiers derive from how much better a pick is than peers in the same group: S is strongest, D weakest.',
    ),
  },
])
</script>

<template>
  <div class="page">
    <section class="hero">
      <h1 class="hero-brand">{{ t.brand }}</h1>
      <p class="hero-tagline">{{ ui.heroTagline }}</p>
      <p class="hero-sub">{{ ui.heroSub }}</p>
      <div class="hero-actions">
        <NuxtLink to="/stats" class="btn btn-primary">{{ ui.navStats }}</NuxtLink>
        <NuxtLink to="/guide" class="btn btn-ghost">{{ ui.navGuide }}</NuxtLink>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <h2>{{ tr('topChampions') }}</h2>
        <NuxtLink to="/stats" class="link">{{ ui.viewAll }}</NuxtLink>
      </div>
      <p class="section-desc">{{ ui.heroTopDesc }}</p>
      <div class="tile-grid">
        <ChampionTile
          v-for="c in topChampions"
          :key="c.meta.id"
          :champion="c.meta"
          :win="c.win"
          :rank="c.rank"
          :tier="c.tier"
        />
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <h2>{{ tr('topAugments') }}</h2>
        <NuxtLink to="/stats" class="link">{{ ui.viewAll }}</NuxtLink>
      </div>
      <p class="section-desc">{{ ui.augmentTopDesc }}</p>
      <div class="tile-grid">
        <AugmentTile
          v-for="a in topAugments"
          :key="a.meta.id"
          :augment="a.meta"
          :win="a.win"
          :pick="a.pick"
        />
      </div>
    </section>

    <section class="section">
      <h2>{{ ui.howToTitle }}</h2>
      <p class="prose">{{ ui.howToDesc }}</p>
    </section>

    <section class="section">
      <h2>{{ ui.faqTitle }}</h2>
      <div class="faq">
        <details v-for="(f, i) in faqs" :key="i" class="faq-item">
          <summary>{{ f.q }}</summary>
          <p class="prose">{{ f.a }}</p>
        </details>
      </div>
    </section>
  </div>
</template>
