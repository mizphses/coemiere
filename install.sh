#!/bin/bash
# CoeMiere - CoeFont TTS for Premiere Pro
# インストールスクリプト (macOS)

set -e

EXTENSION_ID="com.coemiere.coefont-tts"
EXTENSION_DIR="$HOME/Library/Application Support/Adobe/CEP/extensions/$EXTENSION_ID"
SOURCE_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "=== CoeMiere インストーラー (macOS) ==="
echo ""

# CEP デバッグモードを有効化 (署名なし拡張を許可)
echo "[1/2] CEPデバッグモードを有効化..."
for v in 6 7 8 9 10 11 12 13; do
    defaults write "com.adobe.CSXS.$v" PlayerDebugMode 1 2>/dev/null || true
done
echo "      完了"

# シンボリックリンクを作成
echo "[2/2] 拡張をインストール..."
if [ -L "$EXTENSION_DIR" ]; then
    rm "$EXTENSION_DIR"
elif [ -d "$EXTENSION_DIR" ]; then
    rm -rf "$EXTENSION_DIR"
fi

mkdir -p "$(dirname "$EXTENSION_DIR")"
ln -s "$SOURCE_DIR" "$EXTENSION_DIR"
echo "      $EXTENSION_DIR"
echo "      -> $SOURCE_DIR"

echo ""
echo "=== インストール完了 ==="
echo ""
echo "Premiere Proを再起動してください。"
echo "メニュー: ウィンドウ > エクステンション > CoeMiere - CoeFont TTS"
echo ""
echo "CoeFont APIのアクセスキーは以下から取得:"
echo "  https://corporate.coefont.cloud/account/api"
