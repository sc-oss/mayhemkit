# mayhemkit-capture 原生采集器

DXGI Desktop Duplication 截屏子进程，供 `@mayhemkit/capture` 的 `DxgiCapture` 调用。
相比 Electron `desktopCapturer`，它的优势是**低 CPU / 低延迟**，是原版的核心优化点之一。

## 编译（Windows + MSVC）

方式一：直接用 `cl`（需要已进入 Visual Studio 开发者环境）：

```powershell
cl /O2 /EHsc /std:c++17 mayhemkit-capture.cpp d3d11.lib dxgi.lib -Fe:mayhemkit-capture.exe
```

方式二：CMake：

```powershell
cmake -S . -B build -G "Visual Studio 17 2022" -A x64
cmake --build build --config Release
# 产物在 build/Release/mayhemkit-capture.exe
```

## 协议

| 方向 | 内容 | 说明 |
|---|---|---|
| → | `CAP x y w h\n` | 抓取桌面 (x,y,w,h) 矩形 |
| ← | 一行 JSON 头 + `w*h*4` 字节 RGBA | 头含 `width/height/channels/luma/fresh/ms` |
| → | `RELEASE\n` | 释放桌面复制，下次 CAP 自动重建 |
| → | `PING\n` | 存活探测 |

> 说明：本采集器返回**原生分辨率**的矩形帧，缩放交给 JS 侧（sharp）完成，
> 这样 C++ 逻辑更简单、也更稳。
