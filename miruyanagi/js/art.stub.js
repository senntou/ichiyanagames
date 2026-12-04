// ミルやなぎ — 仮の絵（art.js が無いときだけ index.html が読む）。同じ API を図形で実装。
(function (root) {
  'use strict';
  var TAU = Math.PI * 2;
  var P = {
    ink: '#3a2418', cream: '#f6ecd6', wood: '#8a5a38', woodDark: '#5a3a24', bean: '#4a2a18',
    paper: '#fbf3df', red: '#c8452e', green: '#5c9a4a', gold: '#e8b341', wall: '#d9b98a',
    shadow: 'rgba(30,15,5,0.35)', skin: '#f2cfa6', night: '#1a1422'
  };

  var KINDS = [
    { id: 'salaryman', name: '会社員' }, { id: 'student', name: '学生' }, { id: 'granny', name: 'おばあちゃん' },
    { id: 'teppei', name: '哲平' }, { id: 'cat', name: '猫' }, { id: 'kid', name: '子ども' },
    { id: 'artist', name: '画家' }, { id: 'chef', name: '料理人' }
  ];
  var KCOL = { salaryman: '#5a6a8a', student: '#4a8a6a', granny: '#a86a9a', teppei: '#d28a3a', cat: '#c0a070', kid: '#e07a7a', artist: '#7a5aa0', chef: '#e8e8e8' };

  function geom() {
    return {
      crankPivot: { x: 640, y: 215 }, crankRadius: 92, knobRadius: 20,
      dial: { x: 640, y: 395, r: 36 },
      hopper: { x: 580, y: 250, w: 120, h: 100 },
      drawer: { x: 585, y: 440, w: 110, h: 80 },
      beanBag: { x: 790, y: 380, w: 100, h: 140 },
      scale: { x: 440, y: 520, w: 130, h: 90 }
    };
  }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function drawBackground(ctx, t, o) {
    o = o || {};
    var ph = o.dayPhase || 0, dark = o.dark || 0;
    ctx.save();
    var g = ctx.createLinearGradient(0, 0, 0, 720);
    var r = Math.round(240 - ph * 40), gg = Math.round(215 - ph * 70), b = Math.round(170 - ph * 70);
    g.addColorStop(0, 'rgb(' + r + ',' + gg + ',' + b + ')'); g.addColorStop(1, '#a8764a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; rr(ctx, 90, 60, 160, 200, 6); ctx.fill();   // 窓
    ctx.fillStyle = P.woodDark; ctx.fillRect(0, 610, 1280, 110);                           // カウンター
    ctx.fillStyle = P.wood; ctx.fillRect(0, 600, 1280, 18);
    ctx.fillStyle = P.shadow; ctx.fillRect(1000, 100, 220, 8);
    for (var i = 0; i < 4; i++) { ctx.fillStyle = P.woodDark; ctx.fillRect(1000, 108 + i * 70, 220, 8); ctx.fillStyle = P.cream; ctx.fillRect(1020 + i * 30, 70 + i * 70, 24, 36); }
    if (dark > 0) { ctx.fillStyle = 'rgba(8,6,20,' + (0.78 * dark) + ')'; ctx.fillRect(0, 0, 1280, 720); }
    ctx.restore();
  }

  var FACE = { normal: '・ ・', focus: '- -', happy: '^ ^', sad: 'T T', surprised: 'o o', sweat: '> <', proud: '^ ^', sleepy: '- -' };

  function drawStation(ctx, t, s) {
    var G = geom(), cp = G.crankPivot, i;
    ctx.save();
    // 一柳（胴・頭）
    ctx.fillStyle = '#365c8a'; rr(ctx, 520, 300, 190, 320, 30); ctx.fill();
    ctx.fillStyle = P.skin; ctx.beginPath(); ctx.arc(500, 180, 48, 0, TAU); ctx.fill();
    ctx.fillStyle = P.ink; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(FACE[s.expression] || FACE.normal, 500, 188);
    ctx.fillStyle = P.ink; ctx.fillRect(458, 130, 84, 16);
    // ミル本体
    ctx.fillStyle = P.wood; rr(ctx, 560, 240, 160, 300, 14); ctx.fill();
    ctx.fillStyle = P.woodDark; rr(ctx, G.drawer.x, G.drawer.y, G.drawer.w, G.drawer.h, 6); ctx.fill();
    ctx.fillStyle = '#d6b88a'; var gh = G.drawer.h * 0.9 * s.groundsInDrawer; ctx.fillRect(G.drawer.x + 6, G.drawer.y + G.drawer.h - 6 - gh, G.drawer.w - 12, gh);
    // ホッパー
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; rr(ctx, G.hopper.x, G.hopper.y, G.hopper.w, G.hopper.h, 8); ctx.fill();
    ctx.fillStyle = P.bean; var bh = (G.hopper.h - 10) * s.beansInHopper; rr(ctx, G.hopper.x + 5, G.hopper.y + G.hopper.h - 5 - bh, G.hopper.w - 10, bh, 6); ctx.fill();
    // ダイヤル
    var d = G.dial; ctx.fillStyle = '#d8c8a8'; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, TAU); ctx.fill();
    var da = (-225 + 270 * s.grindSetting) * Math.PI / 180;
    ctx.strokeStyle = P.ink; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + Math.cos(da) * d.r * 0.85, d.y + Math.sin(da) * d.r * 0.85); ctx.stroke();
    // ハンドル
    var ka = s.crankAngle, kx = cp.x + Math.cos(ka) * G.crankRadius, ky = cp.y + Math.sin(ka) * G.crankRadius;
    ctx.fillStyle = P.woodDark; ctx.beginPath(); ctx.arc(cp.x, cp.y, 14, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#b0b0b8'; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cp.x, cp.y); ctx.lineTo(kx, ky); ctx.stroke();
    var glow = s.rhythm || 0;
    ctx.fillStyle = s.heat > 0.7 ? P.red : (glow > 0.3 ? P.gold : P.woodDark); ctx.beginPath(); ctx.arc(kx, ky, G.knobRadius, 0, TAU); ctx.fill();
    // 腕
    ctx.strokeStyle = '#365c8a'; ctx.lineWidth = 22; ctx.beginPath(); ctx.moveTo(545, 330); ctx.quadraticCurveTo(kx - 60, ky + 80, kx, ky); ctx.stroke();
    // 豆袋
    var b = G.beanBag; ctx.fillStyle = '#b08850'; rr(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
    ctx.fillStyle = P.ink; ctx.font = 'bold 26px sans-serif'; ctx.fillText('豆', b.x + b.w / 2, b.y + b.h / 2 + 8);
    if (s.pouring) { ctx.fillStyle = P.bean; for (i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(b.x - 6 - i * 14, b.y + 10 + i * 12 + Math.sin(t * 20 + i) * 3, 5, 0, TAU); ctx.fill(); } }
    // はかり
    var sc = G.scale; ctx.fillStyle = '#9a9aa4'; rr(ctx, sc.x, sc.y, sc.w, sc.h, 10); ctx.fill();
    ctx.fillStyle = '#1a2a1a'; rr(ctx, sc.x + 12, sc.y + 14, sc.w - 24, 34, 4); ctx.fill();
    ctx.fillStyle = '#7fe08a'; ctx.font = 'bold 22px monospace'; ctx.fillText(s.grams.toFixed(1) + 'g', sc.x + sc.w / 2, sc.y + 39);
    ctx.restore();
  }


  // ---- v2: 淹れる工程（仮）。状態が読めるよう、水位・泡・プランジャーなどを四角と丸で描く ----
  var BG = {
    drip: { focus: { x: 660, y: 400, r: 110 }, out: { x: 660, y: 520 } },
    press: { focus: { x: 660, y: 400, r: 110 }, out: { x: 660, y: 520 } },
    cold: { focus: { x: 660, y: 400, r: 110 }, out: { x: 660, y: 520 } },
    espresso: { focus: { x: 660, y: 400, r: 110 }, out: { x: 660, y: 520 } },
    latte: { focus: { x: 660, y: 400, r: 110 }, out: { x: 660, y: 520 } },
    turkish: { focus: { x: 660, y: 400, r: 110 }, out: { x: 660, y: 520 } }
  };
  function brewGeometry(brew) {
    var g = BG[brew] || BG.drip;
    return { focus: { x: g.focus.x, y: g.focus.y, r: g.focus.r }, out: { x: g.out.x, y: g.out.y }, levels: { target: { x: 760, y0: 330, y1: 500 } } };
  }
  function vbar(ctx, x, y, w, h, f, col) {   // 縦の水位計（下が 0）
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = col; var hh = h * Math.max(0, Math.min(1.3, f)); ctx.fillRect(x, y + h - hh, w, hh);
    ctx.strokeStyle = P.ink; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
  }
  function drawBrew(ctx, t, s) {
    var ty = s.brew, k, i;
    ctx.save();
    // 一柳
    ctx.fillStyle = '#365c8a'; rr(ctx, 520, 300, 190, 320, 30); ctx.fill();
    ctx.fillStyle = P.skin; ctx.beginPath(); ctx.arc(500, 180, 48, 0, TAU); ctx.fill();
    ctx.fillStyle = P.ink; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(FACE[s.expression] || FACE.normal, 500, 188);
    ctx.fillStyle = P.ink; ctx.fillRect(458, 130, 84, 16);
    // 台
    ctx.fillStyle = P.wood; rr(ctx, 560, 520, 300, 30, 8); ctx.fill();
    ctx.fillStyle = P.ink; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(ty + ' / ' + s.step + (s.active ? ' *' : ''), 575, 575);
    var cx = 700, base = 515;
    if (ty === 'drip') {
      // ケトル（傾く）
      ctx.save(); ctx.translate(590, 300); ctx.rotate(-0.5 * (s.kettleTilt || 0)); ctx.fillStyle = '#9a9aa4'; rr(ctx, -40, -30, 80, 60, 10); ctx.fill();
      ctx.fillStyle = '#7a7a84'; ctx.fillRect(36, -10, 34, 10); ctx.restore();
      if (s.kettleTilt > 0.1) { ctx.strokeStyle = 'rgba(90,150,220,0.8)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(660, 330); ctx.lineTo(680, 400); ctx.stroke(); }
      // ドリッパー + 湯面 + 粉
      ctx.fillStyle = '#d8c8a8'; ctx.beginPath(); ctx.moveTo(620, 380); ctx.lineTo(740, 380); ctx.lineTo(700, 450); ctx.lineTo(660, 450); ctx.closePath(); ctx.fill();
      ctx.fillStyle = s.over ? 'rgba(220,90,60,0.8)' : 'rgba(110,70,40,0.85)'; var bh = 64 * (s.bed || 0); ctx.fillRect(650 - (s.bloom || 0) * 6, 448 - bh, 60 + (s.bloom || 0) * 12, bh);
      ctx.fillStyle = '#b89a6a'; ctx.beginPath(); ctx.arc(680, 448 - 4, 14 + (s.bloom || 0) * 10, Math.PI, TAU); ctx.fill();
      vbar(ctx, 650, 452, 60, 62, s.server || 0, '#4a2a18');
      ctx.strokeStyle = P.red; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(644, 452); ctx.lineTo(716, 452); ctx.stroke();
    } else if (ty === 'press' || ty === 'cold') {
      var col = 'rgb(' + Math.round(150 - 90 * (s.steep || 0)) + ',' + Math.round(110 - 70 * (s.steep || 0)) + ',' + Math.round(70 - 30 * (s.steep || 0)) + ')';
      vbar(ctx, 640, 340, 90, 170, (s.water || 0) / 1.25 * 1.0, ty === 'cold' ? 'rgba(120,80,50,0.9)' : col);
      ctx.strokeStyle = P.red; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(634, 340 + 170 * (1 - 1 / 1.25)); ctx.lineTo(736, 340 + 170 * (1 - 1 / 1.25)); ctx.stroke();
      var py = ty === 'press' ? 300 + (s.plunger || 0) * 120 : 480 - (s.plunger || 0) * 150;
      ctx.fillStyle = '#9a9aa4'; ctx.fillRect(680, py - 70, 10, 70); ctx.fillRect(650, py, 70, 10);
      if (s.splash) { ctx.fillStyle = col; for (i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(640 + i * 20, 320 - (i % 3) * 14, 6, 0, TAU); ctx.fill(); } }
    } else if (ty === 'espresso' || ty === 'latte') {
      ctx.fillStyle = '#9a9aa4'; rr(ctx, 620, 330, 110, 70, 10); ctx.fill();                   // マシン
      var ty0 = 300 + (s.tamp || 0) * 40; ctx.fillStyle = '#5a5a64'; ctx.fillRect(668, ty0 - 60, 14, 60); ctx.fillRect(650, ty0, 50, 12);   // タンパー
      if (s.flowing) { ctx.strokeStyle = '#4a2a18'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(675, 400); ctx.lineTo(675, 470); ctx.stroke(); }
      vbar(ctx, 650, 460, 50, 52, (s.shot || 0) / 1.3 * 1.3, '#3a1a0c');
      if (ty === 'latte') {
        var mh = 90, mt = s.milkTemp || 0; ctx.fillStyle = '#fff'; rr(ctx, 770, 400, 60, mh, 8); ctx.fill();
        ctx.fillStyle = 'rgba(255,200,170,' + (0.3 + 0.7 * mt) + ')'; ctx.fillRect(774, 490 - (mh - 8) * (0.2 + 0.8 * mt), 52, (mh - 8) * (0.2 + 0.8 * mt));
        if (s.steaming) { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 4; for (i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(785 + i * 16, 395); ctx.lineTo(785 + i * 16 + Math.sin(t * 8 + i) * 6, 360); ctx.stroke(); } }
      }
    } else if (ty === 'turkish') {
      ctx.fillStyle = '#c8862a'; ctx.beginPath(); ctx.moveTo(640, 440); ctx.lineTo(720, 440); ctx.lineTo(704, 380); ctx.lineTo(656, 380); ctx.closePath(); ctx.fill();   // イブリク
      var fh = 60 * (s.foam || 0); ctx.fillStyle = (s.foam || 0) > 1 ? '#e05a3a' : '#e8d4a8'; ctx.fillRect(654, 380 - fh, 52, fh);
      ctx.fillStyle = s.heating ? '#e8601c' : '#555'; ctx.fillRect(630, 450, 100, 14);
      for (k = 0; k < 3; k++) { ctx.fillStyle = k < (s.round || 0) ? P.gold : 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.arc(640 + k * 30, 500, 8, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
  }

  function drawCustomer(ctx, t, c) {
    var sc = c.scale || 1, bob = c.state === 'enter' || c.state === 'leave' ? Math.abs(Math.sin(t * 9)) * 6 : 0;
    ctx.save(); ctx.translate(c.x, c.y - bob * sc); ctx.scale(sc, sc);
    ctx.fillStyle = P.shadow; ctx.beginPath(); ctx.ellipse(0, 0, 60, 12, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = KCOL[c.kind] || '#888'; rr(ctx, -50, -230, 100, 230, 30); ctx.fill();
    ctx.fillStyle = P.skin; ctx.beginPath(); ctx.arc(0, -270, 46, 0, TAU); ctx.fill();
    var m = c.mood == null ? 0.5 : c.mood, face = m > 0.66 ? '^ ^' : m > 0.33 ? '・ ・' : '> <';
    if (c.state === 'angry') face = '#> <'; if (c.state === 'happy') face = '^ ^';
    ctx.fillStyle = P.ink; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(face, 0, -262);
    ctx.font = '16px sans-serif'; ctx.fillText(c.kind, 0, -120);
    ctx.restore();
  }

  function drawBean(ctx, x, y, size, rot, roast) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0);
    var k = roast == null ? 0.6 : roast; ctx.fillStyle = 'rgb(' + Math.round(110 - 60 * k) + ',' + Math.round(70 - 40 * k) + ',' + Math.round(40 - 20 * k) + ')';
    ctx.beginPath(); ctx.ellipse(0, 0, size, size * 0.65, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = Math.max(1, size * 0.15); ctx.beginPath(); ctx.moveTo(-size * 0.8, 0); ctx.quadraticCurveTo(0, size * 0.25, size * 0.8, 0); ctx.stroke();
    ctx.restore();
  }
  function drawStone(ctx, x, y, size, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0);
    ctx.fillStyle = '#9a9a9a'; ctx.beginPath();
    for (var i = 0; i < 6; i++) { var a = i / 6 * TAU, r = size * (i % 2 ? 0.8 : 1); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#555'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  }
  function drawCup(ctx, x, y, scale, brew, fill, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-34, -50); ctx.lineTo(34, -50); ctx.lineTo(24, 0); ctx.lineTo(-24, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = brew === 'latte' ? '#c8a078' : brew === 'cold' ? '#3a2a20' : '#4a2a18';
    var f = fill == null ? 1 : fill; ctx.fillRect(-30 + 4 * (1 - f), -46 + 40 * (1 - f), 60 - 8 * (1 - f), 40 * f);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(38, -30, 12, -1.5, 1.5); ctx.stroke();
    ctx.restore();
    if (brew !== 'cold' && f > 0.5) drawAroma(ctx, x, y - 60 * scale, t, 0.6);
  }
  function drawAroma(ctx, x, y, t, k) {
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * Math.min(1, k)) + ')'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (var i = -1; i <= 1; i++) { ctx.beginPath(); for (var j = 0; j < 20; j++) { var yy = y - j * 3, xx = x + i * 14 + Math.sin(t * 3 + j * 0.4 + i) * 6; if (j) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); } ctx.stroke(); }
    ctx.restore();
  }
  function drawSparkle(ctx, x, y, t, size) {
    var s = size * (0.7 + 0.3 * Math.sin(t * 12 + x)); ctx.save(); ctx.translate(x, y); ctx.rotate(t);
    ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); for (var i = 0; i < 8; i++) { var r = i % 2 ? s * 0.3 : s; ctx.lineTo(Math.cos(i * Math.PI / 4) * r, Math.sin(i * Math.PI / 4) * r); } ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function drawTitle(ctx, t) {
    drawBackground(ctx, t, { dayPhase: 0.1, day: 1, dark: 0 });
    ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = P.ink; ctx.font = 'bold 120px sans-serif'; ctx.fillText('ミルやなぎ', 640, 300);
    drawBean(ctx, 640, 420, 40, t, 0.6); ctx.restore();
  }
  function drawEnding(ctx, t) {
    drawBackground(ctx, t, { dayPhase: 0.8, day: 7, dark: 0 });
    drawSparkle(ctx, 640, 200, t, 50); drawCup(ctx, 640, 420, 2, 'drip', 1, t);
  }

  root.MiruArt = {
    isStub: true, PALETTE: P, CUSTOMER_KINDS: KINDS, init: function () {}, stationGeometry: geom,
    drawBackground: drawBackground, drawStation: drawStation, drawCustomer: drawCustomer, drawBean: drawBean,
    drawBrew: drawBrew, brewGeometry: brewGeometry, drawStone: drawStone, drawCup: drawCup, drawAroma: drawAroma, drawSparkle: drawSparkle, drawTitle: drawTitle, drawEnding: drawEnding
  };
})(window);
