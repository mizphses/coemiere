#!/bin/bash
# CoeMiere - アンインストール (macOS)
# 拡張本体・認証情報 (Keychain)・設定ファイルを削除します。
# ZXP Installer でインストールした場合、拡張本体は ZXP Installer からも削除できます。

set -e

EXTENSION_ID="com.coemiere.coefont-tts"
EXTENSION_DIRS=(
    "$HOME/Library/Application Support/Adobe/CEP/extensions/$EXTENSION_ID"
    "/Library/Application Support/Adobe/CEP/extensions/$EXTENSION_ID"
)
APP_DATA_DIR="$HOME/Library/Application Support/CoeMiere"
LEGACY_CRED_FILE="$HOME/.coemiere_credentials.json"
LEGACY_TEMP_DIR="${TMPDIR:-/tmp}/coemiere"

echo "=== CoeMiere アンインストーラー (macOS) ==="
echo ""

echo "[1/4] 拡張を削除..."
removed=0
for dir in "${EXTENSION_DIRS[@]}"; do
    if [ -L "$dir" ] || [ -d "$dir" ]; then
        rm -rf "$dir" 2>/dev/null && { echo "      $dir を削除しました"; removed=1; } \
            || echo "      $dir の削除に失敗（権限不足の場合は sudo で再実行）"
    fi
done
[ "$removed" -eq 0 ] && echo "      拡張が見つかりません（スキップ）"

echo "[2/4] Keychainの認証情報を削除..."
if security delete-generic-password -s "CoeMiere" -a "coefont-api" >/dev/null 2>&1; then
    echo "      Keychainエントリを削除しました"
else
    echo "      Keychainエントリが見つかりません（スキップ）"
fi

echo "[3/4] 設定ファイルを削除..."
if [ -d "$APP_DATA_DIR" ]; then
    rm -rf "$APP_DATA_DIR"
    echo "      $APP_DATA_DIR を削除しました"
else
    echo "      設定ファイルが見つかりません（スキップ）"
fi

echo "[4/4] 旧バージョンの残存ファイルを削除..."
if [ -f "$LEGACY_CRED_FILE" ]; then
    rm "$LEGACY_CRED_FILE"
    echo "      $LEGACY_CRED_FILE を削除しました"
fi
if [ -d "$LEGACY_TEMP_DIR" ]; then
    rm -rf "$LEGACY_TEMP_DIR"
    echo "      $LEGACY_TEMP_DIR を削除しました"
fi
echo "      完了"

echo ""
echo "=== アンインストール完了 ==="
echo "Premiere Proを再起動してください。"
echo "※ プロジェクト内の「CoeFont Audio」フォルダの音声ファイルは削除していません。"
