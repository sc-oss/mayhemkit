<script setup lang="ts">
import { heroAugmentList, heroAugmentWinRates, indexById, tierForRank } from '~/utils/stats'
import { hashColor, pct, shortLabel } from '~/utils/ui'
import type { HeroHex } from '@mayhemkit/tencent'

const route = useRoute()
const { data } = useData()
const { t, ui } = useI18n()

const id = computed(() => Number(route.params.id))
const championMeta = computed(() => indexById(data.value?.heroes ?? []))
const augmentMeta = computed(() => indexById(data.value?.augments ?? []))

const meta = computed(() => championMeta.value.get(id.value) ?? null)
const entry = computed(() => data.value?.heroRank[id.value] ?? null)

const total = computed(() =>
  data.value ? Object.keys(data.value.heroRank).length : 0,
)
const tier = computed(() => tierForRank(entry.value?.rank ?? null, total.value))

const recommended = computed(() =>
  data.value ? heroAugmentList(data.value, id.value) : [],
)

const winRates = computed(() =>
  data.value ? heroAugmentWinRates(data.value, id.value) : [],
)

// hero_hex 官方出装/加点：客户端按需加载（构建期不请求）。
const hex = ref<HeroHex | null>(null)
const hexLoading = ref(true)

onMounted(async () => {
  try {
    hex.value = await $fetch<HeroHex | null>(`/api/hero/${id.value}`)
  } catch {
    hex.value = null
  } finally {
    hexLoading.value = false
  }
})

const itemsById = computed(() => {
  const m = new Map<string, string>()
  for (const it of data.value?.items ?? []) m.set(it.id, it.name)
  return m
})

function itemNames(ids: string[] | undefined): string {
  return (ids ?? []).map((x) => itemsById.value.get(x) ?? `#${x}`).join(' · ')
}

const coreItems = computed(() => hex.value?.builds?.core?.[0]?.items ?? [])
const starterItems = computed(() => hex.value?.builds?.start?.[0]?.items ?? [])
const shoesItem = computed(() => hex.value?.builds?.shoes?.[0]?.item ?? null)
const fullItems = computed(() => hex.value?.builds?.full?.[0]?.items ?? [])
const skillOrder = computed(() => {
  const s = hex.value?.skills?.[0]
  const seq = s?.sequences?.[0]?.seq ?? s?.max ?? []
  return seq.join(' → ')
})

function rarityName(rarity: string): string {
  switch (rarity) {
    case 'gold':
      return ui.value.rarityGold
    case 'silver':
      return ui.value.raritySilver
    case 'prismatic':
      return ui.value.rarityPrismatic
    default:
      return rarity
  }
}

function augmentIcon(augmentId: number): string {
  return augmentMeta.value.get(augmentId)?.iconUrl ?? ''
}
</script>

