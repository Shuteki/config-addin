@echo off
cd /d "%~dp0"

net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [错误] 此脚本需要管理员权限！
    echo.
    echo 请右键点击本文件，选择"以管理员身份运行"。
    echo.
    pause
    exit /b 1
)

echo ========================================
echo     配置表引擎 V2 - 首次环境初始化
echo ========================================
echo.
echo 正在安装本地 HTTPS 证书...
echo 弹出安全提示时请点击"是/Yes"
echo.

powershell -Command ^
  "$cert = New-SelfSignedCertificate -DnsName localhost -CertStoreLocation cert:\LocalMachine\My -KeyUsage DigitalSignature,KeyEncipherment -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.1'); ^
  $store = New-Object System.Security.Cryptography.X509Certificates.X509Store 'Root', 'LocalMachine'; ^
  $store.Open('ReadWrite'); ^
  $store.Add($cert); ^
  $store.Close(); ^
  Write-Host ('证书已安装，指纹: ' + $cert.Thumbprint)"

if %errorLevel% neq 0 (
    echo.
    echo [错误] 证书安装失败！
    pause
    exit /b 1
)

echo.
echo ========================================
echo    环境初始化完成！
echo ========================================
pause
