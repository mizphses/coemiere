@echo off
chcp 65001 >nul 2>&1
setlocal

REM CoeMiere - CoeFont TTS for Premiere Pro
REM アンインストールスクリプト (Windows)

set EXTENSION_ID=com.coemiere.coefont-tts
set EXTENSION_DIR=%APPDATA%\Adobe\CEP\extensions\%EXTENSION_ID%
set CRED_FILE=%USERPROFILE%\.coemiere_credentials.json
set TEMP_DIR=%TEMP%\coemiere

echo === CoeMiere アンインストーラー (Windows) ===
echo.

REM 拡張を削除
echo [1/3] 拡張を削除...
if exist "%EXTENSION_DIR%" (
    rmdir "%EXTENSION_DIR%" 2>nul
    if exist "%EXTENSION_DIR%" rd /s /q "%EXTENSION_DIR%" 2>nul
    echo       %EXTENSION_DIR% を削除しました
) else (
    echo       拡張が見つかりません（スキップ）
)

REM 認証情報ファイルを削除
echo [2/3] 認証情報を削除...
if exist "%CRED_FILE%" (
    del "%CRED_FILE%"
    echo       %CRED_FILE% を削除しました
) else (
    echo       認証情報ファイルが見つかりません（スキップ）
)

REM 一時音声ファイルを削除
echo [3/3] 一時ファイルを削除...
if exist "%TEMP_DIR%" (
    rd /s /q "%TEMP_DIR%"
    echo       %TEMP_DIR% を削除しました
) else (
    echo       一時ファイルが見つかりません（スキップ）
)

echo.
echo === アンインストール完了 ===
echo Premiere Proを再起動してください。

endlocal
pause
