// ミルやなぎ — 音（WebAudio 合成のみ。音声ファイルなし）
(function (root) {
  'use strict';

  var ctx = null, ok = false;
  var master, dry, wet, musicBus, duck, noiseBuf;
  var muted = false, hidden = false, paused = false;
  var musicWanted = false, musicOn = false, timer = null;
  var rhythm = 0;

  // 連続音（毎フレーム game から値が来る）
  var grindNode = null, pourNode = null, sizzleNode = null, waterNode = null, steamNode = null, pushNode = null;
  var grindWant = { spd: 0, heat: 0, fine: 0.5, on: false };
  var pourWant = 0;
  var sizzleWant = false;
  var brewWant = { pour: 0, bubble: 0, steam: 0, drip: 0, push: 0, foam: 0 };   // 淹れる工程の連続音（0..1）

  var errors = [];
  var TEMPO = 112, SPB = 60 / TEMPO, MUSIC_LEVEL = 0.34;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function mf(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  // ───────── 初期化 ─────────
  function build() {
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    var sr = ctx.sampleRate, i, c;
    noiseBuf = ctx.createBuffer(1, Math.floor(sr * 2), sr);
    var nd = noiseBuf.getChannelData(0);
    for (i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    var lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    var out = ctx.createGain(); out.gain.value = 0.85;
    master.connect(comp); comp.connect(lim); lim.connect(out); out.connect(ctx.destination);

    var rev = ctx.createConvolver();
    var n = Math.floor(sr * 1.5), ir = ctx.createBuffer(2, n, sr);
    for (c = 0; c < 2; c++) {
      var d = ir.getChannelData(c), lp = 0;
      for (i = 0; i < n; i++) {
        var k = 1 - i / n;
        lp += ((Math.random() * 2 - 1) - lp) * (0.25 + 0.6 * k);
        d[i] = lp * Math.pow(k, 2.6) * (i < 200 ? i / 200 : 1);
      }
    }
    rev.buffer = ir;
    var revRet = ctx.createGain(); revRet.gain.value = 0.45;
    rev.connect(revRet); revRet.connect(master);

    dry = ctx.createGain(); dry.connect(master);
    wet = ctx.createGain(); wet.connect(master);
    var ws = ctx.createGain(); ws.gain.value = 0.5; wet.connect(ws); ws.connect(rev);

    musicBus = ctx.createGain(); musicBus.gain.value = 0;
    duck = ctx.createGain();
    musicBus.connect(duck); duck.connect(master);
    var mr = ctx.createGain(); mr.gain.value = 0.35; duck.connect(mr); mr.connect(rev);

    buildContinuous();
    return true;
  }

  function loopNoise() {
    var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(0, Math.random()); return s;
  }

  // ゴリゴリ（挽く）・豆を注ぐ・焦げるジリジリ。常時回しておき、ゲインだけ動かす
  function buildContinuous() {
    // 挽く: 帯域ノイズ + 回転に同期した粒立ち LFO + 低い唸り
    var src = loopNoise(), bp = ctx.createBiquadFilter(), bp2 = ctx.createBiquadFilter(), g = ctx.createGain(), crunch = ctx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.2;
    bp2.type = 'highpass'; bp2.frequency.value = 220;
    g.gain.value = 0; crunch.gain.value = 0.55;
    src.connect(bp); bp.connect(bp2); bp2.connect(crunch); crunch.connect(g); g.connect(dry);
    var lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.type = 'sawtooth'; lfo.frequency.value = 6; lg.gain.value = 0.45;
    lfo.connect(lg); lg.connect(crunch.gain); lfo.start();
    var rum = ctx.createOscillator(), rg = ctx.createGain(), rf = ctx.createBiquadFilter();
    rum.type = 'sawtooth'; rum.frequency.value = 70; rf.type = 'lowpass'; rf.frequency.value = 260; rg.gain.value = 0;
    rum.connect(rf); rf.connect(rg); rg.connect(dry); rum.start();
    grindNode = { g: g, bp: bp, lfo: lfo, rg: rg, rum: rum, crunch: crunch };

    // 豆を注ぐ: 明るいザーッ
    var ps = loopNoise(), pf = ctx.createBiquadFilter(), pg = ctx.createGain(), pf2 = ctx.createBiquadFilter();
    pf.type = 'bandpass'; pf.frequency.value = 2600; pf.Q.value = 0.7;
    pf2.type = 'highpass'; pf2.frequency.value = 1200;
    pg.gain.value = 0;
    ps.connect(pf); pf.connect(pf2); pf2.connect(pg); pg.connect(dry);
    pourNode = { g: pg, f: pf };

    // 熱: ジリジリ
    var ss = loopNoise(), sf = ctx.createBiquadFilter(), sg = ctx.createGain();
    sf.type = 'highpass'; sf.frequency.value = 4500; sg.gain.value = 0;
    var sl = ctx.createOscillator(), slg = ctx.createGain();
    sl.type = 'square'; sl.frequency.value = 23; slg.gain.value = 0.04; sl.connect(slg); slg.connect(sg.gain); sl.start();
    ss.connect(sf); sf.connect(sg); sg.connect(dry);
    sizzleNode = { g: sg };

    // 淹れる: 湯を注ぐ（ざーっ + 低めのとくとく）。注ぐ・ショットの流れ
    var ws = loopNoise(), wb = ctx.createBiquadFilter(), wb2 = ctx.createBiquadFilter(), wg = ctx.createGain();
    wb.type = 'bandpass'; wb.frequency.value = 1500; wb.Q.value = 0.8;
    wb2.type = 'lowpass'; wb2.frequency.value = 3800; wg.gain.value = 0;
    ws.connect(wb); wb.connect(wb2); wb2.connect(wg); wg.connect(dry);
    waterNode = { g: wg, f: wb };
    // スチームのシュー（高域ノイズ）
    var ts = loopNoise(), tf = ctx.createBiquadFilter(), tf2 = ctx.createBiquadFilter(), tg = ctx.createGain();
    tf.type = 'highpass'; tf.frequency.value = 3200; tf2.type = 'bandpass'; tf2.frequency.value = 5200; tf2.Q.value = 0.5; tg.gain.value = 0;
    ts.connect(tf); tf.connect(tf2); tf2.connect(tg); tg.connect(dry);
    steamNode = { g: tg };
    // プランジャーを押す・袋を引くゴーッという低い摩擦
    var us = loopNoise(), uf = ctx.createBiquadFilter(), ug = ctx.createGain();
    uf.type = 'lowpass'; uf.frequency.value = 380; ug.gain.value = 0;
    us.connect(uf); uf.connect(ug); ug.connect(dry);
    pushNode = { g: ug, f: uf };
  }

  function init() {
    try {
      if (!ctx) { ok = build(); if (!ok) return; }
      if (ctx.state !== 'running' && !hidden && !paused && ctx.resume) {
        var p = ctx.resume();
        if (p && p.then) p.then(onRunning, function () {});
      }
      onRunning();
    } catch (e) { ok = false; }
  }
  function onRunning() { if (ok && !timer) timer = setInterval(tick, 30); if (ok && musicWanted && !musicOn && ctx.state === 'running') beginMusic(); }
  function ready() { return ok && ctx && ctx.state === 'running'; }

  // ───────── 部品 ─────────
  function envGain(t, a, h, d, g) {
    var n = ctx.createGain(), p = n.gain;
    p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(g, t + a);
    if (h > 0) p.setValueAtTime(g, t + a + h);
    p.exponentialRampToValueAtTime(0.0001, t + a + h + d);
    return n;
  }
  function tone(o) {
    var t = o.t, a = o.a || 0.002, h = o.h || 0, d = o.d || 0.2;
    var osc = ctx.createOscillator(), g = envGain(t, a, h, d, o.g);
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.gl || (a + h + d)));
    osc.connect(g); g.connect(o.dest || dry);
    osc.start(t); osc.stop(t + a + h + d + 0.03);
    osc.onended = function () { try { g.disconnect(); } catch (e) {} };
  }
  function noise(o) {
    var t = o.t, a = o.a || 0.002, h = o.h || 0, d = o.d || 0.1;
    var src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = envGain(t, a, h, d, o.g);
    src.buffer = noiseBuf; src.loop = true;
    fl.type = o.type || 'bandpass';
    fl.frequency.setValueAtTime(o.f, t);
    if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + (o.gl || (a + h + d)));
    fl.Q.value = o.q || 0.8;
    src.connect(fl); fl.connect(g); g.connect(o.dest || dry);
    src.start(t, Math.random() * 1.5); src.stop(t + a + h + d + 0.03);
    src.onended = function () { try { g.disconnect(); } catch (e) {} };
  }
  // 鐘・ベル系（非整数倍音）
  function bell(t, f, g, d, dest) {
    var parts = [1, 2.76, 5.4, 8.9], vol = [1, 0.5, 0.25, 0.12];
    for (var i = 0; i < parts.length; i++) tone({ t: t, f: f * parts[i], g: g * vol[i], a: 0.002, d: d / (1 + i * 0.7), dest: dest || wet });
  }
  // エレピ風
  function epiano(t, m, g, d, dest) {
    var f = mf(m);
    tone({ t: t, f: f, type: 'sine', g: g, a: 0.006, d: d, dest: dest });
    tone({ t: t, f: f * 2, type: 'sine', g: g * 0.3, a: 0.003, d: d * 0.4, dest: dest });
    tone({ t: t, f: f * 4.01, type: 'sine', g: g * 0.07, a: 0.002, d: d * 0.15, dest: dest });
  }

  // ───────── 効果音 ─────────
  var sfx = {
    click: function (t) { tone({ t: t, f: 700, f2: 500, g: 0.12, d: 0.06, type: 'triangle' }); },
    ok: function (t) { tone({ t: t, f: 660, g: 0.12, d: 0.1, type: 'triangle' }); tone({ t: t + 0.07, f: 990, g: 0.12, d: 0.16, type: 'triangle' }); },
    bad: function (t) { tone({ t: t, f: 220, f2: 140, g: 0.18, d: 0.25, type: 'sawtooth' }); },
    dial: function (t) { tone({ t: t, f: 1800 + rnd(-100, 100), f2: 900, g: 0.07, d: 0.025, type: 'square' }); noise({ t: t, f: 3000, g: 0.05, d: 0.02, q: 2 }); },
    ping: function (t) {   // 小石をはじく
      tone({ t: t, f: 1900, f2: 2600, g: 0.2, d: 0.16, type: 'triangle', dest: wet }); noise({ t: t, f: 4000, g: 0.1, d: 0.03, q: 3 });
      tone({ t: t + 0.05, f: 1250, g: 0.08, d: 0.12, dest: wet });
    },
    stoneAppear: function (t) { tone({ t: t, f: 1100, f2: 700, g: 0.1, d: 0.06, type: 'square' }); noise({ t: t, f: 2200, g: 0.1, d: 0.05, q: 4 }); },
    gari: function (t) {   // 小石を噛んだ
      noise({ t: t, f: 500, f2: 150, g: 0.5, d: 0.28, q: 0.7 });
      for (var i = 0; i < 5; i++) noise({ t: t + i * 0.028, f: rnd(1500, 3500), g: 0.28, d: 0.03, q: 3 });
      tone({ t: t, f: 130, f2: 55, g: 0.4, d: 0.3, type: 'sawtooth' });
      tone({ t: t + 0.1, f: 300, f2: 180, g: 0.15, d: 0.2, type: 'square' });
    },
    bell: function (t) {   // ドアベル（カランコロン）
      bell(t, 1568, 0.16, 1.2); bell(t + 0.2, 1175, 0.14, 1.4);
    },
    clink: function (t) { bell(t, 2400, 0.1, 0.5); noise({ t: t, f: 5000, g: 0.06, d: 0.02, q: 4 }); },
    brew: function (t) {   // 淹れる（お湯のとくとく）
      noise({ t: t, f: 700, f2: 1400, g: 0.16, a: 0.1, h: 0.9, d: 0.4, q: 1.5, type: 'bandpass' });
      for (var i = 0; i < 6; i++) tone({ t: t + 0.2 + i * 0.16, f: rnd(500, 900), f2: rnd(900, 1500), g: 0.05, d: 0.08 });
    },
    coin: function (t) { tone({ t: t, f: 1318, g: 0.1, d: 0.06, type: 'square' }); tone({ t: t + 0.06, f: 1760, g: 0.1, d: 0.3, type: 'square' }); },
    blackout: function (t) { noise({ t: t, f: 120, g: 0.4, d: 0.3, q: 0.5 }); tone({ t: t, f: 90, f2: 30, g: 0.35, d: 0.6, type: 'sawtooth' }); },
    lights: function (t) { tone({ t: t, f: 300, f2: 1200, g: 0.12, d: 0.25, type: 'triangle' }); },
    pause: function (t) { tone({ t: t, f: 520, g: 0.1, d: 0.12, type: 'triangle' }); tone({ t: t + 0.1, f: 390, g: 0.1, d: 0.2, type: 'triangle' }); },
    start: function (t) { [523, 659, 784, 1047].forEach(function (f, i) { tone({ t: t + i * 0.09, f: f, g: 0.13, d: 0.3, type: 'triangle', dest: wet }); }); },
    heatWarn: function (t) { tone({ t: t, f: 880, g: 0.1, d: 0.08, type: 'square' }); tone({ t: t + 0.12, f: 880, g: 0.1, d: 0.08, type: 'square' }); },
    overheat: function (t) { noise({ t: t, f: 6000, f2: 1500, g: 0.3, d: 0.6, q: 0.6, type: 'highpass' }); tone({ t: t, f: 400, f2: 120, g: 0.2, d: 0.4, type: 'sawtooth' }); },
    cool: function (t) { tone({ t: t, f: 700, f2: 1400, g: 0.08, d: 0.2 }); },
    star: function (t, i) { var f = mf(72 + [0, 2, 4, 7, 12][clamp(i || 0, 0, 4)]); tone({ t: t, f: f, g: 0.14, d: 0.4, type: 'triangle', dest: wet }); tone({ t: t, f: f * 2, g: 0.05, d: 0.3, dest: wet }); },
    tick: function (t) { tone({ t: t, f: 1200, g: 0.05, d: 0.03, type: 'square' }); },
    tamp: function (t) { tone({ t: t, f: 140, f2: 60, g: 0.35, d: 0.16, type: 'sine' }); noise({ t: t, f: 400, g: 0.2, d: 0.06, q: 1 }); },   // タンプのドスッ
    splash: function (t) { noise({ t: t, f: 1800, f2: 700, g: 0.3, d: 0.3, q: 0.7 }); tone({ t: t, f: 300, f2: 120, g: 0.15, d: 0.2, type: 'triangle' }); },   // ブシャッ・あふれ
    boil: function (t) { noise({ t: t, f: 900, f2: 3000, g: 0.28, d: 0.5, q: 0.6 }); for (var i = 0; i < 7; i++) tone({ t: t + i * 0.05, f: rnd(300, 600), f2: rnd(700, 1200), g: 0.08, d: 0.07 }); }   // 吹きこぼれ
  };

  function jingle(t, stars) {
    var seq, i;
    duckMusic(1.6);
    if (stars >= 5) {          // 華やかなファンファーレ
      seq = [72, 76, 79, 84, 79, 84, 88];
      for (i = 0; i < seq.length; i++) {
        epiano(t + i * 0.1, seq[i], 0.14, 0.7, wet);
        if (i === seq.length - 1) { [72, 76, 79, 84].forEach(function (m) { epiano(t + i * 0.1 + 0.05, m, 0.1, 1.4, wet); }); }
      }
      for (i = 0; i < 6; i++) tone({ t: t + 0.5 + i * 0.07, f: rnd(3000, 5000), g: 0.04, d: 0.12, dest: wet });
    } else if (stars === 4) {
      seq = [67, 71, 74, 79]; for (i = 0; i < seq.length; i++) epiano(t + i * 0.12, seq[i], 0.13, 0.7, wet);
    } else if (stars === 3) {
      seq = [67, 72, 76]; for (i = 0; i < seq.length; i++) epiano(t + i * 0.14, seq[i], 0.12, 0.6, wet);
    } else if (stars === 2) {
      seq = [69, 66, 64]; for (i = 0; i < seq.length; i++) epiano(t + i * 0.2, seq[i], 0.11, 0.6, wet);
    } else {                    // しょんぼり
      seq = [65, 63, 61, 58]; for (i = 0; i < seq.length; i++) tone({ t: t + i * 0.22, f: mf(seq[i] - 12), g: 0.14, d: 0.4, type: 'sawtooth', dest: wet });
    }
  }
  function fanfare(t) {   // エンディング・日クリア
    duckMusic(3);
    var seq = [60, 64, 67, 72, 67, 72, 76, 79];
    for (var i = 0; i < seq.length; i++) epiano(t + i * 0.16, seq[i], 0.14, 0.9, wet);
    [60, 64, 67, 72, 76].forEach(function (m) { epiano(t + 1.4, m, 0.1, 2.2, wet); });
  }
  function duckMusic(sec) {
    if (!ready()) return;
    var t = ctx.currentTime, p = duck.gain;
    p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(0.3, t + 0.1);
    p.linearRampToValueAtTime(1, t + sec);
  }
  function play(name, a) {
    if (!ready()) return;
    try { sfx[name](ctx.currentTime + 0.005, a); } catch (e) { errors.push(name + ': ' + e.message); }
  }

  // ───────── 連続音の更新（毎フレーム呼ばれる） ─────────
  function updateContinuous() {
    var t = ctx.currentTime, w = grindWant, s = clamp(w.spd, 0, 4);
    var on = w.on && !paused;
    // 挽く: 速いほど高く・大きく。粗いほど粒立ちが粗く低い。熱いと甲高い
    var gain = on ? clamp(0.08 + s * 0.2, 0, 0.55) : 0;
    grindNode.g.gain.setTargetAtTime(gain, t, 0.05);
    grindNode.bp.frequency.setTargetAtTime(500 + s * 450 + (1 - w.fine) * -150 + w.heat * 900, t, 0.06);
    grindNode.lfo.frequency.setTargetAtTime(Math.max(1, s * 4 * (0.8 + w.fine * 0.5)), t, 0.05);
    grindNode.rg.gain.setTargetAtTime(on ? clamp(s * 0.07, 0, 0.16) : 0, t, 0.06);
    grindNode.rum.frequency.setTargetAtTime(48 + s * 24, t, 0.08);
    pourNode.g.gain.setTargetAtTime(pourWant > 0 && !paused ? clamp(0.04 + pourWant * 0.012, 0, 0.2) : 0, t, 0.04);
    pourNode.f.frequency.setTargetAtTime(2200 + pourWant * 90, t, 0.1);
    sizzleNode.g.gain.setTargetAtTime(sizzleWant && !paused ? 0.1 : 0, t, 0.08);
    var bw = brewWant, wl = Math.max(bw.pour, bw.drip * 0.55);
    waterNode.g.gain.setTargetAtTime(wl > 0 && !paused ? 0.045 + wl * 0.07 : 0, t, 0.05);
    waterNode.f.frequency.setTargetAtTime(bw.drip > bw.pour ? 2400 : 1300, t, 0.1);
    steamNode.g.gain.setTargetAtTime(bw.steam > 0 && !paused ? 0.075 : 0, t, 0.06);
    pushNode.g.gain.setTargetAtTime(bw.push > 0 && !paused ? 0.05 + bw.push * 0.12 : 0, t, 0.05);
    pushNode.f.frequency.setTargetAtTime(240 + bw.push * 260, t, 0.08);
  }
  var patterAcc = 0, lastTick = 0, bubAcc = 0, dripAcc = 0;
  function tick() {
    if (!ok || ctx.state !== 'running') return;
    var now = ctx.currentTime, dt = Math.min(0.1, now - lastTick); lastTick = now;
    updateContinuous();
    // 豆が落ちるぱらぱら（個々の粒）
    if (pourWant > 0 && !paused) {
      patterAcc += dt * (8 + pourWant * 2.5);
      while (patterAcc > 1) {
        patterAcc -= 1;
        tone({ t: now + rnd(0, 0.03), f: rnd(1800, 3400), f2: rnd(800, 1400), g: rnd(0.03, 0.07), d: 0.03, type: 'triangle' });
        if (Math.random() < 0.3) noise({ t: now + rnd(0, 0.03), f: rnd(2000, 4000), g: 0.05, d: 0.02, q: 2 });
      }
    }
    // 淹れる: 蒸らしの泡・ターキッシュの泡のぷくぷく、エスプレッソのしたたり
    if (!paused) {
      var bw = brewWant;
      if (bw.bubble > 0) {
        bubAcc += dt * (5 + bw.bubble * 9 + bw.foam * 8);
        while (bubAcc > 1) { bubAcc -= 1; var bf = rnd(260, 520) * (1 + bw.foam * 0.6); tone({ t: now + rnd(0, 0.03), f: bf, f2: bf * rnd(1.6, 2.4), g: 0.045 + bw.bubble * 0.03, d: 0.06, type: 'sine' }); }
      }
      if (bw.drip > 0) {
        dripAcc += dt * 7;
        while (dripAcc > 1) { dripAcc -= 1; tone({ t: now + rnd(0, 0.04), f: rnd(1100, 1600), f2: rnd(500, 700), g: 0.05, d: 0.05, type: 'sine', dest: wet }); }
      }
    }
    try { if (musicOn && !paused) scheduleMusic(); } catch (e) { errors.push('music: ' + e.message); }
  }

  // ───────── BGM（喫茶ジャズ風の合成ループ） ─────────
  // Dm7 | G7 | Cmaj7 | A7 || Dm7 | G7 | Cmaj7 | G7  を 8 小節ループ
  var CHORDS = [
    { v: [53, 57, 60, 64], b: [38, 41, 45, 42], sc: [62, 65, 67, 69, 72, 74, 76] },
    { v: [59, 62, 65, 69], b: [43, 47, 50, 49], sc: [67, 69, 71, 72, 74, 77, 79] },
    { v: [55, 59, 62, 64], b: [36, 40, 43, 44], sc: [60, 64, 67, 69, 71, 72, 76] },
    { v: [55, 61, 64, 69], b: [45, 49, 52, 50], sc: [64, 67, 69, 71, 73, 76, 79] },
    { v: [53, 57, 60, 64], b: [38, 41, 45, 42], sc: [62, 65, 67, 69, 72, 74, 76] },
    { v: [59, 62, 65, 69], b: [43, 47, 50, 49], sc: [67, 69, 71, 72, 74, 77, 79] },
    { v: [55, 59, 62, 64], b: [36, 40, 43, 41], sc: [60, 64, 67, 69, 71, 72, 76] },
    { v: [59, 62, 65, 69], b: [43, 47, 50, 49], sc: [67, 69, 71, 72, 74, 77, 79] }
  ];
  var nextT = 0, step = 0, lastMel = 72;
  function beginMusic() {
    musicOn = true;
    nextT = ctx.currentTime + 0.15; step = 0;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setValueAtTime(musicBus.gain.value, ctx.currentTime);
    musicBus.gain.linearRampToValueAtTime(MUSIC_LEVEL, ctx.currentTime + 1.5);
  }
  function endMusic() {
    musicOn = false;
    if (!ok) return;
    var t = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(t); musicBus.gain.setValueAtTime(musicBus.gain.value, t); musicBus.gain.linearRampToValueAtTime(0, t + 0.8);
  }
  // 1 ステップ = 8 分音符（スウィング）。1 小節 = 8 ステップ
  function scheduleMusic() {
    var ahead = ctx.currentTime + 0.35;
    while (nextT < ahead) {
      var bar = ((step / 8) | 0) % CHORDS.length, s8 = step % 8, ch = CHORDS[bar];
      var beat = s8 >> 1, off = s8 & 1, swing = off ? SPB * 0.5 * 0.34 : 0;   // 裏拍を後ろに
      var t = nextT + swing;
      // ウォーキングベース（表拍）
      if (!off) tone({ t: t, f: mf(ch.b[beat]), type: 'triangle', g: 0.34, a: 0.01, d: SPB * 0.9, dest: dry });
      // ライド: チンチキ・チン
      if (!off || s8 === 3 || s8 === 7) noise({ t: t, f: 7500, type: 'highpass', g: off ? 0.035 : 0.05, d: off ? 0.06 : 0.14, q: 0.5 });
      // ブラシ風スネア（2・4 拍の裏）
      if (!off && (beat === 1 || beat === 3)) noise({ t: t, f: 2500, g: 0.03, d: 0.1, q: 0.6 });
      // コンピング（ピアノ）
      var comp = (s8 === 3 && bar % 2 === 0) || (s8 === 5) || (s8 === 0 && bar % 4 === 0) || (s8 === 6 && bar % 4 === 3);
      if (comp) for (var i = 0; i < ch.v.length; i++) epiano(t + i * 0.008, ch.v[i], 0.05, 0.5, dry);
      // メロディ（ペンタ寄りの即興）。リズム状態だと賑やかに
      var prob = 0.28 + rhythm * 0.3;
      if (Math.random() < prob && (s8 !== 7 || Math.random() < 0.4)) {
        var idx = ch.sc.indexOf(lastMel), ni = idx < 0 ? (Math.random() * ch.sc.length) | 0 : clamp(idx + pick([-2, -1, -1, 0, 1, 1, 2]), 0, ch.sc.length - 1);
        lastMel = ch.sc[ni];
        epiano(t, lastMel + 12, 0.055 + rhythm * 0.02, SPB * 1.1, wet);
      }
      nextT += SPB * 0.5; step++;
    }
  }

  // ───────── 公開 API ─────────
  function applyMute() { if (ok) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03); }

  root.MiruAudio = {
    init: init,
    ready: ready,
    errors: errors,
    names: function () { return Object.keys(sfx); },
    play: play,
    setMuted: function (m) { muted = !!m; applyMute(); },
    isMuted: function () { return muted; },
    toggleMute: function () { muted = !muted; applyMute(); return muted; },
    music: function (on) {
      musicWanted = !!on;
      if (!ok) return;
      if (on && !musicOn && ctx.state === 'running') beginMusic();
      else if (!on && musicOn) endMusic();
    },
    setRhythm: function (v) { rhythm = clamp(v || 0, 0, 1); },
    // 連続音。毎フレーム呼ぶ（on=false で止まる）
    grind: function (spd, heat, fine, on) { grindWant.spd = spd; grindWant.heat = heat; grindWant.fine = fine; grindWant.on = !!on; },
    pour: function (rate) { pourWant = rate > 0 ? rate : 0; },
    sizzle: function (on) { sizzleWant = !!on; },
    // 淹れる工程の連続音。毎フレーム呼ぶ。o = { pour, bubble, steam, drip, push, foam }（0..1）。null で全部止まる
    brewLoop: function (o) { var k; for (k in brewWant) brewWant[k] = o && o[k] > 0 ? o[k] : 0; },
    jingle: function (stars) { if (ready()) { try { jingle(ctx.currentTime + 0.02, stars); } catch (e) { errors.push('jingle: ' + e.message); } } },
    fanfare: function () { if (ready()) { try { fanfare(ctx.currentTime + 0.02); } catch (e) { errors.push('fanfare: ' + e.message); } } },
    // 一時停止・タブ非表示（文脈ごと止める）
    suspend: function () { hidden = true; if (ok && ctx.suspend) { try { ctx.suspend(); } catch (e) {} } },
    resume: function () { hidden = false; if (ok && ctx.resume) { try { ctx.resume(); } catch (e) {} } },
    setPaused: function (p) { paused = !!p; if (ok) { grindWant.on = grindWant.on && !paused; } }
  };
})(window);
