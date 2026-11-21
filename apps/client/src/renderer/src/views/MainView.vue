<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

interface Status {
  locale: string
  dataLoaded: boolean
  lcuConnected: boolean
  lcuBlocked: boolean
  phase: string | null
  stage: string
  championId: number | null
  championName: string
  itemSetStatus: string | null
  account: { signedIn: boolean; name: string; plan: string; expiresAt: number | null; entitled: boolean; offline: boolean; reason: string | null }
  dataVersion: string
  recognizerReady: boolean
}

interface AugmentRec {
  id: number
  name: string
  winRate: number
  games: number
  lowSample: boolean
}

interface ChampionDetail {
  championId: number
  championName: string
  standing: { winRate: number; rank: number; total: number; tier: string } | null
  builds: { start: string[]; core: string[]; shoes: string | null; full: string[] }
  skills: { max: string[]; sequence: string[] } | null
  items: Record<string, string>
  augments: { prismatic: AugmentRec[]; gold: AugmentRec[]; silver: AugmentRec[] }
}

type TabKey = 'build' | 'augment' | 'tools' | 'settings'

const api = window.hexvv
const router = useRouter()

const tab = ref<TabKey>('build')
const detail = ref<ChampionDetail | null>(null)
const detailLoading = ref(false)

const status = reactive<Status>({
  locale: 'zh-CN',
  dataLoaded: false,
  lcuConnected: false,
  lcuBlocked: false,
  phase: null,
  stage: 'disconnected',
  championId: null,
  championName: '',
  itemSetStatus: null,
  account: { signedIn: false, name: '', plan: 'none', expiresAt: null, entitled: false, offline: false, reason: null },
  dataVersion: '',
  recognizerReady: false,
})

const form = reactive({ name: '', password: '', code: '', apiBase: '', publicKey: '', language: 'auto', gameDir: '' })
const busy = ref(false)
const message = ref('')
const captureInfo = ref('')

let off: (() => void) | null = null

const rarityGroups: Array<{ key: 'prismatic' | 'gold' | 'silver'; label: string }> = [
  { key: 'prismatic', label: '棱彩' },
  { key: 'gold', label: '黄金' },
  { key: 'silver', label: '白银' },
]

async function refreshStatus() {
  const s = (await api.invoke('status:get')) as Status
  Object.assign(status, s)
}

async function loadPrefs() {
  const p = (await api.invoke('prefs:get')) as Record<string, unknown>
  form.apiBase = String(p.apiBase ?? '')
  form.publicKey = String(p.licensePublicKey ?? '')
  form.language = String(p.language ?? 'auto')
  form.gameDir = String(p.gameDir ?? '')
}

async function loadDetail() {
  const id = status.championId
  if (!id) {
    detail.value = null
    return
  }
  detailLoading.value = true
  try {
    detail.value = (await api.invoke('champion:detail', id)) as ChampionDetail | null
  } catch {
    detail.value = null
  } finally {
    detailLoading.value = false
  }
}

async function act(fn: () => Promise<unknown>) {
  busy.value = true
  message.value = ''
  try {
    const r = (await fn()) as { ok?: boolean; error?: string; recoveryKey?: string }
    if (r && r.ok === false) message.value = r.error ?? '失败'
    else if (r && r.recoveryKey) message.value = `注册成功，恢复密钥：${r.recoveryKey}（请妥善保存）`
    else message.value = '成功'
    await refreshStatus()
  } catch (e) {
    message.value = String(e)
  } finally {
    busy.value = false
  }
}

function savePref(patch: Record<string, unknown>): void {
  void api.invoke('prefs:set', patch)
}

async function previewOverlay(): Promise<void> {
  await api.invoke('overlay:preview')
}

async function fixWindowMode(): Promise<void> {
  captureInfo.value = JSON.stringify(await api.invoke('game:fix-window-mode'))
}

async function detectLcu(): Promise<void> {
  const d = (await api.invoke('lcu:detect')) as { authFound: boolean; gameDir: string | null; processCount: number; commandLineOk: boolean }
  captureInfo.value = `进程数 ${d.processCount} · 命令行可读 ${d.commandLineOk ? '是' : '否'} · 凭据 ${d.authFound ? '已获取 ✓' : '未获取 ✗'} · 目录 ${d.gameDir ?? '未知'}`
}

