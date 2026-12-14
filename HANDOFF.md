# CFOP Cross Timer / F2L BRD Drill — 設計判断・引き継ぎメモ

## 1. 概要・運用環境・互換性（厳守）
- **公開先**: GitHub Pages（`https://rausumaru.github.io/cfop-cross-timer/`）
- **構成**: Vite 7 + TypeScript + Tailwind CSS v4 (`@tailwindcss/vite`) + Vitest 5 のマルチページ構成（`base: './'`、`index.html` + `f2l-brd.html`）、GitHub Actions（[deploy-pages.yml](.github/workflows/deploy-pages.yml)）で `dist/` を配信
- **データ互換性（`localStorage`）**:
  - Cross Timer（変更厳禁）: `cfop_cross_timer_solves_v2` / `cfop_cross_timer_settings_v1` / `cfop_cross_timer_colors_v1`
  - F2L BRD Drill（分離保存）: `f2l_brd_solves_v1` / `f2l_brd_settings_v1` / `f2l_brd_algs_v1`
  - 配色 `cfop_cross_timer_colors_v1` のみ共有。F2L BRD の UI テーマは初回のみ `cfop_cross_timer_settings_v1` から読み取り専用で初期値を取得（書き込みはしない）

## 2. Cross Timer（[index.html](index.html)）の確定仕様
- **互換方針**: ロジック・UI は既存単一ファイルを維持し、ヘッダーへの `F2L BRD` 相互リンクとインライン favicon のみ追加。
- **確定仕様**: 調和平均（`DNF = ∞`）・左ペイン6枚統計・`15秒 / 無制限 / 計測なし` 3モード・タイム表示3段階・グラフ4タブ・D面4回転基準のスクランブル判定。

## 3. F2L BRD ドリルの確定仕様・実装状況（モック照合・反映済み）
- **4.1 ヘッダー整理と統合設定モーダル（[f2l-brd.html](f2l-brd.html), [src/f2l-brd/main.ts](src/f2l-brd/main.ts)）**:
  - ヘッダー（`B` / `F2L BRD`）を「`測定 / 練習` 切替＋`U奥帯: ON/OFF`」と「`⚙ 設定`」の2群へ分離。
  - `⚙ 設定` モーダルは1行ヘッダー（ピル型3タブ `テーマ` / `手順編集` / `色調整`）＋状況別フッター固定・中央スクロール構成（`テーマ` カード枠強調＋`✓ 選択中`、`手順編集` は [`verifyCustomAlgForCase`](src/f2l-brd/cases.ts) 必須検証＋上端エラー自動解除、`色調整` はモバイル幅でプレビュー上部配置）。
  - 仕様注釈・待機中の空枠・事前ネタバレ・答え枠の二重表示・BRD帯 `B`/`D` 文字・自明な凡例を削除。
- **4.2 3D キューブ表現（[src/f2l-brd/cases.ts](src/f2l-brd/cases.ts), [src/f2l-brd/cube3d.ts](src/f2l-brd/cube3d.ts)）**:
  - D面クロスエッジ（`F[7]`・`R[7]` 等）を常時表示し、待機中・HOLDING 中もセンター＋クロスのみ揃った立体キューブを表示（`createIdleCubeStickers`）。
  - 確認／答え合わせ時は BRD 帯（`B[6]`・`D[8]`、文字なし）に加え、`U奥帯: OFF` でも出題エッジが `UB` / `UL` なら該当裏側面帯（`B[1]` / `L[1]`）のみ追加表示。
- **4.3 操作・レイアウト固定**:
  - 測定中も周辺 UI を維持（A案）し、左ペイン `308px`、キューブ `244×244`（モバイル `224×224`）・ステージ右パネル `340px`・固定高スロット（上段 `52px` / 下段 `104px`）・モバイル最上部ステージ配置で全状態 `0px` 座標固定。
  - 練習モードは `次のパターン (Space)`（ステージタップ可）と `確認 (A)` の2ボタン構成とし、答え表示後は `確認` ボタン自体を非表示化。右クリック誤反応防止と `window.blur` 時 `HOLDING` 解除を実装。
- **4.4 表記・統計・グラフ（[src/f2l-brd/stats.ts](src/f2l-brd/stats.ts), [src/f2l-brd/storage.ts](src/f2l-brd/storage.ts), [src/shared/charts.ts](src/shared/charts.ts)）**:
  - EO 表記を `good / bad` に統一（答え合わせ・内訳・手順編集・履歴展開は `黄色面D向き・EO good`、履歴1行目は `D・good`、展開行も先頭 AUF バッジ強調）。
  - 履歴色ドット・内訳集計を `R面色`（`F=G→R`, `F=R→B`, `F=B→O`, `F=O→G`）へ変更し、既存データ互換・旧 `breakdownAxis` 自動移行を維持。
  - 統計4枚目を `試行`（`成功 X%・DNF Y`）とし、グラフは `Ao推移`（`Ao5` 初期 ON・横軸 `#` 目盛り）・`内訳`（`ケース` / `R面色` / SVG 版 `ケース×エッジ位置` 6×4 ヒートマップ）・`分布`（狭幅ビン調整・衝突回避付き）の3タブ構成。

## 4. 検証状況・残タスク
- **自動検証**: `npm run typecheck`、`npm test`（4ファイル17テスト：全96パターンF2L完成＋クロス維持、待機キューブ・R面変換・設定移行、SAT非交差＆UB/UL裏側面帯、R面別・6×4表統計）、`npm run build` すべて通過。
- **ブラウザ＆UX検品**: 実ブラウザ（`1280×593`・`1024×720`・`390×844`）でモックとの並置比較、コンソール／ページエラー 0 件、`0px` ズレ、全タブ・設定モーダル・実測データ反映を確認し、`ux-critic` 比較検品2周目で実用上の粗・見た目差異ゼロを確認済み。
- **GitHub Pages 運用メモ**: 初回 `main` 反映時の GitHub Settings → Pages → Source が `GitHub Actions` になっていることを維持。
