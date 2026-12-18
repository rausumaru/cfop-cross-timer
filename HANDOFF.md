# HANDOFF.md — CFOP Cross Timer / F2L BRD Drill

※恒久的な技術スタック・検証コマンド・データ互換性制約・UI/操作仕様・併用運用ルールは [`AGENTS.md`](AGENTS.md) を参照。

## 現在地
- **Cross Timer（`index.html`）**・**F2L BRD ドリル（`f2l-brd.html`）** ともに実装・検証・GitHub Pages 公開済み。
- **自動検証**: `npm run typecheck`、`npm test`（4 ファイル 18 テスト：全 96 パターン F2L 完成＋クロス維持、連続同一ケース除外、待機キューブ・R 面変換・設定移行、SAT 非交差＆UB/UL 裏側面帯、R 面別・6×4 表統計）、`npm run build` すべて通過。
- **ブラウザ＆UX 検品**: 実ブラウザ（`1280×593`・`1024×720`・`390×844`）でモック照合、コンソール／ページエラー 0 件、`0px` 座標ズレ、全タブ・設定モーダル・実測データ反映を確認済み（`ux-critic` 比較検品 2 周目で実用上の粗・見た目差異ゼロ確認済み）。
- **Gemini アプリ開発連携の事前整備**: `.github/workflows/deploy-pages.yml` の PR 分岐化（PR 時は検証のみ・`main` push 時のみ Pages デプロイ）と、`AGENTS.md`／`HANDOFF.md` 分離を反映済み。

## 確定した設計判断と理由
- 既存ユーザーの `localStorage` 記録を壊さないため、Cross Timer の保存キー（`cfop_cross_timer_*`）は一切変更せず、F2L BRD は別キー（`f2l_brd_*`）へ完全分離した。
- F2L BRD は測定中の視線移動と誤タップを防ぐため、周辺 UI を消さず固定高スロットで全状態 `0px` 座標固定を採用した。
- `.github/workflows/deploy-pages.yml` は `pull_request` で Pages デプロイが走らないようステップ・ジョブを分岐し、`concurrency` を `build`（ブランチ別）と `deploy`（`pages`）へ分離した。
- F2L BRD の出題抽選（`pickNextPattern`）は同一ケース（6 種・本体手順）の連続出題を防ぐため、`patternId` ではなく `caseId` 一致を除外する仕様にした。

## 未決事項・次の作業
- 特になし（Gemini アプリからの初回疎通・`gemini/` ブランチでの PR・CI 動作確認を実施）。

## 直近の作業ログ（最新 5 件）
- 2026-12-18 22:36 JST | Gemini | gemini/f2l-brd-no-repeat-case | F2L BRD の連続同一ケース出題を除外（`pickNextPattern` 修正・単体テスト追加）
- 2026-12-18 12:10 JST | Antigravity | main直接 | Gemini アプリ連携向けに `deploy-pages.yml` の PR 分岐化と `AGENTS.md` / `HANDOFF.md` 分離を実施
- 2026-12-14 JST | Antigravity | main直接 | F2L BRD ドリル本実装・自動テスト（17 件）・実ブラウザ／UX 検品完了・GitHub Pages 公開
