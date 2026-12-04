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

---

## v2: 「淹れる」工程と、日ごとに増える仕事（2026-12 改修）

### 背景（プレイヤーからの指摘）
1. 豆を挽いているだけでドリップしていない（淹れる工程が 1.7 秒の自動演出だけ）。
2. 日が進んでも演出（客・メニュー・妨害）は増えるが、プレイヤーの「やること」が増えないので難しくならない。
3. → 最初の日は「ドリップだけ」から始めて、日ごとに仕事を 1 つずつ渡していく。

### 1 杯の流れ（v2）
`注文 → [挽き目ダイヤル] → [豆を量る] → [挽く] → 淹れる → 採点`
[ ] の工程は**その日にまだ任されていなければ自動**（店主のおじさん／哲平が済ませておいた扱い。挽き目=注文どおり・量=注文どおり・挽き=均一で完了済み）。
「淹れる」は毎日プレイヤーがやる。工程は全部、客の我慢ゲージの中で行う（淹れる時間も待ち時間に含む）。

### 日ごとに任される仕事（`DAYS[].tasks`）とメニュー
| 日 | 名前（案） | 新しく任される仕事 | メニュー | 妨害 |
|---|---|---|---|---|
| 1 | はじめての一杯 | **淹れる（ドリップ）だけ**。粉は用意済み | drip | なし |
| 2 | ミルを回す | **挽く**（ハンドル・リズム帯・熱）。挽き目と量はおまかせ | drip | なし |
| 3 | 豆を量る | **豆を量る**（豆袋・はかり） + 新しい淹れ方 | drip, press | なし |
| 4 | 挽き目しだい | **挽き目ダイヤル** + 新しい淹れ方 | + espresso | 哲平 1 |
| 5 | 急ぎと小石 | **小石**、急ぎ客 + 新しい淹れ方 | + cold | 急ぎ |
| 6 | 停電の夜 | 新しい淹れ方（ラテのミルク） | + latte | 停電・急ぎ |
| 7 | 総決算 | 新しい淹れ方 | + turkish | 全部・哲平 2 |
エンドレスは 7 日目の設定から我慢・急ぎ・小石を少しずつ厳しくする（従来どおり）。

### 淹れ方ごとの操作（「淹れる」フェーズ）
入力は共通で **押しっぱなし（作業台エリアを押す / Space）** と **離す**、および一部で **下方向ドラッグ（↓キー長押しでも可）**。どこを押すかは作業台のどこでもよい（当たり判定は大きく）。
- **drip（ドリップ）**: ①蒸らし: 少しだけ注ぐ（蒸らし線まで）→ 注ぐのをやめて約 3 秒待つ（粉がふくらむ）。早すぎ・注ぎすぎは減点。②本注ぎ: 押している間ケトルから注ぐ。ドリッパー内の湯面（bedLevel）は注ぐと上がり、常に落ちて下がる。湯面を「ちょうどいい帯」に保ちながら、サーバーの量を目標線まで。帯より上＝あふれそう（減点）、空っぽ＝待ち。目標線を超えたら注ぎすぎ。
- **press（フレンチプレス）**: ①湯を目標線まで注ぐ（押しっぱなし → 離して止める）②浸漬タイマーが回る。緑の窓に入ったら ③プランジャーを下へドラッグ（↓長押し）。速すぎるとブシャッ（減点）、遅すぎると過抽出が進む。
- **cold（水出し）**: ①水を目標線まで注ぐ ②浸漬（タイマー、緑の窓）③ろ過袋を上へ引き上げる（上ドラッグ / ↑長押し）。速さの帯は press と同じ考え方。
- **espresso（エスプレッソ）**: ①タンプ: 押している間圧が上がる。緑の帯で離す。②抽出: ショットが自動で落ちる。目標の線の範囲で押して止める。
- **latte（カフェラテ）**: espresso の ①② のあと ③ミルクのスチーム: 押している間温度が上がる。緑の帯（60〜65℃）で離す。
- **turkish（ターキッシュ）**: 押している間火にかける → 泡が上がる。ふちを越える前に離す（火から上げる）。これを 3 回。越えたら吹きこぼれ（減点）。泡が上がりきらないうちに離すのも少し減点。
採点に **「淹れ」**（qBrew 0..1）を加える。任されていない工程の項目は採点カードに出さず、重みは任された項目で正規化する。

