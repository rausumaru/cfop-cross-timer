# AGENTS.md — CFOP Cross Timer / F2L BRD Drill

## 1. 技術スタック・検証コマンド
- **公開先**: GitHub Pages（`https://rausumaru.github.io/cfop-cross-timer/`、Settings → Pages → Source は `GitHub Actions` を維持）
- **構成**: Vite 7 + TypeScript + Tailwind CSS v4 (`@tailwindcss/vite`) + Vitest 5 のマルチページ構成（`base: './'`、`index.html` + `f2l-brd.html`）
- **CI / デプロイ**: `.github/workflows/deploy-pages.yml`（PR 時は `typecheck` / `test` / `build` のみ、`main` push または手動実行時に GitHub Pages へデプロイ）
- **検証コマンド**:
  - `npm run typecheck`
  - `npm test`
  - `npm run build`

## 2. データ互換性（厳守）
- **Cross Timer（キー・保存形式の変更厳禁）**:
  - `cfop_cross_timer_solves_v2`
  - `cfop_cross_timer_settings_v1`
  - `cfop_cross_timer_colors_v1`
- **F2L BRD Drill（分離保存）**:
  - `f2l_brd_solves_v1` / `f2l_brd_settings_v1` / `f2l_brd_algs_v1`
- 配色 `cfop_cross_timer_colors_v1` のみ共有する。F2L BRD の UI テーマは初回のみ `cfop_cross_timer_settings_v1` から読み取り専用で初期値を取得し、書き込みは行わない。

## 3. 恒久仕様・UI / 操作設計方針
- **Cross Timer（`index.html`）**:
  - ロジック・UI は既存単一ファイルを維持し、ヘッダーへの `F2L BRD` 相互リンクとインライン favicon のみ追加した構成を保つ。
  - 調和平均（`DNF = ∞`）・左ペイン 6 枚統計・`15秒 / 無制限 / 計測なし` 3 モード・タイム表示 3 段階・グラフ 4 タブ・D 面 4 回転基準のスクランブル判定を維持する。
- **F2L BRD ドリル（`f2l-brd.html` / `src/f2l-brd/`）**:
  - ヘッダーは「`測定 / 練習` 切替＋`U奥帯: ON/OFF`」と「`⚙ 設定`」の 2 群構成。設定モーダルは 1 行ヘッダー（ピル型 3 タブ `テーマ` / `手順編集` / `色調整`）＋状況別フッター固定・中央スクロール構成（`手順編集` は `verifyCustomAlgForCase` 必須検証）。
  - 3D キューブは D 面クロスエッジ常時表示・待機／HOLDING 中はセンター＋クロス表示（`createIdleCubeStickers`）。確認／答え合わせ時は BRD 帯（文字なし）に加え、`U奥帯: OFF` でも出題エッジが `UB` / `UL` なら該当裏側面帯（`B[1]` / `L[1]`）のみ追加表示。
  - 測定中も周辺 UI を維持し、固定高スロット（上段 `52px` / 下段 `104px`）等で全状態 `0px` 座標固定を守る。練習モードは `次のパターン (Space)` と `確認 (A)` の 2 ボタン（答え表示後は `確認` を非表示）。右クリック誤反応防止と `window.blur` 時 `HOLDING` 解除を維持する。
  - EO 表記は `good / bad` 統一、履歴色ドット・内訳集計は `R面色` 基準（旧 `breakdownAxis` 自動移行を維持）、統計 4 枚目は `試行`（`成功 X%・DNF Y`）、グラフは `Ao推移` / `内訳`（`ケース` / `R面色` / SVG 6×4 ヒートマップ） / `分布` の 3 タブ。

## 4. Antigravity / Gemini 併用共通ルール
- **作業開始時**: `AGENTS.md`・`HANDOFF.md`・直近コミット・オープン中 PR を必ず確認する。
- **ブランチ運用**: Antigravity は `main` 直接プッシュ（大きな確認事項や引き継ぎ時のみ PR）、Gemini アプリは常に `gemini/<topic>` ブランチ＋PR 必須。
- **`HANDOFF.md` 書式**: 動的な現在地・設計判断・未決事項・直近の作業ログ最新 5 件のみ（40〜80 行目安）。作業ログ形式は `- YYYY-MM-DD HH:MM JST | <作業元> | <ブランチ名 or main直接> | <内容>`。
- **Gemini アプリ側の自動マージ線引き**:
  - 自動マージ可（CI 通過後に Squash merge）：ドキュメント／コメント更新、UI に触れないロジック修正（単体テスト通過）、単体テスト追加。
  - PR で止める（Antigravity／目視確認後にマージ）：UI・見た目・CSS・操作系全般、`localStorage` 互換に触れる変更、GitHub Pages へ即公開される大きな機能追加。
- **途中引き継ぎ**: 最初から確認待ちなら Draft PR、既存 PR からの引き継ぎはタイトル先頭に `[引き継ぎ]` を付けてコメントに 4 項目（止まった理由・変更の意図と確認済み範囲・詰まっている箇所・お願い）を追記する。
