# プリセット要素追加仕様テンプレート

新規の住宅設備・居室・車両プリセットを `src/config/presets.ts` に追加する際の仕様書テンプレートです。

## 基本情報
- **ID (`presetId`)**: `kebab-case`（例: `stairs-l`, `car-suv`）
- **表示名 (`name`)**: 日本語名称
- **短縮ラベル (`shortLabel`)**: 320px 図面表示用の2〜5文字
- **カテゴリ (`category`)**: `room` | `wet_area` | `stairs` | `entrance` | `storage` | `vehicle` | `zone`
- **配置可能階層 (`allowedFloors`)**: `[1]`, `[2]`, `[1, 2]`, `["lot"]`
- **1F/2F連動 (`syncAcrossFloors`)**: `true` | `false`

## 標準寸法・可変範囲（すべて整数 mm）
| 項目 | デフォルト (mm) | 最小 (mm) | 最大 (mm) | 備考（尺モジュール換算等） |
| :--- | ---: | ---: | ---: | :--- |
| 幅 (`widthMm`) | 910 | 780 | 1820 | 0.5P / 1.0P |
| 奥行 (`depthMm`) | 1820 | 1365 | 2730 | 1.0P |

## 可変パラメータ (`parameters`)
| `key` | ラベル | `type` | 範囲 / 選択肢 | デフォルト値 | 設計上の意図 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `exampleWidthMm` | 有効幅 | `number` | 750..1000 (step 10) | 780 | 通路・有効幅確認用 |