<template>
  <div class="page">
    <div v-if="meta && entry" class="detail">
      <div class="detail-head">
        <span v-if="meta.iconUrl" class="tile-icon lg img">
          <img :src="meta.iconUrl" :alt="meta.name" />
        </span>
        <span
          v-else
          class="tile-icon lg"
          :style="{ background: hashColor(meta.id) }"
        >
          {{ shortLabel(meta.name) }}
        </span>
        <div>
          <h1>{{ meta.name }}</h1>
          <p class="detail-sub">{{ meta.title || meta.nameEn }}</p>
        </div>
      </div>

      <div class="stat-strip">
        <div class="stat-box">
          <div class="stat-label">{{ t.winRate }}</div>
          <div class="stat-value">{{ pct(entry.win) }}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">{{ ui.rankLabel }}</div>
          <div class="stat-value"><RankBadge :rank="entry.rank" /></div>
        </div>
        <div class="stat-box">
          <div class="stat-label">{{ t.pickRate }}</div>
          <div class="stat-value">{{ pct(entry.pick) }}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">{{ ui.colTier }}</div>
          <div class="stat-value"><TierBadge :tier="tier" /></div>
        </div>
      </div>

      <section class="section">
        <h2>{{ t.recommended }}</h2>
        <p class="section-desc">{{ ui.recommendedDesc }}</p>
        <div class="rank-list">
          <div
            v-for="(a, i) in recommended"
            :key="a.augmentId"
            class="rank-row"
          >
            <RankBadge :rank="i + 1" />
            <NuxtLink :to="`/augments/${a.augmentId}`" class="row-link">
              <span
                v-if="augmentIcon(a.augmentId)"
                class="mini-icon img"
                :class="`rarity-${a.rarity}`"
              >
                <img
                  :src="augmentIcon(a.augmentId)"
                  :alt="a.name"
                  loading="lazy"
                />
              </span>
              <span
                v-else
                class="mini-icon"
                :class="`rarity-${a.rarity}`"
                :style="{ background: hashColor(a.augmentId) }"
              >
                {{ shortLabel(a.name) }}
              </span>
              <span class="row-name">{{ a.name }}</span>
            </NuxtLink>
            <span class="rarity-chip" :class="`rarity-${a.rarity}`">
              {{ rarityName(a.rarity) }}
            </span>
          </div>
        </div>
      </section>

      <section class="section">
        <h2>{{ ui.augWinRateTitle }}</h2>
        <p class="section-desc">{{ ui.augWinRateDesc }}</p>
        <div v-if="winRates.length" class="rank-list">
          <div
            v-for="(a, i) in winRates"
            :key="a.augmentId"
            class="rank-row"
          >
            <RankBadge :rank="i + 1" />
            <NuxtLink :to="`/augments/${a.augmentId}`" class="row-link">
              <span
                v-if="augmentIcon(a.augmentId)"
                class="mini-icon img"
                :class="`rarity-${a.rarity}`"
              >
                <img
                  :src="augmentIcon(a.augmentId)"
                  :alt="a.name"
                  loading="lazy"
                />
              </span>
              <span
                v-else
                class="mini-icon"
                :class="`rarity-${a.rarity}`"
                :style="{ background: hashColor(a.augmentId) }"
              >
                {{ shortLabel(a.name) }}
              </span>
              <span class="row-name">{{ a.name }}</span>
            </NuxtLink>
            <span class="rarity-chip" :class="`rarity-${a.rarity}`">
              {{ rarityName(a.rarity) }}
            </span>
            <span class="row-win">{{ (a.winRate * 100).toFixed(1) }}%</span>
            <span class="row-games">{{ a.games }} 局</span>
            <span v-if="a.lowSample" class="row-low">{{ ui.lowSample }}</span>
          </div>
        </div>
        <p v-else class="section-desc">{{ ui.noAramhex }}</p>
      </section>

      <section class="section">
        <h2>{{ ui.buildTitle }}</h2>
        <p class="section-desc">{{ ui.buildDesc }}</p>
        <p v-if="hexLoading" class="section-desc">{{ ui.loadingBuilds }}</p>
        <template v-else-if="hex">
          <div v-if="coreItems.length" class="build-block">
            <span class="build-label">{{ ui.coreLabel }}</span>
            <span class="build-items">{{ itemNames(coreItems) }}</span>
          </div>
          <div v-if="starterItems.length" class="build-block">
            <span class="build-label">{{ ui.starterLabel }}</span>
            <span class="build-items">{{ itemNames(starterItems) }}</span>
          </div>
          <div v-if="shoesItem" class="build-block">
            <span class="build-label">{{ ui.shoesLabel }}</span>
            <span class="build-items">{{ itemNames([shoesItem]) }}</span>
          </div>
          <div v-if="fullItems.length" class="build-block">
            <span class="build-label">{{ ui.fullLabel }}</span>
            <span class="build-items">{{ itemNames(fullItems) }}</span>
          </div>
          <div v-if="skillOrder" class="build-block">
            <span class="build-label">{{ ui.skillLabel }}</span>
            <span class="build-items">{{ skillOrder }}</span>
          </div>
        </template>
        <p v-else class="section-desc">{{ ui.buildFail }}</p>
      </section>
    </div>

    <div v-else class="empty">
      <p>{{ ui.notFound }}</p>
      <NuxtLink to="/" class="btn btn-ghost">{{ ui.backHome }}</NuxtLink>
    </div>
  </div>
</template>
