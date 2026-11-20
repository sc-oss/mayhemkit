<script setup lang="ts">
import type { AugmentMeta } from '@mayhemkit/shared'
import { hashColor, pct, shortLabel } from '~/utils/ui'

const props = defineProps<{
  augment: AugmentMeta
  win?: number | null
  pick?: number | null
  winRank?: number | null
  tier?: string
}>()

const { t } = useI18n()

const color = computed(() => hashColor(props.augment.id))
const label = computed(() => shortLabel(props.augment.name))
const hasIcon = computed(() => Boolean(props.augment.iconUrl))

const rarityLabel = computed(() => {
  switch (props.augment.rarity) {
    case 'gold':
      return t.value.rarityGold
    case 'silver':
      return t.value.raritySilver
    case 'prismatic':
      return t.value.rarityPrismatic
    default:
      return props.augment.rarity
  }
})
</script>

<template>
  <NuxtLink :to="`/augments/${augment.id}`" class="tile augment-tile">
    <span
      v-if="hasIcon"
      class="tile-icon img"
      :class="`rarity-${augment.rarity}`"
    >
      <img :src="augment.iconUrl" :alt="augment.name" loading="lazy" />
    </span>
    <span
      v-else
      class="tile-icon"
      :class="`rarity-${augment.rarity}`"
      :style="{ background: color }"
    >
      {{ label }}
    </span>
    <span class="tile-body">
      <span class="tile-name">{{ augment.name }}</span>
      <span class="tile-sub">{{ augment.nameEn }}</span>
    </span>
    <span class="tile-side">
      <span class="rarity-chip" :class="`rarity-${augment.rarity}`">
        {{ rarityLabel }}
      </span>
      <span class="tile-stat">
        <span v-if="win != null" class="tile-wr">{{ pct(win) }}</span>
        <span v-if="pick != null" class="tile-sub">{{ t.pickRate }} {{ pct(pick) }}</span>
      </span>
    </span>
  </NuxtLink>
</template>
