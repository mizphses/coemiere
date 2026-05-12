@echo off
chcp 65001 >nul 2>&1
setlocal

REM CoeMiere - CoeFont TTS for Premiere Pro
REM インストールスクリプト (Windows)

set EXTENSION_ID=com.coemiere.coefont-tts
set EXTENSION_DIR=%APPDATA%\Adobe\CEP\extensions\%EXTENSION_ID%
set SOURCE_DIR=%~dp0

echo === CoeMiere インストーラー (Windows) ===
echo.

REM CEP デバッグモードを有効化 (署名なし拡張を許可)
echo [1/2] CEPデバッグモードを有効化...
for %%v in (6 7 8 9 10 11 12 13) do (
    reg add "HKCU\Software\Adobe\CSXS.%%v" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul 2>&1
)
echo       完了

REM ジャンクションを作成
echo [2/2] 拡張をインストール...
if exist "%EXTENSION_DIR%" (
    rmdir "%EXTENSION_DIR%" 2>nul
    rd /s /q "%EXTENSION_DIR%" 2>nul
)

REM 親ディレクトリを作成
if not exist "%APPDATA%\Adobe\CEP\extensions" (
    mkdir "%APPDATA%\Adobe\CEP\extensions"
)

mklink /J "%EXTENSION_DIR%" "%SOURCE_DIR%"
echo       %EXTENSION_DIR%
echo       -^> %SOURCE_DIR%

echo.
echo === インストール完了 ===
echo.
echo Premiere Proを再起動してください。
echo メニュー: ウィンドウ ^> エクステンション ^> CoeMiere - CoeFont TTS
echo.
echo CoeFont APIのアクセスキーは以下から取得:
echo   https://corporate.coefont.cloud/account/api

endlocal
pause
