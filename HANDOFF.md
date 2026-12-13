# CFOP Cross Timer / F2L BRD Drill — 設計判断・引き継ぎメモ

## 1. 概要・運用環境・互換性（厳守）
- **公開先**: GitHub Pages（`https://rausumaru.github.io/cfop-cross-timer/`）
- **現行実体**: 単一ファイル構成の [index.html](index.html)（Tailwind CDN + バニラ JS、`main` 直下から配信中）
- **移行方針**: Vite + TypeScript + `@tailwindcss/vite` + Vitest + GitHub Actions（`.github/workflows/deploy-pages.yml`）のマルチページ構成（`base: './'`、`index.html` + `f2l-brd.html`）へ移行予定
- **データ互換性（`localStorage`）**:
  - Cross Timer（変更厳禁）: `cfop_cross_timer_solves_v2`（`${difficulty}|${inspectionMode}|${centerAlignMode}`）/ `cfop_cross_timer_settings_v1` / `cfop_cross_timer_colors_v1`
  - F2L BRD Drill（分離保存）: `f2l_brd_solves_v1` / `f2l_brd_settings_v1` / `f2l_brd_algs_v1`
  - 配色 `cfop_cross_timer_colors_v1` のみ共有。UIテーマは初回のみ `cfop_cross_timer_settings_v1` から初期値を読み取る（書き込みはしない）

## 2. Cross Timer（現行・`main` 反映済み）の確定設計判断
1. **DNF込み指標 = 調和平均（`DNF = ∞`）**: `H_N = N / Σ(1 / max(10ms, t_i))`（DNFは逆数0加算）。DNFで必ず悪化・DNF率20%前後でも張り付かない・長いインスペクションの短縮反映・成功は常にDNFより良い、の4条件を満たすため採用。
2. **左ペイン（統計6枚＋履歴）**: タイム表示時は `成功率 / 直近12回 / 連続成功 / HM5 / HM12 / Mean`（履歴は `HM12`）、タイム全非表示（`notime` / `hide_all`）時は安定性6枚（全体成功率・直近12/25回・現在/最大連続・DNF数）＋直近12回成功率。
3. **モード3択・タイム表示3段階**: `15秒(WCA) / 無制限 / 計測なし(notime)`。`notime` は `Enter`=成功・`D`=DNF（`Space` は誤爆防止で無効）。タイム表示は `all / hide_running / hide_all`（`notime` 時は無効化）。
4. **グラフ4タブ＋スクランブル**: `調和平均`（`HM12` のみ初期表示、凡例切替・ロバスト上限＋上端 `▲Xs` ピーク） / `成功率`（90%目標線） / `従来 Ao` / `タイム分布`。スクランブルは12手ランダム＋D面4回転の `countMaxAlignedCrossEdges`（`standard`: `<=1`、`exact1`: `===1`）。

## 3. F2L BRD コーナー埋まり認識ドリル（仕様・計画確定／未実装）
- **練習形式**: 画面に局面を表示し、手元の実機キューブを崩さず対応する手順を仮想的に回すドリル。
- **対象ケースと配色**: BRD本来のコーナー（向き3通り: `D / R / B`）× U面BRエッジ（4箇所 `UF / UR / UB / UL` × EO2通り `良 / 悪`）＝基本6ケース（AUF違い込み24通り）× D面黄色・F面4色（緑・赤・青・橙）＝全96パターン。将来的に「他スロットコーナー混入」「D面白色」「周辺色付き表示」へ広げやすい構造にする。
- **画面の見え方**: U・F・Rの3面立体表示（B・D面は死角）。周辺はグレー表示（クロス・センター・BRDコーナー・BRエッジのみ実色。白ステッカー `#f8fafc` や素体 `#1e293b` と明確に区別できる中立グレー）。U層奥側（B・L側）の細い帯あり（初期ON・設定でOFF可）。
- **操作と答え合わせ**:
  - **1段階タイマー**: 待機中は局面隠し（同寸枠でレイアウト維持）→ `Space` 離しで出題＆計測開始 → 任意キーでストップ＆**今解いた局面の答え合わせを表示したまま停止** → 次 `Space` 離しで次の問題へ即遷移（ミス時のみ `D` でDNF切替、`Backspace`/`Delete` で削除、`Esc` でキャンセル）。
  - **確認練習モード**: 記録を残さず「局面表示 → 答え表示 (`A`/`Space`) → 次の局面 (`Enter`/`N`)」を回せるモード切替を用意。
  - **答え合わせ表示**: 展開図ではなく**立体キューブ上で角度を保ったまま、BRDコーナーの右奥の辺（B面側）と下の辺（D面側）に細い帯を追加表示**（手前ステッカーと非交差）＋向きラベル＋先頭AUF付き手順（6ケース基準手順は編集・保存可）。
