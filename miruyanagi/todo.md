# ミルやなぎ — TODO

調整値は `js/game.js` 冒頭の `CFG`（ハンドル・リズム帯・熱・採点・客・強化）と `DAYS`（日ごとの新要素）に集約。音は `js/audio.js`、絵は `js/art.js`（本番）/ `js/art.stub.js`（仮）。
index.html は art.js が無い／読めないとき自動で art.stub.js を読む（file:// で動作）。

## デバッグ（ブラウザのコンソール）
- `MiruGame.state()` 状態、`MiruGame.debug.skipTo(n)` n 日目の導入へ、`.start(n)` n 日目をすぐ開始
- `.spawn(kind)` / `.teppei()` 客を出す、`.stone()` 小石、`.heat(v)`、`.dark(v)`、`.money(n)`、`.scale(x)` 時間倍率
- `.bot({skill, speed, gOff, aOff, react})` 自動操作（淹れるも操作する。react = 反応の遅れ秒）、`.sim(sec)` 実時間なしで進める、`.reset()` 記録消去
- `.setBrew('press')` これから来る客の注文を全部その淹れ方に、`.toBrew()` 挽きを飛ばして淹れるへ
- キー: M 音 / P・Esc 一時停止 / Q 画質 / F 全画面

## 0. v2: 「淹れる」工程と日ごとに増える仕事（2026-12）
仕様は docs/CONTRACT.md の v2 節。実装は `js/game.js` の「淹れる（v2）」ブロック（`startBrew` / `updateBrew` / `finishBrew` / `runBrewBot`）。
- `DAYS[].tasks = {grind, measure, dial, stones}`（淹れるは毎日）。任されていない工程は自動（挽き目=注文どおり、量=注文どおり、挽き=均一で完了済み、挽きなしの日は `AUTO_BEAT` 秒の間をおいて淹れるへ）。採点・結果カード・右パネル・注文票は任された項目だけ。
- 新しい調整値は全部 `CFG.BREW_*`（コメント付き）。要点: `BREW_W`（淹れの重み 0.34）、`BREW_EST`（淹れる所要の目安→我慢時間に加算）、ドリップ `BREW_BED_*`（湯面の帯 0.34〜0.66・落ちる速さ・`BREW_SERVER_K`）、プレス/水出し `BREW_*_STEEP_SEC` / `BREW_STEEP_W0/W1`（緑の窓）/ `BREW_PRESS_LO/HI/SPLASH`、エスプレッソ `BREW_TAMP_*` `BREW_SHOT_*`、ラテ `BREW_MILK_*`（60〜65℃）、ターキッシュ `BREW_TURK_*`。
- 我慢時間は `(PAT_BASE - PAT_DAY×(日-1)) × DAYS[].pat + 作業の目安 × PAT_EST_MUL`。`HURRY_MUL` は 0.78 に緩めた（作業が増えたため）。初めて出る淹れ方・仕事のお客は `FIRST_PAT_MUL`（1.45）倍。
- ヒント（初回のみ）は `save.seen.h_b_<淹れ方>` / `h_grind` `h_measure` `h_dial` `h_stones` で管理（一度こなすと出ない）。v1 の保存（`v` なし）を読んだときは、挽き・量・ダイヤルのヒントは見たことにする。
- 音: `MiruAudio.brewLoop({pour,bubble,steam,drip,push,foam})` を毎フレーム（淹れる間）。単発は tamp / splash / boil。
- 検証スクリプト: `test/brew.mjs`（淹れ方別にボットで所要時間と淹れ点）、`test/input.mjs`（実マウス・キーで各淹れ方を通す）、`test/brewshot.mjs`（各ステップのスクショ。`OUT=$TMPDIR`）。