function saveGameDir(): void {
  const g = form.gameDir.trim()
  savePref({ gameDir: g || null })
  message.value = g ? '游戏目录已保存，点「检测 LCU」验证' : '已清空游戏目录，恢复自动检测'
  void refreshStatus()
}

async function autoDetectGameDir(): Promise<void> {
  const d = (await api.invoke('lcu:detect')) as { gameDir: string | null }
  if (d.gameDir) {
    form.gameDir = d.gameDir
    savePref({ gameDir: d.gameDir })
    message.value = `已自动填入：${d.gameDir}`
    void refreshStatus()
  } else {
    message.value = '没检测到目录，请手动填写'
  }
}

async function selfcheckCapture(): Promise<void> {
  captureInfo.value = JSON.stringify(await api.invoke('capture:manual'))
}

async function debugRecognize(): Promise<void> {
  captureInfo.value = '识别自检中…'
  try {
    const r = (await api.invoke('recognize:debug')) as {
      ok?: boolean
      error?: string
      dir?: string
      frameW?: number
      frameH?: number
      diagnostics?: string[]
      augments?: Array<{ name: string }>
    }
    if (!r?.ok) {
      captureInfo.value = `识别自检失败：${r?.error ?? '未知'}`
      return
    }
    const found = r.augments?.length ? r.augments.map((a) => a.name).join('、') : '没识别到卡片'
    captureInfo.value = `截图 ${r.frameW}×${r.frameH} · ${found} · 诊断：${(r.diagnostics ?? []).join(' / ') || '无'} · 已存 ${r.dir}`
  } catch (e) {
    captureInfo.value = `识别自检失败：${e instanceof Error ? e.message : String(e)}`
  }
}

function itemText(ids: string[]): string {
  const map = detail.value?.items ?? {}
  return ids.map((id) => map[id] ?? id).join(' · ')
}

watch(
  () => status.championId,
  () => void loadDetail(),
)

onMounted(async () => {
  await refreshStatus()
  await loadPrefs()
  await loadDetail()
  off = api.on('status:changed', (s) => Object.assign(status, s as Status))
})

onUnmounted(() => off?.())
</script>

