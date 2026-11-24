@echo off
rem 一键安装依赖（Windows）。优先用项目内的 .python，其次用 PATH 里的 python。
setlocal
cd /d "%~dp0"

if exist ".python\python.exe" (
  set "PY=.python\python.exe"
) else (
  set "PY=python"
)

if not exist ".venv\Scripts\python.exe" (
  echo [1/2] 创建虚拟环境...
  "%PY%" -m venv .venv || goto :err
)

echo [2/2] 安装依赖（清华镜像）...
".venv\Scripts\python.exe" -m pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple || goto :err

echo.
echo 安装完成。运行 run.cmd 启动。
exit /b 0

:err
echo.
echo 安装失败，请检查 Python 3.12/3.13（64 位）是否可用。
exit /b 1
