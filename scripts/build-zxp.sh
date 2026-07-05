#!/bin/bash
# CoeMiere - 配布用ZXPパッケージのビルド (macOS)
#
# 使い方:
#   ZXP_CERT_PASSWORD=yourpassword ./scripts/build-zxp.sh
#
# 初回実行時に ZXPSignCmd のダウンロードと自己署名証明書 (cert/cert.p12) の
# 作成を行います。生成物: build/CoeMiere-<version>.zxp
# ZXP は aescripts ZXP/UXP Installer 等でそのままインストールできます。

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BUILD_DIR="$ROOT/build"
STAGE_DIR="$BUILD_DIR/package"
CERT_DIR="$ROOT/cert"
CERT_FILE="$CERT_DIR/cert.p12"
ZXPSIGN="$BUILD_DIR/ZXPSignCmd"

ZXPSIGN_URL="https://github.com/Adobe-CEP/CEP-Resources/raw/master/ZXPSignCMD/4.1.3/macOS/ZXPSignCmd"

# タイムスタンプサーバー (落ちていることがあるため順に試す)
TSA_URLS=(
    "http://timestamp.digicert.com/"
    "http://timestamp.globalsign.com/tsa/r6advanced1"
    "http://timestamp.sectigo.com"
)

# 証明書情報 (自己署名。必要に応じて書き換えてください)
CERT_COUNTRY="JP"
CERT_STATE="Tokyo"
CERT_ORG="CoeMiere"
CERT_NAME="CoeMiere"

VERSION="$(sed -n 's/.*ExtensionBundleVersion="\([^"]*\)".*/\1/p' "$ROOT/CSXS/manifest.xml" | head -1)"
if [ -z "$VERSION" ]; then
    echo "ERROR: CSXS/manifest.xml から ExtensionBundleVersion を取得できません" >&2
    exit 1
fi
OUTPUT="$BUILD_DIR/CoeMiere-$VERSION.zxp"

PASSWORD="${ZXP_CERT_PASSWORD:-}"
if [ -z "$PASSWORD" ]; then
    echo "ERROR: 証明書パスワードを環境変数 ZXP_CERT_PASSWORD で指定してください" >&2
    echo "  例: ZXP_CERT_PASSWORD=mypassword ./scripts/build-zxp.sh" >&2
    exit 1
fi

mkdir -p "$BUILD_DIR"

# --- 1. ZXPSignCmd を用意 ---
if [ ! -x "$ZXPSIGN" ]; then
    echo "[1/5] ZXPSignCmd をダウンロード中..."
    curl -fsSL -o "$ZXPSIGN" "$ZXPSIGN_URL"
    chmod +x "$ZXPSIGN"
    xattr -d com.apple.quarantine "$ZXPSIGN" 2>/dev/null || true
else
    echo "[1/5] ZXPSignCmd: 取得済み"
fi

# --- 2. 証明書を用意 ---
if [ ! -f "$CERT_FILE" ]; then
    echo "[2/5] 自己署名証明書を作成中 ($CERT_FILE)..."
    mkdir -p "$CERT_DIR"
    "$ZXPSIGN" -selfSignedCert "$CERT_COUNTRY" "$CERT_STATE" "$CERT_ORG" "$CERT_NAME" \
        "$PASSWORD" "$CERT_FILE" -validityDays 3650
    echo "      注意: cert/cert.p12 とパスワードは今後のリリースでも使うため厳重に保管してください"
else
    echo "[2/5] 証明書: 取得済み ($CERT_FILE)"
fi

# --- 3. ステージング (配布物のみコピー) ---
echo "[3/5] パッケージをステージング中..."
rm -rf "$STAGE_DIR"
mkdir -p "$STAGE_DIR"
cp -R "$ROOT/CSXS" "$ROOT/client" "$ROOT/host" "$ROOT/libs" "$STAGE_DIR/"

# 署名を壊すファイルを除去 (Adobe公式 KnownIssue2024.md 参照)
find "$STAGE_DIR" -name ".DS_Store" -delete
find "$STAGE_DIR" -name ".debug" -delete

# symlink が混入すると CC 2025 系で署名検証に失敗しパネルが白画面になる
SYMLINKS="$(find "$STAGE_DIR" -type l)"
if [ -n "$SYMLINKS" ]; then
    echo "ERROR: パッケージ内に symlink が含まれています。実ファイルに置き換えてください:" >&2
    echo "$SYMLINKS" >&2
    exit 1
fi

# --- 4. 署名 ---
echo "[4/5] 署名中..."
signed=0
for tsa in "${TSA_URLS[@]}"; do
    echo "      TSA: $tsa"
    rm -f "$OUTPUT"
    # ZXPSignCmd は失敗時も exit 0 を返すことがあるため出力の存在も確認する
    if "$ZXPSIGN" -sign "$STAGE_DIR" "$OUTPUT" "$CERT_FILE" "$PASSWORD" -tsa "$tsa" \
        && [ -f "$OUTPUT" ]; then
        signed=1
        break
    fi
    echo "      失敗。次のTSAを試します..."
done
if [ "$signed" -ne 1 ]; then
    echo "ERROR: すべてのタイムスタンプサーバーで署名に失敗しました" >&2
    exit 1
fi

# --- 5. 検証 ---
echo "[5/5] 署名を検証中..."
"$ZXPSIGN" -verify "$OUTPUT" -certinfo || true

echo ""
echo "=== ビルド完了 ==="
echo "  $OUTPUT"
echo ""
echo "aescripts ZXP/UXP Installer (https://aescripts.com/learn/zxp-installer/)"
echo "でインストールできます。"
