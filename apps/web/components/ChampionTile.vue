<script setup lang="ts">
import type { ChampionMeta } from '@mayhemkit/shared'
import { hashColor, pct, shortLabel } from '~/utils/ui'

const props = defineProps<{
  champion: ChampionMeta
  win?: number | null
  pick?: number | null
  rank?: number | null
  tier?: string
}>()

const color = computed(() => hashColor(props.champion.id))
const label = computed(() => shortLabel(props.champion.name))
const hasIcon = computed(() => Boolean(props.champion.iconUrl))
</script>

<template>
  <NuxtLink :to="`/champions/${champion.id}`" class="tile champion-tile">
    <span v-if="hasIcon" class="tile-icon img">
      <img :src="champion.iconUrl" :alt="champion.name" loading="lazy" />
    </span>
    <span v-else class="tile-icon" :style="{ background: color }">{{ label }}</span>
    <span class="tile-body">
      <span class="tile-name">{{ champion.name }}</span>
      <span class="tile-sub">{{ champion.title || champion.nameEn }}</span>
    </span>
    <span class="tile-stat">
      <span v-if="win != null" class="tile-wr">{{ pct(win) }}</span>
      <TierBadge :tier="tier ?? ''" />
      <RankBadge v-if="rank != null && rank > 0" :rank="rank" />
    </span>
  </NuxtLink>
</template>
