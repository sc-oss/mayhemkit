<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

interface Card {
  slot: number
  augmentId: number
  name: string
  rarity: string
  rank: number | null
  tier: string | null
  pick: number | null
  winRate: number | null
  games: number | null
  lowSample: boolean
  recommended: boolean
}

interface Payload {
  visible: boolean
  preview: boolean
  championId: number | null
  championName: string
  championStanding: { winRate: number; rank: number; total: number; tier: string } | null
  cards: Card[]
  stage: number | null
}

const payload = ref<Payload | null>(null)
let off: (() => void) | null = null

function tint(id: number): string {
  const hue = (id * 47) % 360
  return `hsl(${hue}, 55%, 42%)`
}

function pickPct(n: number | null): string {
  return n == null ? '' : `${(n * 100).toFixed(1)}%`
}

onMounted(async () => {
  off = window.hexvv.on('overlay:changed', (p) => (payload.value = p as Payload))
  // 窗口刚创建时首帧消息可能丢，主动拉最近一次数据
  try {
    const last = (await window.hexvv.invoke('overlay:get')) as Payload | null
    if (last && !payload.value) payload.value = last
  } catch {
    /* 忽略 */
  }
})
onUnmounted(() => off?.())
</script>

<template>
  <div class="overlay" v-if="payload?.visible">
    <div class="champ">
      <span class="cname">{{ payload.championName }}</span>
      <span v-if="payload.championStanding" class="crank">
        胜率 {{ (payload.championStanding.winRate * 100).toFixed(1) }}% · #{{ payload.championStanding.rank }}/{{ payload.championStanding.total }}
      </span>
    </div>
    <div class="cards">
      <div
        v-for="c in payload.cards"
        :key="c.slot"
        class="card"
        :class="{ rec: c.recommended }"
      >
        <div class="tile" :style="{ background: tint(c.augmentId) }">{{ c.name.slice(0, 2) }}</div>
        <div class="meta">
          <div class="name">{{ c.name }}</div>
          <div v-if="c.winRate != null" class="wr">{{ (c.winRate * 100).toFixed(1) }}%</div>
          <div v-else class="wr small">胜率暂无</div>
          <div class="rank">
            <span v-if="c.rank != null" class="tier">{{ c.tier }}</span>
            <span v-if="c.rank != null">#{{ c.rank }}</span>
            <span v-else>—</span>
          </div>
          <div class="sub">
            <span v-if="c.pick != null">选取 {{ pickPct(c.pick) }}</span>
            <span v-if="c.games != null"> · {{ c.games }}局</span>
            <span v-if="c.lowSample" class="low">样本少</span>
          </div>
        </div>
      </div>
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
.overlay {
  padding: 6px 12px;
  user-select: none;
}
.champ {
  display: flex;
  gap: 8px;
  align-items: baseline;
  justify-content: center;
  margin-bottom: 4px;
}
.cname {
  font-weight: 700;
  font-size: 13px;
  color: #e6edf3;
  text-shadow: 0 1px 4px #000;
}
.crank {
  color: var(--gold);
  font-size: 11px;
}
.cards {
  display: flex;
  gap: 125px;
}
.card {
  display: flex;
  gap: 6px;
  align-items: center;
  background: rgba(14, 20, 27, 0.92);
  border-radius: 10px;
  padding: 6px 8px;
  flex: 1;
  min-width: 0;
  border: 1px solid rgba(255, 255, 255, 0.08);
}
.card.rec {
  border-color: var(--gold);
}
.tile {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  font-weight: 700;
  color: #fff;
  flex: none;
  font-size: 12px;
}
.meta {
  min-width: 0;
  flex: 1;
  text-align: center;
}
.name {
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wr {
  font-size: 17px;
  font-weight: 700;
  color: var(--good);
  line-height: 1.1;
}
.wr.small {
  font-size: 11px;
  color: var(--muted);
}
.rank {
  font-size: 12px;
  font-weight: 600;
  color: #e6edf3;
}
.tier {
  color: var(--gold);
  margin-right: 4px;
}
.sub {
  font-size: 10px;
  color: var(--muted);
}
.low {
  color: var(--gold);
  margin-left: 4px;
}
</style>
