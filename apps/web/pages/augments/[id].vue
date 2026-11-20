<script setup lang="ts">
import { bestHeroesForAugment, indexById } from '~/utils/stats'
import { hashColor, pct, shortLabel } from '~/utils/ui'

const route = useRoute()
const { data } = useData()
const { t, ui } = useI18n()

const id = computed(() => Number(route.params.id))
const championMeta = computed(() => indexById(data.value?.heroes ?? []))
const augmentMeta = computed(() => indexById(data.value?.augments ?? []))

const meta = computed(() => augmentMeta.value.get(id.value) ?? null)
const entry = computed(() => data.value?.augmentRank[id.value] ?? null)

const best = computed(() =>
  data.value ? bestHeroesForAugment(data.value, id.value) : [],
)

const rarityLabel = computed(() => {
  if (!meta.value) return ''
  switch (meta.value.rarity) {
    case 'gold':
      return ui.value.rarityGold
    case 'silver':
      return ui.value.raritySilver
    case 'prismatic':
      return ui.value.rarityPrismatic
    default:
      return meta.value.rarity
  }
})

function championIcon(championId: number): string {
  return championMeta.value.get(championId)?.iconUrl ?? ''
}
</script>

<template>
  <div class="page">
    <div v-if="meta && entry" class="detail">
      <div class="detail-head">
        <span
          v-if="meta.iconUrl"
          class="tile-icon lg img"
          :class="`rarity-${meta.rarity}`"
        >
          <img :src="meta.iconUrl" :alt="meta.name" />
        </span>
        <span
          v-else
          class="tile-icon lg"
          :class="`rarity-${meta.rarity}`"
          :style="{ background: hashColor(meta.id) }"
        >
          {{ shortLabel(meta.name) }}
        </span>
        <div>
          <h1>{{ meta.name }}</h1>
          <p class="detail-sub">{{ meta.nameEn }}</p>
          <span class="rarity-chip" :class="`rarity-${meta.rarity}`">
            {{ rarityLabel }}
          </span>
        </div>
      </div>

      <div class="stat-strip">
        <div class="stat-box">
          <div class="stat-label">{{ t.winRate }}</div>
          <div class="stat-value">{{ pct(entry.win) }}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">{{ t.pickRate }}</div>
          <div class="stat-value">{{ pct(entry.pick) }}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">{{ ui.rankLabel }}</div>
          <div class="stat-value"><RankBadge :rank="entry.winRank" /></div>
        </div>
      </div>

      <section class="section">
        <h2>{{ ui.bestOnTitle }}</h2>
        <p class="section-desc">{{ ui.bestOnDesc }}</p>
        <div class="rank-list">
          <div
            v-for="(c, i) in best.slice(0, 8)"
            :key="c.championId"
            class="rank-row"
          >
            <RankBadge :rank="i + 1" />
            <NuxtLink :to="`/champions/${c.championId}`" class="row-link">
              <span
                v-if="championIcon(c.championId)"
                class="mini-icon img"
              >
                <img
                  :src="championIcon(c.championId)"
                  :alt="c.name"
                  loading="lazy"
                />
              </span>
              <span
                v-else
                class="mini-icon"
                :style="{ background: hashColor(c.championId) }"
              >
                {{ shortLabel(c.name) }}
              </span>
              <span class="row-name">{{ c.name }}</span>
            </NuxtLink>
          </div>
        </div>
      </section>
    </div>

    <div v-else class="empty">
      <p>{{ ui.notFound }}</p>
      <NuxtLink to="/" class="btn btn-ghost">{{ ui.backHome }}</NuxtLink>
    </div>
  </div>
</template>
