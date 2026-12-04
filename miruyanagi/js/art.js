/* ミルやなぎ — 絵（window.MiruArt）
   Canvas2D の手続き描画のみ。画像・外部フォント・fetch・ES modules なし（file:// ダブルクリック起動のため）。
   すべて論理 1280×720 座標で描く。各関数は ctx の状態を save/restore で元に戻す。
   画風は「いちやなぎ一閃」に合わせる: 和紙・墨・朱・金・柳・藍、太い墨の輪郭、点の目に白い光、朱の頬。 */
(function () {
  'use strict';

  var TAU = Math.PI * 2, PI = Math.PI;
  var W = 1280, H = 720;
  var FONT_BRUSH = '"Yuji Boku","Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif CJK JP","Noto Serif JP","MS PMincho",serif';
  var FONT_SANS = '"Hiragino Maru Gothic ProN","Hiragino Kaku Gothic ProN","Yu Gothic","YuGothic","Noto Sans CJK JP","Noto Sans JP","Meiryo",sans-serif';

  // ---------------------------------------------------------------- 色
  var P = {
    // いちやなぎ一閃と共通
    washi: '#f2ead8', sumi: '#1a1612', shu: '#d7381f', gold: '#c9a227', yanagi: '#5b7f3a', ai: '#2b3a5c',
    // 喫茶
    skin: '#f3d6ad', cream: '#f6eedd', paper: '#fbf3df', plaster: '#ecdfc4',
    wood: '#7a4e2d', woodDark: '#4a2f1c', woodLight: '#b07c4a', counter: '#8a5530',
    iron: '#2e2c30', ironLight: '#5d5a60', brass: '#c9a227', brassDark: '#8a6a1a',
    coffee: '#3d2314', coffeeLight: '#7b4a28', crema: '#c8925a', milk: '#f4ead8',
    bean: '#5a3320', beanLight: '#b98a55', beanDark: '#2f1a10', stone: '#8f9094',
    lamp: '#ffd98a', night: '#0b0d1a', amber: '#ffb347',
    // UI 向け（game.js が拾う名前）
    ink: '#1a1612', red: '#d7381f', green: '#5b7f3a', shadow: 'rgba(26,22,18,0.35)'
  };
  var SUMI = P.sumi, SKIN = P.skin;

  // ---------------------------------------------------------------- 小道具
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function sm(k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }
  function easeOut(k) { k = 1 - clamp(k, 0, 1); return 1 - k * k * k; }
  function hash(n) { var s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); }
  function mulberry(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  var rgbCache = {};
  function toRgb(c) {
    var v = rgbCache[c]; if (v) return v;
    var h = String(c).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    v = [parseInt(h.substr(0, 2), 16) || 0, parseInt(h.substr(2, 2), 16) || 0, parseInt(h.substr(4, 2), 16) || 0];
    rgbCache[c] = v; return v;
  }
  function hex(r, g, b) {
    r = clamp(Math.round(r), 0, 255); g = clamp(Math.round(g), 0, 255); b = clamp(Math.round(b), 0, 255);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  function mix(a, b, k) { var A = toRgb(a), B = toRgb(b); return hex(lerp(A[0], B[0], k), lerp(A[1], B[1], k), lerp(A[2], B[2], k)); }
  function rgba(c, a) { var A = toRgb(c); return 'rgba(' + A[0] + ',' + A[1] + ',' + A[2] + ',' + clamp(a, 0, 1).toFixed(3) + ')'; }
  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  // ctx に掛かっている拡大率（devicePixelRatio × 画面拡縮）。キャッシュの解像度合わせに使う
  function devScale(ctx) {
    if (ctx && ctx.getTransform) {
      try { var m = ctx.getTransform(); var s = Math.sqrt(m.a * m.a + m.b * m.b); if (s > 0 && isFinite(s)) return s; } catch (e) { /* 古いブラウザ */ }
    }
    return 1;
  }
  function rrect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function inkFill(ctx, fill, lw, stroke) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (lw) { ctx.strokeStyle = stroke || SUMI; ctx.lineWidth = lw; ctx.stroke(); }
  }
  function line(ctx, x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.01, r), 0, TAU); }
  // 墨の縁取りつきの太い線（手足など）。pts = [x0,y0,x1,y1,...]
  function limb(ctx, pts, wOut, wIn, color) {
    ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = SUMI; ctx.lineWidth = wOut; ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = wIn; ctx.stroke();
  }

  // ---------------------------------------------------------------- 作業台の配置（stationGeometry と drawStation が共有）
  // 画面の左 x<400 と右 x>=890 は game.js の UI が使うので、作業台はその間に収める。
  // 一柳は左、ミルは右。ハンドルはミルの左側面にあり、一柳の左手（画面右の腕）で回す。豆袋は右端。
  var ST = {
    counterY: 540,            // カウンター天板の手前の縁（物の置き場の高さ）
    counterTop: 530,          // 天板の奥の縁。一柳の体はここで切る
    pivot: { x: 668, y: 430 }, crankR: 66, knobR: 15,
    box: { x: 676, y: 374, w: 124, h: 126 },
    hop: { cx: 738, rimY: 316, rx: 56, ry: 14, neckY: 374, neckW: 20 },
    dial: { x: 770, y: 422, r: 22 },
    drawer: { x: 686, y: 454, w: 108, h: 40 },
    win: { x: 730, y: 459, w: 56, h: 29 },             // 引き出しの覗き窓
    pull: { x: 707, y: 474 },                          // 引き出しの引き手
    scl: { x: 660, y: 500, w: 160, h: 40 },
    display: { x: 700, y: 507, w: 80, h: 26 },
    bag: { x: 806, y: 410, w: 80, h: 130 },
    bagPour: { x: 776, y: 284, rot: -1.12 },             // 注ぐときの袋の口の位置と傾き
    ichi: { x: 498, y: 540 },                            // 一柳の体の基準（カウンターの高さ）
    lantern: { x: 936, y: 528 }
  };
  // 一柳の体（基準 ST.ichi からの相対）
  var BODY = {
    head: { x: 6, y: -262, r: 64 },
    shA: { x: -56, y: -168 },   // 画面左の肩（右腕）
    shB: { x: 56, y: -170 },    // 画面右の肩（左腕・ハンドル側）
    L1: 96, L2: 104             // 上腕・前腕（拳の中心まで）
  };

  function stationGeometry() {
    var hp = ST.hop;
    return {
      crankPivot: { x: ST.pivot.x, y: ST.pivot.y }, crankRadius: ST.crankR, knobRadius: ST.knobR,
      dial: { x: ST.dial.x, y: ST.dial.y, r: ST.dial.r },
      hopper: { x: hp.cx - hp.rx + 2, y: hp.rimY - 20, w: (hp.rx - 2) * 2, h: 46 },
      drawer: { x: ST.drawer.x, y: ST.drawer.y, w: ST.drawer.w, h: ST.drawer.h },
      beanBag: { x: ST.bag.x, y: ST.bag.y, w: ST.bag.w, h: ST.bag.h },
      scale: { x: ST.display.x, y: ST.display.y, w: ST.display.w, h: ST.display.h },
      // ここから下は追加（任意で使う）
      hopperSurface: { x: hp.cx, y: hp.rimY + 3, rx: hp.rx - 10, ry: hp.ry - 3 }, // 豆の表面（小石を置く楕円）
      bagMouth: { x: ST.bagPour.x, y: ST.bagPour.y },   // 注いでいる間の袋の口（豆の粒子の出どころ）
      counterY: ST.counterY,                             // 物を置く高さ
      head: { x: ST.ichi.x + BODY.head.x, y: ST.ichi.y + BODY.head.y, r: BODY.head.r }, // 一柳の頭（吹き出し用）
      millBox: { x: ST.box.x, y: ST.box.y, w: ST.box.w, h: ST.box.h },
      table: { x: 345, y: 616 }                          // 左の小卓の天板（客のカップを置く位置）
    };
  }

  // ---------------------------------------------------------------- 豆
  function roastColor(roast) {
    roast = clamp(num(roast, 0.6), 0, 1);
    return roast < 0.5 ? mix('#c49a5e', '#7b4a26', roast * 2) : mix('#7b4a26', '#2c170d', (roast - 0.5) * 2);
  }
  function beanShape(ctx, L, roast) {
    var w = L * 0.5, h = L * 0.37, col = roastColor(roast), dk = mix(col, '#120804', 0.55);
    ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, TAU);
    var g = ctx.createRadialGradient(-w * 0.35, -h * 0.45, L * 0.05, 0, 0, w * 1.05);
    g.addColorStop(0, mix(col, '#ffe6c0', 0.28)); g.addColorStop(0.6, col); g.addColorStop(1, dk);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = Math.max(0.6, L * 0.06); ctx.strokeStyle = mix(col, SUMI, 0.75); ctx.stroke();
    // 真ん中の溝（センターカット）
    ctx.beginPath(); ctx.moveTo(-w * 0.82, h * 0.05);
    ctx.bezierCurveTo(-w * 0.3, -h * 0.42, w * 0.3, h * 0.42, w * 0.82, -h * 0.05);
    ctx.lineWidth = Math.max(0.7, L * 0.085); ctx.strokeStyle = mix(col, '#0d0603', 0.7); ctx.stroke();
    ctx.lineWidth = Math.max(0.4, L * 0.03); ctx.strokeStyle = rgba('#fff4dc', 0.25 + 0.2 * (1 - num(roast, 0.6)));
    ctx.beginPath(); ctx.moveTo(-w * 0.7, h * 0.16); ctx.bezierCurveTo(-w * 0.25, -h * 0.2, w * 0.3, h * 0.55, w * 0.72, h * 0.12); ctx.stroke();
    // つや（深煎りほど油で光る）
    ctx.fillStyle = rgba('#fffaf0', 0.22 + 0.3 * clamp(num(roast, 0.6), 0, 1));
    ctx.beginPath(); ctx.ellipse(-w * 0.38, -h * 0.5, w * 0.28, h * 0.16, -0.25, 0, TAU); ctx.fill();
  }
  var beanSprites = {};
  function beanSprite(roast) {
    var k = Math.round(clamp(num(roast, 0.6), 0, 1) * 10), s = beanSprites[k];
    if (s) return s;
    var L = 64, c = makeCanvas(L + 8, L + 8), x = c.getContext('2d');
    x.translate((L + 8) / 2, (L + 8) / 2); beanShape(x, L, k / 10);
    beanSprites[k] = c; return c;
  }
  // size = 豆の長さ(px)
  function drawBean(ctx, x, y, size, rot, roast) {
    size = Math.max(1, num(size, 10));
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.rotate(num(rot, 0));
    if (size <= 30) { var s = beanSprite(roast), d = size * (72 / 64); ctx.drawImage(s, -d / 2, -d / 2, d, d); }
    else beanShape(ctx, size, roast);
    ctx.restore();
  }

  // ---------------------------------------------------------------- 小石
  function drawStone(ctx, x, y, size, rot) {
    size = Math.max(2, num(size, 12));
    var seed = Math.floor(Math.abs(num(rot, 0)) * 1000) % 97, i, n = 8;
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.rotate(num(rot, 0));
    ctx.beginPath();
    for (i = 0; i < n; i++) {
      var a = i / n * TAU, r = size * (0.72 + 0.32 * hash(seed + i * 3.1)) * (i % 2 ? 0.92 : 1);
      var px = Math.cos(a) * r * 1.12, py = Math.sin(a) * r * 0.86;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath();
    var g = ctx.createLinearGradient(-size, -size, size, size);
    g.addColorStop(0, '#c9cbcd'); g.addColorStop(0.5, '#8f9195'); g.addColorStop(1, '#5c5e63');
    ctx.fillStyle = g; ctx.fill();
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1, size * 0.14); ctx.strokeStyle = SUMI; ctx.stroke();
    // 斑点と稜線
    ctx.fillStyle = 'rgba(40,40,46,0.55)';
    for (i = 0; i < 5; i++) { circle(ctx, (hash(seed + i) - 0.5) * size * 1.2, (hash(seed + i + 9) - 0.5) * size * 0.9, size * (0.05 + 0.05 * hash(i + seed * 2))); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(0.8, size * 0.1); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-size * 0.6, -size * 0.25); ctx.quadraticCurveTo(-size * 0.35, -size * 0.62, size * 0.1, -size * 0.6); ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- 光の粒
  function drawSparkle(ctx, x, y, t, size) {
    size = Math.max(1, num(size, 10)); t = num(t, 0);
    var ph = hash(Math.floor(x * 7 + y * 13)) * TAU, tw = 0.65 + 0.35 * Math.sin(t * 9 + ph), s = size * tw;
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 2 + ph) * 0.25);
    var g = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 1.3);
    g.addColorStop(0, 'rgba(255,246,200,0.75)'); g.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = g; ctx.fillRect(-s * 1.3, -s * 1.3, s * 2.6, s * 2.6);
    ctx.fillStyle = '#ffe9a0'; ctx.beginPath();
    ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * 0.12, -s * 0.12, s, 0); ctx.quadraticCurveTo(s * 0.12, s * 0.12, 0, s);
    ctx.quadraticCurveTo(-s * 0.12, s * 0.12, -s, 0); ctx.quadraticCurveTo(-s * 0.12, -s * 0.12, 0, -s); ctx.fill();
    ctx.fillStyle = '#fffdf2'; circle(ctx, 0, 0, s * 0.16); ctx.fill();
    ctx.restore();
  }

  // ---------------------------------------------------------------- 湯気・香り
  // 1 本の湯気（下 x,y から上へ h）。a = 濃さ
  function wisp(ctx, x, y, t, h, a, seed, width, color) {
    var n = 14, i, ph = (t * 0.55 + hash(seed) ) % 1;
    color = color || '#ffffff';
    ctx.lineCap = 'round';
    for (i = 0; i < n; i++) {
      var k0 = i / n, k1 = (i + 1) / n;
      var y0 = y - k0 * h, y1 = y - k1 * h;
      var sx = function (k) { return x + Math.sin(k * 5.5 - t * 2.2 + seed * 3) * (4 + k * h * 0.12) + Math.sin(k * 11 + t * 1.3 + seed) * k * 3; };
      var fade = Math.sin(clamp(k0, 0, 1) * PI) * (1 - k0 * 0.4);
      var flick = 0.75 + 0.25 * Math.sin(t * 3 + i * 0.7 + seed * 5 + ph * TAU);
      ctx.strokeStyle = rgba(color, a * fade * flick);
      ctx.lineWidth = (width || 6) * (0.6 + k0 * 0.9);
      ctx.beginPath(); ctx.moveTo(sx(k0), y0); ctx.lineTo(sx(k1), y1); ctx.stroke();
    }
  }
  function steam(ctx, x, y, t, h, a, n, spread, width, color) {
    for (var i = 0; i < n; i++) wisp(ctx, x + (i - (n - 1) / 2) * spread, y, t + i * 0.9, h * (0.8 + 0.3 * hash(i + 3)), a, i * 1.7 + x * 0.01, width, color);
  }
  function drawAroma(ctx, x, y, t, intensity) {
    var k = clamp(num(intensity, 0.6), 0, 1.5); if (k <= 0.01) return;
    t = num(t, 0);
    ctx.save(); ctx.translate(x, y);
    var n = 2 + Math.round(k * 3), i, j;
    ctx.lineCap = 'round';
    for (i = 0; i < n; i++) {
      var sd = i * 2.3 + 1, life = (t * 0.35 + hash(sd)) % 1, hgt = 90 + 70 * k;
      var col = i % 3 === 0 ? '#f7e6c4' : i % 3 === 1 ? '#e2b27a' : '#fff6e6';
      var bx = (hash(sd + 1) - 0.5) * 40;
      ctx.beginPath();
      for (j = 0; j <= 18; j++) {
        var q = j / 18, yy = -q * hgt - life * 18, xx = bx + Math.sin(q * 4.2 + t * 1.6 + sd) * (8 + q * 22) * (0.6 + 0.4 * k);
        if (j) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy);
      }
      // 先端の巻き
      var ex = bx + Math.sin(4.2 + t * 1.6 + sd) * (30) * (0.6 + 0.4 * k), ey = -hgt - life * 18;
      ctx.arc(ex + 7, ey, 7, PI, PI * 2.6, false);
      ctx.strokeStyle = rgba(col, 0.32 * k * Math.sin((0.15 + life * 0.85) * PI)); ctx.lineWidth = 5 + 3 * k; ctx.stroke();
      ctx.strokeStyle = rgba('#ffffff', 0.2 * k * Math.sin((0.15 + life * 0.85) * PI)); ctx.lineWidth = 1.6; ctx.stroke();
    }
    // 漂う粒
    for (i = 0; i < 4 + k * 6; i++) {
      var q2 = (t * 0.25 + hash(i * 7.7)) % 1;
      var px = (hash(i * 3.3) - 0.5) * 70 + Math.sin(t * 2 + i) * 8, py = -q2 * (110 + 60 * k);
      ctx.fillStyle = rgba(i % 2 ? '#ffe3a8' : '#f2c890', 0.6 * k * Math.sin(q2 * PI));
      circle(ctx, px, py, 1.5 + hash(i) * 2); ctx.fill();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- 音符
  function noteShape(ctx, kind, s) {
    ctx.beginPath();
    if (kind === 0) { // ♪
      ctx.ellipse(-s * 0.28, s * 0.62, s * 0.3, s * 0.22, -0.4, 0, TAU);
      ctx.rect(-s * 0.04, -s * 0.62, s * 0.1, s * 1.25);
      ctx.moveTo(s * 0.06, -s * 0.62); ctx.quadraticCurveTo(s * 0.5, -s * 0.35, s * 0.42, s * 0.05); ctx.quadraticCurveTo(s * 0.35, -s * 0.25, s * 0.06, -s * 0.28);
    } else { // ♫
      ctx.ellipse(-s * 0.48, s * 0.66, s * 0.27, s * 0.2, -0.4, 0, TAU);
      ctx.ellipse(s * 0.42, s * 0.5, s * 0.27, s * 0.2, -0.4, 0, TAU);
      ctx.rect(-s * 0.27, -s * 0.5, s * 0.09, s * 1.17);
      ctx.rect(s * 0.62, -s * 0.66, s * 0.09, s * 1.17);
      ctx.moveTo(-s * 0.27, -s * 0.5); ctx.lineTo(s * 0.71, -s * 0.66); ctx.lineTo(s * 0.71, -s * 0.4); ctx.lineTo(-s * 0.27, -s * 0.24); ctx.closePath();
    }
  }
  function drawNote(ctx, x, y, s, kind, rot, alpha, fill) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha *= alpha;
    noteShape(ctx, kind, s);
    ctx.lineJoin = 'round'; ctx.strokeStyle = SUMI; ctx.lineWidth = s * 0.22; ctx.stroke();
    ctx.fillStyle = fill || P.gold; ctx.fill();
    ctx.restore();
  }

  // ---------------------------------------------------------------- 7 セグ数字（はかり）
  var SEG = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', ' ': '' };
  function seg7(ctx, ch, x, y, w, h, on, off) {
    var tk = w * 0.22, segs = SEG[ch] == null ? '' : SEG[ch], all = 'abcdefg', i;
    var sk = w * 0.12; // 斜体
    function sx(px, py) { return x + px + (h - py) / h * sk; }
    for (i = 0; i < 7; i++) {
      var id = all[i], lit = segs.indexOf(id) >= 0;
      if (!lit && !off) continue;
      ctx.fillStyle = lit ? on : off;
      ctx.beginPath();
      var hh = h / 2, x0, y0, x1, y1, horiz = id === 'a' || id === 'g' || id === 'd';
      if (horiz) { y0 = id === 'a' ? 0 : id === 'g' ? hh : h; x0 = tk * 0.6; x1 = w - tk * 0.6; y1 = y0; }
      else { x0 = (id === 'f' || id === 'e') ? 0 : w; x1 = x0; y0 = (id === 'f' || id === 'b') ? tk * 0.6 : hh + tk * 0.6; y1 = (id === 'f' || id === 'b') ? hh - tk * 0.6 : h - tk * 0.6; }
      if (horiz) {
        ctx.moveTo(sx(x0, y0), y + y0); ctx.lineTo(sx(x0 + tk / 2, y0 - tk / 2), y + y0 - tk / 2); ctx.lineTo(sx(x1 - tk / 2, y0 - tk / 2), y + y0 - tk / 2);
        ctx.lineTo(sx(x1, y0), y + y0); ctx.lineTo(sx(x1 - tk / 2, y0 + tk / 2), y + y0 + tk / 2); ctx.lineTo(sx(x0 + tk / 2, y0 + tk / 2), y + y0 + tk / 2);
      } else {
        ctx.moveTo(sx(x0, y0), y + y0); ctx.lineTo(sx(x0 + tk / 2, y0 + tk / 2), y + y0 + tk / 2); ctx.lineTo(sx(x0 + tk / 2, y1 - tk / 2), y + y1 - tk / 2);
        ctx.lineTo(sx(x0, y1), y + y1); ctx.lineTo(sx(x0 - tk / 2, y1 - tk / 2), y + y1 - tk / 2); ctx.lineTo(sx(x0 - tk / 2, y0 + tk / 2), y + y0 + tk / 2);
      }
      ctx.closePath(); ctx.fill();
    }
  }

  // ---------------------------------------------------------------- カップ
  // (x, y) = 器の底の中心（置いた面）。scale 1 で受け皿込み幅 ≈ 80px、カップ本体 ≈ 56px
  function cupBody(ctx, topY, botY, rxT, rxB, bulge) {
    ctx.beginPath();
    ctx.moveTo(-rxT, topY);
    ctx.bezierCurveTo(-rxT - bulge, lerp(topY, botY, 0.45), -rxB - bulge * 0.6, botY, -rxB * 0.6, botY);
    ctx.lineTo(rxB * 0.6, botY);
    ctx.bezierCurveTo(rxB + bulge * 0.6, botY, rxT + bulge, lerp(topY, botY, 0.45), rxT, topY);
    ctx.ellipse(0, topY, rxT, rxT * 0.26, 0, 0, PI, false);
    ctx.closePath();
  }
  function liquidTop(ctx, topY, rx, depth, fill, col, edge) {
    // 縁の内側を切り抜き、液面を描く
    var ry = rx * 0.26;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(0, topY, rx - 1.5, ry - 1, 0, 0, TAU); ctx.clip();
    ctx.fillStyle = '#e8e0d0'; ctx.fill();
    ctx.fillStyle = 'rgba(120,100,80,0.25)'; ctx.beginPath(); ctx.ellipse(0, topY + ry * 0.5, rx, ry, 0, 0, TAU); ctx.fill();
    if (fill > 0.02) {
      var ly = topY + (1 - fill) * depth, lr = rx * (0.92 - (1 - fill) * 0.18);
      ctx.beginPath(); ctx.ellipse(0, ly, lr, lr * 0.26, 0, 0, TAU);
      ctx.fillStyle = col; ctx.fill();
      if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(-lr * 0.35, ly - lr * 0.06, lr * 0.3, lr * 0.05, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
    return topY + (1 - fill) * depth;
  }
  function saucer(ctx, rx, col, rim) {
    ctx.beginPath(); ctx.ellipse(0, -3, rx, rx * 0.22, 0, 0, TAU);
    ctx.fillStyle = col || '#fbf7ee'; ctx.fill(); ctx.lineWidth = 2.6; ctx.strokeStyle = SUMI; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -4, rx * 0.62, rx * 0.12, 0, 0, TAU); ctx.strokeStyle = rim || 'rgba(120,100,80,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  function handle(ctx, x, y, s, col) {
    ctx.beginPath(); ctx.moveTo(x, y - s * 0.55); ctx.bezierCurveTo(x + s * 0.9, y - s * 0.75, x + s * 0.95, y + s * 0.55, x - s * 0.1, y + s * 0.45);
    ctx.lineCap = 'round'; ctx.strokeStyle = SUMI; ctx.lineWidth = s * 0.5; ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = s * 0.26; ctx.stroke();
  }
  function drawCup(ctx, x, y, scale, brew, fill, t) {
    scale = num(scale, 1); fill = clamp(num(fill, 1), 0, 1); t = num(t, 0);
    brew = brew || 'drip';
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.scale(scale, scale);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // 影
    ctx.fillStyle = 'rgba(30,15,5,0.22)'; ctx.beginPath(); ctx.ellipse(3, 1, 44, 8, 0, 0, TAU); ctx.fill();
    var steamTop = -60, hot = brew !== 'cold', i, top;
    if (brew === 'espresso') {
      saucer(ctx, 30);
      handle(ctx, 15, -16, 9, '#fbf7ee');
      cupBody(ctx, -28, -6, 19, 12, 2); inkFill(ctx, '#fbf7ee', 2.8);
      ctx.strokeStyle = P.shu; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, -24, 18.5, 3.5, 0, 0.1, PI - 0.1); ctx.stroke();
      top = liquidTop(ctx, -28, 19, 10, fill, '#c08048', '#6b3a1c');
      if (fill > 0.05) { // クレマのまだら
        ctx.save(); ctx.beginPath(); ctx.ellipse(0, top, 15, 3.6, 0, 0, TAU); ctx.clip();
        ctx.fillStyle = 'rgba(90,45,18,0.45)';
        for (i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(-10 + i * 4, top + Math.sin(i * 2) * 1.2, 2.2, 0.9, 0.3, 0, TAU); ctx.fill(); }
        ctx.restore();
      }
      ctx.beginPath(); ctx.ellipse(0, -28, 19, 4.9, 0, 0, TAU); ctx.lineWidth = 2.6; ctx.strokeStyle = SUMI; ctx.stroke();
      // 小さな匙
      ctx.strokeStyle = SUMI; ctx.lineWidth = 3.2; line(ctx, -26, -4, -10, -8); ctx.strokeStyle = '#c9c4b8'; ctx.lineWidth = 1.6; line(ctx, -26, -4, -10, -8);
      steamTop = -34;
    } else if (brew === 'latte') {
      saucer(ctx, 42);
      handle(ctx, 28, -22, 12, '#f2e3c6');
      cupBody(ctx, -38, -7, 33, 18, 5); inkFill(ctx, '#f2e3c6', 3);
      top = liquidTop(ctx, -38, 33, 18, fill, '#b07a48', '#8a5a33');
      if (fill > 0.1) { // ラテアート（ハート）
        var hs = 10 * (0.6 + 0.4 * fill);
        ctx.save(); ctx.translate(0, top); ctx.scale(1, 0.3);
        ctx.fillStyle = '#fbf3e4'; ctx.beginPath();
        ctx.moveTo(0, hs * 0.9); ctx.bezierCurveTo(-hs * 1.6, -hs * 0.1, -hs * 0.8, -hs * 1.3, 0, -hs * 0.45);
        ctx.bezierCurveTo(hs * 0.8, -hs * 1.3, hs * 1.6, -hs * 0.1, 0, hs * 0.9); ctx.fill();
        ctx.strokeStyle = '#d9b48a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -hs * 0.5); ctx.lineTo(0, hs * 1.3); ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath(); ctx.ellipse(0, -38, 33, 8.6, 0, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = SUMI; ctx.stroke();
      ctx.strokeStyle = P.yanagi; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(0, -30, 31, 7.6, 0, 0.15, PI - 0.15); ctx.stroke();
      steamTop = -46;
    } else if (brew === 'press') {
      handle(ctx, 22, -28, 13, '#33497a');
      ctx.beginPath(); ctx.moveTo(-24, -54); ctx.lineTo(-23, -6); ctx.quadraticCurveTo(-23, 0, -16, 0); ctx.lineTo(16, 0); ctx.quadraticCurveTo(23, 0, 23, -6); ctx.lineTo(24, -54);
      ctx.ellipse(0, -54, 24, 6, 0, 0, PI, false); ctx.closePath();
      var mg = ctx.createLinearGradient(-24, 0, 24, 0); mg.addColorStop(0, '#2b3a5c'); mg.addColorStop(0.35, '#4a6296'); mg.addColorStop(1, '#22304e');
      inkFill(ctx, mg, 3);
      // 釉薬のたれ
      ctx.fillStyle = '#e9e1cf'; ctx.beginPath(); ctx.moveTo(-23.5, -54); ctx.lineTo(23.5, -54);
      for (i = 0; i <= 8; i++) { var xx = 23.5 - i * 47 / 8; ctx.lineTo(xx, -46 + (i % 2 ? 7 : 0) + Math.sin(i * 3) * 2); }
      ctx.closePath(); ctx.fill();
      top = liquidTop(ctx, -54, 24, 30, fill, '#2e180c', '#5a3218');
      if (fill > 0.05) { ctx.fillStyle = 'rgba(200,150,90,0.6)'; for (i = 0; i < 5; i++) { circle(ctx, -12 + i * 6, top + Math.sin(i * 1.7) * 1.5, 1.3); ctx.fill(); } }
      ctx.beginPath(); ctx.ellipse(0, -54, 24, 6.2, 0, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = SUMI; ctx.stroke();
      steamTop = -62;
    } else if (brew === 'turkish') {
      saucer(ctx, 30, '#fbf3e2', P.gold);
      // ロクム（受け皿の端の甘いもの）
      ctx.save(); ctx.translate(-22, -8); ctx.rotate(-0.2);
      ctx.beginPath(); rrect(ctx, -6, -6, 12, 9, 2); inkFill(ctx, '#f0a0b4', 1.6);
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; for (i = 0; i < 4; i++) { circle(ctx, -3 + i * 2, -4 + (i % 2) * 3, 0.9); ctx.fill(); }
      ctx.restore();
      handle(ctx, 14, -18, 8, '#fbf3e2');
      cupBody(ctx, -34, -6, 16, 11, 1); inkFill(ctx, '#fbf3e2', 2.8);
      // 金と朱の唐草
      ctx.strokeStyle = P.gold; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(0, -30, 15.5, 3.4, 0, 0.1, PI - 0.1); ctx.stroke();
      ctx.fillStyle = P.shu; for (i = 0; i < 4; i++) { circle(ctx, -9 + i * 6, -19 + (i % 2) * 2, 1.8); ctx.fill(); }
      ctx.strokeStyle = P.gold; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-12, -12); for (i = 0; i < 6; i++) ctx.quadraticCurveTo(-10 + i * 4, -16 + (i % 2) * 6, -8 + i * 4, -12); ctx.stroke();
      top = liquidTop(ctx, -34, 16, 8, fill, '#9a6a42', '#4a2814');
      if (fill > 0.05) { ctx.fillStyle = 'rgba(70,35,15,0.5)'; for (i = 0; i < 5; i++) { circle(ctx, -9 + i * 4.5, top + Math.cos(i * 2) * 1, 1.3); ctx.fill(); } }
      ctx.beginPath(); ctx.ellipse(0, -34, 16, 4.2, 0, 0, TAU); ctx.lineWidth = 2.6; ctx.strokeStyle = SUMI; ctx.stroke();
      ctx.strokeStyle = P.gold; ctx.lineWidth = 1.2; ctx.stroke();
      steamTop = -40;
    } else if (brew === 'cold') {
      // コースター
      ctx.beginPath(); ctx.ellipse(0, -2, 34, 7, 0, 0, TAU); inkFill(ctx, '#c8b08a', 2.4);
      ctx.beginPath(); ctx.ellipse(0, -2.5, 26, 5, 0, 0, TAU); ctx.strokeStyle = 'rgba(90,60,30,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
      var gt = -84, gb = -4, gx = 23, gxb = 18;
      var lv = lerp(gb - 4, gt + 8, fill);
      // 中身
      if (fill > 0.01) {
        ctx.beginPath(); ctx.moveTo(-lerp(gxb, gx, (gb - lv) / (gb - gt)) + 2, lv); ctx.lineTo(-gxb + 2, gb - 2); ctx.lineTo(gxb - 2, gb - 2); ctx.lineTo(lerp(gxb, gx, (gb - lv) / (gb - gt)) - 2, lv); ctx.closePath();
        var cg = ctx.createLinearGradient(0, lv, 0, gb); cg.addColorStop(0, '#5a3420'); cg.addColorStop(1, '#2a160b');
        ctx.fillStyle = cg; ctx.fill();
        ctx.beginPath(); ctx.ellipse(0, lv, lerp(gxb, gx, (gb - lv) / (gb - gt)) - 2, 3.5, 0, 0, TAU); ctx.fillStyle = '#7a4a2a'; ctx.fill();
      }
      // 氷
      for (i = 0; i < 3; i++) {
        var iy = Math.min(lv - 2, gt + 30) + (i % 2) * 10 + Math.sin(t * 1.2 + i) * 1.2, ix = -10 + i * 10;
        ctx.save(); ctx.translate(ix, iy); ctx.rotate(0.3 * (i - 1) + Math.sin(t + i) * 0.05);
        ctx.beginPath(); rrect(ctx, -7, -7, 14, 13, 3); ctx.fillStyle = 'rgba(235,246,255,0.75)'; ctx.fill();
        ctx.strokeStyle = 'rgba(160,190,215,0.9)'; ctx.lineWidth = 1.3; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(-4, -5, 4, 2);
        ctx.restore();
      }
      // ストロー
      ctx.strokeStyle = SUMI; ctx.lineWidth = 6; line(ctx, 6, -40, 18, -104);
      ctx.strokeStyle = '#fbf7ee'; ctx.lineWidth = 3.6; line(ctx, 6, -40, 18, -104);
      ctx.strokeStyle = P.shu; ctx.lineWidth = 3.6; ctx.setLineDash([5, 5]); line(ctx, 6, -40, 18, -104); ctx.setLineDash([]);
      // グラス
      ctx.beginPath(); ctx.moveTo(-gx, gt); ctx.lineTo(-gxb, gb); ctx.quadraticCurveTo(0, gb + 3, gxb, gb); ctx.lineTo(gx, gt);
      ctx.fillStyle = 'rgba(220,236,245,0.18)'; ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, gt, gx, 4.5, 0, 0, TAU); ctx.lineWidth = 2.4; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3; line(ctx, -gx + 5, gt + 8, -gxb + 4, gb - 8);
      // 水滴
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (i = 0; i < 6; i++) { var dy = ((t * 0.08 + hash(i)) % 1) * 50; circle(ctx, -14 + hash(i + 4) * 28, gt + 20 + hash(i + 2) * 30 + dy * 0.3, 1.2 + hash(i) * 0.9); ctx.fill(); }
      steamTop = -90;
    } else { // drip（既定）
      saucer(ctx, 40);
      handle(ctx, 24, -22, 12, '#fbf7ee');
      cupBody(ctx, -44, -7, 27, 17, 2); inkFill(ctx, '#fbf7ee', 3);
      ctx.strokeStyle = P.yanagi; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, -36, 26, 6, 0, 0.12, PI - 0.12); ctx.stroke();
      // 柳の葉の絵付け
      ctx.fillStyle = P.yanagi;
      for (i = 0; i < 3; i++) { ctx.save(); ctx.translate(-8 + i * 8, -22 + (i % 2) * 3); ctx.rotate(0.5 - i * 0.4); ctx.beginPath(); ctx.ellipse(0, 0, 2, 5, 0, 0, TAU); ctx.fill(); ctx.restore(); }
      top = liquidTop(ctx, -44, 27, 22, fill, '#3d2314', '#6b3e20');
      ctx.beginPath(); ctx.ellipse(0, -44, 27, 7, 0, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = SUMI; ctx.stroke();
      steamTop = -52;
    }
    if (hot && fill > 0.05) steam(ctx, 0, steamTop, t, 46 + 20 * fill, 0.45 * Math.min(1, fill * 1.6), 3, 9, 5);
    if (!hot && fill > 0.05) { // 冷たさのきらめき
      for (i = 0; i < 2; i++) { var q = (t * 0.6 + i * 0.5) % 1; ctx.globalAlpha = Math.sin(q * PI) * 0.8; drawSparkle(ctx, -26 + i * 50, -70 + i * 20 - q * 6, t, 4); }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // ================================================================ 背景（喫茶ミルやなぎの店内）
  var WIN = { x: 46, y: 92, w: 278, h: 326 };                    // 窓の外枠
  var PANES = [ // 外が見えるガラス（窓の中）
    { x: 62, y: 160, w: 116, h: 114 }, { x: 192, y: 160, w: 116, h: 114 },
    { x: 62, y: 288, w: 116, h: 110 }, { x: 192, y: 288, w: 116, h: 110 }
  ];
  var TRANSOM = { x: 62, y: 106, w: 246, h: 40 };
  var LAMPS = [{ x: 432, y: 128 }, { x: 900, y: 120 }];
  var SIPHON = { x: 984, y: 430 };
  var CLOCK = { x: 1044, y: 132, r: 34 };
  var room = { cv: null, s: 0 }, lastDark = 0, lastPhase = 0.3;

  function woodGrain(x, X, Y, w, h, base, seed, vertical, amt) {
    var R = mulberry(seed), i, j, n = Math.ceil((vertical ? w : h) / 2.4);
    x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip();
    x.fillStyle = base; x.fillRect(X, Y, w, h);
    for (i = 0; i < n; i++) {
      var p = R() * (vertical ? w : h), dark = R() < 0.6, amp = 0.6 + R() * 2.2, fr = 2 + R() * 5, ph = R() * 6;
      x.strokeStyle = dark ? 'rgba(30,14,4,' + ((0.05 + R() * 0.1) * (amt || 1)) + ')' : 'rgba(255,226,180,' + ((0.03 + R() * 0.06) * (amt || 1)) + ')';
      x.lineWidth = 0.5 + R() * 1.3;
      x.beginPath();
      for (j = 0; j <= 16; j++) {
        var q = j / 16;
        if (vertical) { var yy = Y + q * h, xx = X + p + Math.sin(q * fr + ph) * amp; if (j) x.lineTo(xx, yy); else x.moveTo(xx, yy); }
        else { var x2 = X + q * w, y2 = Y + p + Math.sin(q * fr + ph) * amp; if (j) x.lineTo(x2, y2); else x.moveTo(x2, y2); }
      }
      x.stroke();
    }
    // 節
    for (i = 0; i < (w * h) / 9000; i++) {
      var kx = X + R() * w, ky = Y + R() * h;
      x.strokeStyle = 'rgba(40,20,8,0.18)'; x.lineWidth = 1;
      x.beginPath(); x.ellipse(kx, ky, vertical ? 2.5 : 6, vertical ? 6 : 2.5, 0, 0, TAU); x.stroke();
      x.beginPath(); x.ellipse(kx, ky, vertical ? 4.5 : 10, vertical ? 10 : 4.5, 0, 0, TAU); x.stroke();
    }
    x.restore();
  }
  function shadeRect(x, X, Y, w, h, top, bot) {
    var g = x.createLinearGradient(0, Y, 0, Y + h); g.addColorStop(0, top); g.addColorStop(1, bot);
    x.fillStyle = g; x.fillRect(X, Y, w, h);
  }
  function jar(x, R, jx, jy, jw, jh, beanCol) {
    x.beginPath(); rrect(x, jx, jy, jw, jh, 6); x.fillStyle = 'rgba(220,235,235,0.35)'; x.fill();
    x.save(); x.beginPath(); rrect(x, jx + 2, jy + jh * 0.3, jw - 4, jh * 0.7 - 2, 4); x.clip();
    x.fillStyle = beanCol; x.fillRect(jx, jy, jw, jh);
    for (var q = 0; q < jw * jh / 18; q++) { x.fillStyle = R() < 0.5 ? 'rgba(0,0,0,0.35)' : 'rgba(255,220,170,0.25)'; x.beginPath(); x.ellipse(jx + R() * jw, jy + jh * 0.3 + R() * jh * 0.7, 2.6, 1.8, R() * 3, 0, TAU); x.fill(); }
    x.restore();
    x.beginPath(); rrect(x, jx, jy, jw, jh, 6); x.strokeStyle = SUMI; x.lineWidth = 2; x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.45)'; x.fillRect(jx + 4, jy + 6, 3, jh - 12);
    x.beginPath(); rrect(x, jx - 2, jy - 7, jw + 4, 9, 2); inkFill(x, '#8a6a3a', 1.8);
  }

  function paintWalls(x, R) {
    var i, j;
    // --- 漆喰の壁
    var g = x.createLinearGradient(0, 0, 0, 440);
    g.addColorStop(0, '#d9c7a4'); g.addColorStop(0.35, '#eadbbd'); g.addColorStop(1, '#e2cfab');
    x.fillStyle = g; x.fillRect(0, 0, W, 440);
    for (i = 0; i < 2600; i++) { x.fillStyle = R() < 0.5 ? 'rgba(120,90,50,0.05)' : 'rgba(255,250,235,0.08)'; x.fillRect(R() * W, R() * 440, 1 + R() * 2.5, 1 + R() * 2.5); }
    for (i = 0; i < 26; i++) { x.fillStyle = 'rgba(150,115,70,0.035)'; x.beginPath(); x.ellipse(R() * W, R() * 420, 40 + R() * 90, 12 + R() * 20, R() * 3, 0, TAU); x.fill(); }
    // --- 天井の梁
    woodGrain(x, 0, 0, W, 30, '#3b2617', 11, false);
    shadeRect(x, 0, 30, W, 14, 'rgba(40,20,5,0.35)', 'rgba(40,20,5,0)');
    x.fillStyle = '#2a190e'; x.fillRect(0, 28, W, 3);
    // --- 柱
    [[346, 22], [948, 22]].forEach(function (p) {
      woodGrain(x, p[0], 0, p[1], 604, '#5a3a22', p[0], true);
      x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(p[0] + p[1] - 5, 0, 5, 604);
      x.fillStyle = 'rgba(255,230,190,0.15)'; x.fillRect(p[0] + 2, 0, 3, 604);
    });
    // --- 腰板
    woodGrain(x, 0, 434, W, 164, '#5e3c22', 21, true, 0.8);
    for (i = 0; i < W; i += 30) { x.fillStyle = 'rgba(20,10,3,0.45)'; x.fillRect(i, 434, 2, 164); x.fillStyle = 'rgba(255,220,170,0.08)'; x.fillRect(i + 2, 434, 2, 164); }
    woodGrain(x, 0, 424, W, 14, '#43281a', 23, false);
    x.fillStyle = 'rgba(255,225,180,0.25)'; x.fillRect(0, 424, W, 2);
    x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(0, 438, W, 3);
    // --- 床
    var fy = 600, rows = [10, 13, 16, 20, 25, 30, 36], y0 = fy + 4;
    shadeRect(x, 0, fy, W, H - fy, '#6b4529', '#8a5c36');
    for (i = 0, j = y0; i < rows.length && j < H; i++) {
      var hh = rows[i];
      woodGrain(x, 0, j, W, hh, i % 2 ? '#7c5232' : '#86593a', 40 + i, false, 0.7);
      x.fillStyle = 'rgba(20,10,3,0.5)'; x.fillRect(0, j + hh - 1.5, W, 1.5);
      for (var sx = (i * 137) % 220; sx < W; sx += 200 + (i * 31) % 90) { x.fillStyle = 'rgba(20,10,3,0.4)'; x.fillRect(sx, j, 1.5, hh); }
      j += hh;
    }
    shadeRect(x, 0, fy, W, 40, 'rgba(30,15,5,0.35)', 'rgba(30,15,5,0)');
    woodGrain(x, 0, 592, W, 12, '#3e2516', 31, false);
  }

  function paintWindow(x, R) {
    var i, wx = WIN.x, wy = WIN.y;
    x.fillStyle = 'rgba(40,20,5,0.25)'; x.fillRect(wx + 6, wy + 8, WIN.w, WIN.h);
    woodGrain(x, wx, wy, WIN.w, WIN.h, '#4f3220', 51, true);
    x.strokeStyle = SUMI; x.lineWidth = 3; x.strokeRect(wx, wy, WIN.w, WIN.h);
    // 欄間のステンドグラス
    var tr = TRANSOM;
    x.fillStyle = '#2a1a10'; x.fillRect(tr.x, tr.y, tr.w, tr.h);
    var cols = ['#d9a441', '#7aa05a', '#c8553a', '#e8d6a0', '#5a86a8'];
    for (i = 0; i < 12; i++) {
      var cx0 = tr.x + (i + 0.5) * tr.w / 12, hw = tr.w / 24 - 1.5;
      x.fillStyle = cols[i % 5]; x.globalAlpha = 0.9;
      x.beginPath(); x.moveTo(cx0, tr.y + 3); x.lineTo(cx0 + hw, tr.y + tr.h / 2); x.lineTo(cx0, tr.y + tr.h - 3); x.lineTo(cx0 - hw, tr.y + tr.h / 2); x.closePath(); x.fill();
      x.fillStyle = cols[(i + 2) % 5]; x.globalAlpha = 0.7;
      x.beginPath(); x.moveTo(cx0 + 1.5, tr.y + 3); x.lineTo(cx0 + hw * 2 + 1.5, tr.y + 3); x.lineTo(cx0 + hw + 1.5, tr.y + tr.h / 2 - 2); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(cx0 + 1.5, tr.y + tr.h - 3); x.lineTo(cx0 + hw * 2 + 1.5, tr.y + tr.h - 3); x.lineTo(cx0 + hw + 1.5, tr.y + tr.h / 2 + 2); x.closePath(); x.fill();
    }
    x.globalAlpha = 1;
    x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(tr.x, tr.y, tr.w, 5);
    // 桟
    x.fillStyle = '#3e2718';
    x.fillRect(wx, 146, WIN.w, 14); x.fillRect(wx, 274, WIN.w, 14); x.fillRect(178, 146, 14, WIN.h - 54);
    x.fillStyle = 'rgba(255,225,180,0.18)'; x.fillRect(wx, 146, WIN.w, 2); x.fillRect(wx, 274, WIN.w, 2);
    // 窓台
    woodGrain(x, 34, 404, 302, 16, '#6a4328', 55, false);
    x.fillStyle = 'rgba(255,230,190,0.3)'; x.fillRect(34, 404, 302, 2);
    x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(34, 420, 302, 6);
    x.strokeStyle = SUMI; x.lineWidth = 2.5; x.strokeRect(34, 404, 302, 16);
    // カーテン（レース、両脇でまとめる）
    x.fillStyle = '#b08a3a'; x.fillRect(26, 84, 318, 5); circle(x, 26, 86.5, 5); x.fill(); circle(x, 344, 86.5, 5); x.fill();
    [[30, 1], [340, -1]].forEach(function (c) {
      var cx = c[0], s = c[1];
      x.beginPath(); x.moveTo(cx, 88);
      x.bezierCurveTo(cx + s * 70, 120, cx + s * 64, 230, cx + s * 22, 270);
      x.bezierCurveTo(cx + s * 40, 320, cx + s * 30, 380, cx + s * 44, 402);
      x.lineTo(cx - s * 6, 402); x.lineTo(cx - s * 6, 88); x.closePath();
      x.fillStyle = 'rgba(250,244,228,0.93)'; x.fill(); x.strokeStyle = 'rgba(120,100,70,0.6)'; x.lineWidth = 1.5; x.stroke();
      x.strokeStyle = 'rgba(170,150,110,0.45)'; x.lineWidth = 1;
      for (i = 0; i < 6; i++) { x.beginPath(); x.moveTo(cx + s * (4 + i * 8), 92); x.quadraticCurveTo(cx + s * (10 + i * 7), 200, cx + s * (8 + i * 2), 268); x.stroke(); }
      for (i = 0; i < 40; i++) { x.fillStyle = 'rgba(190,170,130,0.35)'; circle(x, cx + s * (4 + R() * 36), 100 + R() * 160, 1.2); x.fill(); }
      x.fillStyle = P.shu; x.beginPath(); x.ellipse(cx + s * 22, 272, 9, 5, 0, 0, TAU); x.fill();
      x.strokeStyle = SUMI; x.lineWidth = 1.5; x.stroke();
    });
    // 窓台の小物: 鉢植え・だるま
    x.save(); x.translate(84, 404);
    x.beginPath(); x.moveTo(-16, -26); x.lineTo(16, -26); x.lineTo(12, 0); x.lineTo(-12, 0); x.closePath(); inkFill(x, '#b5643a', 2);
    x.fillStyle = 'rgba(255,255,255,0.2)'; x.fillRect(-14, -24, 28, 4);
    for (i = 0; i < 9; i++) {
      var la = -PI / 2 + (i - 4) * 0.33, ll = 22 + R() * 16;
      x.strokeStyle = '#3f6b2c'; x.lineWidth = 2; line(x, 0, -26, Math.cos(la) * ll * 0.6, -26 + Math.sin(la) * ll * 0.8);
      x.save(); x.translate(Math.cos(la) * ll * 0.6, -26 + Math.sin(la) * ll * 0.8); x.rotate(la + PI / 2);
      x.beginPath(); x.ellipse(0, -5, 6, 9, 0, 0, TAU); inkFill(x, i % 2 ? '#6a9a46' : '#5b8a3a', 1.5); x.restore();
    }
    x.restore();
    x.save(); x.translate(296, 404); // だるま（一柳一閃の妖が、ここでは置物）
    x.beginPath(); x.ellipse(0, -15, 15, 16, 0, 0, TAU); inkFill(x, P.shu, 2.2);
    x.beginPath(); x.ellipse(0, -19, 9, 8, 0, 0, TAU); inkFill(x, '#f6eedd', 1.6);
    x.fillStyle = SUMI; circle(x, -3.5, -20, 1.8); x.fill(); circle(x, 3.5, -20, 1.8); x.fill();
    x.strokeStyle = SUMI; x.lineWidth = 1.4; line(x, -7, -24, -2, -23); line(x, 2, -23, 7, -24);
    x.strokeStyle = P.gold; x.lineWidth = 1.5; x.beginPath(); x.arc(0, -10, 8, 0.2, PI - 0.2); x.stroke();
    x.restore();
  }

  function paintBackBar(x, R) {
    var i;
    // --- 看板（天井から吊る）
    x.save(); x.translate(640, 0);
    x.strokeStyle = '#2a1a10'; x.lineWidth = 2; line(x, -96, 28, -90, 48); line(x, 96, 28, 90, 48);
    x.fillStyle = 'rgba(40,20,5,0.3)'; x.beginPath(); rrect(x, -116, 52, 240, 56, 8); x.fill();
    x.save(); x.beginPath(); rrect(x, -120, 46, 240, 56, 8); x.clip(); woodGrain(x, -120, 46, 240, 56, '#3d2414', 61, false); x.restore();
    x.beginPath(); rrect(x, -120, 46, 240, 56, 8); x.strokeStyle = SUMI; x.lineWidth = 3; x.stroke();
    x.beginPath(); rrect(x, -113, 52, 226, 44, 5); x.strokeStyle = 'rgba(201,162,39,0.6)'; x.lineWidth = 1.5; x.stroke();
    x.font = '700 30px ' + FONT_BRUSH; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#1a0e07'; x.fillText('珈琲 ミルやなぎ', 1.5, 76.5);
    x.fillStyle = '#e8c766'; x.fillText('珈琲 ミルやなぎ', 0, 75);
    x.restore();

    // --- 奥の棚
    [180, 266].forEach(function (sy, k) {
      x.fillStyle = 'rgba(40,20,5,0.22)'; x.fillRect(376, sy + 10, 562, 8);
      woodGrain(x, 372, sy, 568, 11, '#6b4428', 70 + k, false);
      x.fillStyle = 'rgba(255,225,180,0.3)'; x.fillRect(372, sy, 568, 2);
      x.strokeStyle = SUMI; x.lineWidth = 2; x.strokeRect(372, sy, 568, 11);
      for (i = 0; i < 3; i++) { var bx = 400 + i * 255; x.fillStyle = '#3a2416'; x.beginPath(); x.moveTo(bx, sy + 11); x.lineTo(bx + 12, sy + 11); x.lineTo(bx + 4, sy + 30); x.closePath(); x.fill(); }
    });
    // 上の棚: 缶・瓶・ラジオ・カップ
    [[392, '#2b3a5c', '珈'], [424, P.shu, '琲'], [456, '#5b7f3a', '豆']].forEach(function (c) {
      x.beginPath(); rrect(x, c[0], 132, 28, 48, 3); inkFill(x, c[1], 2);
      x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(c[0] + 4, 134, 4, 44);
      x.fillStyle = '#c9a227'; x.fillRect(c[0], 132, 28, 5);
      x.beginPath(); x.ellipse(c[0] + 14, 158, 9, 11, 0, 0, TAU); x.fillStyle = '#f2ead8'; x.fill();
      x.font = '700 13px ' + FONT_BRUSH; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = SUMI; x.fillText(c[2], c[0] + 14, 159);
    });
    jar(x, R, 500, 136, 34, 44, '#6b3c1e'); jar(x, R, 540, 144, 30, 36, '#a8743e'); jar(x, R, 576, 140, 32, 40, '#3a2012');
    x.save(); x.beginPath(); rrect(x, 626, 140, 70, 40, 8); x.clip(); woodGrain(x, 626, 140, 70, 40, '#8a5530', 91, false); x.restore();
    x.beginPath(); rrect(x, 626, 140, 70, 40, 8); x.strokeStyle = SUMI; x.lineWidth = 2; x.stroke();
    x.beginPath(); rrect(x, 632, 146, 36, 28, 4); x.fillStyle = '#d8c49a'; x.fill(); x.stroke();
    x.strokeStyle = 'rgba(80,50,20,0.5)'; x.lineWidth = 1; for (i = 0; i < 5; i++) line(x, 635, 150 + i * 5, 665, 150 + i * 5);
    x.fillStyle = '#3a2412'; circle(x, 682, 152, 5); x.fill(); circle(x, 682, 168, 5); x.fill();
    for (i = 0; i < 4; i++) { var cy2 = 180 - i * 11; x.beginPath(); x.moveTo(716, cy2); x.lineTo(712, cy2 - 11); x.lineTo(748, cy2 - 11); x.lineTo(744, cy2); x.closePath(); inkFill(x, i % 2 ? '#f8f3e8' : '#efe6d4', 1.6); }
    // 下の棚: カップ・ドリッパー・ケトル
    for (i = 0; i < 5; i++) {
      var ux = 392 + i * 34, uy = 266;
      x.beginPath(); x.moveTo(ux, uy - 22); x.lineTo(ux + 3, uy - 2); x.lineTo(ux + 21, uy - 2); x.lineTo(ux + 24, uy - 22); x.closePath();
      inkFill(x, ['#f8f3e8', '#2b3a5c', '#f8f3e8', '#5b7f3a', '#f8f3e8'][i], 1.8);
      x.beginPath(); x.arc(ux + 26, uy - 13, 5, -PI / 2, PI / 2); x.strokeStyle = SUMI; x.lineWidth = 2; x.stroke();
    }
    x.beginPath(); x.moveTo(574, 236); x.lineTo(610, 236); x.lineTo(598, 258); x.lineTo(586, 258); x.closePath(); inkFill(x, '#c8553a', 2);
    x.beginPath(); rrect(x, 580, 258, 24, 8, 2); inkFill(x, '#c8553a', 1.6);
    x.save(); x.translate(662, 266);
    x.beginPath(); x.moveTo(-22, 0); x.lineTo(-18, -34); x.quadraticCurveTo(0, -42, 18, -34); x.lineTo(22, 0); x.closePath(); inkFill(x, '#b8b2a8', 2.2);
    x.fillStyle = 'rgba(255,255,255,0.4)'; x.fillRect(-14, -30, 4, 26);
    x.strokeStyle = SUMI; x.lineWidth = 3; x.beginPath(); x.moveTo(-20, -14); x.bezierCurveTo(-34, -16, -40, -36, -50, -44); x.stroke();
    x.strokeStyle = '#b8b2a8'; x.lineWidth = 1.5; x.stroke();
    x.strokeStyle = SUMI; x.lineWidth = 3.5; x.beginPath(); x.arc(4, -32, 16, PI * 1.1, PI * 1.9); x.stroke();
    x.restore();
    // 黒板のおしながき（豆袋の上の壁）
    x.save(); x.translate(386, 292);
    x.fillStyle = 'rgba(40,20,5,0.25)'; x.fillRect(4, 4, 98, 92);
    x.save(); x.beginPath(); rrect(x, 0, 0, 98, 92, 4); x.clip(); woodGrain(x, 0, 0, 98, 92, '#6b4428', 95, false); x.restore();
    x.fillStyle = '#26332b'; x.fillRect(6, 6, 86, 80);
    x.fillStyle = 'rgba(255,255,255,0.04)'; for (i = 0; i < 30; i++) x.fillRect(6 + R() * 86, 6 + R() * 80, 8, 2);
    x.fillStyle = 'rgba(245,240,225,0.88)'; x.font = '700 12px ' + FONT_SANS; x.textAlign = 'left'; x.textBaseline = 'top';
    x.fillText('おしながき', 14, 11);
    x.font = '10px ' + FONT_SANS;
    ['ブレンド', 'エスプレッソ', 'カフェラテ', 'フレンチプレス', '水出し珈琲'].forEach(function (s, k) { x.fillText(s, 16, 29 + k * 11); });
    x.strokeStyle = 'rgba(245,240,225,0.6)'; x.lineWidth = 1; line(x, 14, 26, 74, 26);
    x.fillStyle = '#e8a080'; circle(x, 82, 16, 3); x.fill();
    x.restore();
  }

  function paintRightWall(x, R) {
    var i, c = CLOCK;
    // 柱時計
    x.save(); x.translate(c.x, 0);
    x.fillStyle = 'rgba(40,20,5,0.25)'; x.beginPath(); rrect(x, -40, 84, 92, 236, 12); x.fill();
    x.beginPath(); x.moveTo(-44, 316); x.lineTo(-44, 120); x.quadraticCurveTo(-44, 78, 0, 76); x.quadraticCurveTo(44, 78, 44, 120); x.lineTo(44, 316); x.closePath();
    x.save(); x.clip(); woodGrain(x, -46, 70, 92, 250, '#5a3420', 101, true); x.restore();
    x.strokeStyle = SUMI; x.lineWidth = 3; x.stroke();
    x.beginPath(); x.arc(0, c.y, c.r + 4, 0, TAU); inkFill(x, '#c9a227', 2.5);
    x.beginPath(); x.arc(0, c.y, c.r, 0, TAU); inkFill(x, '#f6eedd', 1.5);
    x.fillStyle = SUMI; x.font = '700 10px ' + FONT_SANS; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (i = 1; i <= 12; i++) { var a = i / 12 * TAU - PI / 2; x.fillText(String(i), Math.cos(a) * (c.r - 9), c.y + Math.sin(a) * (c.r - 9)); }
    x.beginPath(); rrect(x, -26, 186, 52, 116, 6); x.fillStyle = '#2a1a10'; x.fill(); x.strokeStyle = '#c9a227'; x.lineWidth = 2; x.stroke();
    x.restore();
    // 掛け軸（柳と月）
    x.save(); x.translate(1150, 70);
    x.strokeStyle = '#2a1a10'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(-26, 4); x.lineTo(0, -12); x.lineTo(26, 4); x.stroke();
    x.fillStyle = '#5b4a3a'; x.fillRect(-36, 2, 72, 6); x.fillRect(-36, 222, 72, 7);
    x.fillStyle = '#8a7a5a'; x.fillRect(-32, 8, 64, 214);
    x.fillStyle = '#f3ebd6'; x.fillRect(-26, 20, 52, 190);
    x.fillStyle = 'rgba(200,180,140,0.45)'; circle(x, 10, 56, 13); x.fill();
    x.strokeStyle = '#2a2420'; x.lineWidth = 2.6; x.beginPath(); x.moveTo(-22, 20); x.quadraticCurveTo(-8, 60, -12, 110); x.stroke();
    x.lineWidth = 1;
    for (i = 0; i < 9; i++) { var bx2 = -18 + i * 5, by2 = 22 + i * 3; x.beginPath(); x.moveTo(bx2, by2); x.bezierCurveTo(bx2 + 6, by2 + 40, bx2 + 2, by2 + 90, bx2 + 6 + (i % 3) * 3, by2 + 130 + (i % 2) * 20); x.stroke(); }
    x.fillStyle = '#2a2420'; for (i = 0; i < 26; i++) { x.save(); x.translate(-16 + R() * 40, 50 + R() * 120); x.rotate(R() - 0.5); x.beginPath(); x.ellipse(0, 0, 1.2, 4, 0, 0, TAU); x.fill(); x.restore(); }
    x.fillStyle = P.shu; x.fillRect(12, 184, 10, 10); x.fillStyle = '#f3ebd6'; x.fillRect(14, 188, 6, 2);
    x.restore();
    // サイドボード
    x.fillStyle = 'rgba(30,15,5,0.3)'; x.fillRect(984, 444, 280, 160);
    woodGrain(x, 978, 440, 290, 156, '#5a3622', 111, false);
    x.strokeStyle = SUMI; x.lineWidth = 2.5; x.strokeRect(978, 440, 290, 156);
    woodGrain(x, 970, 430, 306, 14, '#7a4a2c', 112, false); x.strokeStyle = SUMI; x.strokeRect(970, 430, 306, 14);
    x.fillStyle = 'rgba(255,225,180,0.3)'; x.fillRect(970, 430, 306, 2);
    for (i = 0; i < 3; i++) {
      x.strokeStyle = 'rgba(20,10,3,0.6)'; x.lineWidth = 2; x.strokeRect(990 + i * 92, 456, 82, 124);
      x.strokeStyle = 'rgba(255,220,170,0.12)'; x.strokeRect(994 + i * 92, 460, 74, 116);
      x.fillStyle = '#c9a227'; circle(x, i === 2 ? 1188 : 1066 + i * 92, 518, 3.5); x.fill();
    }
    jar(x, R, 1088, 386, 36, 44, '#5a3018'); jar(x, R, 1130, 396, 28, 34, '#9a6a38');
    // 小さな蓄音機
    x.save(); x.translate(1214, 430);
    x.beginPath(); rrect(x, -26, -22, 52, 22, 3); inkFill(x, '#6b3c22', 2);
    x.beginPath(); x.ellipse(0, -24, 22, 4, 0, 0, TAU); inkFill(x, '#1d1a1a', 1.5);
    x.strokeStyle = SUMI; x.lineWidth = 3; x.beginPath(); x.moveTo(16, -24); x.quadraticCurveTo(22, -50, 4, -60); x.stroke();
    x.beginPath(); x.moveTo(4, -60); x.lineTo(-30, -92); x.quadraticCurveTo(-10, -100, 6, -78); x.closePath(); inkFill(x, '#c9a227', 2);
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.moveTo(-24, -88); x.lineTo(-2, -66); x.lineTo(-4, -70); x.closePath(); x.fill();
    x.restore();
  }

  function paintFloorItems(x, R) {
    var i;
    // 鉢植え（左端）
    x.save(); x.translate(26, 604);
    x.beginPath(); x.moveTo(-22, -46); x.lineTo(22, -46); x.lineTo(17, 0); x.lineTo(-17, 0); x.closePath(); inkFill(x, '#7a5a3a', 2.4);
    x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(-20, -44, 40, 5);
    for (i = 0; i < 7; i++) {
      var ang = -PI / 2 + (i - 3) * 0.38, L = 70 + R() * 50, ex = Math.cos(ang) * L * 0.7, ey = -46 + Math.sin(ang) * L;
      x.strokeStyle = '#3a5a26'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(0, -46); x.quadraticCurveTo(ex * 0.3, ey * 0.6, ex, ey); x.stroke();
      x.save(); x.translate(ex, ey); x.rotate(ang + PI / 2 + (R() - 0.5) * 0.6);
      x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-20, -8, -18, -34, 0, -40); x.bezierCurveTo(18, -34, 20, -8, 0, 0);
      inkFill(x, i % 2 ? '#4f7f36' : '#5f9142', 2);
      x.strokeStyle = 'rgba(20,40,10,0.5)'; x.lineWidth = 1.2; line(x, 0, -2, 0, -36);
      x.restore();
    }
    x.restore();
  }

  function paintCounter(x) {
    var i, cx1 = 368, cx2 = 950;
    x.fillStyle = 'rgba(25,12,4,0.35)'; x.fillRect(cx1 - 6, 600, cx2 - cx1 + 14, 12);
    woodGrain(x, cx1, 552, cx2 - cx1, H - 552, '#5c381f', 121, true);
    for (i = 0; i < 5; i++) {
      var pw = (cx2 - cx1 - 32) / 5 - 12, px = cx1 + 22 + i * ((cx2 - cx1 - 32) / 5);
      x.fillStyle = 'rgba(20,10,3,0.3)'; x.fillRect(px, 572, pw, 104);
      woodGrain(x, px + 4, 576, pw - 8, 96, '#6a4226', 130 + i, true, 0.8);
      x.fillStyle = 'rgba(255,220,170,0.15)'; x.fillRect(px, 676, pw, 2);
    }
    // 中央の紋（朱の落款「一」）
    x.save(); x.translate((cx1 + cx2) / 2, 624);
    x.beginPath(); x.arc(0, 0, 30, 0, TAU); inkFill(x, '#2a1a10', 2.4);
    x.save(); x.rotate(-0.06); x.beginPath(); rrect(x, -17, -17, 34, 34, 4); x.fillStyle = P.shu; x.fill();
    x.fillStyle = '#f2ead8'; x.fillRect(-10, -2.5, 20, 6); x.restore();
    x.restore();
    // 真鍮の足かけ
    x.strokeStyle = SUMI; x.lineWidth = 9; line(x, cx1 + 6, 692, cx2 - 6, 692);
    x.strokeStyle = '#c9a227'; x.lineWidth = 5; line(x, cx1 + 6, 692, cx2 - 6, 692);
    x.strokeStyle = 'rgba(255,245,200,0.7)'; x.lineWidth = 1.5; line(x, cx1 + 6, 690.5, cx2 - 6, 690.5);
    for (i = 0; i < 4; i++) { var fx = cx1 + 40 + i * (cx2 - cx1 - 80) / 3; x.fillStyle = '#8a6a1a'; x.fillRect(fx - 3, 692, 6, 18); }
    // 天板
    x.fillStyle = 'rgba(25,12,4,0.45)'; x.fillRect(cx1, 552, cx2 - cx1, 8);
    woodGrain(x, cx1 - 10, 526, cx2 - cx1 + 20, 16, '#a06a3c', 141, false);
    x.fillStyle = 'rgba(255,240,210,0.25)'; x.fillRect(cx1 - 10, 526, cx2 - cx1 + 20, 3);
    woodGrain(x, cx1 - 10, 540, cx2 - cx1 + 20, 13, '#6e4426', 142, false);
    x.strokeStyle = SUMI; x.lineWidth = 3; x.beginPath(); x.moveTo(cx1 - 10, 526); x.lineTo(cx2 + 10, 526); x.lineTo(cx2 + 10, 553); x.lineTo(cx1 - 10, 553); x.closePath(); x.stroke();
    x.lineWidth = 1.5; line(x, cx1 - 10, 540, cx2 + 10, 540);
    x.lineWidth = 3; line(x, cx1, 553, cx1, H); line(x, cx2, 553, cx2, H);
  }

  // 左の小卓（客のカップを置く。天板の上面 y≈616）
  function paintTable(x) {
    var cx = 345, ty = 618;
    x.fillStyle = 'rgba(25,12,4,0.35)'; x.beginPath(); x.ellipse(cx + 4, 704, 44, 8, 0, 0, TAU); x.fill();
    // 脚
    x.beginPath(); x.moveTo(cx - 7, ty + 10); x.lineTo(cx - 9, 690); x.lineTo(cx + 9, 690); x.lineTo(cx + 7, ty + 10); x.closePath(); inkFill(x, '#3a2416', 2.5);
    x.beginPath(); x.ellipse(cx, 698, 36, 8, 0, 0, TAU); inkFill(x, '#3a2416', 2.5);
    x.fillStyle = 'rgba(255,220,170,0.15)'; x.fillRect(cx - 5, ty + 14, 3, 70);
    // 天板（大理石）
    x.beginPath(); x.ellipse(cx, ty + 6, 74, 15, 0, 0, TAU); inkFill(x, '#3e2616', 3);
    x.beginPath(); x.ellipse(cx, ty, 74, 15, 0, 0, TAU);
    var g = x.createLinearGradient(cx - 74, 0, cx + 74, 0); g.addColorStop(0, '#e8e2d6'); g.addColorStop(0.5, '#fbf8f0'); g.addColorStop(1, '#d8d0c0');
    inkFill(x, g, 3);
    x.save(); x.beginPath(); x.ellipse(cx, ty, 72, 13, 0, 0, TAU); x.clip();
    x.strokeStyle = 'rgba(120,110,100,0.35)'; x.lineWidth = 1;
    x.beginPath(); x.moveTo(cx - 60, ty - 8); x.bezierCurveTo(cx - 30, ty + 2, cx - 10, ty - 6, cx + 20, ty + 10); x.stroke();
    x.beginPath(); x.moveTo(cx + 10, ty - 12); x.bezierCurveTo(cx + 30, ty - 2, cx + 40, ty - 8, cx + 66, ty + 2); x.stroke();
    x.restore();
  }

  function paintRoom(x) {
    var R = mulberry(77);
    x.lineJoin = 'round'; x.lineCap = 'round';
    paintWalls(x, R); paintWindow(x, R); paintBackBar(x, R); paintRightWall(x, R); paintFloorItems(x, R); paintCounter(x); paintTable(x);
  }

  function ensureRoom(ctx) {
    var s = Math.min(2, Math.max(1, Math.round(devScale(ctx) * 4) / 4));
    if (room.cv && room.s === s) return room.cv;
    var cv = makeCanvas(W * s, H * s), x = cv.getContext('2d');
    x.scale(s, s);
    paintRoom(x);
    x.globalCompositeOperation = 'destination-out';  // 外が見えるガラスを抜く
    PANES.forEach(function (p) { x.fillRect(p.x, p.y, p.w, p.h); });
    x.globalCompositeOperation = 'source-over';
    room.cv = cv; room.s = s;
    return cv;
  }

  // 時間帯: ph 0 朝 → 0.5 昼 → 1 夕。1 を超えると夜（エンディング用、1.3 で深夜）
  var SKY = [
    { p: 0.0, top: '#8fb8e0', bot: '#f6dcb4', sun: '#fff1c8', light: 0.85, warm: '#ffe2b0', tintA: 0.05 },
    { p: 0.45, top: '#6aa6e4', bot: '#d4ebf7', sun: '#ffffff', light: 1.0, warm: '#fff4dc', tintA: 0.0 },
    { p: 0.8, top: '#6a6aa8', bot: '#f6a868', sun: '#ffd08a', light: 0.8, warm: '#ffb070', tintA: 0.14 },
    { p: 1.0, top: '#2e3068', bot: '#d0705a', sun: '#ff9a5a', light: 0.45, warm: '#ff9060', tintA: 0.22 },
    { p: 1.3, top: '#0c1030', bot: '#2a3060', sun: '#f4f0d8', light: 0.12, warm: '#8090c0', tintA: 0.32 }
  ];
  function skyAt(ph) {
    ph = clamp(ph, 0, 1.3);
    for (var i = 0; i < SKY.length - 1; i++) {
      if (ph <= SKY[i + 1].p) {
        var a = SKY[i], b = SKY[i + 1], k = sm((ph - a.p) / (b.p - a.p));
        return { top: mix(a.top, b.top, k), bot: mix(a.bot, b.bot, k), sun: mix(a.sun, b.sun, k), light: lerp(a.light, b.light, k), warm: mix(a.warm, b.warm, k), tintA: lerp(a.tintA, b.tintA, k), ph: ph };
      }
    }
    var z = SKY[SKY.length - 1]; return { top: z.top, bot: z.bot, sun: z.sun, light: z.light, warm: z.warm, tintA: z.tintA, ph: ph };
  }

  // 窓の外（毎フレーム、ガラスで切り抜き）
  function drawOutside(ctx, t, sky) {
    var i, ph = sky.ph, night = clamp((ph - 0.95) / 0.3, 0, 1);
    ctx.save();
    ctx.beginPath(); PANES.forEach(function (p) { ctx.rect(p.x, p.y, p.w, p.h); }); ctx.clip();
    var g = ctx.createLinearGradient(0, 160, 0, 400); g.addColorStop(0, sky.top); g.addColorStop(1, sky.bot);
    ctx.fillStyle = g; ctx.fillRect(WIN.x, 150, WIN.w, 260);
    if (night > 0) { for (i = 0; i < 30; i++) { ctx.fillStyle = 'rgba(255,255,240,' + (night * (0.4 + 0.6 * Math.abs(Math.sin(t * 1.3 + i)))).toFixed(3) + ')'; ctx.fillRect(60 + hash(i) * 250, 160 + hash(i + 50) * 120, 1.6, 1.6); } }
    // 太陽 / 月（朝は左下 → 昼は上 → 夕は右下 → 夜は月）
    var sk = clamp(ph, 0, 1), sxp, syp;
    if (ph > 1) { sxp = lerp(250, 120, (ph - 1) / 0.3); syp = lerp(320, 196, (ph - 1) / 0.3); }
    else { sxp = lerp(80, 290, sk); syp = 340 - Math.sin(sk * PI) * 170; }
    var sr = ph > 1 ? 14 : 18;
    var sg = ctx.createRadialGradient(sxp, syp, sr * 0.5, sxp, syp, sr * 5);
    sg.addColorStop(0, rgba(sky.sun, 0.6)); sg.addColorStop(1, rgba(sky.sun, 0));
    ctx.fillStyle = sg; ctx.fillRect(sxp - sr * 5, syp - sr * 5, sr * 10, sr * 10);
    ctx.fillStyle = sky.sun; circle(ctx, sxp, syp, sr); ctx.fill();
    if (night > 0.05) { ctx.fillStyle = sky.top; ctx.globalAlpha = night; circle(ctx, sxp + 6, syp - 4, sr * 0.85); ctx.fill(); ctx.globalAlpha = 1; }
    for (i = 0; i < 4; i++) {
      var cxp = 40 + ((t * (4 + i) + i * 97) % 330), cyp = 180 + i * 26;
      ctx.fillStyle = rgba(mix('#ffffff', sky.bot, 0.3 + night * 0.5), 0.75 - night * 0.5);
      ctx.beginPath(); ctx.ellipse(cxp, cyp, 26, 7, 0, 0, TAU); ctx.ellipse(cxp + 14, cyp - 5, 15, 7, 0, 0, TAU); ctx.ellipse(cxp - 12, cyp - 3, 12, 6, 0, 0, TAU); ctx.fill();
    }
    // 向かいの家並み
    var lt = sky.light, roof = mix('#3a4660', '#0d1020', 1 - lt), wall = mix('#c8b490', '#20243a', 1 - lt);
    [[50, 318, 70], [118, 300, 64], [176, 326, 58], [228, 296, 80], [300, 316, 40]].forEach(function (hs, k) {
      ctx.fillStyle = wall; ctx.fillRect(hs[0], hs[1], hs[2], 120);
      ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(hs[0] - 8, hs[1] + 4); ctx.lineTo(hs[0] + hs[2] / 2, hs[1] - 22); ctx.lineTo(hs[0] + hs[2] + 8, hs[1] + 4); ctx.closePath(); ctx.fill();
      var lit = clamp((ph - 0.7) / 0.3, 0, 1) * (hash(k) > 0.3 ? 1 : 0.3);
      ctx.fillStyle = lit > 0.05 ? rgba('#ffd27a', 0.3 + 0.7 * lit) : rgba('#2a3040', 0.6);
      ctx.fillRect(hs[0] + hs[2] * 0.25, hs[1] + 18, 10, 12); ctx.fillRect(hs[0] + hs[2] * 0.6, hs[1] + 18, 10, 12);
    });
    // 通りと柳
    ctx.fillStyle = mix('#a89a80', '#1a1c28', 1 - lt); ctx.fillRect(WIN.x, 372, WIN.w, 40);
    var trunk = mix('#4a3a2a', '#0a0a10', 1 - lt), leaf = mix('#6f9a48', '#1c2a1e', 1 - lt);
    ctx.lineCap = 'round';
    ctx.strokeStyle = trunk; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(250, 410); ctx.quadraticCurveTo(240, 300, 262, 190); ctx.stroke();
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(256, 250); ctx.quadraticCurveTo(220, 200, 190, 176); ctx.stroke();
    ctx.strokeStyle = leaf; ctx.lineWidth = 2;
    for (i = 0; i < 16; i++) {
      var ax = 176 + i * 9, ay = 170 + Math.abs(i - 8) * 3, L = 100 + (i % 4) * 26, sw = Math.sin(t * 1.1 + i * 0.6) * 6;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(ax + (i - 8) * 2 + sw * 0.4, ay + L * 0.5, ax + (i - 8) * 0.6 + sw, ay + L); ctx.stroke();
    }
    if (ph > 0.85) { var la = clamp((ph - 0.85) / 0.2, 0, 1); var lg = ctx.createRadialGradient(120, 330, 2, 120, 330, 40); lg.addColorStop(0, rgba('#ffe0a0', 0.8 * la)); lg.addColorStop(1, rgba('#ffe0a0', 0)); ctx.fillStyle = lg; ctx.fillRect(80, 290, 80, 80); }
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    PANES.forEach(function (p) { ctx.beginPath(); ctx.moveTo(p.x + p.w * 0.15, p.y); ctx.lineTo(p.x + p.w * 0.45, p.y); ctx.lineTo(p.x + p.w * 0.1, p.y + p.h); ctx.lineTo(p.x - p.w * 0.2, p.y + p.h); ctx.closePath(); ctx.fill(); });
    ctx.restore();
  }

  function lampGlow(ctx, x, y, r, a, col) {
    if (a <= 0.01) return;
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(col, 0.55 * a)); g.addColorStop(0.35, rgba(col, 0.18 * a)); g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function drawLampShade(ctx, x, y, on) {
    ctx.strokeStyle = '#1d140c'; ctx.lineWidth = 2; line(ctx, x, 28, x, y - 14);
    ctx.fillStyle = '#c9a227'; ctx.fillRect(x - 5, y - 16, 10, 6);
    ctx.beginPath(); ctx.moveTo(x - 6, y - 12); ctx.bezierCurveTo(x - 30, y - 8, x - 34, y + 6, x - 36, y + 12); ctx.lineTo(x + 36, y + 12); ctx.bezierCurveTo(x + 34, y + 6, x + 30, y - 8, x + 6, y - 12); ctx.closePath();
    var g = ctx.createLinearGradient(x - 36, 0, x + 36, 0);
    g.addColorStop(0, mix('#6a4018', '#e8a040', on)); g.addColorStop(0.5, mix('#98642a', '#ffd88a', on)); g.addColorStop(1, mix('#4a2c10', '#d08a30', on));
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y + 12, 36, 5, 0, 0, TAU); ctx.fillStyle = mix('#3a2810', '#fff2c0', on); ctx.fill(); ctx.stroke();
  }
  function drawLantern(ctx, t, x, y, lit) {
    ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(30,15,5,0.3)'; ctx.beginPath(); ctx.ellipse(2, 1, 20, 4, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(-13, -14); ctx.lineTo(13, -14); ctx.lineTo(16, 0); ctx.closePath(); inkFill(ctx, '#7a5a2a', 2.2);
    ctx.beginPath(); ctx.ellipse(0, -36, 13, 20, 0, 0, TAU);
    ctx.fillStyle = lit > 0.01 ? rgba('#ffe8b0', 0.25 + 0.5 * lit) : 'rgba(230,240,240,0.3)'; ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 2; ctx.stroke();
    if (lit > 0.01) {
      var fl = 1 + Math.sin(t * 17) * 0.08 + Math.sin(t * 7.3) * 0.06;
      ctx.fillStyle = rgba('#ffb040', lit); ctx.beginPath(); ctx.ellipse(0, -34, 4 * fl, 9 * fl, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#fff6d0', lit); ctx.beginPath(); ctx.ellipse(0, -32, 2, 5 * fl, 0, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(-8, -48, 2.5, 18);
    ctx.beginPath(); rrect(ctx, -9, -60, 18, 6, 2); inkFill(ctx, '#7a5a2a', 2);
    ctx.strokeStyle = SUMI; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -60, 12, PI * 1.1, PI * 1.9); ctx.stroke();
    ctx.restore();
  }
  function drawSiphon(ctx, t, x, y, lit) {
    var i;
    ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round';
    ctx.beginPath(); rrect(ctx, -26, -6, 52, 6, 2); inkFill(ctx, '#3a2a1a', 1.8);
    ctx.strokeStyle = SUMI; ctx.lineWidth = 3; line(ctx, 18, -6, 18, -110); ctx.strokeStyle = '#8a8478'; ctx.lineWidth = 1.5; line(ctx, 18, -6, 18, -110);
    ctx.beginPath(); ctx.ellipse(0, -16, 11, 10, 0, 0, TAU); ctx.fillStyle = 'rgba(220,235,240,0.5)'; ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 1.8; ctx.stroke();
    var fl = 1 + Math.sin(t * 19) * 0.1;
    ctx.fillStyle = rgba('#7ab0ff', 0.75 * lit); ctx.beginPath(); ctx.ellipse(0, -31, 3.5 * fl, 6 * fl, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba('#ffd080', 0.8 * lit); ctx.beginPath(); ctx.ellipse(0, -33, 2, 3.5 * fl, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -58, 18, 0, TAU); ctx.fillStyle = 'rgba(220,235,240,0.35)'; ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = '#4a2a16'; ctx.fillRect(-20, -60, 40, 22);
    for (i = 0; i < 5; i++) { var q = (t * 0.8 + hash(i)) % 1; ctx.fillStyle = 'rgba(255,230,200,0.5)'; circle(ctx, -8 + hash(i + 1) * 16, -42 - q * 18, 1.2); ctx.fill(); }
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, -58, 18, 0, TAU); ctx.strokeStyle = SUMI; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-3, -74); ctx.lineTo(-3, -84); ctx.lineTo(-14, -94); ctx.lineTo(-14, -124); ctx.lineTo(14, -124); ctx.lineTo(14, -94); ctx.lineTo(3, -84); ctx.lineTo(3, -74);
    ctx.fillStyle = 'rgba(220,235,240,0.35)'; ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(-10, -120, 2.5, 22); ctx.fillRect(-12, -66, 2.5, 10);
    ctx.strokeStyle = SUMI; ctx.lineWidth = 2.5; line(ctx, 14, -100, 18, -100);
    ctx.restore();
  }

  // 停電の暗さ（低解像度のマスク。拡大して重ねるので軽い）
  var MASK = { cv: null, x: null, key: '' };
  var MW = 320, MH = 180;
  function darkLights(t, ph) {
    var day = clamp(skyAt(ph).light, 0, 1), fl = 1 + Math.sin(t * 13) * 0.03 + Math.sin(t * 5.1) * 0.03;
    return [
      { x: ST.lantern.x, y: ST.lantern.y - 36, r: 300 * fl, a: 1 },
      { x: SIPHON.x, y: SIPHON.y - 34, r: 110 * fl, a: 0.8 },
      { x: 185, y: 280, r: 280, a: 0.5 * day }
    ];
  }
  function buildMask(t, dark, ph) {
    if (!MASK.cv) { MASK.cv = makeCanvas(MW, MH); MASK.x = MASK.cv.getContext('2d'); }
    var x = MASK.x, sx = MW / W;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, MW, MH);
    x.fillStyle = rgba(P.night, 0.86 * dark); x.fillRect(0, 0, MW, MH);
    x.globalCompositeOperation = 'destination-out';
    darkLights(t, ph).forEach(function (L) {
      if (L.a <= 0.01) return;
      var g = x.createRadialGradient(L.x * sx, L.y * sx, 0, L.x * sx, L.y * sx, L.r * sx);
      g.addColorStop(0, 'rgba(0,0,0,' + (0.95 * L.a) + ')'); g.addColorStop(0.45, 'rgba(0,0,0,' + (0.55 * L.a) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, MW, MH);
    });
    x.globalCompositeOperation = 'source-over';
    MASK.key = t + ':' + dark + ':' + ph;
    return MASK.cv;
  }
  function getMask(t, dark, ph) { return MASK.key === t + ':' + dark + ':' + ph ? MASK.cv : buildMask(t, dark, ph); }

  // 人物や作業台を暗がりに沈める（停電）。bounds の範囲を別 canvas に描き、マスクを source-atop で重ねてから戻す
  var scratch = { cv: null, x: null };
  function withDark(ctx, t, dark, bx, by, bw, bh, draw) {
    if (!(dark > 0.01) || typeof document === 'undefined') { draw(ctx); return; }
    var s = Math.min(2, devScale(ctx)), pw = Math.ceil(bw * s), ph = Math.ceil(bh * s);
    if (!scratch.cv) { scratch.cv = makeCanvas(pw, ph); scratch.x = scratch.cv.getContext('2d'); }
    if (scratch.cv.width < pw || scratch.cv.height < ph) { scratch.cv.width = Math.max(scratch.cv.width, pw); scratch.cv.height = Math.max(scratch.cv.height, ph); scratch.x = scratch.cv.getContext('2d'); }
    var x = scratch.x;
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    x.clearRect(0, 0, pw + 2, ph + 2);
    x.setTransform(s, 0, 0, s, -bx * s, -by * s);
    draw(x);
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-atop';
    var m = getMask(t, dark, lastPhase), k = MW / W;
    x.drawImage(m, bx * k, by * k, bw * k, bh * k, 0, 0, pw, ph);
    x.globalCompositeOperation = 'source-over';
    ctx.drawImage(scratch.cv, 0, 0, pw, ph, bx, by, bw, bh);
  }

  // 背景は全面の合成（部屋・色かぶり・ランプの光・停電の暗さ）が重なって GPU に重いので、
  // 画面解像度の canvas に描いておき、BG.hz 回/秒だけ描き直す（それ以外のフレームは 1 枚貼るだけ）。
  // 振り子・ほこり・炎など背景の動きはこの間隔でコマ送りになる。時間帯・停電・日が大きく変わったら即描き直す。
  var BG = { cv: null, x: null, s: 0, t: -1, ph: -1, dark: -1, day: -1, hz: 30 };
  function setBackgroundRate(hz) { BG.hz = Math.max(0, num(hz, 30)); BG.t = -1; }
  function drawBackground(ctx, t, o) {
    o = o || {};
    t = num(t, 0);
    var ph = clamp(num(o.dayPhase, 0.3), 0, 1.3), dark = clamp(num(o.dark, 0), 0, 1), day = Math.max(1, Math.round(num(o.day, 1)));
    lastDark = dark; lastPhase = ph;
    if (!(BG.hz > 0) || typeof document === 'undefined') { paintBackground(ctx, t, ph, dark, day); return; }
    var s = Math.min(2, Math.max(1, Math.round(devScale(ctx) * 4) / 4));
    if (!BG.cv || BG.s !== s) { BG.cv = makeCanvas(W * s, H * s); BG.x = BG.cv.getContext('2d'); BG.s = s; BG.t = -1; }
    if (BG.t < 0 || t < BG.t || t - BG.t >= 1 / BG.hz - 1e-4 || day !== BG.day || Math.abs(ph - BG.ph) > 0.05 || Math.abs(dark - BG.dark) > 0.04) {
      var x = BG.x;
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
      x.clearRect(0, 0, BG.cv.width, BG.cv.height);
      x.setTransform(s, 0, 0, s, 0, 0);
      paintBackground(x, t, ph, dark, day);
      BG.t = t; BG.ph = ph; BG.dark = dark; BG.day = day;
    }
    ctx.drawImage(BG.cv, 0, 0, W, H);
  }
  function paintBackground(ctx, t, ph, dark, day) {
    var sky = skyAt(ph), i;
    ctx.save();
    drawOutside(ctx, t, sky);
    ctx.drawImage(ensureRoom(ctx), 0, 0, W, H);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = rgba(sky.warm, 0.16 * sky.light); ctx.fillRect(TRANSOM.x, TRANSOM.y, TRANSOM.w, TRANSOM.h);
    // 窓からの光の筋（太陽の位置で傾く）と床の陽だまり
    var sunX = ph > 1 ? 0.5 : clamp(ph, 0, 1), beamA = (0.2 * sky.light) * (1 - clamp((ph - 0.95) / 0.2, 0, 1)) * (1 - dark);
    if (beamA > 0.01) {
      var dx = lerp(0.9, -0.2, sunX);
      PANES.forEach(function (p, k) {
        var y1 = 640 + (k > 1 ? 30 : 0), len = y1 - (p.y + p.h);
        var g2 = ctx.createLinearGradient(0, p.y, 0, y1);
        g2.addColorStop(0, rgba(sky.warm, beamA * 0.22)); g2.addColorStop(1, rgba(sky.warm, 0));
        ctx.fillStyle = g2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y + p.h * 0.2); ctx.lineTo(p.x + p.w, p.y + p.h * 0.2);
        ctx.lineTo(p.x + p.w + dx * (len + p.h), y1); ctx.lineTo(p.x + dx * (len + p.h), y1); ctx.closePath(); ctx.fill();
      });
      ctx.fillStyle = rgba(sky.warm, beamA * 0.35);
      for (i = 0; i < 2; i++) {
        var fx0 = 62 + i * 130 + dx * 260;
        ctx.beginPath(); ctx.moveTo(fx0, 622); ctx.lineTo(fx0 + 116, 622); ctx.lineTo(fx0 + 116 + dx * 60, 700); ctx.lineTo(fx0 + dx * 60, 700); ctx.closePath(); ctx.fill();
      }
      for (i = 0; i < 26; i++) {
        var q = (t * 0.03 + hash(i * 3.1)) % 1, by0 = 170 + q * 420, bx0 = 70 + hash(i) * 230 + dx * (by0 - 170) * 0.8 + Math.sin(t * 0.7 + i) * 8;
        ctx.fillStyle = rgba('#fff6dc', beamA * 2.2 * Math.sin(q * PI) * (0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i))));
        circle(ctx, bx0, by0, 1 + hash(i + 7) * 1.4); ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    // 時計（8 時 → 18 時、夜は 21 時）
    var hour = ph > 1 ? lerp(18, 21.5, (ph - 1) / 0.3) : lerp(8, 18, ph), mm = (hour % 1) * 60;
    var ha = ((hour % 12) / 12) * TAU - PI / 2, ma = (mm / 60) * TAU - PI / 2;
    ctx.save(); ctx.translate(CLOCK.x, CLOCK.y); ctx.strokeStyle = SUMI;
    ctx.lineWidth = 3.5; line(ctx, 0, 0, Math.cos(ha) * 17, Math.sin(ha) * 17);
    ctx.lineWidth = 2.2; line(ctx, 0, 0, Math.cos(ma) * 26, Math.sin(ma) * 26);
    ctx.fillStyle = P.shu; circle(ctx, 0, 0, 3); ctx.fill();
    ctx.restore();
    var pa = Math.sin(t * PI) * 0.22;
    ctx.save(); ctx.translate(CLOCK.x, 190); ctx.rotate(pa);
    ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 2; line(ctx, 0, 0, 0, 86);
    ctx.beginPath(); ctx.arc(0, 92, 11, 0, TAU); inkFill(ctx, '#e0b840', 2);
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; circle(ctx, -3, 89, 3); ctx.fill();
    ctx.restore();
    // 日めくり（営業◯日目）
    ctx.save(); ctx.translate(1150, 330);
    ctx.fillStyle = 'rgba(40,20,5,0.25)'; ctx.fillRect(-26, -26, 56, 64);
    ctx.beginPath(); rrect(ctx, -30, -30, 56, 64, 3); inkFill(ctx, '#fbf7ee', 2);
    ctx.fillStyle = P.shu; ctx.fillRect(-30, -30, 56, 13);
    ctx.fillStyle = '#fbf7ee'; ctx.font = '700 9px ' + FONT_SANS; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('営業', -2, -23);
    ctx.fillStyle = SUMI; ctx.font = '700 30px ' + FONT_BRUSH; ctx.fillText(String(day), -2, 6);
    ctx.font = '700 9px ' + FONT_SANS; ctx.fillText('日目', -2, 26);
    ctx.restore();
    drawSiphon(ctx, t, SIPHON.x, SIPHON.y, 1);
    var lampOn = (1 - dark) * clamp(0.55 + 0.45 * clamp((ph - 0.55) / 0.45, 0, 1) + (ph > 1 ? 0.2 : 0), 0, 1);
    LAMPS.forEach(function (L) { drawLampShade(ctx, L.x, L.y, lampOn); });
    var lanternLit = clamp(Math.max(dark * 1.4, (ph - 0.75) * 3), 0, 1);
    drawLantern(ctx, t, ST.lantern.x, ST.lantern.y, lanternLit);
    // 時間帯の色かぶり
    if (sky.tintA > 0.005) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = rgba(sky.warm, sky.tintA * 1.6); ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalCompositeOperation = 'lighter';
    LAMPS.forEach(function (L) {
      lampGlow(ctx, L.x, L.y + 14, 200, lampOn * 0.55, '#ffcf7a');
      if (lampOn > 0.02) {
        var g3 = ctx.createLinearGradient(0, L.y + 12, 0, L.y + 330);
        g3.addColorStop(0, rgba('#ffd890', 0.14 * lampOn)); g3.addColorStop(1, rgba('#ffd890', 0));
        ctx.fillStyle = g3; ctx.beginPath(); ctx.moveTo(L.x - 34, L.y + 12); ctx.lineTo(L.x + 34, L.y + 12); ctx.lineTo(L.x + 120, L.y + 330); ctx.lineTo(L.x - 120, L.y + 330); ctx.closePath(); ctx.fill();
      }
    });
    lampGlow(ctx, ST.lantern.x, ST.lantern.y - 36, 150, lanternLit * (0.8 + 0.1 * Math.sin(t * 11)), '#ffb860');
    lampGlow(ctx, SIPHON.x, SIPHON.y - 31, 50, 0.6, '#8ab8ff');
    ctx.globalCompositeOperation = 'source-over';
    if (dark > 0.01) ctx.drawImage(getMask(t, dark, ph), 0, 0, MW, MH, 0, 0, W, H);
    ctx.restore();
  }

  // ================================================================ 顔（共通）
  // 頭の半径 0.5 の単位系、頭の中心が原点。いちやなぎ一閃の哲平と同じ描き方（点の目＋白い光、短い眉、朱の頬）
  // f = { L: 顔の向き, ey, sp: 目の間隔の半分, eye, brow: -1 怒 … 0 … +1 困, browY, mouth, my, mw, blush, red, blink, t }
  var LW = 0.045; // 顔の線の太さ
  function drawEye(ctx, x, y, kind, side, f) {
    var t = f.t || 0;
    ctx.fillStyle = SUMI; ctx.strokeStyle = SUMI; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var lk = f.lookX || 0, lky = f.lookY || 0;
    switch (kind) {
      case 'blink':
        ctx.lineWidth = LW; ctx.beginPath(); ctx.arc(x, y - 0.035, 0.065, PI * 0.22, PI * 0.78); ctx.stroke(); break;
      case 'happy': // ∩
        ctx.lineWidth = LW * 1.05; ctx.beginPath(); ctx.arc(x, y + 0.035, 0.065, PI * 1.12, PI * 1.88); ctx.stroke(); break;
      case 'smug': // 満足げに閉じる ‿
        ctx.lineWidth = LW; ctx.beginPath(); ctx.arc(x, y - 0.05, 0.07, PI * 0.18, PI * 0.82); ctx.stroke();
        ctx.lineWidth = LW * 0.6; line(ctx, x + side * 0.065, y - 0.02, x + side * 0.095, y - 0.045); break;
      case 'squeeze': // > <
        ctx.lineWidth = LW; ctx.beginPath();
        ctx.moveTo(x - side * 0.06, y - 0.06); ctx.lineTo(x + side * 0.05, y); ctx.lineTo(x - side * 0.06, y + 0.06); ctx.stroke(); break;
      case 'wide':
        ctx.beginPath(); ctx.ellipse(x, y, 0.085, 0.1, 0, 0, TAU); ctx.fillStyle = '#fffdf6'; ctx.fill(); ctx.lineWidth = LW * 0.7; ctx.stroke();
        ctx.fillStyle = SUMI; circle(ctx, x + lk * 0.02, y + 0.01, 0.036); ctx.fill(); break;
      case 'half':
        ctx.save(); ctx.beginPath(); ctx.rect(x - 0.1, y - 0.01, 0.2, 0.2); ctx.clip();
        ctx.beginPath(); ctx.ellipse(x, y, 0.05, 0.075, 0, 0, TAU); ctx.fill(); ctx.restore();
        ctx.lineWidth = LW; line(ctx, x - 0.07, y - 0.012, x + 0.07, y - 0.012); break;
      case 'focus':
        ctx.beginPath(); ctx.ellipse(x + lk * 0.015, y + 0.005, 0.054, 0.046, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; circle(ctx, x + lk * 0.015 + 0.016, y - 0.012, 0.014); ctx.fill();
        ctx.lineWidth = LW * 0.8; line(ctx, x - 0.07, y - 0.05, x + 0.07, y - 0.05); break;
      case 'angry':
        ctx.beginPath(); ctx.ellipse(x, y + 0.01, 0.048, 0.06, 0, 0, TAU); ctx.fill();
        ctx.lineWidth = LW * 0.9; line(ctx, x - side * 0.08, y - 0.08, x + side * 0.06, y - 0.03); break;
      case 'sad':
        ctx.beginPath(); ctx.ellipse(x, y + 0.01, 0.048, 0.072, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; circle(ctx, x + 0.015, y - 0.02, 0.018); ctx.fill();
        ctx.lineWidth = LW * 0.8; line(ctx, x - side * 0.07, y - 0.06, x + side * 0.06, y - 0.09); break;
      case 'shine': // キラキラ（大好物を前にした客）
        ctx.beginPath(); ctx.ellipse(x, y, 0.06, 0.085, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; circle(ctx, x + 0.02, y - 0.03, 0.024); ctx.fill(); circle(ctx, x - 0.018, y + 0.03, 0.012); ctx.fill(); break;
      case 'teary': // うるうる（しょんぼりでもどこかコミカル）
        ctx.beginPath(); ctx.ellipse(x, y, 0.064, 0.088, 0, 0, TAU); ctx.fill();
        ctx.save(); ctx.clip(); ctx.fillStyle = 'rgba(120,180,230,0.55)'; ctx.fillRect(x - 0.08, y + 0.01 + Math.sin(t * 9) * 0.008, 0.16, 0.1); ctx.restore();
        ctx.fillStyle = '#fff'; circle(ctx, x + 0.02, y - 0.035, 0.024); ctx.fill(); circle(ctx, x - 0.02, y + 0.03, 0.013); ctx.fill();
        break;
      case 'dots': // 糸目（おばあさん）
        ctx.lineWidth = LW; ctx.beginPath(); ctx.arc(x, y + 0.02, 0.06, PI * 1.15, PI * 1.85); ctx.stroke(); break;
      default: // dot
        ctx.beginPath(); ctx.ellipse(x + lk * 0.012, y + lky * 0.012, 0.05, 0.078, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; circle(ctx, x + lk * 0.012 + 0.016, y - 0.03, 0.019); ctx.fill();
    }
  }
  function drawMouth(ctx, kind, mx, my, w, t) {
    ctx.strokeStyle = SUMI; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = LW * 0.9;
    w = w || 1;
    switch (kind) {
      case 'grin':
        ctx.beginPath(); ctx.moveTo(mx - 0.11 * w, my - 0.03); ctx.quadraticCurveTo(mx, my + 0.16, mx + 0.11 * w, my - 0.03); ctx.closePath();
        ctx.fillStyle = '#8f1f12'; ctx.fill();
        ctx.save(); ctx.clip(); ctx.fillStyle = '#e8786a'; ctx.beginPath(); ctx.ellipse(mx, my + 0.08, 0.06 * w, 0.04, 0, 0, TAU); ctx.fill(); ctx.restore();
        ctx.lineWidth = LW * 0.7; ctx.stroke(); break;
      case 'frown':
        ctx.beginPath(); ctx.arc(mx, my + 0.07, 0.065 * w, PI * 1.22, PI * 1.78); ctx.stroke(); break;
      case 'o':
        ctx.beginPath(); ctx.ellipse(mx, my + 0.01, 0.03, 0.038, 0, 0, TAU); ctx.fillStyle = '#8f1f12'; ctx.fill(); ctx.lineWidth = LW * 0.6; ctx.stroke(); break;
      case 'O':
        ctx.beginPath(); ctx.ellipse(mx, my + 0.03, 0.055, 0.075, 0, 0, TAU); ctx.fillStyle = '#8f1f12'; ctx.fill(); ctx.lineWidth = LW * 0.7; ctx.stroke(); break;
      case 'flat':
        line(ctx, mx - 0.05 * w, my + 0.01, mx + 0.05 * w, my + 0.01); break;
      case 'wavy':
        ctx.beginPath(); ctx.moveTo(mx - 0.08 * w, my + 0.01);
        for (var i = 1; i <= 4; i++) ctx.quadraticCurveTo(mx - 0.08 * w + (i - 0.5) * 0.04 * w, my + (i % 2 ? -0.035 : 0.045), mx - 0.08 * w + i * 0.04 * w, my + 0.01);
        ctx.stroke(); break;
      case 'smirk':
        ctx.beginPath(); ctx.moveTo(mx - 0.07 * w, my); ctx.quadraticCurveTo(mx, my + 0.06, mx + 0.08 * w, my - 0.04); ctx.stroke(); break;
      case 'tongue': // 集中してちょっと舌が出る
        line(ctx, mx - 0.045, my + 0.01, mx + 0.04, my + 0.01);
        ctx.beginPath(); ctx.ellipse(mx + 0.03, my + 0.035, 0.022, 0.028, 0.3, 0, PI); ctx.fillStyle = '#e8786a'; ctx.fill(); ctx.lineWidth = LW * 0.55; ctx.stroke(); break;
      case 'hum': // 鼻歌
        var k = 0.6 + 0.4 * Math.abs(Math.sin(t * 6));
        ctx.beginPath(); ctx.ellipse(mx, my + 0.015, 0.03 * k + 0.008, 0.032 * k + 0.008, 0, 0, TAU); ctx.fillStyle = '#8f1f12'; ctx.fill(); ctx.lineWidth = LW * 0.6; ctx.stroke(); break;
      case 'cat': // ω
        ctx.beginPath(); ctx.arc(mx - 0.035, my, 0.035, 0.1, PI - 0.1); ctx.arc(mx + 0.035, my, 0.035, 0.1, PI - 0.1); ctx.stroke(); break;
      case 'zig':
        ctx.beginPath(); ctx.moveTo(mx - 0.08 * w, my + 0.03); ctx.lineTo(mx - 0.04 * w, my - 0.01); ctx.lineTo(mx, my + 0.03); ctx.lineTo(mx + 0.04 * w, my - 0.01); ctx.lineTo(mx + 0.08 * w, my + 0.03); ctx.stroke(); break;
      case 'sip': // カップに口をつける
        ctx.beginPath(); ctx.ellipse(mx, my + 0.01, 0.025, 0.02, 0, 0, TAU); ctx.fillStyle = '#8f1f12'; ctx.fill(); break;
      case 'none': break;
      default: // smile
        ctx.beginPath(); ctx.arc(mx, my - 0.05, 0.075 * w, PI * 0.22, PI * 0.78); ctx.stroke();
    }
  }
  function drawBrows(ctx, ex1, ex2, by, b, side) {
    ctx.strokeStyle = SUMI; ctx.lineWidth = LW * 1.05; ctx.lineCap = 'round';
    var xs = [ex1, ex2];
    for (var i = 0; i < 2; i++) {
      var s = i ? 1 : -1, x = xs[i];
      var inX = x - s * 0.06, outX = x + s * 0.065;
      var inY = by - b * 0.045, outY = by + b * 0.012;
      ctx.beginPath(); ctx.moveTo(inX, inY); ctx.quadraticCurveTo(x, Math.min(inY, outY) - 0.012, outX, outY); ctx.stroke();
    }
  }
  function drawFace(ctx, f) {
    var L = f.L || 0, ey = f.ey == null ? 0.06 : f.ey, sp = f.sp || 0.17, t = f.t || 0;
    var ex1 = L - sp, ex2 = L + sp, eye = f.eye || 'dot';
    if (f.blink && /^(dot|focus|wide|half|angry|sad|shine)$/.test(eye)) eye = 'blink';
    if (f.red > 0) { ctx.fillStyle = rgba(P.shu, 0.3 * f.red); circle(ctx, L * 0.5, 0.05, 0.46); ctx.fill(); }
    if (f.blush > 0) {
      ctx.fillStyle = rgba(P.shu, 0.42 * clamp(f.blush, 0, 1.3));
      ctx.beginPath(); ctx.ellipse(ex1 - 0.055, ey + 0.135, 0.075, 0.045, 0, 0, TAU); ctx.ellipse(ex2 + 0.055, ey + 0.135, 0.075, 0.045, 0, 0, TAU); ctx.fill();
    }
    drawEye(ctx, ex1, ey, eye, -1, f); drawEye(ctx, ex2, ey, f.eyeR || eye, 1, f);
    if (f.brow != null) drawBrows(ctx, ex1, ex2, ey - 0.155 + (f.browY || 0) - (eye === 'wide' ? 0.04 : 0), f.brow);
    drawMouth(ctx, f.mouth || 'smile', L + (f.mx || 0), f.my == null ? 0.25 : f.my, f.mw, t);
    if (f.tear) { // 滝のような涙（コミカル）
      ctx.strokeStyle = 'rgba(120,190,240,0.85)'; ctx.lineWidth = 0.05; ctx.lineCap = 'round';
      for (var k = 0; k < 2; k++) {
        var tx = k ? ex2 : ex1, wv = Math.sin(t * 12 + k) * 0.012;
        ctx.beginPath(); ctx.moveTo(tx, ey + 0.07); ctx.quadraticCurveTo(tx + wv, ey + 0.2, tx - wv, ey + 0.36); ctx.stroke();
      }
      var q = (t * 1.6) % 1;
      ctx.fillStyle = '#9fd0f2'; circle(ctx, ex1 - 0.06 - q * 0.1, ey + 0.3 + q * 0.1, 0.025 * (1 - q)); ctx.fill();
      circle(ctx, ex2 + 0.06 + q * 0.1, ey + 0.3 + q * 0.1, 0.025 * (1 - q)); ctx.fill();
    }
  }
  function sweatDrop(ctx, x, y, s, a) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha *= a;
    ctx.beginPath(); ctx.moveTo(0, -1); ctx.bezierCurveTo(0.5, -0.2, 0.65, 0.35, 0, 0.6); ctx.bezierCurveTo(-0.65, 0.35, -0.5, -0.2, 0, -1); ctx.closePath();
    ctx.fillStyle = '#a8daf6'; ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 0.14; ctx.stroke();
    ctx.fillStyle = '#ffffff'; circle(ctx, -0.18, 0.1, 0.14); ctx.fill();
    ctx.restore();
  }
  // 怒りマーク（四つ角）
  function veinMark(ctx, x, y, s, t) {
    var p = 1 + 0.12 * Math.sin(t * 10);
    ctx.save(); ctx.translate(x, y); ctx.scale(s * p, s * p);
    ctx.strokeStyle = P.shu; ctx.lineWidth = 0.22; ctx.lineCap = 'round';
    for (var i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * PI / 2 + PI / 4); ctx.beginPath(); ctx.moveTo(0.25, -0.45); ctx.quadraticCurveTo(0.3, -0.2, 0.55, -0.15); ctx.stroke(); ctx.restore(); }
    ctx.restore();
  }
  function puff(ctx, x, y, s, a, col) {
    ctx.fillStyle = rgba(col || '#ffffff', a);
    ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.arc(x + s * 0.8, y - s * 0.3, s * 0.75, 0, TAU); ctx.arc(x - s * 0.7, y - s * 0.2, s * 0.7, 0, TAU); ctx.fill();
  }
  function heartShape(ctx, x, y, s, col) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.beginPath(); ctx.moveTo(0, 0.35); ctx.bezierCurveTo(-0.9, -0.2, -0.5, -0.9, 0, -0.45); ctx.bezierCurveTo(0.5, -0.9, 0.9, -0.2, 0, 0.35); ctx.closePath();
    ctx.fillStyle = col || '#e8584a'; ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 0.1; ctx.stroke();
    ctx.restore();
  }
  function zzz(ctx, x, y, t, s) {
    ctx.strokeStyle = SUMI; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (var i = 0; i < 3; i++) {
      var q = (t * 0.45 + i / 3) % 1, zs = s * (0.6 + q * 0.6), zx = x + q * 30 + Math.sin(q * 5 + i) * 6, zy = y - q * 60;
      ctx.globalAlpha = Math.sin(q * PI);
      ctx.beginPath(); ctx.moveTo(zx - zs / 2, zy - zs / 2); ctx.lineTo(zx + zs / 2, zy - zs / 2); ctx.lineTo(zx - zs / 2, zy + zs / 2); ctx.lineTo(zx + zs / 2, zy + zs / 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function blinkAt(t, seed) {
    var per = 3.7 + hash(seed) * 1.2, c = (t + seed * 1.7) % per, n = Math.floor((t + seed * 1.7) / per);
    return c < 0.11 || (hash(n + seed) > 0.72 && c > 0.22 && c < 0.32);
  }

  // ================================================================ 一柳
  // 茶髪・ふわっとしたセンターパート（直毛寄り）＋ 横は刈り上げのツーブロック
  // HAIR_BUZZ は刈り上げ部（地肌が少し透ける短い毛＝髪色と肌色の中間）
  var HAIR = '#9a6236', HAIR_D = '#6b3e1e', HAIR_HI = '#d39a5e', HAIR_BUZZ = '#c2966b';
  // 円と多角形の和集合を「墨の輪郭 → 塗り」で描く（重なりの内側の線は塗りで消える）
  function inkUnion(ctx, build, fill, lw) {
    ctx.beginPath(); build();
    ctx.lineJoin = 'round'; ctx.strokeStyle = SUMI; ctx.lineWidth = lw; ctx.stroke();
    ctx.fillStyle = fill; ctx.fill();
  }
  // 前髪の下端（右半分）。外側の段差の角 → 毛先 → … → 分け目 の順。[制御x, 制御y, 点x, 点y, 毛先なら 1]
  var BANG_R = [
    [0.575, -0.07, 0.535, -0.02, 1], [0.5, -0.06, 0.455, -0.12, 0],
    [0.45, -0.07, 0.405, -0.06, 1], [0.38, -0.12, 0.315, -0.19, 0],
    [0.31, -0.15, 0.225, -0.2, 1], [0.15, -0.44, 0, -0.49, 0]
  ];
  // ふわっとセンターパートの外形＋前髪の下端（左右対称、毛先だけ揺れる）
  // tip(k) は毛先 k の横揺れ（右は k = 0..、左は k = 100..）。dy で全体を下へずらす（落ち影用）
  function hairTopPath(ctx, tip, dy) {
    var i, n = BANG_R.length, c, p, sc, sp;
    ctx.moveTo(-0.56, -0.12 + dy);
    ctx.bezierCurveTo(-0.65, -0.3 + dy, -0.62, -0.6 + dy, -0.37, -0.72 + dy);
    ctx.quadraticCurveTo(-0.15, -0.82 + dy, -0.01, -0.665 + dy);
    ctx.quadraticCurveTo(0.15, -0.82 + dy, 0.37, -0.72 + dy);
    ctx.bezierCurveTo(0.62, -0.6 + dy, 0.65, -0.3 + dy, 0.56, -0.12 + dy);
    // 右: 外 → 分け目
    for (i = 0; i < n; i++) {
      c = BANG_R[i]; sc = c[4] ? tip(i) : 0;
      ctx.quadraticCurveTo(c[0] + sc * 0.5, c[1] + dy, c[2] + sc, c[3] + dy + Math.abs(sc) * 0.3);
    }
    // 左: 分け目 → 外（右の鏡像を逆順に。揺れの向きは左右で同じ）
    for (i = n - 1; i >= 0; i--) {
      c = BANG_R[i]; p = i ? BANG_R[i - 1] : [0, 0, 0.56, -0.12, 0];
      sc = c[4] ? tip(i + 100) : 0; sp = p[4] ? tip(i - 1 + 100) : 0;
      ctx.quadraticCurveTo(-c[0] + sc * 0.5, c[1] + dy, -p[2] + sp, p[3] + dy + Math.abs(sp) * 0.3);
    }
    ctx.closePath();
  }
  // 横の刈り上げ（右側。sg = -1 で左）。顔の輪郭より少し外まで
  function buzzPath(ctx, sg, w) {
    ctx.moveTo(sg * 0.44, -0.3);
    ctx.arc(0, 0, 0.53, sg > 0 ? -0.6 : PI + 0.6, sg > 0 ? 0.27 : PI - 0.27, sg < 0);
    ctx.quadraticCurveTo(sg * (0.53 - w), 0.04, sg * (0.53 - w), -0.3);
    ctx.closePath();
  }
  function ichiHead(ctx, e) {
    var t = e.t, L = e.L, i, sway = e.sway || 0, bnc = e.bounce || 0;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // 毛先の揺れ（直毛なので小さく。体の横揺れ・リズムで少し遅れて振れる）
    var tip = function (k) { return Math.sin(t * 2.4 + k * 1.3) * 0.007 - sway * 0.02 + bnc * Math.sin(k * 2.1) * 0.015; };
    // 顔（後ろ髪は刈り上げなので顔の外にはみ出さない）
    ctx.beginPath(); ctx.arc(0, 0, 0.5, 0, TAU); ctx.fillStyle = SKIN; ctx.fill();
    ctx.strokeStyle = SUMI; ctx.lineWidth = 0.045; ctx.stroke();
    // 表情（陽気。いつも口角が上がっている）
    var x = e.expr || 'normal', f = { L: L, t: t, blush: 0.55 + e.heat * 0.5, eye: 'dot', brow: 0.12, mouth: 'grin', mw: 0.8, blink: e.blink, lookX: e.lookX || 0 };
    if (x === 'focus') { f.eye = 'dot'; f.lookX = 1.4; f.brow = -0.45; f.mouth = 'tongue'; }
    else if (x === 'happy') { f.eye = 'happy'; f.brow = 0.3; f.mouth = 'grin'; f.mw = 1.25; f.blush = 0.95; }
    else if (x === 'sad') { f.eye = 'teary'; f.brow = 1; f.mouth = 'wavy'; f.tear = true; f.blush = 0.4; }
    else if (x === 'surprised') { f.eye = 'wide'; f.brow = 0.6; f.browY = -0.03; f.mouth = 'O'; }
    else if (x === 'sweat') { f.eye = 'squeeze'; f.brow = 0.8; f.mouth = 'grin'; f.mw = 1.0; }
    else if (x === 'proud') { f.eye = 'smug'; f.brow = -0.35; f.mouth = 'grin'; f.mw = 1.0; f.blush = 0.75; }
    else if (x === 'sleepy') { f.eye = 'half'; f.brow = 0.3; f.mouth = 'o'; f.blush = 0.35; }
    if (e.hum && (x === 'normal' || x === 'focus')) f.mouth = 'hum';
    if (e.wink && (x === 'normal' || x === 'happy' || x === 'focus' || x === 'proud')) { f.eyeR = 'happy'; if (x === 'focus') f.eye = 'dot'; }
    if (e.heat > 0.55) f.red = (e.heat - 0.55) * 1.6;
    drawFace(ctx, f);
    // 鼻ちょうちん（居眠り）
    if (x === 'sleepy') {
      var br = 0.04 + 0.06 * (0.5 + 0.5 * Math.sin(t * 1.6));
      ctx.beginPath(); ctx.arc(L + 0.07 + br * 0.6, 0.17, br, 0, TAU); ctx.fillStyle = 'rgba(190,225,250,0.55)'; ctx.fill();
      ctx.strokeStyle = 'rgba(80,130,170,0.8)'; ctx.lineWidth = 0.015; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; circle(ctx, L + 0.05 + br * 0.4, 0.17 - br * 0.4, br * 0.22); ctx.fill();
    }
    // 横の刈り上げ（ツーブロック）: 地肌が透ける薄い髪色。内側（頬側）はさらに薄くぼかす
    ctx.beginPath(); buzzPath(ctx, 1, 0.12); buzzPath(ctx, -1, 0.12);
    ctx.fillStyle = HAIR_BUZZ; ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1;
    ctx.beginPath(); buzzPath(ctx, 1, 0.08); buzzPath(ctx, -1, 0.08); ctx.fill();
    // 刈り上げ部の輪郭（顔より少し外。もみあげの下で顔の輪郭へ段差でつながる）
    ctx.strokeStyle = SUMI; ctx.lineWidth = 0.045; ctx.beginPath();
    ctx.arc(0, 0, 0.53, -0.6, 0.27); ctx.lineTo(0.475, 0.157);
    ctx.moveTo(-0.475, 0.157); ctx.lineTo(-0.511, 0.141); ctx.arc(0, 0, 0.53, PI - 0.27, PI + 0.6);
    ctx.stroke();
    // 刈り上げの短い毛（細かい短いストローク）
    ctx.strokeStyle = HAIR_D; ctx.lineWidth = 0.014; ctx.globalAlpha = 0.55; ctx.beginPath();
    for (i = 0; i < 9; i++) {
      var by = -0.14 + i * 0.03, bx = Math.sqrt(0.25 - by * by) - 0.02 - (i % 3) * 0.022;
      ctx.moveTo(bx, by); ctx.lineTo(bx + 0.006, by + 0.022);
      ctx.moveTo(-bx, by + 0.012); ctx.lineTo(-bx - 0.006, by + 0.034);
    }
    ctx.stroke(); ctx.globalAlpha = 1;
    // 上の髪: ふわっとしたセンターパート。根元が立ち上がり、分け目から左右へまっすぐ〜ゆるく流れる
    // まず額・刈り上げに落ちる髪の影（段差が見えるように）
    ctx.beginPath(); hairTopPath(ctx, tip, 0.04); ctx.fillStyle = 'rgba(110,55,25,0.22)'; ctx.fill();
    inkUnion(ctx, function () { hairTopPath(ctx, tip, 0); }, HAIR, 0.05);
    // 毛流れ（分け目から外へ流れる直線〜ゆるいカーブ）
    ctx.strokeStyle = HAIR_D; ctx.lineWidth = 0.02; ctx.beginPath();
    for (i = -1; i <= 1; i += 2) {
      ctx.moveTo(i * 0.04, -0.6); ctx.quadraticCurveTo(i * 0.18, -0.66, i * 0.33 + tip(i + 50) * 0.5, -0.4);
      ctx.moveTo(i * 0.06, -0.52); ctx.quadraticCurveTo(i * 0.2, -0.52, i * 0.27 + tip(i + 51) * 0.5, -0.3);
      ctx.moveTo(i * 0.3, -0.62); ctx.quadraticCurveTo(i * 0.5, -0.52, i * 0.5 + tip(i + 52) * 0.5, -0.24);
      // 毛先の切れ込みから上へのびる束の筋
      ctx.moveTo(i * 0.455 + tip(i + 53) * 0.3, -0.13); ctx.quadraticCurveTo(i * 0.45, -0.2, i * 0.41, -0.27);
      ctx.moveTo(i * 0.315 + tip(i + 54) * 0.3, -0.2); ctx.quadraticCurveTo(i * 0.3, -0.27, i * 0.25, -0.33);
    }
    ctx.stroke();
    // 分け目
    ctx.strokeStyle = SUMI; ctx.lineWidth = 0.022;
    ctx.beginPath(); ctx.moveTo(-0.01, -0.665); ctx.quadraticCurveTo(0.01, -0.58, 0, -0.49); ctx.stroke();
    // つや（流れに沿った短い帯）
    ctx.strokeStyle = HAIR_HI; ctx.lineWidth = 0.03; ctx.globalAlpha = 0.9; ctx.beginPath();
    for (i = -1; i <= 1; i += 2) {
      ctx.moveTo(i * 0.1, -0.7); ctx.quadraticCurveTo(i * 0.2, -0.74, i * 0.3, -0.69);
      ctx.moveTo(i * 0.4, -0.6); ctx.quadraticCurveTo(i * 0.47, -0.55, i * 0.5, -0.46);
    }
    ctx.stroke(); ctx.globalAlpha = 1;
    // アホ毛（直毛なので控えめに 1 本、左の根元から外へ小さく跳ねる）
    var ah = Math.sin(t * 3.1) * 0.015 + sway * 0.025 + bnc * 0.03;
    ctx.strokeStyle = SUMI; ctx.lineWidth = 0.04;
    ctx.beginPath(); ctx.moveTo(-0.17, -0.77); ctx.quadraticCurveTo(-0.2 + ah * 0.5, -0.86, -0.29 + ah, -0.86); ctx.stroke();
    ctx.strokeStyle = HAIR; ctx.lineWidth = 0.018; ctx.stroke();
    // 柳の葉のヘアピン（右の前髪）
    ctx.save(); ctx.translate(0.31, -0.3); ctx.rotate(-0.6);
    ctx.strokeStyle = SUMI; ctx.lineWidth = 0.04; line(ctx, -0.1, 0, 0.1, 0);
    ctx.strokeStyle = '#d8b440'; ctx.lineWidth = 0.022; line(ctx, -0.1, 0, 0.1, 0);
    for (i = 0; i < 2; i++) {
      ctx.save(); ctx.translate(0.05 + i * 0.03, 0); ctx.rotate(i ? 0.9 : -0.5);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.05, -0.05, 0, -0.15); ctx.quadraticCurveTo(-0.05, -0.05, 0, 0);
      ctx.fillStyle = i ? '#8cbf5a' : '#6a9a42'; ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 0.015; ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    // 汗
    if (e.sweat > 0.05) {
      for (i = 0; i < 3; i++) {
        var q = (t * 0.7 + i * 0.37) % 1, sxp = i === 1 ? -0.42 : 0.4 + i * 0.03, syp = -0.16 + q * 0.4 + i * 0.05;
        sweatDrop(ctx, sxp, syp, 0.055 + 0.02 * i, e.sweat * Math.sin(q * PI));
      }
      if (x === 'sweat') sweatDrop(ctx, 0.52, -0.3, 0.13, 1);
    }
  }

  // 2 関節 IK。肩 (sx,sy) から手 (hx,hy) へ。side で肘の曲がる側（+1 / -1）
  function ik(sx, sy, hx, hy, L1, L2, side) {
    var dx = hx - sx, dy = hy - sy, d = Math.sqrt(dx * dx + dy * dy) || 0.001;
    var dd = clamp(d, Math.abs(L1 - L2) + Math.min(2, (L1 + L2) * 0.02), (L1 + L2) * 0.999);
    var a = Math.atan2(dy, dx);
    var ca = clamp((L1 * L1 + dd * dd - L2 * L2) / (2 * L1 * dd), -1, 1), al = Math.acos(ca);
    var ea = a + side * al;
    return { ex: sx + Math.cos(ea) * L1, ey: sy + Math.sin(ea) * L1, hx: sx + Math.cos(a) * dd, hy: sy + Math.sin(a) * dd };
  }


  // 一柳の姿勢を決める。o = { t, x, y, crankAngle, crankK, rhythm, heat, expr, handA, handB, gripA, gripB, sideA, crankArm }
  // crankArm の手は届かなければ体ごと寄せる
  function ichiPose(o) {
    var t = o.t, ck = o.crankK || 0, ang = o.crankAngle || 0, rh = o.rhythm || 0, ex = o.expr || 'normal';
    var groove = rh * ck;
    var sx = Math.cos(ang) * 5 * ck + Math.sin(ang) * 3 * groove, sy = Math.sin(ang) * 3.5 * ck + Math.sin(t * 1.7) * 1.2 - Math.abs(Math.sin(ang)) * 3 * groove;
    var rot = (Math.cos(ang) * 0.02 + 0.012) * ck + Math.sin(ang) * 0.03 * groove + (o.lean || 0);
    if (!ck && rh > 0.2) { sx += Math.sin(t * 5) * 3 * rh; rot += Math.sin(t * 5) * 0.02 * rh; }
    if (ex === 'sad') { sy += 6; rot -= 0.015; }
    if (ex === 'surprised') sy -= 6;
    if (ex === 'happy' && !ck) sy -= Math.abs(Math.sin(t * 6)) * 6;
    if (ex === 'proud') { sy -= 3; rot += 0.02; }
    if (ex === 'sleepy') { rot += Math.sin(t * 0.9) * 0.02; sy += 3; }
    var bx = o.x, by = o.y;
    function toW(px, py) { var c = Math.cos(rot), s = Math.sin(rot); return { x: bx + sx + px * c - py * s, y: by + sy + px * s + py * c }; }
    var cArm = o.crankArm || 'B', cSh = cArm === 'A' ? BODY.shA : BODY.shB, hC = cArm === 'A' ? o.handA : o.handB;
    if (hC) {
      var sh = toW(cSh.x, cSh.y), dx = hC.x - sh.x, dy = hC.y - sh.y, d = Math.sqrt(dx * dx + dy * dy), mx = (BODY.L1 + BODY.L2) * 0.975;
      if (d > mx) { sx += dx * (d - mx) / d; sy += dy * (d - mx) / d; }
    }
    var shA = toW(BODY.shA.x, BODY.shA.y), shB = toW(BODY.shB.x, BODY.shB.y);
    // 頭: リズムでうなずき・首ふり、表情で傾く
    var nod = Math.sin(ang * 2) * 0.05 * groove + Math.sin(t * 7) * 0.03 * rh * (1 - ck);
    var tilt = 0.04 + nod + Math.sin(ang) * 0.06 * groove + (ex === 'proud' ? 0.06 : 0) + (ex === 'sleepy' ? -0.1 - Math.sin(t * 0.9) * 0.08 : 0) + (ex === 'sad' ? -0.06 : 0) + (ex === 'happy' ? Math.sin(t * 5) * 0.06 : 0);
    var hp = toW(BODY.head.x + (ex === 'focus' ? 5 : 0), BODY.head.y + (ex === 'focus' ? 4 : 0) + (ex === 'surprised' ? -6 : 0) + nod * 30);
    var L = ex === 'focus' ? 0.16 : ex === 'happy' || ex === 'proud' ? 0.04 : 0.1;
    if (o.lookL != null) L = o.lookL;
    var beat = ((ang / TAU) % 1 + 1) % 1;
    return {
      t: t, sx: sx, sy: sy, rot: rot, bx: bx, by: by, shA: shA, shB: shB, head: { x: hp.x, y: hp.y, tilt: tilt + rot, L: L },
      handA: o.handA, gripA: o.gripA || 'flat', sideA: o.sideA == null ? 1 : o.sideA,
      handB: o.handB, gripB: o.gripB || 'knob', sideB: o.sideB == null ? 1 : o.sideB,
      expr: ex, ck: ck, rh: rh, heat: o.heat || 0, blink: blinkAt(t, 3.1), hum: rh > 0.4 && o.hum !== false,
      wink: rh > 0.55 && (ck > 0.5 ? beat < 0.22 : (t % 1.6) < 0.35), ang: ang, bounce: groove * Math.abs(Math.sin(ang * 2))
    };
  }

  // 胴と頭（clipY より下は描かない＝カウンターに隠れる）
  function drawIchiBody(ctx, p, clipY) {
    var t = p.t, i;
    ctx.save();
    if (clipY != null) { ctx.beginPath(); ctx.rect(-2000, -2000, 5000, 2000 + clipY); ctx.clip(); }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.save(); ctx.translate(p.bx + p.sx, p.by + p.sy); ctx.rotate(p.rot);
    // 首
    ctx.beginPath(); rrect(ctx, -12, -214, 26, 44, 8); inkFill(ctx, SKIN, 4);
    ctx.fillStyle = 'rgba(160,90,50,0.22)'; ctx.fillRect(-10, -194, 22, 8);
    // シャツ（白、第一ボタンを開けた襟）
    ctx.beginPath(); ctx.moveTo(-54, -186);
    ctx.quadraticCurveTo(-74, -180, -76, -150); ctx.lineTo(-80, 14); ctx.lineTo(80, 14); ctx.lineTo(76, -150);
    ctx.quadraticCurveTo(74, -180, 54, -186); ctx.quadraticCurveTo(0, -196, -54, -186); ctx.closePath();
    inkFill(ctx, '#fbf7ea', 5);
    ctx.strokeStyle = 'rgba(150,140,120,0.5)'; ctx.lineWidth = 2;
    line(ctx, -60, -120, -52, -64); line(ctx, 62, -118, 54, -70);
    // 開いた胸元
    ctx.beginPath(); ctx.moveTo(-14, -190); ctx.lineTo(1, -160); ctx.lineTo(16, -190); ctx.closePath(); ctx.fillStyle = SKIN; ctx.fill();
    ctx.strokeStyle = SUMI; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-14, -190); ctx.lineTo(1, -160); ctx.lineTo(16, -190); ctx.stroke();
    // 襟
    ctx.beginPath(); ctx.moveTo(1, -162); ctx.lineTo(-22, -198); ctx.lineTo(-32, -176); ctx.closePath(); inkFill(ctx, '#ffffff', 3);
    ctx.beginPath(); ctx.moveTo(1, -162); ctx.lineTo(24, -198); ctx.lineTo(34, -176); ctx.closePath(); inkFill(ctx, '#ffffff', 3);
    // エプロン（柳色の帆布）
    ctx.beginPath(); ctx.moveTo(-36, -150); ctx.lineTo(36, -150); ctx.lineTo(42, -90);
    ctx.quadraticCurveTo(66, -84, 72, 14); ctx.lineTo(-72, 14); ctx.quadraticCurveTo(-66, -84, -42, -90); ctx.closePath();
    var ag = ctx.createLinearGradient(-70, 0, 70, 0); ag.addColorStop(0, '#4c6c30'); ag.addColorStop(0.5, '#66893f'); ag.addColorStop(1, '#4a682e');
    inkFill(ctx, ag, 4.5);
    ctx.strokeStyle = 'rgba(240,235,210,0.55)'; ctx.lineWidth = 1.4; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(-31, -144); ctx.lineTo(31, -144); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-64, 0); ctx.quadraticCurveTo(-60, -76, -38, -83); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(64, 0); ctx.quadraticCurveTo(60, -76, 38, -83); ctx.stroke();
    ctx.setLineDash([]);
    // 柳の枝の刺繍
    ctx.strokeStyle = '#efe6c8'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-22, -138); ctx.bezierCurveTo(-6, -134, 4, -120, 6, -96); ctx.stroke();
    for (i = 0; i < 6; i++) {
      var qy = -134 + i * 7, qx = -16 + i * 4.2;
      ctx.save(); ctx.translate(qx, qy); ctx.rotate(i % 2 ? 0.9 : -0.3 + i * 0.1);
      ctx.beginPath(); ctx.ellipse(0, 5, 2, 6, 0, 0, TAU); ctx.fillStyle = i % 2 ? '#bfe08a' : '#a8d070'; ctx.fill();
      ctx.restore();
    }
    // 肩紐と腰紐
    ctx.strokeStyle = SUMI; ctx.lineWidth = 9; line(ctx, -32, -148, -20, -190); line(ctx, 32, -148, 20, -190);
    ctx.strokeStyle = '#5b7f3a'; ctx.lineWidth = 5; line(ctx, -32, -148, -20, -190); line(ctx, 32, -148, 20, -190);
    ctx.strokeStyle = 'rgba(30,40,20,0.5)'; ctx.lineWidth = 2; line(ctx, -42, -88, 42, -88);
    // ポケット（ペンと温度計、朱の「一」のタグ）
    ctx.strokeStyle = SUMI; ctx.lineWidth = 3; line(ctx, -26, -70, -24, -46); ctx.strokeStyle = '#d8d8d8'; ctx.lineWidth = 1.5; line(ctx, -26, -70, -24, -46);
    ctx.fillStyle = P.shu; circle(ctx, -26, -71, 3); ctx.fill();
    ctx.strokeStyle = SUMI; ctx.lineWidth = 4; line(ctx, -16, -66, -14, -46); ctx.strokeStyle = P.ai; ctx.lineWidth = 2.2; line(ctx, -16, -66, -14, -46);
    ctx.beginPath(); rrect(ctx, -40, -56, 36, 30, 4); inkFill(ctx, '#577b37', 3);
    ctx.strokeStyle = 'rgba(240,235,210,0.5)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]); ctx.beginPath(); rrect(ctx, -37, -53, 30, 24, 3); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); rrect(ctx, -9, -50, 9, 11, 1.5); inkFill(ctx, P.shu, 1.5); ctx.fillStyle = '#f2ead8'; ctx.fillRect(-7, -45.5, 5, 1.8);
    ctx.restore();
    // 頭
    var hd = p.head, R = BODY.head.r;
    ctx.save(); ctx.translate(hd.x, hd.y); ctx.rotate(hd.tilt); ctx.scale(R * 2, R * 2);
    ichiHead(ctx, { t: t, L: hd.L, expr: p.expr, blink: p.blink, heat: p.heat, hum: p.hum, wink: p.wink, sway: p.sx * 0.05, bounce: p.bounce,
      sweat: Math.max(p.expr === 'sweat' ? 1 : 0, clamp((p.heat - 0.35) * 2, 0, 1)), lookX: p.expr === 'focus' ? 1 : 0 });
    ctx.restore();
    ctx.restore();
  }

  // 手の形
  function drawHand(ctx, x, y, ang, grip) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var i, a;
    if (grip === 'open') {
      ctx.strokeStyle = SUMI; ctx.lineWidth = 9;
      for (i = 0; i < 4; i++) { a = -0.55 + i * 0.36; line(ctx, 6, 0, 6 + Math.cos(a) * 18, Math.sin(a) * 18); }
      ctx.strokeStyle = SKIN; ctx.lineWidth = 5;
      for (i = 0; i < 4; i++) { a = -0.55 + i * 0.36; line(ctx, 6, 0, 6 + Math.cos(a) * 18, Math.sin(a) * 18); }
      ctx.beginPath(); ctx.ellipse(2, 0, 12, 11, 0, 0, TAU); inkFill(ctx, SKIN, 3.5);
      ctx.strokeStyle = SUMI; ctx.lineWidth = 8; line(ctx, 0, -8, -6, -18); ctx.strokeStyle = SKIN; ctx.lineWidth = 4.5; line(ctx, 0, -8, -6, -18);
    } else if (grip === 'peace') { // ピース
      ctx.strokeStyle = SUMI; ctx.lineWidth = 9; line(ctx, 6, -3, 24, -12); line(ctx, 6, 3, 24, 8);
      ctx.strokeStyle = SKIN; ctx.lineWidth = 5; line(ctx, 6, -3, 24, -12); line(ctx, 6, 3, 24, 8);
      ctx.beginPath(); ctx.ellipse(0, 0, 13, 12, 0, 0, TAU); inkFill(ctx, SKIN, 3.5);
    } else if (grip === 'flat') {
      ctx.beginPath(); ctx.ellipse(6, 0, 17, 10, 0, 0, TAU); inkFill(ctx, SKIN, 3.5);
      ctx.strokeStyle = 'rgba(26,22,18,0.7)'; ctx.lineWidth = 1.8;
      line(ctx, 12, -4, 22, -4); line(ctx, 12, 1, 22, 1); line(ctx, 12, 6, 20, 6);
    } else { // 握り（knob / fist / cup）
      ctx.beginPath(); ctx.ellipse(0, 0, 15, 13.5, 0, 0, TAU); inkFill(ctx, SKIN, 3.5);
      ctx.strokeStyle = 'rgba(26,22,18,0.75)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(5, 0, 11, -1.1, -0.35); ctx.stroke();
      ctx.beginPath(); ctx.arc(5, 0, 11, -0.2, 0.45); ctx.stroke();
      ctx.beginPath(); ctx.arc(5, 0, 11, 0.6, 1.2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(-2, -11, 9, 5.5, -0.3, 0, TAU); inkFill(ctx, SKIN, 3);
    }
    ctx.restore();
  }
  // 腕（which: 'A' 画面左の腕 / 'B' 画面右の腕）。袖をまくった白シャツ
  function drawIchiArm(ctx, p, which) {
    var sh = which === 'A' ? p.shA : p.shB, hand = which === 'A' ? p.handA : p.handB;
    if (!hand) return null;
    var side = which === 'A' ? p.sideA : p.sideB;
    var j = ik(sh.x, sh.y, hand.x, hand.y, BODY.L1, BODY.L2, side);
    var fa = Math.atan2(j.hy - j.ey, j.hx - j.ex), ua = Math.atan2(j.ey - sh.y, j.ex - sh.x);
    var cx = j.ex + Math.cos(fa) * 12, cy = j.ey + Math.sin(fa) * 12;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = SUMI;
    ctx.lineWidth = 22; line(ctx, j.ex, j.ey, j.hx, j.hy);
    ctx.lineWidth = 28; line(ctx, sh.x, sh.y, j.ex, j.ey);
    ctx.strokeStyle = SKIN; ctx.lineWidth = 14.5; line(ctx, j.ex, j.ey, j.hx, j.hy);
    ctx.strokeStyle = '#fbf7ea'; ctx.lineWidth = 20.5; line(ctx, sh.x, sh.y, j.ex, j.ey);
    ctx.strokeStyle = 'rgba(150,140,120,0.55)'; ctx.lineWidth = 1.6;
    var mx = lerp(sh.x, j.ex, 0.55), my = lerp(sh.y, j.ey, 0.55), nx = -Math.sin(ua), ny = Math.cos(ua);
    line(ctx, mx - nx * 5, my - ny * 5, mx + Math.cos(ua) * 8, my + Math.sin(ua) * 8);
    ctx.strokeStyle = SUMI; ctx.lineWidth = 31; line(ctx, j.ex - Math.cos(fa) * 2, j.ey - Math.sin(fa) * 2, cx, cy);
    ctx.strokeStyle = '#f1ead8'; ctx.lineWidth = 24; line(ctx, j.ex - Math.cos(fa) * 2, j.ey - Math.sin(fa) * 2, cx, cy);
    ctx.strokeStyle = 'rgba(150,140,120,0.7)'; ctx.lineWidth = 1.6;
    var fx = -Math.sin(fa), fy = Math.cos(fa);
    line(ctx, j.ex + fx * 10, j.ey + fy * 10, j.ex - fx * 10, j.ey - fy * 10);
    drawHand(ctx, j.hx, j.hy, fa, which === 'A' ? p.gripA : p.gripB);
    ctx.restore();
    return j;
  }

  // ================================================================ ミル
  var mill = { cv: null, s: 0 };
  var MB = { x: 630, y: 284, w: 206, h: 264 }; // ミル静止部のキャッシュ範囲
  function paintMillStatic(x) {
    var b = ST.box, hp = ST.hop, i;
    x.lineJoin = 'round'; x.lineCap = 'round';
    // --- はかり（台）
    var sc = ST.scl;
    x.fillStyle = 'rgba(30,15,5,0.35)'; x.beginPath(); x.ellipse(sc.x + sc.w / 2, sc.y + sc.h + 1, sc.w / 2 + 4, 5, 0, 0, TAU); x.fill();
    x.beginPath(); rrect(x, sc.x, sc.y + 6, sc.w, sc.h - 6, 8);
    var sg = x.createLinearGradient(0, sc.y, 0, sc.y + sc.h); sg.addColorStop(0, '#efe6cf'); sg.addColorStop(1, '#cfc2a2');
    inkFill(x, sg, 3);
    x.beginPath(); rrect(x, sc.x + 4, sc.y, sc.w - 8, 9, 3); inkFill(x, '#c9a227', 2.5);
    x.fillStyle = 'rgba(255,250,220,0.6)'; x.fillRect(sc.x + 8, sc.y + 2, sc.w - 16, 2);
    var d = ST.display;
    x.beginPath(); rrect(x, d.x - 4, d.y - 3, d.w + 8, d.h + 6, 5); inkFill(x, '#8a6a1a', 2);
    x.beginPath(); rrect(x, d.x, d.y, d.w, d.h, 3); x.fillStyle = '#17130e'; x.fill();
    x.beginPath(); x.arc(sc.x + sc.w - 18, sc.y + 24, 6, 0, TAU); inkFill(x, P.shu, 2);
    x.beginPath(); x.arc(sc.x + 20, sc.y + 24, 6, 0, TAU); inkFill(x, '#8a8478', 2);
    // --- 木箱
    x.fillStyle = 'rgba(30,15,5,0.3)'; x.fillRect(b.x + 4, b.y + 4, b.w, b.h);
    x.save(); x.beginPath(); x.rect(b.x, b.y, b.w, b.h); x.clip();
    woodGrain(x, b.x, b.y, b.w, b.h, '#a86e3c', 201, false);
    var bg = x.createLinearGradient(b.x, 0, b.x + b.w, 0); bg.addColorStop(0, 'rgba(40,20,5,0.2)'); bg.addColorStop(0.5, 'rgba(255,230,190,0)'); bg.addColorStop(1, 'rgba(255,230,190,0.12)');
    x.fillStyle = bg; x.fillRect(b.x, b.y, b.w, b.h);
    x.restore();
    x.strokeStyle = SUMI; x.lineWidth = 3.5; x.strokeRect(b.x, b.y, b.w, b.h);
    x.fillStyle = 'rgba(60,30,10,0.35)';
    for (i = 0; i < 5; i++) { x.fillRect(b.x + 2, b.y + 8 + i * 24, 7, 10); x.fillRect(b.x + b.w - 9, b.y + 8 + i * 24, 7, 10); }
    x.beginPath(); rrect(x, b.x - 6, b.y - 8, b.w + 12, 12, 3); x.save(); x.clip(); woodGrain(x, b.x - 6, b.y - 8, b.w + 12, 12, '#7a4a28', 202, false); x.restore();
    x.beginPath(); rrect(x, b.x - 6, b.y - 8, b.w + 12, 12, 3); x.strokeStyle = SUMI; x.lineWidth = 3; x.stroke();
    x.beginPath(); rrect(x, b.x - 4, b.y + b.h - 6, b.w + 8, 8, 2); inkFill(x, '#6a4024', 2.5);
    // 真鍮の銘板「やなぎ印」
    x.beginPath(); rrect(x, 700, 381, 48, 15, 3); inkFill(x, '#d8b440', 2);
    x.fillStyle = '#5a400c'; x.font = '700 9px ' + FONT_BRUSH; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('やなぎ印', 724, 389);
    // ダイヤルの座金
    var dl = ST.dial;
    x.beginPath(); x.arc(dl.x, dl.y, dl.r + 4, 0, TAU);
    var dg = x.createRadialGradient(dl.x - 8, dl.y - 8, 2, dl.x, dl.y, dl.r + 4); dg.addColorStop(0, '#f2d978'); dg.addColorStop(1, '#8a6a1a');
    inkFill(x, dg, 3);
    // 引き出し（少し開いている）
    var dr = ST.drawer;
    x.fillStyle = '#2a170b'; x.fillRect(dr.x - 2, dr.y - 4, dr.w + 4, 6);
    x.beginPath(); rrect(x, dr.x, dr.y, dr.w, dr.h, 3); x.save(); x.clip(); woodGrain(x, dr.x, dr.y, dr.w, dr.h, '#8c5630', 203, false); x.restore();
    x.beginPath(); rrect(x, dr.x, dr.y, dr.w, dr.h, 3); x.strokeStyle = SUMI; x.lineWidth = 3; x.stroke();
    var pl = ST.pull;
    x.beginPath(); x.ellipse(pl.x, pl.y, 10, 7.5, 0, 0, TAU); inkFill(x, '#c9a227', 2.5);
    x.beginPath(); x.ellipse(pl.x, pl.y + 2, 5.5, 3.5, 0, 0, PI); x.strokeStyle = '#6a4a0a'; x.lineWidth = 2; x.stroke();
    // --- 鋳鉄の歯車箱（ハンドルの軸受け。箱の左側面）
    var pv = ST.pivot;
    x.fillStyle = '#3a3638'; x.beginPath(); rrect(x, pv.x, pv.y - 16, b.x - pv.x + 10, 32, 4); x.fill(); x.strokeStyle = SUMI; x.lineWidth = 3; x.stroke();
    x.beginPath(); x.arc(pv.x, pv.y, 27, 0, TAU);
    var hg = x.createRadialGradient(pv.x - 9, pv.y - 9, 3, pv.x, pv.y, 28); hg.addColorStop(0, '#6c686e'); hg.addColorStop(1, '#262428');
    inkFill(x, hg, 3.5);
    x.strokeStyle = 'rgba(255,255,255,0.22)'; x.lineWidth = 2; x.beginPath(); x.arc(pv.x, pv.y, 21, PI * 1.05, PI * 1.6); x.stroke();
    for (i = 0; i < 4; i++) { var ba = i / 4 * TAU + PI / 4; x.fillStyle = '#8a8690'; circle(x, pv.x + Math.cos(ba) * 21, pv.y + Math.sin(ba) * 21, 2.6); x.fill(); x.strokeStyle = SUMI; x.lineWidth = 1; x.stroke(); }
    // --- ホッパー（鋳鉄の鉢）の外側
    x.beginPath(); rrect(x, hp.cx - 24, hp.neckY - 10, 48, 12, 3); inkFill(x, '#c9a227', 2.5);
    x.beginPath();
    x.moveTo(hp.cx - hp.rx, hp.rimY);
    x.bezierCurveTo(hp.cx - hp.rx + 2, hp.rimY + 30, hp.cx - hp.neckW - 24, hp.neckY - 22, hp.cx - hp.neckW, hp.neckY - 8);
    x.lineTo(hp.cx + hp.neckW, hp.neckY - 8);
    x.bezierCurveTo(hp.cx + hp.neckW + 24, hp.neckY - 22, hp.cx + hp.rx - 2, hp.rimY + 30, hp.cx + hp.rx, hp.rimY);
    x.ellipse(hp.cx, hp.rimY, hp.rx, hp.ry, 0, 0, PI, false);
    x.closePath();
    var ig = x.createLinearGradient(hp.cx - hp.rx, 0, hp.cx + hp.rx, 0);
    ig.addColorStop(0, '#2a282c'); ig.addColorStop(0.28, '#6e6a72'); ig.addColorStop(0.42, '#3e3b40'); ig.addColorStop(1, '#1e1c20');
    inkFill(x, ig, 3.5);
    x.strokeStyle = 'rgba(255,255,255,0.18)'; x.lineWidth = 2;
    x.beginPath(); x.ellipse(hp.cx, hp.rimY + 16, hp.rx - 8, hp.ry - 2, 0, 0.15, PI - 0.15); x.stroke();
    x.strokeStyle = 'rgba(0,0,0,0.4)'; x.beginPath(); x.ellipse(hp.cx, hp.rimY + 19, hp.rx - 9, hp.ry - 2, 0, 0.15, PI - 0.15); x.stroke();
  }
  function ensureMill(ctx) {
    var s = Math.min(2, Math.max(1, Math.round(devScale(ctx) * 4) / 4));
    if (mill.cv && mill.s === s) return mill.cv;
    var cv = makeCanvas(MB.w * s, MB.h * s), x = cv.getContext('2d');
    x.scale(s, s); x.translate(-MB.x, -MB.y);
    paintMillStatic(x);
    mill.cv = cv; mill.s = s;
    return cv;
  }

  // 挽いた粉の模様（粒の粗さごとにキャッシュ）
  var groundsTex = {};
  function groundsTexture(g) {
    var k = Math.round(clamp(g, 0, 1) * 10), c = groundsTex[k];
    if (c) return c;
    var w = ST.win.w * 2, h = ST.win.h * 2, R = mulberry(300 + k);
    c = makeCanvas(w, h); var x = c.getContext('2d');
    var sz = lerp(0.9, 8, k / 10);
    x.fillStyle = k < 3 ? '#5e3b22' : '#3a2213'; x.fillRect(0, 0, w, h);
    var n = Math.floor(w * h / (sz * sz) * (k < 3 ? 1.6 : 1.1));
    for (var i = 0; i < n; i++) {
      var px = R() * w, py = R() * h, s = sz * (0.6 + R() * 0.7), v = R();
      x.fillStyle = v < 0.33 ? '#7a4e2c' : v < 0.66 ? '#5a361d' : v < 0.9 ? '#9a6a40' : '#2c180c';
      if (sz < 2) x.fillRect(px, py, s, s);
      else { x.beginPath(); x.moveTo(px - s / 2, py); x.lineTo(px - s * 0.1, py - s / 2); x.lineTo(px + s / 2, py - s * 0.2); x.lineTo(px + s * 0.3, py + s / 2); x.closePath(); x.fill(); }
    }
    groundsTex[k] = c;
    return c;
  }

  function hopperBeans(ctx, t, amt, ang, ck, roast, spd) {
    var hp = ST.hop, N = 52, n = Math.round(clamp(amt, 0, 1) * N), i;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(hp.cx, hp.rimY, hp.rx - 2, hp.ry - 1.5, 0, 0, TAU);
    var ig = ctx.createRadialGradient(hp.cx, hp.rimY + 4, 2, hp.cx, hp.rimY, hp.rx);
    ig.addColorStop(0, '#060505'); ig.addColorStop(0.7, '#1c1a1d'); ig.addColorStop(1, '#3a373c');
    ctx.fillStyle = ig; ctx.fill();
    if (n < N * 0.35) { ctx.fillStyle = '#5a565e'; circle(ctx, hp.cx, hp.rimY + 4, 4); ctx.fill(); ctx.strokeStyle = '#8a8690'; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.beginPath(); ctx.ellipse(hp.cx, hp.rimY, hp.rx - 3, hp.ry - 2, 0, 0, TAU);
    if (amt > 0.75) ctx.rect(hp.cx - hp.rx + 6, hp.rimY - 30, (hp.rx - 6) * 2, 30);
    ctx.clip();
    var level = hp.rimY + 6 - amt * 8, swirl = ang * 0.16, list = [];
    var jig = ck * (spd > 0.2 ? 1 : 0.3);
    for (i = 0; i < n; i++) {
      var r = Math.sqrt((i + 0.5) / N) * 0.98, a = i * 2.39996 + swirl * (1.2 - r);
      var px = hp.cx + Math.cos(a) * r * (hp.rx - 9) + Math.sin(t * 31 + i) * 0.9 * jig;
      var py = level + Math.sin(a) * r * (hp.ry - 4) - (1 - r * r) * amt * 9 + Math.cos(t * 27 + i * 1.3) * 0.8 * jig;
      var sink = ck * (1 - r) * 0.35;
      list.push([py, px, 11 * (1 - sink) * (0.92 + hash(i) * 0.16), hash(i * 3.7) * TAU + swirl * 2, clamp(roast + (hash(i + 9) - 0.5) * 0.12, 0, 1)]);
    }
    list.sort(function (p, q) { return p[0] - q[0]; });
    for (i = 0; i < list.length; i++) drawBean(ctx, list[i][1], list[i][0], list[i][2], list[i][3], list[i][4]);
    if (ck > 0.05 && n > 4) { ctx.fillStyle = 'rgba(10,6,3,' + (0.35 * ck) + ')'; ctx.beginPath(); ctx.ellipse(hp.cx, level + 1, 9, 3, 0, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  function drawRim(ctx) {
    var hp = ST.hop;
    ctx.beginPath(); ctx.ellipse(hp.cx, hp.rimY, hp.rx, hp.ry, 0, 0, TAU);
    ctx.strokeStyle = SUMI; ctx.lineWidth = 6.5; ctx.stroke();
    ctx.strokeStyle = '#4a464e'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(hp.cx, hp.rimY, hp.rx, hp.ry, 0, PI * 1.1, PI * 1.45); ctx.stroke();
  }
  function drawDial(ctx, g) {
    var dl = ST.dial, i, rot = -g * PI * 1.5, r = dl.r;
    ctx.save(); ctx.translate(dl.x, dl.y);
    ctx.save(); ctx.rotate(rot);
    ctx.beginPath(); ctx.arc(0, 0, r - 1, 0, TAU);
    var fg = ctx.createRadialGradient(-6, -6, 2, 0, 0, r); fg.addColorStop(0, '#fffaf0'); fg.addColorStop(1, '#e6d9bc');
    inkFill(ctx, fg, 2.2);
    for (i = 0; i <= 12; i++) {
      var a = -PI / 2 + i / 12 * PI * 1.5, big = i % 3 === 0;
      ctx.strokeStyle = SUMI; ctx.lineWidth = big ? 2 : 1;
      line(ctx, Math.cos(a) * (r - 4), Math.sin(a) * (r - 4), Math.cos(a) * (r - (big ? 8.5 : 6.5)), Math.sin(a) * (r - (big ? 8.5 : 6.5)));
    }
    for (i = 0; i < 5; i++) { // 細 → 粗 で粒が大きくなる
      var a2 = -PI / 2 + i / 4 * PI * 1.5;
      ctx.fillStyle = mix('#6b3c1e', '#2a1408', i / 4);
      circle(ctx, Math.cos(a2) * (r - 13), Math.sin(a2) * (r - 13), 0.8 + i * 0.75); ctx.fill();
    }
    ctx.lineWidth = 2.5;
    for (i = 0; i < 8; i++) {
      ctx.strokeStyle = mix('#5b7f3a', '#d7381f', i / 7);
      ctx.beginPath(); ctx.arc(0, 0, r - 2.5, -PI / 2 + i / 8 * PI * 1.5, -PI / 2 + (i + 1) / 8 * PI * 1.5); ctx.stroke();
    }
    ctx.beginPath(); rrect(ctx, -3.5, -8, 7, 16, 3); inkFill(ctx, '#3a3638', 1.8);
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, TAU); inkFill(ctx, '#c9a227', 1.8);
    ctx.beginPath(); ctx.moveTo(0, -r + 5); ctx.lineTo(-5.5, -r - 6); ctx.lineTo(5.5, -r - 6); ctx.closePath(); inkFill(ctx, P.shu, 2);
    ctx.restore();
    ctx.fillStyle = 'rgba(26,22,18,0.85)'; ctx.font = '700 10px ' + FONT_BRUSH; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('細', dl.x - r - 8, dl.y - r + 1); ctx.fillText('粗', dl.x + r + 8, dl.y - r + 1);
  }
  function drawDrawerWindow(ctx, t, amt, g, ck) {
    var w = ST.win, i;
    ctx.save();
    ctx.beginPath(); rrect(ctx, w.x, w.y, w.w, w.h, 3); ctx.fillStyle = '#1a120c'; ctx.fill();
    ctx.save(); ctx.clip();
    if (amt > 0.005) {
      var fh = (w.h - 3) * clamp(amt, 0, 1), top = w.y + w.h - fh;
      ctx.beginPath(); ctx.moveTo(w.x, w.y + w.h);
      for (i = 0; i <= 10; i++) { var q = i / 10; ctx.lineTo(w.x + q * w.w, top + 2 - Math.sin(q * PI) * Math.min(5, fh * 0.4) + Math.sin(q * 9 + amt * 20) * 0.6); }
      ctx.lineTo(w.x + w.w, w.y + w.h); ctx.closePath();
      ctx.save(); ctx.clip(); ctx.drawImage(groundsTexture(g), w.x, w.y, w.w, w.h); ctx.restore();
      ctx.strokeStyle = 'rgba(200,150,100,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    }
    if (ck > 0.05) {
      var sz = lerp(0.9, 3.4, g);
      for (i = 0; i < 12; i++) {
        var q2 = (t * 2.4 + hash(i * 1.3)) % 1, px = w.x + w.w * 0.5 + (hash(i) - 0.5) * 18, py = w.y + q2 * (w.h - (w.h - 3) * amt);
        ctx.fillStyle = 'rgba(150,100,60,' + (0.9 * ck) + ')'; ctx.fillRect(px, py, sz, sz);
      }
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.moveTo(w.x + 8, w.y); ctx.lineTo(w.x + 20, w.y); ctx.lineTo(w.x + 9, w.y + w.h); ctx.lineTo(w.x - 3, w.y + w.h); ctx.closePath(); ctx.fill();
    ctx.beginPath(); rrect(ctx, w.x, w.y, w.w, w.h, 3); ctx.strokeStyle = SUMI; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 1.2; ctx.beginPath(); rrect(ctx, w.x - 2.5, w.y - 2.5, w.w + 5, w.h + 5, 4); ctx.stroke();
    ctx.restore();
  }
  function drawScaleDigits(ctx, grams) {
    var d = ST.display, g = Math.max(0, num(grams, 0)), str;
    str = g < 100 ? g.toFixed(1) : String(Math.min(999, Math.round(g)));
    var digits = str.replace('.', ''), dot = str.indexOf('.'), n = 4, cw = 12, dw = 8.5, dh = 16;
    var x0 = d.x + d.w - 15 - n * cw, y0 = d.y + 5;
    var on = '#ffb347', off = 'rgba(255,170,60,0.09)';
    while (digits.length < n) digits = ' ' + digits;
    for (var i = 0; i < n; i++) {
      var ch = digits[digits.length - n + i] || ' ';
      seg7(ctx, '8', x0 + i * cw, y0, dw, dh, off, null);
      if (ch !== ' ') seg7(ctx, ch, x0 + i * cw, y0, dw, dh, on, null);
    }
    if (dot >= 0) { ctx.fillStyle = on; ctx.fillRect(x0 + 3 * cw - 2.6, y0 + dh - 2, 2.4, 2.4); }
    ctx.fillStyle = on; ctx.font = '700 11px ' + FONT_SANS; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('g', d.x + d.w - 12, d.y + d.h - 6);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,160,50,0.07)'; ctx.fillRect(d.x, d.y, d.w, d.h);
    ctx.globalCompositeOperation = 'source-over';
  }

  // ハンドル（鋳鉄の腕）と回した軌跡
  function drawCrank(ctx, t, ang, spd, ck, rh) {
    var pv = ST.pivot, R = ST.crankR, i;
    var sp = Math.abs(spd);
    if (ck > 0.05 && sp > 0.25) {
      var dir = spd >= 0 ? 1 : -1, span = Math.min(2.6, sp * 1.1);
      ctx.lineCap = 'round';
      for (i = 0; i < 10; i++) {
        var a0 = ang - dir * span * i / 10, a1 = ang - dir * span * (i + 1) / 10, f = 1 - i / 10;
        ctx.strokeStyle = rh > 0.3 ? rgba('#ffd860', 0.45 * f * ck) : rgba('#fff6dc', 0.32 * f * ck);
        ctx.lineWidth = 4 + 12 * f;
        ctx.beginPath(); ctx.arc(pv.x, pv.y, R, Math.min(a0, a1), Math.max(a0, a1)); ctx.stroke();
      }
      if (sp > 1.0) {
        ctx.strokeStyle = rgba(SUMI, 0.35 * ck * clamp(sp - 1, 0, 1)); ctx.lineWidth = 2;
        for (i = 0; i < 3; i++) { var la = ang - dir * (0.5 + i * 0.35); ctx.beginPath(); ctx.arc(pv.x, pv.y, R + 16 + i * 5, Math.min(la, la - dir * 0.35), Math.max(la, la - dir * 0.35)); ctx.stroke(); }
      }
    }
    ctx.save(); ctx.translate(pv.x, pv.y); ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, -10); ctx.bezierCurveTo(R * 0.35, -12, R * 0.55, -1, R, -6.5);
    ctx.lineTo(R, 6.5); ctx.bezierCurveTo(R * 0.55, 9, R * 0.35, 12, 0, 10); ctx.closePath();
    var cg = ctx.createLinearGradient(0, -10, 0, 10); cg.addColorStop(0, '#77737c'); cg.addColorStop(0.4, '#3a373e'); cg.addColorStop(1, '#1c1a1e');
    inkFill(ctx, cg, 3);
    ctx.beginPath(); ctx.arc(R, 0, 9.5, 0, TAU); inkFill(ctx, '#3a373e', 3);
    ctx.beginPath(); for (i = 0; i < 6; i++) { var na = i / 6 * TAU; ctx.lineTo(Math.cos(na) * 10, Math.sin(na) * 10); } ctx.closePath(); inkFill(ctx, '#8a8690', 2.5);
    ctx.fillStyle = '#4a464e'; circle(ctx, 0, 0, 4); ctx.fill();
    ctx.restore();
  }
  function drawKnobCap(ctx, x, y, rh) {
    ctx.beginPath(); ctx.arc(x, y, 9.5, 0, TAU);
    var kg = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, 10); kg.addColorStop(0, '#d08a52'); kg.addColorStop(1, '#6a3618');
    inkFill(ctx, kg, 2.8);
    ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.strokeStyle = 'rgba(40,15,5,0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,210,0.7)'; circle(ctx, x - 3.5, y - 3.5, 2); ctx.fill();
    if (rh > 0.3) { ctx.globalCompositeOperation = 'lighter'; lampGlow(ctx, x, y, 30, rh * 0.7, '#ffd860'); ctx.globalCompositeOperation = 'source-over'; }
  }

  // ================================================================ 豆袋
  var bagTex = null;
  function burlap() {
    if (bagTex) return bagTex;
    var c = makeCanvas(96, 96), x = c.getContext('2d'), R = mulberry(404), i;
    x.fillStyle = '#c4a271'; x.fillRect(0, 0, 96, 96);
    for (i = 0; i < 96; i += 3) {
      x.fillStyle = 'rgba(90,60,25,' + (0.15 + R() * 0.15) + ')'; x.fillRect(0, i, 96, 1.2);
      x.fillStyle = 'rgba(90,60,25,' + (0.12 + R() * 0.12) + ')'; x.fillRect(i, 0, 1.2, 96);
    }
    for (i = 0; i < 200; i++) { x.fillStyle = R() < 0.5 ? 'rgba(255,240,200,0.18)' : 'rgba(60,35,10,0.15)'; x.fillRect(R() * 96, R() * 96, 2, 1); }
    bagTex = c; return c;
  }
  var bagPat = { ctx: null, p: null };
  // 豆袋。口が原点（上）で、袋は下へ伸びる。注ぐときは持ち上がってホッパーへ傾く
  function drawBagShape(ctx, k, roast) {
    var i;
    ctx.beginPath();
    ctx.moveTo(-32, 4); ctx.quadraticCurveTo(-43, 40, -41, 86); ctx.quadraticCurveTo(-43, 122, -32, 126);
    ctx.lineTo(32, 126); ctx.quadraticCurveTo(43, 122, 41, 86); ctx.quadraticCurveTo(43, 40, 32, 4); ctx.closePath();
    if (bagPat.ctx !== ctx) { bagPat.ctx = ctx; bagPat.p = ctx.createPattern(burlap(), 'repeat'); }
    ctx.fillStyle = bagPat.p || '#c4a271'; ctx.fill();
    var sh = ctx.createLinearGradient(-44, 0, 44, 0); sh.addColorStop(0, 'rgba(60,30,10,0.3)'); sh.addColorStop(0.35, 'rgba(255,240,200,0.12)'); sh.addColorStop(1, 'rgba(60,30,10,0.35)');
    ctx.fillStyle = sh; ctx.fill();
    ctx.strokeStyle = SUMI; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.strokeStyle = 'rgba(80,50,20,0.4)'; ctx.lineWidth = 1.5; line(ctx, -20, 20, -24, 60); line(ctx, 18, 30, 22, 70);
    ctx.save(); ctx.translate(0, 70);
    ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.strokeStyle = 'rgba(180,45,25,0.85)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'rgba(180,45,25,0.85)'; ctx.font = '700 20px ' + FONT_BRUSH; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('豆', 0, 1);
    ctx.restore();
    ctx.fillStyle = 'rgba(40,25,10,0.7)'; ctx.font = '700 8px ' + FONT_SANS; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('YANAGI', 0, 104);
    ctx.fillText('COFFEE', 0, 114);
    ctx.beginPath(); ctx.moveTo(-34, 4); ctx.quadraticCurveTo(0, 14, 34, 4); ctx.lineTo(36, -6); ctx.quadraticCurveTo(0, 2, -36, -6); ctx.closePath();
    inkFill(ctx, '#b08a56', 3);
    if (k < 0.5) {
      ctx.save(); ctx.beginPath(); ctx.ellipse(0, -5, 33, 6.5, 0, 0, TAU); ctx.fillStyle = '#2a170c'; ctx.fill(); ctx.clip();
      for (i = 0; i < 11; i++) drawBean(ctx, -27 + i * 5.4, -5 + Math.sin(i * 2.1) * 3, 9, i * 1.3, roast);
      ctx.restore();
      ctx.beginPath(); ctx.ellipse(0, -5, 33, 6.5, 0, 0, TAU); ctx.strokeStyle = SUMI; ctx.lineWidth = 2.5; ctx.stroke();
    }
  }
  function drawBag(ctx, t, pourK, roast) {
    var b = ST.bag, k = sm(pourK);
    var x = lerp(b.x + b.w / 2, ST.bagPour.x, k), y = lerp(b.y + 6, ST.bagPour.y, k) - Math.sin(k * PI) * 30;
    var rot = lerp(0, ST.bagPour.rot, k) + (k > 0.9 ? Math.sin(t * 22) * 0.03 : 0);
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (k < 0.05) { ctx.fillStyle = 'rgba(30,15,5,0.3)'; ctx.beginPath(); ctx.ellipse(4, b.h - 8, b.w / 2 + 4, 6, 0, 0, TAU); ctx.fill(); }
    drawBagShape(ctx, k, roast);
    ctx.restore();
  }
  function pourStream(ctx, t, k, roast) {
    if (k < 0.7) return;
    var a = (k - 0.7) / 0.3, sx = ST.bagPour.x - 8, sy = ST.bagPour.y + 4, tx = ST.hop.cx + 4, ty = ST.hop.rimY + 2;
    for (var i = 0; i < 14; i++) {
      var q = (t * 2.8 + i / 14) % 1, spread = (hash(i) - 0.5) * 14 * q;
      var px = lerp(sx, tx, q) + spread, py = sy + (ty - sy) * q * q - Math.sin(q * PI) * 6;
      ctx.globalAlpha = a * (q < 0.9 ? 1 : (1 - q) * 10);
      drawBean(ctx, px, py, 9.5, i * 1.7 + t * 9, roast);
    }
    ctx.globalAlpha = 1;
  }

  // ================================================================ 作業台（一柳 + ミル）
  var SA = { last: -1, pour: 0, crank: 0, rhythm: 0, heat: 0 };
  function stepAnim(A, t, s) {
    var dt = A.last < 0 || t < A.last ? 0 : Math.min(0.1, t - A.last);
    A.last = t;
    var f = function (cur, tar, rate) { return dt <= 0 ? tar : cur + (tar - cur) * Math.min(1, dt * rate); };
    A.pour = f(A.pour, s.pouring ? 1 : 0, 7);
    A.crank = f(A.crank, s.cranking ? 1 : 0, 8);
    A.rhythm = f(A.rhythm, clamp(num(s.rhythm, 0), 0, 1), 6);
    A.heat = f(A.heat, clamp(num(s.heat, 0), 0, 1), 6);
    return A;
  }
  // 左手の置き場（表情で変わる）
  function freeHand(ex, cranking, t) {
    var X = ST.ichi.x, Y = ST.ichi.y;
    if (ex === 'happy' && !cranking) return { h: { x: X - 96 + Math.sin(t * 9) * 10, y: Y - 268 }, g: 'open', s: -1 };
    if (ex === 'surprised') return { h: { x: X - 72, y: Y - 194 }, g: 'open', s: -1 };
    if (ex === 'proud') return { h: { x: X - 66, y: Y - 250 }, g: 'peace', s: -1 };
    if (ex === 'sweat' && !cranking) return { h: { x: X - 34, y: Y - 300 }, g: 'fist', s: -1 };
    if (ex === 'sleepy') return { h: { x: X - 14, y: Y - 212 }, g: 'fist', s: -1 };
    if (ex === 'sad') return { h: { x: X - 56, y: Y - 8 }, g: 'flat', s: 1 };
    return { h: { x: X - 76, y: ST.counterTop + 2 }, g: 'flat', s: 1 };
  }
  function drawStationScene(ctx, t, s, A, opt) {
    opt = opt || {};
    var ang = num(s.crankAngle, 0), spd = num(s.crankSpeed, 0), beans = clamp(num(s.beansInHopper, 0), 0, 1);
    var grounds = clamp(num(s.groundsInDrawer, 0), 0, 1), grind = clamp(num(s.grindSetting, 0.5), 0, 1), roast = clamp(num(s.roast, 0.65), 0, 1);
    var ck = A.crank, rh = A.rhythm, heat = A.heat, ex = s.expression || 'normal', i;
    var pv = ST.pivot, kx = pv.x + Math.cos(ang) * ST.crankR, ky = pv.y + Math.sin(ang) * ST.crankR;
    var fh = opt.freeHand || freeHand(ex, s.cranking, t);
    var p = ichiPose({ t: t, x: ST.ichi.x, y: ST.ichi.y, crankAngle: ang, crankK: ck, rhythm: rh, heat: heat, expr: ex,
      handB: { x: kx, y: ky }, gripB: 'knob', sideB: 1, handA: fh.h, gripA: fh.g, sideA: fh.s });
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // リズムの後光
    if (rh > 0.03) {
      ctx.globalCompositeOperation = 'lighter';
      var cx = p.head.x, cy = p.head.y + 60;
      lampGlow(ctx, cx, cy, 240, rh * 0.75, '#ffd060');
      ctx.fillStyle = rgba('#fff0b0', 0.1 * rh);
      for (i = 0; i < 10; i++) { var ra = t * 0.4 + i / 10 * TAU; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, 260, ra, ra + 0.12); ctx.closePath(); ctx.fill(); }
      ctx.globalCompositeOperation = 'source-over';
    }
    drawIchiBody(ctx, p, ST.counterTop + 1);
    // ふきん（左手の下）
    if (fh.g === 'flat' && fh.h.y > ST.counterTop - 10) {
      ctx.save(); ctx.translate(fh.h.x - 2, ST.counterTop + 4);
      ctx.beginPath(); ctx.moveTo(-28, 2); ctx.lineTo(26, 4); ctx.lineTo(22, 11); ctx.lineTo(-24, 10); ctx.closePath(); inkFill(ctx, '#f6f2ea', 2.5);
      ctx.strokeStyle = 'rgba(43,58,92,0.6)'; ctx.lineWidth = 1.5; line(ctx, -22, 6, 20, 7);
      ctx.restore();
    }
    drawIchiArm(ctx, p, 'A');
    // ミル
    var jx = ck > 0.05 && Math.abs(spd) > 0.3 ? Math.sin(t * 47) * 0.5 * ck : 0;
    ctx.save(); ctx.translate(jx, 0);
    ctx.drawImage(ensureMill(ctx), MB.x, MB.y, MB.w, MB.h);
    drawScaleDigits(ctx, s.grams);
    hopperBeans(ctx, t, beans, ang, ck, roast, Math.abs(spd));
    pourStream(ctx, t, A.pour, roast);
    drawRim(ctx);
    drawDial(ctx, grind);
    drawDrawerWindow(ctx, t, grounds, grind, ck * (Math.abs(spd) > 0.15 ? 1 : 0));
    if (heat > 0.25) {
      ctx.globalCompositeOperation = 'lighter';
      lampGlow(ctx, pv.x, pv.y, 46, (heat - 0.25) * 1.2 * (0.85 + 0.15 * Math.sin(t * 9)), '#ff6a20');
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
    // ハンドルと左腕（画面右の腕）
    drawCrank(ctx, t, ang, spd, ck, rh);
    drawIchiArm(ctx, p, 'B');
    drawKnobCap(ctx, kx, ky, rh);
    drawBag(ctx, t, A.pour, roast);
    // 摩擦熱の湯気
    if (heat > 0.3) {
      var ha = (heat - 0.3) / 0.7;
      steam(ctx, pv.x - 4, pv.y - 26, t, 50 + ha * 40, 0.5 * ha, 2, 14, 7);
      steam(ctx, ST.hop.cx, ST.hop.rimY - 4, t * 1.2, 40 + ha * 50, 0.4 * ha, 3, 20, 6);
      ctx.strokeStyle = rgba('#ffffff', 0.25 * ha); ctx.lineWidth = 1.5;
      for (i = 0; i < 3; i++) {
        ctx.beginPath();
        for (var j = 0; j <= 10; j++) { var yy = ST.hop.rimY - 20 - j * 6, xx = ST.hop.cx - 28 + i * 28 + Math.sin(j * 0.9 + t * 8 + i) * 3; if (j) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); }
        ctx.stroke();
      }
    }
    // 鼻歌の音符と光の粒
    var mouthX = p.head.x + p.head.L * 128, mouthY = p.head.y + 30;
    if (rh > 0.15) {
      var nn = Math.ceil(rh * 5);
      for (i = 0; i < nn; i++) {
        var q = (t * 0.45 + i / nn) % 1;
        var nx = mouthX - 20 - q * 80 + Math.sin(q * 7 + i) * 14, ny = mouthY - 30 - q * 150;
        drawNote(ctx, nx, ny, 15 + (i % 2) * 3, i % 2, Math.sin(t * 3 + i) * 0.3, Math.sin(q * PI) * rh, i % 3 === 0 ? '#e8c44a' : '#f6e7b0');
      }
      for (i = 0; i < Math.ceil(rh * 6); i++) {
        var q3 = (t * 0.7 + hash(i)) % 1, sa = ang - (spd >= 0 ? 1 : -1) * (0.4 + hash(i + 3) * 1.6);
        ctx.globalAlpha = Math.sin(q3 * PI) * rh;
        drawSparkle(ctx, pv.x + Math.cos(sa) * (ST.crankR + (hash(i + 5) - 0.5) * 30), pv.y + Math.sin(sa) * (ST.crankR + (hash(i + 7) - 0.5) * 30) - q3 * 20, t, 6 + hash(i) * 5);
      }
      ctx.globalAlpha = 1;
    }
    ichiMarks(ctx, p, ex, t);
    ctx.restore();
    return p;
  }
  // 表情の記号（びっくり・Zzz・きらきら・ハート・もや）。drawStation と drawBrew で共有
  function ichiMarks(ctx, p, ex, t) {
    var hx = p.head.x, hy = p.head.y, i;
    if (ex === 'surprised') {
      ctx.save(); ctx.translate(hx - 76, hy - 66); ctx.rotate(-0.2);
      ctx.beginPath(); ctx.moveTo(-5, -26); ctx.lineTo(5, -26); ctx.lineTo(2.5, 4); ctx.lineTo(-2.5, 4); ctx.closePath(); inkFill(ctx, P.shu, 2.5);
      circle(ctx, 0, 13, 4.5); inkFill(ctx, P.shu, 2.5);
      ctx.restore();
    } else if (ex === 'sleepy') zzz(ctx, hx + 56, hy - 56, t, 14);
    else if (ex === 'proud') { for (i = 0; i < 3; i++) drawSparkle(ctx, hx - 74 + i * 74, hy - 86 + (i % 2) * 18, t + i, 9); }
    else if (ex === 'happy') { for (i = 0; i < 2; i++) { var q4 = (t * 0.6 + i * 0.5) % 1; ctx.globalAlpha = Math.sin(q4 * PI); heartShape(ctx, hx - 84 - i * 16, hy - 40 - q4 * 50, 12, '#e8584a'); } ctx.globalAlpha = 1; }
    else if (ex === 'sad') { puff(ctx, hx - 74, hy - 70, 10, 0.45, '#8090b0'); }
  }

  function drawStation(ctx, t, s) {
    s = s || {};
    t = num(t, 0);
    var dark = s.dark != null ? clamp(num(s.dark, 0), 0, 1) : lastDark;
    stepAnim(SA, t, s);
    ctx.save();
    withDark(ctx, t, dark, 360, 40, 540, 520, function (c) { drawStationScene(c, t, s, SA); });
    ctx.restore();
  }

  // ================================================================ 淹れる（v2: drawBrew / brewGeometry）
  // 作業台と同じ範囲（x 400〜890）に、淹れ方ごとの道具を置き、一柳が手で操作する。
  // 一柳の体・頭の位置は drawStation と同じ（ichiPose を crankK 0 で使う）ので、場面を切り替えても頭が跳ばない。
  var BW = {
    base: 538,                                                  // 道具を置く面（カウンター天板）
    out: { x: 846, y: 538 },                                    // できた一杯（drip / press / cold / turkish）
    outE: { x: 648, y: 538 },                                   // できた一杯（espresso / latte: タンプ台の上）
    drip: { cx: 762, rimY: 374, tipY: 436, rimW: 54, srvTop: 446, lv0: 534, lv1: 476 },
    press: { cx: 722, top: 414, bot: 530, hw: 36, lv0: 528, lv1: 444, mesh0: 420, mesh1: 522, rod: 126, lid: 408 },
    cold: { cx: 715, mouth: 398, hw: 50, lv0: 532, lv1: 436, bag0: 488, bag1: 350 },
    esp: { gx: 800, gy: 448, glTop: 482, glBot: 526, lv0: 520, lvH: 25.2, tampX: 650, tampRim: 506, pivot: { x: 750, y: 382 }, wandTip: { x: 718, y: 494 }, pitX: 706 },
    turk: { cx: 752, potY: 468, liftY: 424 }
  };
  var BREWS = { drip: 1, press: 1, cold: 1, espresso: 1, latte: 1, turkish: 1 };
  function brewKind(b) { return BREWS[b] ? b : 'drip'; }
  function rotP(x, y, a) { var c = Math.cos(a), s = Math.sin(a); return { x: x * c - y * s, y: x * s + y * c }; }

  // 目標の目盛り（どこを 1 として描いているか）。y0 = 量 0 の高さ、y1 = 量 1（目標）の高さ
  function brewGeometry(brew, step) {
    var b = brewKind(brew), g;
    if (b === 'press') {
      var pr = BW.press;
      g = { focus: { x: pr.cx, y: 456, r: 84 }, out: { x: BW.out.x, y: BW.out.y }, levels: { target: { x: pr.cx + pr.hw + 2, y0: pr.lv0, y1: pr.lv1 } },
        plunger: { x: pr.cx, y0: pr.mesh0 - pr.rod, y1: pr.mesh1 - pr.rod } };
    } else if (b === 'cold') {
      var cd = BW.cold;
      g = { focus: { x: cd.cx, y: 456, r: 88 }, out: { x: BW.out.x, y: BW.out.y }, levels: { target: { x: cd.cx + cd.hw + 2, y0: cd.lv0, y1: cd.lv1 } },
        bag: { x: cd.cx, y0: cd.bag0, y1: cd.bag1 } };
    } else if (b === 'espresso' || b === 'latte') {
      var e = BW.esp;
      g = { focus: { x: e.gx, y: 486, r: 60 }, out: { x: BW.outE.x, y: BW.outE.y }, levels: { target: { x: e.gx + 20, y0: e.lv0, y1: e.lv0 - e.lvH } },
        tamp: { x: e.tampX, y: 492, r: 54 }, milk: { x: e.pitX, y: 486, r: 58 } };
      if (step === 'tamp') g.focus = { x: g.tamp.x, y: g.tamp.y, r: g.tamp.r };
      else if (step === 'milk') g.focus = { x: g.milk.x, y: g.milk.y, r: g.milk.r };
    } else if (b === 'turkish') {
      var tk = BW.turk;
      g = { focus: { x: tk.cx - 10, y: 450, r: 80 }, out: { x: BW.out.x, y: BW.out.y }, levels: { target: { x: tk.cx + 30, y0: tk.potY - 30, y1: tk.potY - 58 } } };
    } else {
      var d = BW.drip;
      g = { focus: { x: d.cx, y: 420, r: 86 }, out: { x: BW.out.x, y: BW.out.y }, levels: { target: { x: d.cx + 47, y0: d.lv0, y1: d.lv1 } },
        dripper: { x: d.cx, y: (d.rimY + d.tipY) / 2, r: 60 }, server: { x: d.cx, y: 494, r: 50 } };
    }
    g.brew = b; g.counterY = BW.base;
    g.head = { x: ST.ichi.x + BODY.head.x, y: ST.ichi.y + BODY.head.y, r: BODY.head.r };
    return g;
  }

  // なめらかに追う値（押した/離したで道具がパッと跳ばないように）
  var BA = { last: -1, brew: '', pour: 0, heat: 0, lever: 0, steam: 0, push: 0 };
  function stepBrewAnim(t, s, b) {
    var dt = BA.last < 0 || t < BA.last || BA.brew !== b ? 0 : Math.min(0.1, t - BA.last);
    BA.last = t; BA.brew = b;
    var f = function (cur, tar, rate) { return dt <= 0 ? tar : cur + (tar - cur) * Math.min(1, dt * rate); };
    var pourT = s.kettleTilt != null && isFinite(+s.kettleTilt) ? clamp(+s.kettleTilt, 0, 1) : (s.active ? 1 : 0);
    if (s.step === 'done' || ((b === 'press' || b === 'cold') && s.step && s.step !== 'fill')) pourT = 0;
    BA.pour = f(BA.pour, pourT, 9);
    BA.heat = f(BA.heat, s.heating || (s.heating == null && s.active) ? 1 : 0, 6);
    BA.lever = f(BA.lever, s.flowing ? 1 : 0, 10);
    BA.steam = f(BA.steam, s.steaming ? 1 : 0, 8);
    BA.push = f(BA.push, s.active ? 1 : 0, 12);
  }

  // ---- 共通の小道具
  // 透明なガラスの塗りと輪郭（path は呼ぶ前に作っておく）
  var GLASS_TINT = 'rgba(240,248,252,0.42)';
  function glassInk(ctx, lw, tint) {
    ctx.fillStyle = tint || 'rgba(225,240,248,0.2)'; ctx.fill();
    ctx.strokeStyle = SUMI; ctx.lineWidth = lw || 3; ctx.stroke();
  }
  function glassShine(ctx, x1, y1, x2, y2, w) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = w || 3; line(ctx, x1, y1, x2, y2);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = (w || 3) * 0.5; line(ctx, x1 + 6, y1 + 4, x2 + 5, y2 - 6);
  }
  // 目標の目盛り（ガラスの左右の縁に小さな刻み＋目標だけ金の線）
  function targetMarks(ctx, xl, xr, y, k) {
    ctx.save();
    ctx.setLineDash([4, 4]); ctx.strokeStyle = rgba('#fff4d0', 0.55 * k); ctx.lineWidth = 1.4; line(ctx, xl + 4, y, xr - 4, y);
    ctx.setLineDash([]);
    ctx.strokeStyle = SUMI; ctx.lineWidth = 4; line(ctx, xr - 10, y, xr + 1, y);
    ctx.strokeStyle = P.gold; ctx.lineWidth = 2.2; line(ctx, xr - 10, y, xr + 1, y);
    ctx.fillStyle = P.gold; ctx.beginPath(); ctx.moveTo(xr + 3, y); ctx.lineTo(xr + 9, y - 4); ctx.lineTo(xr + 9, y + 4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = SUMI; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
  }
  // 飛び散るしぶき
  function splashDrops(ctx, t, x, y, w, col, n, k) {
    if (k <= 0.01) return;
    for (var i = 0; i < n; i++) {
      var q = (t * 1.6 + hash(i * 3.7)) % 1, dir = i % 2 ? 1 : -1;
      var vx = dir * (40 + hash(i) * 70), vy = -(70 + hash(i + 9) * 90);
      var px = x + dir * w * (0.3 + hash(i + 2) * 0.7) + vx * q, py = y + vy * q + 260 * q * q;
      ctx.fillStyle = rgba(col, k * (1 - q));
      circle(ctx, px, py, (2.2 + hash(i + 5) * 2.6) * (1 - q * 0.4)); ctx.fill();
    }
  }
  // 水の流れ（注ぎ口 → 水面）。少し弧を描く
  function waterStream(ctx, t, x0, y0, x1, y1, w, col) {
    if (y1 <= y0 + 2 || w <= 0.2) return;
    ctx.save(); ctx.lineCap = 'round';
    var mx = lerp(x0, x1, 0.25) + (x1 - x0) * 0.35, my = lerp(y0, y1, 0.25);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1 + Math.sin(t * 23) * 0.6, y1);
    ctx.strokeStyle = rgba(SUMI, 0.35); ctx.lineWidth = w + 1.6; ctx.stroke();
    ctx.strokeStyle = col || 'rgba(214,236,248,0.95)'; ctx.lineWidth = w; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(0.6, w * 0.3); ctx.stroke();
    // 着水のしぶきと輪
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.2;
    for (var i = 0; i < 2; i++) { var q = (t * 2.5 + i * 0.5) % 1; ctx.globalAlpha = 1 - q; ctx.beginPath(); ctx.ellipse(x1, y1, 3 + q * 12, 1 + q * 2.5, 0, 0, TAU); ctx.stroke(); }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // 細口ケトル（銅）。原点 = 取っ手を握る位置。ang で前に傾く。注ぎ口の先 = (146,-9)
  var KETTLE_TIP = { x: 146, y: -37 };
  function drawKettle(ctx, x, y, ang, t, hot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // 注ぎ口（グースネック）
    ctx.beginPath(); ctx.moveTo(84, 32); ctx.bezierCurveTo(118, 30, 116, -30, 132, -42); ctx.quadraticCurveTo(142, -48, 147, -38);
    ctx.strokeStyle = SUMI; ctx.lineWidth = 10; ctx.stroke();
    ctx.strokeStyle = '#b8693a'; ctx.lineWidth = 5.6; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,220,180,0.7)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(98, 27); ctx.bezierCurveTo(112, 22, 112, -24, 128, -38); ctx.stroke();
    // 取っ手（黒い木）
    ctx.beginPath(); ctx.moveTo(26, -12); ctx.bezierCurveTo(2, -22, -6, -14, -4, 2); ctx.bezierCurveTo(-3, 18, 8, 32, 26, 34);
    ctx.strokeStyle = SUMI; ctx.lineWidth = 12; ctx.stroke();
    ctx.strokeStyle = '#3a2416'; ctx.lineWidth = 7; ctx.stroke();
    // 胴
    ctx.beginPath(); ctx.moveTo(32, -14); ctx.lineTo(82, -14); ctx.quadraticCurveTo(92, -12, 93, 8); ctx.lineTo(95, 38);
    ctx.quadraticCurveTo(95, 46, 86, 46); ctx.lineTo(28, 46); ctx.quadraticCurveTo(19, 46, 19, 38); ctx.lineTo(21, 8); ctx.quadraticCurveTo(22, -12, 32, -14); ctx.closePath();
    var g = ctx.createLinearGradient(19, 0, 95, 0);
    g.addColorStop(0, '#8a4520'); g.addColorStop(0.3, '#e0965c'); g.addColorStop(0.45, '#f6c08a'); g.addColorStop(0.62, '#c0703c'); g.addColorStop(1, '#7a3a18');
    inkFill(ctx, g, 3.5);
    ctx.strokeStyle = 'rgba(60,25,8,0.55)'; ctx.lineWidth = 2; line(ctx, 21, 30, 94, 30);
    ctx.strokeStyle = 'rgba(255,230,200,0.5)'; ctx.lineWidth = 1.2; line(ctx, 21, 33, 94, 33);
    // 蓋とつまみ
    ctx.beginPath(); ctx.ellipse(57, -14, 25, 5, 0, 0, TAU); inkFill(ctx, '#d58a50', 2.5);
    ctx.beginPath(); ctx.ellipse(57, -21, 7, 5, 0, 0, TAU); inkFill(ctx, '#2b1a10', 2.2);
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(54, -23, 3, 1.4, 0, 0, TAU); ctx.fill();
    // 胴のつや
    ctx.fillStyle = 'rgba(255,245,225,0.55)'; ctx.beginPath(); ctx.ellipse(44, 10, 4, 16, 0.05, 0, TAU); ctx.fill();
    ctx.restore();
    if (hot) { var tp = rotP(KETTLE_TIP.x - 4, KETTLE_TIP.y - 6, ang); steam(ctx, x + tp.x, y + tp.y, t * 1.3, 26, 0.3, 1, 0, 4); }
  }
  // 冷水のピッチャー（ガラス）。原点 = 取っ手。注ぎ口の先 = (86,-46)
  var PITCHER_TIP = { x: 86, y: -46 };
  function drawPitcher(ctx, x, y, ang, t) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(18, -30); ctx.bezierCurveTo(-6, -32, -8, 24, 18, 26);
    ctx.strokeStyle = SUMI; ctx.lineWidth = 11; ctx.stroke(); ctx.strokeStyle = '#dcebf2'; ctx.lineWidth = 6; ctx.stroke();
    var body = function () {
      ctx.beginPath(); ctx.moveTo(16, -40); ctx.lineTo(76, -40); ctx.quadraticCurveTo(80, -44, 88, -47); ctx.lineTo(80, -32);
      ctx.lineTo(78, 40); ctx.quadraticCurveTo(78, 46, 70, 46); ctx.lineTo(24, 46); ctx.quadraticCurveTo(16, 46, 16, 40); ctx.closePath();
    };
    // 中の水（水平を保つ）
    ctx.save(); body(); ctx.clip();
    ctx.rotate(-ang);
    var c = rotP(47, 4, ang), sp = rotP(PITCHER_TIP.x, PITCHER_TIP.y + 8, ang), lv = lerp(c.y - 14, Math.max(c.y - 14, sp.y), sm((ang - 0.3) / 0.6));
    ctx.fillStyle = 'rgba(150,200,230,0.55)'; ctx.fillRect(-200, lv, 400, 300);
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(-200, lv, 400, 2);
    ctx.restore();
    body(); glassInk(ctx, 3, 'rgba(225,240,248,0.18)');
    glassShine(ctx, 26, -30, 26, 34, 3);
    ctx.restore();
  }

  // ---- ドリップ
  var DRIP_SPECK = null;
  function dripServerPath(ctx, cx) {
    ctx.beginPath(); ctx.moveTo(cx - 26, 446); ctx.lineTo(cx - 28, 458);
    ctx.bezierCurveTo(cx - 52, 470, cx - 52, 537, cx - 30, 537); ctx.lineTo(cx + 30, 537);
    ctx.bezierCurveTo(cx + 52, 537, cx + 52, 470, cx + 28, 458); ctx.lineTo(cx + 26, 446); ctx.closePath();
  }
  function coneHW(y, rimY, tipY, rimW, tipW) { return lerp(tipW, rimW, clamp((tipY - y) / (tipY - rimY), 0, 1.2)); }
  function drawBrewDrip(ctx, t, s, roast) {
    var d = BW.drip, cx = d.cx, i, q;
    var bed = clamp(num(s.bed, 0), 0, 1), bloom = clamp(num(s.bloom, 0), 0, 1), srv = clamp(num(s.server, 0), 0, 1.3), over = !!s.over;
    var done = s.step === 'done', pk = BA.pour;
    if (done) bed = 0;
    // できあがりのカップ（右）
    drawCup(ctx, BW.out.x, BW.out.y, 0.9, 'drip', done ? 1 : 0, t);
    // ---- サーバー（ガラス）
    var lvY = d.lv0 - srv * (d.lv0 - d.lv1);
    ctx.fillStyle = 'rgba(30,15,5,0.25)'; ctx.beginPath(); ctx.ellipse(cx + 2, 538, 46, 6, 0, 0, TAU); ctx.fill();
    // 取っ手
    ctx.beginPath(); ctx.moveTo(cx + 30, 462); ctx.bezierCurveTo(cx + 66, 460, cx + 66, 512, cx + 42, 516);
    ctx.strokeStyle = SUMI; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = '#e4eef2'; ctx.lineWidth = 4.5; ctx.stroke();
    dripServerPath(ctx, cx); ctx.fillStyle = GLASS_TINT; ctx.fill();
    ctx.save(); dripServerPath(ctx, cx); ctx.clip();
    if (srv > 0.005) {
      var lg = ctx.createLinearGradient(0, lvY, 0, 538); lg.addColorStop(0, '#7a3e18'); lg.addColorStop(0.3, '#4a2410'); lg.addColorStop(1, '#2a1208');
      ctx.fillStyle = lg; ctx.fillRect(cx - 60, lvY, 120, 540 - lvY);
      ctx.beginPath(); ctx.ellipse(cx, lvY, 50, 4.5, 0, 0, TAU); ctx.fillStyle = '#a0623a'; ctx.fill();
      ctx.fillStyle = 'rgba(255,230,190,0.35)'; ctx.beginPath(); ctx.ellipse(cx - 14, lvY - 0.5, 12, 1.3, 0, 0, TAU); ctx.fill();
    }
    // 目盛り（左）
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.2;
    for (i = 1; i <= 4; i++) { var my = d.lv0 - i * 0.25 * (d.lv0 - d.lv1); line(ctx, cx - 40, my, cx - (i % 2 ? 34 : 30), my); }
    ctx.restore();
    dripServerPath(ctx, cx); glassInk(ctx, 3, 'rgba(0,0,0,0)');
    targetMarks(ctx, cx - 44, cx + 44, d.lv1, 1);
    glassShine(ctx, cx - 36, 476, cx - 38, 520, 3.4);
    ctx.beginPath(); ctx.ellipse(cx, 446, 27, 5, 0, 0, TAU); ctx.strokeStyle = SUMI; ctx.lineWidth = 2.6; ctx.stroke();
    // ---- 落ちるしずく（ドリッパーの先 → サーバーの液面）
    var flow = done ? 0 : clamp(bed * 1.6 + (bloom > 0.05 && bed < 0.05 ? 0.15 : 0), 0, 1);
    if (flow > 0.02) {
      var y0 = d.tipY + 6, y1 = Math.max(y0 + 6, lvY - 1);
      if (flow > 0.55) {
        ctx.strokeStyle = '#3d2314'; ctx.lineWidth = 1 + (flow - 0.55) * 4; line(ctx, cx, y0, cx + Math.sin(t * 17) * 0.4, y1);
      }
      for (i = 0; i < 3; i++) {
        q = (t * (1.4 + flow * 1.6) + i / 3) % 1;
        if (q > flow * 1.4 + 0.2) continue;
        var dy = lerp(y0, y1, q * q);
        ctx.fillStyle = '#3d2314'; ctx.beginPath(); ctx.ellipse(cx, dy, 2.2, 3.2, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,220,180,0.7)'; circle(ctx, cx - 0.7, dy - 1, 0.8); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,235,210,0.5)'; ctx.lineWidth = 1;
      q = (t * 2) % 1; ctx.globalAlpha = 1 - q; ctx.beginPath(); ctx.ellipse(cx, y1, 3 + q * 10, 1 + q * 1.8, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (srv > 0.15) steam(ctx, cx + 20, 450, t * 0.9, 30, 0.18 * Math.min(1, srv), 1, 0, 4);
    // ---- ドリッパー（ガラス V60 ＋ ペーパー）
    var rimY = d.rimY, tipY = d.tipY, rW = d.rimW;
    var gTopC = 406 - bloom * 16, gTopE = 407 - bloom * 4;            // 粉の表面（中央・縁）
    var wY = bed > 0.01 ? lerp(gTopC - 2, rimY - 4, bed) : null;
    if (over) wY = rimY - 7 + Math.sin(t * 9) * 0.8;
    // 台座
    ctx.beginPath(); ctx.ellipse(cx, 441, 36, 6, 0, 0, TAU); inkFill(ctx, 'rgba(225,240,248,0.5)', 2.6);
    ctx.beginPath(); ctx.ellipse(cx, 437, 36, 6, 0, 0, TAU); inkFill(ctx, 'rgba(235,245,250,0.6)', 2.6);
    // 取っ手（右）
    ctx.beginPath(); ctx.moveTo(cx + 40, 390); ctx.quadraticCurveTo(cx + 70, 392, cx + 62, 414); ctx.quadraticCurveTo(cx + 54, 420, cx + 28, 418);
    ctx.strokeStyle = SUMI; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = '#e4eef2'; ctx.lineWidth = 4.5; ctx.stroke();
    // 中身（ペーパーの内側でクリップ）
    var innerPath = function (inset) {
      ctx.beginPath(); ctx.moveTo(cx - 5, tipY - 4); ctx.lineTo(cx - rW + inset, rimY - 4);
      ctx.lineTo(cx + rW - inset, rimY - 4); ctx.lineTo(cx + 5, tipY - 4); ctx.closePath();
    };
    ctx.save(); innerPath(5); ctx.clip();
    // 粉（ふくらむとドーム状に）
    ctx.beginPath(); ctx.moveTo(cx - 60, gTopE + 2); ctx.quadraticCurveTo(cx, gTopC - (gTopE - gTopC) * 1.1, cx + 60, gTopE + 2); ctx.lineTo(cx + 60, 450); ctx.lineTo(cx - 60, 450); ctx.closePath();
    var gg = ctx.createLinearGradient(0, gTopC, 0, tipY); gg.addColorStop(0, mix(roastColor(roast), '#2a170c', 0.15)); gg.addColorStop(1, '#1e0f07');
    ctx.fillStyle = gg; ctx.fill();
    if (!DRIP_SPECK) { DRIP_SPECK = []; var R = mulberry(911); for (i = 0; i < 46; i++) DRIP_SPECK.push([R() * 100 - 50, R() * 34, 0.6 + R() * 1.3, R()]); }
    for (i = 0; i < DRIP_SPECK.length; i++) {
      var sp = DRIP_SPECK[i]; ctx.fillStyle = sp[3] < 0.5 ? 'rgba(150,100,60,0.55)' : 'rgba(15,8,3,0.5)';
      ctx.fillRect(cx + sp[0], gTopC + 3 + sp[1], sp[2], sp[2]);
    }
    // ふくらみの泡とひび
    if (bloom > 0.04 && (wY == null || wY > gTopC - 3)) {
      for (i = 0; i < 9; i++) {
        var bx = cx + (hash(i * 5.1) - 0.5) * 54 * (0.6 + bloom * 0.4), bph = (t * (0.8 + hash(i) * 0.9) + hash(i + 3)) % 1;
        var byy = gTopC + Math.abs(bx - cx) * Math.abs(bx - cx) * 0.004 * (1 + bloom) - 1;
        var br = (1.8 + hash(i + 7) * 3) * bloom * (0.5 + bph);
        ctx.strokeStyle = rgba('#fbe6c0', 0.95 * (1 - bph * 0.7)); ctx.lineWidth = 1.3;
        circle(ctx, bx, byy, br); ctx.stroke();
        ctx.fillStyle = rgba('#e8c08a', 0.4 * (1 - bph)); ctx.fill();
      }
      ctx.strokeStyle = rgba('#120804', 0.6 * bloom); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(cx - 14, gTopC + 4); ctx.lineTo(cx - 4, gTopC + 1); ctx.lineTo(cx + 3, gTopC + 5); ctx.lineTo(cx + 15, gTopC + 2); ctx.stroke();
    }
    // 湯（湯面）
    if (wY != null) {
      ctx.fillStyle = over ? 'rgba(190,105,40,0.9)' : 'rgba(176,100,40,0.86)';
      ctx.fillRect(cx - 60, wY, 120, gTopC - wY + 30);
      var whw = coneHW(wY, rimY - 4, tipY - 4, rW - 5, 5);
      ctx.beginPath(); ctx.ellipse(cx, wY, whw, Math.max(1.5, whw * 0.16), 0, 0, TAU); ctx.fillStyle = over ? '#e0a868' : '#d39a5c'; ctx.fill(); ctx.strokeStyle = 'rgba(255,245,225,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
      // 泡（注いでいる所）
      if (pk > 0.1 || over) {
        for (i = 0; i < 8; i++) {
          var fx = cx + (hash(i * 2.2) - 0.5) * whw * 1.4, fq = (t * 1.5 + hash(i)) % 1;
          ctx.fillStyle = rgba('#f4dcb4', 0.8 * (1 - fq)); circle(ctx, fx, wY + (hash(i + 1) - 0.5) * 2, 1 + fq * 2); ctx.fill();
        }
      }
    }
    ctx.restore();
    // ペーパー（濡れたところは透ける）
    var pTop = rimY - 9;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(cx - 5, tipY - 2); ctx.lineTo(cx - rW + 3, pTop + 4); ctx.lineTo(cx + rW - 3, pTop + 4); ctx.lineTo(cx + 5, tipY - 2); ctx.closePath(); ctx.clip();
    var wet = wY != null ? wY : gTopC;
    ctx.fillStyle = 'rgba(250,244,228,0.86)'; ctx.fillRect(cx - 70, pTop - 6, 140, wet - pTop + 6);
    ctx.fillStyle = 'rgba(236,214,180,0.1)'; ctx.fillRect(cx - 70, wet, 140, 80);
    ctx.strokeStyle = 'rgba(160,130,90,0.35)'; ctx.lineWidth = 1;
    for (i = -3; i <= 3; i++) line(ctx, cx + i * 2, tipY - 4, cx + i * 13, pTop + 6);
    ctx.restore();
    // ペーパーの上の縁（ぎざぎざ）
    ctx.beginPath(); ctx.moveTo(cx - rW + 2, pTop + 4);
    for (i = 0; i <= 12; i++) ctx.lineTo(cx - rW + 2 + i * (rW - 2) * 2 / 12, pTop + (i % 2 ? 0 : 3));
    ctx.strokeStyle = SUMI; ctx.lineWidth = 2; ctx.stroke();
    ctx.lineTo(cx + rW - 2, pTop + 6); ctx.lineTo(cx - rW + 2, pTop + 6); ctx.fillStyle = '#fbf6ea'; ctx.fill();
    // ガラスのコーン
    ctx.beginPath(); ctx.moveTo(cx - 12, tipY); ctx.lineTo(cx - rW, rimY); ctx.lineTo(cx + rW, rimY); ctx.lineTo(cx + 12, tipY); ctx.closePath();
    ctx.fillStyle = 'rgba(225,240,248,0.16)'; ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.2;
    for (i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 4, tipY - 2); ctx.quadraticCurveTo(cx + i * 14 + 8, (rimY + tipY) / 2, cx + i * 20 + 4, rimY + 3); ctx.stroke(); }
    glassShine(ctx, cx - rW + 9, rimY + 6, cx - 16, tipY - 8, 3);
    ctx.beginPath(); ctx.ellipse(cx, rimY, rW, 8, 0, PI, TAU); ctx.strokeStyle = SUMI; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx, rimY, rW, 8, 0, 0, PI); ctx.lineWidth = 3; ctx.stroke();
    // あふれそう: 縁が赤く脈打ち、外側をつたう筋
    if (over) {
      var pul = 0.6 + 0.4 * Math.sin(t * 10);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; lampGlow(ctx, cx, rimY, 80, 0.75 * pul, '#ff5a2a'); ctx.restore();
      ctx.beginPath(); ctx.ellipse(cx, rimY, rW + 2, 9, 0, 0, TAU); ctx.strokeStyle = rgba(P.shu, 0.9 * pul); ctx.lineWidth = 3; ctx.stroke();
      var rq = (t * 0.9) % 1;
      ctx.strokeStyle = 'rgba(120,70,30,0.85)'; ctx.lineWidth = 3;
      line(ctx, cx - rW + 2, rimY + 2, lerp(cx - rW + 2, cx - 16, rq), lerp(rimY + 2, tipY - 6, rq));
      ctx.fillStyle = 'rgba(120,70,30,0.9)'; circle(ctx, lerp(cx - rW + 2, cx - 16, rq), lerp(rimY + 2, tipY - 6, rq) + 2, 3); ctx.fill();
    }
    // 蒸らしの香り
    if (bloom > 0.05 && !done) { ctx.globalAlpha = 0.8; drawAroma(ctx, cx, rimY - 8, t, bloom * 0.55); ctx.globalAlpha = 1; }
    else if (wY != null) steam(ctx, cx, rimY - 8, t, 34, 0.25, 2, 22, 5);
    return { streamTo: wY != null ? wY : gTopC - 1, cx: cx };
  }

  // ---- フレンチプレス
  function pressLiquidCol(steep) { return mix('#b8803f', '#2a150a', sm(clamp(steep, 0, 1))); }
  function drawPlungerAssembly(ctx, cx, meshY, rod, lidY, onGlass, push) {
    var knobY = meshY - rod;
    // ロッド
    ctx.strokeStyle = SUMI; ctx.lineWidth = 6; line(ctx, cx, knobY, cx, meshY);
    ctx.strokeStyle = '#c9ccd0'; ctx.lineWidth = 3; line(ctx, cx, knobY, cx, meshY);
    // 網（フィルター）
    ctx.beginPath(); ctx.ellipse(cx, meshY, 34, 5, 0, 0, TAU); inkFill(ctx, 'rgba(190,195,200,0.9)', 2.4);
    ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(60,60,70,0.55)'; ctx.lineWidth = 0.8;
    for (var i = -6; i <= 6; i++) { line(ctx, cx + i * 6, meshY - 6, cx + i * 6 + 3, meshY + 6); line(ctx, cx + i * 6, meshY - 6, cx + i * 6 - 3, meshY + 6); }
    ctx.restore();
    ctx.strokeStyle = '#8a8f96'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(cx, meshY + 2, 34, 5, 0, 0.1, PI - 0.1); ctx.stroke();
    // 蓋
    if (lidY != null) {
      ctx.beginPath(); ctx.moveTo(cx - 40, lidY + 4); ctx.lineTo(cx - 40, lidY - 1); ctx.quadraticCurveTo(cx, lidY - 16, cx + 40, lidY - 1); ctx.lineTo(cx + 40, lidY + 4);
      ctx.ellipse(cx, lidY + 4, 40, 5, 0, 0, PI, false); ctx.closePath();
      var lg = ctx.createLinearGradient(cx - 40, 0, cx + 40, 0); lg.addColorStop(0, '#8c6a1a'); lg.addColorStop(0.35, '#f0d27a'); lg.addColorStop(1, '#7a5a14');
      inkFill(ctx, lg, 2.8);
      ctx.strokeStyle = SUMI; ctx.lineWidth = 6; line(ctx, cx, knobY, cx, lidY - 6);
      ctx.strokeStyle = '#d8dadd'; ctx.lineWidth = 3; line(ctx, cx, knobY, cx, lidY - 6);
    }
    // つまみ（黒い玉）
    var sq = push || 0;
    ctx.beginPath(); ctx.ellipse(cx, knobY - 6 + sq, 10 + sq, 9 - sq * 0.6, 0, 0, TAU); inkFill(ctx, '#2b1d14', 2.6);
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.ellipse(cx - 3, knobY - 9, 3, 2, -0.4, 0, TAU); ctx.fill();
    return knobY;
  }
  function drawBrewPress(ctx, t, s, roast) {
    var pr = BW.press, cx = pr.cx, hw = pr.hw, i, q;
    var water = clamp(num(s.water, 0), 0, 1.3), steep = clamp(num(s.steep, 0), 0, 1), pl = clamp(num(s.plunger, 0), 0, 1);
    var step = s.step || 'fill', done = step === 'done', fill = step === 'fill';
    var wY = pr.lv0 - water * (pr.lv0 - pr.lv1), meshY = lerp(pr.mesh0, pr.mesh1, pl);
    if (fill) drawPlungerAssembly(ctx, BW.out.x, 532, pr.rod, 522, false, 0);
    else drawCup(ctx, BW.out.x, BW.out.y, 0.9, 'press', done ? 1 : 0, t);
    // 影
    ctx.fillStyle = 'rgba(30,15,5,0.25)'; ctx.beginPath(); ctx.ellipse(cx + 6, 538, 52, 6, 0, 0, TAU); ctx.fill();
    // 取っ手（右）
    ctx.beginPath(); ctx.moveTo(cx + hw, 430); ctx.bezierCurveTo(cx + hw + 34, 428, cx + hw + 32, 508, cx + hw, 510);
    ctx.strokeStyle = SUMI; ctx.lineWidth = 13; ctx.stroke(); ctx.strokeStyle = '#2b1d14'; ctx.lineWidth = 8; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + hw + 10, 440); ctx.bezierCurveTo(cx + hw + 24, 450, cx + hw + 24, 490, cx + hw + 12, 500); ctx.stroke();
    // 中身
    var top = pr.top, bot = pr.bot;
    ctx.beginPath(); rrect(ctx, cx - hw, top, hw * 2, bot - top, 5); ctx.fillStyle = GLASS_TINT; ctx.fill();
    ctx.save(); ctx.beginPath(); rrect(ctx, cx - hw + 2, top, hw * 2 - 4, bot - top, 4); ctx.clip();
    if (water > 0.005) {
      var col = pressLiquidCol(steep);
      if (meshY > wY + 2 && !fill) {
        // 網より上: 澄んだコーヒー / 下: 粉がぎゅっと
        ctx.fillStyle = rgba(mix(col, '#7a4422', 0.25), 0.85); ctx.fillRect(cx - 60, wY, 120, meshY - wY);
        ctx.fillStyle = mix(col, '#140904', 0.55); ctx.fillRect(cx - 60, meshY, 120, 140);
        for (i = 0; i < 30; i++) { ctx.fillStyle = i % 2 ? 'rgba(150,100,60,0.5)' : 'rgba(10,5,2,0.5)'; ctx.fillRect(cx - hw + 4 + hash(i) * (hw * 2 - 8), meshY + 4 + hash(i + 40) * (bot - meshY - 6), 1.6, 1.6); }
      } else {
        ctx.fillStyle = rgba(col, 0.88); ctx.fillRect(cx - 60, wY, 120, 140);
        // 浮いた粉の層（クラスト）と漂う粉
        var cr = 7 + 3 * (1 - steep);
        ctx.fillStyle = mix(roastColor(roast), '#1e0f06', 0.45); ctx.fillRect(cx - 60, wY, 120, cr);
        for (i = 0; i < 22; i++) { ctx.fillStyle = i % 3 ? 'rgba(170,115,70,0.6)' : 'rgba(10,5,2,0.6)'; ctx.fillRect(cx - hw + 4 + hash(i * 2) * (hw * 2 - 8), wY + hash(i + 11) * cr, 1.8, 1.8); }
        for (i = 0; i < 16; i++) {
          var fy = wY + cr + ((hash(i * 3) + t * 0.03 * (1 + hash(i))) % 1) * (bot - wY - cr);
          ctx.fillStyle = 'rgba(40,20,8,0.45)'; ctx.fillRect(cx - hw + 5 + hash(i + 70) * (hw * 2 - 10) + Math.sin(t + i) * 2, fy, 1.5, 1.5);
        }
      }
      ctx.beginPath(); ctx.ellipse(cx, wY, hw - 2, 4, 0, 0, TAU); ctx.fillStyle = mix(pressLiquidCol(steep), '#d8a870', 0.35); ctx.fill();
      // 泡の粒
      ctx.fillStyle = 'rgba(240,215,170,0.7)'; for (i = 0; i < 6; i++) { circle(ctx, cx - 24 + i * 9, wY + Math.sin(i * 2 + t) * 0.8, 1.3 + hash(i) * 0.8); ctx.fill(); }
    }
    ctx.restore();
    // 網とロッド（ガラスの中は少し霞む）
    var knobY = null;
    if (!fill) {
      ctx.save(); ctx.beginPath(); ctx.rect(cx - 80, 0, 160, BW.base); ctx.clip();
      knobY = drawPlungerAssembly(ctx, cx, meshY, pr.rod, pr.lid, true, BA.push * (step === 'press' ? 3 : 0));
      ctx.restore();
    }
    // ガラス
    ctx.beginPath(); rrect(ctx, cx - hw, top, hw * 2, bot - top, 5); glassInk(ctx, 3, 'rgba(225,240,248,0.12)');
    glassShine(ctx, cx - hw + 8, top + 10, cx - hw + 8, bot - 12, 3.4);
    targetMarks(ctx, cx - hw, cx + hw, pr.lv1, 1);
    // 金の枠と脚
    ctx.strokeStyle = SUMI; ctx.lineWidth = 7; line(ctx, cx - hw - 1, top + 6, cx - hw - 1, bot); line(ctx, cx + hw + 1, top + 6, cx + hw + 1, bot);
    ctx.strokeStyle = P.gold; ctx.lineWidth = 3.5; line(ctx, cx - hw - 1, top + 6, cx - hw - 1, bot); line(ctx, cx + hw + 1, top + 6, cx + hw + 1, bot);
    ctx.beginPath(); rrect(ctx, cx - hw - 6, bot - 2, hw * 2 + 12, 10, 3); inkFill(ctx, '#c9a227', 2.6);
    ctx.fillStyle = 'rgba(255,245,200,0.6)'; ctx.fillRect(cx - hw - 2, bot, hw * 2 + 4, 1.6);
    ctx.beginPath(); rrect(ctx, cx - hw - 3, top + 18, hw * 2 + 6, 7, 2); inkFill(ctx, '#c9a227', 2.2);
    // 注ぎ口
    ctx.beginPath(); ctx.moveTo(cx - hw, top + 2); ctx.lineTo(cx - hw - 9, top - 3); ctx.lineTo(cx - hw, top + 10); ctx.closePath(); inkFill(ctx, '#d8b84a', 2);
    if (fill) { ctx.beginPath(); ctx.ellipse(cx, top, hw, 5, 0, 0, TAU); ctx.strokeStyle = SUMI; ctx.lineWidth = 2.6; ctx.stroke(); }
    // ブシャッ
    if (s.splash) {
      splashDrops(ctx, t, cx, pr.lid - 4, hw, '#4a2610', 14, 1);
      ctx.fillStyle = 'rgba(70,36,14,0.8)';
      for (i = 0; i < 3; i++) { q = (t * 0.7 + i * 0.33) % 1; ctx.beginPath(); ctx.ellipse(cx - hw + 10 + i * 26, top + 6 + q * 60, 2.4, 4 + q * 3, 0, 0, TAU); ctx.fill(); }
    }
    if (!fill && steep > 0.05 && !s.splash) steam(ctx, cx - 20, pr.lid - 10, t, 30, 0.22, 2, 26, 4);
    return { streamTo: water > 0.005 ? wY : bot - 4, knobY: knobY, cx: cx };
  }

  // ---- 水出し
  function coldJarPath(ctx, cx, hw, mouth) {
    ctx.beginPath(); ctx.moveTo(cx - 40, mouth); ctx.lineTo(cx - 40, mouth + 12);
    ctx.quadraticCurveTo(cx - hw, mouth + 14, cx - hw, mouth + 30); ctx.lineTo(cx - hw, 528); ctx.quadraticCurveTo(cx - hw, 538, cx - hw + 10, 538);
    ctx.lineTo(cx + hw - 10, 538); ctx.quadraticCurveTo(cx + hw, 538, cx + hw, 528); ctx.lineTo(cx + hw, mouth + 30);
    ctx.quadraticCurveTo(cx + hw, mouth + 14, cx + 40, mouth + 12); ctx.lineTo(cx + 40, mouth); ctx.closePath();
  }
  function drawFilterBag(ctx, t, bx, by, wetK, roast) {
    ctx.save(); ctx.translate(bx, by);
    var bagPath = function () { ctx.beginPath(); ctx.moveTo(-6, -34); ctx.bezierCurveTo(-34, -24, -32, 30, -2, 33); ctx.bezierCurveTo(32, 30, 34, -24, 6, -34); ctx.closePath(); };
    bagPath(); ctx.fillStyle = mix('#efe6d2', '#b89a74', wetK); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = rgba(mix(roastColor(roast), '#24130a', 0.5), 0.88); ctx.beginPath(); ctx.ellipse(0, 12, 26, 22, 0, 0, TAU); ctx.fill();
    for (var i = 0; i < 26; i++) { ctx.fillStyle = i % 2 ? 'rgba(160,110,70,0.6)' : 'rgba(15,8,3,0.6)'; ctx.fillRect(-22 + hash(i) * 44, -4 + hash(i + 30) * 34, 1.8, 1.8); }
    ctx.strokeStyle = 'rgba(255,250,235,0.35)'; ctx.lineWidth = 0.8;
    for (i = -6; i <= 6; i++) { line(ctx, i * 6 - 20, -34, i * 6 + 20, 34); line(ctx, i * 6 + 20, -34, i * 6 - 20, 34); }
    ctx.restore();
    bagPath(); ctx.strokeStyle = SUMI; ctx.lineWidth = 2.6; ctx.stroke();
    // 口の絞り
    ctx.beginPath(); ctx.ellipse(0, -34, 8, 3.5, 0, 0, TAU); inkFill(ctx, '#efe6d2', 2);
    ctx.strokeStyle = P.shu; ctx.lineWidth = 2.4; line(ctx, -7, -30, 7, -30);
    ctx.restore();
  }
  function drawBrewCold(ctx, t, s, roast) {
    var cd = BW.cold, cx = cd.cx, hw = cd.hw, i, q;
    var water = clamp(num(s.water, 0), 0, 1.3), steep = clamp(num(s.steep, 0), 0, 1), pl = clamp(num(s.plunger, 0), 0, 1);
    var step = s.step || 'fill', done = step === 'done';
    var wY = cd.lv0 - water * (cd.lv0 - cd.lv1), by = lerp(cd.bag0, cd.bag1, pl), bagBot = by + 33;
    drawCup(ctx, BW.out.x, BW.out.y, 0.9, 'cold', done ? 1 : 0, t);
    ctx.fillStyle = 'rgba(30,15,5,0.25)'; ctx.beginPath(); ctx.ellipse(cx + 4, 538, hw + 8, 6, 0, 0, TAU); ctx.fill();
    // 中の袋（水より先に描き、水の色をかぶせる）
    var inWater = water > 0.02 && bagBot > wY + 4;
    ctx.save(); coldJarPath(ctx, cx, hw, cd.mouth); ctx.clip();
    drawFilterBag(ctx, t, cx, by, water > 0.02 ? 0.6 : 0.15, roast);
    ctx.restore();
    // 水（コーヒー色に染まっていく）
    ctx.save(); coldJarPath(ctx, cx, hw, cd.mouth); ctx.clip();
    ctx.fillStyle = 'rgba(240,248,252,0.25)'; ctx.fillRect(cx - 80, cd.mouth, 160, Math.max(0, (water > 0.005 ? wY : 540) - cd.mouth));
    if (water > 0.005) {
      var col = mix('#bcd8e6', '#3a1f0e', sm(steep));
      ctx.fillStyle = rgba(col, lerp(0.4, 0.93, sm(steep))); ctx.fillRect(cx - 80, wY, 160, 160);
      ctx.beginPath(); ctx.ellipse(cx, wY, hw - 2, 4.5, 0, 0, TAU); ctx.fillStyle = rgba(mix(col, '#ffffff', 0.25), 0.8); ctx.fill();
      // 袋から溶け出す色のもや
      if (inWater && steep < 0.95) {
        ctx.lineCap = 'round';
        for (i = 0; i < 5; i++) {
          var ph = (t * 0.12 + hash(i)) % 1, sx = cx + (i - 2) * 9;
          ctx.strokeStyle = rgba('#5a3018', 0.28 * Math.sin(ph * PI) * (1 - steep * 0.7)); ctx.lineWidth = 6 + ph * 8;
          ctx.beginPath(); ctx.moveTo(sx, by + 10);
          ctx.bezierCurveTo(sx + Math.sin(t * 0.7 + i) * 20, by + 10 - ph * 30, sx + (i - 2) * 12, by + 30 + ph * 20, sx + (i - 2) * 16 + Math.sin(t * 0.5 + i) * 6, Math.min(530, by + 40 + ph * 40));
          ctx.stroke();
        }
      }
    }
    // 結露の粒
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (i = 0; i < 14; i++) { var dy = ((t * 0.05 + hash(i)) % 1) * 20; circle(ctx, cx - hw + 6 + hash(i + 4) * (hw * 2 - 12), cd.mouth + 40 + hash(i + 2) * 80 + dy, 1 + hash(i) * 1.2); ctx.fill(); }
    ctx.restore();
    // 持ち上げた袋（瓶の口より上の部分）と、したたり
    if (by - 34 < cd.mouth) {
      ctx.save(); ctx.beginPath(); ctx.rect(cx - 200, 0, 400, cd.mouth + 1); ctx.clip();
      drawFilterBag(ctx, t, cx, by, 0.6, roast);
      ctx.restore();
    }
    if (!inWater && pl > 0.05) {
      var dc = mix('#bcd8e6', '#3a1f0e', sm(steep));
      for (i = 0; i < 3; i++) {
        q = (t * 1.8 + i / 3) % 1;
        var dyy = lerp(bagBot, Math.max(bagBot + 4, wY), q * q);
        ctx.fillStyle = dc; ctx.beginPath(); ctx.ellipse(cx + (i - 1) * 7, dyy, 2, 3, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = SUMI; ctx.lineWidth = 0.8; ctx.stroke();
      }
    }
    // 瓶
    coldJarPath(ctx, cx, hw, cd.mouth); glassInk(ctx, 3, 'rgba(225,240,248,0.1)');
    glassShine(ctx, cx - hw + 9, cd.mouth + 34, cx - hw + 9, 520, 3.6);
    targetMarks(ctx, cx - hw, cx + hw, cd.lv1, 1);
    // ねじ山
    ctx.strokeStyle = 'rgba(26,22,18,0.6)'; ctx.lineWidth = 1.6; line(ctx, cx - 40, cd.mouth + 4, cx + 40, cd.mouth + 6); line(ctx, cx - 40, cd.mouth + 8, cx + 40, cd.mouth + 10);
    ctx.beginPath(); ctx.ellipse(cx, cd.mouth, 40, 5, 0, 0, TAU); ctx.strokeStyle = SUMI; ctx.lineWidth = 2.6; ctx.stroke();
    // ラベル（和紙に「水出し」の代わりに藍の柳）
    ctx.save(); ctx.translate(cx + 20, 488); ctx.rotate(0.04);
    ctx.beginPath(); rrect(ctx, -12, -16, 24, 30, 2); inkFill(ctx, '#f6eedd', 1.8);
    ctx.strokeStyle = P.ai; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-4, -10); ctx.quadraticCurveTo(4, -4, 2, 10); ctx.stroke();
    ctx.fillStyle = P.ai; for (i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(-1 + i * 2.5, -4 + i * 5, 1.5, 3.4, 0.6, 0, TAU); ctx.fill(); }
    ctx.restore();
    // 割り箸（袋のひもを結ぶ）とひも
    ctx.strokeStyle = SUMI; ctx.lineWidth = 7; line(ctx, cx - 60, cd.mouth - 3, cx + 62, cd.mouth - 6);
    ctx.strokeStyle = '#e2c792'; ctx.lineWidth = 4; line(ctx, cx - 60, cd.mouth - 3, cx + 62, cd.mouth - 6);
    var knot = step === 'press' || pl > 0.02 ? null : { x: cx + 18, y: cd.mouth - 5 };
    ctx.strokeStyle = '#efe6d2'; ctx.lineWidth = 1.8;
    if (!knot) { // 一柳がひもを持って引き上げる
      ctx.strokeStyle = SUMI; ctx.lineWidth = 3.4; line(ctx, cx, by - 36, cx, by - 36 - 44);
      ctx.strokeStyle = '#efe6d2'; ctx.lineWidth = 1.8; line(ctx, cx, by - 36, cx, by - 36 - 44);
    } else {
      ctx.beginPath(); ctx.moveTo(cx, by - 36); ctx.quadraticCurveTo(cx + 4, (by - 36 + knot.y) / 2, knot.x, knot.y); ctx.stroke();
      ctx.fillStyle = '#efe6d2'; circle(ctx, knot.x, knot.y, 3); ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 1; ctx.stroke();
    }
    if (s.splash) splashDrops(ctx, t, cx, cd.mouth - 4, 30, '#6a4a30', 12, 1);
    return { streamTo: water > 0.005 ? wY : 530, bagTop: by - 36, cx: cx, knotted: !!knot };
  }

  // ---- エスプレッソ / ラテ（小さなエスプレッソマシン）
  var espCache = { cv: null, s: 0 };
  var EB = { x: 700, y: 312, w: 190, h: 230 };
  function paintEspStatic(x) {
    var e = BW.esp, i;
    x.lineJoin = 'round'; x.lineCap = 'round';
    x.fillStyle = 'rgba(30,15,5,0.28)'; x.beginPath(); x.ellipse(822, 538, 70, 6, 0, 0, TAU); x.fill();
    // 受け皿（ドリップトレイ）
    x.beginPath(); rrect(x, 758, 524, 128, 14, 4); inkFill(x, '#9aa0a6', 2.6);
    x.strokeStyle = 'rgba(40,40,46,0.6)'; x.lineWidth = 1.2; for (i = 0; i < 12; i++) line(x, 764 + i * 10, 527, 764 + i * 10, 533);
    x.fillStyle = 'rgba(255,255,255,0.5)'; x.fillRect(762, 525.5, 120, 1.5);
    // 後ろの柱
    x.beginPath(); rrect(x, 840, 430, 44, 98, 6);
    var cg = x.createLinearGradient(840, 0, 884, 0); cg.addColorStop(0, '#d9c7a2'); cg.addColorStop(0.4, '#f6ecd6'); cg.addColorStop(1, '#c4b08a');
    inkFill(x, cg, 3);
    // 本体
    x.beginPath(); rrect(x, 748, 334, 136, 112, 16);
    var bg = x.createLinearGradient(0, 334, 0, 446); bg.addColorStop(0, '#f8efdc'); bg.addColorStop(0.6, '#ecdcb8'); bg.addColorStop(1, '#cdb88e');
    inkFill(x, bg, 3.5);
    x.fillStyle = 'rgba(255,255,255,0.45)'; x.beginPath(); rrect(x, 756, 340, 120, 8, 4); x.fill();
    // 真鍮の帯
    [[352, 5], [430, 6]].forEach(function (b) { x.beginPath(); x.rect(749, b[0], 134, b[1]); inkFill(x, '#c9a227', 1.6); });
    // 柳の紋（朱の丸）
    x.beginPath(); x.arc(804, 392, 15, 0, TAU); inkFill(x, P.shu, 2.6);
    x.strokeStyle = '#f2ead8'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(800, 382); x.quadraticCurveTo(808, 388, 806, 402); x.stroke();
    x.fillStyle = '#f2ead8'; for (i = 0; i < 3; i++) { x.beginPath(); x.ellipse(803 + i * 2.5, 387 + i * 5, 1.6, 3.6, 0.6, 0, TAU); x.fill(); }
    // 圧力計の枠
    x.beginPath(); x.arc(856, 384, 17, 0, TAU); inkFill(x, '#c9a227', 2.6);
    x.beginPath(); x.arc(856, 384, 12.5, 0, TAU); inkFill(x, '#fbf7ee', 1.6);
    x.strokeStyle = P.shu; x.lineWidth = 2.4; x.beginPath(); x.arc(856, 384, 9.5, -0.6, 0.4); x.stroke();
    x.strokeStyle = P.green; x.beginPath(); x.arc(856, 384, 9.5, -1.6, -0.6); x.stroke();
    // 上のカップ温め（伏せたデミタス）
    x.strokeStyle = SUMI; x.lineWidth = 3; line(x, 760, 334, 872, 334);
    [784, 818, 852].forEach(function (cx2, k) {
      x.beginPath(); x.moveTo(cx2 - 12, 333); x.lineTo(cx2 - 9, 318); x.quadraticCurveTo(cx2, 314, cx2 + 9, 318); x.lineTo(cx2 + 12, 333); x.closePath();
      inkFill(x, k === 1 ? '#f2e3c6' : '#fbf7ee', 2.4);
      x.strokeStyle = k === 1 ? P.yanagi : P.shu; x.lineWidth = 1.6; line(x, cx2 - 10, 326, cx2 + 10, 326);
    });
    // スチームのつまみ
    x.beginPath(); x.arc(770, 414, 8, 0, TAU); inkFill(x, '#c9a227', 2);
    x.beginPath(); x.arc(770, 414, 5, 0, TAU); inkFill(x, '#2b1d14', 1.6);
    x.fillStyle = 'rgba(255,255,255,0.5)'; x.beginPath(); x.arc(768.5, 412.5, 1.6, 0, TAU); x.fill();
    // スチームノズル
    x.beginPath(); x.moveTo(750, 432); x.lineTo(730, 434); x.quadraticCurveTo(720, 436, 719, 448); x.lineTo(e.wandTip.x, e.wandTip.y);
    x.strokeStyle = SUMI; x.lineWidth = 8; x.stroke(); x.strokeStyle = '#d2d6da'; x.lineWidth = 4.4; x.stroke();
    x.strokeStyle = 'rgba(255,255,255,0.8)'; x.lineWidth = 1.2; line(x, 718.5, 450, 717.5, e.wandTip.y - 4);
    // グループヘッド
    x.beginPath(); rrect(x, e.gx - 20, e.gy - 2, 40, 16, 3);
    var gg = x.createLinearGradient(e.gx - 20, 0, e.gx + 20, 0); gg.addColorStop(0, '#8c6a1a'); gg.addColorStop(0.4, '#f0d27a'); gg.addColorStop(1, '#7a5a14');
    inkFill(x, gg, 2.6);
    x.strokeStyle = 'rgba(60,40,10,0.5)'; x.lineWidth = 1; for (i = 0; i < 5; i++) line(x, e.gx - 14 + i * 7, e.gy + 1, e.gx - 14 + i * 7, e.gy + 11);
    // レバーの台座
    x.beginPath(); x.arc(e.pivot.x, e.pivot.y, 7, 0, TAU); inkFill(x, '#c9a227', 2.4);
  }
  function ensureEsp(ctx) {
    var s = Math.min(2, Math.max(1, Math.round(devScale(ctx) * 4) / 4));
    if (espCache.cv && espCache.s === s) return espCache.cv;
    var cv = makeCanvas(EB.w * s, EB.h * s), x = cv.getContext('2d');
    x.scale(s, s); x.translate(-EB.x, -EB.y);
    paintEspStatic(x);
    espCache.cv = cv; espCache.s = s;
    return cv;
  }
  function portafilter(ctx, cx, rimY, handleTo, grounds, tampK) {
    // ハンドル
    ctx.strokeStyle = SUMI; ctx.lineWidth = 11; line(ctx, cx, rimY + 6, handleTo.x, handleTo.y);
    ctx.strokeStyle = '#2b1d14'; ctx.lineWidth = 7; line(ctx, cx + (handleTo.x > cx ? 22 : -22), rimY + 6 + (handleTo.y - rimY - 6) * 0.35, handleTo.x, handleTo.y);
    ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 7; line(ctx, cx, rimY + 6, cx + (handleTo.x > cx ? 22 : -22), rimY + 6 + (handleTo.y - rimY - 6) * 0.35);
    // 注ぎ口
    ctx.beginPath(); ctx.rect(cx - 9, rimY + 14, 6, 6); ctx.rect(cx + 3, rimY + 14, 6, 6); inkFill(ctx, '#b8bcc0', 1.6);
    // バスケット
    ctx.beginPath(); ctx.moveTo(cx - 20, rimY); ctx.lineTo(cx - 17, rimY + 15); ctx.lineTo(cx + 17, rimY + 15); ctx.lineTo(cx + 20, rimY); ctx.closePath();
    var bg = ctx.createLinearGradient(cx - 20, 0, cx + 20, 0); bg.addColorStop(0, '#8d9298'); bg.addColorStop(0.4, '#eef0f2'); bg.addColorStop(1, '#7c8187');
    inkFill(ctx, bg, 2.6);
    if (grounds) {
      var mh = 9 * (1 - clamp(tampK * 1.3, 0, 1));
      ctx.beginPath(); ctx.moveTo(cx - 19, rimY + 1); ctx.quadraticCurveTo(cx, rimY - mh * 2, cx + 19, rimY + 1);
      ctx.ellipse(cx, rimY + 1, 19, 3.5, 0, 0, PI, false); ctx.closePath();
      ctx.fillStyle = tampK > 0.75 ? '#3a2012' : '#5a3820'; ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 1.6; ctx.stroke();
      if (mh > 1) { ctx.fillStyle = 'rgba(160,110,70,0.6)'; for (var i = 0; i < 10; i++) ctx.fillRect(cx - 14 + hash(i) * 28, rimY - mh * 0.8 + hash(i + 9) * mh, 1.4, 1.4); }
      return rimY - mh;
    }
    ctx.beginPath(); ctx.ellipse(cx, rimY, 20, 3.5, 0, 0, TAU); ctx.strokeStyle = SUMI; ctx.lineWidth = 2; ctx.stroke();
    return rimY;
  }
  // タンパーの底の位置（粉の山の上 → 押すほど下へ）
  function tamperPos(tamp, t) {
    var e = BW.esp, mh = 9 * (1 - clamp(tamp * 1.3, 0, 1)), gTop = e.tampRim - mh, press = BA.push;
    var y = tamp > 0.02 || press > 0.1 ? lerp(gTop, e.tampRim + 4, sm(tamp)) : gTop - 6 - Math.sin(t * 3) * 1.5;
    return { x: e.tampX, y: y, shake: press > 0.3 ? Math.sin(t * 50) * 0.7 * press : 0 };
  }
  function espLever() {
    var e = BW.esp, la = lerp(2.35, -2.25, BA.lever);
    return { x: e.pivot.x + Math.cos(la) * 36, y: e.pivot.y + Math.sin(la) * 36 };
  }
  function turkPot(done) {
    var tk = BW.turk, hk = done ? 0 : BA.heat, rot = lerp(-0.1, 0, hk), px = lerp(tk.cx - 8, tk.cx, hk), py = lerp(tk.liftY, tk.potY, hk), g = rotP(-104, -72, rot);
    return { x: px, y: py, rot: rot, hk: hk, grip: { x: px + g.x, y: py + g.y } };
  }
  function drawBrewEsp(ctx, t, s, roast, latte) {
    var e = BW.esp, gx = e.gx, i, q;
    var step = s.step || 'tamp', done = step === 'done';
    var tamp = clamp(num(s.tamp, step === 'tamp' ? 0 : 1), 0, 1), shot = clamp(num(s.shot, step === 'tamp' ? 0 : 1), 0, 1.4);
    var milkTemp = clamp(num(s.milkTemp, done ? 1 : 0), 0, 1.2), milkFoam = clamp(num(s.milkFoam, done ? 1 : 0), 0, 1.3);
    var res = { cx: gx };
    ctx.drawImage(ensureEsp(ctx), EB.x, EB.y, EB.w, EB.h);
    // 圧力計の針（抽出中に上がる）
    var na = lerp(-2.6, -0.2, BA.lever * (0.85 + 0.05 * Math.sin(t * 20)));
    ctx.strokeStyle = SUMI; ctx.lineWidth = 1.6; line(ctx, 856, 384, 856 + Math.cos(na) * 10, 384 + Math.sin(na) * 10);
    ctx.fillStyle = SUMI; circle(ctx, 856, 384, 2); ctx.fill();
    // レバー（抽出中は上、止めると下）
    var lv = espLever(), kx = lv.x, ky = lv.y;
    ctx.strokeStyle = SUMI; ctx.lineWidth = 7; line(ctx, e.pivot.x, e.pivot.y, kx, ky);
    ctx.strokeStyle = '#d2d6da'; ctx.lineWidth = 3.6; line(ctx, e.pivot.x, e.pivot.y, kx, ky);
    ctx.beginPath(); ctx.ellipse(kx, ky, 7, 7, 0, 0, TAU); inkFill(ctx, '#2b1d14', 2.4);
    res.lever = { x: kx, y: ky };
    // ショットグラス
    var gt = e.glTop, gb = e.glBot, lvY = e.lv0 - shot * e.lvH;
    var glassPath = function () { ctx.beginPath(); ctx.moveTo(gx - 18, gt); ctx.lineTo(gx - 15, gb); ctx.lineTo(gx + 15, gb); ctx.lineTo(gx + 18, gt); ctx.closePath(); };
    glassPath(); ctx.fillStyle = GLASS_TINT; ctx.fill();
    ctx.save(); glassPath(); ctx.clip();
    // 目標の帯（0.85〜1.15）
    ctx.fillStyle = 'rgba(201,162,39,0.22)'; ctx.fillRect(gx - 20, e.lv0 - 1.15 * e.lvH, 40, 0.3 * e.lvH);
    if (shot > 0.01) {
      var lg = ctx.createLinearGradient(0, lvY, 0, e.lv0); lg.addColorStop(0, '#4a2410'); lg.addColorStop(1, '#1e0d05');
      ctx.fillStyle = lg; ctx.fillRect(gx - 20, lvY, 40, e.lv0 - lvY);
      var cr = Math.min(e.lv0 - lvY, 2 + shot * 4);
      ctx.fillStyle = '#c8925a'; ctx.fillRect(gx - 20, lvY, 40, cr);
      ctx.fillStyle = 'rgba(120,60,25,0.6)'; for (i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(gx - 12 + i * 6, lvY + cr * 0.5, 2.2, 0.8, 0, 0, TAU); ctx.fill(); }
      ctx.beginPath(); ctx.ellipse(gx, lvY, 17, 2.6, 0, 0, TAU); ctx.fillStyle = '#d8a46a'; ctx.fill();
    }
    ctx.restore();
    glassPath(); glassInk(ctx, 2.6, 'rgba(225,240,248,0.16)');
    ctx.fillStyle = 'rgba(225,240,248,0.5)'; ctx.fillRect(gx - 15, gb - 5, 30, 4);
    ctx.strokeStyle = SUMI; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(gx - 16, gb - 6); ctx.lineTo(gx + 16, gb - 6); ctx.stroke();
    glassShine(ctx, gx - 12, gt + 5, gx - 11, gb - 9, 2.4);
    // 目標の刻み（金）
    ctx.strokeStyle = SUMI; ctx.lineWidth = 4; line(ctx, gx + 9, e.lv0 - e.lvH, gx + 19, e.lv0 - e.lvH);
    ctx.strokeStyle = P.gold; ctx.lineWidth = 2.2; line(ctx, gx + 9, e.lv0 - e.lvH, gx + 19, e.lv0 - e.lvH);
    ctx.strokeStyle = 'rgba(201,162,39,0.9)'; ctx.lineWidth = 1.2;
    line(ctx, gx + 13, e.lv0 - 1.15 * e.lvH, gx + 18, e.lv0 - 1.15 * e.lvH); line(ctx, gx + 13, e.lv0 - 0.85 * e.lvH, gx + 18, e.lv0 - 0.85 * e.lvH);
    // ポルタフィルター（タンプ中は手前の台、それ以外はマシンに）
    if (step !== 'tamp') {
      portafilter(ctx, gx, e.gy + 13, { x: gx + 58, y: e.gy + 32 }, false, 1);
      // 抽出の流れ（2 本の細い流れが合わさる）
      var fk = BA.lever;
      if (fk > 0.05) {
        ctx.save(); ctx.lineCap = 'round';
        for (i = -1; i <= 1; i += 2) {
          ctx.beginPath(); ctx.moveTo(gx + i * 6, e.gy + 33);
          ctx.quadraticCurveTo(gx + i * 4 + Math.sin(t * 19 + i) * 0.6, (e.gy + 33 + lvY) / 2, gx + i * 1.5, lvY);
          ctx.strokeStyle = '#2a140a'; ctx.lineWidth = 3.2 * fk; ctx.stroke();
          ctx.strokeStyle = 'rgba(214,150,80,0.9)'; ctx.lineWidth = 1.2 * fk; ctx.stroke();
        }
        ctx.restore();
        ctx.strokeStyle = 'rgba(240,200,150,0.7)'; ctx.lineWidth = 1; q = (t * 3) % 1;
        ctx.globalAlpha = 1 - q; ctx.beginPath(); ctx.ellipse(gx, lvY, 3 + q * 9, 0.8 + q * 1.5, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
        drawAroma(ctx, gx - 6, gt - 2, t, 0.35 * fk);
      } else if (shot > 0.2 && step === 'shot') {
        q = (t * 1.2) % 1; ctx.fillStyle = '#2a140a'; ctx.beginPath(); ctx.ellipse(gx, lerp(e.gy + 34, lvY, q * q), 1.6, 2.4, 0, 0, TAU); ctx.fill();
      }
    }
    // タンプ台・タンパー
    var tx = e.tampX, rim = e.tampRim;
    if (step === 'tamp') {
      ctx.beginPath(); rrect(ctx, tx - 40, 530, 82, 8, 3); inkFill(ctx, '#2b2b30', 2.4);
      portafilter(ctx, tx, rim, { x: tx - 56, y: rim + 22 }, true, tamp);
      var tp = tamperPos(tamp, t), press = BA.push, shake = tp.shake, tb = tp.y;
      ctx.save(); ctx.translate(tx + shake, tb);
      ctx.beginPath(); rrect(ctx, -18, -7, 36, 7, 2);
      var sg = ctx.createLinearGradient(-18, 0, 18, 0); sg.addColorStop(0, '#8d9298'); sg.addColorStop(0.45, '#f2f4f6'); sg.addColorStop(1, '#7c8187');
      inkFill(ctx, sg, 2.4);
      ctx.beginPath(); rrect(ctx, -5, -17, 10, 11, 2); inkFill(ctx, '#c9ccd0', 2);
      ctx.beginPath(); ctx.moveTo(-6, -16); ctx.bezierCurveTo(-15, -22, -14, -40, 0, -42); ctx.bezierCurveTo(14, -40, 15, -22, 6, -16); ctx.closePath();
      var wg = ctx.createLinearGradient(-14, 0, 14, 0); wg.addColorStop(0, '#6a3e20'); wg.addColorStop(0.4, '#b07c4a'); wg.addColorStop(1, '#5a3218');
      inkFill(ctx, wg, 2.6);
      ctx.restore();
      res.tamperTop = { x: tx + shake, y: tb - 34 };
      if (press > 0.2) { // ぎゅっ
        ctx.strokeStyle = rgba(SUMI, 0.7 * press); ctx.lineWidth = 2.2;
        for (i = -1; i <= 1; i += 2) { line(ctx, tx + i * 26, tb - 4, tx + i * 34, tb - 8); line(ctx, tx + i * 27, tb + 2, tx + i * 37, tb + 1); }
      }
    }
    // ミルクピッチャー（ラテの 'milk' のときは一柳が持つ）
    if (latte && step === 'milk') {
      var px = e.pitX, pTop = 466, pBot = 522, warm = clamp(milkTemp, 0, 1);
      // 中の泡（縁より上にふくらむ）
      var foamH = Math.max(0, milkFoam - 0.45) * 22;
      ctx.beginPath(); ctx.ellipse(px, pTop, 21, 5, 0, 0, TAU); ctx.fillStyle = '#fbf6ec'; ctx.fill();
      if (foamH > 0.5) {
        ctx.beginPath(); ctx.moveTo(px - 21, pTop); ctx.quadraticCurveTo(px - 18, pTop - foamH * 1.4, px, pTop - foamH * 1.5); ctx.quadraticCurveTo(px + 18, pTop - foamH * 1.4, px + 21, pTop);
        ctx.closePath(); inkFill(ctx, '#fffaf2', 1.6);
        ctx.strokeStyle = 'rgba(200,180,150,0.6)'; ctx.lineWidth = 0.8;
        for (i = 0; i < 6; i++) { circle(ctx, px - 12 + i * 5, pTop - foamH * (0.4 + hash(i) * 0.6), 1.2 + hash(i + 3)); ctx.stroke(); }
      }
      // 渦
      if (BA.steam > 0.1) {
        ctx.strokeStyle = rgba('#d8c8b0', 0.8 * BA.steam); ctx.lineWidth = 1.2;
        for (i = 0; i < 2; i++) { var sa = t * 9 + i * PI; ctx.beginPath(); ctx.ellipse(px, pTop - foamH, 12 - i * 5, 2.6 - i, 0, sa, sa + 2.2); ctx.stroke(); }
      }
      // 本体（ステンレス。温まると赤みが差す）
      ctx.beginPath(); ctx.moveTo(px - 21, pTop); ctx.lineTo(px - 25, pBot - 4); ctx.quadraticCurveTo(px - 25, pBot, px - 20, pBot); ctx.lineTo(px + 20, pBot);
      ctx.quadraticCurveTo(px + 25, pBot, px + 25, pBot - 4); ctx.lineTo(px + 21, pTop + 2); ctx.lineTo(px + 31, pTop - 5); ctx.lineTo(px + 20, pTop - 3);
      ctx.ellipse(px, pTop, 21, 5, 0, -0.2, PI, false); ctx.closePath();
      var pg = ctx.createLinearGradient(px - 25, 0, px + 25, 0);
      pg.addColorStop(0, mix('#8d9298', '#a8807a', warm * 0.6)); pg.addColorStop(0.4, mix('#f4f6f8', '#ffe4d8', warm * 0.7)); pg.addColorStop(1, mix('#7c8187', '#a0706a', warm * 0.6));
      inkFill(ctx, pg, 2.6);
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(px - 15, pTop + 8, 3, pBot - pTop - 16);
      // 取っ手（左）
      ctx.beginPath(); ctx.moveTo(px - 22, pTop + 8); ctx.bezierCurveTo(px - 46, pTop + 8, px - 46, pBot - 14, px - 24, pBot - 12);
      ctx.strokeStyle = SUMI; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = '#c4c8cc'; ctx.lineWidth = 4.8; ctx.stroke();
      // 温度計（クリップ式の丸い目盛り）
      var tmx = px + 12, tmy = pTop - 24;
      ctx.strokeStyle = SUMI; ctx.lineWidth = 4; line(ctx, tmx, tmy + 8, tmx - 2, pTop + 4); ctx.strokeStyle = '#d2d6da'; ctx.lineWidth = 2; line(ctx, tmx, tmy + 8, tmx - 2, pTop + 4);
      ctx.beginPath(); ctx.arc(tmx, tmy, 10, 0, TAU); inkFill(ctx, '#fbf7ee', 2.4);
      ctx.strokeStyle = P.shu; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(tmx, tmy, 7, -0.25, 0.75); ctx.stroke();
      ctx.strokeStyle = P.green; ctx.beginPath(); ctx.arc(tmx, tmy, 7, -0.9, -0.3); ctx.stroke();
      var ta = lerp(PI * 0.8, PI * 2.25, clamp(milkTemp, 0, 1.1) / 1.1);
      ctx.strokeStyle = SUMI; ctx.lineWidth = 1.6; line(ctx, tmx, tmy, tmx + Math.cos(ta) * 7.5, tmy + Math.sin(ta) * 7.5);
      ctx.fillStyle = P.shu; circle(ctx, tmx, tmy, 1.8); ctx.fill();
      // 温度の赤い棒（ピッチャーの横）
      ctx.beginPath(); rrect(ctx, px + 28, pTop + 10, 6, 40, 3); inkFill(ctx, '#fbf7ee', 1.6);
      ctx.fillStyle = mix('#e8a040', P.shu, warm); ctx.fillRect(px + 29.5, pTop + 48 - 36 * clamp(milkTemp, 0, 1), 3, 36 * clamp(milkTemp, 0, 1) + 1);
      ctx.fillStyle = P.shu; circle(ctx, px + 31, pTop + 50, 3.6); ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 1.2; ctx.stroke();
      res.pitcherHandle = { x: px - 41, y: pTop + 28 };
      // スチームの湯気としゅーっ
      if (BA.steam > 0.05) {
        var sk = BA.steam;
        for (i = 0; i < 5; i++) {
          q = (t * 1.6 + i / 5) % 1;
          puff(ctx, px + (i - 2) * 9 + Math.sin(t * 3 + i) * 4 + q * (i - 2) * 6, pTop - foamH - 8 - q * 46, 5 + q * 9, 0.42 * sk * (1 - q), '#ffffff');
        }
        ctx.strokeStyle = rgba('#ffffff', 0.85 * sk); ctx.lineWidth = 1.8;
        for (i = 0; i < 4; i++) { var ha = -2.4 + i * 0.35 + Math.sin(t * 30 + i) * 0.05, r0 = 26 + ((t * 4 + i * 0.25) % 1) * 10; line(ctx, e.wandTip.x + Math.cos(ha) * r0, pTop - 10 + Math.sin(ha) * r0 * 0.6, e.wandTip.x + Math.cos(ha) * (r0 + 8), pTop - 10 + Math.sin(ha) * (r0 + 8) * 0.6); }
      }
    }
    // できあがり
    if (done) drawCup(ctx, BW.outE.x, BW.outE.y, latte ? 1 : 1.15, latte ? 'latte' : 'espresso', 1, t);
    return res;
  }

  // ---- ターキッシュ（ジェズヴェ＋アルコールランプ）
  function drawCezve(ctx, t, x, y, rot, foam, roast) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // 長い柄（真鍮の軸 → 木の握り）
    ctx.strokeStyle = SUMI; ctx.lineWidth = 9; line(ctx, -22, -40, -66, -58);
    ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 5; line(ctx, -22, -40, -66, -58);
    ctx.strokeStyle = SUMI; ctx.lineWidth = 13; line(ctx, -64, -57, -118, -79);
    ctx.strokeStyle = '#5a3218'; ctx.lineWidth = 8.5; line(ctx, -64, -57, -118, -79);
    ctx.strokeStyle = 'rgba(255,220,170,0.4)'; ctx.lineWidth = 2; line(ctx, -70, -62, -112, -79);
    // 胴（銅）
    ctx.beginPath(); ctx.moveTo(-28, 0); ctx.bezierCurveTo(-33, -14, -32, -32, -20, -46); ctx.quadraticCurveTo(-24, -54, -25, -58);
    ctx.lineTo(25, -58); ctx.lineTo(34, -63); ctx.quadraticCurveTo(26, -54, 20, -46); ctx.bezierCurveTo(32, -32, 33, -14, 28, 0); ctx.closePath();
    var g = ctx.createLinearGradient(-32, 0, 32, 0);
    g.addColorStop(0, '#7a3a18'); g.addColorStop(0.3, '#e0965c'); g.addColorStop(0.42, '#f8c896'); g.addColorStop(0.6, '#c0703c'); g.addColorStop(1, '#6a3012');
    inkFill(ctx, g, 3.2);
    // 打ち出しの模様と帯
    ctx.fillStyle = 'rgba(255,230,200,0.35)'; for (var i = 0; i < 8; i++) { circle(ctx, -20 + (i % 4) * 12 + (i > 3 ? 6 : 0), -10 - (i > 3 ? 12 : 0), 2.2); ctx.fill(); }
    ctx.strokeStyle = 'rgba(70,30,10,0.6)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-22, -44); ctx.quadraticCurveTo(0, -40, 22, -44); ctx.stroke();
    ctx.fillStyle = 'rgba(30,10,0,0.35)'; ctx.beginPath(); ctx.ellipse(0, -1, 27, 3.5, 0, 0, PI); ctx.fill();
    // 口の中（泡）
    var mouthY = -58, f = clamp(foam, 0, 1.6);
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, mouthY, 24, 5, 0, 0, TAU); ctx.clip();
    ctx.fillStyle = mix('#2a1408', '#c89a66', sm((f - 0.3) / 0.6)); ctx.fillRect(-30, mouthY - 8, 60, 16);
    ctx.fillStyle = 'rgba(80,40,15,0.5)'; ctx.fillRect(-30, mouthY - 8, 60, 3 + (1 - Math.min(1, f)) * 4);
    ctx.restore();
    ctx.beginPath(); ctx.ellipse(0, mouthY, 25, 5.5, 0, 0, TAU); ctx.strokeStyle = SUMI; ctx.lineWidth = 2.6; ctx.stroke();
    // ふくらむ泡（ふちから上）
    if (f > 0.78) {
      var h = (f - 0.78) * 46;
      ctx.beginPath(); ctx.moveTo(-23, mouthY); ctx.bezierCurveTo(-24, mouthY - h * 1.2, 24, mouthY - h * 1.2, 23, mouthY);
      ctx.ellipse(0, mouthY, 23, 4.5, 0, 0, PI, false); ctx.closePath();
      inkFill(ctx, '#d2a874', 2);
      ctx.strokeStyle = 'rgba(120,70,30,0.6)'; ctx.lineWidth = 0.9;
      for (i = 0; i < 7; i++) { circle(ctx, -15 + i * 5, mouthY - h * (0.2 + hash(i) * 0.6), 1 + hash(i + 2) * 1.6); ctx.stroke(); }
    }
    // 吹きこぼれ（外側をつたう）
    if (f > 1.02) {
      var k = clamp((f - 1) * 3, 0, 1);
      ctx.fillStyle = '#b98856'; ctx.strokeStyle = SUMI; ctx.lineWidth = 1.6;
      [[24, 1], [-24, -1], [8, 1]].forEach(function (d, j) {
        var len = (22 + j * 12) * k + Math.sin(t * 2 + j) * 2;
        ctx.beginPath(); ctx.moveTo(d[0] - 4 * d[1], mouthY - 1);
        ctx.quadraticCurveTo(d[0] + 6 * d[1], mouthY + 4, d[0] + 6 * d[1] + (j === 2 ? -2 : 0), mouthY + len);
        ctx.arc(d[0] + 3 * d[1], mouthY + len, 3.5, 0, PI);
        ctx.quadraticCurveTo(d[0] - 2 * d[1], mouthY + 6, d[0] - 8 * d[1], mouthY);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      });
    }
    ctx.restore();
  }
  function drawBrewTurk(ctx, t, s, roast) {
    var tk = BW.turk, cx = tk.cx, i, q;
    var foam = clamp(num(s.foam, 0), 0, 1.6), round = clamp(Math.round(num(s.round, 0)), 0, 3), done = s.step === 'done';
    var pot = turkPot(done), hk = pot.hk;
    drawCup(ctx, BW.out.x, BW.out.y, 1, 'turkish', done ? 1 : 0, t);
    // ランプ
    ctx.fillStyle = 'rgba(30,15,5,0.25)'; ctx.beginPath(); ctx.ellipse(cx + 3, 538, 40, 6, 0, 0, TAU); ctx.fill();
    // 五徳（後ろの脚）
    ctx.strokeStyle = SUMI; ctx.lineWidth = 5; line(ctx, cx + 4, tk.potY + 2, cx + 6, 528);
    ctx.strokeStyle = '#4a4a50'; ctx.lineWidth = 2.6; line(ctx, cx + 4, tk.potY + 2, cx + 6, 528);
    // 炎
    var fl = lerp(0.35, 1, hk), fh = 36 * fl * (1 + 0.08 * Math.sin(t * 17) + 0.05 * Math.sin(t * 29)), fx = cx + Math.sin(t * 7) * 1.5 * fl, fy = 503;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; lampGlow(ctx, cx, fy - fh * 0.5, 50 + 30 * fl, 0.55 * fl, '#ff9a3a'); ctx.restore();
    ctx.beginPath(); ctx.moveTo(fx - 7 - 5 * fl, fy); ctx.bezierCurveTo(fx - 16 * fl, fy - fh * 0.4, fx - 4, fy - fh * 0.7, fx + Math.sin(t * 9) * 3, fy - fh);
    ctx.bezierCurveTo(fx + 4, fy - fh * 0.7, fx + 16 * fl, fy - fh * 0.4, fx + 7 + 5 * fl, fy); ctx.closePath();
    var fg = ctx.createLinearGradient(0, fy, 0, fy - fh); fg.addColorStop(0, '#4a7ad8'); fg.addColorStop(0.35, '#ffd060'); fg.addColorStop(1, 'rgba(255,120,40,0.4)');
    ctx.fillStyle = fg; ctx.fill();
    ctx.beginPath(); ctx.ellipse(fx, fy - fh * 0.22, 3.2 * fl, fh * 0.2, 0, 0, TAU); ctx.fillStyle = 'rgba(120,170,255,0.85)'; ctx.fill();
    // ランプ本体（真鍮）
    ctx.beginPath(); rrect(ctx, cx - 6, 502, 12, 8, 2); inkFill(ctx, '#e8e0d0', 2);
    ctx.beginPath(); ctx.moveTo(cx - 12, 510); ctx.lineTo(cx + 12, 510); ctx.lineTo(cx + 30, 518); ctx.lineTo(cx + 30, 532); ctx.quadraticCurveTo(cx + 30, 538, cx + 24, 538);
    ctx.lineTo(cx - 24, 538); ctx.quadraticCurveTo(cx - 30, 538, cx - 30, 532); ctx.lineTo(cx - 30, 518); ctx.closePath();
    var lg = ctx.createLinearGradient(cx - 30, 0, cx + 30, 0); lg.addColorStop(0, '#8c6a1a'); lg.addColorStop(0.35, '#f0d27a'); lg.addColorStop(1, '#7a5a14');
    inkFill(ctx, lg, 2.8);
    // 何回上げたか（ランプの胴の 3 つの印）
    for (i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.arc(cx - 14 + i * 14, 527, 3.6, 0, TAU);
      ctx.fillStyle = i < round ? P.shu : 'rgba(90,60,10,0.35)'; ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 1.4; ctx.stroke();
    }
    // 五徳（リング＋手前の脚）
    ctx.strokeStyle = SUMI; ctx.lineWidth = 5; line(ctx, cx - 32, tk.potY + 2, cx - 30, 528); line(ctx, cx + 32, tk.potY + 2, cx + 30, 528);
    ctx.strokeStyle = '#4a4a50'; ctx.lineWidth = 2.6; line(ctx, cx - 32, tk.potY + 2, cx - 30, 528); line(ctx, cx + 32, tk.potY + 2, cx + 30, 528);
    // ジェズヴェ（火の上 ↔ 持ち上げ）
    var px = pot.x, py = pot.y, rot = pot.rot;
    var ringBack = function () { ctx.beginPath(); ctx.ellipse(cx, tk.potY + 2, 34, 6, 0, PI, TAU); ctx.strokeStyle = SUMI; ctx.lineWidth = 4.5; ctx.stroke(); ctx.strokeStyle = '#5a5a60'; ctx.lineWidth = 2.2; ctx.stroke(); };
    var ringFront = function () { ctx.beginPath(); ctx.ellipse(cx, tk.potY + 2, 34, 6, 0, 0, PI); ctx.strokeStyle = SUMI; ctx.lineWidth = 4.5; ctx.stroke(); ctx.strokeStyle = '#5a5a60'; ctx.lineWidth = 2.2; ctx.stroke(); };
    ringBack();
    drawCezve(ctx, t, px, py, rot, foam, roast);
    if (hk > 0.2) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; lampGlow(ctx, px, py - 6, 34, 0.6 * hk * (0.85 + 0.15 * Math.sin(t * 13)), '#ff7a2a'); ctx.restore(); }
    ringFront();
    // 泡がふつふつ・湯気
    if (hk > 0.4 && foam > 0.3) {
      for (i = 0; i < 3; i++) { q = (t * 1.3 + i / 3) % 1; var bp = rotP(-10 + i * 10, -60 - q * 14, rot); ctx.strokeStyle = rgba('#e8c8a0', 0.8 * (1 - q)); ctx.lineWidth = 1; circle(ctx, px + bp.x, py + bp.y, 1.5 + q * 2); ctx.stroke(); }
    }
    if (foam > 0.2) { var sp = rotP(0, -64, rot); steam(ctx, px + sp.x, py + sp.y, t, 34 + foam * 20, 0.2 + 0.15 * hk, 2, 14, 5); }
    if (foam > 1.02 && hk > 0.3) { for (i = 0; i < 3; i++) { q = (t * 2 + i / 3) % 1; puff(ctx, cx - 24 + i * 24, tk.potY - 6 - q * 20, 5 + q * 6, 0.5 * (1 - q), '#f0f0f0'); } }
    return pot;
  }

  // ---- 本体
  // 手の置き場を先に決める（体 → 道具 → 腕 の順に描くため）。pourer の手は画面左の腕 A（体の前を横切って注ぐ）
  function brewHands(t, s, b) {
    var step = s.step || '', done = step === 'done', X = ST.ichi.x, H = { A: null, B: null, pourer: null };
    var pk = BA.pour;
    if (b === 'drip') {
      if (!done) H.pourer = { kind: 'kettle', tip: { x: BW.drip.cx - 10 + (s.active ? Math.sin(t * 3.4) * 11 : 0), y: 350 - 14 * (1 - pk) + Math.sin(t * 1.3) * 1.2 }, ang: 0.06 + 0.5 * pk, k: pk };
      else H.B = { h: { x: 652, y: 430 }, g: 'open', s: 1 };
    } else if (b === 'press') {
      var pr = BW.press;
      if (step === 'fill' || !step) H.pourer = { kind: 'kettle', tip: { x: pr.cx - 10 + (s.active ? Math.sin(t * 3) * 5 : 0), y: 388 - 12 * (1 - pk) }, ang: 0.06 + 0.5 * pk, k: pk };
      else if (step === 'steep') H.B = { h: { x: 636, y: ST.counterTop + 1 }, g: 'flat', s: 1 };
      else H.B = { h: { x: pr.cx - 2, y: lerp(pr.mesh0, pr.mesh1, clamp(num(s.plunger, 0), 0, 1)) - pr.rod - 14 + BA.push * 2 }, g: 'fist', s: 1, lean: step === 'press' ? 0.012 * BA.push : 0 };
    } else if (b === 'cold') {
      var cd = BW.cold, pl = clamp(num(s.plunger, 0), 0, 1);
      if (step === 'fill' || !step) H.pourer = { kind: 'pitcher', tip: { x: cd.cx - 14, y: 374 - 10 * (1 - pk) }, ang: 0.12 + 0.9 * pk, k: pk };
      else if (step === 'press' || pl > 0.02) H.B = { h: { x: cd.cx, y: lerp(cd.bag0, cd.bag1, pl) - 36 - 44 }, g: 'fist', s: 1 };
    } else if (b === 'espresso' || b === 'latte') {
      if (step === 'tamp' || !step) { var tp = tamperPos(clamp(num(s.tamp, 0), 0, 1), t); H.B = { h: { x: tp.x + tp.shake - 2, y: tp.y - 30 }, g: 'fist', s: 1, lean: 0.015 * BA.push }; }
      else if (step === 'milk' && b === 'latte') H.B = { h: { x: BW.esp.pitX - 41, y: 466 + 28 }, g: 'fist', s: 1 };
      else if (step === 'shot') { var lv = espLever(); H.B = { h: { x: lv.x - 4, y: lv.y + 2 }, g: 'fist', s: 1 }; }
      else H.B = { h: { x: 610, y: 452 }, g: 'open', s: 1 };
    } else if (b === 'turkish') {
      H.B = { h: turkPot(done).grip, g: 'fist', s: 1 };
    }
    if (H.pourer) {
      var tipL = H.pourer.kind === 'pitcher' ? PITCHER_TIP : KETTLE_TIP, r = rotP(tipL.x, tipL.y, H.pourer.ang);
      H.pourer.tipL = tipL;
      H.A = { h: { x: H.pourer.tip.x - r.x, y: H.pourer.tip.y - r.y }, g: 'fist', s: 1 };
      if (!H.B) H.B = { h: { x: 640, y: ST.counterTop + 1 }, g: 'flat', s: 1 };
    }
    return H;
  }
  function drawBrewScene(ctx, t, s, b) {
    var ex = s.expression || 'normal', roast = clamp(num(s.roast, 0.65), 0, 1), step = s.step || '', i;
    var done = step === 'done', X = ST.ichi.x, Y = ST.ichi.y;
    var H = brewHands(t, s, b), fh = freeHand(ex, false, t);
    var hA = H.A || { h: fh.h, g: fh.g, s: fh.s };
    var hB = H.B || { h: { x: X + 120, y: ST.counterTop + 1 }, g: 'flat', s: 1 };
    var p = ichiPose({ t: t, x: X, y: Y, crankAngle: 0, crankK: 0, rhythm: 0, heat: 0, expr: ex, lean: hB.lean || 0,
      handB: hB.h, gripB: hB.g, sideB: hB.s, handA: hA.h, gripA: hA.g, sideA: hA.s, crankArm: H.A ? 'A' : 'B',
      lookL: ex === 'focus' ? 0.18 : 0.13 });
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    drawIchiBody(ctx, p, ST.counterTop + 1);
    [hA, hB].forEach(function (hh) { // ふきん（カウンターに置いた手の下）
      if (hh.g !== 'flat' || hh.h.y < ST.counterTop - 10) return;
      ctx.save(); ctx.translate(hh.h.x - 2, ST.counterTop + 4);
      ctx.beginPath(); ctx.moveTo(-28, 2); ctx.lineTo(26, 4); ctx.lineTo(22, 11); ctx.lineTo(-24, 10); ctx.closePath(); inkFill(ctx, '#f6f2ea', 2.5);
      ctx.strokeStyle = 'rgba(43,58,92,0.6)'; ctx.lineWidth = 1.5; line(ctx, -22, 6, 20, 7);
      ctx.restore();
    });
    // 道具
    var r = null;
    if (b === 'drip') { r = drawBrewDrip(ctx, t, s, roast); if (done) drawKettle(ctx, 566, 494, 0, t, false); }
    else if (b === 'press') r = drawBrewPress(ctx, t, s, roast);
    else if (b === 'cold') r = drawBrewCold(ctx, t, s, roast);
    else if (b === 'espresso' || b === 'latte') r = drawBrewEsp(ctx, t, s, roast, b === 'latte');
    else r = drawBrewTurk(ctx, t, s, roast);
    // 注ぐ道具 → 腕
    var P0 = H.pourer;
    if (P0) {
      if (P0.kind === 'pitcher') drawPitcher(ctx, p.handA.x, p.handA.y, P0.ang, t);
      else drawKettle(ctx, p.handA.x, p.handA.y, P0.ang, t, true);
    }
    drawIchiArm(ctx, p, 'A');
    drawIchiArm(ctx, p, 'B');
    if (P0 && P0.k > 0.12 && r && r.streamTo != null) {
      var tp = rotP(P0.tipL.x, P0.tipL.y, P0.ang), sx = p.handA.x + tp.x, sy = p.handA.y + tp.y;
      waterStream(ctx, t, sx, sy + 1, sx + 3, r.streamTo, 1.2 + 2.6 * P0.k, P0.kind === 'pitcher' ? 'rgba(190,225,245,0.95)' : null);
    }
    // できあがりのきらきら
    if (done) {
      var o = b === 'espresso' || b === 'latte' ? BW.outE : BW.out;
      for (i = 0; i < 4; i++) { var q = (t * 0.6 + i / 4) % 1; ctx.globalAlpha = Math.sin(q * PI); drawSparkle(ctx, o.x - 36 + (i % 2) * 72 + Math.sin(t + i) * 4, o.y - 70 - q * 30 - (i > 1 ? 20 : 0), t + i, 7 + (i % 2) * 3); }
      ctx.globalAlpha = 1;
    }
    ichiMarks(ctx, p, ex, t);
    ctx.restore();
    return p;
  }

  function drawBrew(ctx, t, s) {
    s = s || {};
    t = Math.max(0, num(t, 0));
    var b = brewKind(s.brew);
    var dark = s.dark != null ? clamp(num(s.dark, 0), 0, 1) : lastDark;
    stepBrewAnim(t, s, b);
    ctx.save();
    try {
      withDark(ctx, t, dark, 360, 40, 540, 520, function (c) { c.save(); try { drawBrewScene(c, t, s, b); } finally { c.restore(); } });
      // 停電中もアルコールランプの火は明るい
      if (b === 'turkish' && dark > 0.01 && s.step !== 'done') {
        var pot = turkPot(false), fl = lerp(0.35, 1, pot.hk);
        ctx.globalCompositeOperation = 'lighter';
        lampGlow(ctx, BW.turk.cx, 486, 120 * fl, 0.9 * dark * fl * (0.9 + 0.1 * Math.sin(t * 13)), '#ff9a3a');
        ctx.globalCompositeOperation = 'source-over';
      }
    } catch (err) {
      if (typeof console !== 'undefined' && console.warn) console.warn('MiruArt.drawBrew', err);
    }
    ctx.restore();
  }

  // ================================================================ 客
  // 単位系: 足元が原点、1 単位 = 128px × scale。右向きで描き、dir = -1 なら左右反転。頭は中心 (0, HEADY)、半径 0.5
  var CU = 128, HEADY = -1.8, OL = 0.042;
  var CUSTOMER_KINDS = [
    { id: 'salaryman', name: '会社員', h: 300, likes: 'espresso' },
    { id: 'student', name: '学生', h: 300, likes: 'latte' },
    { id: 'granny', name: 'おばあちゃん', h: 270, likes: 'drip' },
    { id: 'teppei', name: '哲平', h: 310, likes: 'press' },
    { id: 'cat', name: '猫', h: 215, likes: 'latte' },
    { id: 'kid', name: '子ども', h: 240, likes: 'latte' },
    { id: 'artist', name: '画家', h: 320, likes: 'turkish' },
    { id: 'chef', name: '料理人', h: 345, likes: 'espresso' },
    { id: 'detective', name: '探偵', h: 320, likes: 'drip' },
    { id: 'tanuki', name: 'たぬき', h: 300, likes: 'cold' },
    { id: 'chochin', name: '提灯おばけ', h: 300, likes: 'turkish' },
    { id: 'sumo', name: 'お相撲さん', h: 330, likes: 'espresso' }
  ];
  var KIND_INDEX = {};
  CUSTOMER_KINDS.forEach(function (k, i) { KIND_INDEX[k.id] = i; });

  function custPose(t, c) {
    var st = c.state || 'wait', mood = clamp(num(c.mood, 0.7), 0, 1), seed = (KIND_INDEX[c.kind] || 0) * 1.37 + 0.5;
    var walk = st === 'enter' || st === 'leave', ph = t * 9 + seed;
    var p = { t: t, st: st, mood: mood, seed: seed, walk: walk, ph: ph };
    p.bob = walk ? Math.abs(Math.sin(ph)) * 0.05 : Math.sin(t * 2 + seed) * 0.008;
    p.hop = st === 'happy' ? Math.abs(Math.sin(t * 6 + seed)) * 0.16 : 0;
    p.shake = st === 'angry' ? Math.sin(t * 45) * 0.02 : (st === 'wait' && mood < 0.2 ? Math.sin(t * 30) * 0.006 : 0);
    p.swing = walk ? Math.sin(ph) : 0;
    p.lift = walk ? Math.max(0, Math.cos(ph)) : 0;
    p.tap = st === 'wait' && mood < 0.4 ? Math.max(0, Math.sin(t * 11)) : 0;
    p.blink = blinkAt(t, seed);
    // 手の位置（右向き、near = 手前の腕）
    var br = Math.sin(t * 2 + seed) * 0.01;
    p.armsFront = false;
    if (walk) { p.near = [0.3 + p.swing * 0.18, -0.7]; p.far = [-0.28 - p.swing * 0.18, -0.7]; }
    else if (st === 'happy') { var wv = Math.sin(t * 10 + seed) * 0.06; p.near = [0.5 + wv, -2.02]; p.far = [-0.66 - wv, -1.9]; }
    else if (st === 'angry') { p.near = [0.42, -0.98 + Math.sin(t * 20) * 0.03]; p.far = [-0.4, -0.98]; }
    else if (st === 'drink') { p.near = [0.24, -1.6]; p.far = [-0.4, -0.98]; }
    else if (mood < 0.35) { p.near = [-0.1, -1.04]; p.far = [0.14, -1.08]; p.armsFront = true; } // 腕組み
    else if (mood > 0.8) { p.near = [0.12, -0.86 + br]; p.far = [0.02, -0.88 + br]; p.armsFront = true; }
    else { p.near = [0.38, -0.68 + br]; p.far = [-0.34, -0.68 + br]; }
    if (c.pose === 'cheers') { p.near = [0.5, -2.02]; p.far = [-0.36, -0.9]; p.armsFront = false; p.cheers = true; }
    // 顔
    var f = { t: t, L: 0.1, blink: p.blink, blush: 0.4, eye: 'dot', brow: 0.05, mouth: 'smile' };
    if (st === 'happy') { f.eye = 'happy'; f.mouth = 'grin'; f.brow = 0.25; f.blush = 0.8; }
    else if (st === 'angry') { f.eye = 'angry'; f.mouth = 'zig'; f.brow = -1; f.red = 0.8; }
    else if (st === 'drink') { f.eye = 'smug'; f.mouth = 'sip'; f.blush = 0.7; }
    else if (mood > 0.75) { f.mouth = 'grin'; f.mw = 0.75; f.blush = 0.55; f.brow = 0.15; if ((t + seed) % 5 < 1.2) f.eye = 'happy'; }
    else if (mood > 0.5) { f.mouth = 'smile'; }
    else if (mood > 0.28) { f.mouth = 'flat'; f.brow = 0.6; f.blush = 0.25; }
    else { f.eye = 'angry'; f.mouth = 'frown'; f.brow = -0.8; f.red = (0.28 - mood) * 2; f.blush = 0.2; }
    if (st === 'leave' && mood < 0.45) { f.mouth = 'frown'; f.brow = -0.5; f.eye = 'dot'; }
    p.face = f;
    p.angry = st === 'angry' || (mood < 0.22 && (st === 'wait' || st === 'leave'));
    return p;
  }

  // ---- 共通パーツ（単位系）
  function cLegs(ctx, p, col, shoe, hipW, len) {
    hipW = hipW || 0.11; len = len || 0.55;
    for (var i = 0; i < 2; i++) {
      var s = i ? 1 : -1, fx = s * 0.12 + (i ? p.swing : -p.swing) * 0.16, lift = (i ? p.lift : (p.walk ? Math.max(0, -Math.cos(p.ph)) : 0)) * 0.08;
      var tap = i === 1 ? p.tap * 0.05 : 0;
      limb(ctx, [s * hipW, -len, fx, -0.05 - lift - tap], 0.19, 0.12, col);
      ctx.beginPath(); ctx.ellipse(fx + 0.05, -0.03 - lift - tap, 0.13, 0.065, 0, 0, TAU); inkFill(ctx, shoe, 0.035);
    }
  }
  function cArm(ctx, sx, sy, h, sleeve, hand, w) {
    w = w || 1;
    var j = ik(sx, sy, h[0], h[1], 0.36, 0.38, h[1] < sy - 0.1 ? -1 : 1);
    limb(ctx, [sx, sy, j.ex, j.ey, j.hx, j.hy], 0.17 * w, 0.11 * w, sleeve);
    ctx.beginPath(); ctx.arc(j.hx, j.hy, 0.075 * w, 0, TAU); inkFill(ctx, hand || SKIN, 0.03);
    return j;
  }
  function cTorso(ctx, wT, wB, yT, yB, col, round) {
    ctx.beginPath(); ctx.moveTo(-wT, yT + (round || 0.06));
    ctx.quadraticCurveTo(-wT, yT, -wT + 0.1, yT); ctx.lineTo(wT - 0.1, yT); ctx.quadraticCurveTo(wT, yT, wT, yT + (round || 0.06));
    ctx.lineTo(wB, yB); ctx.quadraticCurveTo(0, yB + 0.04, -wB, yB); ctx.closePath();
    inkFill(ctx, col, OL);
  }
  function cHead(ctx, skin) { ctx.beginPath(); ctx.arc(0, 0, 0.5, 0, TAU); inkFill(ctx, skin || SKIN, 0.045); }
  function glasses(ctx, L, ey, col) {
    ctx.strokeStyle = col || SUMI; ctx.lineWidth = 0.028;
    ctx.beginPath(); ctx.arc(L - 0.17, ey, 0.105, 0, TAU); ctx.moveTo(L + 0.275, ey); ctx.arc(L + 0.17, ey, 0.105, 0, TAU); ctx.stroke();
    line(ctx, L - 0.065, ey - 0.01, L + 0.065, ey - 0.01);
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(L - 0.17, ey, 0.1, 0, TAU); ctx.arc(L + 0.17, ey, 0.1, 0, TAU); ctx.fill();
  }
  function heldCup(ctx, p, x, y, brew) {
    ctx.save(); ctx.translate(x, y + 0.16); ctx.scale(0.0058, 0.0058);
    drawCup(ctx, 0, 0, 1, brew || 'drip', 0.6, p.t);
    ctx.restore();
  }
  // 頭の上の記号（怒り・湯気・ハート・音符・汗）
  function cSymbols(ctx, p, top, side) {
    var t = p.t, i;
    side = side || 1;
    if (p.angry) {
      veinMark(ctx, 0.42 * side, top + 0.2, 0.17, t);
      for (i = 0; i < 2; i++) { var q = (t * 1.2 + i * 0.5) % 1; puff(ctx, (i ? 0.3 : -0.3) + Math.sin(q * 6) * 0.03, top - 0.05 - q * 0.4, 0.07 + q * 0.06, 0.7 * (1 - q), '#f4f0e8'); }
    }
    if (p.st === 'happy') { for (i = 0; i < 3; i++) { var q2 = (t * 0.7 + i / 3) % 1; ctx.globalAlpha = Math.sin(q2 * PI); heartShape(ctx, -0.5 + i * 0.5, top - 0.05 - q2 * 0.45, 0.11, i === 1 ? '#f0a020' : '#e8584a'); } ctx.globalAlpha = 1; }
    if (p.st === 'wait' && p.mood > 0.82) { var q3 = (t * 0.5) % 1; drawNote(ctx, 0.55, top + 0.1 - q3 * 0.3, 0.1, 0, 0.2, Math.sin(q3 * PI), '#e8c44a'); }
    if (p.st === 'wait' && p.mood < 0.45 && p.mood >= 0.22) sweatDrop(ctx, -0.45 * side, top + 0.45, 0.08, 0.6 + 0.4 * Math.sin(t * 3));
  }

  // ---- 人型の共通の流れ
  function human(ctx, p, K) {
    var hx = K.headX || 0.02, hy = (K.headY || HEADY), sh = K.shoulderY || -1.28, sw = K.shoulderW || 0.26;
    if (K.back) K.back(ctx, p);
    if (!p.armsFront) { var jf = cArm(ctx, -sw + 0.02, sh, p.far, K.sleeve, K.hand, K.armW); if (K.farItem) K.farItem(ctx, p, jf); }
    if (!K.noLegs) cLegs(ctx, p, K.legs, K.shoe, K.hipW, K.legLen);
    K.body(ctx, p);
    if (p.armsFront) { var jf2 = cArm(ctx, -sw + 0.04, sh, p.far, K.sleeve, K.hand, K.armW); if (K.farItem) K.farItem(ctx, p, jf2); }
    ctx.save(); ctx.translate(hx, hy + (p.st === 'drink' ? 0.02 : 0)); ctx.rotate(K.tilt ? K.tilt(p) : (p.st === 'happy' ? Math.sin(p.t * 6) * 0.06 : 0));
    if (K.hairBack) K.hairBack(ctx, p);
    cHead(ctx, K.skin);
    var f = p.face;
    if (K.face) K.face(ctx, p, f); else drawFace(ctx, f);
    if (K.hairFront) K.hairFront(ctx, p);
    ctx.restore();
    var jn = cArm(ctx, sw, sh, p.near, K.sleeve, K.hand, K.armW);
    if (((p.st === 'drink' && p.hold) || p.cheers) && !K.noCup) heldCup(ctx, p, jn.hx + 0.04, jn.hy - 0.02, p.brew);
    else if (K.nearItem) K.nearItem(ctx, p, jn);
    cSymbols(ctx, p, hy - 0.62, 1);
  }

  // ================================ 各客
  var KINDS_DRAW = {};
  // 会社員: 紺のスーツ、赤いネクタイ、眼鏡、鞄
  KINDS_DRAW.salaryman = function (ctx, p) {
    human(ctx, p, {
      legs: '#2a3350', shoe: '#1a1a1a', sleeve: '#2f3a56',
      body: function (ctx) {
        cTorso(ctx, 0.33, 0.36, -1.36, -0.5, '#2f3a56');
        ctx.beginPath(); ctx.moveTo(-0.12, -1.36); ctx.lineTo(0.0, -1.0); ctx.lineTo(0.12, -1.36); ctx.closePath(); inkFill(ctx, '#fbf7ee', 0.03);
        ctx.beginPath(); ctx.moveTo(-0.035, -1.32); ctx.lineTo(0.035, -1.32); ctx.lineTo(0.05, -1.04); ctx.lineTo(0, -0.98); ctx.lineTo(-0.05, -1.04); ctx.closePath(); inkFill(ctx, '#c0392b', 0.025);
        ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 0.015; line(ctx, -0.03, -1.22, 0.03, -1.26); line(ctx, -0.035, -1.12, 0.04, -1.16);
        ctx.strokeStyle = SUMI; ctx.lineWidth = 0.03; ctx.beginPath(); ctx.moveTo(-0.12, -1.36); ctx.lineTo(-0.2, -1.2); ctx.lineTo(0, -0.88); ctx.lineTo(0.2, -1.2); ctx.lineTo(0.12, -1.36); ctx.stroke();
        ctx.fillStyle = '#c9a227'; circle(ctx, 0.02, -0.78, 0.025); ctx.fill(); circle(ctx, 0.02, -0.64, 0.025); ctx.fill();
      },
      farItem: function (ctx, p, j) {
        if (p.st === 'happy' || p.st === 'drink' || p.armsFront) return;
        ctx.beginPath(); rrect(ctx, j.hx - 0.2, j.hy + 0.04, 0.4, 0.28, 0.04); inkFill(ctx, '#6a3e1e', 0.035);
        ctx.strokeStyle = SUMI; ctx.lineWidth = 0.035; ctx.beginPath(); ctx.arc(j.hx, j.hy + 0.04, 0.07, PI, TAU); ctx.stroke();
        ctx.fillStyle = '#c9a227'; ctx.fillRect(j.hx - 0.03, j.hy + 0.1, 0.06, 0.04);
      },
      hairFront: function (ctx, p) {
        ctx.beginPath(); ctx.moveTo(-0.5, 0.0); ctx.arc(0, -0.02, 0.52, PI * 1.0, PI * 2.0); ctx.lineTo(0.5, -0.02);
        ctx.quadraticCurveTo(0.3, -0.3, -0.08, -0.26); ctx.quadraticCurveTo(-0.3, -0.24, -0.38, -0.12); ctx.quadraticCurveTo(-0.46, -0.05, -0.5, 0.0); ctx.closePath();
        inkFill(ctx, '#1d1b22', 0.03);
        ctx.strokeStyle = '#4a4a58'; ctx.lineWidth = 0.025; ctx.beginPath(); ctx.arc(0, -0.02, 0.42, PI * 1.25, PI * 1.6); ctx.stroke();
        ctx.strokeStyle = '#f3d6ad'; ctx.lineWidth = 0.02; line(ctx, -0.08, -0.5, -0.1, -0.28);
        glasses(ctx, 0.1, 0.06);
        if (p.mood < 0.5 && p.st !== 'happy') { ctx.strokeStyle = 'rgba(90,70,110,0.6)'; ctx.lineWidth = 0.018; ctx.beginPath(); ctx.arc(-0.07, 0.12, 0.06, 0.3, PI - 0.3); ctx.moveTo(0.33, 0.12); ctx.arc(0.27, 0.12, 0.06, 0.3, PI - 0.3); ctx.stroke(); }
      }
    });
  };
  // 学生: セーラー服、ポニーテール、スマホ
  KINDS_DRAW.student = function (ctx, p) {
    var HC = '#4a2e1e';
    human(ctx, p, {
      legs: SKIN, shoe: '#6a3e1e', sleeve: '#fbf7ee', legLen: 0.5,
      back: function (ctx, p) { // 鞄（背中）
        ctx.beginPath(); rrect(ctx, -0.48, -1.3, 0.3, 0.5, 0.06); inkFill(ctx, '#2a2a36', 0.035);
      },
      body: function (ctx, p) {
        // 紺のソックス
        ctx.strokeStyle = '#26304a'; ctx.lineWidth = 0.12;
        for (var i = 0; i < 2; i++) { var s = i ? 1 : -1, fx = s * 0.12 + (i ? p.swing : -p.swing) * 0.16; line(ctx, fx * 0.9, -0.28, fx, -0.1 - (i ? p.tap * 0.05 : 0)); }
        // スカート
        ctx.beginPath(); ctx.moveTo(-0.3, -0.82); ctx.lineTo(0.3, -0.82); ctx.lineTo(0.42, -0.44); ctx.lineTo(-0.42, -0.44); ctx.closePath(); inkFill(ctx, '#2b3a5c', OL);
        ctx.strokeStyle = 'rgba(10,15,30,0.6)'; ctx.lineWidth = 0.02; for (i = -3; i <= 3; i++) line(ctx, i * 0.07, -0.8, i * 0.11, -0.46);
        cTorso(ctx, 0.3, 0.32, -1.36, -0.78, '#fbf7ee');
        // セーラー襟とスカーフ
        ctx.beginPath(); ctx.moveTo(-0.3, -1.3); ctx.lineTo(-0.16, -1.36); ctx.lineTo(0, -1.08); ctx.lineTo(0.16, -1.36); ctx.lineTo(0.3, -1.3); ctx.lineTo(0.26, -1.18); ctx.lineTo(0, -0.98); ctx.lineTo(-0.26, -1.18); ctx.closePath();
        inkFill(ctx, '#2b3a5c', 0.03);
        ctx.strokeStyle = '#fbf7ee'; ctx.lineWidth = 0.015; ctx.beginPath(); ctx.moveTo(-0.24, -1.2); ctx.lineTo(0, -1.03); ctx.lineTo(0.24, -1.2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, -1.04); ctx.lineTo(-0.1, -1.0); ctx.lineTo(-0.06, -0.86); ctx.lineTo(0, -0.98); ctx.lineTo(0.06, -0.86); ctx.lineTo(0.1, -1.0); ctx.closePath(); inkFill(ctx, '#d7381f', 0.025);
      },
      hairBack: function (ctx, p) {
        var sw = Math.sin(p.t * 3 + p.swing) * 0.06;
        ctx.beginPath(); ctx.moveTo(-0.3, -0.38); ctx.quadraticCurveTo(-0.85 + sw, -0.3, -0.7 + sw, 0.45); ctx.quadraticCurveTo(-0.6, 0.05, -0.36, -0.12); ctx.closePath(); inkFill(ctx, HC, 0.03);
        ctx.beginPath(); ctx.arc(0, -0.02, 0.55, 0, TAU); ctx.fillStyle = HC; ctx.fill();
        ctx.beginPath(); ctx.ellipse(-0.36, -0.36, 0.06, 0.08, 0.5, 0, TAU); inkFill(ctx, '#d7381f', 0.02);
      },
      hairFront: function (ctx, p) {
        ctx.beginPath(); ctx.moveTo(-0.52, 0.2); ctx.arc(0, -0.03, 0.53, PI * 0.95, PI * 2.05); ctx.lineTo(0.5, 0.2);
        ctx.lineTo(0.44, -0.08); ctx.lineTo(0.34, 0.0); ctx.lineTo(0.26, -0.12); ctx.lineTo(0.14, -0.04); ctx.lineTo(0.04, -0.16); ctx.lineTo(-0.08, -0.04); ctx.lineTo(-0.18, -0.15); ctx.lineTo(-0.3, -0.02); ctx.lineTo(-0.42, -0.1); ctx.closePath();
        inkFill(ctx, HC, 0.03);
        ctx.strokeStyle = '#8a5a3e'; ctx.lineWidth = 0.025; ctx.beginPath(); ctx.arc(0, -0.03, 0.42, PI * 1.2, PI * 1.55); ctx.stroke();
      },
      nearItem: function (ctx, p, j) {
        if (p.st === 'happy') { // ピース
          ctx.strokeStyle = SUMI; ctx.lineWidth = 0.06; line(ctx, j.hx, j.hy, j.hx - 0.04, j.hy - 0.14); line(ctx, j.hx, j.hy, j.hx + 0.06, j.hy - 0.13);
          ctx.strokeStyle = SKIN; ctx.lineWidth = 0.035; line(ctx, j.hx, j.hy, j.hx - 0.04, j.hy - 0.14); line(ctx, j.hx, j.hy, j.hx + 0.06, j.hy - 0.13);
          return;
        }
        if (p.st === 'wait' && !p.armsFront) {
          ctx.save(); ctx.translate(j.hx + 0.02, j.hy - 0.08); ctx.rotate(-0.3);
          ctx.beginPath(); rrect(ctx, -0.06, -0.11, 0.12, 0.2, 0.02); inkFill(ctx, '#2a2a36', 0.02);
          ctx.fillStyle = 'rgba(150,210,255,0.85)'; ctx.fillRect(-0.045, -0.095, 0.09, 0.15);
          ctx.restore();
        }
      }
    });
  };
  // おばあちゃん: 白髪のお団子・かんざし、丸眼鏡、紫のカーディガン、杖
  KINDS_DRAW.granny = function (ctx, p) {
    ctx.save(); ctx.scale(0.92, 0.92);
    var f = p.face; if (f.eye === 'dot' && p.mood > 0.45) f.eye = 'dots';
    human(ctx, p, {
      legs: '#5a3a4a', shoe: '#3a2a2a', sleeve: '#9a7ab8', legLen: 0.5,
      tilt: function (p) { return 0.06 + (p.st === 'happy' ? Math.sin(p.t * 6) * 0.05 : 0); },
      body: function (ctx, p) {
        ctx.beginPath(); ctx.moveTo(-0.3, -0.84); ctx.lineTo(0.3, -0.84); ctx.lineTo(0.38, -0.14); ctx.lineTo(-0.38, -0.14); ctx.closePath(); inkFill(ctx, '#5a3a4a', OL);
        cTorso(ctx, 0.32, 0.38, -1.34, -0.68, '#9a7ab8');
        ctx.beginPath(); ctx.moveTo(-0.1, -1.34); ctx.lineTo(0, -1.12); ctx.lineTo(0.1, -1.34); ctx.closePath(); inkFill(ctx, '#f6eedd', 0.025);
        ctx.strokeStyle = 'rgba(40,20,60,0.5)'; ctx.lineWidth = 0.02; line(ctx, 0, -1.12, 0, -0.7);
        ctx.fillStyle = '#f6eedd'; for (var i = 0; i < 3; i++) { circle(ctx, 0.04, -1.02 + i * 0.12, 0.025); ctx.fill(); }
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 0.02; for (i = 0; i < 4; i++) line(ctx, -0.26 + i * 0.05, -1.25, -0.3 + i * 0.05, -0.75);
      },
      hairBack: function (ctx) {
        ctx.beginPath(); ctx.arc(0, -0.04, 0.54, 0, TAU); ctx.fillStyle = '#dcdad6'; ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 0.03; ctx.stroke();
        ctx.beginPath(); ctx.arc(-0.06, -0.56, 0.2, 0, TAU); inkFill(ctx, '#e8e6e2', 0.035);
        ctx.strokeStyle = '#a8a6a2'; ctx.lineWidth = 0.02; ctx.beginPath(); ctx.arc(-0.06, -0.56, 0.11, 0.5, 4); ctx.stroke();
        ctx.strokeStyle = SUMI; ctx.lineWidth = 0.05; line(ctx, -0.3, -0.72, 0.22, -0.48); ctx.strokeStyle = '#d7381f'; ctx.lineWidth = 0.03; line(ctx, -0.3, -0.72, 0.22, -0.48);
        ctx.fillStyle = '#d7381f'; circle(ctx, 0.24, -0.47, 0.045); ctx.fill();
      },
      hairFront: function (ctx) {
        ctx.beginPath(); ctx.moveTo(-0.5, 0.06); ctx.arc(0, -0.04, 0.53, PI * 0.98, PI * 2.02); ctx.lineTo(0.5, 0.06);
        ctx.quadraticCurveTo(0.36, -0.26, 0.04, -0.3); ctx.quadraticCurveTo(-0.34, -0.28, -0.5, 0.06); ctx.closePath();
        inkFill(ctx, '#e8e6e2', 0.03);
        ctx.strokeStyle = '#b0aea8'; ctx.lineWidth = 0.018;
        for (var i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, -0.04, 0.32 + i * 0.05, PI * 1.15, PI * 1.85); ctx.stroke(); }
        glasses(ctx, 0.1, 0.06, '#8a6a1a');
        ctx.strokeStyle = 'rgba(150,100,60,0.4)'; ctx.lineWidth = 0.014; line(ctx, -0.28, 0.24, -0.22, 0.28); line(ctx, 0.46, 0.22, 0.4, 0.27);
      },
      nearItem: function (ctx, p, j) {
        if (p.st === 'happy') return;
        ctx.strokeStyle = SUMI; ctx.lineWidth = 0.07; line(ctx, j.hx + 0.02, j.hy, j.hx + 0.1, 0);
        ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 0.04; line(ctx, j.hx + 0.02, j.hy, j.hx + 0.1, 0);
        ctx.strokeStyle = SUMI; ctx.lineWidth = 0.07; ctx.beginPath(); ctx.arc(j.hx - 0.04, j.hy, 0.07, PI, TAU); ctx.stroke();
        ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 0.04; ctx.stroke();
      }
    });
    ctx.restore();
  };
  // 哲平: いちやなぎ一閃の相棒。黒いつんつん頭、白い鉢巻き、藍の法被に「哲」
  KINDS_DRAW.teppei = function (ctx, p) {
    var dirSign = p.dir || 1;
    human(ctx, p, {
      legs: SUMI, shoe: '#f6eeda', sleeve: '#34466e',
      back: function (ctx, p) { // 背中の木刀
        ctx.strokeStyle = SUMI; ctx.lineWidth = 0.1; line(ctx, -0.42, -0.6, 0.18, -2.05);
        ctx.strokeStyle = '#b08a52'; ctx.lineWidth = 0.055; line(ctx, -0.42, -0.6, 0.18, -2.05);
      },
      body: function (ctx) {
        cTorso(ctx, 0.32, 0.4, -1.36, -0.5, P.ai);
        ctx.strokeStyle = '#f2ead8'; ctx.lineWidth = 0.028;
        ctx.beginPath(); ctx.moveTo(-0.38, -0.56); for (var i = 0; i < 6; i++) ctx.quadraticCurveTo(-0.38 + (i + 0.5) * 0.127, -0.6, -0.38 + (i + 1) * 0.127, -0.56); ctx.stroke();
        ctx.strokeStyle = P.shu; ctx.lineWidth = 0.07; ctx.lineCap = 'butt'; line(ctx, -0.39, -0.66, 0.39, -0.66); ctx.lineCap = 'round';
        ctx.strokeStyle = '#f2ead8'; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(-0.14, -1.36); ctx.lineTo(0.02, -1.02); ctx.lineTo(0.16, -1.36); ctx.stroke();
        ctx.beginPath(); ctx.arc(0.02, -0.88, 0.15, 0, TAU); inkFill(ctx, '#f6eedd', 0.025);
        ctx.save(); ctx.translate(0.02, -0.875); ctx.scale(dirSign * 0.01, 0.01);
        ctx.font = '700 24px ' + FONT_BRUSH; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = P.ai; ctx.fillText('哲', 0, 1);
        ctx.restore();
      },
      hairBack: function (ctx, p) { // 鉢巻きの尾
        var fl1 = Math.sin(p.t * 7) * 0.08;
        ctx.fillStyle = '#fbf7ea'; ctx.strokeStyle = SUMI; ctx.lineWidth = 0.03;
        for (var i = 0; i < 2; i++) {
          var ty = -0.38 + i * 0.1;
          ctx.beginPath(); ctx.moveTo(-0.47, -0.2); ctx.quadraticCurveTo(-0.68, ty - 0.12 + fl1, -0.9, ty + fl1 * (i ? -1.5 : 1.5));
          ctx.lineTo(-0.86, ty + 0.1 + fl1); ctx.quadraticCurveTo(-0.68, ty + fl1 * 0.5, -0.44, -0.1); ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      },
      face: function (ctx, p, f) {
        if (p.st === 'angry') { // 「いてっ」顔
          ctx.strokeStyle = SUMI; ctx.lineWidth = 0.045; ctx.beginPath();
          [0.06, 0.33].forEach(function (cx) { ctx.moveTo(cx - 0.07, 0.0 - 0.07); ctx.lineTo(cx + 0.07, 0.07); ctx.moveTo(cx + 0.07, -0.07); ctx.lineTo(cx - 0.07, 0.07); });
          ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0.06, 0.21); ctx.quadraticCurveTo(0.13, 0.15, 0.2, 0.21); ctx.quadraticCurveTo(0.27, 0.27, 0.34, 0.21); ctx.lineTo(0.32, 0.3); ctx.quadraticCurveTo(0.2, 0.35, 0.08, 0.3); ctx.closePath(); ctx.fillStyle = '#8f1f12'; ctx.fill(); ctx.lineWidth = 0.03; ctx.stroke();
        } else {
          f.L = 0.2; f.sp = 0.135; f.ey = 0.06; f.my = 0.22;
          if (p.st === 'happy') f.mouth = 'grin';
          drawFace(ctx, f);
          if (f.eye === 'dot' || f.eye === 'blink') { ctx.strokeStyle = SUMI; ctx.lineWidth = 0.05; line(ctx, 0.0, -0.09, 0.13, -0.11); line(ctx, 0.26, -0.11, 0.4, -0.09); }
        }
        ctx.globalAlpha *= 0.5; ctx.fillStyle = P.shu; ctx.beginPath(); ctx.arc(-0.07, 0.21, 0.07, 0, TAU); ctx.arc(0.42, 0.21, 0.065, 0, TAU); ctx.fill(); ctx.globalAlpha /= 0.5;
      },
      hairFront: function (ctx, p) {
        ctx.beginPath(); ctx.moveTo(-0.49, -0.14); ctx.lineTo(-0.62, -0.36); ctx.lineTo(-0.42, -0.34); ctx.lineTo(-0.44, -0.57); ctx.lineTo(-0.2, -0.44);
        ctx.lineTo(-0.04, -0.64); ctx.lineTo(0.1, -0.44); ctx.lineTo(0.32, -0.56); ctx.lineTo(0.34, -0.34); ctx.lineTo(0.56, -0.34); ctx.lineTo(0.48, -0.12);
        ctx.quadraticCurveTo(0.0, -0.32, -0.49, -0.14); ctx.closePath(); ctx.fillStyle = SUMI; ctx.fill();
        ctx.strokeStyle = SUMI; ctx.lineWidth = 0.16; ctx.beginPath(); ctx.moveTo(-0.48, -0.14); ctx.quadraticCurveTo(0.0, -0.32, 0.48, -0.11); ctx.stroke();
        ctx.strokeStyle = '#fbf7ea'; ctx.lineWidth = 0.105; ctx.stroke();
        ctx.fillStyle = P.shu; circle(ctx, 0.18, -0.225, 0.04); ctx.fill();
      }
    });
  };
  // 猫: 茶トラが二本足で来店。赤いスカーフ、がま口
  KINDS_DRAW.cat = function (ctx, p) {
    var t = p.t, fur = '#e39a4e', furD = '#b8682a', i;
    ctx.save(); ctx.scale(0.8, 0.8);
    var puffT = p.angry ? 1.5 : 1;
    // しっぽ
    var tw = Math.sin(t * 2.5) * 0.25 + (p.st === 'happy' ? Math.sin(t * 12) * 0.2 : 0);
    ctx.lineCap = 'round';
    ctx.strokeStyle = SUMI; ctx.lineWidth = 0.17 * puffT; ctx.beginPath(); ctx.moveTo(-0.25, -0.5); ctx.quadraticCurveTo(-0.85, -0.5, -0.7 + tw * 0.3, -1.25 + Math.abs(tw) * 0.2); ctx.stroke();
    ctx.strokeStyle = fur; ctx.lineWidth = 0.11 * puffT; ctx.stroke();
    ctx.strokeStyle = furD; ctx.lineWidth = 0.035; ctx.setLineDash([0.06, 0.08]); ctx.stroke(); ctx.setLineDash([]);
    // 足
    for (i = 0; i < 2; i++) {
      var s = i ? 1 : -1, fx = s * 0.14 + (i ? p.swing : -p.swing) * 0.12, lift = (i ? p.lift : 0) * 0.06;
      ctx.beginPath(); ctx.ellipse(fx, -0.12 - lift, 0.12, 0.14, 0, 0, TAU); inkFill(ctx, fur, 0.04);
      ctx.beginPath(); ctx.ellipse(fx + 0.04, -0.04 - lift, 0.11, 0.06, 0, 0, TAU); inkFill(ctx, '#fbf3e4', 0.03);
    }
    // 胴
    ctx.beginPath(); ctx.ellipse(0, -0.55, 0.36, 0.44, 0, 0, TAU); inkFill(ctx, fur, OL);
    ctx.beginPath(); ctx.ellipse(0.05, -0.5, 0.22, 0.32, 0, 0, TAU); ctx.fillStyle = '#fbf3e4'; ctx.fill();
    ctx.strokeStyle = furD; ctx.lineWidth = 0.04; line(ctx, -0.34, -0.6, -0.22, -0.62); line(ctx, -0.34, -0.48, -0.22, -0.5);
    // 腕（前足）
    var nh = p.st === 'happy' ? [0.4, -1.3 + Math.sin(t * 10) * 0.05] : p.st === 'drink' ? [0.2, -1.0] : p.st === 'angry' ? [0.36, -0.9] : [0.25, -0.62];
    var fh = p.st === 'happy' ? [-0.38, -1.25] : p.st === 'drink' ? [0.08, -0.96] : [-0.25, -0.6];
    [fh, nh].forEach(function (h, k) {
      var sx = k ? 0.22 : -0.2;
      limb(ctx, [sx, -0.82, h[0], h[1]], 0.16, 0.1, fur);
      ctx.beginPath(); ctx.arc(h[0], h[1], 0.07, 0, TAU); inkFill(ctx, '#fbf3e4', 0.03);
      if (p.angry && k) { ctx.strokeStyle = SUMI; ctx.lineWidth = 0.015; for (var q = 0; q < 3; q++) line(ctx, h[0] + 0.05, h[1] - 0.04 + q * 0.04, h[0] + 0.1, h[1] - 0.05 + q * 0.04); }
    });
    // スカーフ
    ctx.beginPath(); ctx.moveTo(-0.24, -0.92); ctx.quadraticCurveTo(0, -0.84, 0.24, -0.92); ctx.lineTo(0.08, -0.72); ctx.lineTo(0, -0.66); ctx.closePath(); inkFill(ctx, '#d7381f', 0.03);
    ctx.fillStyle = '#fbf3e4'; circle(ctx, 0.02, -0.82, 0.02); ctx.fill(); circle(ctx, -0.08, -0.86, 0.018); ctx.fill();
    if (p.st === 'drink' && p.hold) heldCup(ctx, p, 0.16, -1.02, p.brew);
    else if (p.st === 'wait' && !p.angry) { // がま口
      ctx.beginPath(); ctx.ellipse(0.3, -0.56, 0.08, 0.07, 0, 0, TAU); inkFill(ctx, '#2b3a5c', 0.025);
      ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 0.025; line(ctx, 0.23, -0.6, 0.37, -0.6); ctx.fillStyle = '#c9a227'; circle(ctx, 0.28, -0.63, 0.018); circle(ctx, 0.32, -0.63, 0.018); ctx.fill();
    }
    // 頭
    ctx.save(); ctx.translate(0.03, -1.32); ctx.rotate(p.st === 'happy' ? Math.sin(t * 6) * 0.08 : 0);
    var earFlat = p.angry ? 0.25 : 0, tw2 = Math.sin(t * 0.7) > 0.95 ? 0.15 : 0;
    [-1, 1].forEach(function (s) {
      ctx.save(); ctx.translate(s * 0.3, -0.3); ctx.rotate(s * (0.25 + earFlat * 2) + (s > 0 ? tw2 : 0));
      ctx.beginPath(); ctx.moveTo(-0.14, 0.08); ctx.lineTo(0, -0.24); ctx.lineTo(0.14, 0.08); ctx.closePath(); inkFill(ctx, fur, 0.04);
      ctx.beginPath(); ctx.moveTo(-0.07, 0.04); ctx.lineTo(0, -0.13); ctx.lineTo(0.07, 0.04); ctx.closePath(); ctx.fillStyle = '#f2a0a0'; ctx.fill();
      ctx.restore();
    });
    ctx.beginPath(); ctx.ellipse(0, 0, 0.5, 0.42, 0, 0, TAU); inkFill(ctx, fur, 0.045);
    ctx.strokeStyle = furD; ctx.lineWidth = 0.045; line(ctx, 0, -0.4, 0, -0.26); line(ctx, -0.12, -0.38, -0.1, -0.26); line(ctx, 0.12, -0.38, 0.1, -0.26);
    ctx.beginPath(); ctx.ellipse(0.06, 0.14, 0.22, 0.15, 0, 0, TAU); ctx.fillStyle = '#fbf3e4'; ctx.fill();
    var f = p.face; f.L = 0.06; f.sp = 0.2; f.ey = 0.0; f.my = 0.19; f.brow = null; f.red = 0;
    f.mouth = p.angry ? 'none' : p.st === 'drink' ? 'none' : 'cat';
    drawFace(ctx, f);
    ctx.fillStyle = '#e87a8a'; ctx.beginPath(); ctx.moveTo(0.02, 0.1); ctx.lineTo(0.1, 0.1); ctx.lineTo(0.06, 0.15); ctx.closePath(); ctx.fill();
    if (p.angry) { // シャーッ
      ctx.beginPath(); ctx.moveTo(-0.04, 0.2); ctx.lineTo(0.16, 0.2); ctx.lineTo(0.12, 0.3); ctx.lineTo(0.0, 0.3); ctx.closePath(); ctx.fillStyle = '#8f1f12'; ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 0.025; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-0.02, 0.2); ctx.lineTo(0.02, 0.2); ctx.lineTo(0.0, 0.25); ctx.fill(); ctx.beginPath(); ctx.moveTo(0.1, 0.2); ctx.lineTo(0.14, 0.2); ctx.lineTo(0.12, 0.25); ctx.fill();
    }
    if (p.st === 'drink') { ctx.fillStyle = '#e8786a'; ctx.beginPath(); ctx.ellipse(0.08, 0.27, 0.04, 0.06, 0, 0, TAU); ctx.fill(); }
    ctx.strokeStyle = SUMI; ctx.lineWidth = 0.016;
    line(ctx, -0.2, 0.14, -0.48, 0.1); line(ctx, -0.2, 0.18, -0.46, 0.22); line(ctx, 0.3, 0.14, 0.56, 0.1); line(ctx, 0.3, 0.18, 0.54, 0.22);
    ctx.restore();
    cSymbols(ctx, p, -1.95, 1);
    if (p.angry) { ctx.save(); ctx.translate(0.55, -1.55); ctx.scale(0.01, 0.01); ctx.font = '700 20px ' + FONT_SANS; ctx.fillStyle = P.shu; ctx.textAlign = 'center'; ctx.restore(); }
    ctx.restore();
  };
  // 子ども: 黄色い帽子、ランドセル、半ズボン
  KINDS_DRAW.kid = function (ctx, p) {
    ctx.save(); ctx.scale(0.78, 0.78);
    human(ctx, p, {
      legs: SKIN, shoe: '#f6f2ea', sleeve: '#5b9ad8', legLen: 0.5,
      back: function (ctx) { ctx.beginPath(); rrect(ctx, -0.56, -1.36, 0.36, 0.5, 0.08); inkFill(ctx, '#c0392b', 0.035); ctx.fillStyle = '#c9a227'; ctx.fillRect(-0.5, -1.1, 0.08, 0.06); },
      body: function (ctx) {
        ctx.beginPath(); ctx.moveTo(-0.28, -0.82); ctx.lineTo(0.28, -0.82); ctx.lineTo(0.3, -0.5); ctx.lineTo(0.04, -0.5); ctx.lineTo(0, -0.6); ctx.lineTo(-0.04, -0.5); ctx.lineTo(-0.3, -0.5); ctx.closePath(); inkFill(ctx, '#3a5a8a', OL);
        cTorso(ctx, 0.3, 0.3, -1.34, -0.76, '#5b9ad8');
        ctx.fillStyle = '#fbf7ee'; ctx.beginPath(); ctx.arc(0.02, -1.05, 0.11, 0, TAU); ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 0.025; ctx.stroke();
        ctx.fillStyle = '#f0a020'; ctx.beginPath(); for (var i = 0; i < 10; i++) { var a = i / 10 * TAU - PI / 2, r = i % 2 ? 0.04 : 0.09; ctx.lineTo(0.02 + Math.cos(a) * r, -1.05 + Math.sin(a) * r); } ctx.fill();
      },
      hairFront: function (ctx, p) {
        ctx.beginPath(); ctx.moveTo(-0.5, -0.02); ctx.quadraticCurveTo(-0.46, -0.6, 0.02, -0.6); ctx.quadraticCurveTo(0.5, -0.6, 0.52, -0.04); ctx.closePath(); inkFill(ctx, '#f6c836', 0.035);
        ctx.beginPath(); ctx.ellipse(0.32, -0.04, 0.34, 0.07, 0.05, 0, TAU); inkFill(ctx, '#f6c836', 0.035);
        ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(-0.1, -0.44, 0.14, 0.05, -0.3, 0, TAU); ctx.fill();
        ctx.fillStyle = '#3a2a1e'; ctx.beginPath(); ctx.moveTo(-0.5, 0.0); ctx.lineTo(-0.44, 0.14); ctx.lineTo(-0.36, 0.02); ctx.closePath(); ctx.fill();
      },
      face: function (ctx, p, f) { f.eye = f.eye === 'dot' ? 'shine' : f.eye; f.blush = Math.max(f.blush, 0.6); drawFace(ctx, f); }
    });
    ctx.restore();
  };
  // 画家: 朱のベレー帽、くるんと口ひげ、ボーダー、パレット
  KINDS_DRAW.artist = function (ctx, p) {
    human(ctx, p, {
      legs: '#6a4a30', shoe: '#2a1a10', sleeve: '#fbf7ee', headY: -1.86, shoulderY: -1.32,
      body: function (ctx) {
        cTorso(ctx, 0.32, 0.36, -1.4, -0.5, '#fbf7ee');
        ctx.save(); ctx.beginPath(); ctx.moveTo(-0.32, -1.34); ctx.lineTo(0.32, -1.34); ctx.lineTo(0.36, -0.5); ctx.lineTo(-0.36, -0.5); ctx.closePath(); ctx.clip();
        ctx.fillStyle = '#2b3a5c'; for (var i = 0; i < 6; i++) ctx.fillRect(-0.4, -1.3 + i * 0.14, 0.8, 0.06);
        ctx.restore();
        ctx.fillStyle = '#e8584a'; circle(ctx, -0.16, -0.7, 0.03); ctx.fill(); ctx.fillStyle = '#4a9ad8'; circle(ctx, 0.12, -0.9, 0.025); ctx.fill(); ctx.fillStyle = '#f0c020'; circle(ctx, 0.2, -0.62, 0.03); ctx.fill();
      },
      farItem: function (ctx, p, j) {
        if (p.armsFront || p.st === 'happy') return;
        ctx.save(); ctx.translate(j.hx - 0.06, j.hy - 0.04); ctx.rotate(-0.3);
        ctx.beginPath(); ctx.ellipse(0, 0, 0.24, 0.16, 0, 0, TAU); ctx.moveTo(0.1, 0.02); ctx.arc(0.08, 0.02, 0.04, 0, TAU, true); inkFill(ctx, '#d8b07a', 0.03);
        ['#e8584a', '#4a9ad8', '#f0c020', '#5b9a4a', '#fbf7ee'].forEach(function (c, k) { ctx.fillStyle = c; circle(ctx, -0.14 + k * 0.06, -0.06 + (k % 2) * 0.04, 0.035); ctx.fill(); });
        ctx.restore();
      },
      nearItem: function (ctx, p, j) {
        if (p.st === 'angry') return;
        ctx.strokeStyle = SUMI; ctx.lineWidth = 0.045; line(ctx, j.hx - 0.06, j.hy + 0.1, j.hx + 0.1, j.hy - 0.25);
        ctx.strokeStyle = '#c8a565'; ctx.lineWidth = 0.025; line(ctx, j.hx - 0.06, j.hy + 0.1, j.hx + 0.1, j.hy - 0.25);
        ctx.fillStyle = '#e8584a'; circle(ctx, j.hx + 0.11, j.hy - 0.27, 0.03); ctx.fill();
      },
      hairBack: function (ctx) { ctx.beginPath(); ctx.moveTo(-0.52, 0.2); ctx.quadraticCurveTo(-0.6, -0.4, 0, -0.5); ctx.quadraticCurveTo(0.6, -0.4, 0.52, 0.2); ctx.lineTo(0.4, 0.22); ctx.lineTo(-0.4, 0.22); ctx.closePath(); inkFill(ctx, '#1d1b22', 0.03); },
      face: function (ctx, p, f) {
        if (f.mouth === 'smile' || f.mouth === 'flat') f.mouth = 'none';
        drawFace(ctx, f);
        // くるんと口ひげ
        ctx.strokeStyle = SUMI; ctx.lineWidth = 0.05; ctx.lineCap = 'round';
        var wig = p.st === 'happy' ? Math.sin(p.t * 12) * 0.03 : 0;
        ctx.beginPath(); ctx.moveTo(0.1, 0.17); ctx.quadraticCurveTo(-0.02, 0.24, -0.1, 0.14 + wig); ctx.arc(-0.07, 0.12 + wig, 0.03, PI, PI * 2.2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0.1, 0.17); ctx.quadraticCurveTo(0.22, 0.24, 0.3, 0.14 - wig); ctx.arc(0.27, 0.12 - wig, 0.03, 0, -PI * 1.2, true); ctx.stroke();
        ctx.fillStyle = '#4a9ad8'; ctx.globalAlpha *= 0.7; ctx.beginPath(); ctx.ellipse(-0.28, 0.24, 0.05, 0.03, 0.4, 0, TAU); ctx.fill(); ctx.globalAlpha /= 0.7;
      },
      hairFront: function (ctx) {
        ctx.beginPath(); ctx.moveTo(-0.5, -0.1); ctx.quadraticCurveTo(0.0, -0.36, 0.5, -0.12); ctx.lineTo(0.46, -0.04); ctx.quadraticCurveTo(0.0, -0.24, -0.48, -0.02); ctx.closePath(); inkFill(ctx, '#1d1b22', 0.02);
        ctx.beginPath(); ctx.ellipse(0.04, -0.32, 0.56, 0.2, -0.15, 0, TAU); inkFill(ctx, '#d7381f', 0.04);
        ctx.strokeStyle = SUMI; ctx.lineWidth = 0.04; line(ctx, 0.0, -0.52, 0.04, -0.6);
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.ellipse(-0.18, -0.4, 0.2, 0.05, -0.2, 0, TAU); ctx.fill();
      }
    });
  };
  // 料理人: 背の高いコック帽、白いコックコート、口ひげ。香りを嗅ぐ
  KINDS_DRAW.chef = function (ctx, p) {
    human(ctx, p, {
      legs: '#3a3a40', shoe: '#1a1a1a', sleeve: '#fbfaf6',
      body: function (ctx) {
        cTorso(ctx, 0.36, 0.38, -1.36, -0.5, '#fbfaf6');
        ctx.fillStyle = '#c9c2b0'; for (var i = 0; i < 3; i++) { circle(ctx, -0.08, -1.18 + i * 0.16, 0.03); ctx.fill(); circle(ctx, 0.12, -1.18 + i * 0.16, 0.03); ctx.fill(); }
        ctx.beginPath(); ctx.moveTo(-0.16, -1.38); ctx.lineTo(0.02, -1.26); ctx.lineTo(0.2, -1.38); ctx.lineTo(0.12, -1.42); ctx.lineTo(-0.08, -1.42); ctx.closePath(); inkFill(ctx, '#d7381f', 0.025);
        ctx.beginPath(); rrect(ctx, -0.36, -0.82, 0.74, 0.32, 0.04); inkFill(ctx, '#e8e2d2', 0.03);
      },
      face: function (ctx, p, f) {
        if (p.st === 'wait' && p.mood > 0.4) { f.eye = 'smug'; } // 目を閉じて香りを確かめる
        if (f.mouth !== 'grin' && f.mouth !== 'zig') f.mouth = 'none';
        drawFace(ctx, f);
        ctx.beginPath(); ctx.moveTo(-0.08, 0.16); ctx.quadraticCurveTo(0.1, 0.08, 0.28, 0.16); ctx.quadraticCurveTo(0.2, 0.26, 0.1, 0.2); ctx.quadraticCurveTo(0.0, 0.26, -0.08, 0.16); ctx.closePath(); inkFill(ctx, '#5a3a24', 0.02);
        if (p.st === 'wait' && p.mood > 0.4) { ctx.strokeStyle = 'rgba(120,80,40,0.6)'; ctx.lineWidth = 0.02; for (var i = 0; i < 3; i++) { var q = (p.t + i * 0.3) % 1; ctx.globalAlpha = Math.sin(q * PI); ctx.beginPath(); ctx.arc(0.5 + q * 0.2, 0.1 - i * 0.06, 0.04, PI * 0.5, PI * 1.5); ctx.stroke(); } ctx.globalAlpha = 1; }
      },
      hairFront: function (ctx) {
        ctx.beginPath(); ctx.moveTo(-0.46, -0.16); ctx.quadraticCurveTo(0, -0.3, 0.48, -0.16); ctx.lineTo(0.48, -0.3); ctx.lineTo(-0.46, -0.3); ctx.closePath(); inkFill(ctx, '#fbfaf6', 0.04);
        ctx.beginPath(); ctx.moveTo(-0.42, -0.3); ctx.bezierCurveTo(-0.7, -0.5, -0.5, -1.0, -0.2, -0.86); ctx.bezierCurveTo(-0.1, -1.12, 0.22, -1.1, 0.24, -0.86);
        ctx.bezierCurveTo(0.56, -0.98, 0.72, -0.5, 0.44, -0.3); ctx.closePath(); inkFill(ctx, '#fbfaf6', 0.04);
        ctx.strokeStyle = 'rgba(150,140,120,0.6)'; ctx.lineWidth = 0.02; line(ctx, -0.12, -0.36, -0.16, -0.8); line(ctx, 0.16, -0.36, 0.14, -0.82);
      }
    });
  };
  // 探偵: 鳥打帽とトレンチコート、虫眼鏡。待たされると新聞の穴から覗く
  KINDS_DRAW.detective = function (ctx, p) {
    if (p.st === 'wait' && p.mood >= 0.55) { p.near = [0.46, -1.5]; p.armsFront = false; }
    var paper = p.st === 'wait' && p.mood < 0.55 && p.mood >= 0.22;
    human(ctx, p, {
      legs: '#4a3a2a', shoe: '#2a1a10', sleeve: '#c8ad7a', headY: -1.84,
      body: function (ctx) {
        ctx.beginPath(); ctx.moveTo(-0.34, -1.38); ctx.lineTo(0.34, -1.38); ctx.lineTo(0.44, -0.34); ctx.lineTo(-0.44, -0.34); ctx.closePath(); inkFill(ctx, '#c8ad7a', OL);
        ctx.strokeStyle = SUMI; ctx.lineWidth = 0.03; ctx.beginPath(); ctx.moveTo(-0.14, -1.38); ctx.lineTo(-0.26, -1.1); ctx.lineTo(0.0, -0.86); ctx.lineTo(0.26, -1.1); ctx.lineTo(0.14, -1.38); ctx.stroke();
        ctx.beginPath(); rrect(ctx, -0.42, -0.86, 0.84, 0.1, 0.02); inkFill(ctx, '#a88a58', 0.03);
        ctx.beginPath(); rrect(ctx, -0.05, -0.88, 0.1, 0.14, 0.02); ctx.strokeStyle = '#6a4a1a'; ctx.lineWidth = 0.025; ctx.stroke();
        ctx.fillStyle = '#6a4a1a'; for (var i = 0; i < 2; i++) { circle(ctx, -0.1, -1.0 + i * 0.4, 0.03); ctx.fill(); circle(ctx, 0.12, -1.0 + i * 0.4, 0.03); ctx.fill(); }
      },
      face: function (ctx, p, f) {
        drawFace(ctx, f);
        if (p.st === 'wait' && p.mood >= 0.55) { // 虫眼鏡越しの大きな目
          ctx.beginPath(); ctx.arc(0.31, 0.06, 0.17, 0, TAU); ctx.fillStyle = 'rgba(220,240,255,0.6)'; ctx.fill();
          ctx.fillStyle = '#fffdf6'; ctx.beginPath(); ctx.ellipse(0.31, 0.06, 0.1, 0.12, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = SUMI; circle(ctx, 0.33, 0.07, 0.065); ctx.fill(); ctx.fillStyle = '#fff'; circle(ctx, 0.35, 0.04, 0.025); ctx.fill();
          ctx.strokeStyle = SUMI; ctx.lineWidth = 0.045; ctx.beginPath(); ctx.arc(0.31, 0.06, 0.17, 0, TAU); ctx.stroke();
          ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 0.025; ctx.stroke();
        }
      },
      hairFront: function (ctx, p) {
        ctx.beginPath(); ctx.moveTo(-0.52, -0.08); ctx.quadraticCurveTo(-0.5, -0.62, 0.02, -0.62); ctx.quadraticCurveTo(0.54, -0.6, 0.54, -0.1); ctx.closePath(); inkFill(ctx, '#7a5a3a', 0.04);
        ctx.strokeStyle = 'rgba(40,25,10,0.5)'; ctx.lineWidth = 0.02; for (var i = 0; i < 4; i++) line(ctx, -0.4 + i * 0.25, -0.5, -0.38 + i * 0.25, -0.12);
        ctx.beginPath(); ctx.moveTo(0.1, -0.12); ctx.quadraticCurveTo(0.5, -0.2, 0.7, -0.06); ctx.quadraticCurveTo(0.5, 0.0, 0.1, -0.04); ctx.closePath(); inkFill(ctx, '#6a4a2a', 0.035);
        ctx.fillStyle = '#5a3a1a'; circle(ctx, 0.02, -0.62, 0.04); ctx.fill();
        if (paper) { // 新聞で顔を隠す（目の穴）
          ctx.save(); ctx.rotate(-0.04);
          ctx.beginPath(); ctx.rect(-0.55, 0.0, 1.2, 0.7);
          ctx.moveTo(-0.0, 0.06); ctx.arc(-0.07, 0.06, 0.07, 0, TAU, true); ctx.moveTo(0.34, 0.06); ctx.arc(0.27, 0.06, 0.07, 0, TAU, true);
          ctx.fillStyle = '#efe8d6'; ctx.fill('evenodd'); ctx.strokeStyle = SUMI; ctx.lineWidth = 0.035; ctx.stroke();
          ctx.fillStyle = 'rgba(40,30,20,0.55)'; for (var r = 0; r < 5; r++) ctx.fillRect(-0.48, 0.2 + r * 0.09, r === 0 ? 0.5 : 0.95, r === 0 ? 0.06 : 0.025);
          ctx.font = '700 9px ' + FONT_BRUSH; ctx.save(); ctx.translate(0.3, 0.27); ctx.scale((p.dir || 1) * 0.012, 0.012); ctx.textAlign = 'center'; ctx.fillStyle = SUMI; ctx.fillText('号外', 0, 0); ctx.restore();
          ctx.restore();
        }
      },
      nearItem: function (ctx, p, j) {
        if (p.st === 'wait' && p.mood >= 0.55) { ctx.strokeStyle = SUMI; ctx.lineWidth = 0.06; line(ctx, j.hx, j.hy, 0.38, -1.62); ctx.strokeStyle = '#6a3e1e'; ctx.lineWidth = 0.035; line(ctx, j.hx, j.hy, 0.38, -1.62); }
      }
    });
  };

  // たぬき: 葉っぱを頭にのせた化けだぬき。マイ徳利（中身は水出し珈琲）を持参。喜ぶと腹鼓
  KINDS_DRAW.tanuki = function (ctx, p) {
    var t = p.t, fur = '#9a7450', furD = '#5e4028', belly = '#efdcb4', i;
    var puffT = p.angry ? 1.35 : 1;
    // しっぽ（縞）
    ctx.save(); ctx.translate(-0.36, -0.42); ctx.rotate(-0.5 + Math.sin(t * 2.2) * 0.12);
    ctx.beginPath(); ctx.ellipse(-0.28, 0, 0.34 * puffT, 0.17 * puffT, 0, 0, TAU); inkFill(ctx, fur, 0.04);
    ctx.save(); ctx.clip(); ctx.fillStyle = furD; for (i = 0; i < 3; i++) ctx.fillRect(-0.62 + i * 0.2, -0.3, 0.08, 0.6); ctx.restore();
    ctx.beginPath(); ctx.ellipse(-0.28, 0, 0.34 * puffT, 0.17 * puffT, 0, 0, TAU); ctx.strokeStyle = SUMI; ctx.lineWidth = 0.04; ctx.stroke();
    ctx.restore();
    // 足
    for (i = 0; i < 2; i++) {
      var s = i ? 1 : -1, fx = s * 0.2 + (i ? p.swing : -p.swing) * 0.12, lift = (i ? p.lift : 0) * 0.06;
      ctx.beginPath(); ctx.ellipse(fx, -0.1 - lift, 0.13, 0.12, 0, 0, TAU); inkFill(ctx, furD, 0.04);
    }
    // 遠い腕
    var drum = p.st === 'happy' ? Math.sin(t * 14) : 0;
    var fh = p.st === 'happy' ? [-0.1, -0.7 - Math.max(0, -drum) * 0.12] : p.st === 'angry' ? [-0.46, -1.0] : [-0.42, -0.62];
    limb(ctx, [-0.3, -1.02, fh[0], fh[1]], 0.2, 0.13, furD);
    // 胴（太鼓腹）
    ctx.beginPath(); ctx.ellipse(0, -0.62, 0.5, 0.56, 0, 0, TAU); inkFill(ctx, fur, 0.045);
    ctx.beginPath(); ctx.ellipse(0.08, -0.55, 0.34, 0.4, 0, 0, TAU); ctx.fillStyle = belly; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(0.0, -0.72, 0.12, 0.08, -0.4, 0, TAU); ctx.fill();
    if (p.st === 'happy') { // ぽん
      var q = (t * 2.3) % 1;
      ctx.save(); ctx.translate(0.5 + q * 0.2, -0.9 - q * 0.3); ctx.scale((p.dir || 1) * 0.011, 0.011); ctx.globalAlpha *= 1 - q;
      ctx.font = '700 20px ' + FONT_BRUSH; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#fffaf0'; ctx.strokeText('ぽん', 0, 0); ctx.fillStyle = P.shu; ctx.fillText('ぽん', 0, 0);
      ctx.restore();
    }
    // 頭
    ctx.save(); ctx.translate(0.04, -1.42); ctx.rotate(p.st === 'happy' ? Math.sin(t * 7) * 0.07 : 0);
    [-1, 1].forEach(function (s) { ctx.beginPath(); ctx.arc(s * 0.3, -0.3, 0.12, 0, TAU); inkFill(ctx, furD, 0.04); ctx.beginPath(); ctx.arc(s * 0.3, -0.29, 0.055, 0, TAU); ctx.fillStyle = '#c9a27a'; ctx.fill(); });
    ctx.beginPath(); ctx.ellipse(0, 0, 0.48, 0.42, 0, 0, TAU); inkFill(ctx, fur, 0.045);
    ctx.beginPath(); ctx.ellipse(0.1, 0.12, 0.26, 0.2, 0, 0, TAU); ctx.fillStyle = belly; ctx.fill();
    // 目のまわりの黒い模様
    ctx.fillStyle = '#4e3220';
    [-0.08, 0.3].forEach(function (cx, k) { ctx.beginPath(); ctx.ellipse(cx, 0.04, 0.13, 0.1, k ? 0.35 : -0.35, 0, TAU); ctx.fill(); });
    var f = p.face; f.L = 0.11; f.sp = 0.19; f.ey = 0.02; f.my = 0.25; f.brow = null; f.red = p.angry ? 0.6 : 0;
    if (f.eye === 'dot' || f.eye === 'angry') { // 模様の上でも見えるよう白目つき
      [-0.08, 0.3].forEach(function (cx) { ctx.fillStyle = '#fffaf0'; circle(ctx, cx, 0.02, 0.07); ctx.fill(); });
    }
    if (f.mouth === 'smile' || f.mouth === 'flat') f.mouth = 'cat';
    drawFace(ctx, f);
    ctx.fillStyle = SUMI; ctx.beginPath(); ctx.ellipse(0.12, 0.1, 0.06, 0.04, 0, 0, TAU); ctx.fill();
    // 頭の葉っぱ
    ctx.save(); ctx.translate(-0.02, -0.4); ctx.rotate(-0.35 + Math.sin(t * 3) * 0.06);
    ctx.beginPath(); ctx.moveTo(0, 0.06); ctx.quadraticCurveTo(-0.2, -0.12, 0, -0.34); ctx.quadraticCurveTo(0.2, -0.12, 0, 0.06); inkFill(ctx, '#6aa84a', 0.03);
    ctx.strokeStyle = '#3e7a2e'; ctx.lineWidth = 0.02; line(ctx, 0, 0.1, 0, -0.3);
    ctx.restore();
    ctx.restore();
    // 近い腕＋徳利
    var nh = p.st === 'happy' ? [0.28, -0.66 - Math.max(0, drum) * 0.12] : p.st === 'angry' ? [0.5, -1.05 + Math.sin(t * 20) * 0.03] : p.st === 'drink' ? [0.36, -1.34] : [0.46, -0.66];
    limb(ctx, [0.3, -1.02, nh[0], nh[1]], 0.2, 0.13, furD);
    if (p.st === 'drink' && p.hold) heldCup(ctx, p, nh[0] + 0.04, nh[1] - 0.04, p.brew);
    else if (p.st === 'wait' || p.st === 'enter' || p.st === 'leave') {
      ctx.save(); ctx.translate(nh[0] + 0.06, nh[1] + 0.04); ctx.rotate(0.1);
      ctx.beginPath(); ctx.moveTo(-0.05, -0.24); ctx.lineTo(0.05, -0.24); ctx.quadraticCurveTo(0.04, -0.14, 0.13, -0.04); ctx.quadraticCurveTo(0.2, 0.12, 0.08, 0.2); ctx.lineTo(-0.08, 0.2); ctx.quadraticCurveTo(-0.2, 0.12, -0.13, -0.04); ctx.quadraticCurveTo(-0.04, -0.14, -0.05, -0.24); ctx.closePath();
      inkFill(ctx, '#e6d2a6', 0.03);
      ctx.fillStyle = '#4e3220'; ctx.fillRect(-0.05, -0.27, 0.1, 0.04);
      ctx.save(); ctx.scale((p.dir || 1) * 0.007, 0.007); ctx.font = '700 18px ' + FONT_BRUSH; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = SUMI; ctx.fillText('珈', 0, 4); ctx.restore();
      ctx.restore();
    }
    cSymbols(ctx, p, -2.0, 1);
  };

  // 提灯おばけ: ひとつ目、長い舌。ふわふわ浮く。暗いと自分で光る
  KINDS_DRAW.chochin = function (ctx, p) {
    var t = p.t, i, fl = Math.sin(t * 2.2) * 0.06, mood = p.mood;
    var cy = -1.3 + fl - (p.st === 'happy' ? 0.1 : 0), rx = 0.46, ry = 0.62;
    var paper = p.angry ? '#f4b49a' : '#f6e6bc';
    ctx.save(); ctx.translate(0, cy); ctx.rotate(Math.sin(t * 1.7) * 0.06 + (p.walk ? 0.12 : 0));
    // 下の煙（足のかわり）
    for (i = 0; i < 3; i++) {
      var w = Math.sin(t * 3 + i * 2) * 0.06;
      ctx.beginPath(); ctx.moveTo(-0.16 + i * 0.12, ry - 0.04); ctx.quadraticCurveTo(-0.2 + i * 0.12 + w, ry + 0.3, -0.1 + i * 0.12 - w, ry + 0.45 + i * 0.05);
      ctx.strokeStyle = 'rgba(220,230,240,' + (0.45 - i * 0.1) + ')'; ctx.lineWidth = 0.08 - i * 0.015; ctx.lineCap = 'round'; ctx.stroke();
    }
    // 持ち手
    ctx.strokeStyle = SUMI; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(-0.18, -ry - 0.06); ctx.quadraticCurveTo(0, -ry - 0.42, 0.18, -ry - 0.06); ctx.stroke();
    ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = 0.025; ctx.stroke();
    // 胴
    var g = ctx.createRadialGradient(0.05, 0, 0.05, 0, 0, 0.7);
    g.addColorStop(0, '#fff8de'); g.addColorStop(0.6, paper); g.addColorStop(1, p.angry ? '#d8704a' : '#d8a860');
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); inkFill(ctx, g, 0.045);
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.clip();
    ctx.strokeStyle = 'rgba(120,70,30,0.45)'; ctx.lineWidth = 0.018;
    for (i = -5; i <= 5; i++) { var yy = i * 0.11; ctx.beginPath(); ctx.ellipse(0, yy, rx, 0.035, 0, 0, PI); ctx.stroke(); }
    // 破れ目
    ctx.fillStyle = 'rgba(60,30,10,0.55)'; ctx.beginPath(); ctx.moveTo(-0.4, 0.3); ctx.lineTo(-0.3, 0.26); ctx.lineTo(-0.34, 0.36); ctx.lineTo(-0.26, 0.4); ctx.lineTo(-0.42, 0.42); ctx.closePath(); ctx.fill();
    ctx.restore();
    // 上下の黒い輪
    ctx.beginPath(); ctx.ellipse(0, -ry + 0.02, 0.2, 0.06, 0, 0, TAU); ctx.rect(-0.2, -ry - 0.06, 0.4, 0.08); inkFill(ctx, '#2a1a12', 0.03);
    ctx.beginPath(); ctx.rect(-0.22, ry - 0.06, 0.44, 0.1); inkFill(ctx, '#2a1a12', 0.03);
    // ひとつ目
    var ex = 0.1, ey = -0.2, bl = p.blink && !p.angry;
    if (p.st === 'happy' || (p.st === 'drink' && !p.hold)) {
      ctx.strokeStyle = SUMI; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.arc(ex, ey + 0.06, 0.15, PI * 1.15, PI * 1.85); ctx.stroke();
    } else if (bl) {
      ctx.strokeStyle = SUMI; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.arc(ex, ey - 0.04, 0.15, PI * 0.2, PI * 0.8); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.ellipse(ex, ey, 0.2, 0.17, 0, 0, TAU); inkFill(ctx, '#fffdf4', 0.04);
      var lx = Math.sin(t * 0.9) * 0.04 + 0.03;
      ctx.fillStyle = p.angry ? '#c0291a' : SUMI; circle(ctx, ex + lx, ey + 0.01, 0.09); ctx.fill();
      ctx.fillStyle = '#fff'; circle(ctx, ex + lx + 0.03, ey - 0.03, 0.03); ctx.fill();
      if (p.angry) { ctx.strokeStyle = SUMI; ctx.lineWidth = 0.05; line(ctx, ex - 0.22, ey - 0.26, ex + 0.2, ey - 0.14); }
      else if (mood < 0.45 && p.st === 'wait') { ctx.strokeStyle = SUMI; ctx.lineWidth = 0.05; line(ctx, ex - 0.2, ey - 0.16, ex + 0.2, ey - 0.27); }
    }
    // 裂けた口と長い舌
    var my = 0.2;
    ctx.beginPath(); ctx.moveTo(-0.28, my - 0.02); ctx.quadraticCurveTo(0.08, my + (p.angry ? 0.08 : 0.16), 0.4, my - 0.06);
    ctx.quadraticCurveTo(0.08, my + (p.angry ? 0.14 : 0.24), -0.28, my - 0.02); ctx.closePath(); ctx.fillStyle = '#5a1008'; ctx.fill(); ctx.strokeStyle = SUMI; ctx.lineWidth = 0.035; ctx.stroke();
    if (p.angry) { ctx.fillStyle = '#fff'; for (i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-0.16 + i * 0.13, my + 0.03); ctx.lineTo(-0.1 + i * 0.13, my + 0.03); ctx.lineTo(-0.13 + i * 0.13, my + 0.09); ctx.fill(); } }
    else {
      var wg = Math.sin(t * (p.st === 'happy' ? 10 : 3)) * 0.08, tl = p.st === 'happy' ? 0.55 : mood < 0.4 ? 0.22 : 0.4;
      var tipX = 0.16 + wg, tipY = my + 0.1 + tl;
      if (p.st === 'drink' && p.hold) { tipX = 0.5; tipY = my + 0.22; }
      ctx.beginPath(); ctx.moveTo(0.02, my + 0.1); ctx.quadraticCurveTo(0.12 + wg * 0.5, my + 0.1 + tl * 0.6, tipX - 0.06, tipY);
      ctx.quadraticCurveTo(tipX, tipY + 0.07, tipX + 0.06, tipY - 0.02); ctx.quadraticCurveTo(0.22 + wg * 0.5, my + 0.1 + tl * 0.4, 0.18, my + 0.1);
      ctx.closePath(); inkFill(ctx, '#e8586a', 0.03);
      ctx.strokeStyle = 'rgba(140,20,40,0.6)'; ctx.lineWidth = 0.015; line(ctx, 0.1, my + 0.12, tipX - 0.01, tipY - 0.02);
      if (p.st === 'drink' && p.hold) heldCup(ctx, p, tipX + 0.06, tipY - 0.02, p.brew);
    }
    ctx.restore();
    // 怒ると人魂
    if (p.angry) {
      for (i = 0; i < 2; i++) {
        var a = t * 2.4 + i * PI, hx = Math.cos(a) * 0.9, hy = cy + 0.1 + Math.sin(a) * 0.2;
        ctx.save(); ctx.translate(hx, hy);
        ctx.beginPath(); ctx.arc(0, 0, 0.09, 0, TAU); ctx.moveTo(-0.09, 0); ctx.quadraticCurveTo(-0.04 - Math.cos(a) * 0.08, -0.22, Math.sin(t * 7) * 0.04, -0.3); ctx.quadraticCurveTo(0.06, -0.15, 0.09, 0);
        ctx.fillStyle = 'rgba(140,200,255,0.75)'; ctx.fill(); ctx.strokeStyle = 'rgba(60,110,200,0.8)'; ctx.lineWidth = 0.02; ctx.stroke();
        ctx.restore();
      }
    }
    cSymbols(ctx, p, cy - 0.95, 1);
  };

  // お相撲さん: 大銀杏、浴衣、下駄。エスプレッソの小さなカップを大きな手でつまむ
  KINDS_DRAW.sumo = function (ctx, p) {
    var t = p.t, Y = '#34466e';
    if (p.st === 'happy') { p.near = [0.62, -2.15]; p.far = [-0.6, -2.1]; } // どすこい
    else if (p.st === 'drink') p.near = [0.36, -1.82];
    else if (!p.walk && !p.armsFront) { p.near = [0.62, -0.92]; p.far = [-0.6, -0.92]; }
    human(ctx, p, {
      noLegs: true, sleeve: Y, armW: 1.55, shoulderY: -1.56, shoulderW: 0.46, headY: -2.08,
      body: function (ctx, p) {
        for (var i = 0; i < 2; i++) {
          var s = i ? 1 : -1, fx = s * 0.22 + (i ? p.swing : -p.swing) * 0.12, lift = (i ? p.lift : 0) * 0.06;
          limb(ctx, [s * 0.2, -0.5, fx, -0.1 - lift], 0.32, 0.24, SKIN);
          ctx.beginPath(); rrect(ctx, fx - 0.16, -0.08 - lift, 0.34, 0.06, 0.02); inkFill(ctx, '#b88a52', 0.03);
          ctx.fillStyle = SUMI; ctx.fillRect(fx - 0.1, -0.02 - lift, 0.04, 0.03); ctx.fillRect(fx + 0.08, -0.02 - lift, 0.04, 0.03);
          ctx.strokeStyle = P.shu; ctx.lineWidth = 0.03; line(ctx, fx - 0.04, -0.09 - lift, fx + 0.04, -0.15 - lift);
        }
        // 浴衣の胴（まんまる）
        ctx.beginPath(); ctx.moveTo(-0.44, -1.62); ctx.quadraticCurveTo(0.0, -1.72, 0.44, -1.62);
        ctx.bezierCurveTo(0.8, -1.3, 0.8, -0.5, 0.48, -0.36); ctx.lineTo(-0.48, -0.36); ctx.bezierCurveTo(-0.8, -0.5, -0.8, -1.3, -0.44, -1.62); ctx.closePath();
        inkFill(ctx, Y, 0.05);
        ctx.save(); ctx.clip();
        ctx.strokeStyle = 'rgba(240,236,220,0.75)'; ctx.lineWidth = 0.018; // 井桁
        for (var gx = -0.7; gx < 0.8; gx += 0.26) for (var gy = -1.6; gy < -0.3; gy += 0.26) {
          var ox = gx + ((Math.round(gy * 10) % 2) ? 0.13 : 0);
          line(ctx, ox - 0.05, gy - 0.02, ox + 0.05, gy - 0.02); line(ctx, ox - 0.05, gy + 0.02, ox + 0.05, gy + 0.02);
          line(ctx, ox - 0.02, gy - 0.05, ox - 0.02, gy + 0.05); line(ctx, ox + 0.02, gy - 0.05, ox + 0.02, gy + 0.05);
        }
        ctx.restore();
        // 胸元
        ctx.beginPath(); ctx.moveTo(-0.2, -1.66); ctx.lineTo(0.04, -1.2); ctx.lineTo(0.26, -1.66); ctx.closePath(); inkFill(ctx, SKIN, 0.035);
        ctx.strokeStyle = SUMI; ctx.lineWidth = 0.035; ctx.beginPath(); ctx.moveTo(-0.24, -1.66); ctx.lineTo(0.04, -1.1); ctx.lineTo(0.3, -1.66); ctx.stroke();
        // 帯
        ctx.beginPath(); ctx.moveTo(-0.7, -0.9); ctx.quadraticCurveTo(0, -0.84, 0.7, -0.9); ctx.lineTo(0.68, -0.72); ctx.quadraticCurveTo(0, -0.66, -0.68, -0.72); ctx.closePath(); inkFill(ctx, '#c9a24a', 0.035);
        ctx.strokeStyle = '#8a6a1a'; ctx.lineWidth = 0.015; line(ctx, -0.66, -0.81, 0.66, -0.81);
      },
      hairBack: function (ctx) {
        ctx.beginPath(); ctx.arc(-0.04, -0.06, 0.53, PI * 0.9, PI * 2.1); ctx.lineTo(0.3, 0.1); ctx.lineTo(-0.5, 0.1); ctx.closePath(); inkFill(ctx, '#15131a', 0.03);
      },
      face: function (ctx, p, f) {
        f.L = 0.12; f.sp = 0.16; f.brow = f.brow == null ? null : f.brow - 0.2; f.blush = Math.max(f.blush, 0.6);
        drawFace(ctx, f);
        if (p.angry) { // 鼻息
          var q = (p.t * 2) % 1; puff(ctx, 0.5 + q * 0.2, 0.18 + q * 0.04, 0.05 + q * 0.06, 0.8 * (1 - q), '#ffffff');
        }
      },
      hairFront: function (ctx, p) {
        ctx.beginPath(); ctx.moveTo(-0.5, 0.02); ctx.quadraticCurveTo(-0.5, -0.5, 0.02, -0.52); ctx.quadraticCurveTo(0.46, -0.52, 0.5, -0.12); ctx.quadraticCurveTo(0.2, -0.36, -0.2, -0.28); ctx.quadraticCurveTo(-0.42, -0.2, -0.5, 0.02); ctx.closePath();
        inkFill(ctx, '#15131a', 0.03);
        ctx.strokeStyle = 'rgba(160,170,200,0.5)'; ctx.lineWidth = 0.02; ctx.beginPath(); ctx.arc(0, -0.04, 0.4, PI * 1.2, PI * 1.6); ctx.stroke();
        // 大銀杏
        ctx.beginPath(); ctx.moveTo(-0.08, -0.48); ctx.quadraticCurveTo(-0.06, -0.62, 0.06, -0.62); ctx.lineTo(0.12, -0.56); ctx.closePath(); inkFill(ctx, '#15131a', 0.03);
        ctx.save(); ctx.translate(0.14, -0.6); ctx.rotate(0.2);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.12, -0.18, 0.3, -0.12); ctx.quadraticCurveTo(0.34, -0.02, 0.3, 0.06); ctx.quadraticCurveTo(0.14, 0.02, 0, 0); ctx.closePath(); inkFill(ctx, '#15131a', 0.03);
        ctx.strokeStyle = '#fbf7ee'; ctx.lineWidth = 0.025; line(ctx, 0.0, 0.0, 0.04, -0.06);
        ctx.restore();
      }
    });
    if (p.st === 'happy') {
      ctx.save(); ctx.translate(0.0, -2.95); ctx.scale((p.dir || 1) * 0.012, 0.012);
      ctx.font = '700 22px ' + FONT_BRUSH; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = '#fffaf0'; ctx.strokeText('どすこい', 0, 0); ctx.fillStyle = P.shu; ctx.fillText('どすこい', 0, 0);
      ctx.restore();
    }
  };

  // ---------------------------------------------------------------- 公開: drawCustomer
  // c = { x, y (足元), scale, kind, mood 0..1, state, dir?: 1 右向き/-1 左向き（省略時は leave だけ左向き）, brew?: 指定時は drink でカップを手に持つ, dark? }
  function drawCustomer(ctx, t, c) {
    c = c || {}; t = num(t, 0);
    var kind = KINDS_DRAW[c.kind] ? c.kind : 'salaryman';
    var sc = Math.max(0.05, num(c.scale, 1)), x = num(c.x, 0), y = num(c.y, 0), u = CU * sc;
    var p = custPose(t, c);
    p.dir = c.dir ? (c.dir < 0 ? -1 : 1) : (p.st === 'leave' ? -1 : 1);
    p.brew = c.brew || CUSTOMER_KINDS[KIND_INDEX[kind]].likes; p.hold = !!(c.brew || c.hold);
    var dark = c.dark != null ? clamp(num(c.dark, 0), 0, 1) : lastDark;
    ctx.save();
    // 足元の影（跳ねても動かない）
    ctx.fillStyle = 'rgba(30,15,5,0.22)'; ctx.beginPath(); ctx.ellipse(x, y - 2 * sc, (kind === 'sumo' ? 70 : 50) * sc * (1 - p.hop * 0.8), 9 * sc, 0, 0, TAU); ctx.fill();
    withDark(ctx, t, kind === 'chochin' ? dark * 0.35 : dark, x - 1.3 * u, y - 3.25 * u, 2.6 * u, 3.35 * u, function (g) {
      g.save(); g.translate(x, y); g.scale(u * p.dir, u); g.translate(p.shake, -(p.bob + p.hop));
      g.lineCap = 'round'; g.lineJoin = 'round';
      KINDS_DRAW[kind](g, p);
      g.restore();
    });
    // 提灯おばけは暗がりで自分で光る
    if (kind === 'chochin') {
      var gy = y + (-1.3 + Math.sin(t * 2.2) * 0.06) * u, rr = (0.9 + dark * 0.6) * u;
      ctx.globalCompositeOperation = 'lighter';
      var gl = ctx.createRadialGradient(x, gy, 0, x, gy, rr);
      gl.addColorStop(0, 'rgba(255,190,90,' + (0.18 + dark * 0.3).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = gl; ctx.fillRect(x - rr, gy - rr, rr * 2, rr * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  // ================================================================ タイトル・エンディング
  // 柳の枝（x0,y0 から垂れる）。len = 長さ、n = 本数
  function drawWillow(ctx, x0, y0, len, n, t, seed, dirX) {
    dirX = dirX || 1;
    ctx.save(); ctx.lineCap = 'round';
    for (var i = 0; i < n; i++) {
      var sd = seed + i * 1.91, L = len * (0.65 + hash(sd) * 0.45), ox = x0 + dirX * (i * len * 0.11 + hash(sd + 1) * 12);
      var sway = Math.sin(t * 0.9 + sd) * 10 + Math.sin(t * 2.1 + sd * 2) * 3;
      var pts = [], k;
      for (k = 0; k <= 16; k++) {
        var q = k / 16;
        pts.push([ox + dirX * (Math.sin(q * 1.6) * len * 0.28) + sway * q * q, y0 + q * L]);
      }
      ctx.strokeStyle = 'rgba(70,52,30,0.85)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); for (k = 0; k < pts.length; k++) { if (k) ctx.lineTo(pts[k][0], pts[k][1]); else ctx.moveTo(pts[k][0], pts[k][1]); } ctx.stroke();
      for (k = 2; k < pts.length; k++) {
        var px = pts[k][0], py = pts[k][1], s = k % 2 ? 1 : -1, lf = 15 + hash(sd + k) * 8;
        var a = PI / 2 + s * (0.55 + Math.sin(t * 2 + k + sd) * 0.12);
        ctx.save(); ctx.translate(px, py); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(lf * 0.5, -lf * 0.16, lf, 0); ctx.quadraticCurveTo(lf * 0.5, lf * 0.16, 0, 0);
        ctx.fillStyle = (k + i) % 3 ? '#7fa84e' : '#a2c262'; ctx.fill(); ctx.strokeStyle = 'rgba(40,60,20,0.6)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }
  // 朱の落款
  function seal(ctx, x, y, s, ch, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0);
    ctx.beginPath(); rrect(ctx, -s / 2, -s / 2, s, s, s * 0.12); ctx.fillStyle = P.shu; ctx.fill();
    ctx.strokeStyle = '#fbf3e0'; ctx.lineWidth = s * 0.06; ctx.beginPath(); rrect(ctx, -s * 0.38, -s * 0.38, s * 0.76, s * 0.76, s * 0.06); ctx.stroke();
    ctx.fillStyle = '#fbf3e0'; ctx.font = '700 ' + Math.round(s * 0.58) + 'px ' + FONT_BRUSH; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(ch, 0, s * 0.04);
    ctx.restore();
  }
  // 題字「ミルやなぎ」
  function drawLogo(ctx, cx, cy, t, k) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    var chars = ['ミ', 'ル', 'や', 'な', 'ぎ'], xs = [-232, -128, -6, 108, 222], sz = [118, 118, 132, 128, 132], i;
    // 背後の和紙の帯
    ctx.save(); ctx.rotate(-0.02);
    ctx.fillStyle = 'rgba(251,243,224,0.9)';
    ctx.beginPath(); ctx.moveTo(-330, -112);
    for (i = 0; i <= 10; i++) ctx.lineTo(-330 + i * 66, -112 + Math.sin(i * 2.3) * 5);
    ctx.lineTo(338, 110); for (i = 10; i >= 0; i--) ctx.lineTo(-330 + i * 66, 114 + Math.sin(i * 1.7) * 6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,80,40,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    for (i = 0; i < 5; i++) {
      var bob = Math.sin(t * 2 + i * 0.8) * 3, rot = (i % 2 ? 0.05 : -0.04) + Math.sin(t * 1.3 + i) * 0.015;
      ctx.save(); ctx.translate(xs[i], 16 + bob + (i === 2 || i === 4 ? 6 : 0)); ctx.rotate(rot);
      ctx.font = '700 ' + sz[i] + 'px ' + FONT_BRUSH;
      ctx.fillStyle = 'rgba(160,50,20,0.55)'; ctx.fillText(chars[i], 6, 6);           // 朱のかすれ影
      ctx.strokeStyle = '#fffaf0'; ctx.lineWidth = 10; ctx.strokeText(chars[i], 0, 0);
      ctx.fillStyle = i < 2 ? '#3a2414' : SUMI; ctx.fillText(chars[i], 0, 0);
      ctx.restore();
    }
    // 「ミ」の点を珈琲豆に
    drawBean(ctx, -262, -70 + Math.sin(t * 2) * 3, 26, -0.6, 0.75);
    seal(ctx, 312, -50, 48, '柳', 0.06);
    // 副題
    ctx.font = '700 26px ' + FONT_SANS; ctx.fillStyle = '#5a3a22';
    ctx.fillText('〜 一柳の 手挽き珈琲 七日間 〜', 0, 88);
    ctx.restore();
  }
  // 木のカウンター（タイトル・エンディング用の簡易版）
  function miniCounter(ctx, x0, x1, y) {
    ctx.fillStyle = '#5e3a1e'; ctx.fillRect(x0, y + 18, x1 - x0, H - y);
    ctx.strokeStyle = 'rgba(30,15,5,0.45)'; ctx.lineWidth = 2;
    for (var x = x0 + 40; x < x1; x += 64) line(ctx, x, y + 22, x, H);
    var g = ctx.createLinearGradient(0, y, 0, y + 24); g.addColorStop(0, '#b07a44'); g.addColorStop(1, '#7a4a24');
    ctx.beginPath(); ctx.rect(x0 - 6, y - 4, x1 - x0 + 12, 24); inkFill(ctx, g, 3);
    ctx.strokeStyle = 'rgba(255,230,180,0.35)'; ctx.lineWidth = 2; line(ctx, x0, y, x1, y);
    ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 3; line(ctx, x0, y + 64, x1, y + 64);
  }

  var TA = { last: -1, pour: 0, crank: 0, rhythm: 0, heat: 0 };
  function drawTitle(ctx, t) {
    t = num(t, 0);
    ctx.save();
    drawBackground(ctx, t, { dayPhase: 0.14, day: 1, dark: 0 });
    // 文字とボタンが読めるよう、少し暖色で沈める
    var vg = ctx.createRadialGradient(640, 330, 120, 640, 360, 760);
    vg.addColorStop(0, 'rgba(60,30,12,0.12)'); vg.addColorStop(1, 'rgba(40,18,6,0.62)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    // 柳の枝（左上から垂れる）
    drawWillow(ctx, -20, -10, 300, 6, t, 3, 1);
    drawWillow(ctx, W - 140, -14, 170, 3, t + 2, 11, -1);
    // 一柳とミル（右）
    var ang = t * 2.6, s = { crankAngle: ang, crankSpeed: 2.6, cranking: true, rhythm: 0.85, heat: 0, beansInHopper: 0.75, groundsInDrawer: 0.25 + 0.2 * Math.sin(t * 0.3), grindSetting: 0.4, grams: 18 + Math.floor(t) % 3, expression: 'normal', roast: 0.65 };
    stepAnim(TA, t, s);
    var k = 0.92, tx = 870 - 440 * k, ty = 664 - ST.counterTop * k;
    ctx.save(); ctx.translate(tx, ty); ctx.scale(k, k);
    drawStationScene(ctx, t, s, TA);
    ctx.restore();
    miniCounter(ctx, 850, W + 10, 664);
    drawCup(ctx, 1206, 662, 1.0, 'latte', 1, t);
    // 常連（左）
    drawCustomer(ctx, t, { x: 150, y: 716, scale: 1.0, kind: 'teppei', mood: 0.95, state: 'wait', dark: 0 });
    drawCustomer(ctx, t, { x: 330, y: 718, scale: 0.85, kind: 'cat', mood: 0.9, state: 'wait', dark: 0 });
    // 香り
    ctx.globalAlpha = 0.8; drawAroma(ctx, 1206, 616, t, 0.9); ctx.globalAlpha = 1;
    // 題字
    drawLogo(ctx, 640, 176, t, 1);
    for (var i = 0; i < 6; i++) { var q = (t * 0.35 + i / 6) % 1; ctx.globalAlpha = Math.sin(q * PI); drawSparkle(ctx, 330 + hash(i * 3.1) * 620, 90 + hash(i * 5.3) * 200 - q * 30, t, 7 + hash(i) * 6); }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // ---- エンディング: 夜の店で乾杯
  var EA = { last: -1 };
  function bunting(ctx, x0, x1, y, sag, t, n) {
    var cols = [P.shu, '#f2c24a', P.yanagi, '#fbf3e0', P.ai], i;
    ctx.strokeStyle = '#3a2414'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.quadraticCurveTo((x0 + x1) / 2, y + sag * 2, x1, y); ctx.stroke();
    for (i = 0; i < n; i++) {
      var q = (i + 0.5) / n, x = lerp(x0, x1, q), yy = y + sag * 4 * q * (1 - q), sw = Math.sin(t * 2.4 + i) * 0.08;
      ctx.save(); ctx.translate(x, yy); ctx.rotate(sw);
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(13, 0); ctx.lineTo(0, 28); ctx.closePath(); inkFill(ctx, cols[i % cols.length], 2);
      ctx.restore();
    }
  }
  function confetti(ctx, t, n) {
    var cols = [P.shu, '#f2c24a', '#7fa84e', '#fbf3e0', '#6a8ad8', '#e8889a'];
    for (var i = 0; i < n; i++) {
      var sp = 40 + hash(i * 1.3) * 50, y = ((t * sp + hash(i * 2.7) * H) % (H + 40)) - 20, x = hash(i * 4.1) * W + Math.sin(t * 1.5 + i) * 18;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * (1 + hash(i)) * 3 + i);
      ctx.scale(1, Math.abs(Math.sin(t * 4 + i)) * 0.8 + 0.2);
      ctx.fillStyle = cols[i % cols.length]; ctx.fillRect(-5, -3, 10, 6);
      ctx.restore();
    }
  }
  function drawEnding(ctx, t) {
    t = num(t, 0);
    ctx.save();
    drawBackground(ctx, t, { dayPhase: 1.22, day: 7, dark: 0 });
    // 夜のあたたかい灯り
    ctx.globalCompositeOperation = 'lighter';
    lampGlow(ctx, 160, 420, 360, 0.5, '#ffb050'); lampGlow(ctx, 1120, 380, 360, 0.5, '#ffb050');
    ctx.globalCompositeOperation = 'source-over';
    bunting(ctx, -10, 650, 8, 14, t, 13); bunting(ctx, 630, W + 10, 8, 14, t + 1, 13);
    // 右: カウンターの一柳（左手でカップを掲げて乾杯、右手はピース）
    var bx = 1112, by = 612, raise = Math.sin(t * 2.2) * 6;
    var p = ichiPose({ t: t, x: bx, y: by, crankK: 0, rhythm: 0.7, heat: 0, expr: 'happy', lookL: -0.12,
      handA: { x: bx - 128, y: by - 296 + raise }, gripA: 'fist', sideA: -1,
      handB: { x: bx + 96, y: by - 236 }, gripB: 'peace', sideB: 1, hum: false });
    p.wink = (t % 2.2) < 0.4;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'lighter'; lampGlow(ctx, p.head.x, p.head.y + 60, 220, 0.5, '#ffd060'); ctx.globalCompositeOperation = 'source-over';
    drawIchiBody(ctx, p, by - 10);
    drawIchiArm(ctx, p, 'B');
    var jA = drawIchiArm(ctx, p, 'A');
    if (jA) drawCup(ctx, jA.hx + 4, jA.hy + 2, 0.8, 'latte', 1, t);
    ctx.restore();
    miniCounter(ctx, 960, W + 10, by - 8);
    drawCup(ctx, 1010, by - 8, 0.95, 'turkish', 0.6, t);
    // 提灯おばけ（右上をふわふわ）、たぬき（カウンター前）
    drawCustomer(ctx, t, { x: 1220 + Math.sin(t * 0.8) * 14, y: 330, scale: 0.6, kind: 'chochin', mood: 1, state: 'happy', dark: 0 });
    drawCustomer(ctx, t, { x: 1040, y: 722, scale: 0.72, kind: 'tanuki', mood: 1, state: 'happy', dir: -1, dark: 0 });
    // 左: 常連たち
    drawCustomer(ctx, t, { x: 64, y: 704, scale: 0.86, kind: 'granny', mood: 1, state: 'wait', dark: 0 });
    drawCustomer(ctx, t, { x: 206, y: 714, scale: 1.0, kind: 'teppei', mood: 1, state: 'happy', pose: 'cheers', brew: 'press', dark: 0 });
    drawCustomer(ctx, t, { x: 300, y: 722, scale: 0.7, kind: 'cat', mood: 1, state: 'happy', dark: 0 });
    // 乾杯の光（カップのあいだ）
    for (var i = 0; i < 8; i++) { var q = (t * 0.5 + i / 8) % 1; ctx.globalAlpha = Math.sin(q * PI); drawSparkle(ctx, 640 + Math.cos(i * 0.8 + t * 0.3) * (520 + q * 40), 250 + Math.sin(i * 1.3) * 120 - q * 40, t, 8 + hash(i) * 6); }
    ctx.globalAlpha = 1;
    confetti(ctx, t, 46);
    ctx.restore();
  }

  // ================================================================ 公開
  var CUSTOMER_KINDS_SAFE = (typeof CUSTOMER_KINDS !== 'undefined') ? CUSTOMER_KINDS : [];
  var MiruArt = {
    version: '2.0',
    PALETTE: P,
    FONT_BRUSH: FONT_BRUSH, FONT_SANS: FONT_SANS,
    CUSTOMER_KINDS: CUSTOMER_KINDS_SAFE,
    init: function () { if (typeof document === 'undefined') return; for (var i = 0; i <= 10; i++) { beanSprite(i / 10); } },
    stationGeometry: stationGeometry,
    drawBackground: drawBackground,
    setBackgroundRate: setBackgroundRate,   // 背景を描き直す回数/秒（0 = 毎フレーム）。既定 30
    drawStation: drawStation,
    drawBrew: drawBrew,                     // v2: 「淹れる」フェーズの作業台
    brewGeometry: brewGeometry,
    drawCustomer: typeof drawCustomer === 'function' ? drawCustomer : function () {},
    drawBean: drawBean, drawStone: drawStone, drawCup: drawCup, drawAroma: drawAroma, drawSparkle: drawSparkle,
    drawTitle: typeof drawTitle === 'function' ? drawTitle : function () {},
    drawEnding: typeof drawEnding === 'function' ? drawEnding : function () {}
  };
  window.MiruArt = MiruArt;
})();
