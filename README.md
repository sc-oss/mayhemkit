# mayhemkit · 海克斯大乱斗助手

`hexvv`（海克斯大乱斗助手）的开源复刻与增强版。一个 **只读屏幕 + 本地 LCU 接口** 的第三方助手：选海克斯时实时显示“当前英雄 × 当前轮次”的胜率，选人时自动把配装方案写进游戏商店，官网提供静态数据总览。

> 与 Riot Games / 腾讯无关，是玩家自制工具。第三方工具存在账号风险，请自行评估。

## 仓库结构（npm workspaces monorepo）

```
mayhemkit/
├─ packages/
│  ├─ shared/     # 类型、常量、数据 schema、i18n
│  ├─ stats/      # 贝叶斯收缩聚合引擎 + 排名 + mock 生成器 + 数据管道 CLI（含单测）
│  ├─ account/    # Ed25519 授权编解码 + 设备标识（含单测）
│  ├─ capture/    # DXGI 截屏子进程（C++ 源码）+ JS 封装 + 协议
│  └─ tencent/    # 腾讯官方公开数据源（game.gtimg.cn + mlol.qt.qq.com，含单测）
├─ apps/
│  ├─ web/        # Nuxt 3 全静态数据站（SSG：腾讯官方数据 + aramhex 胜率 + 出装懒加载）
│  └─ client/     # Electron 桌面客户端（Vue 3 + electron-vite，OCR 识别 + LCU 写配装）
├─ services/
│  └─ api/        # Fastify 账号/授权/兑换后端 + 数据下发
├─ scripts/       # fetch-official-data / fetch-aramhex-data / fetch-ocr-models / gen-data / test-ocr
└─ docs/          # 架构 / 签名说明
```

## 快速开始

```powershell
cd mayhemkit
npm install            # 依赖已装好可跳过；国内镜像已配 .npmrc
npm run build          # 构建全部 packages + apps + services
npm test               # 30 个单测（account/stats/tencent/client/api）

# 1) 拉取真实官方数据（英雄/海克斯/物品/榜单）
node --import tsx scripts/fetch-official-data.mts

# 2) 拉取 aramhex-data（英雄×海克斯胜率，CC BY-NC 4.0，非商业）
node --import tsx scripts/fetch-aramhex-data.mts

# 3) 下载 OCR 模型（PP-OCRv5_mobile，走 hf-mirror 镜像）
node --import tsx scripts/fetch-ocr-models.mts
node --import tsx scripts/test-ocr.mts      # OCR 自检

# 4) 启动后端（默认 127.0.0.1:3000，启动时打印 Ed25519 公钥）
npm run dev -w @mayhemkit/api

# 5) 数据站（开发 / 静态生成；构建期自动拉腾讯官方数据）
npm run dev -w @mayhemkit/web
npm run generate -w @mayhemkit/web

# 6) 桌面客户端（需 Windows + 英雄联盟国服客户端）
npm run dev -w @mayhemkit/client        # 开发
npm run build -w @mayhemkit/client      # 构建
node_modules\.bin\electron.cmd apps\client --smoke   # 冒烟自检
```

客户端首次使用：主窗口“设置”里填入后端的 `apiBase`（`http://127.0.0.1:3000`）和**授权公钥**（后端启动时打印），注册账号后兑换激活码即可开通。客户端启动会自动拉取腾讯官方英雄/海克斯数据并缓存到本地（离线回退缓存/mock）。

## 相比原版的增强

| 原版不足 | 本项目的处理 |
|---|---|
| 安装包无签名，SmartScreen 拦截 | `electron-builder.yml` 签名管线 + `docs/SIGNING.md`（自签/生产两套流程） |
| 主进程无混淆，可被一行 patch | 生产 `minify` + asar 完整性 + 授权改为“服务端结算 + 短时 token”，离线 patch 联网即失效 |
| 识别硬编码 1080p | 采集返回真实分辨率，缩放下沉到识别层（多分辨率自适应接口）；门禁 + 单次 OCR + 模糊匹配已落地 |
| 数据源黑盒 | 三路真实数据：**腾讯静态资料**（game.gtimg.cn 英雄/海克斯/物品）、**腾讯每日统计**（mlol.qt.qq.com 榜单/出装/加点）、**aramhex-data**（英雄×海克斯胜率，CC BY-NC）；`@mayhemkit/stats` 仍可插拔自采原始对局 |
| 授权本地可绕过 | `@mayhemkit/account` Ed25519 签名凭证 + 设备绑定 + 时钟防篡改 + 服务端双重校验 |

## 核心设计

- **统计**：经验贝叶斯收缩。样本 <500 的海克斯不参与排名；先验强度由层间方差矩估计，收缩到英雄整体胜率（见 `packages/stats/src/shrink.ts`）。
- **识别**：门禁（标题区域亮度统计，省 CPU）→ 截屏（DXGI 子进程 / desktopCapturer 回退）→ 裁剪标题条拼图 → 单次 PaddleOCR（onnxruntime 单线程）→ 与真实海克斯名做模糊匹配（Levenshtein，对齐 aramhex 的 rapidfuzz）。模型用 PP-OCRv5_mobile。
- **浮窗**：独立透明 `BrowserWindow`，`alwaysOnTop + setIgnoreMouseEvents`，不注入游戏。
- **LCU**：进程命令行 / lockfile 发现 `app-port + remoting-auth-token`，HTTPS 自签 + `riot:token` Basic 鉴权；配装写入只替换自己 `uid` 前缀的方案，不动用户方案。
- **数据**：三路真实来源（腾讯静态 / 腾讯统计 / aramhex）；官网 hero_hex 出装/加点按需懒加载，aramhex 胜率表在构建期内联进静态页。

详见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。
