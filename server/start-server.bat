@echo off
chcp 65001 >nul
title Clawd 本地服务器 26.1.2
cd /d "%~dp0"
if not exist "server.jar" (
  echo [X] 这个文件夹里还没有 server.jar。
  echo     请下载 26.1.2 服务端（任选一个）：
  echo     官方：https://piston-data.mojang.com/v1/objects/97ccd4c0ed3f81bbb7bfacddd1090b0c56f9bc51/server.jar
  echo     国内镜像：https://bmclapi2.bangbang93.com/version/26.1.2/server
  echo     下载后改名为 server.jar 放到这个文件夹，再双击本文件。
  pause
  exit /b 1
)
set "JAVA=java"
if not "%~1"=="" set "JAVA=%~1"
"%JAVA%" -version >nul 2>nul
if errorlevel 1 (
  echo [X] 没找到 Java 25。HMCL 自带的 Java 一般在 HMCL 设置 - Java 管理 里能看到路径，
  echo     在这个文件夹地址栏输入 cmd 回车，然后运行：start-server.bat "你的java.exe完整路径"
  pause
  exit /b 1
)
"%JAVA%" -Xmx2G -jar server.jar nogui
pause
