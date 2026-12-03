# ミルやなぎ — TODO

調整値は `js/game.js` 冒頭の `CFG`（ハンドル・リズム帯・熱・採点・客・強化）と `DAYS`（日ごとの新要素）に集約。音は `js/audio.js`、絵は `js/art.js`（本番）/ `js/art.stub.js`（仮）。
index.html は art.js が無い／読めないとき自動で art.stub.js を読む（file:// で動作）。

## デバッグ（ブラウザのコンソール）
- `MiruGame.state()` 状態、`MiruGame.debug.skipTo(n)` n 日目の導入へ、`.start(n)` n 日目をすぐ開始
- `.spawn(kind)` / `.teppei()` 客を出す、`.stone()` 小石、`.heat(v)`、`.dark(v)`、`.money(n)`、`.scale(x)` 時間倍率
- `.bot({skill, speed, gOff, aOff})` 自動操作、`.sim(sec)` 実時間なしで進める、`.reset()` 記録消去
- キー: M 音 / P・Esc 一時停止 / Q 画質 / F 全画面

## 1. 実プレイで確認したいこと（未確認）
自動操作（test/sim.mjs）で「進行が壊れないこと」は確認済み。手触りは人が遊んで決める。
- ハンドル: `SPD_TAU`（0.13）、`VIS_FOLLOW`、`COAST_DECAY`。マウス・タッチで円を描いたときの追従と惰性の気持ちよさ。
- リズム帯 `BAND_LO/HI`（1.0〜1.6 回転/秒）と `HOT_SPD`（2.0）。熱の溜まり `HEAT_RATE`。
- 採点の厳しさ `STARS`、`W_*`、`GRIND_ZERO`。チップが多すぎないか（`TIP_MUL`、パーフェクト +35%）。
- 我慢時間 `PAT_*`、急ぎ客 `HURRY_MUL`。7 日目が厳しすぎないか。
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
