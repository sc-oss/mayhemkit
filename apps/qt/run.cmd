@echo off
rem 启动 Qt 客户端。参数会透传，例如：run.cmd --refresh
setlocal
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
  echo 还没装依赖，请先运行 setup.cmd
  pause
  exit /b 1
)

".venv\Scripts\python.exe" -m lolhex %*
