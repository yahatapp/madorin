# madorin — 家づくり間取り検討 LINE ミニアプリ (AGENTS.md)

このリポジトリは、**未認証 LINE ミニアプリ（審査不要・個人用途）** として動作するスマホファースト（`320px` 基準）の間取り検討アプリの開発ワークスペースです。

## 1. 実行モード & MVP 要件

- **実行モード切替 (`cloudflare.config.ts`)**:
  - **ローカル開発 / Cloudflare Preview (`isPreview: true`, `mode: "development" | "preview"`)**: `APP_RUNTIME_MODE = "web_preview"`（通常 Web アプリ動作・`@line/liff` 非ロード・`ALLOWED_LINE_USER_IDS = "*"`）
  - **本番 (`line_mini_app`)**: `APP_RUNTIME_MODE = "line_mini_app"`（未認証 LINE ミニアプリ動作・`https://miniapp.line.me/{LIFF_ID}/share/{token}` 共有リンク生成・IDトークン検証＆許可リスト制）
- **土地・建物設定**: 土地サイズ入力、前面道路（4方位・幅員・4m未満自動/手動セットバック）、共用部分（旗竿通路等）、建物形状（長方形/L字/コの字/カスタムブロック）、1階/2階切替・階段自動同期
- **プリセット & 窓連動日当たり**: 14種プリセット＋窓（掃き出し/腰窓/高窓）、方位・北角回転、季節/時間帯別の室内光帯ポリゴン＋日照室ハイライト
- **保存・共有・アクセス制御**: ユーザーあたり最大 **5 件** (`MAX_PLANS_PER_USER = 5`)、デフォルト共有 ON (`isShared = true`)、本番は許可された LINE `userId` のみ利用可能

## 2. 技術スタック & 設計規約

- **Frontend / App Router**: Next.js 16 App Router API surface on **`vinext`** + **Vite 8** + React 19 + TypeScript (`strict: true`) + `@line/liff`
- **UI / Design System**: Material Design 3 トーナルカラーシステム（`src/app/globals.css`）× Tailwind CSS v4 (`@tailwindcss/vite`) × shadcn/ui（最小幅 `320px` 横スクロール禁止、`min-h-11 min-w-11` タップ領域厳守）
- **Hosting / API**: **Cloudflare Workers** + **`@cloudflare/vite-plugin` v2** + **`cf` CLI** + **`cloudflare.config.ts`**（Wrangler / OpenNext 不使用。`cloudflare:workers` の `env` を `src/db/index.ts` で直接参照）
  - `@cloudflare/vite-plugin` v2 / `cf` の設定ファイルは `cloudflare.config.json` ではなく型付きの **`cloudflare.config.ts`** を使用
  - カスタムドメインは `madorin.yahatapp.dev`（`yahatapp.dev` ゾーン・Production / Preview ともに有効、`cloudflare.config.ts` の `worker.domains` で宣言）
  - **Cloudflare Access**: Cloudflare アカウント全体で **Preview に対して Cloudflare Access が有効** になっているため、Preview 環境の `web_preview` モード（`ALLOWED_LINE_USER_IDS = "*"`）はインフラ層で保護されている前提で扱うこと
- **Database**: **Cloudflare D1 (SQLite)** + **Drizzle ORM** (`src/db/schema.ts`, `drizzle/migrations/`)
- **寸法・計算ルール**: すべての物理寸法・座標は整数ミリメートル (`mm`) で保持し、尺モジュール (`910mm` / `455mm`) や `m`・`帖`・`坪` は表示層で変換する

## 3. コマンド

```bash
pnpm dev              # Vite + vinext 開発サーバー (web_preview モード)
pnpm typecheck        # cf workers types && tsc --noEmit
pnpm lint             # ESLint
pnpm test             # Vitest 単体・APIテスト
pnpm db:generate      # Drizzle SQL マイグレーション生成
pnpm db:migrate:local # ローカル D1 マイグレーション適用 (cf CLI)
pnpm build            # 本番ビルド (.cloudflare/output/v1/, line_mini_app)
pnpm build:preview    # プレビュービルド (CLOUDFLARE_PREVIEW_BUILD=true, web_preview)
pnpm deploy:preview   # Cloudflare Preview デプロイ (vinext-cloudflare previews deploy)
pnpm deploy           # 本番デプロイ (vinext-cloudflare deploy)
```
