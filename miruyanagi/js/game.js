// ミルやなぎ — ゲーム本体（ルール・入力・UI・進行）
// 絵は MiruArt、音は MiruAudio。ここは座標をハードコードせず、MiruArt.stationGeometry() を当たり判定に使う。
(function (root) {
  'use strict';

  var W = 1280, H = 720;                // 論理解像度

  // ===================== 調整値 =====================
  var CFG = {
    DPR_MAX: 2,
    DT_MAX: 0.05,
    AUTO_Q_FPS: 42,           // 遊んでいる間これを下回る fps が 6 秒続いたら画質を自動で 1 段下げる
    SAVE_KEY: 'miruyanagi.save.v1',

    // ハンドル（核）
    CRANK_DEAD_R: 0.28,       // 軸からこの割合 ×crankRadius 以内のドラッグは角度が暴れるので無視
    CRANK_GRAB_MAX: 2.5,      // ×crankRadius。ここまでの距離で掴める（円の外側でも回せる）
    SPD_TAU: 0.13,            // 回転速度の平滑化の時定数（秒）。小さいほどキビキビ
    SPD_MAX: 6.5,             // 入力ノイズの上限 (回転/秒)
    JUMP_MAX: 1.6,            // 1 イベントでこれ以上（rad）飛んだ角度は無視（タッチのとび）
    REV_DEBT_MAX: 0.6,        // 逆回しの「借り」の上限(rad)。往復では進まないが、少しの戻しはすぐ取り戻せる
    COAST_DECAY: 4.5,         // 手を離したあとの惰性の減衰 (1/秒)
    VIS_FOLLOW: 26,           // 見た目の角度が入力に追従する速さ
    KEY_STEP: Math.PI / 2,    // キーボード: 1 押しで回る角度
    KEY_GAP_MAX: 0.6,         // キーボード: これより間が空いたら打ち直し（テンポを測り直す）
    KEY_START_RPS: 1.25,      // キーボード: 打ち始めの回転/秒（2 打目からは打鍵の間隔から推定）
    KEY_LEAD: 0.3,            // キーボード: 溜まった分を取り戻す強さ（大きいほど遅れが少なく、むらが大きい）
    MIN_CRANK_SPD: 0.25,      // これ以上で「回している」扱い

    // リズム帯・熱
    BAND_LO: 1.0, BAND_HI: 1.6,   // 理想の回転/秒
    HOT_SPD: 2.0,                 // これを超えると摩擦熱が溜まる
    HEAT_RATE: 0.7,               // 超過 1 回転/秒あたりの上昇/秒
    HEAT_COOL: 0.1,               // 冷める速さ/秒
    HEAT_LOCK_RELEASE: 0.5,       // 過熱ロックが解ける熱
    HEAT_WARN: 0.7,
    RHYTHM_UP: 0.9,               // 帯の中でリズム状態が立ち上がる速さ/秒
    RHYTHM_DOWN: 1.4,

    // 挽く量
    REV_PER_G: 0.5,               // 1g あたりの必要回転数
    FINE_REV_EXTRA: 0.6,          // 極細ほど回転が増える割合
    MIN_REVS: 4,
    LOCK_REVS: 0.3,               // これだけ回すと挽き目・量が固定される
    JAM_SEC: 0.8,                 // 小石を噛んだときの固まる時間

    // 豆・はかり
    GRAM_MAX: 42,
    POUR_RATE0: 5, POUR_RATE1: 15, POUR_RAMP: 1.4,   // g/秒（押し続けると加速）
    SCOOP_RATE: 9,
    GRAM_TOL: 0.7, GRAM_TOL_UP: 0.35, GRAM_ZERO: 6.0,

    // ダイヤル
    DIAL_SWEEP: Math.PI * 5 / 3,  // ダイヤルを 0→1 にするのに回す角度
    WHEEL_STEP: 0.02, KEY_DIAL_RATE: 0.55,
    GRIND_TOL: 0.05, GRIND_ZERO: 0.22,

    // 採点の重み
    W_GRIND: 0.28, W_AMOUNT: 0.20, W_UNIFORM: 0.20, W_AROMA: 0.17, W_SPEED: 0.15,
    STONE_PENALTY: 0.09,
    STARS: [0.93, 0.82, 0.62, 0.42],   // ★5, ★4, ★3, ★2 の下限
    PAY_MUL: [0, 0.4, 0.6, 0.85, 1, 1],
    TIP_MUL: [0, 0, 0.03, 0.2, 0.45, 0.8],

    // 客
    PAT_BASE: 28, PAT_DAY: 2.0, PAT_MIN: 12, PAT_EST_MUL: 1.1, HURRY_MUL: 0.78,   // 我慢 = (PAT_BASE... + 作業の目安時間 × PAT_EST_MUL) × 日の係数
    ENTER_SEC: 1.2, LEAVE_SEC: 1.0, GAP_SEC: 0.5, RESULT_AUTO: 9,
    AUTO_BEAT: 2.0,           // 挽きを任されていない日: 注文を読ませる間（秒）。そのあと淹れるへ
    FIRST_PAT_MUL: 1.45,      // その日はじめて出る淹れ方・仕事のお客は我慢時間が長い
    DONE_SEC: 1.0,            // 淹れ上がってから採点までの間（秒）

    // ---- 淹れる（v2）。0..1 の量は 1 = 目標線 ----
    BREW_W: 0.34,             // 採点での「淹れ」の重み（挽き 0.28/量 0.20/均一 0.20/香り 0.17/速さ 0.15 と同じ土俵。任された項目だけで正規化）
    BREW_EST: { drip: 17, press: 12, cold: 13, espresso: 9, latte: 14, turkish: 14 },   // 淹れる所要の目安（秒）。我慢時間に足す
    BREW_WTS: { drip: [0.2, 0.45, 0.35], press: [0.3, 0.35, 0.35], cold: [0.3, 0.35, 0.35], espresso: [0.4, 0.6], latte: [0.2, 0.35, 0.45] },   // 内訳の重み（drip=蒸らし/湯面/量, press・cold=湯量/浸漬/速さ, espresso=タンプ/ショット, latte=+ミルク）
    BREW_DRAG_PX: 190,        // プランジャー・ろ過袋: 全行程ぶんのドラッグ距離(px)
    BREW_KEY_V0: 0.12, BREW_KEY_V1: 0.5, BREW_KEY_RAMP: 2.4,   // ↓/↑ 長押しの速さ（全行程/秒）。押しっぱなしで V0→V1 に加速。離すとリセット
    BREW_V_TAU: 0.14,         // 速さ表示の平滑化の時定数（秒）
    // ドリップ
    BREW_BLOOM_RATE: 0.55,    // 蒸らし湯 (1 = 蒸らし線) が増える速さ/秒
    BREW_BLOOM_MIN: 0.7,      // これ以上注いで離すと蒸らし待ちに入る
    BREW_BLOOM_OK0: 0.85, BREW_BLOOM_OK1: 1.15,   // 蒸らし湯のちょうどいい範囲
    BREW_BLOOM_WAIT: 3.0,     // 蒸らしの待ち（秒）。待ちの途中で注ぐとやり直し＋減点
    BREW_POUR_IN: 0.8,        // 本注ぎ: 押している間に湯面が上がる速さ/秒
    BREW_BED_DRAIN: 0.3, BREW_DRAIN_MIN: 0.1,   // 湯面が落ちる速さ（湯面 0.5 付近で 0.3/秒。浅いほど遅いが最低 0.1）
    BREW_SERVER_K: 0.33,      // 落ちた湯のうちサーバーに溜まる割合（目標 1 = 湯面 3 回ぶん）。止めたあとの湯面ぶんも後から入る
    BREW_BED_LO: 0.34, BREW_BED_HI: 0.66,   // 湯面のちょうどいい帯
    BREW_SERVER_OK: 0.05, BREW_SERVER_ZERO: 0.25,   // サーバー量の許容 / 0 点になる差
    BREW_SERVER_MAX: 1.15,    // ここまで入ったら強制終了（注ぎすぎ）
    // フレンチプレス・水出し
    BREW_FILL_RATE: 0.36,     // 湯・水の増える速さ/秒（離して止める）
    BREW_FILL_OK: 0.06, BREW_FILL_ZERO: 0.35,
    BREW_PRESS_STEEP_SEC: 7,  // 浸漬（steep 0→1）にかかる秒数
    BREW_COLD_STEEP_SEC: 8,
    BREW_STEEP_W0: 0.5, BREW_STEEP_W1: 0.78,   // 緑の窓（浸漬の進み）。窓の中でプランジャー/袋を動かし始める
    BREW_PRESS_LO: 0.2, BREW_PRESS_HI: 0.42, BREW_PRESS_SPLASH: 0.75,   // プランジャーの速さ（全行程/秒）の帯・ブシャッのしきい
    BREW_COLD_LO: 0.18, BREW_COLD_HI: 0.4, BREW_COLD_SPLASH: 0.75,
    // エスプレッソ・ラテ
    BREW_TAMP_RATE: 0.55,     // タンプの圧が上がる速さ/秒
    BREW_TAMP_LO: 0.62, BREW_TAMP_HI: 0.84, BREW_TAMP_ZERO: 0.4,   // 緑の帯で離す
    BREW_SHOT_RATE: 0.19,     // ショットが落ちる速さ/秒（タンプが甘いと速い）
    BREW_SHOT_LOCK: 0.6,      // ショット開始直後に止めても効かない時間（誤タップよけ）
    BREW_SHOT_OK: 0.07, BREW_SHOT_ZERO: 0.35, BREW_SHOT_MAX: 1.45,
    BREW_MILK_RATE: 11,       // ミルクの温度が上がる速さ(℃/秒)。20℃から
    BREW_MILK_LO: 60, BREW_MILK_HI: 65, BREW_MILK_TOL: 1.5, BREW_MILK_ZERO: 15,   // 緑の帯(℃)・許容・0 点になる差
    // ターキッシュ
    BREW_TURK_RATE: 0.4, BREW_TURK_ACC: 0.12,   // 泡が上がる速さ/秒、回を重ねるごとの加速（割合）
    BREW_TURK_FALL: 0.9,      // 火から上げたあとに泡が落ちる速さ/秒
    BREW_TURK_OK0: 0.8,       // 泡がこの高さ〜ふち(1.0)で離すと満点
    BREW_TURK_BOIL: 1.2,      // この高さまで上がると強制的に吹きこぼれ（その回は 0.1 点）
    BREW_TURK_ROUNDS: 3,

    // 強化 [名前, 説明, 値段(Lv1,2,3)]
    UP_COST: [800, 1700, 3000],
    UP_MAX: 3,

    FLICK_BONUS: 10,

    // 最終日
    CLEAR_DAY: 7
  };

  // 日ごとの設定。tasks = その日にプレイヤーが任される仕事（淹れるは毎日）。任されていない工程は自動（注文どおり・均一に完了）
  var T0 = { grind: false, measure: false, dial: false, stones: false };
  function tk(o) { var r = {}; for (var k in T0) r[k] = !!o[k]; return r; }
  var DAYS = [
    { name: 'はじめての一杯', n: 4, brews: ['drip'], stone: 0, hurry: 0, dark: false, teppei: 0, pat: 1.4, tasks: tk({}),
      news: ['今日の仕事は「ドリップ」だけ。粉は用意してあるよ', '最初のお客さんは待ってくれる（練習！）'] },
    { name: 'ミルを回す', n: 5, brews: ['drip'], stone: 0, hurry: 0, dark: false, teppei: 0, pat: 1.35, tasks: tk({ grind: true }),
      news: ['新しい仕事「挽く」。ハンドルを回して豆を粉にしよう', '挽き目と豆の量はおまかせ。そのあと淹れる'] },
    { name: '豆を量る', n: 5, brews: ['drip', 'press'], stone: 0, hurry: 0, dark: false, teppei: 0, pat: 1.2, tasks: tk({ grind: true, measure: true }),
      news: ['新しい仕事「豆を量る」。豆袋で注文のグラム数ぴったりに', '新メニュー「フレンチプレス」。湯に浸して、プランジャーを押す'] },
    { name: '挽き目しだい', n: 6, brews: ['drip', 'press', 'espresso'], stone: 0, hurry: 0, dark: false, teppei: 1, pat: 1.1, tasks: tk({ grind: true, measure: true, dial: true }),
      news: ['新しい仕事「挽き目ダイヤル」。注文の挽き目に合わせよう', '新メニュー「エスプレッソ」（極細）。タンプして抽出を止める', '常連の哲平が来る。注文がちょっと無茶'] },
    { name: '急ぎと小石', n: 6, brews: ['drip', 'press', 'espresso', 'cold'], stone: 0.07, hurry: 0.35, dark: false, teppei: 0, pat: 1.0, tasks: tk({ grind: true, measure: true, dial: true, stones: true }),
      news: ['新しい仕事「小石はじき」。豆に小石が混じる。見つけたらはじこう', '新メニュー「水出し」（極粗・大量）。袋を引き上げて仕上げ', '急ぎのお客は待ってくれない！'] },
    { name: '停電の夜', n: 7, brews: ['drip', 'press', 'espresso', 'cold', 'latte'], stone: 0.09, hurry: 0.35, dark: true, teppei: 0, pat: 1.0, tasks: tk({ grind: true, measure: true, dial: true, stones: true }),
      news: ['新メニュー「カフェラテ」。エスプレッソにミルクのスチーム（60〜65℃）', '途中でブレーカーが落ちる。手元が暗くなる！'] },
    { name: '総決算', n: 7, brews: ['drip', 'press', 'espresso', 'cold', 'latte', 'turkish'], stone: 0.11, hurry: 0.4, dark: true, teppei: 2, pat: 0.95, tasks: tk({ grind: true, measure: true, dial: true, stones: true }),
      news: ['新メニュー「ターキッシュ」（粉のような極細）。吹きこぼれる前に火から上げる', '全部入りの最終日。哲平の無茶ぶりが 2 回来る'] }
  ];
  function dayDef(d) {
    if (d <= DAYS.length) return DAYS[d - 1];
    var e = d - DAYS.length;
    var base = DAYS[DAYS.length - 1];
    return { name: 'エンドレス ' + e, n: Math.min(10, base.n + (e >> 1)), brews: base.brews, stone: Math.min(0.2, base.stone + e * 0.006),
      hurry: Math.min(0.6, base.hurry + e * 0.02), dark: true, teppei: 2, pat: Math.max(0.7, base.pat - e * 0.03), tasks: base.tasks,
      news: ['喫茶ミルやなぎは今日も営業中', 'お客はどんどん気が短くなる…'] };
  }

  var BREWS = {
    drip:     { name: 'ドリップ',       grind: 0.50, g: [14, 22], price: 450 },
    press:    { name: 'フレンチプレス', grind: 0.85, g: [20, 30], price: 500 },
    espresso: { name: 'エスプレッソ',   grind: 0.12, g: [16, 20], price: 400 },
    latte:    { name: 'カフェラテ',     grind: 0.18, g: [17, 21], price: 550 },
    turkish:  { name: 'ターキッシュ',   grind: 0.03, g: [8, 12],  price: 600 },
    cold:     { name: '水出し',         grind: 0.95, g: [28, 38], price: 550 }
  };

  var UPGRADES = [
    { id: 'blade',  name: '臼刃（うすば）',   desc: '少ない回転で挽ける（挽き上がりが早い）' },
    { id: 'handle', name: '長いハンドル',     desc: 'リズム帯が広がり、熱くなりにくい' },
    { id: 'scale',  name: 'ていねいはかり',   desc: '豆の量の許容が広がる' },
    { id: 'lid',    name: '香りキープ蓋',     desc: '熱による香り飛びを減らす' },
    { id: 'beans',  name: '良い豆',           desc: '1 杯の値段とチップが上がる' }
  ];

  var FONT = "'Hiragino Maru Gothic ProN','Hiragino Sans','Yu Gothic UI','Yu Gothic','Meiryo','Noto Sans CJK JP','Noto Sans JP','IPAexGothic','Takao Pゴシック',sans-serif";

  // ===================== セリフ =====================
  var LINES = {
    open: {
      salaryman: ['会議の前に一杯だけ頼む。', '今日も残業だ…コーヒーで頑張る。'],
      student:   ['テスト勉強のお供に！', '徹夜明けです…濃いのください…'],
      granny:    ['あらまぁ、いい香りだこと。', '孫に自慢できるやつを頼むよ。'],
      teppei:    ['よう一柳！ 今日もやってるな！', '一柳〜、腹減った…じゃなくてコーヒー！'],
      cat:       ['にゃ。', '…にゃーご。（豆をよこせ）'],
      kid:       ['ぼく、ブラックのめるよ！', 'ミルまわしてみたいなぁ。'],
      artist:    ['今日の気分は…茶色。', 'インスピレーションが降りる一杯を。'],
      chef:      ['料理人の舌はごまかせんぞ。', '味見に来た。'],
      detective: ['コーヒーの香りから事件の匂いがする…気のせいか。', '犯人は…この一杯を待っている。'],
      tanuki:    ['ポンポコ、葉っぱでお代は足りるかの？', '人間のまねをしてコーヒーを飲みに来たぞ。'],
      chochin:   ['ぼうっ…ぼくは提灯。熱いのは得意だ。', 'うらめしや…コーヒーくだされ。'],
      sumo:      ['ごっつあんです！ 大盛りで頼む！', 'どすこい、一杯！']
    },
    openDef: ['いらっしゃい…じゃなくて、注文いいかな。', '一杯、お願いします。'],
    hurry: ['急いでるんだ！ 早めに頼む！', '電車に乗り遅れる！ 急ぎで！'],
    teppei: ['そうだな…とにかくガッとしたやつ頼む！', '今日は気分で無茶したい！ 任せた！'],
    star: {
      5: ['…うまい！ 文句なし！', 'これだ。これを待っていた。', 'おかわり！ …は冗談だけど最高！'],
      4: ['おいしい！ いい味だね。', 'うん、また来るよ。'],
      3: ['まあまあ、かな。', '悪くはない。悪くは。'],
      2: ['うーん、ちょっと…', 'コーヒーってこうだっけ…？'],
      1: ['…にがい。いや、にがいというか…', 'これは…何を飲まされたんだ…']
    },
    starKind: {
      cat:   { 5: ['にゃあああん！'], 4: ['にゃあ。'], 3: ['にゃ…。'], 2: ['…ふーっ。'], 1: ['フシャーッ！'] },
      granny:{ 5: ['あらぁ、世界一よ。', '長生きしてよかったわぁ。'], 1: ['あらまぁ…ごほごほ。'] },
      teppei:{ 5: ['うまっ！ 一柳、天才か！', 'ツケでいいよな！ …あ、よくない？'], 1: ['…ごめん、水もらっていい？'] },
      kid:   { 5: ['おいしいー！ もういっぱい！'], 1: ['うえー！ にがいー！'] },
      detective: { 5: ['謎は解けた。…この味の謎だ。'], 1: ['…毒、か？'] },
      tanuki: { 5: ['ポンッ！ うますぎて化けが解けたわい。'], 1: ['ぽ、ぽんぽこ…にがい…'] },
      chochin: { 5: ['ぼぼっ！ 火がともるうまさ！'], 1: ['ふっ…消えそうだ…'] },
      sumo: { 5: ['ごっつあんです！ 優勝！'], 1: ['…土俵際だ…']}
    },
    timeout: ['もういい！ 帰る！', '待ちきれん…また今度。', 'コーヒーより先に日が暮れそうだ。'],
    timeoutCat: ['フンッ。'],
    bad: {
      grind:   '挽き目、注文と違わない…？',
      amountLow: '薄いなぁ…豆、足りてる？',
      amountHigh: '濃すぎるよ！ 舌がしびれる！',
      uniform: '味にムラがあるね…',
      aroma:   '香りが飛んでる…焦げ臭い…',
      speed:   '待たされたなぁ…',
      stone:   'ガリッて来た！ 歯が！！',
      brew:    '淹れ方が雑だなぁ…'
    },
    // 淹れる失敗・成功の一言（Br.issues の key に対応）
    brewBad: {
      overflow: 'あふれそうで ひやひやしたよ！', thin: '薄い…お湯、多すぎない？', strong: '濃すぎる！ お湯が足りないよ！',
      bloom: '蒸らしが足りない…味がぼんやり', bloomEarly: '蒸らしの途中で注いだね？ ムラがある', bloomOver: '蒸らしでお湯入れすぎ…',
      weak: '浸けが足りない…水っぽい', over: '出しすぎ（過抽出）だ…渋い…', splash: 'ブシャッて飛び出したぞ！', slow: 'もたもたして渋くなってる…',
      tamp: 'タンプが甘い…味が荒いよ', shotShort: '抽出が短い…酸っぱい！', shotLong: '抽出が長い…苦いよ！',
      milkCold: 'ミルクがぬるい…', milkHot: 'ミルクが熱すぎる！ 舌がやけどした', boil: '吹きこぼれてるじゃないか！', boilEarly: '泡がまだ上がりきってない…'
    },
    brewGood: ['淹れる手つきがいいね', 'ていねいに淹れてくれたなぁ', '淹れ方に気持ちがこもってる'],
    good: {
      grind: '挽き目がぴったり！', amount: 'ちょうどいい濃さだ。', uniform: 'ムラがなくて澄んでる。', aroma: '香りがすごい…！', speed: '早いのに丁寧だね！'
    }
  };

  // ===================== ユーティリティ =====================
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rint(a, b) { return Math.floor(rnd(a, b + 1)); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }
  function wrapPi(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function easeOut(t) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); }
  function yen(n) { return '¥' + Math.round(n).toLocaleString('en-US'); }
  var TAU = Math.PI * 2;

  // ===================== 保存 =====================
  function defaultSave() {
    return { v: 2, day: 1, money: 0, up: { blade: 0, handle: 0, scale: 0, lid: 0, beans: 0 },
      total: { sales: 0, served: 0, starsSum: 0, perfect: 0 }, seen: {}, cleared: false,
      best: { daySales: 0, maxDay: 0, bestAvg: 0 }, mute: false, quality: 0, qualityManual: false };
  }
  function loadSave() {
    var s = defaultSave();
    try {
      var raw = localStorage.getItem(CFG.SAVE_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          s.day = clamp(parseInt(o.day, 10) || 1, 1, 999);
          s.money = Math.max(0, +o.money || 0);
          for (var k in s.up) if (o.up && isFinite(o.up[k])) s.up[k] = clamp(o.up[k] | 0, 0, CFG.UP_MAX);
          for (k in s.total) if (o.total && isFinite(o.total[k])) s.total[k] = +o.total[k];
          for (k in s.best) if (o.best && isFinite(o.best[k])) s.best[k] = +o.best[k];
          if (o.seen && typeof o.seen === 'object') s.seen = o.seen;
          // v1 の保存（淹れる工程の前）: 挽き・量・ダイヤルのチュートリアルは見たことにする
          if (!o.v && s.seen.tutorial) { s.seen.h_grind = 1; s.seen.h_measure = 1; s.seen.h_dial = 1; }
          s.cleared = !!o.cleared; s.mute = !!o.mute; s.quality = clamp(o.quality | 0, 0, 2); s.qualityManual = !!o.qualityManual;
        }
      }
    } catch (e) { /* file:// で保存できなくても続行 */ }
    return s;
  }
  var save = loadSave();
  function doSave() { try { localStorage.setItem(CFG.SAVE_KEY, JSON.stringify(save)); } catch (e) { /* 続行 */ } }

  // ===================== 絵・音の安全な窓口 =====================
  var Art = root.MiruArt || {};
  var Aud = root.MiruAudio || {};
  function art(name) { var f = Art[name]; return typeof f === 'function' ? f : null; }
  function A(name, a, b, c, d, e, f, g) { var fn = art(name); if (fn) { try { return fn.call(Art, a, b, c, d, e, f, g); } catch (err) { if (!A.warned) A.warned = {}; if (!A.warned[name]) { A.warned[name] = 1; console.warn('MiruArt.' + name, err); } } } }
  function S(name, a, b, c, d) { var fn = Aud[name]; if (typeof fn === 'function') { try { return fn.call(Aud, a, b, c, d); } catch (err) { /* 音が出なくても続行 */ } } }
  function sfx(name, a) { S('play', name, a); }

  var PAL = Art.PALETTE || {};
  var C = {   // UI の色（art の PALETTE があれば寄せる）
    ink: PAL.ink || '#3a2418', paper: PAL.paper || '#fbf3df', cream: PAL.cream || '#f6ecd6', wood: PAL.wood || '#8a5a38',
    woodDark: PAL.woodDark || '#5a3a24', red: PAL.red || '#c8452e', green: PAL.green || '#5c9a4a', gold: PAL.gold || '#e8b341',
    bean: PAL.bean || '#4a2a18'
  };

  var GEO_FALLBACK = { crankPivot: { x: 640, y: 215 }, crankRadius: 90, knobRadius: 20, dial: { x: 640, y: 395, r: 34 }, hopper: { x: 580, y: 250, w: 120, h: 100 }, drawer: { x: 585, y: 440, w: 110, h: 80 }, beanBag: { x: 790, y: 380, w: 100, h: 140 }, scale: { x: 440, y: 520, w: 130, h: 90 } };
  function geo() {
    var g = null;
    try { if (art('stationGeometry')) g = Art.stationGeometry(); } catch (e) { g = null; }
    g = g || {};
    for (var k in GEO_FALLBACK) if (g[k] == null) g[k] = GEO_FALLBACK[k];   // art 側が足りない項目は仮の値で補う
    return g;
  }
  var G = geo();

  var KINDS = (Art.CUSTOMER_KINDS && Art.CUSTOMER_KINDS.length) ? Art.CUSTOMER_KINDS : [{ id: 'salaryman', name: '客' }];
  function kindIds() { return KINDS.map(function (k) { return k.id; }); }
  function hasKind(id) { return kindIds().indexOf(id) >= 0; }

  // ===================== キャンバス =====================
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var DPR = 1, vscale = 1, offX = 0, offY = 0, cssW = 1280, cssH = 720;
  var QUALITY = [{ name: '高', k: 1, bg: 30 }, { name: '中', k: 0.75, bg: 20 }, { name: '低', k: 0.5, bg: 15 }];   // bg = 背景を描き直す回数/秒
  var quality = clamp(save.quality | 0, 0, 2);
  function resize() {
    cssW = Math.max(1, root.innerWidth || 1280); cssH = Math.max(1, root.innerHeight || 720);
    DPR = Math.min(CFG.DPR_MAX, root.devicePixelRatio || 1) * QUALITY[quality].k;
    canvas.width = Math.max(1, Math.round(cssW * DPR)); canvas.height = Math.max(1, Math.round(cssH * DPR));
    vscale = Math.min(cssW / W, cssH / H);
    offX = (cssW - W * vscale) / 2; offY = (cssH - H * vscale) / 2;
    A('setBackgroundRate', QUALITY[quality].bg);
  }
  function toLogical(cx, cy) { return { x: (cx - offX) / vscale, y: (cy - offY) / vscale }; }

  // ===================== 状態 =====================
  var scene = 'title';         // title / howto / dayintro / play / dayresult / ending
  var sceneT = 0, fade = 1, now = 0;
  var paused = false, howtoFrom = 'title';
  var set = 0.5;               // 挽き目 0(極細)..1(粗)
  var P = null;                // 営業日の状態
  var cu = null, Wk = null;    // 今の客・作業
  var K = { target: 0, vis: 0, spd: 0, debt: 0, pending: 0, dragging: false, lastA: 0, rhythm: 0, heat: 0, overheat: false,
            jam: 0, keyUntil: 0, keyIdx: -1, keyRem: 0, keyDir: 0, keyRate: 0, keyLast: -9, lastTick: 0, idle: 0, warned: 0 };
  var fx = [], toasts = [], shake = 0, flash = 0, flashCol = '#fff';
  var mouse = { x: -999, y: -999, down: false, id: null, mode: null };
  var keys = {};
  var btns = [], primaryCb = null;
  var dayRes = null;           // 日の結果（結果画面用）
  var shopMsg = '', shopMsgT = 0;
  var timeScale = 1, bot = null;
  var cursor = '';

  // 強化の効果
  function U(id) { return save.up[id] | 0; }
  function band() { var l = U('handle'); return { lo: CFG.BAND_LO - 0.1 * l, hi: CFG.BAND_HI + 0.15 * l, hot: CFG.HOT_SPD + 0.2 * l }; }
  function revMul() { return 1 - 0.13 * U('blade'); }
  function priceMul() { return 1 + 0.12 * U('beans'); }
  function gramTol() { return CFG.GRAM_TOL + CFG.GRAM_TOL_UP * U('scale'); }

  function grindLabel(v) { return v < 0.08 ? '粉のような極細' : v < 0.25 ? '極細' : v < 0.42 ? '細' : v < 0.6 ? '中細' : v < 0.78 ? '中' : v < 0.9 ? '粗' : '極粗'; }

  // ===================== 営業日 =====================
  function startDay(d) {
    var def = dayDef(d), specs = [], i;
    var tut = d === 1 && !save.seen.tutorial;
    var pool = kindIds().filter(function (k) { return k !== 'teppei'; });
    if (!pool.length) pool = kindIds();
    var last = null;
    for (i = 0; i < def.n; i++) {
      var k;
      do { k = pick(pool); } while (k === last && pool.length > 1);
      last = k;
      specs.push({ kind: k, brew: pick(def.brews), hurry: i > 0 && Math.random() < def.hurry, teppei: false });
    }
    // 新しく出るメニューは、その日に必ず 1 回は出す（急ぎなし）
    var prev = d > 1 ? dayDef(d - 1).brews : [], ni = 1;
    def.brews.forEach(function (bk) { if (prev.indexOf(bk) < 0 && ni < specs.length) { specs[ni].brew = bk; specs[ni].hurry = false; ni++; } });
    specs.forEach(function (sp) { if (!save.seen['h_b_' + sp.brew]) sp.hurry = false; });
    if (tut) { specs[0].kind = pool.indexOf('granny') >= 0 ? 'granny' : pool[0]; specs[0].brew = 'drip'; specs[0].tutorial = true; specs[0].hurry = false; }
    var tp = def.teppei, tk = hasKind('teppei') ? 'teppei' : pick(kindIds());
    if (tp >= 1) { var a = Math.max(1, Math.floor(def.n / 2)); specs[a].kind = tk; specs[a].teppei = true; specs[a].hurry = false; }
    if (tp >= 2) { var b = def.n - 1; specs[b].kind = tk; specs[b].teppei = true; specs[b].hurry = false; }
    P = { day: d, def: def, n: def.n, specs: specs, idx: -1, phase: 'gap', phaseT: 1.0, clock: 0, served: [], sales: 0, tips: 0, flicks: 0,
          stoneHits: 0, perfect: 0, dark: 0, darkWant: 0, darkFlick: 0, darkStart: def.dark ? 2 : 99, darkEnd: def.dark ? Math.min(def.n - 1, 4) : 99, closeT: 0, last: null, cardT: 0, dayPhaseVis: 0, autoToast: false };
    set = 0.5; cu = null; Wk = null; Br = null;
    K.heat = 0; K.rhythm = 0; K.overheat = false; K.spd = 0; K.pending = 0; K.debt = 0; K.jam = 0;
    fx.length = 0; toasts.length = 0;
    go('play');
    S('music', true);
  }

  function newWork() {
    return { grams: 0, pouring: false, scooping: false, pourHold: 0, pourAcc: 0, stones: [], revs: 0, need: 0, locked: false, started: false,
             finished: false, auto: 0, band: 0, total: 0, peak: 0, overheats: 0, stoneHits: 0, flicks: 0, stoneRev: 0, elapsed: 0, setFinal: set, expr: 'normal', exprT: 0, idle: 0 };
  }

  function spawnCustomer() {
    P.idx++;
    var sp = P.specs[P.idx], b = BREWS[sp.brew], o = {};
    o.brew = sp.brew;
    if (sp.tutorial) { o.target = 0.5; o.grams = 15; }
    else if (sp.teppei) { o.target = pick([0.03, 0.97]); o.grams = rint(30, 38); o.tolMul = 1.5; }
    else { o.target = clamp(b.grind + rnd(-0.04, 0.04), 0, 1); o.grams = rint(b.g[0], b.g[1]); o.tolMul = 1; }
    o.tolMul = o.tolMul || 1.3;
    var tsk = P.def.tasks;
    var est = (tsk.grind ? o.grams * CFG.REV_PER_G * (1 + CFG.FINE_REV_EXTRA * (1 - o.target)) * revMul() : 0) + (tsk.dial ? 3 : 0) + (tsk.measure ? 4 : 0) + CFG.BREW_EST[o.brew];
    var pat = Math.max(CFG.PAT_MIN, CFG.PAT_BASE - CFG.PAT_DAY * (P.day - 1)) * P.def.pat;
    var patMax = (pat + est * CFG.PAT_EST_MUL) * (sp.hurry ? CFG.HURRY_MUL : 1) * (sp.teppei ? 1.05 : 1);
    var sn = save.seen;
    if (!sn['h_b_' + o.brew] || (tsk.grind && !sn.h_grind) || (tsk.measure && !sn.h_measure) || (tsk.dial && !sn.h_dial) || (tsk.stones && !sn.h_stones)) patMax *= CFG.FIRST_PAT_MUL;
    cu = { kind: sp.kind, x: -140, y: 700, scale: 0.95, state: 'enter', mood: 0.6, order: o, patMax: sp.tutorial ? Infinity : patMax, pat: 0,
           hurry: sp.hurry, teppei: sp.teppei, tutorial: !!sp.tutorial, line: '', lineT: 0, t: 0, result: null };
    Wk = newWork(); Br = null;
    // 任されていない工程は自動（注文どおりに済んでいる）
    if (!tsk.dial || !tsk.grind) set = o.target;
    if (!tsk.measure || !tsk.grind) Wk.grams = o.grams;
    K.heat = 0; K.rhythm = 0; K.overheat = false; K.jam = 0; K.warned = 0;
    P.phase = 'enter'; P.phaseT = CFG.ENTER_SEC;
    sfx('bell');
    P.dayPhaseVis = P.idx / P.n;
  }

  function sayOrder() {
    var o = cu.order, b = BREWS[o.brew];
    var open = cu.tutorial ? 'いらっしゃい…じゃない、注文いいかい？\nお手本のお客さんだよ。' :
      cu.teppei ? pick(LINES.teppei) : cu.hurry ? pick(LINES.hurry) : pick(LINES.open[cu.kind] || LINES.openDef);
    var tsk = P.def.tasks;
    cu.line = open + '\n' + b.name + 'を' + (tsk.measure ? ' ' + o.grams + 'g' : '') + (tsk.dial ? (tsk.measure ? '、' : ' ') + grindLabel(o.target) + 'で' : '') + (tsk.measure || tsk.dial ? '。' : '一杯。');
    cu.lineT = 99;
    if (cu.teppei) toast('哲平の無茶ぶり！' + (tsk.measure ? ' ' + o.grams + 'g！' : ''), W / 2, 96, '#e8892c', 30, 2.2);
    if (cu.hurry) toast('急ぎのお客！', W / 2, 96, '#e0482e', 30, 2.0);
  }

  // ---- 暗転（停電） ----
  function updateDark(dt) {
    var want = (P.idx >= P.darkStart && P.idx < P.darkEnd && (P.phase === 'order' || P.phase === 'brew' || P.phase === 'enter')) ? 1 : 0;
    if (P.def.dark && want !== P.darkWant) {
      P.darkWant = want;
      if (want) { sfx('blackout'); P.darkFlick = 1.0; toast('停電！ ブレーカーが落ちた…', W / 2, 140, '#ffd36a', 32, 2.6); }
      else if (P.dark > 0.3) { sfx('lights'); toast('電気がもどった', W / 2, 140, '#fff', 28, 1.8); }
    }
    P.dark += (P.darkWant - P.dark) * (1 - Math.exp(-dt * 2.5));
    if (P.darkFlick > 0) P.darkFlick -= dt;
  }
  function darkVis() {
    if (!P) return 0;
    var d = P.dark;
    if (P.darkFlick > 0) d *= (Math.sin(P.darkFlick * 38) > -0.2 || P.darkFlick < 0.3) ? 1 : 0.15;
    return clamp(d, 0, 1);
  }

  // ---- ハンドル物理（核） ----
  function crankActive() { return scene === 'play' && !paused && P && P.phase === 'order' && Wk && !Wk.finished && cu && cu.state !== 'enter' && P.def.tasks.grind; }

  function updateCrank(dt) {
    var active = crankActive(), bd = band(), rot = K.pending;
    K.pending = 0;
    var driven = K.dragging || now < K.keyUntil;
    if (!active) rot = 0;
    var stopped = K.jam > 0 || K.overheat;
    if (K.jam > 0) K.jam -= dt;
    if (stopped) { rot = 0; K.spd *= Math.exp(-dt * 12); }
    else if (driven) {
      var raw = clamp(rot / TAU / dt, -CFG.SPD_MAX, CFG.SPD_MAX);
      K.spd += (raw - K.spd) * (1 - Math.exp(-dt / CFG.SPD_TAU));
    } else {
      rot = K.spd * TAU * dt;                 // 惰性
      // キーボードの打鍵の合間に惰性で回った分は、次の 1 打から差し引く（1 打 = 1/4 回転を保つ）
      if (K.keyDir && rot * K.keyDir > 0 && now - K.keyLast < CFG.KEY_GAP_MAX) K.keyRem = Math.max(-CFG.KEY_STEP, K.keyRem * K.keyDir - Math.abs(rot)) * K.keyDir;
      K.spd *= Math.exp(-CFG.COAST_DECAY * dt);
      if (Math.abs(K.spd) < 0.03) K.spd = 0;
      if (!active) { rot = 0; K.spd = 0; }
    }
    K.target += rot;
    K.vis += (K.target - K.vis) * (1 - Math.exp(-CFG.VIS_FOLLOW * dt));

    var fwd = 0;
    if (rot > 0) { var pay = Math.min(rot, K.debt); K.debt -= pay; fwd = rot - pay; }
    else if (rot < 0) K.debt = Math.min(CFG.REV_DEBT_MAX, K.debt - rot);

    var sp = Math.max(0, K.spd);
    // 熱
    if (active) {
      if (sp > bd.hot) K.heat += (sp - bd.hot) * CFG.HEAT_RATE * dt;
      else K.heat -= CFG.HEAT_COOL * (K.overheat ? 1.8 : 1) * dt;
      K.heat = clamp(K.heat, 0, 1);
      if (K.heat >= 1 && !K.overheat) { K.overheat = true; Wk.overheats++; sfx('overheat'); toast('熱い！ ミルが焦げる！', W / 2, 140, '#ff6a3a', 30, 1.8); Wk.expr = 'sweat'; Wk.exprT = 1.5; }
      if (K.overheat && K.heat < CFG.HEAT_LOCK_RELEASE) { K.overheat = false; sfx('cool'); }
      if (K.heat > CFG.HEAT_WARN && now - K.warned > 1.2) { K.warned = now; sfx('heatWarn'); }
      Wk.peak = Math.max(Wk.peak, K.heat);
    } else K.heat = Math.max(0, K.heat - CFG.HEAT_COOL * dt);

    // リズム
    var inBand = active && sp >= bd.lo && sp <= bd.hi;
    if (inBand) K.rhythm = Math.min(1, K.rhythm + CFG.RHYTHM_UP * dt);
    else K.rhythm = Math.max(0, K.rhythm - CFG.RHYTHM_DOWN * dt);

    // ゴリゴリの粒（1/4 回転ごとの手ごたえ）
    if (active && sp > 0.2) {
      var q = Math.floor(K.vis / (Math.PI / 2));
      if (q !== K.lastTick) { K.lastTick = q; sfx('tick'); }
    }

    if (!active || Wk.finished) return;
    Wk.elapsed += dt;
    // 挽く
    if (fwd > 0 && Wk.grams > 0.5) {
      var rev = fwd / TAU;
      Wk.revs += rev; Wk.started = true; Wk.expr = 'focus';
      if (Wk.stones.length) {          // 小石を噛む
        Wk.stoneRev += rev;
        if (Wk.stoneRev > 0.3) { Wk.stoneRev = 0; jam(); }
      }
      if (!Wk.locked) {
        Wk.need = Math.max(CFG.MIN_REVS, Wk.grams * CFG.REV_PER_G * (1 + CFG.FINE_REV_EXTRA * (1 - set)) * revMul());
        Wk.setFinal = set;
        if (Wk.revs > CFG.LOCK_REVS) { Wk.locked = true; Wk.pouring = false; Wk.scooping = false; toast('もう動かせない！', W / 2, 140, '#fff', 22, 1.0); }
      }
      if (Wk.revs >= Wk.need) { Wk.finished = true; endGrind(); }
    } else if (fwd > 0 && Wk.grams <= 0.5 && now - K.idle > 2.5) {
      K.idle = now; toast('豆を入れてね', W / 2, 150, '#fff', 24, 1.2);
    }
    if (Wk.started && !Wk.finished) {
      Wk.total += dt * (sp > CFG.MIN_CRANK_SPD ? 1 : 0.6);
      if (inBand) Wk.band += dt;
    }
  }

  function jam() {
    Wk.stones.shift(); Wk.stoneHits++; P.stoneHits++;
    K.jam = CFG.JAM_SEC; K.heat = Math.min(0.95, K.heat + 0.12);
    sfx('gari'); shake = 14; flash = 0.35; flashCol = '#fff';
    Wk.expr = 'surprised'; Wk.exprT = 1.0;
    toast('ガリッ！！', W / 2, 150, '#ff5a3a', 56, 1.2);
    spawnParts('dust', hopSurf().x, hopSurf().y, 12);
  }

  function endGrind() {
    K.pending = 0; Wk.pouring = false;
    Wk.expr = 'happy'; Wk.exprT = 1.2;
    startBrew();
  }
  // 挽きを任されていない日: 粉は用意してある（注文どおり・均一）
  function autoPrep() {
    var o = cu.order;
    Wk.grams = o.grams; set = o.target; Wk.setFinal = set; Wk.need = Math.max(CFG.MIN_REVS, o.grams * CFG.REV_PER_G); Wk.revs = Wk.need;
    Wk.locked = true; Wk.started = true; Wk.finished = true; Wk.band = 1; Wk.total = 1;
    if (!P.autoToast) { P.autoToast = true; toast('粉は用意してあるよ', W / 2, 150, '#fff', 26, 1.8); }
  }

  // ---- 豆・はかり・小石 ----
  function updateBeans(dt) {
    if (P.phase !== 'order' || !Wk || Wk.locked || Wk.finished) { if (Wk) Wk.pouring = false; S('pour', 0); return; }
    var pour = Wk.pouring && Wk.grams < CFG.GRAM_MAX && P.def.tasks.measure;
    var rate = 0;
    if (pour) {
      Wk.pourHold += dt;
      rate = lerp(CFG.POUR_RATE0, CFG.POUR_RATE1, clamp(Wk.pourHold / CFG.POUR_RAMP, 0, 1));
      var dg = rate * dt;
      Wk.grams = Math.min(CFG.GRAM_MAX, Wk.grams + dg);
      Wk.pourAcc += dg;
      while (Wk.pourAcc >= 1) {
        Wk.pourAcc -= 1;
        if (!cu.tutorial && P.def.tasks.stones && Wk.stones.length < 3 && Math.random() < P.def.stone) addStone();
      }
      beanParticles(rate, dt);
    } else Wk.pourHold = 0;
    if (Wk.scooping && Wk.grams > 0) { Wk.grams = Math.max(0, Wk.grams - CFG.SCOOP_RATE * dt); rate = 4; }
    S('pour', rate);
    for (var i = 0; i < Wk.stones.length; i++) { var s = Wk.stones[i]; s.age += dt; var f = easeOut(s.age / 0.28); s.x = lerp(s.x0, s.tx, f); s.y = lerp(s.y0, s.ty, f) - Math.sin(clamp(s.age / 0.28, 0, 1) * Math.PI) * 18; }
  }
  function addStone() {
    var hs = hopSurf(), bm = G.bagMouth || { x: hs.x, y: hs.y - 30 }, s = { x0: bm.x, y0: bm.y, tx: hs.x + hs.rx * rnd(-0.7, 0.7), ty: hs.y + hs.ry * rnd(-0.5, 0.5), x: 0, y: 0, age: 0, rot: rnd(0, TAU), size: 11 };
    s.x = s.x0; s.y = s.y0;
    // 重なりを避ける
    for (var t = 0; t < 6; t++) {
      var ok = true;
      for (var i = 0; i < Wk.stones.length; i++) if (Math.hypot(Wk.stones[i].tx - s.tx, Wk.stones[i].ty - s.ty) < 30) ok = false;
      if (ok) break;
      s.tx = hs.x + hs.rx * rnd(-0.7, 0.7); s.ty = hs.y + hs.ry * rnd(-0.5, 0.5);
    }
    Wk.stones.push(s);
    sfx('stoneAppear');
    if (!save.seen.stone) { save.seen.stone = 1; doSave(); }
    P.stoneSeen = true;
  }
  function flickStone(i) {
    var s = Wk.stones.splice(i, 1)[0];
    Wk.flicks++; P.flicks++;
    fx.push({ k: 'stone', x: s.x, y: s.y, vx: rnd(300, 520), vy: rnd(-700, -480), g: 1700, life: 0.9, t: 0, rot: s.rot, vr: rnd(-14, 14), size: s.size });
    sfx('ping');
    toast('+' + yen(CFG.FLICK_BONUS), s.x, s.y - 30, '#ffe38a', 22, 0.9);
    spawnParts('spark', s.x, s.y, 6);
    Wk.expr = 'proud'; Wk.exprT = 0.6;
  }
  function beanParticles(rate, dt) {
    var bm = G.bagMouth || { x: G.beanBag.x + 20, y: G.beanBag.y }, hs = hopSurf(), n = rate * dt * 2.2 + (Math.random() < (rate * dt * 2.2) % 1 ? 1 : 0);
    n = Math.floor(rate * dt * 2.2 + Math.random());
    for (var i = 0; i < n; i++) {
      var sx = bm.x + rnd(-5, 5), sy = bm.y + rnd(0, 6), tx = hs.x + hs.rx * rnd(-0.5, 0.5), ty = hs.y, d = 0.3;
      fx.push({ k: 'bean', x: sx, y: sy, vx: (tx - sx) / d, vy: (ty - sy) / d - 0.5 * 1500 * d, g: 1500, life: d, t: 0, rot: rnd(0, TAU), vr: rnd(-12, 12), size: rnd(5, 8), roast: Math.random() });
    }
  }
  function spawnParts(kind, x, y, n) {
    for (var i = 0; i < n; i++) {
      if (kind === 'dust') fx.push({ k: 'dust', x: x + rnd(-10, 10), y: y, vx: rnd(-80, 80), vy: rnd(-160, -20), g: 200, life: rnd(0.4, 0.8), t: 0, size: rnd(3, 7) });
      else if (kind === 'spark') fx.push({ k: 'spark', x: x, y: y, vx: rnd(-200, 200), vy: rnd(-260, 0), g: 500, life: rnd(0.3, 0.7), t: 0, size: rnd(6, 12) });
    }
  }
  function hopSurf() { var h = G.hopper; return G.hopperSurface || { x: h.x + h.w / 2, y: h.y + h.h * 0.5, rx: h.w * 0.4, ry: h.h * 0.25 }; }
  function toast(text, x, y, color, size, life) {
    for (var i = 0; i < toasts.length; i++) if (toasts[i].text === text && toasts[i].t < 0.3) return;
    toasts.push({ text: text, x: x, y: y, color: color || '#fff', size: size || 26, life: life || 1.4, t: 0 });
    if (toasts.length > 6) toasts.shift();
  }

  // ---- 淹れる（v2）----
  // 入力は共通: 作業台を押している（または Space）= held。ステップごとに「押している間」「離した瞬間」「押した瞬間」「ドラッグ」を使い分ける。
  var Br = null;
  var BREW_STEP0 = { drip: 'bloom', press: 'fill', cold: 'fill', espresso: 'tamp', latte: 'tamp', turkish: 'heat' };
  var BREW_GEO_FALLBACK = { focus: { x: 660, y: 400, r: 110 }, out: { x: 660, y: 520 } };
  function brewGeom(ty) {
    var g = null;
    try { if (art('brewGeometry')) g = Art.brewGeometry(ty || (Br && Br.type) || 'drip'); } catch (e) { g = null; }
    g = g || {};
    return { focus: g.focus || BREW_GEO_FALLBACK.focus, out: g.out || BREW_GEO_FALLBACK.out, levels: g.levels || null };
  }
  function inBrewArea(p) { return p.x >= 380 && p.x <= 900 && p.y >= 56; }
  function pressSteps(ty) { return ty === 'cold' ? { lo: CFG.BREW_COLD_LO, hi: CFG.BREW_COLD_HI, sp: CFG.BREW_COLD_SPLASH, dir: -1, sec: CFG.BREW_COLD_STEEP_SEC } : { lo: CFG.BREW_PRESS_LO, hi: CFG.BREW_PRESS_HI, sp: CFG.BREW_PRESS_SPLASH, dir: 1, sec: CFG.BREW_PRESS_STEEP_SEC }; }

  function startBrew() {
    var ty = cu.order.brew, id;
    P.phase = 'brew'; P.phaseT = 0;
    K.pending = 0; K.dragging = false; K.spd = 0;
    for (id in ptrs) ptrs[id].mode = 'none';    // 挽き・豆袋の途中で掴んでいた指は、押し直してもらう
    Wk.pouring = false; Wk.scooping = false; Wk.finished = true;
    Br = { type: ty, step: BREW_STEP0[ty], st: 0, t: 0, held: false, rawHeld: false, edge: false, needRel: false, keyT: 0, v: 0, active: false, q: 0, qs: {}, issues: [], doneT: 0, splashT: 0, splashes: 0,
      bloomW: 0, bloomT: 0, waiting: false, bloomEarly: 0, bloom: 0, bed: 0, server: 0, tilt: 0, belowT: 0, aboveT: 0, pourT: 0, overflows: 0, over: false,
      water: 0, steep: 0, plunger: 0, sStart: 0, pT: 0, pBand: 0, splash: false,
      tamp: 0, qTamp: 0, shot: 0, flowing: false, milkT: 20, qMilk: 0, steaming: false, foam: 0, qShot: 0, shotPeak: 0,
      rnd: 0, heating: false, scores: [], boils: 0, boilT: 0, prevH: false,
      botHold: false, botV: 0, bn: rnd(-1, 1), bn2: rnd(-1, 1) };
    Wk.expr = 'focus'; Wk.exprT = 0.5;
  }
  function brewIssue(k, sev) { if (sev > 0.08) Br.issues.push({ k: k, sev: sev }); }
  function setBrewStep(st) {
    var b = Br, id;
    b.step = st; b.st = 0; b.needRel = b.held;
    for (id in ptrs) if (ptrs[id].mode === 'brew') { ptrs[id].y0 = ptrs[id].y; ptrs[id].p0 = b.plunger; }
  }
  function ptrPlunge(dir) {
    var m = 0, id, q, v;
    for (id in ptrs) { q = ptrs[id]; if (q.mode === 'brew' && q.y0 != null) { v = q.p0 + dir * (q.y - q.y0) / CFG.BREW_DRAG_PX; if (v > m) m = v; } }
    return m;
  }
  // プランジャー（press: 下へ）/ ろ過袋（cold: 上へ）。ドラッグ・矢印キー・ボットのどれでも進む。戻せない
  function movePlunger(dt, ps) {
    var b = Br, kd = keys[ps.dir > 0 ? 'ArrowDown' : 'ArrowUp'], kv = 0;
    if (kd) { b.keyT += dt; kv = lerp(CFG.BREW_KEY_V0, CFG.BREW_KEY_V1, clamp(b.keyT / CFG.BREW_KEY_RAMP, 0, 1)); } else b.keyT = 0;
    var np = Math.min(1, Math.max(b.plunger, ptrPlunge(ps.dir), b.plunger + (kv + b.botV) * dt));
    var raw = (np - b.plunger) / dt;
    b.plunger = np;
    b.v += (raw - b.v) * (1 - Math.exp(-dt / CFG.BREW_V_TAU));
    if (b.v < 0.004) b.v = 0;
  }
  function bandScore(v, lo, hi, zero) { return v >= lo && v <= hi ? 1 : clamp(1 - (v < lo ? lo - v : v - hi) / zero, 0, 1); }

  function updateBrew(dt) {
    var b = Br, ty = b.type, raw = !!(anyMode('brew') || keys[' '] || b.botHold);
    b.edge = raw && !b.rawHeld; b.rawHeld = raw;
    if (!raw) b.needRel = false;
    var h = raw && !b.needRel;
    b.held = raw;     // setBrewStep が needRel に使う（直前の押し状態）
    b.t += dt; b.st += dt; b.active = false; b.heating = false; b.steaming = false; b.flowing = false;
    if (b.splashT > 0) { b.splashT -= dt; b.splash = b.splashT > 0; }
    var i;
    if (b.step === 'done') { b.doneT += dt; b.tilt += (0 - b.tilt) * Math.min(1, dt * 8); return; }
    if (ty === 'drip') {
      if (b.step === 'bloom') {
        if (h) {
          if (b.waiting && b.bloomT > 0.3) { b.bloomEarly++; toast('まだ！ 蒸らし中', W / 2, 150, '#ffb0a0', 24, 1.1); sfx('bad'); }
          b.waiting = false; b.bloomT = 0; b.active = true;
          b.bloomW = Math.min(1.7, b.bloomW + CFG.BREW_BLOOM_RATE * dt);
        } else if (b.bloomW >= CFG.BREW_BLOOM_MIN) {
          b.waiting = true; b.bloomT += dt;
          if (b.bloomT >= CFG.BREW_BLOOM_WAIT) { b.waiting = false; setBrewStep('pour'); toast('蒸らし完了！ 本注ぎへ', W / 2, 150, '#fff', 24, 1.2); sfx('ok'); }
        }
        b.bloom = b.waiting ? easeOut(b.bloomT / CFG.BREW_BLOOM_WAIT) : Math.max(0, b.bloom - dt * 1.5);
        b.bed += ((h ? 0.28 : Math.min(0.1, b.bloomW * 0.1)) - b.bed) * Math.min(1, dt * 4);
        if (!h && b.bloomW < CFG.BREW_BLOOM_MIN) b.bloomT = 0;
      } else {   // pour
        b.bloom = 1;
        var pin = h ? CFG.BREW_POUR_IN : 0, drain = b.bed > 0 ? Math.max(CFG.BREW_DRAIN_MIN, CFG.BREW_BED_DRAIN * (0.4 + 1.2 * b.bed)) : 0;
        var was = b.bed, nb = was + (pin - drain) * dt, dr = drain * dt;
        if (nb < 0) { dr = Math.max(0, was + pin * dt); nb = 0; }
        if (nb > 1) { if (was < 0.999) { b.overflows++; toast('あふれる！', W / 2, 150, '#ff6a3a', 34, 1.2); sfx('splash'); shake = Math.max(shake, 4); } nb = 1; }
        b.bed = nb; b.server += dr * CFG.BREW_SERVER_K; b.active = h; b.pourT += dt;
        b.over = b.bed > CFG.BREW_BED_HI;
        if (b.bed > CFG.BREW_BED_HI) b.aboveT += dt * (b.bed >= 0.999 ? 2 : 1);
        else if (b.bed < CFG.BREW_BED_LO && !h) b.belowT += dt;
        if (b.bed < 0.002) b.bed = 0;
        if ((!h && b.bed < 0.03 && b.server >= 0.85) || b.server >= CFG.BREW_SERVER_MAX) finishBrew();
      }
      var tt = h ? 1 : 0; b.tilt += (tt - b.tilt) * Math.min(1, dt * 7);
      if (h && b.step === 'pour') b.tilt = Math.min(1, 0.35 + b.bed * 0.65);
    } else if (ty === 'press' || ty === 'cold') {
      var ps = pressSteps(ty);
      if (b.step === 'fill') {
        if (h) { b.water = Math.min(1.5, b.water + CFG.BREW_FILL_RATE * dt); b.active = true; }
        if ((!h && b.water >= 0.4) || b.water >= 1.4) { setBrewStep('steep'); sfx('ok'); }
      } else {
        b.steep = Math.min(1.6, b.steep + dt / ps.sec);
        if (b.step === 'steep') {
          movePlunger(dt, ps);
          if (b.plunger > 0.03) { b.sStart = b.steep; setBrewStep('press'); }
        } else {   // press: 押す/引き上げる
          movePlunger(dt, ps); b.active = b.v > 0.02; b.pT += dt;
          if (b.v >= ps.lo && b.v <= ps.hi) b.pBand += dt;
          if (b.v > ps.sp && b.splashT <= 0) { b.splashes++; b.splashT = 0.5; b.splash = true; toast(ty === 'cold' ? 'バシャッ！' : 'ブシャッ！', W / 2, 150, '#ff8a4a', 36, 1.0); sfx('splash'); }
          if (b.plunger >= 1) finishBrew();
        }
      }
    } else if (ty === 'turkish') {
      var rate = CFG.BREW_TURK_RATE * (1 + CFG.BREW_TURK_ACC * b.rnd);
      if (b.boilT > 0) { b.boilT -= dt; h = false; }
      if (h) { b.foam += rate * dt; b.heating = true; b.active = true; }
      else b.foam = Math.max(0, b.foam - CFG.BREW_TURK_FALL * dt);
      if (b.prevH && !h) {
        if (b.foam > 0.3) turkRound(Math.min(1, b.foam));
      } else if (h && b.foam >= CFG.BREW_TURK_BOIL) {
        b.boils++; b.boilT = 0.7; b.needRel = true; toast('吹きこぼれ！', W / 2, 150, '#ff6a3a', 36, 1.2); sfx('boil'); shake = Math.max(shake, 6);
        b.scores.push(0.1); b.rnd++; b.foam = 1.1; b.boilFall = true; b.bnr = rnd(-1, 1); h = false;
        if (b.rnd >= CFG.BREW_TURK_ROUNDS) finishBrew();
      }
      b.prevH = h;
    } else {      // espresso / latte
      if (b.step === 'tamp') {
        if (h) { b.tamp = Math.min(1, b.tamp + CFG.BREW_TAMP_RATE * dt); b.active = true; }
        else if (b.tamp < 0.12) b.tamp = Math.max(0, b.tamp - dt * 2);
        if ((!h && b.tamp >= 0.12) || b.tamp >= 1) {
          b.qTamp = bandScore(b.tamp, CFG.BREW_TAMP_LO, CFG.BREW_TAMP_HI, CFG.BREW_TAMP_ZERO);
          if (b.tamp >= 1) b.needRel = true;
          sfx('tamp'); toast(b.qTamp > 0.9 ? 'いいタンプ！' : b.tamp < CFG.BREW_TAMP_LO ? 'タンプ弱め…' : 'タンプ強すぎ…', W / 2, 150, b.qTamp > 0.9 ? '#fff' : '#ffb0a0', 26, 1.0);
          setBrewStep('shot'); b.shot = 0;
        }
      } else if (b.step === 'shot') {
        b.flowing = true;
        b.shot += CFG.BREW_SHOT_RATE * (1.3 - 0.3 * b.qTamp) * dt;
        if ((b.edge && b.st > CFG.BREW_SHOT_LOCK) || b.shot >= CFG.BREW_SHOT_MAX) {
          b.qShot = clamp(1 - (Math.abs(b.shot - 1) - CFG.BREW_SHOT_OK) / (CFG.BREW_SHOT_ZERO - CFG.BREW_SHOT_OK), 0, 1);
          b.shotPeak = b.shot; b.flowing = false;
          toast(b.qShot > 0.9 ? 'ちょうどいい！' : b.shot < 1 ? '早すぎ…' : '出しすぎ…', W / 2, 150, b.qShot > 0.9 ? '#fff' : '#ffb0a0', 26, 1.0);
          sfx('clink');
          if (ty === 'latte') setBrewStep('milk'); else finishBrew();
        }
      } else if (b.step === 'milk') {
        if (h) { b.milkT += CFG.BREW_MILK_RATE * dt; b.steaming = true; b.active = true; }
        if ((!h && b.milkT > 35) || b.milkT >= 85) {
          var d = b.milkT < CFG.BREW_MILK_LO ? CFG.BREW_MILK_LO - b.milkT : b.milkT > CFG.BREW_MILK_HI ? b.milkT - CFG.BREW_MILK_HI : 0;
          b.qMilk = clamp(1 - Math.max(0, d - CFG.BREW_MILK_TOL) / CFG.BREW_MILK_ZERO, 0, 1);
          finishBrew();
        }
      }
    }
  }
  function turkRound(f) {
    var b = Br, q = f >= CFG.BREW_TURK_OK0 ? 1 : clamp(1 - (CFG.BREW_TURK_OK0 - f) / 0.55, 0.1, 1);
    b.scores.push(q); b.rnd++; b.bnr = rnd(-1, 1);
    toast(q > 0.9 ? 'ちょうどいい！' : '泡がまだ低い…', W / 2, 150, q > 0.9 ? '#fff' : '#ffb0a0', 26, 1.0);
    sfx('clink');
    if (b.rnd >= CFG.BREW_TURK_ROUNDS) finishBrew();
  }

  function finishBrew() {
    var b = Br, ty = b.type, W_ = CFG.BREW_WTS[ty], q = 0, i;
    if (ty === 'drip') {
      var qBloom = clamp(1 - b.bloomEarly * 0.3 - Math.max(0, b.bloomW - CFG.BREW_BLOOM_OK1) * 1.4 - Math.max(0, CFG.BREW_BLOOM_OK0 - b.bloomW) * 1.4, 0, 1);
      var tot = Math.max(1, b.pourT), qBed = clamp(1 - (b.aboveT * 1.0 + b.belowT * 0.5) / tot * 1.7 - b.overflows * 0.12, 0, 1);
      var qAmt = clamp(1 - (Math.abs(b.server - 1) - CFG.BREW_SERVER_OK) / (CFG.BREW_SERVER_ZERO - CFG.BREW_SERVER_OK), 0, 1);
      q = W_[0] * qBloom + W_[1] * qBed + W_[2] * qAmt;
      b.qs = { bloom: qBloom, bed: qBed, amount: qAmt };
      brewIssue('overflow', (1 - qBed) * W_[1] * 2 + b.overflows * 0.1); brewIssue('bloomEarly', b.bloomEarly * 0.3 * W_[0] * 2); brewIssue('bloomOver', (b.bloomW > CFG.BREW_BLOOM_OK1 ? 1 - qBloom : 0) * W_[0] * 2);
      brewIssue(b.server < 1 ? 'thin' : 'strong', (1 - qAmt) * W_[2] * 2);
    } else if (ty === 'press' || ty === 'cold') {
      var ps = pressSteps(ty);
      var qFill = clamp(1 - (Math.abs(b.water - 1) - CFG.BREW_FILL_OK) / (CFG.BREW_FILL_ZERO - CFG.BREW_FILL_OK), 0, 1);
      var ds = b.sStart < CFG.BREW_STEEP_W0 ? CFG.BREW_STEEP_W0 - b.sStart : b.sStart > CFG.BREW_STEEP_W1 ? b.sStart - CFG.BREW_STEEP_W1 : 0;
      var slow = clamp((b.steep - CFG.BREW_STEEP_W1 - 0.12) / 0.5, 0, 0.6);
      var qSteep = clamp(1 - ds / 0.4, 0, 1) * (1 - slow);
      var qPl = clamp((b.pBand / Math.max(0.1, b.pT) - 0.15) / 0.65, 0, 1) * clamp(1 - 0.2 * b.splashes, 0.3, 1);
      q = W_[0] * qFill + W_[1] * qSteep + W_[2] * qPl;
      b.qs = { fill: qFill, steep: qSteep, plunge: qPl };
      brewIssue(b.water < 1 ? 'strong' : 'thin', (1 - qFill) * W_[0] * 2);
      brewIssue(b.sStart < CFG.BREW_STEEP_W0 ? 'weak' : 'over', (b.sStart < CFG.BREW_STEEP_W0 ? (1 - qSteep) : (1 - qSteep) * 0.8) * W_[1] * 2);
      brewIssue('slow', slow * W_[1]); brewIssue('splash', b.splashes * 0.18 + (1 - qPl) * W_[2] * 0.5);
    } else if (ty === 'turkish') {
      for (i = 0; i < b.scores.length; i++) q += b.scores[i];
      q /= Math.max(1, b.scores.length);
      b.qs = { rounds: q };
      brewIssue('boil', b.boils * 0.3); brewIssue('boilEarly', q < 0.7 && b.boils === 0 ? 1 - q : 0);
    } else {
      q = ty === 'latte' ? W_[0] * b.qTamp + W_[1] * b.qShot + W_[2] * b.qMilk : W_[0] * b.qTamp + W_[1] * b.qShot;
      b.qs = { tamp: b.qTamp, shot: b.qShot, milk: b.qMilk };
      brewIssue('tamp', (1 - b.qTamp) * W_[0] * 2); brewIssue(b.shotPeak < 1 ? 'shotShort' : 'shotLong', (1 - b.qShot) * W_[1] * 2);
      if (ty === 'latte') brewIssue(b.milkT < CFG.BREW_MILK_LO ? 'milkCold' : 'milkHot', (1 - b.qMilk) * W_[2] * 2);
    }
    b.q = clamp(q, 0, 1);
    b.step = 'done'; b.st = 0; b.doneT = 0; b.active = false;
    if (b.q > 0.92) { toast('会心の一杯！', W / 2, 150, '#ffe38a', 34, 1.4); sfx('ok'); } else sfx('clink');
    Wk.expr = b.q > 0.8 ? 'happy' : 'normal'; Wk.exprT = 1.5;
  }

  // ---- ボット（淹れる）。skill が低いほど狙いがずれる ----
  function runBrewBot(dt) {
    var b = Br, sk = bot.skill == null ? 1 : bot.skill, n = 1 - sk, ty = b.type, ps;
    b.botHold = false; b.botV = 0;
    if (b.step === 'done' || b.st < (bot.react || 0) * (b.step === 'steep' ? 0.3 : 1)) return;   // react: 人間らしい反応の遅れ（秒）
    if (ty === 'drip') {
      if (b.step === 'bloom') {
        var tg = Math.max(0.78, 1 + b.bn * 0.45 * n);
        if (b.waiting) { if (b.bn2 < -0.3 && n > 0.2 && b.bloomT > 1.2 && b.bloomT < 1.4 && b.bloomEarly === 0) b.botHold = true; }
        else if (b.bloomW < tg) b.botHold = true;
      } else {
        var proj = b.server + CFG.BREW_SERVER_K * b.bed, stopAt = 0.985 + b.bn * 0.2 * n;
        var lo = CFG.BREW_BED_LO + 0.02 - n * 0.2 * (0.5 + 0.5 * b.bn2), hi = CFG.BREW_BED_HI - 0.04 + n * 0.3;
        if (b.bed < lo) b.bHold = true; else if (b.bed > hi) b.bHold = false;
        b.botHold = !!b.bHold && proj < stopAt;
        if (b.bed < 0.02 && proj < stopAt) b.botHold = true;
      }
    } else if (ty === 'press' || ty === 'cold') {
      ps = pressSteps(ty);
      if (b.step === 'fill') { if (b.water < Math.max(0.6, 1 + b.bn * 0.25 * n) - 0.02) b.botHold = true; }
      else if (b.step === 'steep') {
        var go = CFG.BREW_STEEP_W0 + 0.05 + (CFG.BREW_STEEP_W1 - CFG.BREW_STEEP_W0 - 0.1) * (0.5 + 0.5 * b.bn2) + b.bn * 0.35 * n;
        if (b.steep >= go) b.botV = (ps.lo + ps.hi) / 2;
      } else b.botV = (ps.lo + ps.hi) / 2 * (1 + n * 0.9 * Math.sin(b.st * 2.2 + b.bn * 3));
    } else if (ty === 'turkish') {
      var bn = b.bnr == null ? b.bn : b.bnr, goal = 0.92 + bn * 0.3 * n;
      if (b.boilFall) { if (b.foam < 0.15) b.boilFall = false; }
      else b.botHold = b.prevH ? b.foam < goal : b.foam < 0.12;
    } else {
      if (b.step === 'tamp') b.botHold = b.tamp < 0.73 + b.bn * 0.4 * n || b.tamp < 0.13;
      else if (b.step === 'shot') b.botHold = b.shot >= 1 + b.bn2 * 0.45 * n && b.st > CFG.BREW_SHOT_LOCK + 0.05;
      else if (b.step === 'milk') b.botHold = !b.needRel && b.milkT < 62.5 + b.bn * 14 * n;
    }
  }

  // 淹れるフェーズの絵・音の状態
  function brewArtState() {
    var b = Br, ty = b.type, s = { brew: ty, step: b.step, expression: expression(), dark: darkVis(), active: !!b.active };
    if (ty === 'drip') { s.kettleTilt = b.tilt; s.bed = b.bed; s.bloom = b.bloom; s.server = b.server; s.over = !!b.over; }
    else if (ty === 'press' || ty === 'cold') { s.water = b.water; s.steep = clamp(b.steep, 0, 1); s.plunger = b.plunger; s.splash = !!b.splash; }
    else if (ty === 'turkish') { s.foam = b.foam; s.round = Math.min(3, b.rnd); s.heating = !!b.heating; }
    else { s.tamp = b.tamp; s.shot = b.step === 'tamp' ? 0 : b.shot; s.flowing = !!b.flowing; s.milkTemp = clamp((b.milkT - 20) / 70, 0, 1); s.milkFoam = clamp((b.milkT - 35) / 35, 0, 1); s.steaming = !!b.steaming; }
    return s;
  }
  function brewAudioState() {
    var b = Br;
    if (!b) return null;
    var o = { pour: 0, bubble: 0, steam: 0, drip: 0, push: 0, foam: 0 };
    if (b.step === 'done') return o;
    if (b.type === 'drip') { o.pour = b.active ? 1 : 0; o.bubble = b.waiting ? 0.8 : 0; }
    else if (b.type === 'press' || b.type === 'cold') { o.pour = b.step === 'fill' && b.active ? 1 : 0; o.push = b.step === 'press' ? clamp(b.v * 2.5, 0, 1) : 0; }
    else if (b.type === 'turkish') { o.foam = b.heating ? clamp(b.foam, 0.1, 1.2) : 0; o.bubble = b.heating ? 0.5 : 0; }
    else { o.drip = b.flowing ? 1 : 0; o.steam = b.steaming ? 1 : 0; }
    return o;
  }

  // ---- 採点 ----
  // 任された項目だけを重みで正規化して合計する（任されていない工程は採点カードにも出ない）
  function evaluate() {
    var o = cu.order, w = Wk, tsk = P.def.tasks;
    var gd = Math.abs(set - o.target), tol = CFG.GRIND_TOL * (o.tolMul > 1 ? 1.2 : 1);
    var qGrind = gd <= tol ? 1 : clamp(1 - (gd - tol) / (CFG.GRIND_ZERO - tol), 0, 1);
    var ad = Math.abs(w.grams - o.grams), atol = gramTol() * o.tolMul;
    var qAmount = ad <= atol ? 1 : clamp(1 - (ad - atol) / CFG.GRAM_ZERO, 0, 1);
    var u = w.total > 0 ? w.band / w.total : 0.5;
    var qUniform = clamp((u - 0.15) / 0.75, 0, 1);
    var lidMul = 1 - 0.22 * U('lid');
    var qAroma = clamp(1 - w.peak * 0.6 * lidMul - w.overheats * 0.15 * lidMul, 0, 1);
    var used = cu.patMax === Infinity ? cu.pat / 70 : cu.pat / cu.patMax;
    var qSpeed = used < 0.4 ? 1 : clamp(1 - (used - 0.4) / 0.6 * 0.85, 0.15, 1);
    var parts = {}, keys = [], sum = 0, wsum = 0;
    function add(k, q, wt) { parts[k] = q; keys.push(k); sum += q * wt; wsum += wt; }
    if (tsk.dial) add('grind', qGrind, CFG.W_GRIND);
    if (tsk.measure) add('amount', qAmount, CFG.W_AMOUNT);
    if (tsk.grind) { add('uniform', qUniform, CFG.W_UNIFORM); add('aroma', qAroma, CFG.W_AROMA); }
    add('brew', Br ? Br.q : 0, CFG.BREW_W);
    add('speed', qSpeed, CFG.W_SPEED);
    var total = clamp(sum / wsum - (tsk.stones ? CFG.STONE_PENALTY * w.stoneHits : 0), 0, 1);
    var stars = total >= CFG.STARS[0] ? 5 : total >= CFG.STARS[1] ? 4 : total >= CFG.STARS[2] ? 3 : total >= CFG.STARS[3] ? 2 : 1;
    var perfect = w.stoneHits === 0 && (!tsk.dial || qGrind >= 0.95) && (!tsk.measure || qAmount >= 0.95) && (!tsk.grind || (qUniform >= 0.9 && qAroma >= 0.95)) && parts.brew >= 0.92 && qSpeed >= 0.9;
    var price = BREWS[o.brew].price * priceMul();
    var payMul = CFG.PAY_MUL[stars] * (cu.hurry ? 1.1 : 1) * (cu.teppei ? 0.35 : 1);
    var tipMul = CFG.TIP_MUL[stars] * (1 + 0.2 * U('beans')) * (cu.hurry ? 1.5 : 1) * (cu.teppei ? 2.5 : 1);
    var pay = Math.round(price * payMul / 10) * 10, tip = Math.round(price * tipMul / 10) * 10;
    var bonus = perfect ? Math.round(price * 0.35 / 10) * 10 : 0;
    // セリフ
    var line = '';
    var kl = LINES.starKind[cu.kind] && LINES.starKind[cu.kind][stars];
    line = pick(kl && Math.random() < 0.6 ? kl : LINES.star[stars]);
    var extra = '';
    var worst = null, wv = 2, k;
    for (k in parts) if (parts[k] < wv) { wv = parts[k]; worst = k; }
    if (stars <= 3) {
      if (tsk.stones && w.stoneHits > 0) extra = LINES.bad.stone;
      else if (wv < 0.75) extra = worst === 'amount' ? (w.grams < o.grams ? LINES.bad.amountLow : LINES.bad.amountHigh) : worst === 'brew' ? brewIssueLine() : LINES.bad[worst];
      else if (parts.brew < 0.85 && Br && Br.issues.length) extra = brewIssueLine();
    } else {
      var best = null, bv = -1;
      for (k in parts) if (parts[k] > bv) { bv = parts[k]; best = k; }
      if (perfect) extra = '完璧だ…！ これはチップを弾むしかない。';
      else if (bv >= 0.95) extra = best === 'brew' ? pick(LINES.brewGood) : LINES.good[best];
    }
    return { stars: stars, total: total, parts: parts, keys: keys, pay: pay, tip: tip, bonus: bonus, perfect: perfect, line: line + (extra ? '\n' + extra : ''),
             stoneHits: w.stoneHits, flicks: w.flicks, uniform: u, peak: w.peak, timeout: false, gramsOff: w.grams - o.grams, grindOff: set - o.target };
  }
  function brewIssueLine() {
    if (!Br || !Br.issues.length) return LINES.bad.brew;
    var top = Br.issues[0], i;
    for (i = 1; i < Br.issues.length; i++) if (Br.issues[i].sev > top.sev) top = Br.issues[i];
    return LINES.brewBad[top.k] || LINES.bad.brew;
  }

  function finishCustomer(res, timeout) {
    cu.result = res;
    if (!timeout) {   // 初めて出た仕事・淹れ方のヒントは、一度こなしたら出さない
      var sn = save.seen, tk = P.def.tasks;
      sn['h_b_' + cu.order.brew] = 1;
      if (tk.grind) sn.h_grind = 1; if (tk.measure) sn.h_measure = 1; if (tk.dial) sn.h_dial = 1; if (tk.stones) sn.h_stones = 1;
      doSave();
    }
    var tot = res.pay + res.tip + res.bonus + Wk.flicks * CFG.FLICK_BONUS;
    P.sales += tot; P.tips += res.tip + res.bonus + Wk.flicks * CFG.FLICK_BONUS;
    P.served.push({ kind: cu.kind, stars: timeout ? 0 : res.stars, total: tot, brew: cu.order.brew, timeout: !!timeout, used: cu.patMax === Infinity ? 0 : Math.min(1, cu.pat / cu.patMax) });
    if (res.perfect) P.perfect++;
    P.last = res; P.cardT = 0; P.lastTotal = tot;
    cu.mood = timeout ? 0 : (res.stars - 1) / 4;
    cu.t = 0;
  }

  // ---- 進行 ----
  function updatePlay(dt) {
    P.clock += dt;
    updateDark(dt);
    updateCrank(dt);
    updateBeans(dt);
    if (cu) { cu.t += dt; if (cu.lineT > 0 && cu.lineT < 90) { cu.lineT -= dt; } }
    if (Wk) { if (Wk.exprT > 0) Wk.exprT -= dt; Wk.idle += dt; }
    var ph = P.phase;
    if (ph === 'gap') {
      P.phaseT -= dt;
      if (P.phaseT <= 0) {
        if (P.idx + 1 < P.n) spawnCustomer();
        else { P.phase = 'closing'; P.phaseT = 2.0; toast('本日は閉店です', W / 2, 330, '#fff', 56, 2.0); sfx('bell'); }
      }
    } else if (ph === 'enter') {
      var f = clamp(1 - P.phaseT / CFG.ENTER_SEC, 0, 1);
      cu.x = lerp(-140, 190, easeOut(f));
      P.phaseT -= dt;
      if (P.phaseT <= 0) { cu.x = 190; cu.state = 'wait'; P.phase = 'order'; sayOrder(); if (P.idx === 0 && P.day === 1) { /* ヒントは別 */ } }
    } else if (ph === 'order' || ph === 'brew') {
      cu.state = 'wait';
      cu.pat += dt;
      if (cu.patMax !== Infinity) {
        var left = 1 - cu.pat / cu.patMax;
        cu.mood = clamp(0.2 + left * 0.8, 0, 1);
        if (left < 0.25 && !cu.warned) { cu.warned = true; toast('お客さんがそわそわしている…', W / 2, 150, '#ffb0a0', 24, 1.6); }
        if (cu.pat >= cu.patMax) { timeoutCustomer(); }
      }
      if (P.phase === 'order' && !P.def.tasks.grind) {      // 挽きは任されていない: 注文を読む間をおいて、すぐ淹れる
        Wk.auto += dt;
        if (Wk.auto >= CFG.AUTO_BEAT * (cu.tutorial ? 1.8 : 1)) { autoPrep(); startBrew(); }
      }
      if (P.phase === 'brew' && Br) {
        updateBrew(dt);
        if (Br.step === 'done' && Br.doneT >= CFG.DONE_SEC) {
          var res = evaluate();
          finishCustomer(res, false);
          P.phase = 'result'; P.phaseT = CFG.RESULT_AUTO; cu.state = 'drink';
          cu.line = res.line; cu.lineT = 99;
          S('setRhythm', 0); S('brewLoop', null);
          P.cardAnim = 0;
          Wk.expr = res.stars >= 5 ? 'proud' : res.stars >= 4 ? 'happy' : res.stars >= 3 ? 'normal' : 'sad'; Wk.exprT = 99;
        }
      }
    } else if (ph === 'result') {
      P.phaseT -= dt; P.cardT += dt;
      if (P.cardT > 0.9 && cu.state === 'drink') cu.state = cu.result.stars >= 3 ? 'happy' : 'angry';
      if (P.phaseT <= 0) leaveCustomer();
    } else if (ph === 'leave') {
      P.phaseT -= dt;
      var lf = clamp(1 - P.phaseT / CFG.LEAVE_SEC, 0, 1);
      cu.x = lerp(cu.leaveX0, -220, ease(lf));
      if (P.phaseT <= 0) { cu = null; Wk = null; P.phase = 'gap'; P.phaseT = CFG.GAP_SEC; }
    } else if (ph === 'closing') {
      P.phaseT -= dt;
      if (P.phaseT <= 0) endDay();
    }
    // 見た目用
    P.dayPhaseVis += ((P.idx + (cu && P.phase !== 'gap' ? 0.5 : 0)) / P.n - P.dayPhaseVis) * Math.min(1, dt * 1.5);
    updateFx(dt);
    if (shake > 0) shake = Math.max(0, shake - dt * 40);
    if (flash > 0) flash = Math.max(0, flash - dt * 2.5);
  }

  function timeoutCustomer() {
    var res = { stars: 1, total: 0, parts: { grind: 0, amount: 0, uniform: 0, aroma: 0, brew: 0, speed: 0 }, keys: [], pay: 0, tip: 0, bonus: 0, perfect: false, timeout: true,
                line: cu.kind === 'cat' ? pick(LINES.timeoutCat) : pick(LINES.timeout), stoneHits: Wk.stoneHits, flicks: Wk.flicks, uniform: 0 };
    finishCustomer(res, true);
    cu.state = 'angry'; cu.line = res.line; cu.lineT = 99;
    Wk.pouring = false; Wk.finished = true; Br = null; S('pour', 0); S('grind', 0, 0, 0.5, false); S('brewLoop', null);
    sfx('bad'); Wk.expr = 'sad'; Wk.exprT = 99; shake = 6;
    toast('時間切れ…', W / 2, 150, '#ff8a7a', 30, 1.5);
    P.phase = 'result'; P.phaseT = 3.0; P.cardT = 0; P.cardAnim = -1;
  }

  function leaveCustomer() {
    if (!cu) return;
    P.phase = 'leave'; P.phaseT = CFG.LEAVE_SEC; cu.state = 'leave'; cu.leaveX0 = cu.x; cu.lineT = 0; cu.line = '';
    Wk.exprT = 0.8; if (Wk.exprT > 0) Wk.expr = Wk.expr;
  }

  function endDay() {
    var n = P.served.length, ss = 0, i;
    for (i = 0; i < n; i++) ss += P.served[i].stars;
    var avg = n ? ss / n : 0;
    var rank = avg >= 4.5 ? 'S' : avg >= 3.7 ? 'A' : avg >= 2.8 ? 'B' : avg >= 1.8 ? 'C' : 'D';
    var newBest = P.sales > save.best.daySales;
    var wasFirstClear = P.day >= CFG.CLEAR_DAY && !save.cleared;
    dayRes = { day: P.day, def: P.def, served: P.served.slice(), avg: avg, rank: rank, sales: P.sales, tips: P.tips, flicks: P.flicks, stoneHits: P.stoneHits,
               perfect: P.perfect, newBest: newBest, firstClear: wasFirstClear, money0: save.money, t: 0 };
    save.money += P.sales;
    save.total.sales += P.sales; save.total.served += n; save.total.starsSum += ss; save.total.perfect += P.perfect;
    if (newBest) save.best.daySales = P.sales;
    save.best.maxDay = Math.max(save.best.maxDay, P.day);
    save.best.bestAvg = Math.max(save.best.bestAvg, avg);
    save.day = P.day + 1;
    if (wasFirstClear) save.cleared = true;
    save.seen.tutorial = 1;
    doSave();
    S('setRhythm', 0); S('grind', 0, 0, 0.5, false); S('pour', 0); S('sizzle', false);
    if (rank === 'S' || rank === 'A') S('fanfare');
    go('dayresult');
  }

  // ===================== 粒・表情・ヒント =====================
  function updateFx(dt) {
    var i, f;
    for (i = fx.length - 1; i >= 0; i--) {
      f = fx[i]; f.t += dt;
      if (f.t >= f.life) { fx.splice(i, 1); continue; }
      f.vy += (f.g || 0) * dt; f.x += f.vx * dt; f.y += f.vy * dt; if (f.vr) f.rot += f.vr * dt;
    }
    for (i = toasts.length - 1; i >= 0; i--) { toasts[i].t += dt; if (toasts[i].t > toasts[i].life) toasts.splice(i, 1); }
    // 挽いている粉
    if (crankActive() && Wk.started && K.spd > 0.3 && Math.random() < dt * 14 * K.spd) {
      var d = G.drawer;
      fx.push({ k: 'dust', x: d.x + d.w * rnd(0.3, 0.7), y: d.y + 4, vx: rnd(-20, 20), vy: rnd(40, 90), g: 300, life: 0.35, t: 0, size: rnd(2, 4) });
    }
  }

  function expression() {
    if (!Wk) return 'normal';
    if (Wk.exprT > 0) return Wk.expr;
    if (P && P.phase === 'brew' && Br) return Br.step === 'done' ? (Br.q > 0.8 ? 'proud' : 'normal') : (Br.splashT > 0 || Br.over || Br.boilT > 0) ? 'sweat' : Br.active ? 'focus' : 'normal';
    if (K.overheat || K.heat > 0.6) return 'sweat';
    if (crankActive() && K.spd > CFG.MIN_CRANK_SPD) return K.rhythm > 0.5 ? 'happy' : 'focus';
    if (Wk.idle > 16) return 'sleepy';
    return 'normal';
  }

  function brewHint() {
    var b = Br, ty = b.type, st = b.step, up = ty === 'cold';
    if (ty === 'drip') {
      if (st === 'bloom') return b.waiting ? { t: '② 粉がふくらむまで 3 秒、注がずにガマン！ ふくらんだら本注ぎへ', hl: 'brew' } : { t: '① 押している間ケトルからお湯が出る。まず蒸らし線まで少しだけ注いで、離そう（作業台を押しっぱなし / Space）', hl: 'brew' };
      return { t: '③ 湯面（茶色）を緑の帯に保って注ぐ。押す・離すをくり返して、サーバーを目標線ぴったりに。止めても湯は落ちる（▼が仕上がり）', hl: 'brew' };
    }
    if (ty === 'press' || ty === 'cold') {
      if (st === 'fill') return { t: '① 押している間' + (up ? '水' : 'お湯') + 'が入る。目標線で離そう（Space / 押しっぱなし）', hl: 'brew' };
      if (st === 'steep') return { t: '② しばらく浸す。緑の窓に入ったら、' + (up ? '上へドラッグ（↑ キー長押し）で袋を引き上げよう' : '下へドラッグ（↓ キー長押し）でプランジャーを押そう'), hl: 'brew' };
      return { t: '③ 一定の速さで、ゆっくり' + (up ? '引き上げる' : '押し下げる') + '。速すぎるとブシャッ！ 遅すぎると渋くなる', hl: 'brew' };
    }
    if (ty === 'turkish') return { t: '押している間、火にかかって泡が上がる。ふちを越える前に離そう（3 回）。吹きこぼれ注意！', hl: 'brew' };
    if (st === 'tamp') return { t: '① 押している間タンプの圧が上がる。緑の帯で離そう（Space / 押しっぱなし）', hl: 'brew' };
    if (st === 'shot') return { t: '② ショットが落ちている。目標の線あたりで、もう一度押して止めよう（クリック / Space）', hl: 'brew' };
    return { t: '③ 押している間ミルクが温まる。緑の帯（60〜65℃）で離そう', hl: 'brew' };
  }
  function currentHint() {
    if (!P || !Wk || !cu) return null;
    var sn = save.seen, tsk = P.def.tasks, o = cu.order;
    if (P.phase === 'brew') return Br && Br.step !== 'done' && !sn['h_b_' + Br.type] ? brewHint() : null;
    if (P.phase !== 'order' || Wk.finished) return null;
    if (!tsk.grind) return !sn['h_b_' + o.brew] ? { t: '注文を確かめよう。粉は用意してあるから、すぐ淹れるよ！', hl: null } : null;
    if (Wk.stones.length && !Wk.locked) return { t: '小石だ！ クリック／タップではじこう（挽く前に！ E キー）', hl: 'stone' };
    if (K.heat > 0.55 && P.day <= 3) return { t: '速すぎ！ 熱で香りが飛ぶよ。ゆっくり、緑の帯の速さで', hl: 'crank' };
    if (tsk.dial && !sn.h_dial && !Wk.locked && Math.abs(set - o.target) > CFG.GRIND_TOL && !Wk.started && Wk.grams < 1) return { t: '① ダイヤルを回して、目標の挽き目に合わせよう（ドラッグ / ホイール / A・D キー）', hl: 'dial' };
    if (tsk.measure && !sn.h_measure && !Wk.locked) {
      if (Wk.grams < 1) return { t: '② 豆袋を押している間、豆が落ちる。目標の ' + o.grams + 'g でぴたっと止めよう（Space キー）', hl: 'bag' };
      if (Math.abs(Wk.grams - o.grams) > gramTol() * o.tolMul && !Wk.started) return { t: Wk.grams > o.grams ? '多すぎ！ 「もどす」を押している間 豆が減る（X キー）' : '② 目標の ' + o.grams + 'g まで、あと少し！ 豆袋を押し続けよう', hl: 'bag' };
    }
    if (tsk.grind && !sn.h_grind) {
      if (!Wk.started) return { t: '③ ハンドルのまわりを、円を描くようにぐるぐるドラッグ！（←↓→↑ キーを順に押してもOK）', hl: 'crank' };
      return { t: '④ 緑の帯の速さをキープするとリズムに乗って、味が均一に。速すぎると熱で香りが飛ぶ！', hl: 'crank' };
    }
    return null;
  }

  // ===================== 画面遷移 =====================
  function go(s) { scene = s; sceneT = 0; fade = 1; btns = []; if (s !== 'play') { S('pour', 0); S('brewLoop', null); S('grind', 0, 0, 0.5, false); S('sizzle', false); } }

  // ===================== 入力 =====================
  var ptrs = {};
  function anyMode(m) { for (var k in ptrs) if (ptrs[k].mode === m) return true; return false; }
  function pointerPos(e) { var r = canvas.getBoundingClientRect(); return toLogical(e.clientX - r.left, e.clientY - r.top); }
  function inRect(p, r, pad) { pad = pad || 0; return p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad; }
  function barRectGrind() { return { x: 905, y: 88, w: 350, h: 26 }; }
  function scoopRect() { return { x: 1130, y: 144 + hudShift().a, w: 126, h: 30 }; }
  function hudShift() { var tk = P ? P.def.tasks : T0, a = tk.dial ? 0 : -84; return { a: a, c: a + (tk.measure ? 0 : -88) }; }

  function onDown(e) {
    S('init');
    var p = pointerPos(e);
    mouse.x = p.x; mouse.y = p.y;
    if (e.cancelable) e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 続行 */ }
    var ptr = { x: p.x, y: p.y, mode: 'none', lastA: 0, tickAcc: 0 };
    ptrs[e.pointerId] = ptr;
    // 右ボタン = 豆をもどす（ホッパー上）
    for (var i = btns.length - 1; i >= 0; i--) {
      var b = btns[i];
      if (!b.off && inRect(p, b)) { ptr.mode = 'ui'; sfx('click'); b.cb(); return; }
    }
    if (scene === 'play' && !paused && P) playDown(p, ptr, e);
    else if (scene === 'play' && paused) { /* 一時停止中 */ }
  }

  function playDown(p, ptr, e) {
    if (P.phase === 'result') { if (P.cardT > 0.6) leaveCustomer(); return; }
    if (P.phase === 'brew') { if (Br && Br.step !== 'done' && inBrewArea(p)) { ptr.mode = 'brew'; ptr.y0 = p.y; ptr.p0 = Br.plunger; } return; }
    if (P.phase !== 'order' || !Wk || Wk.finished) return;
    var tsk = P.def.tasks;
    if (!tsk.grind) return;
    Wk.idle = 0;
    var i, s;
    // 1. 小石
    for (i = Wk.stones.length - 1; i >= 0; i--) { s = Wk.stones[i]; if (Math.hypot(p.x - s.x, p.y - s.y) < 30) { flickStone(i); return; } }
    if (Wk.locked) { ptr.mode = 'crank'; startCrank(p, ptr); return; }
    // 右クリックでもどす
    if (e && e.button === 2) { if (tsk.measure) ptr.mode = 'scoop'; return; }
    // 2. 挽き目バー
    if (tsk.dial && inRect(p, barRectGrind(), 8)) { ptr.mode = 'bar'; setGrindFromBar(p); return; }
    if (tsk.measure && inRect(p, scoopRect(), 4)) { ptr.mode = 'scoop'; return; }
    // 3. 豆袋・ダイヤル
    if (tsk.measure && inRect(p, G.beanBag, 14)) { ptr.mode = 'bag'; return; }
    var dl = G.dial;
    if (tsk.dial && Math.hypot(p.x - dl.x, p.y - dl.y) < dl.r * 1.7) { ptr.mode = 'dial'; ptr.lastA = Math.atan2(p.y - dl.y, p.x - dl.x); return; }
    // 4. ハンドル
    var cp = G.crankPivot, d = Math.hypot(p.x - cp.x, p.y - cp.y);
    if (d <= G.crankRadius * CFG.CRANK_GRAB_MAX) { ptr.mode = 'crank'; startCrank(p, ptr); }
  }
  function startCrank(p, ptr) {
    var cp = G.crankPivot; ptr.lastA = Math.atan2(p.y - cp.y, p.x - cp.x); K.dragging = true;
  }
  function setGrindFromBar(p) {
    if (Wk && Wk.locked) return;
    var r = barRectGrind(), v = clamp((p.x - r.x) / r.w, 0, 1);
    changeSet(v);
  }
  function changeSet(v) {
    v = clamp(v, 0, 1);
    var a = Math.floor(set / 0.04), b = Math.floor(v / 0.04);
    if (a !== b) sfx('dial');
    set = v;
  }

  function onMove(e) {
    var p = pointerPos(e);
    mouse.x = p.x; mouse.y = p.y;
    var ptr = ptrs[e.pointerId];
    if (!ptr) { return; }
    var evs = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
    if (!evs.length) evs = [e];
    for (var i = 0; i < evs.length; i++) {
      var q = pointerPos(evs[i]);
      ptr.x = q.x; ptr.y = q.y;
      if (ptr.mode === 'crank') moveCrank(q, ptr);
      else if (ptr.mode === 'dial') moveDial(q, ptr);
      else if (ptr.mode === 'bar') setGrindFromBar(q);
    }
    if (ptr.mode !== 'none') { if (e.cancelable) e.preventDefault(); }
  }
  function moveCrank(q, ptr) {
    var cp = G.crankPivot, dx = q.x - cp.x, dy = q.y - cp.y;
    var a = Math.atan2(dy, dx), d = wrapPi(a - ptr.lastA);
    ptr.lastA = a;
    if (Math.hypot(dx, dy) < G.crankRadius * CFG.CRANK_DEAD_R) d = 0;
    if (Math.abs(d) > CFG.JUMP_MAX) d = 0;
    if (Wk) Wk.idle = 0;
    K.pending += d;
  }
  function moveDial(q, ptr) {
    if (!Wk || Wk.locked) return;
    var dl = G.dial, a = Math.atan2(q.y - dl.y, q.x - dl.x), d = wrapPi(a - ptr.lastA);
    ptr.lastA = a;
    if (Math.hypot(q.x - dl.x, q.y - dl.y) < dl.r * 0.2 || Math.abs(d) > 1.6) return;
    changeSet(set + d / CFG.DIAL_SWEEP);
  }
  function onUp(e) {
    var ptr = ptrs[e.pointerId];
    delete ptrs[e.pointerId];
    K.dragging = anyMode('crank');
    if (ptr && ptr.mode === 'bag' && Wk) Wk.pourHold = 0;
  }
  function onWheel(e) {
    if (scene !== 'play' || paused || !Wk || Wk.locked || !P || P.phase !== 'order' || !P.def.tasks.dial) return;
    e.preventDefault();
    S('init');
    changeSet(set - Math.sign(e.deltaY) * (e.shiftKey ? 0.005 : CFG.WHEEL_STEP));
  }

  function togglePause() {
    if (scene !== 'play' || !P) return;
    paused = !paused; K.dragging = false; ptrs = {};
    S('setPaused', paused);
    if (paused) { sfx('pause'); S('pour', 0); S('grind', 0, 0, 0.5, false); S('sizzle', false); }
    else sfx('click');
  }

  function onKey(e) {
    var k = e.key, low = k.length === 1 ? k.toLowerCase() : k;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    S('init');
    if (low === 'Escape' || low === 'p') {
      if (scene === 'play') { togglePause(); e.preventDefault(); return; }
      if (scene === 'howto') { howtoBack(); return; }
    }
    if (low === 'm') { toggleMute(); return; }
    if (low === 'q' && !e.repeat) { cycleQuality(); return; }
    if (low === 'f' && !e.repeat) { toggleFullscreen(); return; }
    var arrow = { ArrowRight: 0, ArrowDown: 1, ArrowLeft: 2, ArrowUp: 3 };
    if (k === ' ' || arrow[k] != null || k === 'Enter' || k === 'Tab') e.preventDefault();
    if (e.repeat && k !== 'a' && k !== 'd') { if (k === ' ' || arrow[k] != null) return; }
    if (scene === 'play') {
      if (paused) { if (k === 'Enter' || k === ' ') togglePause(); return; }
      if (P.phase === 'result' && (k === 'Enter' || k === ' ') && P.cardT > 0.6) { leaveCustomer(); return; }
      if (P.phase === 'brew' && Br) { keys[low] = true; keys[k] = true; return; }
      if (P.phase === 'order' && Wk && !Wk.finished && P.def.tasks.grind) {
        Wk.idle = 0;
        keys[low] = true; keys[k] = true;
        if (arrow[k] != null) {
          var idx = arrow[k];
          if (K.keyIdx < 0 || idx === (K.keyIdx + 1) % 4) keyBeat(1);
          else if (idx === (K.keyIdx + 3) % 4) keyBeat(-1);
          K.keyIdx = idx;
        }
        if (low === 'e') { if (Wk.stones.length) flickStone(0); }
      }
      return;
    }
    if (k === 'Enter' || k === ' ') { if (primaryCb) { sfx('click'); primaryCb(); } }
    if (scene === 'howto' && (low === 'Escape' || k === 'Backspace')) howtoBack();
  }
  // キーボードで回す: 1 打で 1/4 回転ぶんを「溜め」、打鍵の間隔から測ったテンポで連続的に回して消化する。
  // 溜まりすぎたら少し速く、減ったら少し遅く回して、打鍵に遅れず、かつ一定の速さになるようにする。
  function keyBeat(dir) {
    var gap = now - K.keyLast, fresh = dir !== K.keyDir || gap > CFG.KEY_GAP_MAX;
    K.keyLast = now;
    if (fresh) {
      K.keyDir = dir; K.keyRem = 0;
      K.keyRate = Math.max(Math.abs(K.spd), CFG.KEY_START_RPS) * TAU;
    } else if (gap > 0.03) {
      K.keyRate += (Math.min(CFG.KEY_STEP / gap, CFG.SPD_MAX * TAU) - K.keyRate) * 0.5;
    }
    K.keyRem = Math.min(3 * CFG.KEY_STEP, K.keyRem * dir + CFG.KEY_STEP) * dir;
  }
  function drainKeys(dt) {
    if (K.jam > 0 || K.overheat) { K.keyRem = 0; return; }
    var b = K.keyRem * K.keyDir;
    if (!(b > 0)) { if (now - K.keyLast > CFG.KEY_GAP_MAX) K.keyRem = 0; return; }
    var u = b / CFG.KEY_STEP, v = K.keyRate * clamp(1 - CFG.KEY_LEAD * 0.5 + CFG.KEY_LEAD * u, 0.6, 1.8);
    var m = Math.min(b, v * dt) * K.keyDir;
    K.keyRem -= m; K.pending += m; K.keyUntil = now + 1e-4;   // この 1 フレームだけ「回している」
  }
  function onKeyUp(e) {
    var k = e.key, low = k.length === 1 ? k.toLowerCase() : k;
    delete keys[low]; delete keys[k];
  }
  function toggleMute() { var m = S('toggleMute'); save.mute = !!m; doSave(); }
  function cycleQuality() { quality = (quality + 1) % QUALITY.length; save.quality = quality; save.qualityManual = true; doSave(); resize(); toast('画質: ' + QUALITY[quality].name, W / 2, 80, '#fff', 22, 1.2); }
  function toggleFullscreen() {
    try {
      var d = document;
      if (!d.fullscreenElement && !d.webkitFullscreenElement) { var el = d.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen || function () {}).call(el); }
      else (d.exitFullscreen || d.webkitExitFullscreen || function () {}).call(d);
    } catch (err) { /* 続行 */ }
  }
  function howtoBack() { go(howtoFrom); }

  // キー保持による連続操作（ダイヤル・ホッパー）
  function applyHeldKeys(dt) {
    if (!Wk || Wk.locked || P.phase !== 'order' || !P.def.tasks.dial) return;
    var dd = 0;
    if (keys.a || keys[','] || keys['['] ) dd -= 1;
    if (keys.d || keys['.'] || keys[']']) dd += 1;
    if (dd) changeSet(set + dd * CFG.KEY_DIAL_RATE * dt * (keys.Shift ? 0.25 : 1));
  }

  // ===================== デバッグ用ボット =====================
  // 人間らしい操作の代わり。skill 0..1。sim・スクリーンショット用
  function runBot(dt) {
    if (!bot) return;
    if (P && P.phase === 'brew' && Br) { runBrewBot(dt); return; }
    if (!P || P.phase !== 'order' || !Wk || Wk.finished || !P.def.tasks.grind) { bot.t = 0; if (Wk) Wk.botPour = false; K.dragging = anyMode('crank'); return; }
    var o = cu.order, sk = bot.skill == null ? 1 : bot.skill;
    bot.t += dt; Wk.botPour = false;
    if (bot.t < (bot.react || 0)) return;
    if (Wk.stones.length) { if (bot.t > 0.25) { flickStone(0); bot.t = 0; } return; }
    var tg = clamp(o.target + (bot.gOff || 0), 0, 1);
    if (!Wk.locked && Math.abs(set - tg) > 0.01) { changeSet(set + clamp(tg - set, -1, 1) * Math.min(1, dt * 4) + Math.sign(tg - set) * 0.002); return; }
    var wantG = o.grams + (bot.aOff || 0);
    if (!Wk.locked && Wk.grams < wantG - 0.3) { Wk.botPour = true; return; }
    var target = bot.speed || 1.3;
    var raw = target + Math.sin(bot.t * 1.7) * (1 - sk) * 1.2;
    K.dragging = true; K.keyUntil = now + 0.1;
    if (!K.overheat && K.jam <= 0) K.pending += raw * TAU * dt;
  }

  // ===================== 描画の道具 =====================
  function T(s, x, y, size, col, align, weight, stroke) {
    ctx.font = (weight || 'bold') + ' ' + size + 'px ' + FONT;
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    if (stroke) { ctx.lineWidth = stroke.w; ctx.strokeStyle = stroke.c; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); }
    ctx.fillStyle = col || C.ink; ctx.fillText(s, x, y);
  }
  function wrapText(str, maxW, size, weight) {
    ctx.font = (weight || 'bold') + ' ' + size + 'px ' + FONT;
    var out = [], paras = String(str).split('\n');
    for (var p = 0; p < paras.length; p++) {
      var line = '', s = paras[p];
      for (var i = 0; i < s.length; i++) {
        var test = line + s[i];
        if (ctx.measureText(test).width > maxW && line) { out.push(line); line = s[i]; } else line = test;
      }
      out.push(line);
    }
    return out;
  }
  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  // ぼかし影の代わり（shadowBlur は古い GPU で重い）。少し広げた薄い形と、ずらした形を重ねる
  function fakeShadow(x, y, w, h, r, dy, a) {
    ctx.fillStyle = 'rgba(30,15,5,' + (a * 0.35).toFixed(3) + ')'; rr(x - 2, y + dy - 1, w + 4, h + 4, r + 2); ctx.fill();
    ctx.fillStyle = 'rgba(30,15,5,' + (a * 0.6).toFixed(3) + ')'; rr(x, y + dy, w, h, r); ctx.fill();
  }
  function panel(x, y, w, h, fill, stroke, r) {
    fakeShadow(x, y, w, h, r == null ? 14 : r, 4, 0.35);
    rr(x, y, w, h, r == null ? 14 : r); ctx.fillStyle = fill || 'rgba(251,243,223,0.92)'; ctx.fill();
    if (stroke !== false) { rr(x, y, w, h, r == null ? 14 : r); ctx.lineWidth = 3; ctx.strokeStyle = stroke || C.woodDark; ctx.stroke(); }
  }
  function btn(id, label, x, y, w, h, cb, o) {
    o = o || {};
    var hov = !o.off && inRect(mouse, { x: x, y: y, w: w, h: h });
    if (hov) cursor = 'pointer';
    fakeShadow(x, y + (hov ? 1 : 0), w, h, h * 0.28, hov ? 2 : 4, 0.4);
    rr(x, y + (hov ? 1 : 0), w, h, h * 0.28);
    ctx.fillStyle = o.off ? '#9a8a78' : o.primary ? (hov ? '#f4c862' : C.gold) : (hov ? '#a77248' : C.wood);
    ctx.fill();
    rr(x, y + (hov ? 1 : 0), w, h, h * 0.28); ctx.lineWidth = 3; ctx.strokeStyle = C.woodDark; ctx.stroke();
    T(label, x + w / 2, y + h / 2 + (hov ? 1 : 0), o.size || Math.min(28, h * 0.46), o.primary ? C.ink : '#fff7e6', 'center');
    btns.push({ id: id, x: x, y: y, w: w, h: h, cb: cb, off: o.off });
    if (o.primary) primaryCb = cb;
  }
  function star(x, y, r, fill, stroke) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.lineWidth = 2.5; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.stroke(); }
  }
  function starRow(x, y, n, r, gap) {
    for (var i = 0; i < 5; i++) star(x + i * gap, y, r, i < n ? '#f4b92a' : 'rgba(90,60,40,0.25)', i < n ? '#a8741a' : null);
  }
  function muteBtn(x, y) {
    btn('mute', Aud.isMuted && Aud.isMuted() ? '音 OFF' : '音 ON', x, y, 84, 34, toggleMute, { size: 16 });
  }
  var RANK_COL = { S: '#e8a21c', A: '#d8552e', B: '#4a8a5a', C: '#4a6a9a', D: '#7a6a5a' };
  var hasTouch = false;

  // ===================== 営業中の描画 =====================
  function drawPlay(t) {
    var dark = darkVis();
    A('drawBackground', ctx, t, { dayPhase: clamp(P.dayPhaseVis * 1.1, 0, 1.3), day: Math.min(P.day, 7), dark: dark });
    if (cu) A('drawCustomer', ctx, t, { x: cu.x, y: cu.y, scale: cu.scale, kind: cu.kind, mood: cu.mood, state: cu.state, brew: handCup() ? cu.order.brew : undefined, pose: handCup() && cu.result && cu.result.stars >= 5 ? 'cheers' : undefined });
    if (P.phase === 'brew' && Br && art('drawBrew')) {
      A('drawBrew', ctx, t, brewArtState());
      drawBrewOverlay(t);
    } else {
      var prog = Wk && Wk.need > 0 ? Math.min(1, Wk.revs / Wk.need) : 0;
      var grams = Wk ? Wk.grams : 0;
      var st = {
        crankAngle: K.vis, crankSpeed: Math.max(0, K.spd), beansInHopper: Wk ? clamp(grams * (1 - prog) / CFG.GRAM_MAX * 1.15 + (grams > 0.4 && prog < 1 ? 0.03 : 0), 0, 1) : 0,
        groundsInDrawer: Wk ? clamp(prog * grams / CFG.GRAM_MAX * 1.6, 0, 1) : 0, grindSetting: set, heat: K.heat, rhythm: K.rhythm,
        cranking: crankActive() && K.spd > CFG.MIN_CRANK_SPD, expression: expression(), grams: grams, pouring: !!(Wk && Wk.pouring && Wk.grams < CFG.GRAM_MAX && P.phase === 'order')
      };
      A('drawStation', ctx, t, st);
      drawStationOverlay(t, dark);
    }
    if (cu && Wk && ((P.phase === 'brew' && Br && Br.step === 'done') || (P.phase === 'result' && handCup() === false && !cu.result.timeout))) {
      var fill = P.phase === 'brew' ? ease(Br.doneT / CFG.DONE_SEC) : 1, tb = G.table || { x: 345, y: 616 };
      if (fill > 0.05) A('drawCup', ctx, tb.x, tb.y, 1.2, cu.order.brew, fill, t);
    }
    drawFx(t);
    drawHud(t);
    drawTicket(t);
    drawBubble(t);
    drawHint(t);
    drawToasts();
    if (P.phase === 'result' && P.last) drawResultCard(t);
    if (flash > 0) { ctx.fillStyle = flashCol; ctx.globalAlpha = flash; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  }

  function handCup() { return !!(cu && P.phase === 'result' && !cu.result.timeout && (cu.state === 'drink' || cu.state === 'happy')); }
  function drawStationOverlay(t, dark) {
    var cp = G.crankPivot, cr = G.crankRadius, active = crankActive(), hint = currentHint(), hl = hint && hint.hl, i;
    if (active && Wk) {
      var a0 = (K.spd > 0.3 ? 0.18 : 0.5) + 0.35 * K.rhythm, hot = K.heat > 0.6;
      ctx.save();
      ctx.lineWidth = 3 + K.rhythm * 5;
      ctx.strokeStyle = hot ? 'rgba(255,90,50,' + (0.4 + 0.4 * K.heat) + ')' : K.rhythm > 0.15 ? 'rgba(255,225,120,' + (0.35 + 0.5 * K.rhythm) + ')' : 'rgba(255,247,230,' + a0 + ')';
      ctx.setLineDash(K.rhythm > 0.3 ? [] : [10, 10]); ctx.lineDashOffset = -t * 30;
      ctx.beginPath(); ctx.arc(cp.x, cp.y, cr, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      if (K.spd < 0.5 || hl === 'crank') {       // 時計回りの矢印
        var pulse = hl === 'crank' ? 0.55 + 0.45 * Math.sin(t * 6) : 0.55;
        for (i = 0; i < 3; i++) {
          var a = t * 1.8 + i * TAU / 3, px = cp.x + Math.cos(a) * cr, py = cp.y + Math.sin(a) * cr;
          ctx.save(); ctx.translate(px, py); ctx.rotate(a + Math.PI / 2); ctx.fillStyle = 'rgba(255,247,230,' + pulse + ')';
          ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 7); ctx.lineTo(-8, 7); ctx.closePath(); ctx.fill(); ctx.restore();
        }
      }
      ctx.restore();
      if (K.rhythm > 0.4) for (i = 0; i < 3; i++) { var sa = t * 3 + i * 2.1; A('drawSparkle', ctx, cp.x + Math.cos(sa) * cr * 1.1, cp.y + Math.sin(sa) * cr * 1.1, t + i, 9 + K.rhythm * 8); }
      if (hot) {
        for (i = 0; i < 4; i++) { var u = (t * 0.8 + i * 0.25) % 1; ctx.fillStyle = 'rgba(70,60,55,' + (0.4 * (1 - u)) + ')'; ctx.beginPath(); ctx.arc(cp.x + Math.sin(i * 3 + t) * 22, cp.y - 20 - u * 80, 8 + u * 16, 0, TAU); ctx.fill(); }
      }
      for (var id in ptrs) if (ptrs[id].mode === 'crank') { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(ptrs[id].x, ptrs[id].y, 16, 0, TAU); ctx.fill(); }
    }
    if (Wk && Wk.started && !Wk.finished && K.spd > 0.4) A('drawAroma', ctx, hopSurf().x, hopSurf().y - 8, t, clamp(0.4 + K.rhythm * 0.6 - K.heat * 0.4, 0.1, 1));
    if (active && hl === 'dial') pulseRing(G.dial.x, G.dial.y, G.dial.r * 1.5, t);
    if (active && hl === 'bag') pulseRect(G.beanBag, t);
    if (Wk) for (i = 0; i < Wk.stones.length; i++) {
      var s = Wk.stones[i], ph = 0.5 + 0.5 * Math.sin(t * 7 + i);
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 + 0.4 * ph + dark * 0.3) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.x, s.y, 22 + ph * 3, 0, TAU); ctx.stroke(); ctx.restore();
      A('drawStone', ctx, s.x, s.y, s.size * 1.3, s.rot);
    }
  }
  function drawBrewOverlay(t) {
    var b = Br, gm = brewGeom(b.type), f = gm.focus, hint = currentHint(), id;
    if (b.step !== 'done') {
      var ps = (b.type === 'press' || b.type === 'cold') ? pressSteps(b.type) : null;
      if (hint && hint.hl === 'brew' && !b.active && !b.waiting) pulseRing(f.x, f.y, f.r, t);
      if (ps && b.step === 'steep' && b.steep >= CFG.BREW_STEEP_W0 && b.plunger < 0.03) {   // ドラッグの向きを示す矢印
        var pu = 0.5 + 0.5 * Math.sin(t * 7), dy = ps.dir * (14 + pu * 14);
        ctx.save(); ctx.fillStyle = 'rgba(255,240,150,' + (0.55 + 0.4 * pu) + ')'; ctx.translate(f.x + f.r + 24, f.y + dy);
        ctx.beginPath(); ctx.moveTo(0, ps.dir * 20); ctx.lineTo(-18, -ps.dir * 10); ctx.lineTo(18, -ps.dir * 10); ctx.closePath(); ctx.fill(); ctx.restore();
      }
    } else if (b.q > 0.85) {
      for (var i = 0; i < 3; i++) A('drawSparkle', ctx, gm.out.x + Math.cos(t * 3 + i * 2.1) * 60, gm.out.y - 30 + Math.sin(t * 3 + i * 2.1) * 30, t + i, 12);
    }
    for (id in ptrs) if (ptrs[id].mode === 'brew') { ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(ptrs[id].x, ptrs[id].y, 18, 0, TAU); ctx.fill(); }
  }
  function pulseRing(x, y, r, t) { ctx.save(); ctx.strokeStyle = 'rgba(255,230,120,' + (0.5 + 0.4 * Math.sin(t * 6)) + ')'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, r + Math.sin(t * 6) * 3, 0, TAU); ctx.stroke(); ctx.restore(); }
  function pulseRect(r, t) { ctx.save(); ctx.strokeStyle = 'rgba(255,230,120,' + (0.5 + 0.4 * Math.sin(t * 6)) + ')'; ctx.lineWidth = 5; rr(r.x - 8, r.y - 8, r.w + 16, r.h + 16, 16); ctx.stroke(); ctx.restore(); }

  function drawFx(t) {
    for (var i = 0; i < fx.length; i++) {
      var f = fx[i], u = f.t / f.life;
      if (f.k === 'bean') A('drawBean', ctx, f.x, f.y, f.size, f.rot, f.roast);
      else if (f.k === 'stone') { ctx.globalAlpha = 1 - u * u; A('drawStone', ctx, f.x, f.y, f.size * 1.3, f.rot); ctx.globalAlpha = 1; }
      else if (f.k === 'dust') { ctx.globalAlpha = (1 - u) * 0.8; ctx.fillStyle = '#6b4a30'; ctx.beginPath(); ctx.arc(f.x, f.y, f.size, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
      else if (f.k === 'spark') { ctx.globalAlpha = 1 - u; A('drawSparkle', ctx, f.x, f.y, t + i, f.size); ctx.globalAlpha = 1; }
    }
  }
  function drawToasts() {
    for (var i = 0; i < toasts.length; i++) {
      var q = toasts[i], u = q.t / q.life, a = u < 0.1 ? u / 0.1 : u > 0.75 ? (1 - u) / 0.25 : 1;
      var pop = u < 0.12 ? 1 + (1 - u / 0.12) * 0.35 : 1;
      ctx.save(); ctx.globalAlpha = clamp(a, 0, 1); ctx.translate(q.x, q.y - u * 14); ctx.scale(pop, pop);
      T(q.text, 0, 0, q.size, q.color, 'center', 'bold', { w: 6, c: 'rgba(40,20,10,0.85)' });
      ctx.restore();
    }
  }

  // ---- 右パネル ----
  function bar(x, y, w, h, frac, col) {
    rr(x, y, w, h, h / 2); ctx.fillStyle = 'rgba(70,45,30,0.25)'; ctx.fill();
    if (frac > 0.002) { ctx.save(); rr(x, y, w, h, h / 2); ctx.clip(); ctx.fillStyle = col; ctx.fillRect(x, y, w * clamp(frac, 0, 1), h); ctx.restore(); }
    rr(x, y, w, h, h / 2); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(60,35,20,0.7)'; ctx.stroke();
  }
  function zone(x, y, w, h, fx0, fw) {
    ctx.fillStyle = 'rgba(80,200,90,0.4)'; ctx.fillRect(x + fx0 * w, y - 3, fw * w, h + 6);
    ctx.strokeStyle = '#2f8a3a'; ctx.lineWidth = 2; ctx.strokeRect(x + fx0 * w, y - 3, fw * w, h + 6);
  }
  function drawHud(t) {
    ctx.fillStyle = 'rgba(40,24,14,0.78)'; ctx.fillRect(0, 0, W, 50);
    T('第' + P.day + '日', 22, 26, 26, '#ffe9b8', 'left');
    T('「' + P.def.name + '」', 100, 27, 20, '#f6ecd6', 'left', 'normal');
    var n = P.n, i;
    for (i = 0; i < n; i++) {
      var x = 660 + i * 28 - (n - 1) * 14, srv = P.served[i];
      ctx.beginPath(); ctx.arc(x, 26, 9, 0, TAU);
      if (srv) { ctx.fillStyle = srv.timeout ? '#c06050' : srv.stars >= 4 ? '#f4b92a' : srv.stars >= 3 ? '#8ac06a' : '#9a9a9a'; ctx.fill(); }
      else if (i === P.idx) { ctx.fillStyle = 'rgba(255,255,255,' + (0.6 + 0.3 * Math.sin(t * 5)) + ')'; ctx.fill(); }
      else { ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2; ctx.stroke(); }
    }
    T(yen(P.sales), 1110, 26, 24, '#ffe9b8', 'right');
    btn('pause', 'Ⅱ', 1124, 8, 44, 34, togglePause, { size: 20 });
    muteBtn(1176, 8);

    if (!Wk || !cu || P.phase === 'enter') return;
    if (P.phase === 'brew' && Br) { drawBrewPanel(t); return; }
    var tsk = P.def.tasks;
    if (!tsk.dial && !tsk.measure && !tsk.grind) return;
    var o = cu.order, bd = band(), X = 905, w = 350, tol = gramTol() * o.tolMul, sh = hudShift(), dA = sh.a, dC = sh.c, g;
    var endY = tsk.grind ? 442 + dC : tsk.measure ? 238 + dA : 144;
    panel(X - 14, 62, w + 28, endY - 62, 'rgba(251,243,223,0.9)');
    if (tsk.dial) {   // 挽き目
      var inT = Math.abs(set - o.target) <= CFG.GRIND_TOL;
      T('挽き目', X, 76, 18, C.ink, 'left');
      T(Wk.locked ? '固定' : inT ? 'ぴったり！' : grindLabel(set), X + w, 76, 16, inT ? '#2f8a3a' : '#7a5a40', 'right');
      var br = barRectGrind(); g = ctx.createLinearGradient(br.x, 0, br.x + br.w, 0);
      g.addColorStop(0, '#3a2014'); g.addColorStop(0.5, '#8a5a32'); g.addColorStop(1, '#d8b47c');
      bar(br.x, br.y, br.w, br.h, 1, g);
      zone(br.x, br.y, br.w, br.h, o.target - CFG.GRIND_TOL, CFG.GRIND_TOL * 2);
      var nx = br.x + set * br.w;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(nx, br.y + br.h + 2); ctx.lineTo(nx - 9, br.y + br.h + 14); ctx.lineTo(nx + 9, br.y + br.h + 14); ctx.closePath(); ctx.fill(); ctx.stroke();
      T('極細', br.x, 128, 13, '#7a5a40', 'left', 'normal'); T('粗', br.x + br.w, 128, 13, '#7a5a40', 'right', 'normal');
    }
    if (tsk.measure) {   // 量
      var inA = Math.abs(Wk.grams - o.grams) <= tol;
      T('豆の量', X, 160 + dA, 18, C.ink, 'left');
      var sr = scoopRect(), hovS = anyMode('scoop');
      rr(sr.x, sr.y, sr.w, sr.h, 9); ctx.fillStyle = Wk.locked ? '#a9998a' : hovS ? '#c2603a' : '#a98260'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = C.woodDark; ctx.stroke();
      T('押して もどす', sr.x + sr.w / 2, sr.y + sr.h / 2, 14, '#fff7e6', 'center');
      var ar = { x: X, y: 186 + dA, w: w, h: 24 };
      bar(ar.x, ar.y, ar.w, ar.h, Wk.grams / CFG.GRAM_MAX, inA ? '#e0a830' : '#b9783a');
      zone(ar.x, ar.y, ar.w, ar.h, (o.grams - tol) / CFG.GRAM_MAX, tol * 2 / CFG.GRAM_MAX);
      T(Wk.grams.toFixed(1) + ' g', ar.x + 10, ar.y + ar.h / 2, 16, '#fff', 'left', 'bold', { w: 4, c: 'rgba(60,30,10,0.8)' });
      T('目標 ' + o.grams + ' g' + (inA ? '  ◎' : ''), X + w, 222 + dA, 15, inA ? '#2f8a3a' : '#7a5a40', 'right');
    }
    if (tsk.grind) {
      // ハンドル速さ（リズム帯）
      var sp = Math.max(0, K.spd), SM = 3.2, inB = sp >= bd.lo && sp <= bd.hi && crankActive();
      T('ハンドルの速さ', X, 248 + dC, 18, C.ink, 'left');
      T(inB ? 'リズム、いいね！' : sp > bd.hot ? '速すぎ！' : sp > 0.3 ? (sp < bd.lo ? 'もう少し速く' : 'ちょっと速い') : '回そう', X + w, 248 + dC, 16, inB ? '#2f8a3a' : sp > bd.hot ? '#c8452e' : '#7a5a40', 'right');
      var sx = X, sy = 260 + dC, sh2 = 26;
      bar(sx, sy, w, sh2, 0, '#000');
      ctx.save(); rr(sx, sy, w, sh2, sh2 / 2); ctx.clip();
      ctx.fillStyle = inB ? 'rgba(90,200,90,0.85)' : 'rgba(110,190,100,0.5)'; ctx.fillRect(sx + bd.lo / SM * w, sy, (bd.hi - bd.lo) / SM * w, sh2);
      ctx.fillStyle = 'rgba(210,70,50,0.35)'; ctx.fillRect(sx + bd.hot / SM * w, sy, w - bd.hot / SM * w, sh2);
      ctx.fillStyle = 'rgba(255,225,120,' + (0.5 * K.rhythm) + ')'; ctx.fillRect(sx, sy, sp / SM * w, sh2);
      ctx.restore();
      rr(sx, sy, w, sh2, sh2 / 2); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(60,35,20,0.7)'; ctx.stroke();
      var px = sx + clamp(sp / SM, 0, 1) * w;
      ctx.fillStyle = C.ink; ctx.fillRect(px - 2, sy - 4, 4, sh2 + 8);
      T(sp.toFixed(1) + ' 回転/秒', sx + w, 302 + dC, 13, '#7a5a40', 'right', 'normal');
      T('緑の帯が ちょうどいい速さ', sx, 302 + dC, 13, '#4a8a3a', 'left', 'normal');
      // 熱
      T('摩擦熱', X, 336 + dC, 18, C.ink, 'left');
      var hotC = ctx.createLinearGradient(X, 0, X + w, 0); hotC.addColorStop(0, '#7ac06a'); hotC.addColorStop(0.55, '#e8c030'); hotC.addColorStop(1, '#e0402a');
      bar(X, 348 + dC, w, 20, K.heat, K.overheat ? 'rgba(' + Math.round(200 + 55 * Math.sin(t * 20)) + ',60,40,1)' : hotC);
      if (K.heat > CFG.HEAT_WARN * 0.8 || K.overheat) T(K.overheat ? '冷めるまで回せない！' : '香りが飛ぶ！', X + w, 336 + dC, 15, '#c8452e', 'right');
      // 進み
      var pr = Wk.need > 0 ? Math.min(1, Wk.revs / Wk.need) : 0;
      T('挽きすすみ', X, 390 + dC, 18, C.ink, 'left');
      bar(X, 402 + dC, w, 20, pr, '#8a5a32');
      T(Math.floor(pr * 100) + '%', X + w, 390 + dC, 15, '#7a5a40', 'right');
    }
    if (!('ontouchstart' in root) && !hasTouch) {
      var hp = []; if (tsk.measure) hp.push('Space:豆'); if (tsk.dial) hp.push('A/D:ダイヤル'); if (tsk.grind) hp.push('←↓→↑:ハンドル'); if (tsk.stones) hp.push('E:小石'); hp.push('Esc:停止');
      T(hp.join('  '), X - 14, endY + 20, 13, 'rgba(255,247,230,0.9)', 'left', 'normal', { w: 4, c: 'rgba(40,20,10,0.8)' });
    }
  }

  // ---- 淹れるの右パネル ----
  // gauge: frac は 0..1 に正規化済み。zn=[始点,幅] 緑の帯、tick=目標線の位置、mark=予測などの印
  function gauge(y, label, right, rcol, frac, col, zn, tick, mark, zn2) {
    var X = 905, w = 350;
    T(label, X, y, 18, C.ink, 'left'); T(right || '', X + w, y, 15, rcol || '#7a5a40', 'right');
    bar(X, y + 12, w, 20, clamp(frac, 0, 1), col);
    if (zn2) { ctx.fillStyle = 'rgba(210,70,50,0.3)'; ctx.fillRect(X + zn2[0] * w, y + 12, zn2[1] * w, 20); }
    if (zn) zone(X, y + 12, w, 20, zn[0], zn[1]);
    if (tick != null) { ctx.fillStyle = '#c8452e'; ctx.fillRect(X + tick * w - 2, y + 6, 4, 32); }
    if (mark != null) { var mx = X + clamp(mark, 0, 1) * w; ctx.fillStyle = C.ink; ctx.beginPath(); ctx.moveTo(mx, y + 34); ctx.lineTo(mx - 7, y + 46); ctx.lineTo(mx + 7, y + 46); ctx.closePath(); ctx.fill(); }
  }
  function brewPrompt() {
    var b = Br, ty = b.type, st = b.step;
    if (st === 'done') return '完成！';
    if (ty === 'drip') return st === 'bloom' ? (b.waiting ? '蒸らし中… 注がずに待つ' : b.bloomW >= CFG.BREW_BLOOM_MIN ? '離して 蒸らそう' : '押している間 お湯が出る。蒸らし線まで') : '湯面を緑の帯に。サーバーを線ぴったりに';
    if (ty === 'press' || ty === 'cold') return st === 'fill' ? '押している間 ' + (ty === 'cold' ? '水' : 'お湯') + 'が入る。線で離す' : st === 'steep' ? (b.steep < CFG.BREW_STEEP_W0 ? 'じっくり浸す…' : (ty === 'cold' ? '今だ！ 上へドラッグ（↑）' : '今だ！ 下へドラッグ（↓）')) : '一定の速さで ' + (ty === 'cold' ? '引き上げる' : '押し下げる');
    if (ty === 'turkish') return '押している間 火にかける。ふちの前に離す';
    return st === 'tamp' ? '押している間 圧が上がる。緑で離す' : st === 'shot' ? '目標の線で 押して止める' : '押している間 温まる。緑で離す';
  }
  function drawBrewPanel(t) {
    var b = Br, ty = b.type, X = 905, w = 350, y = 134, rows = ty === 'turkish' || ty === 'espresso' ? 2 : 3, G_ = '#2f8a3a', R_ = '#c8452e';
    panel(X - 14, 62, w + 28, 134 + rows * 66 - 62 - 8, 'rgba(251,243,223,0.9)');
    T('淹れる ─ ' + BREWS[ty].name, X, 80, 22, C.ink, 'left');
    T(brewPrompt(), X, 106, 15, '#7a5a40', 'left', 'bold');
    var yb = '#b9783a', ps;
    if (ty === 'drip') {
      var okB = b.bloomW >= CFG.BREW_BLOOM_OK0 && b.bloomW <= CFG.BREW_BLOOM_OK1;
      gauge(y, '蒸らしのお湯', b.waiting ? '待って… ' + Math.max(0, CFG.BREW_BLOOM_WAIT - b.bloomT).toFixed(1) + ' 秒' : okB ? 'ちょうどいい' : b.bloomW > CFG.BREW_BLOOM_OK1 ? '入れすぎ' : '', okB ? G_ : R_, b.bloomW / 1.6, '#c89a5a', [CFG.BREW_BLOOM_OK0 / 1.6, (CFG.BREW_BLOOM_OK1 - CFG.BREW_BLOOM_OK0) / 1.6]);
      var inBand = b.bed >= CFG.BREW_BED_LO && b.bed <= CFG.BREW_BED_HI;
      gauge(y + 66, '湯面', b.step !== 'pour' ? '' : b.bed > CFG.BREW_BED_HI ? 'あふれそう！' : inBand ? 'いい感じ' : b.bed < CFG.BREW_BED_LO ? (b.active ? '' : 'もっと注ぐ') : '', b.bed > CFG.BREW_BED_HI ? R_ : G_, b.bed, b.bed > CFG.BREW_BED_HI ? '#d8603a' : '#8a5a32', [CFG.BREW_BED_LO, CFG.BREW_BED_HI - CFG.BREW_BED_LO]);
      var proj = b.server + CFG.BREW_SERVER_K * b.bed;
      gauge(y + 132, 'サーバー', '目標の線 ▼＝仕上がり予想', '#7a5a40', b.server / 1.25, '#4a2a18', [(1 - CFG.BREW_SERVER_OK) / 1.25, CFG.BREW_SERVER_OK * 2 / 1.25], 1 / 1.25, b.step === 'pour' ? proj / 1.25 : null);
    } else if (ty === 'press' || ty === 'cold') {
      ps = pressSteps(ty);
      gauge(y, ty === 'cold' ? '水の量' : 'お湯の量', b.step === 'fill' ? '' : (Math.abs(b.water - 1) <= CFG.BREW_FILL_OK ? 'ぴったり' : b.water < 1 ? '少なめ' : '多め'), G_, b.water / 1.5, ty === 'cold' ? '#8a6a4a' : '#6a9ac8', [(1 - CFG.BREW_FILL_OK) / 1.5, CFG.BREW_FILL_OK * 2 / 1.5], 1 / 1.5);
      var sv = b.step === 'press' ? b.sStart : b.steep, inW = sv >= CFG.BREW_STEEP_W0 && sv <= CFG.BREW_STEEP_W1;
      gauge(y + 66, '浸す（抽出）', b.step === 'fill' ? '' : inW ? '今！' : sv < CFG.BREW_STEEP_W0 ? 'まだ' : '長すぎ…', inW ? G_ : R_, Math.min(1.2, b.steep) / 1.2, 'rgb(' + Math.round(150 - 80 * clamp(b.steep, 0, 1)) + ',' + Math.round(110 - 60 * clamp(b.steep, 0, 1)) + ',70)', [CFG.BREW_STEEP_W0 / 1.2, (CFG.BREW_STEEP_W1 - CFG.BREW_STEEP_W0) / 1.2]);
      var okV = b.v >= ps.lo && b.v <= ps.hi;
      gauge(y + 132, ty === 'cold' ? '引き上げる速さ' : '押す速さ', b.step !== 'press' ? '' : okV ? 'ちょうどいい' : b.v > ps.hi ? '速い！' : '遅い', okV ? G_ : R_, b.v, okV ? '#7ac06a' : '#c8a060', [ps.lo, ps.hi - ps.lo], null, null, [ps.sp, 1 - ps.sp]);
    } else if (ty === 'turkish') {
      var okF = b.foam >= CFG.BREW_TURK_OK0 && b.foam <= 1;
      gauge(y, '泡', b.boilT > 0 ? '吹きこぼれ！' : okF ? '今！ 離して！' : b.heating ? '' : '', b.boilT > 0 || b.foam > 1 ? R_ : G_, b.foam / 1.3, b.foam > 1 ? '#e05a3a' : '#e8d4a8', [CFG.BREW_TURK_OK0 / 1.3, (1 - CFG.BREW_TURK_OK0) / 1.3], 1 / 1.3);
      T('火から上げた回数', X, y + 66, 18, C.ink, 'left'); T(Math.min(3, b.rnd) + ' / ' + CFG.BREW_TURK_ROUNDS, X + w, y + 66, 15, '#7a5a40', 'right');
      for (var i = 0; i < CFG.BREW_TURK_ROUNDS; i++) { ctx.beginPath(); ctx.arc(X + 14 + i * 38, y + 98, 13, 0, TAU); ctx.fillStyle = i < b.rnd ? C.gold : 'rgba(90,60,40,0.2)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = C.woodDark; ctx.stroke(); }
    } else {
      var okT = b.tamp >= CFG.BREW_TAMP_LO && b.tamp <= CFG.BREW_TAMP_HI;
      gauge(y, 'タンプの圧', b.step === 'tamp' ? (okT ? '今！ 離して！' : '') : (b.qTamp > 0.9 ? 'いいタンプ' : ''), G_, b.tamp, '#8a8a94', [CFG.BREW_TAMP_LO, CFG.BREW_TAMP_HI - CFG.BREW_TAMP_LO]);
      var okS = Math.abs(b.shot - 1) <= CFG.BREW_SHOT_OK;
      gauge(y + 66, 'ショット', b.step === 'shot' ? (okS ? '今！ 止めて！' : '') : '', G_, b.shot / 1.5, '#4a2410', [(1 - CFG.BREW_SHOT_OK) / 1.5, CFG.BREW_SHOT_OK * 2 / 1.5], 1 / 1.5);
      if (ty === 'latte') {
        var okM = b.milkT >= CFG.BREW_MILK_LO - CFG.BREW_MILK_TOL && b.milkT <= CFG.BREW_MILK_HI + CFG.BREW_MILK_TOL;
        gauge(y + 132, 'ミルクの温度', Math.round(b.milkT) + ' ℃', okM ? G_ : '#7a5a40', (b.milkT - 20) / 70, okM ? '#7ac06a' : '#e8c0a0', [(CFG.BREW_MILK_LO - CFG.BREW_MILK_TOL - 20) / 70, (CFG.BREW_MILK_HI - CFG.BREW_MILK_LO + 2 * CFG.BREW_MILK_TOL) / 70]);
      }
    }
    if (!('ontouchstart' in root) && !hasTouch) {
      var kt = ty === 'press' ? 'Space:注ぐ  ↓(長押し):押し下げ' : ty === 'cold' ? 'Space:注ぐ  ↑(長押し):引き上げ' : ty === 'drip' ? 'Space / 押しっぱなし:注ぐ' : ty === 'turkish' ? 'Space / 押しっぱなし:火にかける' : ty === 'latte' ? 'Space:タンプ・止める・スチーム' : 'Space:タンプ・止める';
      T(kt + '  Esc:停止', X - 14, 134 + rows * 66 + 12, 13, 'rgba(255,247,230,0.9)', 'left', 'normal', { w: 4, c: 'rgba(40,20,10,0.8)' });
    }
  }

  // ---- 注文票・ふきだし ----
  function ticketH() { var tk = P.def.tasks, n = (tk.dial ? 1 : 0) + (tk.measure ? 1 : 0); return n ? 116 + n * 28 : 140; }
  function drawTicket(t) {
    if (!cu || (P.phase === 'enter' && cu.x < 0)) return;
    var o = cu.order, b = BREWS[o.brew], tsk = P.def.tasks, x = 24, y = 62, w = 360, h = ticketH();
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(-0.012); ctx.translate(-w / 2, -h / 2);
    panel(0, 0, w, h, '#fbf3df', '#8a5a38', 8);
    ctx.fillStyle = 'rgba(200,69,46,0.9)'; ctx.fillRect(0, 0, w, 8);
    T('注文票  No.' + (P.idx + 1), 16, 28, 14, '#7a5a40', 'left', 'normal');
    if (cu.teppei) { ctx.save(); ctx.translate(w - 92, 30); ctx.rotate(0.12); T('哲平の無茶ぶり', 0, 0, 15, '#e8892c', 'center', 'bold', { w: 3, c: '#fff' }); ctx.restore(); }
    else if (cu.hurry) { ctx.save(); ctx.translate(w - 62, 30); ctx.rotate(0.12); T('急ぎ！', 0, 0, 22, '#e0482e', 'center', 'bold', { w: 3, c: '#fff' }); ctx.restore(); }
    T(b.name, 16, 62, 34, C.ink, 'left');
    var okG = Math.abs(set - o.target) <= CFG.GRIND_TOL, okA = Wk && Math.abs(Wk.grams - o.grams) <= gramTol() * o.tolMul, ry = 100;
    var ord = P.phase === 'order';
    if (tsk.dial) { T('挽き目', 16, ry, 18, '#7a5a40', 'left'); T(grindLabel(o.target), 86, ry, 24, C.ink, 'left'); if (okG && ord) T('✓', w - 24, ry, 24, '#2f8a3a', 'right'); ry += 28; }
    if (tsk.measure) { T('豆の量', 16, ry, 18, '#7a5a40', 'left'); T(o.grams + ' g', 86, ry, 24, C.ink, 'left'); if (okA && ord) T('✓', w - 24, ry, 24, '#2f8a3a', 'right'); ry += 28; }
    if (ry === 100) T(tsk.grind ? '豆は量ってあるよ。挽いて淹れよう' : '粉は用意ずみ。淹れるだけ！', 16, ry - 6, 17, '#4a8a3a', 'left');
    var py = h - 16;
    if (cu.patMax === Infinity) T('ゆっくりでOK（練習）', 16, py, 15, '#4a8a3a', 'left');
    else {
      var left = clamp(1 - cu.pat / cu.patMax, 0, 1), col = left > 0.5 ? '#6ab04a' : left > 0.25 ? '#e8b030' : '#e0482e';
      T('我慢', 16, py, 14, '#7a5a40', 'left');
      bar(56, py - 9, 288, 18, left, left < 0.25 && (P.phase === 'order' || P.phase === 'brew') ? 'rgba(' + Math.round(224 + 30 * Math.sin(t * 12)) + ',72,46,1)' : col);
    }
    ctx.restore();
  }
  function drawBubble(t) {
    if (!cu || !cu.line || cu.x < 20) return;
    var lines = wrapText(cu.line, 316, 19, 'bold'), lh = 26, h = lines.length * lh + 22, x = 24, y = 62 + ticketH() + 12, w = 360;
    fakeShadow(x, y, w, h, 16, 3, 0.3);
    rr(x, y, w, h, 16); ctx.fillStyle = '#fffaf0'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(cu.x - 30, y + h - 2); ctx.lineTo(cu.x + 10, y + h - 2); ctx.lineTo(cu.x - 10, y + h + 18); ctx.closePath(); ctx.fillStyle = '#fffaf0'; ctx.fill();
    rr(x, y, w, h, 16); ctx.lineWidth = 3; ctx.strokeStyle = C.woodDark; ctx.stroke();
    ctx.fillStyle = '#fffaf0'; ctx.fillRect(cu.x - 28, y + h - 4, 36, 6);
    for (var i = 0; i < lines.length; i++) T(lines[i], x + 20, y + 22 + i * lh, 19, C.ink, 'left');
  }
  function drawHint(t) {
    var h = currentHint();
    if (!h || paused) return;
    var lines = wrapText(h.t, 640, 20, 'bold'), bh = lines.length * 28 + 20, bw = 680, x = 300, y = 720 - bh - 14;
    ctx.save(); ctx.globalAlpha = 0.92; rr(x, y, bw, bh, 14); ctx.fillStyle = 'rgba(40,24,14,0.9)'; ctx.fill(); ctx.restore();
    for (var i = 0; i < lines.length; i++) T(lines[i], x + bw / 2, y + 24 + i * 28, 20, '#fff4d8', 'center');
  }

  // ---- 採点カード ----
  var PART_NAMES = [['grind', '挽き目'], ['amount', '豆の量'], ['uniform', '均一さ'], ['aroma', '香り'], ['brew', '淹れ'], ['speed', '速さ']];
  function drawResultCard(t) {
    var r = P.last, u = P.cardT, x = 400, y = 100, w = 470, nrow = r.keys ? r.keys.length : 5, h = r.timeout ? 150 : 250 + nrow * 44;
    var sc = ease(u / 0.25);
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(0.8 + 0.2 * sc, 0.8 + 0.2 * sc); ctx.globalAlpha = sc; ctx.translate(-w / 2, -h / 2);
    panel(0, 0, w, h, 'rgba(255,250,236,0.96)', C.woodDark, 18);
    if (r.timeout) {
      T('時間切れ…', w / 2, 52, 36, '#c8452e', 'center'); T('お客さんは帰ってしまった。代金なし。', w / 2, 100, 18, '#7a5a40', 'center', 'normal');
      ctx.restore(); return;
    }
    T('採点', 24, 30, 20, '#7a5a40', 'left');
    var i, n = r.stars;
    for (i = 0; i < 5; i++) {
      var so = clamp((u - 0.3 - i * 0.22) / 0.2, 0, 1), on = i < n;
      var sz = on ? 24 * (0.4 + 0.6 * easeOut(so) + (so > 0 && so < 1 ? 0.5 * Math.sin(so * Math.PI) : 0))   : 24;
      star(w / 2 - 100 + i * 50, 70, sz, on && so > 0 ? '#f4b92a' : 'rgba(90,60,40,0.25)', on && so > 0 ? '#a8741a' : null);
    }
    var ri = 0;
    for (i = 0; i < PART_NAMES.length; i++) {
      var key = PART_NAMES[i][0], v = r.parts[key];
      if (r.keys.indexOf(key) < 0) continue;
      var bt = clamp((u - 0.15 - ri * 0.1) / 0.45, 0, 1), yy = 130 + ri * 44; ri++;
      T(PART_NAMES[i][1], 28, yy, 20, C.ink, 'left');
      var col = v >= 0.9 ? '#e0a830' : v >= 0.6 ? '#7ab04a' : v >= 0.35 ? '#c88a40' : '#c8584a';
      bar(120, yy - 11, 270, 22, v * easeOut(bt), col);
      T(String(Math.round(v * 100 * easeOut(bt))), 438, yy, 20, C.ink, 'right');
    }
    var yy2 = 130 + nrow * 44 + 4;
    if (r.stoneHits > 0) T('小石を噛んだ ×' + r.stoneHits + '（減点）', 28, yy2, 17, '#c8452e', 'left');
    else if (r.flicks > 0) T('小石をはじいた ×' + r.flicks + '  +' + yen(r.flicks * CFG.FLICK_BONUS), 28, yy2, 17, '#4a8a3a', 'left');
    if (r.perfect) T('パーフェクト！ +' + yen(r.bonus), w - 28, yy2, 20, '#e0482e', 'right');
    ctx.fillStyle = 'rgba(90,60,40,0.3)'; ctx.fillRect(28, yy2 + 20, w - 56, 2);
    var tot = P.lastTotal || 0, ta = clamp((u - 1.0) / 0.4, 0, 1);
    ctx.globalAlpha = sc * ta;
    T('代金 ' + yen(r.pay) + '   チップ ' + yen(r.tip + r.bonus + r.flicks * CFG.FLICK_BONUS), 28, yy2 + 44, 19, C.ink, 'left');
    T('+' + yen(tot * ta), w - 28, yy2 + 44, 30, '#2f8a3a', 'right');
    ctx.globalAlpha = sc;
    if (u > 1.2) T('クリック / Space でつぎへ', w / 2, h - 22, 15, '#9a7a60', 'center', 'normal');
    ctx.restore();
  }

  // ===================== そのほかの画面 =====================
  function drawBgFor(t, day, ph) { A('drawBackground', ctx, t, { dayPhase: ph == null ? 0.2 : ph, day: Math.min(day || 1, 7), dark: 0 }); }
  var newConfirm = 0;
  function resetRun() {
    var keep = { best: save.best, seen: save.seen, mute: save.mute, quality: save.quality, qualityManual: save.qualityManual, cleared: save.cleared };
    save = defaultSave(); save.best = keep.best; save.seen = keep.seen; save.mute = keep.mute; save.quality = keep.quality; save.qualityManual = keep.qualityManual; save.cleared = keep.cleared;
    doSave();
  }
  function beginRun() { S('init'); sfx('start'); S('music', true); go('dayintro'); }

  function drawTitle(t) {
    A('drawTitle', ctx, t);
    var cx = W / 2;
    if (save.best.maxDay > 0) {
      T('ベスト 1日の売上 ' + yen(save.best.daySales) + '   到達 第' + save.best.maxDay + '日' + (save.cleared ? '   ★クリア済み' : ''), cx, 470, 18, '#fff4d8', 'center', 'bold', { w: 5, c: 'rgba(40,20,10,0.85)' });
    }
    if (save.day > 1) {
      btn('cont', 'つづきから（第' + save.day + '日）', cx - 190, 500, 380, 64, beginRun, { primary: true });
      btn('new', newConfirm > now ? 'ほんとうに はじめから？' : 'はじめから', cx - 190, 576, 250, 48, function () {
        if (newConfirm > now) { newConfirm = 0; resetRun(); beginRun(); } else newConfirm = now + 2.5;
      }, { size: 20 });
      btn('how', 'あそびかた', cx + 70, 576, 120, 48, function () { howtoFrom = 'title'; go('howto'); }, { size: 17 });
    } else {
      btn('start', 'はじめる', cx - 150, 500, 300, 68, beginRun, { primary: true });
      btn('how', 'あそびかた', cx - 90, 584, 180, 48, function () { howtoFrom = 'title'; go('howto'); }, { size: 20 });
    }
    muteBtn(W - 100, 14);
    btn('quality', '画質: ' + QUALITY[quality].name, W - 100, 56, 84, 30, cycleQuality, { size: 14 });
    T('Enter / Space ではじめる　・　音を出すには、クリックかキー入力を', cx, 696, 14, 'rgba(255,244,216,0.9)', 'center', 'normal', { w: 4, c: 'rgba(40,20,10,0.8)' });
  }

  function drawHowto(t) {
    drawBgFor(t, 1, 0.3);
    ctx.fillStyle = 'rgba(30,16,8,0.55)'; ctx.fillRect(0, 0, W, H);
    panel(90, 36, 1100, 648, 'rgba(251,243,223,0.97)');
    T('あそびかた', 130, 80, 36, C.ink, 'left');
    var rows = [
      ['お客さんの注文', '注文のメニューを淹れて出そう。お客さんは待っていると我慢ゲージが減る。挽く時間も淹れる時間も待ち時間のうち。'],
      ['淹れる（毎日）', '作業台のどこでも、押している間が「注ぐ・火にかける」（Space キーも）。ドリップは、少し注いで蒸らし → 湯面を緑の帯に保ち、サーバーを線ぴったりに。プレス・水出しは、浸したあと ↓／↑ かドラッグで一定の速さ。'],
      ['淹れ方いろいろ', 'エスプレッソはタンプを緑で離し、ショットを線で止める。ラテはミルクを 60〜65℃で離す。ターキッシュは泡がふちを越える前に火から上げる（3 回）。'],
      ['仕事は日ごとに増える', '最初の日は「淹れる」だけ。日が進むと、ミルを回す・豆を量る・挽き目ダイヤル・小石はじきを少しずつ任される。まだの仕事は自動で済んでいる。'],
      ['ダイヤルと豆', 'ダイヤルをぐるっとドラッグ（ホイール / A・D キー）。豆袋は押している間 豆が落ちる（Space キー）。多すぎたら「押して もどす」（X キー）。'],
      ['ハンドルを回す', '周りを時計回りに円を描くようにドラッグ（指でも）。キーボードは ← ↓ → ↑ を回す順に。緑の帯の速さだと味が均一に。速すぎると熱で香りが飛ぶ。'],
      ['小石に注意', '豆に混じる小石は、クリック／タップではじこう（E キー）。見逃すと「ガリッ」と噛んで減点。'],
      ['採点と強化', '挽き目・量・均一さ・香り・淹れ・速さで ★1〜5。お金で臼刃やハンドルを強化できる。7 日間がんばろう！']
    ];
    var y = 120;
    for (var i = 0; i < rows.length; i++) {
      T(rows[i][0], 130, y + 4, 20, '#a8501e', 'left');
      var ls = wrapText(rows[i][1], 820, 17, 'normal');
      for (var j = 0; j < ls.length; j++) T(ls[j], 330, y + j * 24, 17, C.ink, 'left', 'normal');
      y += Math.max(1, ls.length) * 24 + 14;
    }
    T('M: 音  /  P・Esc: 一時停止  /  Q: 画質  /  F: フルスクリーン', 130, 646, 16, '#7a5a40', 'left', 'normal');
    btn('back', 'もどる', 1000, 624, 170, 46, howtoBack, { primary: true });
  }

  function drawDayIntro(t) {
    var d = save.day, def = dayDef(d);
    drawBgFor(t, d, clamp((d - 1) / 7, 0, 1) * 0.6);
    ctx.fillStyle = 'rgba(30,16,8,0.45)'; ctx.fillRect(0, 0, W, H);
    var u = ease(sceneT / 0.5), y0 = 120 + (1 - u) * 40;
    ctx.save(); ctx.globalAlpha = u;
    panel(300, y0, 680, 460, 'rgba(251,243,223,0.97)');
    T('第 ' + d + ' 日', W / 2, y0 + 62, 60, '#a8501e', 'center');
    T('「' + def.name + '」', W / 2, y0 + 118, 30, C.ink, 'center');
    T('お客さん ' + def.n + ' 人', W / 2, y0 + 160, 20, '#7a5a40', 'center', 'normal');
    ctx.fillStyle = 'rgba(90,60,40,0.3)'; ctx.fillRect(340, y0 + 182, 600, 2);
    for (var i = 0; i < def.news.length; i++) {
      var ny = y0 + 224 + i * 62;
      ctx.fillStyle = i === 0 ? '#e0482e' : '#4a8a5a'; ctx.beginPath(); ctx.arc(356, ny, 17, 0, TAU); ctx.fill();
      T(i === 0 ? '新' : '!', 356, ny + 1, 18, '#fff', 'center');
      var ls = wrapText(def.news[i], 540, 21, 'bold');
      for (var j = 0; j < ls.length; j++) T(ls[j], 390, ny + (j - (ls.length - 1) / 2) * 26, 21, C.ink, 'left');
    }
    btn('open', '開店する', W / 2 - 130, y0 + 372, 260, 60, function () { sfx('start'); startDay(d); }, { primary: true });
    ctx.restore();
    btn('how2', 'あそびかた', 60, 650, 150, 44, function () { howtoFrom = 'dayintro'; go('howto'); }, { size: 17 });
    btn('title2', 'タイトルへ', 224, 650, 150, 44, function () { go('title'); S('music', false); }, { size: 17 });
    muteBtn(W - 100, 14);
  }

  function upCost(id) { var l = U(id); return l >= CFG.UP_MAX ? null : CFG.UP_COST[l]; }
  function buyUp(id) {
    var c = upCost(id);
    if (c == null) return;
    if (save.money < c) { shopMsg = 'お金が足りない…'; shopMsgT = 2; sfx('bad'); return; }
    save.money -= c; save.up[id]++; doSave(); sfx('coin'); sfx('ok');
    shopMsg = '強化した！'; shopMsgT = 2;
  }

  function drawDayResult(t) {
    var r = dayRes; if (!r) return;
    drawBgFor(t, r.day, 0.85);
    ctx.fillStyle = 'rgba(30,16,8,0.5)'; ctx.fillRect(0, 0, W, H);
    var u = ease(sceneT / 0.5);
    ctx.save(); ctx.globalAlpha = u;
    panel(40, 36, 560, 648, 'rgba(251,243,223,0.97)');
    T('第 ' + r.day + ' 日  おつかれさま！', 70, 80, 30, C.ink, 'left');
    var rk = r.rank, rc = RANK_COL[rk], rs = 1 + 0.25 * Math.max(0, 1 - sceneT * 3);
    ctx.save(); ctx.translate(520, 140); ctx.scale(rs, rs); ctx.rotate(-0.1);
    T(rk, 0, 0, 100, rc, 'center', 'bold', { w: 8, c: '#fff' }); ctx.restore();
    T('評価', 520, 200, 16, '#7a5a40', 'center', 'normal');
    var i;
    for (i = 0; i < r.served.length; i++) {
      var s = r.served[i], rowY = 136 + i * 36;
      T(BREWS[s.brew] ? BREWS[s.brew].name : '', 70, rowY, 17, C.ink, 'left', 'normal');
      if (s.timeout) T('時間切れ…', 250, rowY, 17, '#c8452e', 'left'); else starRow(236, rowY, s.stars, 11, 25);
      T(yen(s.total), 470, rowY, 18, C.ink, 'right');
    }
    var by = 136 + Math.max(r.served.length, 6) * 36 + 14;
    ctx.fillStyle = 'rgba(90,60,40,0.3)'; ctx.fillRect(66, by - 14, 470, 2);
    T('今日の売上', 70, by + 14, 22, C.ink, 'left'); T(yen(r.sales), 560, by + 14, 34, '#2f8a3a', 'right');
    T('うちチップ ' + yen(r.tips) + (r.flicks ? '　小石はじき ×' + r.flicks : '') + (r.perfect ? '　パーフェクト ×' + r.perfect : ''), 70, by + 52, 16, '#7a5a40', 'left', 'normal');
    T('平均 ★' + r.avg.toFixed(1) + (r.stoneHits ? '　ガリッ ×' + r.stoneHits : ''), 70, by + 80, 16, '#7a5a40', 'left', 'normal');
    if (r.newBest) T('1 日の売上 ベスト更新！', 70, by + 114, 20, '#e0482e', 'left');
    // 右: 強化
    panel(640, 36, 600, 578, 'rgba(251,243,223,0.97)');
    T('お店を強化する', 670, 80, 28, C.ink, 'left');
    T('所持金 ' + yen(save.money), 1210, 80, 26, '#a8501e', 'right');
    for (i = 0; i < UPGRADES.length; i++) {
      var up = UPGRADES[i], ry = 112 + i * 100, lv = U(up.id), cost = upCost(up.id);
      rr(660, ry, 560, 88, 12); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(90,60,40,0.4)'; ctx.stroke();
      T(up.name, 678, ry + 26, 22, C.ink, 'left');
      T(up.desc, 678, ry + 60, 15, '#7a5a40', 'left', 'normal');
      for (var p = 0; p < CFG.UP_MAX; p++) { ctx.beginPath(); ctx.arc(900 + p * 24, ry + 26, 8, 0, TAU); ctx.fillStyle = p < lv ? C.gold : 'rgba(90,60,40,0.2)'; ctx.fill(); ctx.strokeStyle = C.woodDark; ctx.lineWidth = 2; ctx.stroke(); }
      if (cost == null) T('MAX', 1196, ry + 44, 22, '#4a8a5a', 'right');
      else (function (id, c) { btn('up_' + id, yen(c), 1068, ry + 18, 132, 52, function () { buyUp(id); }, { size: 22, primary: save.money >= c }); })(up.id, cost);
    }
    if (shopMsgT > 0) { shopMsgT -= 0.016; T(shopMsg, 940, 592, 18, '#c8452e', 'center'); }
    ctx.restore();
    btn('next', r.firstClear ? 'つづきを見る' : 'つぎの日へ', 760, 630, 300, 58, function () {
      if (r.firstClear) { go('ending'); sfx('start'); S('fanfare'); } else { go('dayintro'); }
    }, { primary: true });
    btn('title3', 'タイトルへ', 1080, 636, 160, 46, function () { go('title'); }, { size: 17 });
    muteBtn(640, 646);
  }

  function drawEnding(t) {
    A('drawEnding', ctx, t);
    var u = ease(sceneT / 0.8), tot = save.total, avg = tot.served ? tot.starsSum / tot.served : 0;
    var title = avg >= 4.4 ? '名人（マスター）' : avg >= 3.7 ? '腕利きバリスタ' : avg >= 3 ? '一人前の店主' : '駆け出しの一柳';
    ctx.save(); ctx.globalAlpha = u;
    panel(310, 60, 660, 420, 'rgba(251,243,223,0.94)');
    T('7 日間の営業、おつかれさま！', W / 2, 114, 34, '#a8501e', 'center');
    T('喫茶「ミルやなぎ」は、すっかり町の人気店になった。', W / 2, 158, 19, C.ink, 'center', 'normal');
    T('総売上 ' + yen(tot.sales), W / 2, 212, 26, C.ink, 'center');
    T('お客さん ' + tot.served + ' 人　平均 ★' + avg.toFixed(2) + '　パーフェクト ' + tot.perfect + ' 杯', W / 2, 252, 19, '#7a5a40', 'center', 'normal');
    T('称号', W / 2, 312, 16, '#7a5a40', 'center', 'normal');
    T(title, W / 2, 354, 40, '#d8552e', 'center', 'bold', { w: 6, c: '#fff' });
    T('哲平「また来るわ。ツケで。」', W / 2, 422, 20, C.ink, 'center', 'normal');
    ctx.restore();
    btn('endless', 'つづけて営業する（エンドレス）', W / 2 - 230, 520, 460, 62, function () { go('dayintro'); }, { primary: true });
    btn('title4', 'タイトルへ', W / 2 - 90, 600, 180, 46, function () { go('title'); S('music', false); }, { size: 18 });
    muteBtn(W - 100, 14);
  }

  function drawPause(t) {
    ctx.fillStyle = 'rgba(20,10,4,0.62)'; ctx.fillRect(0, 0, W, H);
    panel(440, 150, 400, 420, 'rgba(251,243,223,0.97)');
    T('一時停止', W / 2, 205, 38, C.ink, 'center');
    btn('resume', 'つづける', W / 2 - 140, 250, 280, 58, togglePause, { primary: true });
    btn('howp', 'あそびかた', W / 2 - 140, 322, 280, 50, function () { howtoFrom = 'play'; go('howto'); }, { size: 22 });
    btn('quitp', 'タイトルへ（その日は最初から）', W / 2 - 140, 386, 280, 50, function () { paused = false; S('setPaused', false); S('music', false); go('title'); }, { size: 16 });
    muteBtn(W / 2 - 100, 456); btn('qp', '画質: ' + QUALITY[quality].name, W / 2 + 0, 456, 100, 34, cycleQuality, { size: 15 });
    T('Esc / P で再開', W / 2, 530, 16, '#7a5a40', 'center', 'normal');
  }

  // ===================== メインループ =====================
  var last = 0;
  function updateAudioFrame() {
    var sp = Math.max(0, K.spd), on = crankActive() && sp > 0.12 && Wk && Wk.grams > 0.5 && !K.overheat && K.jam <= 0;
    S('grind', sp, K.heat, set, on); S('sizzle', K.overheat || K.heat > 0.85); S('setRhythm', K.rhythm);
  }
  function resultSfx() {
    var r = P.last, u = P.cardT;
    if (P.sfxFor !== P.idx) { P.sfxFor = P.idx; P.sfxN = 0; P.sfxJ = false; }
    while (P.sfxN < r.stars && u > 0.3 + P.sfxN * 0.22) { S('play', 'star', P.sfxN); P.sfxN++; }
    if (!P.sfxJ && u > 0.3 + r.stars * 0.22 + 0.05) { P.sfxJ = true; S('jingle', r.stars); if (r.stars >= 3) sfx('coin'); }
  }
  function step(dt) {
    if (!(dt > 0)) return;
    sceneT += dt; fade = Math.max(0, fade - dt * 2.4);
    if (scene === 'play' && !paused && P) {
      runBot(dt);
      if (Wk) {
        var msr = P.def.tasks.measure && P.phase === 'order';
        Wk.pouring = msr && !!(anyMode('bag') || keys[' '] || Wk.botPour);
        Wk.scooping = msr && !!(anyMode('scoop') || keys.x) && !Wk.pouring;
      }
      drainKeys(dt);
      applyHeldKeys(dt);
      updatePlay(dt);
      if (P.phase === 'result' && P.last && !P.last.timeout) resultSfx();
      if (P.phase === 'result' || P.phase === 'brew') { S('grind', 0, 0, 0.5, false); S('sizzle', false); S('pour', 0); S('brewLoop', P.phase === 'brew' ? brewAudioState() : null); } else updateAudioFrame();
    } else if (scene !== 'play') {
      for (var i = toasts.length - 1; i >= 0; i--) { toasts[i].t += dt; if (toasts[i].t > toasts[i].life) toasts.splice(i, 1); }
    }
  }

  function render(t) {
    cursor = '';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1b110a'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(DPR * vscale, 0, 0, DPR * vscale, offX * DPR, offY * DPR);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    btns = []; primaryCb = null;
    if (shake > 0 && scene === 'play') ctx.translate(rnd(-shake, shake) * 0.5, rnd(-shake, shake) * 0.5);
    ctx.lineJoin = 'round';
    if (scene === 'title') drawTitle(t);
    else if (scene === 'howto') drawHowto(t);
    else if (scene === 'dayintro') drawDayIntro(t);
    else if (scene === 'play') { drawPlay(t); if (paused) drawPause(t); }
    else if (scene === 'dayresult') drawDayResult(t);
    else if (scene === 'ending') drawEnding(t);
    if (scene !== 'play') drawToasts();
    if (fade > 0) { ctx.fillStyle = 'rgba(20,10,4,' + clamp(fade, 0, 1) + ')'; ctx.fillRect(0, 0, W, H); }
    if (cssH > cssW * 1.05) T('横向きにすると大きく遊べます', W / 2, 74, 16, '#fff', 'center', 'bold', { w: 4, c: 'rgba(0,0,0,0.7)' });
    ctx.restore();
    var c = cursor;
    if (!c && scene === 'play' && !paused && Wk && crankActive()) {
      var cp = G.crankPivot, d = Math.hypot(mouse.x - cp.x, mouse.y - cp.y);
      if (K.dragging) c = 'grabbing'; else if (d <= G.crankRadius * CFG.CRANK_GRAB_MAX) c = 'grab';
      if (!Wk.locked && (inRect(mouse, G.beanBag, 14) || Math.hypot(mouse.x - G.dial.x, mouse.y - G.dial.y) < G.dial.r * 1.7)) c = 'pointer';
    }
    canvas.className = c;
  }

  // 重い PC 向け: 遊んでいる間の fps が続けて低ければ、画質を 1 段ずつ自動で下げる（手で画質を選んだら以後はしない）
  var AQ = { n: 0, sum: 0, slow: 0 };
  function autoQuality(raw) {
    if (save.qualityManual || quality >= QUALITY.length - 1 || paused || (scene !== 'play' && scene !== 'title')) { AQ.n = AQ.sum = 0; return; }
    AQ.n++; AQ.sum += Math.min(raw, 0.1);
    if (AQ.sum < 3) return;
    var fps = AQ.n / AQ.sum;
    AQ.n = AQ.sum = 0;
    AQ.slow = fps < CFG.AUTO_Q_FPS ? AQ.slow + 1 : 0;
    if (AQ.slow < 2) return;
    AQ.slow = 0;
    quality++; save.quality = quality; doSave(); resize();
    toast('重いので画質を「' + QUALITY[quality].name + '」にしました（Q で変更）', W / 2, 80, '#fff', 20, 2.4);
  }
  function frame(ts) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = 0; return; }
    if (!last) last = ts;
    var raw = (ts - last) / 1000, rdt = Math.min(CFG.DT_MAX, raw); last = ts;
    now += rdt;
    autoQuality(raw);
    try {
      step(rdt * timeScale);
      render(now);
    } catch (err) { if (!frame.err) { frame.err = 1; console.error('MiruGame frame error', err); } }
  }

  // ===================== 起動 =====================
  function init() {
    resize();
    A('init');
    G = geo();
    S('setMuted', save.mute);
    root.addEventListener('resize', function () { resize(); G = geo(); });
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    canvas.addEventListener('wheel', onWheel, { passive: false });
    root.addEventListener('keydown', onKey);
    root.addEventListener('keyup', onKeyUp);
    root.addEventListener('touchstart', function () { hasTouch = true; }, { passive: true });
    root.addEventListener('blur', function () { keys = {}; });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (scene === 'play' && !paused && P) togglePause(); S('suspend'); }
      else S('resume');
    });
    canvas.setAttribute('tabindex', '0');
    requestAnimationFrame(frame);
  }

  // ===================== デバッグ =====================
  function stateSnapshot() {
    return { scene: scene, paused: paused, day: P && P.day, phase: P && P.phase, idx: P && P.idx, set: set,
      crank: { angle: K.vis, spd: K.spd, rhythm: K.rhythm, heat: K.heat, overheat: K.overheat },
      customer: cu && { kind: cu.kind, order: cu.order, pat: cu.pat, patMax: cu.patMax, state: cu.state },
      work: Wk && { grams: Wk.grams, revs: Wk.revs, need: Wk.need, locked: Wk.locked, stones: Wk.stones.length, band: Wk.band, total: Wk.total, peak: Wk.peak },
      brew: Br && { type: Br.type, step: Br.step, q: Br.q, qs: Br.qs, issues: Br.issues, bloomW: Br.bloomW, bloomT: Br.bloomT, bed: Br.bed, server: Br.server, v: Br.v, held: Br.held, water: Br.water, steep: Br.steep, plunger: Br.plunger, tamp: Br.tamp, shot: Br.shot, milkT: Br.milkT, foam: Br.foam, rnd: Br.rnd },
      last: P && P.last, sales: P && P.sales, served: P && P.served, save: save };
  }
  var debug = {
    state: stateSnapshot,
    go: function (s) { go(s); },
    skipTo: function (d) { save.day = clamp(d | 0, 1, 999); doSave(); go('dayintro'); },   // d 日目の導入画面へ
    start: function (d) { if (d) save.day = d; startDay(save.day); },                      // d 日目をすぐ開始
    spawn: function (kind) { if (!P) startDay(save.day); if (cu) return; if (kind && P.idx + 1 < P.n) P.specs[P.idx + 1].kind = kind; P.phase = 'gap'; P.phaseT = 0; },
    teppei: function () { if (!P) startDay(save.day); if (cu || P.idx + 1 >= P.n) return; var sp = P.specs[P.idx + 1]; sp.teppei = true; sp.hurry = false; if (hasKind('teppei')) sp.kind = 'teppei'; P.phase = 'gap'; P.phaseT = 0; },
    toBrew: function () { if (P && P.phase === 'order' && cu && Wk && !Wk.finished) { autoPrep(); startBrew(); } },   // 挽きを飛ばして淹れるへ（検証用）
    setBrew: function (ty) { if (P) P.specs.forEach(function (sp) { sp.brew = ty; }); },   // これから来る客の注文を全部 ty にする（検証用）
    money: function (n) { save.money = n; doSave(); },
    stone: function () { if (Wk) addStone(); },
    heat: function (v) { K.heat = clamp(v, 0, 1); },
    dark: function (v) { if (P) { P.darkWant = v; P.dark = v; } },
    scale: function (s) { timeScale = s; },
    bot: function (o) { bot = o === false ? null : (o || {}); if (bot) bot.t = 0; else if (Br) { Br.botHold = false; Br.botV = 0; } return !!bot; },
    sim: function (sec, dt) { dt = dt || 1 / 60; var n = Math.round(sec / dt); for (var i = 0; i < n; i++) { now += dt; step(dt); } },   // 実時間なしで進める
    reset: function () { save = defaultSave(); doSave(); go('title'); },
    quality: function (q) { quality = clamp(q | 0, 0, 2); save.quality = quality; doSave(); resize(); },
    dayRes: function () { return dayRes; },
    cfg: CFG, brews: BREWS, days: DAYS, toast: toast
  };

  root.MiruGame = { debug: debug, state: stateSnapshot, cfg: CFG };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window);