<template>
  <div class="main">
    <header class="brand">
      <div class="logo">vv</div>
      <div>
        <div class="title">海克斯大乱斗助手</div>
        <div class="muted">数据 {{ status.dataLoaded ? status.dataVersion : '加载中' }} · 识别模型 {{ status.recognizerReady ? '已就绪' : '未加载' }}</div>
      </div>
    </header>

    <section class="card status-card">
      <div class="row">
        <span class="dot" :class="status.lcuConnected ? 'ok' : status.lcuBlocked ? 'warn' : 'off'" />
        <span>{{ status.lcuConnected ? '已连接游戏客户端' : status.lcuBlocked ? '读不到凭据（可能需管理员）' : '等待进入游戏' }}</span>
      </div>
      <div class="muted">
        阶段：{{ status.phase ?? '—' }}
        <template v-if="status.championId"> · 英雄：{{ status.championName }}</template>
      </div>
      <div v-if="status.itemSetStatus" class="muted">配装：{{ status.itemSetStatus }}</div>
    </section>

    <div class="tab-body">
      <!-- 1. 出装与加点 -->
      <section v-if="tab === 'build'" class="card">
        <template v-if="detail">
          <div class="detail-head">
            <span class="cname">{{ detail.championName }}</span>
            <span v-if="detail.standing" class="muted">
              胜率 {{ (detail.standing.winRate * 100).toFixed(1) }}% · #{{ detail.standing.rank }}/{{ detail.standing.total }} · {{ detail.standing.tier }}
            </span>
          </div>
          <div v-if="detail.builds.start.length" class="build-row"><span class="blabel">出门装</span><span>{{ itemText(detail.builds.start) }}</span></div>
          <div v-if="detail.builds.core.length" class="build-row"><span class="blabel">核心装</span><span>{{ itemText(detail.builds.core) }}</span></div>
          <div v-if="detail.builds.shoes" class="build-row"><span class="blabel">鞋子</span><span>{{ itemText([detail.builds.shoes]) }}</span></div>
          <div v-if="detail.builds.full.length" class="build-row"><span class="blabel">完整装</span><span>{{ itemText(detail.builds.full) }}</span></div>
          <div v-if="detail.skills" class="build-row">
            <span class="blabel">加点</span>
            <span>{{ detail.skills.sequence.join(' → ') || detail.skills.max.join(' → ') }}</span>
          </div>
          <p v-if="!detail.builds.core.length && !detail.skills" class="muted">暂无该英雄的出装/加点数据。</p>
        </template>
        <p v-else class="muted">{{ detailLoading ? '加载中…' : '选人阶段会自动显示当前英雄的出装与加点。' }}</p>
      </section>

      <!-- 2. 海克斯选择 -->
      <section v-else-if="tab === 'augment'" class="card">
        <template v-if="detail">
          <div class="detail-head">
            <span class="cname">{{ detail.championName }}</span>
            <span class="muted">按胜率各取前 5</span>
          </div>
          <div v-for="g in rarityGroups" :key="g.key" class="rar-group">
            <div class="rar-title" :class="g.key">{{ g.label }}</div>
            <div v-for="(a, i) in detail.augments[g.key]" :key="a.id" class="aug-row">
              <span class="aug-rank">{{ i + 1 }}</span>
              <span class="aug-name">{{ a.name }}</span>
              <span class="aug-wr">{{ (a.winRate * 100).toFixed(1) }}%</span>
              <span class="aug-games">{{ a.games }}局</span>
              <span v-if="a.lowSample" class="aug-low">样本少</span>
            </div>
            <div v-if="!detail.augments[g.key].length" class="muted small">暂无数据</div>
          </div>
        </template>
        <p v-else class="muted">{{ detailLoading ? '加载中…' : '选人阶段会自动显示当前英雄的海克斯推荐。' }}</p>
      </section>

      <!-- 3. 工具栏 -->
      <section v-else-if="tab === 'tools'" class="card">
        <label class="muted small">游戏目录（含 lockfile 的 LoL 安装目录；提示“读不到凭据”时填这里）</label>
        <div class="inline">
          <input v-model="form.gameDir" placeholder="C:\Riot Games\League of Legends" />
          <button class="secondary" @click="saveGameDir">保存</button>
          <button class="secondary" @click="autoDetectGameDir">自动</button>
        </div>
        <div class="grid">
          <button @click="previewOverlay">预览浮窗</button>
          <button class="secondary" @click="fixWindowMode">改成无边框</button>
        </div>
        <div class="grid">
          <button class="secondary" @click="detectLcu">检测 LCU</button>
          <button class="secondary" @click="selfcheckCapture">自检截图</button>
        </div>
        <button class="secondary" @click="debugRecognize">识别自检（存截图，三选一时点）</button>
        <button class="secondary" @click="router.push('/calibrate')">标定三选一区域</button>
        <div v-if="captureInfo" class="muted small">{{ captureInfo }}</div>
        <button class="secondary" @click="api.invoke('app:open-logs')">打开日志目录</button>
      </section>

      <!-- 4. 设置栏 -->
      <section v-else class="card">
        <h3>设置</h3>
        <label class="field">
          <span>接口地址</span>
          <input v-model="form.apiBase" @change="savePref({ apiBase: form.apiBase })" />
        </label>
        <label class="field">
          <span>授权公钥（Ed25519 PEM）</span>
          <input v-model="form.publicKey" @change="savePref({ licensePublicKey: form.publicKey })" />
        </label>
        <label class="field">
          <span>语言</span>
          <select v-model="form.language" @change="savePref({ language: form.language })">
            <option value="auto">跟随游戏</option>
            <option value="zh-CN">简体中文</option>
            <option value="en-US">English</option>
          </select>
        </label>

        <h3 class="mt">账号</h3>
        <template v-if="status.account.signedIn">
          <div>{{ status.account.name }} · {{ status.account.plan }}</div>
          <div class="muted small">{{ status.account.entitled ? '已开通' : status.account.offline ? '离线，使用本地凭证' : '未开通' }}</div>
          <div class="grid">
            <input v-model="form.code" placeholder="激活码" />
            <button :disabled="busy" @click="act(() => api.invoke('account:redeem', form.code))">兑换</button>
          </div>
          <button class="secondary" @click="act(() => api.invoke('account:logout'))">退出登录</button>
        </template>
        <template v-else>
          <div class="grid">
            <input v-model="form.name" placeholder="账号名" />
            <input v-model="form.password" type="password" placeholder="密码" />
          </div>
          <div class="grid">
            <button :disabled="busy" @click="act(() => api.invoke('account:login', form.name, form.password))">登录</button>
            <button class="secondary" :disabled="busy" @click="act(() => api.invoke('account:register', form.name, form.password))">注册</button>
          </div>
        </template>
        <div v-if="message" class="msg">{{ message }}</div>
      </section>
    </div>

    <nav class="tabbar">
      <button :class="{ active: tab === 'build' }" @click="tab = 'build'">出装与加点</button>
      <button :class="{ active: tab === 'augment' }" @click="tab = 'augment'">海克斯选择</button>
      <button :class="{ active: tab === 'tools' }" @click="tab = 'tools'">工具栏</button>
      <button :class="{ active: tab === 'settings' }" @click="tab = 'settings'">设置栏</button>
    </nav>
  </div>
