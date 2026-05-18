@echo off
cd /d "%~dp0"

echo ========================================
echo     配置表引擎 V2
echo ========================================
echo.
echo 后端服务启动中...
echo.
echo 【重要】请保持此窗口打开，关闭窗口将停止服务。
echo.
echo 启动后可打开 Excel，点击"开始"选项卡中的"Show Task Pane"使用插件。
echo.

ConfigCore.exe

echo.
echo 服务已停止。
pause
