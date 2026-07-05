# CoeMiere - 配布用ZXPパッケージのビルド (Windows)
#
# 使い方 (PowerShell):
#   $env:ZXP_CERT_PASSWORD = "yourpassword"
#   .\scripts\build-zxp.ps1
#
# 初回実行時に ZXPSignCmd のダウンロードと自己署名証明書 (cert\cert.p12) の
# 作成を行います。生成物: build\CoeMiere-<version>.zxp

$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$BuildDir = Join-Path $Root "build"
$StageDir = Join-Path $BuildDir "package"
$CertDir = Join-Path $Root "cert"
$CertFile = Join-Path $CertDir "cert.p12"
$ZxpSign = Join-Path $BuildDir "ZXPSignCmd.exe"

$ZxpSignUrl = "https://github.com/Adobe-CEP/CEP-Resources/raw/master/ZXPSignCMD/4.1.103/win64/ZXPSignCmd.exe"

$TsaUrls = @(
    "http://timestamp.digicert.com/",
    "http://timestamp.globalsign.com/tsa/r6advanced1",
    "http://timestamp.sectigo.com"
)

$CertCountry = "JP"
$CertState = "Tokyo"
$CertOrg = "CoeMiere"
$CertName = "CoeMiere"

$manifest = Get-Content (Join-Path $Root "CSXS\manifest.xml") -Raw
if ($manifest -notmatch 'ExtensionBundleVersion="([^"]+)"') {
    throw "CSXS/manifest.xml から ExtensionBundleVersion を取得できません"
}
$Version = $Matches[1]
$Output = Join-Path $BuildDir "CoeMiere-$Version.zxp"

$Password = $env:ZXP_CERT_PASSWORD
if (-not $Password) {
    throw "証明書パスワードを環境変数 ZXP_CERT_PASSWORD で指定してください"
}

New-Item -ItemType Directory -Force -Path $BuildDir | Out-Null

# --- 1. ZXPSignCmd ---
if (-not (Test-Path $ZxpSign)) {
    Write-Host "[1/5] ZXPSignCmd をダウンロード中..."
    Invoke-WebRequest -Uri $ZxpSignUrl -OutFile $ZxpSign -UseBasicParsing
} else {
    Write-Host "[1/5] ZXPSignCmd: 取得済み"
}

# --- 2. 証明書 ---
if (-not (Test-Path $CertFile)) {
    Write-Host "[2/5] 自己署名証明書を作成中 ($CertFile)..."
    New-Item -ItemType Directory -Force -Path $CertDir | Out-Null
    & $ZxpSign -selfSignedCert $CertCountry $CertState $CertOrg $CertName $Password $CertFile -validityDays 3650
    if ($LASTEXITCODE -ne 0) { throw "証明書の作成に失敗しました" }
    Write-Host "      注意: cert\cert.p12 とパスワードは今後のリリースでも使うため厳重に保管してください"
} else {
    Write-Host "[2/5] 証明書: 取得済み ($CertFile)"
}

# --- 3. ステージング ---
Write-Host "[3/5] パッケージをステージング中..."
if (Test-Path $StageDir) { Remove-Item -Recurse -Force $StageDir }
New-Item -ItemType Directory -Force -Path $StageDir | Out-Null
foreach ($dir in @("CSXS", "client", "host", "libs")) {
    Copy-Item -Recurse (Join-Path $Root $dir) $StageDir
}
Get-ChildItem $StageDir -Recurse -Force -Include ".DS_Store", ".debug" |
    Remove-Item -Force

# --- 4. 署名 ---
Write-Host "[4/5] 署名中..."
$signed = $false
foreach ($tsa in $TsaUrls) {
    Write-Host "      TSA: $tsa"
    if (Test-Path $Output) { Remove-Item -Force $Output }
    & $ZxpSign -sign $StageDir $Output $CertFile $Password -tsa $tsa
    # ZXPSignCmd は失敗時も exit 0 を返すことがあるため出力の存在も確認する
    if ($LASTEXITCODE -eq 0 -and (Test-Path $Output)) { $signed = $true; break }
    Write-Host "      失敗。次のTSAを試します..."
}
if (-not $signed) { throw "すべてのタイムスタンプサーバーで署名に失敗しました" }

# --- 5. 検証 ---
Write-Host "[5/5] 署名を検証中..."
& $ZxpSign -verify $Output -certinfo

Write-Host ""
Write-Host "=== ビルド完了 ==="
Write-Host "  $Output"
Write-Host ""
Write-Host "aescripts ZXP/UXP Installer (https://aescripts.com/learn/zxp-installer/) でインストールできます。"