### MiruArt v2 追加 API（art.js が提供、game.js が呼ぶ）
```js
MiruArt.drawBrew(ctx, t, s)   // 「淹れる」フェーズの作業台（drawStation の代わりに呼ぶ。範囲・配置の約束は drawStation と同じ:
                              //  左 x<400 / 右 x>=890 には描かない、一柳の頭の位置もほぼ同じ）
// s = {
//   brew: 'drip'|'press'|'cold'|'espresso'|'latte'|'turkish',
//   step: 文字列（下記）, expression（drawStation と同じ値）, dark 0..1（省略時は直前の背景）, roast 0..1,
//   active: bool  … いま押している（注いでいる/押している/加熱している）
//   // drip:   step 'bloom'|'pour'|'done'
//   kettleTilt 0..1（注いでいる強さ。一柳がケトルを傾ける）, bed 0..1（ドリッパーの湯面）, bloom 0..1（粉のふくらみ）,
//   server 0..1（サーバー/カップの抽出液の量。1 = 目標線）, over bool（あふれそう＝帯の上）
//   // press / cold: step 'fill'|'steep'|'press'|'done'
//   water 0..1（1 = 目標線）, steep 0..1（浸漬の進み。0..1 でコーヒー色が濃くなる）, plunger 0..1（press: 0 上 → 1 下 / cold: ろ過袋 0 沈んでいる → 1 引き上げた）, splash bool
//   // espresso / latte: step 'tamp'|'shot'|'milk'|'done'
//   tamp 0..1（タンパーを押す深さ/圧）, shot 0..1（ショットグラスの量。1 = 目標の中心）, flowing bool,
//   milkTemp 0..1, milkFoam 0..1, steaming bool
//   // turkish: step 'heat'|'done'
//   foam 0..1（泡の高さ。1 = ふちちょうど、>1 は吹きこぼれ）, round 0..3（何回上げたか）, heating bool
// }
MiruArt.brewGeometry(brew)    // → { focus:{x,y,r}（光らせる・ヒントリングの中心）, out:{x,y}（できた飲み物の位置。カップ演出の起点）,
                              //     levels: { target:{x,y0,y1} … 目標線を UI で重ねたい場合の縦の目盛り（任意） } }
```
- 一柳が道具を手に持つ・操作する（ケトルを傾ける、プランジャーを押す、タンパーを押す、ミルクピッチャーを持つ、イブリクを火から上げる）ことが見せ場。
- ゲージ・目標線・窓などの UI は game.js が右パネルに描く。art は「いまの状態が絵で分かる」ことに集中する（湯面・ふくらみ・泡・色の変化・湯気・したたり）。
- `art.stub.js` も同じ API を四角や丸で提供する（実装担当）。
- 確認用ギャラリー `docs/art-preview.html` に `s=brew` を足す（絵担当）。

### 実装メモ（game.js 側で決めたこと・約束との差分）
- `DAYS[].tasks = { grind, measure, dial, stones }`。表のとおりだが、**2 日目のメニューは drip のみ**（press は 3 日目から）。**新メニューはその日に必ず 1 回は出す**（2 番目の客に固定、急ぎなし）。
- 挽きを任されていない日（1 日目）は、注文を読ませる間（`AUTO_BEAT` 2 秒、お手本客は 3.6 秒）をおいて淹れるへ。挽きだけ任された日（2 日目）は、ダイヤルは注文どおりで、ホッパーに注文量の豆が入った状態から始まる。
- 入力: **押す = 作業台エリア（x 380〜900, y≥56）の押しっぱなし or Space**。プランジャー/袋は **押した位置からのドラッグ量**（`BREW_DRAG_PX`=190px で全行程）または ↓/↑ キー。戻せない。エスプレッソのショット止めは「押した瞬間」（開始 0.6 秒は無効）。
- 蒸らしは「蒸らし湯 0.7 以上で離す → 3 秒待つ」。待ちの途中で注ぐと待ちやり直し＋減点。本注ぎの終了は「離していて湯面がほぼ 0 かつサーバー 0.85 以上」または「サーバー 1.15 到達」。サーバーの最終量 = サーバー + 湯面 × `BREW_SERVER_K`（HUD の ▼ が予想）。
- MiruArt v2 に渡す `state` のフィールド名は契約どおり（`active` `kettleTilt` `bed` `bloom` `server` `over` / `water` `steep` `plunger` `splash` / `tamp` `shot` `flowing` `milkTemp` `milkFoam` `steaming` / `foam` `round` `heating`、共通 `brew` `step` `expression` `dark`。`roast` は渡していない）。`steep` は 0..1 に丸めて渡す。turkish の吹きこぼれ時 `foam` は最大 1.2 まで（>1）。
- `drawBrew` が無い art のときは従来の `drawStation` を描く（クラッシュしない）。`brewGeometry` が無いときは focus `{660,400,110}` / out `{660,520}`。
- 採点に `brew`（淹れ）を追加（重み `BREW_W`）。任された項目だけで正規化し、結果カードも任された行だけ。パーフェクトは淹れ 0.92 以上が条件に加わる。


