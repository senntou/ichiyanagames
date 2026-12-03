# ミルやなぎ — 設計と分担の約束

一柳（いちやなぎ）が手挽きコーヒーミルで豆を挽き、喫茶の客に一杯を出すゲーム。
`index.html` をダブルクリック（file://）で起動できること。

## 絶対条件
- **ES modules 禁止**（file:// では CORS で読めない）。普通の `<script src="js/xxx.js">` を順に読み、グローバル変数で繋ぐ。
- 外部 CDN・外部フォント・fetch/XHR で読むファイル禁止。画像は使わず canvas に手続き的に描く（必要なら SVG 文字列や data URI は可）。
- 依存ライブラリなし。PC（マウス・キーボード）とスマホ/タブレット（タッチ）両対応。
- 論理解像度 **1280×720**（16:9）。ゲーム側が devicePixelRatio とウィンドウに合わせて拡縮・レターボックスする。絵の関数はすべて論理座標で描く。

## ファイル構成と担当
| ファイル | 担当 | 内容 |
|---|---|---|
| `index.html`, `css/style.css` | 実装 (Sonnet) | 枠・canvas・読み込み順 |
| `js/art.js` | 絵 (Opus) | グローバル `MiruArt`。描画のみ。ゲーム状態は持たない |
| `js/audio.js` | 実装 | WebAudio 合成のみ（音声ファイルなし）。グローバル `MiruAudio` |
| `js/game.js` | 実装 | ルール・入力・UI・進行。グローバル `MiruGame` |
| `js/art.stub.js` | 実装 | art.js 完成前の仮の絵（同じ API を四角や丸で）。本番では読まない |
| `todo.md` | 実装 | 調整値・確認事項（参考: ../ichiyanagi_teppei/todo.md の書き方） |

読み込み順: `art.js` → `audio.js` → `game.js`。

## ゲームの骨子（実装側が詰めてよい。大きく変えるならこのファイルを更新する）
1 日 = 喫茶「ミルやなぎ」の営業（客 5〜7 人、3〜4 分）。全 7 日 + クリア後エンドレス。
1 人の客の流れ:
1. **注文**: 客が来て注文（エスプレッソ=極細 / ドリップ=中細 / フレンチプレス=粗 など。日が進むと種類が増える）。目標の挽き目と豆の量（g）が決まる。客には待ち時間（我慢ゲージ）がある。
2. **挽き目を合わせる**: ミルのダイヤルをドラッグ／ホイール／キーで回す。
3. **豆を量る**: 豆袋を押している間ホッパーに豆が落ちる。はかりの g 表示。たまに**小石**が混じる → 豆の中の石をクリック/タップではじく（見逃すとガリッ・減点）。
4. **挽く（核）**: ハンドルの周りを円を描くようにドラッグ（タッチも）。回転速度で進む。**理想のリズム帯**（例 1.0〜1.6 回転/秒）を保つと「均一さ」が上がり、一柳が鼻歌・光る（リズム状態）。速すぎると**摩擦熱**が溜まり香りが飛ぶ。遅すぎると時間切れが近づく。キーボードでは ←↑→↓ を回す順に押す等の代替操作も用意。
5. **淹れて出す**: 短い演出 → 採点（挽き目・量・均一さ・香り・速さ）→ 星とチップ、客の反応。
営業後: チップで道具を強化（臼刃、長いハンドル、良い豆、香り）。日ごとに新しい客・注文・妨害（急ぎの客、豆の種類違い、停電で手元が暗い 等）。
脇役として哲平（../ichiyanagi_teppei の相棒）が常連客で出てもよい。

## MiruArt API（art.js が提供し、game.js が呼ぶ）
すべて `ctx` は論理 1280×720 座標系のまま渡される。`t` は秒（経過時間、アニメーション用）。関数は ctx の状態（transform, alpha 等）を save/restore で元に戻すこと。

