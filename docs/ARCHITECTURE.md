# 架构说明

## 全景

```
                      ┌────────────────────────────────────────────┐
                      │  数据管道（离线，可插拔数据源）                 │
                      │  RawChampionGame[] → aggregate → shrink      │
                      │  → StatsSnapshot → gzip + Manifest           │
                      └───────┬──────────────────────────┬──────────┘
                              │ (构建期注入)             │ (HTTP /data/*)
                              ▼                          ▼
   ┌──────────────┐   ┌──────────────┐          ┌──────────────────────┐
   │ apps/web     │   │ services/api │◄────────►│ apps/client (Electron)│
   │ Nuxt 3 SSG   │   │ Fastify      │  账号/授权 │  LCU + 采集 + OCR     │
   └──────────────┘   └──────────────┘          │  + 浮窗 + 配装写入     │
                              ▲                 └──────────┬───────────┘
                              │ Ed25519 签名凭证             │ 本地只读
                       ┌──────┴──────┐                 ┌────▼─────┐
                       │@mayhemkit/   │                 │ 英雄联盟  │
                       │account       │                 │ LCU 接口  │
                       └─────────────┘                 └──────────┘
```

## 分层职责

### 1. packages/stats —— 统计引擎（可测试的核心）

输入 `RawChampionGame[]`（`{championId, won, augments:[{stage,augmentId}]}`），输出 `StatsSnapshot`：

- `aggregate()`：聚合成 英雄×轮次×海克斯 的胜负计数（跨轮次聚合每个海克斯每局只计一次）。
- `shrink.ts`：**经验贝叶斯收缩**
  - 先验强度 `r` 用矩估计：`层间方差 = 观察到的 (stageWR − 英雄WR) 方差 − 二项方差`，`r = p̄(1−p̄)/var`，夹取到 `[300, 8000]`（样本行 <8 时默认 1500）。
  - 收缩：`(games·wr + r·英雄WR) / (games + r)`，样本越小越向英雄均值靠拢。
- `rank.ts`：按收缩后胜率排名（`games >= MIN_GAMES=500` 才参与），并按“优于比例”映射 S/A/B/C/D。
- `pipeline.ts`：`buildDataset` 产出快照 + gzip + 自描述 `Manifest`（sha256 / contentHash / dataId）。
- `mock.ts`：确定性 mock 数据（`mulberry32`），本地开发与测试用。

### 2. packages/account —— 授权原语

- `keys.ts`：Ed25519 密钥对生成/加载。
- `license.ts`：`signLicense` / `verifyLicense`。凭证格式 `base64url(payload).base64url(sig)`，payload `{v, deviceId, iat, until, name, plan, expiresAt}`。校验签名 → 结构 → 设备绑定 → 时钟（5 分钟容差）→ 有效期。
- `device.ts`：随机设备标识（不读硬件序列号）。

### 3. packages/capture —— 采集

- `protocol.ts`：子进程 stdio 协议（`CAP x y w h` / `RELEASE`，帧头 JSON + RGBA）。
- `dxgi.ts`：`DxgiCapture` 客户端（spawn + 流式解析）。
- `native/mayhemkit-capture.cpp`：DXGI Desktop Duplication 采集器源码（`d3d11` + `IDXGIOutputDuplication`），含 DPI 感知、黑屏/冻结检测、RECT 裁剪、亮度估算。

### 4. apps/client —— Electron 客户端

主进程模块（`src/main/`）：

- `lcu.ts`：发现（进程命令行 → lockfile → 2999 兜底）+ 本地 HTTPS 调用 + 配装写入（只替换 `uid` 前缀 `mayhemkit-` 的方案）+ 无边框一键切换。
- `capture.ts`：`desktopCapturer` 截屏 + `GetWindowRect`（PowerShell + user32）定位游戏窗口。
- `recognizer.ts`：**可插拔识别器接口**。v1 为门禁 + PaddleOCR 适配器（可选依赖缺失时优雅降级）。
- `data.ts`：统计数据查询（英雄战力、分轮次 TOP 海克斯）。
- `account.ts`：授权状态机（服务器时间偏移、离线态、单设备在线、token/license 持久化）。
- `overlay.ts`：透明置顶浮窗 / 侧栏窗口，`setIgnoreMouseEvents(true)`。
- `store.ts`：偏好 + 设备标识持久化。
- `index.ts`：状态机（LCU 轮询 → 选人写配装 → 对局内识别 → 浮窗）、IPC、托盘。

安全基线：`contextIsolation + sandbox + nodeIntegration:false`、IPC 通道白名单（`preload/index.ts`）、拦截导航/新窗。

### 5. apps/web —— Nuxt 3 SSG 数据站

构建期在服务端模块调用 `generateMockGames` + `buildSnapshot`，产出全静态页面：首页（TOP 榜）、`/stats`、`/champions/[id]`、`/augments/[id]`、`/guide` 等。

### 6. services/api —— 账号后端

Fastify + `node:sqlite`。账号注册/登录/兑换/重置/改密/注销，`scrypt` 口令哈希，内存限流，Ed25519 签发许可证，`/data/*` 下发统计数据。

## 授权流程（防篡改要点）

1. 服务端持私钥，客户端只拿公钥（`prefs.licensePublicKey`）。
2. 注册/登录/兑换 → 服务端结算权益 → 签发绑定 `deviceId` 的短时/限期许可证。
3. 客户端本地 `verifyLicense` 离线校验（断网 7 天内可用），`serverNow()` 用“最近同步的服务器时间 + 单调时钟”防改系统表。
4. 联网 `GET /account/me` 刷新，`401/403` 即退出登录——本地 patch 只能骗离线态。

## 数据源透明化（相比原版的关键改进）

原版“千万级对局”数据是黑盒。本项目把采集与统计解耦：任何能产出 `RawChampionGame[]` 的来源（官方对局接口、自采、合作方）都可以接入 `packages/stats` 的管道，产出可校验（sha256）的 `stats-builds.json.gz`。**对局数据本身仍需你自行取得合法来源**——这是本项目唯一不替你解决的环节，也是同类产品真正的护城河与合规风险点。
