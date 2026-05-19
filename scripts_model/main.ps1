param(
    [Parameter(Mandatory=$true)]
    [ValidateSet("setup","fix-cert","start","diagnose","deploy")]
    [string]$Action
)

$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
if (-not (Test-Path (Join-Path $ProjectRoot "ConfigCore"))) {
    $ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
}

function Get-IniPath {
    $local = Join-Path $PSScriptRoot "deploy_settings.ini"
    if (Test-Path $local) { return $local }
    return Join-Path $PSScriptRoot "..\deploy_settings.ini"
}

function Read-IniValue {
    param([string]$FilePath, [string]$Key)
    if (-not (Test-Path $FilePath)) { return $null }
    $content = Get-Content $FilePath -Encoding UTF8
    $value = ($content | Where-Object { $_ -match "^$Key=" }) -replace "^$Key=",""
    return $value.Trim()
}

function Invoke-Setup {
    $ErrorActionPreference = "Stop"
    Set-Location $PSScriptRoot

    $isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    if (-not $isAdmin) {
        Write-Host "This action requires Administrator rights." -ForegroundColor Red
        Write-Host "Please run setup.bat as Administrator (right-click -> Run as administrator)." -ForegroundColor Yellow
        Pause
        exit 1
    }

    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  ConfigEngine V2 - First-Time Setup" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""

    Write-Host "Installing localhost HTTPS certificate..."
    Write-Host "Click Yes when the security prompt appears."
    Write-Host ""

    $cert = New-SelfSignedCertificate -DnsName localhost `
        -CertStoreLocation cert:\LocalMachine\My `
        -KeyUsage DigitalSignature,KeyEncipherment `
        -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.1')

    $store = New-Object System.Security.Cryptography.X509Certificates.X509Store 'Root', 'LocalMachine'
    $store.Open('ReadWrite')
    $store.Add($cert)
    $store.Close()

    Write-Host "Certificate installed, thumbprint: $($cert.Thumbprint)" -ForegroundColor Green

    Write-Host "Exporting certificate to PFX file for Kestrel..." -ForegroundColor Yellow
    $pfxPath = Join-Path $ProjectRoot "ConfigCore\localhost.pfx"
    $pfxPassword = ConvertTo-SecureString "configengine" -AsPlainText -Force
    Export-PfxCertificate -Cert $cert -FilePath $pfxPath -Password $pfxPassword | Out-Null
    Write-Host "[OK] PFX exported to ConfigCore\localhost.pfx" -ForegroundColor Green

    Write-Host ""
    Write-Host "========================================" -ForegroundColor Green
    Write-Host "  Setup complete!" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "Next: edit deploy_settings.ini to set your Git Pages or NAS path"
    Write-Host "      then run start.bat to launch the engine"
    Write-Host ""
    Pause
    exit 0
}

function Invoke-FixCert {
    $ErrorActionPreference = "Stop"

    $isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    if (-not $isAdmin) {
        Write-Host "This action requires Administrator rights." -ForegroundColor Red
        Write-Host "Please run as Administrator (right-click -> Run as administrator)." -ForegroundColor Yellow
        Pause
        exit 1
    }

    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  Fix TLS Certificate (PFX Export)" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""

    $cert = Get-ChildItem -Path cert:\LocalMachine\My | Where-Object { $_.Subject -eq "CN=localhost" } | Select-Object -First 1
    if (-not $cert) {
        Write-Host "[ERROR] No localhost certificate found. Run setup.bat first." -ForegroundColor Red
        Pause
        exit 1
    }

    Write-Host "Certificate: $($cert.Thumbprint)" -ForegroundColor Green
    Write-Host ""

    Write-Host "Exporting to ConfigCore\localhost.pfx..." -ForegroundColor Yellow
    $pfxPath = Join-Path $ProjectRoot "ConfigCore\localhost.pfx"
    $pfxPassword = ConvertTo-SecureString "configengine" -AsPlainText -Force
    Export-PfxCertificate -Cert $cert -FilePath $pfxPath -Password $pfxPassword | Out-Null
    Write-Host "[OK] PFX exported to ConfigCore\localhost.pfx" -ForegroundColor Green

    Write-Host ""
    Write-Host "========================================" -ForegroundColor Green
    Write-Host "  Fix applied!" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "Next steps:" -ForegroundColor White
    Write-Host "  1. Re-run build.bat to copy the PFX to publish\" -ForegroundColor Yellow
    Write-Host "  2. Run start.bat to restart ConfigCore.exe" -ForegroundColor Yellow
    Write-Host "  3. Run diagnose.bat to verify HTTPS works" -ForegroundColor Yellow
    Write-Host ""
    Pause
    exit 0
}

function Write-RegistryCatalog {
    param([string]$CatalogUrl, [string]$OfficeVer)

    $catalogPath = "HKCU:\Software\Microsoft\Office\$OfficeVer\WEF\TrustedCatalogs"
    $myKey = "$catalogPath\ConfigEngineV2"

    if (!(Test-Path $catalogPath)) { New-Item -Path $catalogPath -Force | Out-Null }
    if (!(Test-Path $myKey)) { New-Item -Path $myKey -Force | Out-Null }

    Set-ItemProperty -Path $myKey -Name "Id" -Value "ConfigEngineV2"
    Set-ItemProperty -Path $myKey -Name "Url" -Value $CatalogUrl
    Set-ItemProperty -Path $myKey -Name "Flags" -Value 1 -Type DWord

    Write-Host "Excel trusted catalog refreshed! Url = $CatalogUrl" -ForegroundColor Green

    $wefSettingsPath = "HKCU:\Software\Microsoft\Office\$OfficeVer\WEF\Settings"
    if (!(Test-Path $wefSettingsPath)) { New-Item -Path $wefSettingsPath -Force | Out-Null }

    $wefProps = Get-ItemProperty -Path $wefSettingsPath -ErrorAction SilentlyContinue
    if ($wefProps.DisableTrustedCatalogs -eq 1) {
        Remove-ItemProperty -Path $wefSettingsPath -Name "DisableTrustedCatalogs" -ErrorAction SilentlyContinue
        Write-Host "Fixed: Removed DisableTrustedCatalogs flag" -ForegroundColor Yellow
    }
    if ($wefProps.NextStartClearPreviouslyTrusted -eq 1) {
        Remove-ItemProperty -Path $wefSettingsPath -Name "NextStartClearPreviouslyTrusted" -ErrorAction SilentlyContinue
        Write-Host "Fixed: Removed NextStartClearPreviouslyTrusted flag" -ForegroundColor Yellow
    }
}

function Find-OfficeVersion {
    $officeVersions = @("16.0", "15.0")
    foreach ($ver in $officeVersions) {
        if (Test-Path "HKCU:\Software\Microsoft\Office\$ver") {
            Write-Host "Detected Office $ver" -ForegroundColor Green
            return $ver
        }
    }
    return $null
}

function Start-ConfigCore {
    $ExePath = Join-Path $ProjectRoot "publish\ConfigCore.exe"
    if (-not (Test-Path $ExePath)) {
        Write-Host "[ERROR] ConfigCore.exe not found at: $ExePath" -ForegroundColor Red
        Write-Host "        Run build.bat first." -ForegroundColor Yellow
        Pause
        exit 1
    }

    $existing = Get-Process -Name "ConfigCore" -ErrorAction SilentlyContinue
    if ($existing) {
        Write-Host "Stopping existing ConfigCore.exe (PID: $($existing.Id))..." -ForegroundColor Yellow
        $existing.Kill()
        $existing.WaitForExit(3000)
        Write-Host "Old process stopped." -ForegroundColor Green
        Write-Host ""
    }

    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  ConfigEngine V2" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Starting backend server..."
    Write-Host ""
    Write-Host "Keep this window open while using the plugin." -ForegroundColor Yellow
    Write-Host "Open Excel, go to Home tab, click 'Show Task Pane' to use." -ForegroundColor Yellow
    Write-Host ""

    Set-Location (Split-Path $ExePath -Parent)
    & $ExePath

    Write-Host ""
    Write-Host "Server stopped."
    Pause
    exit 0
}

function Invoke-StartGit {
    $ErrorActionPreference = "Stop"
    Set-Location $PSScriptRoot

    $IniPath = Get-IniPath
    if (-not (Test-Path $IniPath)) {
        Write-Host "[FATAL] deploy_settings.ini not found at: $IniPath" -ForegroundColor Red
        Pause
        exit 1
    }

    $GitUrl = Read-IniValue -FilePath $IniPath -Key "GitPagesUrl"

    if (-not $GitUrl -or $GitUrl -match "your-username") {
        Write-Host ""
        Write-Host "========================================" -ForegroundColor Red
        Write-Host "  Git Pages URL not configured!" -ForegroundColor Red
        Write-Host "========================================" -ForegroundColor Red
        Write-Host ""
        Write-Host "Open deploy_settings.ini and set GitPagesUrl to your GitHub Pages URL." -ForegroundColor Yellow
        Write-Host "Current value: $GitUrl" -ForegroundColor White
        Write-Host ""
        Write-Host "Example:" -ForegroundColor Gray
        Write-Host "  GitPagesUrl=https://your-username.github.io/your-repo" -ForegroundColor Gray
        Write-Host ""
        Pause
        exit 1
    }

    if ($GitUrl -notmatch "^https://") {
        Write-Host "[FATAL] GitPagesUrl must start with https://" -ForegroundColor Red
        Write-Host "        Current value: $GitUrl" -ForegroundColor Yellow
        Pause
        exit 1
    }

    $GitUrl = $GitUrl.TrimEnd('/')
    Write-Host "Mode:        Git Pages" -ForegroundColor Cyan
    Write-Host "GitPagesUrl: $GitUrl" -ForegroundColor Cyan
    Write-Host ""

    Write-Host "Verifying Git Pages is reachable..." -ForegroundColor Yellow
    try {
        $response = Invoke-WebRequest -Uri $GitUrl -UseBasicParsing -TimeoutSec 10
        Write-Host "[OK] Git Pages is reachable (HTTP $($response.StatusCode))" -ForegroundColor Green
    } catch {
        Write-Host "[WARN] Could not reach $GitUrl" -ForegroundColor Yellow
        Write-Host "       Make sure your GitHub Pages is deployed and published." -ForegroundColor Yellow
        Write-Host "       Continuing anyway..." -ForegroundColor Yellow
    }

    $officeVer = Find-OfficeVersion
    if ($officeVer) {
        Write-RegistryCatalog -CatalogUrl $GitUrl -OfficeVer $officeVer
    } else {
        Write-Host "[WARNING] Could not detect Office version (16.0 / 15.0)." -ForegroundColor Yellow
        Write-Host "          Add the catalog manually in Excel:" -ForegroundColor Yellow
        Write-Host "          File > Options > Trust Center > Trusted Add-in Catalogs" -ForegroundColor Yellow
        Write-Host "          Catalog URL: $GitUrl" -ForegroundColor White
    }

    Write-Host ""
    Write-Host "Make sure your GitHub Pages has these files deployed:" -ForegroundColor Yellow
    Write-Host "  $GitUrl/manifest.xml" -ForegroundColor White
    Write-Host "  $GitUrl/taskpane.html" -ForegroundColor White
    Write-Host "  $GitUrl/taskpane.css" -ForegroundColor White
    Write-Host "  $GitUrl/commands.html" -ForegroundColor White
    Write-Host "  $GitUrl/assets/..." -ForegroundColor White
    Write-Host ""
    Write-Host "The manifest.xml must have SourceLocation URLs pointing to:" -ForegroundColor Yellow
    Write-Host "  $GitUrl/" -ForegroundColor White
    Write-Host ""

    Start-ConfigCore
}

function Invoke-StartNas {
    $ErrorActionPreference = "Stop"
    Set-Location $PSScriptRoot

    $IniPath = Get-IniPath
    if (-not (Test-Path $IniPath)) {
        Write-Host "[FATAL] deploy_settings.ini not found at: $IniPath" -ForegroundColor Red
        Pause
        exit 1
    }

    $NasBase = Read-IniValue -FilePath $IniPath -Key "NasPath"

    if (-not $NasBase -or $NasBase -match "YOUR_NAS_SERVER") {
        Write-Host ""
        Write-Host "========================================" -ForegroundColor Red
        Write-Host "  NAS path not configured!" -ForegroundColor Red
        Write-Host "========================================" -ForegroundColor Red
        Write-Host ""
        Write-Host "Open deploy_settings.ini and paste your NAS shared folder address." -ForegroundColor Yellow
        Write-Host "Current value: $NasBase" -ForegroundColor White
        Write-Host ""
        Write-Host "Example:" -ForegroundColor Gray
        Write-Host "  NasPath=\\192.168.1.100\SharedFolder\GameTools" -ForegroundColor Gray
        Write-Host "  (wwwroot will be auto-created)" -ForegroundColor Gray
        Write-Host ""
        Pause
        exit 1
    }

    $NasUrl = "$NasBase\wwwroot"
    Write-Host "Mode:        NAS" -ForegroundColor Cyan
    Write-Host "NAS path:    $NasUrl" -ForegroundColor Cyan
    Write-Host ""

    if (-not (Test-Path $NasBase)) {
        Write-Host ""
        Write-Host "========================================" -ForegroundColor Red
        Write-Host "  NAS path not reachable!" -ForegroundColor Red
        Write-Host "========================================" -ForegroundColor Red
        Write-Host ""
        Write-Host "Cannot access: $NasBase" -ForegroundColor Yellow
        Write-Host "Check that the network share exists and you have read/write permission." -ForegroundColor Yellow
        Write-Host ""
        Pause
        exit 1
    }

    if (-not (Test-Path $NasUrl)) {
        Write-Host "Creating wwwroot directory on NAS..." -ForegroundColor Yellow
        try {
            New-Item -ItemType Directory -Path $NasUrl -Force | Out-Null
            Write-Host "[OK] wwwroot created on NAS" -ForegroundColor Green
        } catch {
            Write-Host "[FATAL] Failed to create wwwroot on NAS: $($_.Exception.Message)" -ForegroundColor Red
            Pause
            exit 1
        }
    }

    $officeVer = Find-OfficeVersion
    if ($officeVer) {
        Write-RegistryCatalog -CatalogUrl $NasUrl -OfficeVer $officeVer
    } else {
        Write-Host "[WARNING] Could not detect Office version (16.0 / 15.0)." -ForegroundColor Yellow
        Write-Host "          Add the catalog manually in Excel:" -ForegroundColor Yellow
        Write-Host "          File > Options > Trust Center > Trusted Add-in Catalogs" -ForegroundColor Yellow
        Write-Host "          Catalog URL: $NasUrl" -ForegroundColor White
    }

    Write-Host "Deploying manifest.xml to NAS..." -ForegroundColor Yellow
    $ManifestSrc = Join-Path $ProjectRoot "publish\wwwroot\manifest.xml"
    if (-not (Test-Path $ManifestSrc)) {
        Write-Host "[FATAL] manifest.xml not found at: $ManifestSrc" -ForegroundColor Red
        Write-Host "        Run build.bat first." -ForegroundColor Yellow
        Pause
        exit 1
    }

    try {
        Copy-Item -Force $ManifestSrc "$NasUrl\"
        Write-Host "[OK] manifest.xml deployed to $NasUrl" -ForegroundColor Green
    } catch {
        Write-Host "[FATAL] Failed to deploy manifest to NAS: $($_.Exception.Message)" -ForegroundColor Red
        Pause
        exit 1
    }

    Start-ConfigCore
}

function Invoke-Start {
    $ErrorActionPreference = "Stop"
    Set-Location $PSScriptRoot

    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  ConfigEngine V2 - Start" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""

    $IniPath = Get-IniPath
    $iniMode = if (Test-Path $IniPath) { Read-IniValue -FilePath $IniPath -Key "Mode" } else { "" }
    $defaultMode = if ($iniMode -eq "nas") { "nas" } else { "git" }

    Write-Host "Select deployment mode:" -ForegroundColor Yellow
    Write-Host ""
    if ($defaultMode -eq "git") {
        Write-Host "  [1] Git Pages  (default)" -ForegroundColor Green
    } else {
        Write-Host "  [1] Git Pages" -ForegroundColor White
    }
    if ($defaultMode -eq "nas") {
        Write-Host "  [2] NAS        (default)" -ForegroundColor Green
    } else {
        Write-Host "  [2] NAS" -ForegroundColor White
    }
    Write-Host ""
    Write-Host "Press Enter for default, or type 1/2 then Enter:" -ForegroundColor Gray

    $choice = Read-Host
    if ($choice -eq "") { $choice = if ($defaultMode -eq "nas") { "2" } else { "1" } }

    Write-Host ""

    switch ($choice) {
        "1" { Invoke-StartGit }
        "2" { Invoke-StartNas }
        default {
            Write-Host "Invalid choice. Defaulting to Git Pages." -ForegroundColor Yellow
            Invoke-StartGit
        }
    }
}

function Invoke-Diagnose {
    $ErrorActionPreference = "Continue"
    Set-Location $PSScriptRoot

    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  ConfigEngine V2 - Diagnostic Tool v2" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""

    $allOk = $true
    $officeVer = $null

    Write-Host ">>> Test 0: Configuration" -ForegroundColor Yellow
    $IniPath = Get-IniPath
    if (-not (Test-Path $IniPath)) {
        Write-Host "[FAIL] deploy_settings.ini not found at: $IniPath" -ForegroundColor Red
        $allOk = $false
    } else {
        Write-Host "  [OK] deploy_settings.ini found" -ForegroundColor Green
        $iniMode = Read-IniValue -FilePath $IniPath -Key "Mode"
        if (-not $iniMode) { $iniMode = "git" }
        Write-Host "  Mode = $iniMode" -ForegroundColor White

        if ($iniMode -eq "nas") {
            $NasBase = Read-IniValue -FilePath $IniPath -Key "NasPath"
            $NasUrl = "$NasBase\wwwroot"
            if (-not $NasBase -or $NasBase -match "YOUR_NAS_SERVER") {
                Write-Host "[FAIL] NasPath is not configured" -ForegroundColor Red
                $allOk = $false
            } else {
                Write-Host "  NasPath = $NasBase" -ForegroundColor White
                if (Test-Path $NasBase) {
                    Write-Host "  [OK] NAS base path is accessible" -ForegroundColor Green
                    if (-not (Test-Path $NasUrl)) {
                        Write-Host "  [NOTE] wwwroot subfolder does not exist yet" -ForegroundColor Yellow
                    }
                } else {
                    Write-Host "[FAIL] Cannot access NAS path: $NasBase" -ForegroundColor Red
                    $allOk = $false
                }
            }
        } else {
            $GitUrl = Read-IniValue -FilePath $IniPath -Key "GitPagesUrl"
            if (-not $GitUrl -or $GitUrl -match "your-username") {
                Write-Host "[FAIL] GitPagesUrl is not configured" -ForegroundColor Red
                $allOk = $false
            } else {
                Write-Host "  GitPagesUrl = $GitUrl" -ForegroundColor White
                try {
                    $response = Invoke-WebRequest -Uri $GitUrl -UseBasicParsing -TimeoutSec 10
                    Write-Host "  [OK] Git Pages reachable (HTTP $($response.StatusCode))" -ForegroundColor Green
                } catch {
                    Write-Host "[WARN] Cannot reach Git Pages URL" -ForegroundColor Yellow
                }
            }
        }
    }
    Write-Host ""

    if ($iniMode -eq "nas") {
        Write-Host ">>> Test 1: NAS connectivity" -ForegroundColor Yellow
        $IniPath = Get-IniPath
        if (-not (Test-Path $IniPath)) {
            Write-Host "[FAIL] deploy_settings.ini not found at: $IniPath" -ForegroundColor Red
            $allOk = $false
        } else {
            Write-Host "  [OK] deploy_settings.ini found" -ForegroundColor Green
            $iniContent = Get-Content $IniPath -Encoding UTF8
            $NasBase = ($iniContent | Where-Object { $_ -match "^NasPath=" }) -replace "^NasPath=",""
            $NasBase = $NasBase.Trim()
            $NasUrl = "$NasBase\wwwroot"

            if (-not $NasBase -or $NasBase -match "YOUR_NAS_SERVER") {
                Write-Host "[FAIL] NasPath is not configured in deploy_settings.ini" -ForegroundColor Red
                $allOk = $false
            } else {
                Write-Host "  NasPath = $NasBase (wwwroot will be auto-created)" -ForegroundColor White
                if (Test-Path $NasBase) {
                    Write-Host "  [OK] NAS base path is accessible" -ForegroundColor Green
                    if (-not (Test-Path $NasUrl)) {
                        Write-Host "  [NOTE] wwwroot subfolder does not exist yet — start.bat will create it" -ForegroundColor Yellow
                    }
                } else {
                    Write-Host "[FAIL] Cannot access NAS path: $NasBase" -ForegroundColor Red
                    Write-Host "       Check network connection and share permissions." -ForegroundColor Yellow
                    $allOk = $false
                }
            }
        }
        Write-Host ""

        Write-Host ">>> Test 2: manifest.xml on NAS" -ForegroundColor Yellow
        if ($NasUrl -and (Test-Path $NasUrl)) {
            $ManifestPath = Join-Path $NasUrl "manifest.xml"
            if (Test-Path $ManifestPath) {
                Write-Host "  [OK] manifest.xml found on NAS" -ForegroundColor Green
                Write-Host "  Path: $ManifestPath" -ForegroundColor White

                $manifestContent = Get-Content $ManifestPath -Encoding UTF8 -Raw
                Write-Host ""
                Write-Host "  --- manifest.xml snippet ---" -ForegroundColor Gray
                $lines = $manifestContent -split "`n"
                foreach ($line in $lines) {
                    if ($line -match "SourceLocation|IconUrl|AppDomain|Commands.Url|Taskpane.Url") {
                        Write-Host "  $($line.Trim())" -ForegroundColor White
                    }
                }
                Write-Host "  --- end ---" -ForegroundColor Gray

                Write-Host ""
                Write-Host "  Checking manifest XML validity..." -ForegroundColor Yellow
                try {
                    $xml = [xml]$manifestContent
                    Write-Host "  [OK] manifest.xml is valid XML" -ForegroundColor Green
                    Write-Host "    DisplayName: $($xml.OfficeApp.DisplayName.DefaultValue)" -ForegroundColor White
                    Write-Host "    Id:          $($xml.OfficeApp.Id)" -ForegroundColor White
                    Write-Host "    Version:     $($xml.OfficeApp.Version)" -ForegroundColor White
                } catch {
                    Write-Host "[FAIL] manifest.xml is NOT valid XML: $($_.Exception.Message)" -ForegroundColor Red
                    $allOk = $false
                }
            } else {
                Write-Host "[FAIL] manifest.xml NOT found on NAS!" -ForegroundColor Red
                Write-Host "       Run build.bat to deploy the manifest." -ForegroundColor Yellow
                $allOk = $false
            }
        } else {
            Write-Host "  [SKIP] NAS not accessible (see Test 1)" -ForegroundColor Yellow
        }
        Write-Host ""
    }

    Write-Host ">>> Test 3: Office Registry - TrustedCatalogs" -ForegroundColor Yellow
    $officeVersions = @("16.0", "15.0")
    $foundOffice = $false
    foreach ($ver in $officeVersions) {
        $officeBase = "HKCU:\Software\Microsoft\Office\$ver"
        if (Test-Path $officeBase) {
            Write-Host "  [OK] Office $ver detected in HKCU registry" -ForegroundColor Green
            $officeVer = $ver
            $foundOffice = $true

            $catalogPath = "$officeBase\WEF\TrustedCatalogs"
            if (Test-Path $catalogPath) {
                Write-Host "  [OK] TrustedCatalogs key exists" -ForegroundColor Green
                $myKey = "$catalogPath\ConfigEngineV2"
                if (Test-Path $myKey) {
                    Write-Host "  [OK] ConfigEngineV2 entry found" -ForegroundColor Green
                    $props = Get-ItemProperty -Path $myKey
                    Write-Host "    Id    = $($props.Id)" -ForegroundColor White
                    Write-Host "    Url   = $($props.Url)" -ForegroundColor White
                    Write-Host "    Flags = $($props.Flags)" -ForegroundColor White
                } else {
                    Write-Host "[FAIL] ConfigEngineV2 key NOT found under TrustedCatalogs" -ForegroundColor Red
                    Write-Host "       Run start.bat to configure it." -ForegroundColor Yellow
                    $allOk = $false
                }
            } else {
                Write-Host "[FAIL] TrustedCatalogs key NOT found" -ForegroundColor Red
                Write-Host "       This is normal if start.bat hasn't been run yet." -ForegroundColor Yellow
                $allOk = $false
            }
            break
        }
    }

    if (-not $foundOffice) {
        Write-Host "[FAIL] Office not detected in HKCU registry" -ForegroundColor Red
        Write-Host "       Checking HKLM as fallback..." -ForegroundColor Yellow
        foreach ($ver in $officeVersions) {
            $officeBase = "HKLM:\Software\Microsoft\Office\$ver"
            if (Test-Path $officeBase) {
                Write-Host "  [OK] Office $ver detected in HKLM" -ForegroundColor Green
                Write-Host "  [WARN] Office exists but HKCU key missing. Run Excel once first." -ForegroundColor Yellow
                $foundOffice = $true
                $officeVer = $ver
                break
            }
        }
        if (-not $foundOffice) {
            Write-Host "[FAIL] Office not found in HKLM either" -ForegroundColor Red
        }
        $allOk = $false
    }
    Write-Host ""

    Write-Host ">>> Test 3.5: WEF Settings (hidden trust flags)" -ForegroundColor Yellow
    if ($officeVer) {
        $wefSettingsPath = "HKCU:\Software\Microsoft\Office\$officeVer\WEF\Settings"
        if (Test-Path $wefSettingsPath) {
            Write-Host "  [OK] WEF\Settings key exists" -ForegroundColor Green
            try {
                $wefProps = Get-ItemProperty -Path $wefSettingsPath -ErrorAction Stop

                $disabled = $wefProps.DisableTrustedCatalogs
                if ($disabled -eq 1) {
                    Write-Host "[FAIL] DisableTrustedCatalogs = 1  <-- ALL shared folder add-ins blocked!" -ForegroundColor Red
                    $allOk = $false
                } elseif ($null -eq $disabled) {
                    Write-Host "  [OK] DisableTrustedCatalogs not set (default: enabled)" -ForegroundColor Green
                } else {
                    Write-Host "  [OK] DisableTrustedCatalogs = $disabled" -ForegroundColor Green
                }

                $nextClear = $wefProps.NextStartClearPreviouslyTrusted
                if ($nextClear -eq 1) {
                    Write-Host "[FAIL] NextStartClearPreviouslyTrusted = 1  <-- Clears catalog on restart!" -ForegroundColor Red
                    $allOk = $false
                } elseif ($null -eq $nextClear) {
                    Write-Host "  [OK] NextStartClearPreviouslyTrusted not set" -ForegroundColor Green
                } else {
                    Write-Host "  [OK] NextStartClearPreviouslyTrusted = $nextClear" -ForegroundColor Green
                }

                $trustedEnabled = $wefProps.TrustedCatalogsEnabled
                if ($trustedEnabled -eq 0 -and $null -ne $trustedEnabled) {
                    Write-Host "[FAIL] TrustedCatalogsEnabled = 0  <-- Shared folder catalogs are OFF" -ForegroundColor Red
                    $allOk = $false
                } else {
                    Write-Host "  [OK] TrustedCatalogsEnabled OK (value: $trustedEnabled)" -ForegroundColor Green
                }
            } catch {
                Write-Host "  [OK] No special WEF settings (defaults are fine)" -ForegroundColor Green
            }
        } else {
            Write-Host "  [OK] WEF\Settings key not present (defaults are fine)" -ForegroundColor Green
        }
    } else {
        Write-Host "  [SKIP] Office version not detected" -ForegroundColor Yellow
    }
    Write-Host ""

    Write-Host ">>> Test 3.6: PFX certificate file" -ForegroundColor Yellow
    $pfxSourcePath = Join-Path $ProjectRoot "ConfigCore\localhost.pfx"
    $pfxPublishPath = Join-Path $ProjectRoot "publish\localhost.pfx"
    if (Test-Path $pfxSourcePath) {
        Write-Host "  [OK] ConfigCore\localhost.pfx exists" -ForegroundColor Green
        try {
            $pfxPassword = ConvertTo-SecureString "configengine" -AsPlainText -Force
            $testCert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($pfxSourcePath, $pfxPassword)
            Write-Host "  [OK] PFX is valid, thumbprint: $($testCert.Thumbprint)" -ForegroundColor Green
        } catch {
            Write-Host "[FAIL] PFX file exists but is invalid: $($_.Exception.Message)" -ForegroundColor Red
            $allOk = $false
        }
    } else {
        Write-Host "[FAIL] ConfigCore\localhost.pfx NOT found!" -ForegroundColor Red
        Write-Host "       Run fix_cert.bat as Administrator to generate it." -ForegroundColor Yellow
        $allOk = $false
    }

    if (Test-Path $pfxPublishPath) {
        Write-Host "  [OK] publish\localhost.pfx exists" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] publish\localhost.pfx NOT found!" -ForegroundColor Red
        Write-Host "       Run build.bat to copy the PFX to publish\" -ForegroundColor Yellow
        $allOk = $false
    }
    Write-Host ""

    Write-Host ">>> Test 3.7: publish\appsettings.json content" -ForegroundColor Yellow
    $publishedSettings = Join-Path $ProjectRoot "publish\appsettings.json"
    if (Test-Path $publishedSettings) {
        $settingsContent = Get-Content $publishedSettings -Encoding UTF8 -Raw
        if ($settingsContent -match "localhost.pfx") {
            Write-Host "  [OK] appsettings.json uses PFX file config" -ForegroundColor Green
        } elseif ($settingsContent -match '"Subject".*"localhost"') {
            Write-Host "[FAIL] appsettings.json still uses STORE-based cert (old config!)" -ForegroundColor Red
            Write-Host "       Re-run build.bat to update the published config." -ForegroundColor Yellow
            $allOk = $false
        } elseif ($settingsContent -match '"Http"') {
            Write-Host "  [OK] appsettings.json OK (HTTPS configured in Program.cs)" -ForegroundColor Green
        } else {
            Write-Host "[WARN] Cannot determine cert config in appsettings.json" -ForegroundColor Yellow
        }
    } else {
        Write-Host "[FAIL] publish\appsettings.json not found" -ForegroundColor Red
        $allOk = $false
    }
    Write-Host ""

    Write-Host ">>> Test 4: Backend server (ConfigCore.exe)" -ForegroundColor Yellow
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:5000/ping" -UseBasicParsing -TimeoutSec 5
        Write-Host "  [OK] Backend reachable via HTTP (port 5000). Response:" -ForegroundColor Green
        Write-Host "  $($response.Content)" -ForegroundColor White
    } catch {
        Write-Host "[FAIL] Backend NOT reachable at http://localhost:5000" -ForegroundColor Red
        Write-Host "       Run start.bat to launch ConfigCore.exe" -ForegroundColor Yellow
        Write-Host "       Error: $($_.Exception.Message)" -ForegroundColor Yellow
        $allOk = $false
    }

    Write-Host "  Checking HTTPS (port 5001)..." -ForegroundColor Yellow
    $httpsResult = & curl.exe -k -s -o NUL -w '%{http_code}' https://localhost:5001/ping 2>&1
    if ($LASTEXITCODE -eq 0 -and $httpsResult -eq "200") {
        $body = & curl.exe -k -s https://localhost:5001/ping 2>&1
        Write-Host "  [OK] Backend reachable via HTTPS (port 5001). Response:" -ForegroundColor Green
        Write-Host "  $body" -ForegroundColor White
    } else {
        Write-Host "[FAIL] Backend HTTPS NOT responding at https://localhost:5001" -ForegroundColor Red
        Write-Host "       curl exit code: $LASTEXITCODE, HTTP status: $httpsResult" -ForegroundColor Yellow
        Write-Host "       Try opening https://localhost:5001/ping in your browser" -ForegroundColor Yellow
        $allOk = $false
    }
    Write-Host ""

    Write-Host ">>> Test 5: HTTPS certificate check" -ForegroundColor Yellow
    try {
        $cert = Get-ChildItem -Path cert:\LocalMachine\My | Where-Object { $_.Subject -eq "CN=localhost" } | Select-Object -First 1
        if ($cert) {
            Write-Host "  [OK] localhost certificate found in LocalMachine\My" -ForegroundColor Green
            Write-Host "    Thumbprint: $($cert.Thumbprint)" -ForegroundColor White
            Write-Host "    NotAfter:   $($cert.NotAfter)" -ForegroundColor White

            $san = $cert.DnsNameList | Where-Object { $_ }
            if ($san) {
                Write-Host "    SAN DNS:    $($san -join ', ')" -ForegroundColor White
            } else {
                Write-Host "  [WARN] Certificate has no Subject Alternative Names (SAN)" -ForegroundColor Yellow
            }

            $rootStore = Get-ChildItem -Path cert:\LocalMachine\Root | Where-Object { $_.Thumbprint -eq $cert.Thumbprint }
            if ($rootStore) {
                Write-Host "  [OK] Certificate trusted in LocalMachine\Root" -ForegroundColor Green
            } else {
                Write-Host "[FAIL] Certificate NOT trusted in Root store!" -ForegroundColor Red
                Write-Host "       Run setup.bat as Administrator." -ForegroundColor Yellow
                $allOk = $false
            }
        } else {
            Write-Host "[FAIL] No localhost certificate found!" -ForegroundColor Red
            Write-Host "       Run setup.bat as Administrator." -ForegroundColor Yellow
            $allOk = $false
        }
    } catch {
        Write-Host "[FAIL] Cannot check certificates: $($_.Exception.Message)" -ForegroundColor Red
    }

    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    if ($allOk) {
        Write-Host "  ALL CHECKS PASSED" -ForegroundColor Green
        Write-Host "========================================" -ForegroundColor Green
        Write-Host ""
        if ($iniMode -eq "nas") {
            Write-Host "If the add-in still doesn't appear in Excel:" -ForegroundColor Yellow
            Write-Host ""
            Write-Host "  [Action 1] Trust Center check (critical)" -ForegroundColor White
            Write-Host "    Excel > File > Options > Trust Center > Trust Center Settings" -ForegroundColor White
            Write-Host "    > Trusted Add-in Catalogs" -ForegroundColor White
            Write-Host "    - UNCHECK 'Next time Office starts, clear all...'" -ForegroundColor Yellow
            Write-Host "    - CHECK '$NasUrl' is in the list AND checked" -ForegroundColor Yellow
            Write-Host ""
            Write-Host "  [Action 2] Add catalog manually" -ForegroundColor White
            Write-Host "    In the same dialog, click 'Add new location'" -ForegroundColor White
            Write-Host "    Enter: $NasUrl" -ForegroundColor White
        } else {
            Write-Host "If the add-in still doesn't appear in Excel:" -ForegroundColor Yellow
            Write-Host ""
            Write-Host "  1. Make sure Git Pages has manifest.xml deployed with correct URLs" -ForegroundColor White
            Write-Host "  2. Excel > File > Options > Trust Center > Trusted Add-in Catalogs" -ForegroundColor White
            Write-Host "  3. UNCHECK 'Next time Office starts, clear all...'" -ForegroundColor Yellow
            Write-Host "  4. Add catalog: $GitUrl" -ForegroundColor White
        }
        Write-Host ""
    } else {
        Write-Host "  SOME CHECKS FAILED - see above" -ForegroundColor Red
        Write-Host "========================================" -ForegroundColor Red
    }
    Write-Host ""
    Pause
    exit 0
}

