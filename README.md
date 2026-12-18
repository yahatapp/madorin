# madori-liff — 家づくり間取り検討 LINE LIFF アプリ

LINE の LIFF アプリ（無料・ボット審査不要の LINE Login チャネル配下）として動作する、スマートフォン（`320px` 基準）向けの間取り検討 Web アプリケーションです。

## MVP 要件

- **LIFF 動作**: LINE Login チャネル配下の LIFF アプリ（ローカル開発用モックモード搭載）
- **土地・道路・法規**: 土地サイズ入力、前面道路（接道方位・幅員）、セットバック（4m未満道路の自動計算・手動調整）、共用部分（旗竿通路等）入力
- **建物・階層**: 建物形状入力、1階 / 2階切替と連動要素チェック
- **プリセット & パラメータ**: トイレ・ユニットバス・洗面・キッチン・LDK・洋室・階段・玄関などのプリセット、階段有効幅等の可変パラメータ、車（軽/普通車/ミニバン）プリセット
- **日当たりシミュレーション**: 東西南北（北角調整対応）と季節/時間帯別の超簡易日当たりシミュレーション
- **認証・共有**: LINE ログイン、LINE アカウント ID (`userId`) による利用制限、ユーザーあたり最大 5 件保存、デフォルト共有 ON (`isShared = true`)
- **UI**: Material Design 3 トーナルデザイン × Tailwind CSS v4 × shadcn/ui（320px モバイル最適化）

## 技術構成

- **Frontend**: Next.js 16 (App Router SPA) + React 19 + TypeScript + `@line/liff`
- **Hosting / API**: Cloudflare Workers (`@opennextjs/cloudflare` + `wrangler.jsonc`)
- **Database**: Cloudflare D1 (SQLite) + Drizzle ORM (`src/db/schema.ts`, `drizzle/migrations/`)
- **AI-DLC**: AWS AI-DLC V2 (`aidlc` CLI 2.12.0, `mvp` スコープ) × Antigravity ハイブリッド構成

## セットアップ & 開発コマンド

```bash
# 1. 環境変数テンプレートのコピー
cp .env.example .env.local
cp .dev.vars.example .dev.vars

# 2. 開発サーバー起動 (320px モックモードがデフォルト有効)
pnpm dev

# 3. D1 ローカルマイグレーション適用
pnpm db:migrate:local

# 4. 検証一式
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm cf:build
```

## AI-DLC V2 MVP サイクルの進め方

プロジェクト初期化時に **Cycle 1 (`mvp` スコープ: 20/30 ステージ / Standard depth)** の Intent が作成済みです（Phase 0 完了・Stage `1.1 intent-capture` 開始待ち）。

```bash
export PATH="$HOME/.local/bin:$PATH"
aidlc engine status
```

Antigravity 上で「AI-DLC V2 の Stage 1.1 (Intent Capture) から進めて」と指示すると、`.agents/skills/aidlc-antigravity/SKILL.md` と `.agents/hooks.json` に沿って質問票・レビュー・承認ゲートを対話的に進行します。
