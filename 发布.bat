@echo off
cd /d "%~dp0"

echo ========================================
echo     配置表引擎 V2 - 一键发布构建
echo ========================================
echo.

echo [1/4] 构建前端...
cd ConfigAddin
call npm run build
if %errorLevel% neq 0 (
    echo [错误] 前端构建失败！
    cd ..
    pause
    exit /b 1
)
cd ..

echo [2/4] 构建并发布后端...
cd ConfigCore
dotnet publish -c Release -r win-x64 --self-contained true -o ..\publish
if %errorLevel% neq 0 (
    echo [错误] 后端发布失败！
    cd ..
    pause
    exit /b 1
)
cd ..

echo [3/4] 将前端产物复制到 publish\wwwroot...
if exist "publish\wwwroot" rmdir /s /q "publish\wwwroot"
xcopy /E /I /Y "ConfigAddin\dist\*" "publish\wwwroot\"

echo [4/4] 复制启动脚本...
copy /Y "启动配置表引擎.bat" "publish\"
copy /Y "首次环境初始化.bat" "publish\"

echo.
echo ========================================
echo    发布完成！产物在 publish\ 目录下
echo ========================================
echo.
echo 产物目录结构：
echo   publish\ConfigCore.exe
echo   publish\wwwroot\           (前端静态资源)
echo   publish\appsettings.json
echo   publish\启动配置表引擎.bat
echo   publish\首次环境初始化.bat
echo.
echo 下一步：将 publish\ 目录内容提交到 Git
echo   git add publish/
echo   git commit -m "chore: 发布配置表引擎 vX.X.X"
echo.
pause
