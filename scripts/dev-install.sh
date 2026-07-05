#!/bin/bash
# CoeMiere - 開発用インストール (macOS)
# リポジトリを CEP 拡張ディレクトリに symlink し、デバッグモードを有効化します。
# 一般ユーザーへの配布には scripts/build-zxp.sh で生成した ZXP を使ってください。

set -e

EXTENSION_ID="com.coemiere.coefont-tts"
EXTENSION_DIR="$HOME/Library/Application Support/Adobe/CEP/extensions/$EXTENSION_ID"
SOURCE_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "=== CoeMiere 開発用インストール (macOS) ==="
echo ""

# CEP デバッグモードを有効化 (署名なし拡張を許可)
echo "[1/2] CEPデバッグモードを有効化..."
for v in 6 7 8 9 10 11 12 13; do
    defaults write "com.adobe.CSXS.$v" PlayerDebugMode 1 2>/dev/null || true
done
echo "      完了"

echo "[2/2] 拡張を symlink..."
if [ -L "$EXTENSION_DIR" ]; then
    rm "$EXTENSION_DIR"
elif [ -d "$EXTENSION_DIR" ]; then
    rm -rf "$EXTENSION_DIR"
fi
mkdir -p "$(dirname "$EXTENSION_DIR")"
ln -s "$SOURCE_DIR" "$EXTENSION_DIR"
echo "      $EXTENSION_DIR -> $SOURCE_DIR"

echo ""
echo "=== 完了 ==="
echo "Premiere Proを再起動してください。"
echo "メニュー: ウィンドウ > エクステンション > CoeMiere - CoeFont TTS"