```js
MiruArt.init()                       // 任意。オフスクリーンキャッシュ等。何度呼ばれてもよい
MiruArt.drawBackground(ctx, t, o)    // 店内全面。o = { dayPhase: 0..1 (朝→夕), day: 1..7, dark: 0..1 (停電) }

// 一柳 + ミルの作業台（画面中央 x≈420〜860, y≈110〜700 のあたり）
MiruArt.stationGeometry()            // 固定配置の当たり判定用。毎フレーム呼ばれてもよい
// → { crankPivot:{x,y}, crankRadius, knobRadius,
//     dial:{x,y,r}, hopper:{x,y,w,h}, drawer:{x,y,w,h},
//     beanBag:{x,y,w,h}, scale:{x,y,w,h} }   // scale = はかりの表示位置
MiruArt.drawStation(ctx, t, s)
// s = { crankAngle (rad, 0=右, 時計回りが正), crankSpeed (回転/秒),
//       beansInHopper 0..1, groundsInDrawer 0..1, grindSetting 0..1 (0=極細,1=粗),
//       heat 0..1, rhythm 0..1 (リズム状態の強さ), cranking: bool,
//       expression: 'normal'|'focus'|'happy'|'sad'|'surprised'|'sweat'|'proud'|'sleepy',
//       grams: number (はかり表示用), pouring: bool (豆袋から注いでいる) }
// 一柳の腕はハンドルのつまみを握り crankAngle に追従すること（最重要の見せ場）

MiruArt.CUSTOMER_KINDS               // [{ id, name }] 例: 'salaryman','student','granny','teppei','cat', ...（8 種以上）
MiruArt.drawCustomer(ctx, t, c)
// c = { x, y (足元), scale, kind, mood 0..1 (0=怒,1=上機嫌),
//       state: 'enter'|'wait'|'drink'|'happy'|'angry'|'leave' }

MiruArt.drawBean(ctx, x, y, size, rot, roast)   // roast 0..1 (浅→深)
MiruArt.drawStone(ctx, x, y, size, rot)
MiruArt.drawCup(ctx, x, y, scale, brew, fill, t) // brew: 'espresso'|'drip'|'press'|'latte'|'turkish'|'cold' ; 湯気込み
MiruArt.drawAroma(ctx, x, y, t, intensity)       // 香りの湯気・もやの演出
MiruArt.drawSparkle(ctx, x, y, t, size)          // 小さな光の粒（リズム・高得点用）
MiruArt.drawTitle(ctx, t)                        // タイトル画面全面（題字「ミルやなぎ」込み、ボタン類は game 側が上に描く）
MiruArt.drawEnding(ctx, t)                       // 7 日クリア時の一枚絵
```
UI（注文票・ゲージ・ボタン・文字）は game.js 側で描く。色合わせ用に `MiruArt.PALETTE`（主要色の名前付き辞書）を提供する。
API を足すのは自由。変える・消すときはこのファイルを更新する。

### art.js の実装メモと追加 API（既存 API の意味は変えていない）
- 作業台の配置: 一柳が左（x≈430〜570）、ミルが右。ハンドルはミルの左側面で、一柳の画面右の腕で回す。豆袋は右端（x 806〜886）。UI 用の左 x<400・右 x≥890 には描かない。
- `stationGeometry()` の実際の値:
  `crankPivot (668,430)`, `crankRadius 66`, `knobRadius 15`, `dial (770,422) r22`, `hopper {684,296,108,46}`, `drawer {686,454,108,40}`, `beanBag {806,410,80,130}`, `scale {700,507,80,26}`。
  追加フィールド: `hopperSurface {x:738,y:319,rx:46,ry:11}`（豆の表面の楕円。小石を置く目安）, `bagMouth {x:776,y:284}`（注いでいるときの袋の口。豆粒を出すならここから）, `counterY 540`, `head {x:504,y:278,r:64}`（一柳の頭。吹き出しの目安）, `millBox {676,374,124,126}`, `table {345,616}`（カップを置く丸テーブル）。
- `drawStation(ctx, t, s)` の任意追加: `s.dark`（省略時は直前の drawBackground の dark を使う）, `s.roast` 0..1（豆の焙煎色、既定 0.65）。`crankAngle` は累積値でよい（正規化不要）。
- `drawBackground` の `dayPhase` は 0..1.3 まで受け付ける（1 を超えると夜）。
- `CUSTOMER_KINDS`: `{ id, name, h (scale 1 での身長 px の目安), likes (好きな brew) }` × 12 種:
  salaryman 会社員 / student 学生 / granny おばあちゃん / teppei 哲平 / cat 猫 / kid 子ども / artist 画家 / chef 料理人 / detective 探偵 / tanuki たぬき / chochin 提灯おばけ / sumo お相撲さん。未知の kind は salaryman で描く。
- `drawCustomer(ctx, t, c)` の任意追加: `c.dir` (1 右向き / -1 左向き。省略時は leave だけ左向き), `c.brew`（指定すると drink 中にそのカップを手に持つ。省略時は持たない＝テーブルのカップと二重にならない）, `c.pose: 'cheers'`（カップを掲げる）, `c.dark`（省略時は直前の drawBackground の dark）。scale 1 で身長およそ 215〜345px。
- `MiruArt.setBackgroundRate(hz)`: 背景は画面解像度のキャッシュに描き、hz 回/秒だけ描き直す（既定 30、0 で毎フレーム）。時間帯・停電・日が大きく変わったときは即描き直す。game.js は画質設定に合わせて 30/20/15 を渡す。
- そのほか: `MiruArt.version`, `MiruArt.FONT_BRUSH`, `MiruArt.FONT_SANS`（題字・UI 用のフォント指定文字列）。
- `PALETTE` のキー: washi, sumi, shu, gold, yanagi, ai, skin, cream, paper, plaster, wood, woodDark, woodLight, counter, iron, ironLight, brass, brassDark, coffee, coffeeLight, crema, milk, bean, beanLight, beanDark, stone, lamp, night, amber, ink, red, green, shadow。
- 確認用ギャラリー: `docs/art-preview.html?s=all|scene|crank|expr|station|bg|cust|items|title|ending|anim`（`&t=秒` で時刻固定）。