### 淹れる: 確認したいこと（未確認）
- 実際の手触り（人が遊んでいない）。特に: ドリップの湯面の落ち方・止めたあとに入る分（`BREW_SERVER_K`、▼の予想が親切すぎないか）、ラテのミルク帯（60〜65℃ を 11℃/秒で通過 = 約 0.45 秒、許容込みで約 0.7 秒。厳しければ `BREW_MILK_RATE` を下げる）、ターキッシュの泡の速さ。
- プランジャー/袋の「速さの帯」`BREW_PRESS_LO/HI`・`DRAG_PX`: マウス・タッチのドラッグ速度の揺れで帯に入りやすいか。キーボード（↓/↑ 長押し）は押しっぱなしで徐々に加速（`BREW_KEY_V0/V1/RAMP`）、離すとリセット。
- 我慢時間の配分。ボット（react=0〜3 秒、skill 1〜0.2）で 1 日目 used≈0.25〜0.3、7 日目 0.45〜0.8 を確認。人間の実時間は未確認（特に 5 日目以降の急ぎ客）。
- 本番 art.js の `drawBrew` / `brewGeometry`（結合確認はスクショのみ。一柳の腕の追従などは絵担当の確認待ち）。headless では音が聞けていない。
- 客の「ひとこと」が淹れ失敗に合っているか（`LINES.brewBad`）。

## 1. 実プレイで確認したいこと（未確認）
自動操作（test/sim.mjs）で「進行が壊れないこと」は確認済み。手触りは人が遊んで決める。
- ハンドル: `SPD_TAU`（0.13）、`VIS_FOLLOW`、`COAST_DECAY`。マウス・タッチで円を描いたときの追従と惰性の気持ちよさ。
- リズム帯 `BAND_LO/HI`（1.0〜1.6 回転/秒）と `HOT_SPD`（2.0）。熱の溜まり `HEAT_RATE`。
- 採点の厳しさ `STARS`、`W_*`、`GRIND_ZERO`。チップが多すぎないか（`TIP_MUL`、パーフェクト +35%）。
- 我慢時間 `PAT_*`、急ぎ客 `HURRY_MUL`。7 日目が厳しすぎないか（v2 で再調整済み。上の節）。
- 強化の値段 `UP_COST`（800/1700/3000）と 1 日の売上のバランス。
- 小石の頻度（`DAYS[].stone`）、当たり判定 30px。
- キーボード操作（矢印を回す順に押す）の手触り。打鍵の間隔からテンポを測り、1 打 = 1/4 回転ぶんを連続的に回して消化する（`KEY_START_RPS` `KEY_LEAD` `KEY_GAP_MAX`）。
- 音の聴感（挽く音の連動・BGM の音量 `MUSIC_LEVEL`）。headless では聞けていない。
- 実機タッチ（2 本指同時操作など）。

## 2. やっていないこと（任意）
- ライトを点ける停電対策の操作。客の行列表示。豆の種類違い。
- 縦画面専用レイアウト（今は 16:9 レターボックス）。

## 確認用スクリプト（test/）
`PAGE=test/stub.html node test/sim.mjs` ほか shot.mjs / shot2.mjs / audio.mjs（playwright は PW 環境変数でパス指定）。

## 本番 art.js との結合（確認済み）
- index.html を file:// で開き、本番 art.js（version 1.0）で 1〜8 日を sim で通してコンソールエラー 0。
- 当たり判定は stationGeometry の値をそのまま使用（ハンドル軌道ガイド・ダイヤル・豆袋・小石）。豆は `bagMouth` から `hopperSurface` へ落とし、小石は `hopperSurface` の楕円内に置く。
- カップは `table` に置く。採点中は客が `c.brew` で手に持ち（★5 は `pose:'cheers'`）、二重に出さない。空に近いカップは描かない（湯気対策）。
- 背景 `dayPhase` は日の進行 ×1.1（最後の客で夕方〜夜）。専用セリフを detective / tanuki / chochin / sumo に追加。
- スクリーンショットは `docs/shots/`（`node test/docshots.mjs` で再生成）。

## 軽さ（古い PC 向け）
- 背景はキャッシュして 30/20/15 回/秒（画質 高/中/低）だけ描き直す。UI の影は shadowBlur をやめて半透明の形 2 枚。
- 遊んでいる間 `AUTO_Q_FPS`（42）未満が 6 秒続くと画質を自動で 1 段下げる（Q で手動で選ぶと以後は自動にしない）。

## 気になる点
- 採点カードが一柳とミルに被る（採点中だけ。クリックで閉じられる）。
- 小石は小さめ（halo で目立たせている）。手触りは実プレイで要確認。
- 右パネルの背後に art の背景（時計・棚）が透ける。
