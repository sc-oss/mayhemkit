<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

interface Payload {
  visible: boolean
  championName: string
  cards: Array<{ augmentId: number; name: string; rank: number | null; tier: string | null; pick: number | null }>
}

const payload = ref<Payload | null>(null)
let off: (() => void) | null = null

onMounted(() => {
  off = window.hexvv.on('overlay:changed', (p) => (payload.value = p as Payload))
})
onUnmounted(() => off?.())
</script>

<template>
  <div class="side" v-if="payload?.visible">
    <div class="head">{{ payload.championName }}</div>
    <div v-for="c in payload.cards" :key="c.augmentId" class="row">
      <span>{{ c.name }}</span>
      <span class="rank">{{ c.rank != null ? `#${c.rank} ${c.tier}` : '—' }}</span>
    </div>
  </div>
</template>

<style>
html,
body {
  background: transparent !important;
  overflow: hidden;
}
</style>

<style scoped>
.side {
  background: rgba(14, 20, 27, 0.92);
  border-radius: 10px;
  padding: 10px;
  width: 220px;
  color: #e6edf3;
}
.head {
  font-weight: 700;
  margin-bottom: 8px;
}
.row {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  padding: 3px 0;
}
.rank {
  color: var(--gold);
}
</style>