</template>

<style scoped>
.main {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100vh;
  box-sizing: border-box;
  max-width: 520px;
  margin: 0 auto;
}
.brand {
  display: flex;
  align-items: center;
  gap: 12px;
}
.logo {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  display: grid;
  place-items: center;
  font-weight: 700;
}
.title {
  font-size: 16px;
  font-weight: 600;
}
h3 {
  margin: 0 0 10px;
  font-size: 13px;
  color: var(--muted);
  text-transform: uppercase;
}
h3.mt {
  margin-top: 16px;
}
.row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--muted);
}
.dot.ok {
  background: var(--good);
}
.dot.warn {
  background: var(--gold);
}
.dot.off {
  background: var(--bad);
}
.status-card {
  flex: none;
}
.tab-body {
  flex: 1;
  overflow-y: auto;
  min-height: 0;
}
.small {
  font-size: 11px;
}
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 8px;
}
.inline {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}
.inline input {
  flex: 1;
  min-width: 0;
}
.field {
  display: block;
  margin-top: 8px;
  font-size: 12px;
  color: var(--muted);
}
.field input,
.field select {
  margin-top: 4px;
}
select {
  background: var(--panel-2);
  color: var(--text);
  border: 1px solid #2a3848;
  border-radius: 6px;
  padding: 8px;
  width: 100%;
}
.msg {
  margin-top: 8px;
  font-size: 12px;
  color: var(--accent-2);
}
.detail-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
.cname {
  font-size: 15px;
  font-weight: 700;
}
.build-row {
  display: flex;
  gap: 10px;
  padding: 6px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  font-size: 12px;
}
.blabel {
  flex: none;
  width: 52px;
  color: var(--muted);
}
.rar-group {
  margin-bottom: 12px;
}
.rar-title {
  font-size: 12px;
  font-weight: 700;
  margin-bottom: 4px;
}
.rar-title.prismatic {
  color: #b26cff;
}
.rar-title.gold {
  color: var(--gold);
}
.rar-title.silver {
  color: #a8b4c0;
}
.aug-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
  font-size: 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}
.aug-rank {
  flex: none;
  width: 18px;
  color: var(--muted);
}
.aug-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.aug-wr {
  flex: none;
  font-weight: 700;
  color: var(--good);
}
.aug-games {
  flex: none;
  color: var(--muted);
  font-size: 11px;
}
.aug-low {
  flex: none;
  color: var(--gold);
  font-size: 10px;
}
.tabbar {
  flex: none;
  display: flex;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px solid #2a3848;
}
.tabbar button {
  flex: 1;
  padding: 8px 4px;
  font-size: 12px;
  background: transparent;
  color: var(--muted);
  border: 1px solid transparent;
  border-radius: 8px;
}
.tabbar button.active {
  background: rgba(108, 140, 255, 0.15);
  color: var(--accent-2);
  border-color: var(--accent);
}
</style>
