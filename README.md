# CoeMiere

[CoeFont](https://coefont.cloud/) のAI音声合成を Adobe Premiere Pro から直接使うためのCEPエクステンションです。パネルにテキストを入力すると、CoeFont APIで音声を生成し、アクティブシーケンスの再生ヘッド位置にクリップとして配置します。

## 機能

- CoeFont API (v2) によるテキスト読み上げ（速度・ピッチ・音量・WAV/MP3を指定可能）
- **音声セット**: ボイス（CoeFont ID）と読み上げ設定の組み合わせをローカルに保存・呼び出し。生成に成功すると自動保存され、「＋現在のボイスと設定をセットとして保存」で明示的に作成もできます（最近使った順に表示、名前の変更・削除も可能）。API取得のボイス一覧も同じリストにマージされます
- 生成音声をプロジェクトの「CoeFont」ビンに整理し、指定オーディオトラックの再生ヘッド位置へ配置（上書き / 挿入を選択可能）
- 配置後に再生ヘッドをクリップ末尾へ自動移動（連続生成向け）
- 音声ファイルはプロジェクトファイルと同じ場所の `CoeFont Audio` フォルダに保存（プロジェクト未保存時は `書類/CoeMiere`）
- APIキーはOSの資格情報ストアに保存（macOS: キーチェーン / Windows: DPAPI）

## インストール

1. [Releases](../../releases) から `CoeMiere-x.y.z.zxp` をダウンロード
2. [aescripts ZXP/UXP Installer](https://aescripts.com/learn/zxp-installer/)（無料）を起動し、ZXPファイルをドラッグ&ドロップ
3. Premiere Pro を再起動し、メニューの **ウィンドウ > エクステンション > CoeMiere - CoeFont TTS** を開く

対応バージョン: Premiere Pro 2020以降（CEP対応バージョン）

## 使い方

1. [CoeFontのAPI情報ページ](https://corporate.coefont.cloud/account/api) で Access Key / Access Secret を発行
2. パネルの「API設定」を開き、キーを入力して保存
3. CoeFont ID を入力（または「一覧取得」でAPIからボイス一覧を取得し、「音声セット」から選択）
4. テキストを入力し「音声を生成してタイムラインに配置」
5. 生成したボイスは使った設定ごと自動で「音声セット」に保存されます。次回からはセットを選ぶだけでボイスと設定が復元されます（リスト内の✎で名前変更、−で削除、「＋現在のボイスと設定をセットとして保存」で明示的に作成も可能）

※ CoeFont APIの利用にはCoeFont側の有料プラン／ポイントが必要です。

## 開発

```bash
git clone <this repo>
cd coemiere
./scripts/dev-install.sh   # Windows: scripts\dev-install.bat
```

デバッグモードを有効化し、リポジトリを CEP 拡張ディレクトリに symlink します。パネルのデバッグは Premiere 起動後に `http://localhost:7777` (`.debug` 参照) を Chrome で開いてください。

### 構成

```
CSXS/manifest.xml   拡張マニフェスト
client/             パネルUI (HTML/CSS/JS, Node.js有効)
  js/credentials.js   認証情報・設定の保存 (Keychain / DPAPI)
  js/api.js           CoeFont APIクライアント (HMAC署名)
  js/host.js          ExtendScriptブリッジ
  js/main.js          UIロジック
host/coefont.jsx    Premiere側処理 (インポート・タイムライン配置)
libs/CSInterface.js Adobe CEPライブラリ
scripts/            ビルド・インストールスクリプト
```

### 配布用ZXPのビルド

```bash
# macOS
ZXP_CERT_PASSWORD=yourpassword ./scripts/build-zxp.sh

# Windows (PowerShell)
$env:ZXP_CERT_PASSWORD = "yourpassword"
.\scripts\build-zxp.ps1
```

初回実行時に ZXPSignCmd のダウンロードと自己署名証明書 (`cert/cert.p12`) の作成を行い、`build/CoeMiere-<version>.zxp` を生成します。**証明書とパスワードはリリースごとに同じものを使うため厳重に保管してください**（gitには含まれません）。

バージョンを上げる場合は `CSXS/manifest.xml` の `ExtensionBundleVersion` と `Extension Version` を更新してください。

## アンインストール

- ZXP Installer からアンインストール、または `scripts/uninstall.sh` (`scripts\uninstall.bat`) を実行
- スクリプトは保存済みの認証情報（キーチェーン / DPAPI）と設定も削除します

## ライセンス / 注意事項

- CoeFont は株式会社CoeFontのサービスです。API利用は[CoeFontの利用規約](https://coefont.cloud/terms)に従ってください。
- 生成した音声の権利・クレジット表記については CoeFont のプランごとの規約を確認してください。
