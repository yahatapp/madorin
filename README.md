# madorin — 家づくり間取り検討 LINE ミニアプリ

**未認証の LINE ミニアプリ（個人用途・審査不要）** として動作する、スマートフォン（`320px` 基準）向けの間取り検討 Web アプリケーションです。

Cloudflare Preview (`pnpm build:preview` / `pnpm deploy:preview`) およびローカル開発 (`pnpm dev`) では自動的に **`web_preview` モード** に切り替わり、LINE ミニアプリではなく**通常の Web アプリ**として動作確認できます。

## 技術構成

- **Frontend / App Router**: Next.js 16 App Router API surface on **`vinext`** + **Vite 8** + React 19 + TypeScript (`strict: true`) + `@line/liff`（`line_mini_app` モード時のみ動的ロード）
- **Hosting / Tooling**: **Cloudflare Workers** + **`@cloudflare/vite-plugin` v2** + **`cf` CLI** + **`cloudflare.config.ts`**（Wrangler / OpenNext 廃止）
  - Note: `@cloudflare/vite-plugin` v2 と `cf` CLI の公式設定ファイル名は `cloudflare.config.json` ではなく型付きの **`cloudflare.config.ts`** です。
- **Database**: **Cloudflare D1 (SQLite)** + **Drizzle ORM** (`src/db/schema.ts`, `drizzle/migrations/`)
- **UI**: Material Design 3 トーナルデザイン × Tailwind CSS v4 (`@tailwindcss/vite`) × shadcn/ui（320px モバイル最適化）

## 実行モードの自動切替 (`cloudflare.config.ts`)

| 環境 | `APP_RUNTIME_MODE` | 認証・SDK 動作 | 共有 URL 形式 |
| --- | --- | --- | --- |
| ローカル開発 (`vite dev`) / Cloudflare Preview (`CLOUDFLARE_PREVIEW_BUILD=true` / `isPreview: true`) | `web_preview` | 通常 Web アプリ動作（`@line/liff` 非ロード・`ALLOWED_LINE_USER_IDS="*"`） | `{origin}/share/{token}` |
| Cloudflare 本番 (`vite build` / `vinext-cloudflare deploy`) | `line_mini_app` | 未認証 LINE ミニアプリ動作（IDトークン検証＋許可リスト制） | `https://miniapp.line.me/{LIFF_ID}/share/{token}` |

## ドメイン・アクセス制御メモ

- **カスタムドメイン**: `madorin.yahatapp.dev`（`yahatapp.dev` ゾーン・Production / Preview 両方で有効。[cloudflare.config.ts](cloudflare.config.ts) の `worker.domains` で宣言管理）
- **Cloudflare Access（Preview 保護）**: Cloudflare アカウント全体で **Preview 環境に対して Cloudflare Access が有効** になっています。アプリ側の Preview モードは `ALLOWED_LINE_USER_IDS="*"` の通常 Web 動作ですが、外部からの不正アクセスは Cloudflare Access 側で保護されます。

## セットアップ & 開発コマンド

```bash
# 1. ローカル D1 マイグレーション適用 (cf CLI)
pnpm db:migrate:local

# 2. 開発サーバー起動 (web_preview モード / 通常Web動作)
pnpm dev

# 3. 検証一式
pnpm typecheck        # cf workers types && tsc --noEmit
pnpm lint             # ESLint
pnpm test             # Vitest 単体・APIテスト
pnpm build            # 本番ビルド (line_mini_app モード)
pnpm build:preview    # プレビュービルド (web_preview モード)

# 4. Cloudflare デプロイ (cf CLI / vinext-cloudflare)
pnpm deploy:preview   # Cloudflare Preview デプロイ (通常Webアプリ動作)
pnpm deploy           # 本番デプロイ (未認証 LINE ミニアプリ動作)
```

## 本番環境変数（未認証 LINE ミニアプリ）

- `LINE_MINI_APP_LIFF_ID`: LINE ミニアプリチャネルの LIFF ID
- `LINE_MINI_APP_CHANNEL_ID`: LINE ミニアプリチャネルのチャネル ID（ID トークン検証用）
- `ALLOWED_LINE_USER_IDS`: 個人利用で許可する LINE `userId`（カンマ区切り、D1 `allowed_users` テーブル併用）
- `MAX_PLANS_PER_USER`: ユーザーごとの保存上限（最大 `5`）
