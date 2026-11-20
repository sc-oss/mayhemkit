<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { showToast } from '../toast'

interface Region {
  x: number
  y: number
  w: number
  h: number
}

const router = useRouter()
const imgSrc = ref('')
const error = ref('')
const resInfo = ref('')
const message = ref('')
const saving = ref(false)
const imgEl = ref<HTMLImageElement | null>(null)

const regions = ref<Array<Region | null>>([null, null, null])
const current = ref(0)
const drawing = ref(false)
const start = ref({ x: 0, y: 0 })
const cur = ref({ x: 0, y: 0 })

const boxes = computed(() =>
  regions.value
    .map((r, i) => (r ? { ...r, i } : null))
    .filter((r): r is Region & { i: number } => r != null),
)

const currentRect = computed(() => {
  if (!drawing.value) return null
  return {
    x: Math.min(start.value.x, cur.value.x),
    y: Math.min(start.value.y, cur.value.y),
    w: Math.abs(cur.value.x - start.value.x),
    h: Math.abs(cur.value.y - start.value.y),
  }
})

const allDone = computed(() => regions.value.every((r) => r != null))

function clamp(n: number): number {
  return Math.min(1, Math.max(0, n))
}

function toImg(e: MouseEvent): { x: number; y: number } {
  const img = imgEl.value
  if (!img) return { x: 0, y: 0 }
  const rect = img.getBoundingClientRect()
  return {
    x: clamp((e.clientX - rect.left) / rect.width),
    y: clamp((e.clientY - rect.top) / rect.height),
  }
}

function onDown(e: MouseEvent) {
  if (current.value >= 3) return
  drawing.value = true
  start.value = toImg(e)
  cur.value = start.value
  // 拖拽期间监听 window，松手不管落在哪都能提交
  window.addEventListener('mousemove', onWinMove)
  window.addEventListener('mouseup', onWinUp, { once: true })
}

function onWinMove(e: MouseEvent) {
  if (!drawing.value) return
  cur.value = toImg(e)
}

function onWinUp() {
  window.removeEventListener('mousemove', onWinMove)
  if (!drawing.value) return
  const rect = {
    x: Math.min(start.value.x, cur.value.x),
    y: Math.min(start.value.y, cur.value.y),
    w: Math.abs(cur.value.x - start.value.x),
    h: Math.abs(cur.value.y - start.value.y),
  }
  drawing.value = false
  if (rect.w < 0.01 || rect.h < 0.01) return
  const next = [...regions.value]
  next[current.value] = { x: rect.x, y: rect.y, w: rect.w, h: rect.h }
  regions.value = next
  current.value++
}

function boxStyle(r: Region): Record<string, string> {
  return {
    left: `${(r.x * 100).toFixed(2)}%`,
    top: `${(r.y * 100).toFixed(2)}%`,
    width: `${(r.w * 100).toFixed(2)}%`,
    height: `${(r.h * 100).toFixed(2)}%`,
  }
}

async function save() {
  if (saving.value) return
  const list = regions.value.filter((r): r is Region => r != null)
  if (list.length < 3) {
    message.value = `还有 ${3 - list.length} 个区域没画`
    return
  }
  saving.value = true
  message.value = '保存中…'
  try {
    // 关键：regions 是 Vue 响应式代理，直接传 IPC 会报 "An object could not be cloned"，
    // 这里转成纯对象再传。
    const plain = list.map((r) => ({ x: Number(r.x), y: Number(r.y), w: Number(r.w), h: Number(r.h) }))
    await window.hexvv.invoke('prefs:set', { titleRegions: plain })
    showToast('标定已保存，识别将使用新区域')
    router.push('/')
  } catch (e) {
    message.value = `保存失败：${e instanceof Error ? e.message : String(e)}`
    saving.value = false
  }
}

function reset() {
  regions.value = [null, null, null]
  current.value = 0
}

onMounted(async () => {
  const r = (await window.hexvv.invoke('calibrate:capture')) as { dataUrl: string; width: number; height: number } | null
  if (!r) {
    error.value = '截屏失败：请确保游戏在运行且为无边框/窗口模式，再重试。'
    return
  }
  imgSrc.value = r.dataUrl
  resInfo.value = `${r.width} × ${r.height}`
})

onUnmounted(() => {
  window.removeEventListener('mousemove', onWinMove)
})
</script>

<template>
  <div class="cal">
    <header class="cal-head">
      <h1>标定三选一区域</h1>
      <button class="btn ghost" @click="router.push('/')">返回</button>
    </header>

    <p class="hint">
      {{
        current >= 3
          ? '三个区域已画好，点「保存」生效。'
          : `请在截图上拖拽框住第 ${current + 1} 张海克斯卡的标题条（已画 ${boxes.length}/3）`
      }}
      <span v-if="resInfo" class="dim"> · {{ resInfo }}</span>
    </p>

    <div v-if="error" class="err">{{ error }}</div>

    <div v-else-if="imgSrc" class="stage">
      <div
        class="img-wrap"
        @mousedown="onDown"
      >
        <img ref="imgEl" :src="imgSrc" draggable="false" alt="游戏截图" />
        <div
          v-for="b in boxes"
          :key="b.i"
          class="box"
          :style="boxStyle(b)"
        >
          <span class="box-num">{{ b.i + 1 }}</span>
        </div>
        <div v-if="currentRect" class="box drawing" :style="boxStyle(currentRect)" />
      </div>

      <div class="actions">
        <span v-if="message" class="msg">{{ message }}</span>
        <button class="btn" @click="reset">重置</button>
        <button class="btn primary" :disabled="!allDone || saving" @click="save">保存</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cal {
  padding: 16px;
  max-width: 1100px;
  margin: 0 auto;
}
.cal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
.cal-head h1 {
  font-size: 18px;
  margin: 0;
}
.hint {
  color: var(--muted);
  margin: 0 0 12px;
}
.dim {
  color: var(--muted);
  opacity: 0.7;
}
.err {
  color: var(--bad);
  margin: 12px 0;
}
.stage {
  background: #000;
  border-radius: 10px;
  padding: 12px;
  overflow: auto;
}
.img-wrap {
  position: relative;
  display: inline-block;
  line-height: 0;
  user-select: none;
  cursor: crosshair;
}
.img-wrap img {
  display: block;
  max-width: 100%;
  max-height: 72vh;
  width: auto;
  height: auto;
}
.box {
  position: absolute;
  border: 2px solid var(--accent);
  background: rgba(108, 140, 255, 0.15);
  pointer-events: none;
}
.box.drawing {
  border-style: dashed;
  border-color: var(--accent-2);
}
.box-num {
  position: absolute;
  top: -22px;
  left: -2px;
  font-size: 12px;
  color: var(--accent-2);
  font-weight: 700;
}
.actions {
  margin-top: 12px;
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: flex-end;
}
.msg {
  margin-right: auto;
  color: var(--accent-2);
  font-size: 13px;
}
</style>
