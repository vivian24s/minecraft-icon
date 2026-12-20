# Minecraft アイコン書き出しツールの改修ガイド

このファイルはリポジトリ全体に適用する。説明と手順書は日本語で書く。
利用方法は [使い方](docs/使い方.md)、公開作業は [デプロイ手順書](docs/デプロイ手順書.md) を参照する。

## 調査の起点

最初に対象の版、バージョン、モード、問題のある ID を絞る。既存の出力があれば、該当カテゴリの `manifest.json` でその ID の記録を確認する。画像フォルダ全体の走査は避け、コード検索はまず `src/` に限定する。

以下のファイル名はすべて `src/` 内。処理の振り分けと出力は `export-icons.js` の `runExport()` から追える。入力直下に `resource_pack/` があれば統合版として扱う。

| 改修内容 | 最初に読む箇所 |
| --- | --- |
| 引数、対話メニュー、出力先、集計 | `export-icons.js` の `main()`、`runExport()`。バッチ引数はルートの `export-icons.bat` も確認 |
| Java版の素材解決、ブロック状態、色 | `export-icons.js` の `openAssets()`、`blockModels()`、`tintForBlock()`、`renderBlock()` |
| Java版の特殊ブロック、アイテム表示 | `special-blocks.js`、`inventory-renderer.js` |
| 統合版の素材解決、ブロック、アイテム、エフェクト | `bedrock-exporter.js`。形状や着色は `bedrock-block-details.js`、`bedrock-decoration-shapes.js` |
| モブ、ポーズ | `java-mobs.js`、`bedrock-mobs.js`、`bedrock-mob-poses.js` |
| エンティティ、既存モブ画像の再利用 | `java-entities.js`、`bedrock-exporter.js` の `bedrockEntity()`、`entity-icons.js` |
| 共通描画、ポーションの種類、スプライト | `block-renderer.js`、`potion-icons.js`、`sprite-exporter.js` |
| 画像の読み書き | `png.js`、`tga.js`、`gif.js` |

## 変更時の注意

- Windows、Node.js 18 以上、CommonJS、外部 npm パッケージ不要の構成を維持する。既存のコードに合わせてインデントは空白4つにする。
- 特定の ID だけに起きる問題は、まず素材の選択や個別の形状定義を確認する。共通描画を変更する場合は、呼び出し元を検索して影響する版とモードを確認する。
- 既定の出力はルートの `icons/<java|bedrock>/<バージョン>/<モード>/`。ファイル名、検索用 ID、`manifest.json` の項目は利用側との互換性を保つ。仕様変更時は `docs/使い方.md` と該当するヘルプも更新する。
- `icons_dist/` は手作業で加工した公開用データ。検証先に使わず、明示的な依頼がない限り変更・同期・デプロイしない。`icons/` と `icons_dist/` はそれぞれ直下の `.gitkeep` と、`icons_dist/gui/` 以下の全ファイルを Git 管理する。無視対象の画像は Git で復元できないため、一括削除や `git clean -fdx` は避ける。

## 動作確認

ルートで PowerShell を使う。コード変更後は構文と起動を確認する。

```powershell
Get-ChildItem .\src\*.js | ForEach-Object {
    node --check $_.FullName
    if ($LASTEXITCODE -ne 0) { throw $_.Name }
}
.\export-icons.bat --help
```

描画や出力を変更したら、展開済み素材を使い、対象モードを新しい一時フォルダに書き出す。次は Java版の例。入力パスとモードは検証対象に合わせる。

```powershell
$source = 'E:\01_Java Edition\26.3'
$out = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
.\export-icons.bat blocks $source $out
$LASTEXITCODE
Get-ChildItem $out -Recurse -Filter manifest.json
```

- 同じ素材で変更前後の出力先を分け、生成数、スキップ、エラー、対象 ID の記録を比較する。個別の失敗があっても処理は続くため、終了コードも確認する。
- 対象画像と変更の影響を受けそうな別の画像を開き、向き、欠け、色、透過を確認する。Java版の `particles` は GIF のフレームとループも確認する。
- モブ画像の再利用を検証するときは、同じ出力先・同じバージョンで `mobs` の後に `entities` を実行する。Java版のクラス解析には JDK 25 の `javap` が PATH 上にあるか確認する。
- 完了報告には検証した版、モード、結果を記載する。素材不足などで実行できなかった確認は明記する。