function Invoke-Deploy {
    $ErrorActionPreference = "Stop"
    Set-Location $PSScriptRoot

    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  ConfigEngine V2 - Deploy to Git Pages" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""

    $IniPath = Get-IniPath
    if (-not (Test-Path $IniPath)) {
        Write-Host "[FATAL] deploy_settings.ini not found at: $IniPath" -ForegroundColor Red
        Pause
        exit 1
    }

    $GitUrl = Read-IniValue -FilePath $IniPath -Key "GitPagesUrl"

    if (-not $GitUrl -or $GitUrl -match "your-username") {
        Write-Host ""
        Write-Host "========================================" -ForegroundColor Red
        Write-Host "  Git Pages URL not configured!" -ForegroundColor Red
        Write-Host "========================================" -ForegroundColor Red
        Write-Host ""
        Write-Host "Open deploy_settings.ini and set GitPagesUrl to your GitHub Pages URL." -ForegroundColor Yellow
        Write-Host "Current value: $GitUrl" -ForegroundColor White
        Write-Host ""
        Write-Host "Example:" -ForegroundColor Gray
        Write-Host "  GitPagesUrl=https://your-username.github.io/your-repo" -ForegroundColor Gray
        Write-Host ""
        Pause
        exit 1
    }

    if ($GitUrl -notmatch "^https://") {
        Write-Host "[FATAL] GitPagesUrl must start with https://" -ForegroundColor Red
        Write-Host "        Current value: $GitUrl" -ForegroundColor Yellow
        Pause
        exit 1
    }

    $GitUrl = $GitUrl.TrimEnd('/')

    $domainUri = $null
    try { $domainUri = [System.Uri]$GitUrl } catch {}
    if (-not $domainUri) {
        Write-Host "[FATAL] GitPagesUrl is not a valid URL: $GitUrl" -ForegroundColor Red
        Pause
        exit 1
    }
    $GitDomain = $domainUri.GetLeftPart([System.UriPartial]::Authority)

    Write-Host "GitPagesUrl: $GitUrl" -ForegroundColor Cyan
    Write-Host "AppDomain:   $GitDomain" -ForegroundColor Cyan
    Write-Host ""

    $wwwrootSrc = Join-Path $ProjectRoot "publish\wwwroot"
    if (-not (Test-Path $wwwrootSrc)) {
        Write-Host "[FATAL] publish\wwwroot not found!" -ForegroundColor Red
        Write-Host "        Run build.bat first." -ForegroundColor Yellow
        Pause
        exit 1
    }

    $wwwrootOut = Join-Path $ProjectRoot "publish\wwwroot_gitee"
    if (Test-Path $wwwrootOut) {
        Write-Host "Removing existing wwwroot_gitee..." -ForegroundColor Yellow
        Remove-Item -Recurse -Force $wwwrootOut
    }

    Write-Host "Copying wwwroot -> wwwroot_gitee..." -ForegroundColor Yellow
    Copy-Item -Recurse $wwwrootSrc $wwwrootOut
    Write-Host "[OK] Files copied" -ForegroundColor Green

    if (-not (Test-Path (Join-Path $wwwrootOut "assets"))) {
        Write-Host "[WARN] assets/ folder missing in wwwroot_gitee — creating empty one" -ForegroundColor Yellow
        New-Item -ItemType Directory -Path (Join-Path $wwwrootOut "assets") -Force | Out-Null
    }

    $manifestPath = Join-Path $wwwrootOut "manifest.xml"
    if (-not (Test-Path $manifestPath)) {
        Write-Host "[FATAL] manifest.xml not found in wwwroot_gitee!" -ForegroundColor Red
        exit 1
    }

    Write-Host "Rewriting manifest.xml URLs..." -ForegroundColor Yellow
    $manifestContent = Get-Content $manifestPath -Encoding UTF8 -Raw

    $before = $manifestContent

    $manifestContent = $manifestContent -replace '<AppDomain>https://localhost:5001</AppDomain>', "<AppDomain>$GitDomain</AppDomain>"

    $manifestContent = $manifestContent -replace 'https://localhost:5001/', "$GitUrl/"
    $manifestContent = $manifestContent -replace 'https://localhost:5001"', "$GitUrl`""
    $manifestContent = $manifestContent -replace 'https://localhost:5001<', "$GitUrl<"

    if ($before -eq $manifestContent) {
        Write-Host "[WARN] No replacements made. manifest.xml may already be configured." -ForegroundColor Yellow
    } else {
        Set-Content -Path $manifestPath -Value $manifestContent -Encoding UTF8 -NoNewline
        Write-Host "[OK] manifest.xml updated" -ForegroundColor Green
    }

    Write-Host ""
    Write-Host "========================================" -ForegroundColor Green
    Write-Host "  Deploy package ready!" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "Output directory: publish\wwwroot_gitee\" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Files to upload to GitHub:" -ForegroundColor White
    Get-ChildItem -Recurse $wwwrootOut | ForEach-Object {
        $rel = $_.FullName.Substring($wwwrootOut.Length + 1)
        Write-Host "  $rel" -ForegroundColor Gray
    }
    Write-Host ""
    Write-Host "Next steps:" -ForegroundColor Yellow
    Write-Host "  1. Push wwwroot_gitee\ to your GitHub repository" -ForegroundColor White
    Write-Host "  2. Enable GitHub Pages on the repository (Settings > Pages)" -ForegroundColor White
    Write-Host "  3. Verify: $GitUrl/manifest.xml is accessible" -ForegroundColor White
    Write-Host "  4. Run start.bat and select Git Pages mode" -ForegroundColor White
    Write-Host ""
    Write-Host "(See docs/github_deploy_guide.md for detailed instructions)" -ForegroundColor Gray
    Write-Host ""
    Pause
    exit 0
}

switch ($Action) {
    "setup"     { Invoke-Setup }
    "fix-cert"  { Invoke-FixCert }
    "start"     { Invoke-Start }
    "diagnose"  { Invoke-Diagnose }
    "deploy"    { Invoke-Deploy }
}