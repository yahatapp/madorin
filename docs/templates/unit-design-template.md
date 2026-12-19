# Unit Design Template: <unit-name>

- **Intent**: `<YYMMDD>-madori-liff-mvp`
- **Unit Kind**: `ui` | `service` | `library` | `spec` | `packaging`
- **依存 Unit**: なし / `<upstream-unit>`

## 1. 機能設計 (Stage 3.1)
- 対象要件・ユーザーストーリー:
- 扱うデータ型 (`src/types/floor-plan.ts`):
- コンポーネント / API ルート一覧:

## 2. 非機能設計 (Stage 3.2 - 3.3)
- **320px モバイル適合性**:
  - [ ] 320px 幅で横スクロールが発生しない (`overflow-x-hidden`)
  - [ ] タッチターゲットが `44x44px` 以上である
  - [ ] Material Design 3 トークン（`globals.css`）と shadcn/ui に準拠している
- **セキュリティ & 権限**:
  - [ ] LINE ID トークン検証 + `allowed_users` / `ALLOWED_LINE_USER_IDS` チェック済み
  - [ ] 所有者チェック・共有トークン検証済み
- **Workers パフォーマンス**:
  - [ ] Cloudflare Workers (`nodejs_compat`) バンドルに問題ない

## 3. テスト計画 (Stage 3.5 - 3.6)
- Vitest 単体テスト対象:
- 手動 / ブラウザ検証項目（320px ビューポート・1F/2F切替・共有動作）:
