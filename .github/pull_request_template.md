## 概要 / AI-DLC V2 トレーサビリティ
- **AI-DLC Intent**: `aidlc/spaces/default/intents/<intent-dir>`
- **対象 Stage / Unit**: 例) Construction Stage 3.5 / `<unit-name>`
- **変更内容**:

## 要件・制約チェックリスト
- [ ] **320px モバイル表示**: 320px 幅でレイアウト崩れ・横スクロールなし
- [ ] **Material Design 3 / shadcn/ui**: 共通トークンと既存 UI コンポーネントを使用
- [ ] **寸法・ドメイン整合**: 内部計算は整数 `mm`（尺モジュール `910mm/455mm` 対応）
- [ ] **認証・アクセス制御**: LINE LIFF + LINE アカウントID制限を維持
- [ ] **保存上限・共有**: 1ユーザー最大5件、新規保存のデフォルト `isShared = true` を維持

## 検証結果
- [ ] `pnpm typecheck`
- [ ] `pnpm lint`
- [ ] `pnpm test`
- [ ] `pnpm build && pnpm cf:build`
