@echo off
chcp 65001 >nul
title Clawd 陪玩小螃蟹
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [X] 没找到 Node.js，请先安装：https://nodejs.org/zh-cn  （选 LTS 版本），装完重新打开这个文件。
  pause
  exit /b 1
)

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo [!] 已生成 .env 配置文件。想让 Clawd 会聊天，请用记事本打开 .env 填 LLM_API_KEY。
)

if not exist "node_modules" (
  echo [..] 第一次运行，正在安装依赖（npm install），稍等一两分钟...
  call npm install --registry=https://registry.npmmirror.com
  if errorlevel 1 (
    echo [X] 依赖安装失败，看看上面的报错，或者把报错发给我。
    pause
    exit /b 1
  )
)

echo.
echo 在游戏里 Esc - 对局域网开放 - 创建局域网世界 之后，聊天框会显示端口号。
set "PORT="
set /p PORT=请输入端口号（直接回车 = 用 .env 里的 MC_PORT）： 
if not "%PORT%"=="" set "MC_PORT=%PORT%"

echo.
node src/index.js
echo.
echo Clawd 已退出。
pause
