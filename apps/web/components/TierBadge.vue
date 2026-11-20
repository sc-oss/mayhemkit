<script setup lang="ts">
const props = defineProps<{ tier: string }>()
const cls = computed(() => `tier-${(props.tier || '').toLowerCase()}`)
</script>

<template>
  <span v-if="tier" class="tier-badge" :class="cls">{{ tier }}</span>
</template>
