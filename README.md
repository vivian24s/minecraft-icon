# Minecraft アイコン書き出しツール

Java版と統合版の素材からアイコンを書き出します。Windows で Node.js 18 以上を用意し、ルートの `export-icons.bat` を実行してください。

- [使い方とコマンド例](docs/使い方.md)
- [Cloudflare Pages へのデプロイ手順](docs/デプロイ手順書.md)

ソースコードは `src/` にあります。生成した画像は `icons/` に保存されます。公開する画像を `icons_dist/` にコピーし、加工してからデプロイしてください。

Git では `icons_dist/gui/` 以下の全ファイルと、`icons/`、`icons_dist/` 直下の `.gitkeep` を管理します。その他の画像は管理対象外なので、加工した画像は別途バックアップしてください。