- **確定した初期手順（6ケース・シミュレータ検証済み）**:
  - `D向き・EO良`（基準 `UR`）: `R' U R U R' U R U' R' U' R`
  - `D向き・EO悪`（基準 `UL`）: `R' U R U f R' f'`
  - `R向き・EO良`（基準 `UR`）: `R' U' R U R' U' R`
  - `R向き・EO悪`（基準 `UB`）: `R' U2 R' F R F' R`
  - `B向き・EO良`（基準 `UR`）: `R' U R U' R' U R`
  - `B向き・EO悪`（基準 `UF`）: `R' U R f R f'`
- **統計・履歴・グラフ（ほぼDNFしない前提のため調和平均・成功率グラフは外す）**:
  - 統計カード **2×2**: `Ao5 (Best)` / `Ao12 (Best)` / `Ao50 (Best)` / `総試行回数 (DNF数 / 成功率)`（※単発Best・最遅ケースは置かない）。
  - 履歴: `# / Time / Ao12 / ケース / 操作（DNF・×、`+2`なし）`。行クリックでケース・正面（F面）の色・エッジ位置（`UF/UR/UB/UL`）・先頭AUF付き手順を展開。2段階確認リセット付き。
  - グラフ **3タブ**: `Ao推移`（初期 `Ao12`、凡例で `Ao5/Ao50` 切替） / `内訳分析`（基本6ケース別横棒＋タブ内切替で正面4色別・エッジ位置4箇所別、各バーに試行回数とDNF数併記） / `タイム分布`（DNFも計測タイム位置に色分け積み上げ）。
- **ビルド・共通化方針**:
  - 共通部品は `src/shared/`（`theme.css`, `storage.ts`, `colors.ts`, `cube.ts`, `stats.ts`, `charts.ts`）。`cube.ts` は `x/y/z`・2層回し・逆手順に対応。
  - 初回リリースでは既存 `index.html` のロジックは触らず、ヘッダーに `f2l-brd.html` への相互リンク追加＋Vite配信対応のみ（既存内部の `src/shared/` 統合は新ツール安定後）。
  - 公開時初回のみユーザー側で GitHub Settings → Pages → Source を `GitHub Actions` へ切替が必要。

## 4. 現在地・次の作業・進め方の好み
- **現在地**: Cross Timer は `main` 反映済み。F2L BRD 認識ドリルは **仕様・構成・初期6手順まで合意済み（未実装）**。
- **次の作業**:
  1. Vite＋TypeScript＋Tailwind＋Vitest 基盤と `src/shared/` 整備（既存 `index.html` がそのままビルド・動作することを確認）
  2. `src/f2l-brd/`・`f2l-brd.html` 実装（全96パターン生成＋先頭AUF合成＋立体SVG＋U層奥側帯＋答え合わせBRD帯＋1段階タイマー＋手順編集＋2×2統計＋3タブグラフ）
  3. 単体テスト（全96パターン＆全手順F2L完成検証、立体帯と他ステッカーの非交差幾何検証、統計計算）、1280×720 ブラウザ実画面検証、`.github/workflows/deploy-pages.yml` 作成、反映
- **進め方の好み**:
  - 設計の論点が複数ある場合は1論点ずつ簡潔にすり合わせる。
  - 確認はモック経由ではなく実物を編集して確認する運用を好む。
