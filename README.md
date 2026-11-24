# mayhemkit · 海克斯大乱斗助手

`hexvv`（海克斯大乱斗助手）的开源复刻与增强版。一个 **只读屏幕 + 本地 LCU 接口** 的第三方助手：选海克斯时实时显示“当前英雄 × 当前轮次”的胜率，选人时自动把配装方案写进游戏商店，官网提供静态数据总览。

> 与 Riot Games / 腾讯无关，是玩家自制工具。第三方工具存在账号风险，请自行评估。

## 仓库结构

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
│  └─ qt/         # Python + Qt(PySide6) 桌面客户端，基于 aramhex（MIT）
├─ services/
│  └─ api/        # Fastify 账号/授权/兑换后端 + 数据下发
├─ scripts/       # fetch-official-data / fetch-aramhex-data / fetch-ocr-models / gen-data / test-ocr
├─ assets/        # 图标（SVG / PNG / ICO）
└─ docs/          # 架构 / 签名说明
```

## 快速开始

### 数据 / 官网 / 后端（Node 24+）

```powershell
cd mayhemkit
npm install

# 1) 拉取腾讯官方数据（英雄/海克斯/物品/榜单）
node --import tsx scripts/fetch-official-data.mts

# 2) 拉取 aramhex-data（英雄×海克斯胜率，CC BY-NC 4.0，非商业）
node --import tsx scripts/fetch-aramhex-data.mts

# 3) 官网（构建期自动拉腾讯数据）
npm run dev -w @mayhemkit/web

# 4) 账号后端（可选，默认 127.0.0.1:3000）
npm run dev -w @mayhemkit/api
```

### 桌面客户端（Python 3.12/3.13，64 位，Windows）

```powershell
cd apps\qt
setup.cmd      # 建 venv + 装依赖（清华镜像）
run.cmd        # 启动
```

> 客户端代码来自 [aramhex](https://github.com/czgreat/aramhex)（MIT），来源与改动见 `apps/qt/PROVENANCE.md`。

## 相比原版的增强

| 原版不足 | 本项目的处理 |
|---|---|
| 主界面信息分散 | **4 Tab 主窗口**：出装与加点 / 海克斯选择 / 工具栏 / 设置栏 |
| 海克斯只看全局 | **按稀有度（棱彩/黄金/白银）各取该英雄胜率前 5** |
| 数据源黑盒 | 三路真实数据：**腾讯静态资料**、**腾讯每日统计**、**aramhex-data**；官网构建期内联 |
| 识别硬编码 1080p | 采集返回真实分辨率，自动校准标题区域（跨分辨率） |
| 授权本地可绕过 | `@mayhemkit/account` Ed25519 签名凭证 + 设备绑定 + 时钟防篡改 + 服务端双重校验 |

## 核心设计

- **统计**：经验贝叶斯收缩。样本 <500 的海克斯不参与排名；先验强度由层间方差矩估计，收缩到英雄整体胜率（见 `packages/stats/src/shrink.ts`）。
- **识别**：`mss` 截屏 → 三选一检测 → RapidOCR（onnxruntime 单线程）→ rapidfuzz 模糊匹配；支持自动校准与多分辨率。
- **浮窗**：Qt 透明置顶窗口（`WindowStaysOnTopHint` + 点击穿透），不注入游戏。
- **LCU**：进程命令行 / lockfile 发现 `app-port + remoting-auth-token`，HTTPS 自签 + `riot:token` Basic 鉴权；配装写入只替换自己 `uid` 前缀的方案，不动用户方案。
- **数据**：腾讯静态（名字/图标/稀有度）+ 腾讯统计（榜单/出装/加点）+ aramhex（英雄×海克斯胜率）。

详见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。
