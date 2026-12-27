# madorin — 家づくり間取り検討 LINE LIFF アプリ (AGENTS.md)

このリポジトリは、**LINE LIFF（無料・審査不要の LINE Login チャネル配下）** で動作するスマホファースト（`320px` 基準）の間取り検討アプリの開発ワークスペースです。

## 1. MVP 要件

- **動作形態**: LINE LIFF アプリとして動作（ローカル検証時は `NEXT_PUBLIC_LIFF_MOCK=true` で動作）
- **土地・建物設定**: 土地サイズ（間口・奥行）入力、建物形状（長方形 / L字 / コの字 / ブロック構成）入力、**1階と2階**の切替・階層間整合（階段位置連動など）
- **主要要素プリセット & 可変パラメータ**: トイレ・ユニットバス・洗面・キッチン・LDK・洋室・階段・玄関などのプリセット配置と、**階段有効幅（例: 750〜1000mm）**・段数・規格サイズ・建具種別など要素ごとの可変パラメータ編集
- **車両プリセット**: 軽自動車・コンパクトカー・ミニバン/SUV 等の敷地配置（ドア開閉クリアランス含む）
- **前面道路・法規補助**: 前面道路（接道方位・幅員）設定、**セットバック**（4m未満道路の自動計算・手動調整）、**共用部分**（旗竿通路・共有持分等）入力
- **方位・日当たり**: 東西南北（北角回転対応）の概念と、日本標準緯度（冬至・春秋分・夏至 × 朝/昼/夕）の超簡易日当たりシミュレーション
- **保存・共有・アクセス制御**:
  - LINE ログイン認証 & **許可された LINE アカウント ID (`userId`) のみ利用可能**（`ALLOWED_LINE_USER_IDS` 環境変数 + D1 `allowed_users` テーブル）
  - ユーザーごとに間取り記録を**最大 5 件** (`MAX_PLANS_PER_USER = 5`) 保持
  - 作成した間取りは**デフォルトで共有有効 (`isShared = true`, `shareToken` 自動発行)**

## 2. 技術スタック & 設計規約

- **Frontend / SPA**: Next.js 16 (App Router, クライアント主導 SPA), React 19, TypeScript (`strict: true`), `@line/liff`
- **UI / Design System**: **Material Design 3 (MD3)** トーナルカラーシステム（`src/app/globals.css`）× **Tailwind CSS v4** × **shadcn/ui** (`src/components/ui/`)
  - **320px モバイル前提**: 最小幅 `320px` で横スクロール発生禁止 (`overflow-x-hidden`)、操作ターゲットは最低 `44×44px` (`min-h-11`)
- **Hosting / API**: **Cloudflare Workers** + **OpenNext (`@opennextjs/cloudflare`)** + `wrangler.jsonc` (`nodejs_compat`)
  - Workers エッジランタイム制約に従い、Node 固有のネイティブバイナリやローカル FS 依存コードを API ルートに持ち込まない
- **Database**: **Cloudflare D1 (SQLite)** + **Drizzle ORM** (`src/db/schema.ts`, `drizzle/migrations/`)
- **寸法・計算ルール**:
  - すべての物理寸法・座標は **整数ミリメートル (`mm`)** で保持し、尺モジュール (`910mm` / 半間 `455mm`) や `m`・`帖`・`坪` は表示層で変換する

## 3. 主要ディレクトリ & コマンド

- `src/types/floor-plan.ts`: 間取りドメイン型・定数 (`MAX_PLANS_PER_USER = 5`)
- `src/config/presets.ts`: 設備・居室・階段・車両プリセット定義と初期プラン
- `src/lib/sunlight.ts`: 超簡易日当たり・影ベクトル・道路セットバック計算
- `src/lib/auth/line-auth.ts`: LINE IDトークン検証 & LINEアカウントIDアローリスト判定
- `src/db/schema.ts` / `src/db/index.ts`: D1 Drizzle スキーマ & コンテキスト取得
- `src/app/api/`: `health/route.ts`, `plans/route.ts`
- `docs/templates/`: ADR / プリセット追加仕様テンプレート

```bash
pnpm dev              # Next.js 開発サーバー (D1 バインディング連携)
pnpm typecheck        # TypeScript 型チェック (tsc --noEmit)
pnpm lint             # ESLint
pnpm test             # Vitest 単体テスト
pnpm db:generate      # Drizzle SQL マイグレーション生成
pnpm db:migrate:local # ローカル D1 へマイグレーション適用
pnpm build            # Next.js 本番ビルド
pnpm cf:build         # OpenNext Cloudflare Workers バンドル生成
```

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
