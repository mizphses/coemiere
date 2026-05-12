#!/bin/bash
# CoeMiere - CoeFont TTS for Premiere Pro
# アンインストールスクリプト (macOS)

set -e

EXTENSION_ID="com.coemiere.coefont-tts"
EXTENSION_DIR="$HOME/Library/Application Support/Adobe/CEP/extensions/$EXTENSION_ID"
CRED_FILE="$HOME/.coemiere_credentials.json"
TEMP_DIR="${TMPDIR:-/tmp}/coemiere"

echo "=== CoeMiere アンインストーラー (macOS) ==="
echo ""

# 拡張を削除
echo "[1/3] 拡張を削除..."
if [ -L "$EXTENSION_DIR" ] || [ -d "$EXTENSION_DIR" ]; then
    rm -rf "$EXTENSION_DIR"
    echo "      $EXTENSION_DIR を削除しました"
else
    echo "      拡張が見つかりません（スキップ）"
fi

# 認証情報ファイルを削除
echo "[2/3] 認証情報を削除..."
if [ -f "$CRED_FILE" ]; then
    rm "$CRED_FILE"
    echo "      $CRED_FILE を削除しました"
else
    echo "      認証情報ファイルが見つかりません（スキップ）"
fi

# 一時音声ファイルを削除
echo "[3/3] 一時ファイルを削除..."
if [ -d "$TEMP_DIR" ]; then
    rm -rf "$TEMP_DIR"
    echo "      $TEMP_DIR を削除しました"
else
    echo "      一時ファイルが見つかりません（スキップ）"
fi

echo ""
echo "=== アンインストール完了 ==="
echo "Premiere Proを再起動してください。"
