# apps/qt — 基于 aramhex 的 Python + Qt 客户端

## 来源与许可

本目录的 `lolhex/`、`scripts/`、`packaging/`、`tests/` 及 `lolhex/data/` 下的数据文件，
全部来自开源项目 **aramhex**（https://github.com/czgreat/aramhex），
许可证为 **MIT**（见同目录 `LICENSE`），版权归原作者所有。

复制时间：2026-11-24；上游 `main` 分支。

依据 MIT 许可，保留原 `LICENSE` 与 `NOTICE.md`，并在本文件说明改动。

## 运行

```powershell
# 依赖（Python 3.12/3.13，64 位）
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple

# 启动
.venv\Scripts\python -m lolhex
# 只刷新数据
.venv\Scripts\python -m lolhex --refresh
# 用截图测试识别
.venv\Scripts\python -m lolhex --scan-image shot.png --hero 亚索
# 无界面（调试）
.venv\Scripts\python -m lolhex --headless
```

## 目录

```
lolhex/
├─ engine.py            核心循环（识别/推荐/状态）
├─ recommend.py         海克斯推荐与评分
├─ rank.py / patch.py   排名、数据补丁
├─ config.py            设置（%APPDATA%\MayhemKit\config.json）
├─ cloud*.py / update.py 云控、更新
├─ data/                数据层（官方数据、静态数据、store）
│  └─ bundled/          aramhex-data 快照（hero_augments/heroes/augments/...）
├─ vision/              截屏、检测、OCR、匹配、校准
└─ ui/                  PySide6 主窗口、浮窗、热键、托盘、自启
```

## 我们计划的改动（进行中）

- [x] 品牌/目录名：`APP_DIR_NAME = "MayhemKit"`（配置目录 `%APPDATA%\MayhemKit`）
- [x] 打包名：`MayhemKit.exe` / `MayhemKit-Setup-*.exe` / `MayhemKit-Portable-*.zip`，图标换成 `assets/icon.ico`
- [x] 4 个 Tab 的主界面：出装与加点 / 海克斯选择 / 工具栏 / 设置栏（`lolhex/ui/mainwindow_tabs.py`）
- [x] 按稀有度（棱彩/黄金/白银）各取胜率前 5
- [x] 数据优先读仓库根 `data/bundle/aramhex.json`（`lolhex/data/root_bundle.py` 转成数据集格式）
- [ ] 拖框标定界面（沿用 `vision/detector.py` 的校准结果）
