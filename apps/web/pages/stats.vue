<script setup lang="ts">
import { indexById, rankedAugments, rankedHeroes, tierForRank } from '~/utils/stats'
import { hashColor, pct, shortLabel } from '~/utils/ui'

const { data } = useData()
const { t, ui } = useI18n()

const tab = useState<'champions' | 'augments'>('stats-tab', () => 'champions')
const query = useState('stats-query', () => '')

const championMeta = computed(() => indexById(data.value?.heroes ?? []))
const augmentMeta = computed(() => indexById(data.value?.augments ?? []))

const championRows = computed(() => {
  if (!data.value) return []
  const total = Object.keys(data.value.heroRank).length
  const meta = championMeta.value
  return rankedHeroes(data.value).flatMap((h) => {
    const m = meta.get(h.championId)
    return m
      ? [
          {
            meta: m,
            rank: h.rank,
            win: h.win,
            pick: h.pick,
            tier: tierForRank(h.rank, total),
          },
        ]
      : []
  })
})

const augmentRows = computed(() => {
  if (!data.value) return []
  const meta = augmentMeta.value
  return rankedAugments(data.value).flatMap((a) => {
    const m = meta.get(a.augmentId)
    return m
      ? [{ meta: m, winRank: a.winRank, win: a.win, pick: a.pick }]
      : []
  })
})

const filteredChampions = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return championRows.value
  return championRows.value.filter(
    (c: { meta: { name: string; nameEn: string; id: number } }) =>
      c.meta.name.toLowerCase().includes(q) ||
      c.meta.nameEn.toLowerCase().includes(q) ||
      String(c.meta.id).includes(q),
  )
})

const filteredAugments = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return augmentRows.value
  return augmentRows.value.filter(
    (a: { meta: { name: string; nameEn: string; id: number } }) =>
      a.meta.name.toLowerCase().includes(q) ||
      a.meta.nameEn.toLowerCase().includes(q) ||
      String(a.meta.id).includes(q),
  )
})
</script>

<template>
  <div class="page">
    <div class="page-head">
      <h1>{{ ui.statsTitle }}</h1>
      <p class="page-desc">{{ ui.statsDesc }}</p>
    </div>

    <div class="toolbar">
      <div class="tabs" role="tablist">
        <button
          class="tab"
          :class="{ active: tab === 'champions' }"
          @click="tab = 'champions'"
        >
          {{ ui.heroesTab }}
        </button>
        <button
          class="tab"
          :class="{ active: tab === 'augments' }"
          @click="tab = 'augments'"
        >
          {{ ui.augmentsTab }}
        </button>
      </div>
      <div class="search">
        <input
          v-model="query"
          type="search"
          class="search-input"
          :placeholder="ui.searchPlaceholder"
        />
      </div>
    </div>

    <template v-if="tab === 'champions'">
      <table class="data-table">
        <thead>
          <tr>
            <th class="col-rank">{{ ui.colRank }}</th>
            <th>{{ ui.colName }}</th>
            <th class="num">{{ t.winRate }}</th>
            <th class="num">{{ t.pickRate }}</th>
            <th>{{ ui.colTier }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in filteredChampions" :key="c.meta.id">
            <td><RankBadge :rank="c.rank" /></td>
            <td>
              <NuxtLink :to="`/champions/${c.meta.id}`" class="row-link">
                <span v-if="c.meta.iconUrl" class="mini-icon img">
                  <img :src="c.meta.iconUrl" :alt="c.meta.name" loading="lazy" />
                </span>
                <span
                  v-else
                  class="mini-icon"
                  :style="{ background: hashColor(c.meta.id) }"
                >
                  {{ shortLabel(c.meta.name) }}
                </span>
                <span class="row-name">{{ c.meta.name }}</span>
                <span class="row-sub">{{ c.meta.title || c.meta.nameEn }}</span>
              </NuxtLink>
            </td>
            <td class="num">{{ pct(c.win) }}</td>
            <td class="num">{{ pct(c.pick) }}</td>
            <td><TierBadge :tier="c.tier" /></td>
          </tr>
        </tbody>
      </table>
    </template>

    <template v-else>
      <table class="data-table">
        <thead>
          <tr>
            <th class="col-rank">{{ ui.colRank }}</th>
            <th>{{ ui.colName }}</th>
            <th class="num">{{ t.winRate }}</th>
            <th class="num">{{ t.pickRate }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in filteredAugments" :key="a.meta.id">
            <td><RankBadge :rank="a.winRank" /></td>
            <td>
              <NuxtLink :to="`/augments/${a.meta.id}`" class="row-link">
                <span
                  v-if="a.meta.iconUrl"
                  class="mini-icon img"
                  :class="`rarity-${a.meta.rarity}`"
                >
                  <img :src="a.meta.iconUrl" :alt="a.meta.name" loading="lazy" />
                </span>
                <span
                  v-else
                  class="mini-icon"
                  :class="`rarity-${a.meta.rarity}`"
                  :style="{ background: hashColor(a.meta.id) }"
                >
                  {{ shortLabel(a.meta.name) }}
                </span>
                <span class="row-name">{{ a.meta.name }}</span>
                <span class="row-sub">{{ a.meta.nameEn }}</span>
              </NuxtLink>
            </td>
            <td class="num">{{ pct(a.win) }}</td>
            <td class="num">{{ pct(a.pick) }}</td>
          </tr>
        </tbody>
      </table>
    </template>
  </div>
</template>
