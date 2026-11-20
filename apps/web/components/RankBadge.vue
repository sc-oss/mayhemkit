<script setup lang="ts">
const props = defineProps<{ rank: number | null }>()

const { tr } = useI18n()

const hasRank = computed(() => props.rank != null && props.rank > 0)
</script>

<template>
  <span
    class="rank-badge"
    :class="{ 'is-top': hasRank && rank === 1, 'is-muted': !hasRank }"
  >
    <template v-if="hasRank">#{{ rank }}</template>
    <template v-else>{{ tr('sampleTooSmall') }}</template>
  </span>
</template>
