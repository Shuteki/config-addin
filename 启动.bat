@echo off
:: ==========================================
:: cd ConfigCore
:: dotnet run
:: cd ConfigAddin
:: npm start
:: ==========================================
:: ==========================================
:: RPN 配置表插件V2 - 一键极速启动脚本
:: ==========================================
:: 提示：请将本脚本放置在项目的根目录下（即包含 ConfigCore 和 ConfigAddin 的目录）

:: 切换到当前脚本所在的盘符和目录（实现完美的相对路径控制）
cd /d "%~dp0"

cls
color 0A
echo ====================================================
echo           RPN 配置表插件V2 - 正在启动开发环境
echo ====================================================
echo.

:: 1. 启动 ConfigCore 后端服务
echo [1/2] 正在独立窗口中启动 ConfigCore 后端服务...
if exist "ConfigCore" (
    start "ConfigCore 后端服务" cmd /k "cd ConfigCore && echo [Backend] 正在执行 dotnet run... && dotnet run"
) else (
    color 0C
    echo [错误] 未能在当前目录下找到 "ConfigCore" 文件夹！
    echo 请确保本脚本放置在正确的项目根目录。
    goto END
)

echo.

:: 2. 启动 ConfigAddin 前端插件
echo [2/2] 正在独立窗口中启动 ConfigAddin 前端插件...
if exist "ConfigAddin" (
    start "ConfigAddin 前端插件" cmd /k "cd ConfigAddin && echo [Frontend] 正在执行 npm start... && npm start"
) else (
    color 0C
    echo [错误] 未能在当前目录下找到 "ConfigAddin" 文件夹！
    echo 请确保本脚本放置在正确的项目根目录。
    goto END
)

echo.
echo ====================================================
echo  [成功] 所有服务已在独立窗口中并行启动！
echo  请勿关闭弹出的黑窗口，它们是正在运行的开发服务器。
echo ====================================================
echo.

:END
pause