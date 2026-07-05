@echo off
chcp 65001 >nul 2>&1
setlocal

REM CoeMiere - アンインストール (Windows)
REM 拡張本体・認証情報・設定ファイルを削除します。
REM ZXP Installer でインストールした場合、拡張本体は ZXP Installer からも削除できます。

set EXTENSION_ID=com.coemiere.coefont-tts
set EXTENSION_DIR=%APPDATA%\Adobe\CEP\extensions\%EXTENSION_ID%
set APP_DATA_DIR=%APPDATA%\CoeMiere
set LEGACY_CRED_FILE=%USERPROFILE%\.coemiere_credentials.json
set LEGACY_TEMP_DIR=%TEMP%\coemiere

echo === CoeMiere アンインストーラー (Windows) ===
echo.

echo [1/3] 拡張を削除...
if exist "%EXTENSION_DIR%" (
    rmdir "%EXTENSION_DIR%" 2>nul
    if exist "%EXTENSION_DIR%" rd /s /q "%EXTENSION_DIR%" 2>nul
    if exist "%EXTENSION_DIR%" (
        echo       削除に失敗しました。Premiere Proを終了してから再実行してください
    ) else (
        echo       %EXTENSION_DIR% を削除しました
    )
) else (
    echo       拡張が見つかりません（スキップ）
)

echo [2/3] 認証情報・設定を削除...
if exist "%APP_DATA_DIR%" (
    rd /s /q "%APP_DATA_DIR%" 2>nul
    if exist "%APP_DATA_DIR%" (
        echo       削除に失敗しました。Premiere Proを終了してから再実行してください
    ) else (
        echo       %APP_DATA_DIR% を削除しました
    )
) else (
    echo       設定フォルダが見つかりません（スキップ）
)

echo [3/3] 旧バージョンの残存ファイルを削除...
if exist "%LEGACY_CRED_FILE%" (
    del "%LEGACY_CRED_FILE%"
    echo       %LEGACY_CRED_FILE% を削除しました
)
if exist "%LEGACY_TEMP_DIR%" (
    rd /s /q "%LEGACY_TEMP_DIR%"
    echo       %LEGACY_TEMP_DIR% を削除しました
)
echo       完了

echo.
echo === アンインストール完了 ===
echo Premiere Proを再起動してください。
echo ※ プロジェクト内の「CoeFont Audio」フォルダの音声ファイルは削除していません。

endlocal
pause
