---
name: aidlc-antigravity
description: >-
  Antigravity向け AWS AI-DLC V2 (awslabs/aidlc-workflows) ハイブリッド実行スキル。
  間取り検討LIFFアプリ (madori-liff) のMVPサイクル (mvpスコープ 20/30ステージ) や機能追加・バグ修正を、
  公式 aidlc エンジン CLI と Antigravity のツール (ask_question, invoke_subagent, update_steps) を連動させて進める際に使用する。
---

# AI-DLC V2 on Antigravity (Hybrid Orchestration Guide)

このスキルは、AWS 公式 `aidlc` CLI (`2.12.0` / `.codex/` エンジン＆`.agents/skills/aidlc*`) と Antigravity ネイティブ機能を統合して AI-DLC V2 ワークフローを実行するための手順書です。

## 1. 基本実行ループ（オーケストレーション）

1. **セッション状態確認**:
   - 必ず `CODEX_THREAD_ID="<conversationId>"`（または一意のセッションID）と `PATH="$HOME/.local/bin:$PATH"` を設定して公式エンジンを実行する:
     ```bash
     export PATH="$HOME/.local/bin:$PATH"
     export CODEX_THREAD_ID="agy-session"
     aidlc engine status
     ```
   - 次に進む際は `aidlc engine orchestrate next` を実行し、返却された directive JSON (`kind`: `run-stage` | `ask` | `done` | `error` | `load-steering` 等) に従う。
   - **重要**: 公式オーケストレータースキル [SKILL.md](../aidlc/SKILL.md) および各ステージスキル (`.agents/skills/aidlc-<stage>/SKILL.md`) の手順を正本として遵守する。

2. **進捗の可視化 (`update_steps` / `update_focus`)**:
   - フェーズやステージ、Construction Unit が切り替わるたびに Antigravity の `update_steps` と `update_focus` を更新し、現在の `Intent` / `Stage` / `Unit` をユーザーへ明示する。

## 2. 質問票と `ask_question` の同期（Human Oversight）

AI-DLC V2 の各ステージでは `<record>/<phase>/<stage>/<stage>-questions.md` が真実のソースとなります。

1. ステージ定義が求める質問票を `<stage>-questions.md` に作成する（選択肢 `A〜D` + `X. Other`、`[Answer]:` タグ付き）。
2. Antigravity の `ask_question` ツールを使って同じ質問と選択肢をユーザーに提示する（推奨選択肢がある場合は先頭に `(Recommended)` を付ける）。
3. ユーザーの回答を受け取ったら:
   - `<stage>-questions.md` の `[Answer]:` 行へ回答を書き込む。
   - 公式エンジンへ決定ログを記録する:
     ```bash
     aidlc engine log decision --stage <stage-slug> --decision "<質問要約>" --options "<選択肢>"
     aidlc engine log answer --stage <stage-slug> --question "<Q番号>" --answer "<選択結果>"
     ```
4. `summary_confirmation` が `on` の場合は要約確認を提示し、確認後に成果物を生成する。

## 3. 独立レビュー & コラボレーター (`invoke_subagent`)

- **ステージ独立レビュー（必須）**:
  - Ideation / Inception の製品系ステージは `.codex/agents/aidlc-product-lead-agent.md`、設計・実装系ステージは `.codex/agents/aidlc-architecture-reviewer-agent.md` のロールに従い、`invoke_subagent` (`Workspace: "inherit"`) で**独立したサブエージェント**としてレビューを実行する。
  - レビュアーにはステージ定義・Q&A・成果物のみを渡し、ビルダーの `memory.md`（作業日記）や内部計画は見せない。
  - レビュー結果 (`READY` / `NOT-READY`) は `<stage>/reviews/review-NN.md` に保存し、`aidlc engine log review` でレシートを記録する。
- **Mob / Hub-and-Spoke ステージ**:
  - Stage 2.2 (`practices-discovery`) や Stage 2.4 (`user-stories`) 等で `collaborators` が有効な場合は、`invoke_subagent` (`Workspace: "inherit"`) で各専門ロール（`.codex/agents/aidlc-*-agent.md`）を並列起動して貢献ファイルを統合する。

## 4. 承認ゲートと Antigravity 2フェーズ連携

- ステージ成果物と独立レビューが揃ったら、公式手順に従い `aidlc engine orchestrate report --stage <stage-slug> --result awaiting-approval` を実行し、ユーザーへ承認ゲート（Approve / Request Changes）を提示する。
- **禁止**: ユーザーの明示的な承認なしに `aidlc-state.md` を `[x]` にしたり `approve` を記録したりしてはならない。
- Construction Phase (Stage 3.1〜3.7) では Unit-major（1 Unit ずつ設計→実装→検証）を基本とし、Construction Verification Command の候補として以下を提案・記録する:
  ```bash
  pnpm typecheck && pnpm lint && pnpm test && pnpm cf:build
  ```
