@echo off
chcp 65001 >nul 2>&1
setlocal

REM CoeMiere - 開発用インストール (Windows)
REM リポジトリを CEP 拡張ディレクトリにジャンクションし、デバッグモードを有効化します。
REM 一般ユーザーへの配布には scripts\build-zxp.ps1 で生成した ZXP を使ってください。

set EXTENSION_ID=com.coemiere.coefont-tts
set EXTENSION_DIR=%APPDATA%\Adobe\CEP\extensions\%EXTENSION_ID%
set SOURCE_DIR=%~dp0..

echo === CoeMiere 開発用インストール (Windows) ===
echo.

echo [1/2] CEPデバッグモードを有効化...
for %%v in (6 7 8 9 10 11 12 13) do (
    reg add "HKCU\Software\Adobe\CSXS.%%v" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul 2>&1
)
echo       完了

echo [2/2] 拡張をジャンクション...
if exist "%EXTENSION_DIR%" (
    rmdir "%EXTENSION_DIR%" 2>nul
    rd /s /q "%EXTENSION_DIR%" 2>nul
)
if not exist "%APPDATA%\Adobe\CEP\extensions" (
    mkdir "%APPDATA%\Adobe\CEP\extensions"
)
mklink /J "%EXTENSION_DIR%" "%SOURCE_DIR%"

echo.
echo === 完了 ===
echo Premiere Proを再起動してください。
echo メニュー: ウィンドウ ^> エクステンション ^> CoeMiere - CoeFont TTS

endlocal
pause
