# CFOP Cross Timer / F2L BRD Drill — 設計判断・引き継ぎメモ

## 1. 概要・運用環境・互換性（厳守）
- **公開先**: GitHub Pages（`https://rausumaru.github.io/cfop-cross-timer/`）
- **構成**: Vite 7 + TypeScript + Tailwind CSS v4 (`@tailwindcss/vite`) + Vitest 5 のマルチページ構成（`base: './'`、`index.html` + `f2l-brd.html`）、GitHub Actions（[deploy-pages.yml](.github/workflows/deploy-pages.yml)）で `dist/` を配信予定
- **データ互換性（`localStorage`）**:
  - Cross Timer（変更厳禁）: `cfop_cross_timer_solves_v2` / `cfop_cross_timer_settings_v1` / `cfop_cross_timer_colors_v1`
  - F2L BRD Drill（分離保存）: `f2l_brd_solves_v1` / `f2l_brd_settings_v1` / `f2l_brd_algs_v1`
  - 配色 `cfop_cross_timer_colors_v1` のみ共有。F2L BRD のUIテーマは初回のみ `cfop_cross_timer_settings_v1` から読み取り専用で初期値を取得（書き込みはしない）

## 2. Cross Timer（[index.html](index.html)）の確定仕様
- **互換方針**: ロジック・UIは既存単一ファイルを維持し、ヘッダーへの `F2L BRD` 相互リンクとインライン favicon のみ追加。`src/shared/` への統合は新ツール安定後に検討。
- **確定仕様**: 調和平均（`DNF = ∞`）・左ペイン6枚統計・`15秒 / 無制限 / 計測なし` 3モード・タイム表示3段階・グラフ4タブ・D面4回転基準のスクランブル判定。

## 3. F2L BRD コーナー埋まり認識ドリル（実装済み）
- **共通基盤（`src/shared/`）**:
  - `theme.css`（csTimer風3テーマ変数）、`storage.ts`（`window.name` フォールバック＋Crossテーマ読取専用）、`colors.ts`（`#848b94` 中立グレー＋共有パレット）、`cube.ts`（`x/y/z`・2層回し・`M/E/S`・逆手順・先頭U合成）、`stats.ts`（WCA Ao・調和平均・分位点）、`charts.ts`（推移線・積上げ分布・横棒内訳）
- **対象ケース・96パターン（`src/f2l-brd/cases.ts`）**:
  - BRDコーナー3向き（`D / R / B`）× U面BRエッジ（`UF / UR / UB / UL` × EO `良 / 悪`）＝基本6ケース × D面黄・F面4色（緑・赤・青・橙）＝全96パターン。
  - 確定初期6手順（シミュレータ検証済み）＋カスタム手順編集モーダル（生手順の基準位置を自動判定して `preAuf` を自動合成）。
- **立体SVG・操作・統計（`src/f2l-brd/` + `f2l-brd.html`）**:
  - `cube3d.ts`: U・F・R 3面表示、周辺グレー、U層奥側帯（`L[0..2]` / `B[2..0]`、ON/OFF可）、答え合わせ時のBRD右奥 `B`・下 `D` 帯追加表示（他ポリゴンと非交差）。
  - 1段階タイマー（待機中はワイヤーフレーム隠し → `Space` 離しで出題＆開始 → 任意キー停止で答え合わせ表示 → 次 `Space` で即次問、`D` DNF / `Del` 削除 / `Esc` キャンセル）＋記録なし確認練習モード（`A`/`Space`・`Enter`/`N`）。
  - 統計2×2（`Ao5 / Ao12 / Ao50 / 総試行回数`）、履歴（`# / Time / Ao12 / ケース / DNF・×`、`+2` なし）、グラフ3タブ（`Ao推移` / `内訳分析` [6ケース・正面4色・エッジ4箇所] / `タイム分布`）。

## 4. 検証状況・残タスク
- **自動検証（[tests/](tests/)）**: `npm run typecheck`、`npm test`（4ファイル16テスト：全96パターンF2L完成・SAT非交差・統計・回転整合）、`npm run build` すべて通過。
- **ブラウザ検証**: 1280×720（Chrome）で相互遷移、タイマー計測、確認練習、U奥帯・手順編集・色調整モーダル、3タブグラフ、3テーマ、0コンソールエラーを確認済み。
- **反映時の残作業（ユーザー側）**: 初回 `main` 反映時のみ GitHub Settings → Pages → Source を `GitHub Actions` に切り替え。
