# LINE LIFF × Cloudflare Workers × D1 アーキテクチャ規約（AI-DLC共通）

## 1. 無料・審査不要の LIFF 構成
- **LINE Login チャネル配下の LIFF アプリ**として構築する（Messaging API の公式アカウント認証・ボット審査は不要）。
- クライアントは `@line/liff` を使用し、`liff.init({ liffId })` → 未ログイン時 `liff.login()` → `liff.getIDToken()` を取得する。
- 開発・CI・320px ブラウザ検証用に `NEXT_PUBLIC_LIFF_MOCK=true` モードを維持し、モックユーザー (`U0000000000000000000000000000mock`) で全フローをテスト可能にする。

## 2. LINE アカウント ID による利用制限
- サーバー側 API (`src/lib/auth/line-auth.ts`) にて ID トークンを `https://api.line.me/oauth2/v2.1/verify` で検証し、`sub` (LINE `userId`) を取得する。
- 許可判定は以下の2系統で行う:
  1. 環境変数 / Secrets `ALLOWED_LINE_USER_IDS`（カンマ区切り）
  2. Cloudflare D1 `allowed_users` テーブル（`is_active = 1`）
- いずれにも一致しない場合は `HTTP 403 Forbidden` を返し、許可されたユーザーのみ間取りの作成・閲覧・編集を行えるようにする。

## 3. ユーザーあたり最大5件保存 & デフォルト共有
- `floor_plans` テーブルに `owner_line_user_id` ごと最大 `MAX_PLANS_PER_USER = 5` 件を保持する。
- 新規作成時は `is_shared = true`（`1`）およびランダムな `share_token` を**デフォルトで発行**する。
- 共有リンク (`/share/[token]` または `?share=<token>` API) 経由では、家族・設計担当者へ即座に共有できる設計とする（共有トグルで非公開化も可）。

## 4. Cloudflare Workers + OpenNext + D1 制約
- `src/db/index.ts` は `@opennextjs/cloudflare` の `getCloudflareContext({ async: true })` を通じて `env.DB` を取得する。
- Next.js 16 ビルドでは `next.config.ts` に `images: { unoptimized: true }` および `initOpenNextCloudflareForDev()` を設定し、`wrangler.jsonc` に `nodejs_compat` フラグを必須とする。
- Workers の CPU/メモリ制限（128MB）を意識し、日当たり計算や図面描画 SVG/Canvas ロジックはクライアントサイド SPA（React）に集約し、Workers API は認証・バリデーション・D1 CRUD に専念させる。