### art.js v2 の実装メモ（絵担当。`MiruArt.version` = '2.0'）
- `drawBrew(ctx, t, s)` は `drawStation` と同じ範囲（`withDark` の枠 x 360〜900 × y 40〜560、道具は x 400〜886）に描く。一柳の体・頭は drawStation と同じ基準（頭 ≈ (504,278)）なので、場面を切り替えても頭は跳ばない。表情・表情の記号も同じ。
  - 注ぐ道具（ケトル / 冷水ピッチャー）は**画面左の腕**で体の前を横切って持ち、もう片方の手はカウンター。プランジャー・タンパー・レバー・ミルクピッチャー・ジェズヴェの柄・ろ過袋のひもは**画面右の腕**。
  - `active` / `kettleTilt` / `flowing` / `steaming` / `heating` は絵の中でなめらかに追う（約 0.1〜0.2 秒）。`kettleTilt` を省略したら `active` から決める。`heating` を省略したら `active` を使う。
  - 未知の brew は drip。NaN・null・文字列などは既定値（0、エスプレッソの tamp/shot は step に応じて 0 か 1）。例外は投げない（内部で捕まえて console.warn）。
  - 範囲外も少し描く: `server` は 1.3、`water` は 1.3、`shot` は 1.4（グラスのふち近く）、`foam` は 1.6 まで（>1 は吹きこぼれが外側をつたう）。
  - 各 step の絵: drip は done でケトルを台に置き、手で「どうぞ」。press の fill ではプランジャー一式が右（out の位置）に立ててあり、steep 以降はガラスにのる（steep 中は手を離す）。cold は fill/steep でひもを割り箸に結び、step 'press'（または plunger>0）で一柳がひもを持つ。espresso/latte の tamp はタンプ台（左手前）で、shot 以降はポルタフィルターがマシンに付く。レバーは `flowing` で上がる。latte の milk でミルクピッチャー（温度計の針＋横の赤い棒＝`milkTemp`、ふちの上の泡＝`milkFoam`、湯気としゅーっ＝`steaming`）。turkish はアルコールランプの胴の 3 つの印が `round`（朱＝済み）。
  - done では out の位置のカップ（`drawCup` と同じ絵）が満ちて、きらきらが出る。done より前も drip / cold / turkish / press(steep 以降) は out の位置に空のカップ（グラス）を置いている。
  - 停電（dark）は drawStation と同じ暗がりマスク。turkish のランプの火だけは暗がりの上から灯りを足す。
  - 重さ: 1 回 ≈ 1.5ms（手元の Chromium、drawStation ≈ 3.9ms）。エスプレッソマシンの静止部はオフスクリーンにキャッシュ。
- `brewGeometry(brew, step?)` の実際の値（`step` は任意。espresso/latte の focus だけ step で変わる）:
  | brew | focus {x,y,r} | out {x,y} | levels.target {x, y0(量 0), y1(量 1=目標)} | 追加 |
  |---|---|---|---|---|
  | drip | (762,420) r86 | (846,538) | x 809, 534 → 476（サーバー） | `dripper {762,405,r60}`, `server {762,494,r50}` |
  | press | (722,456) r84 | (846,538) | x 760, 528 → 444 | `plunger {x:722, y0:294, y1:396}`（つまみの高さ。0 上 → 1 下） |
  | cold | (715,456) r88 | (846,538) | x 767, 532 → 436 | `bag {x:715, y0:488, y1:350}`（袋の中心。0 沈む → 1 引き上げ） |
  | espresso / latte | (800,486) r60（shot）／ tamp: (650,492) r54 ／ milk: (706,486) r58 | (648,538) | x 820, 520 → 494.8（ショットグラス。目標帯 0.85〜1.15 を金の刻みで描く） | `tamp {650,492,r54}`, `milk {706,486,r58}` |
  | turkish | (742,450) r80 | (846,538) | x 782, 438 → 410（泡: ふち = 410） | — |
  いずれも共通で `brew`（正規化後）, `counterY 538`, `head {504,278,r64}` を返す。
- ギャラリー: `docs/art-preview.html?s=brew`（6 種 × step・あふれ/ブシャッ/吹きこぼれ・停電 0.8・当たり判定・壊れた入力。`&bw=620` で大きく）、`?s=brewanim`（実時間で 6 種を回す）。
