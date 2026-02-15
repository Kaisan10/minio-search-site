# MinIO Search Site (MinIO 検索サイト)

MinIO S3 に保存された Markdown ファイルを検索するための Google 風検索インターフェースです。S3 バケット内の `.md` ファイルをクロールしてインデックス化し、高速でレスポンシブな検索 UI を提供します。

## 特徴

- **S3 インデックス化**: MinIO/S3 バケット内の Markdown ファイルを自動的にインデックス化。
- **レスポンシブ UI**: モダンでクリーンな、モバイル対応の検索インターフェース。
- **ダークモード**: ライト、ダーク、システムテーマをサポート。
- **セキュリティ**: XSS 対策、レート制限、セキュリティヘッダーなどの保護機能を搭載。
- **オープンソース対応**: 環境変数による設定管理。

## 動作要件

- [Node.js](https://nodejs.org/) (v14 以上)
- [MinIO](https://min.io/) または Markdown ファイルが保存された S3 互換ストレージ。

## セットアップ

1. **リポジトリをクローン**:
   ```bash
   git clone https://github.com/kaisan10/minio-search-site.git
   cd minio-search-site
   ```

2. **依存関係のインストール**:
   ```bash
   npm install
   ```

3. **環境変数の設定**:
   `.env.example` を `.env` にコピーして、情報を入力してください。
   ```bash
   cp .env.example .env
   ```

4. **サーバーの起動**:
   - 開発モード:
     ```bash
     npm run dev
     ```
   - 本番モード:
     ```bash
     npm start
     ```

## 設定項目 (.env)

| 変数名 | 説明 |
| --- | --- |
| `MINIO_ENDPOINT` | MinIO/S3 サーバーの URL。 |
| `MINIO_ACCESS_KEY` | S3 アクセスキー。 |
| `MINIO_SECRET_KEY` | S3 シークレットキー。 |
| `BUCKET_NAME` | Markdown ファイルが保存されているバケット名。 |
| `EXCLUSION_LIST` | 検索結果から除外する URL フラグメント（カンマ区切り）。 |
| `OFFICIAL_SITES` | 特定のサイトをブーストするための JSON 配列。 |
| `PORT` | サーバーが待機するポート（デフォルト: 3000）。 |

## ライセンス

このプロジェクトは MIT ライセンスの下で公開されています。詳細は [LICENSE](LICENSE) ファイルをご覧ください。
