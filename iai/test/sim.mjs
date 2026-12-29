// 自動操作で難しさを測る: node iai/test/sim.mjs
// react = 赤く光ってから斬るまでの秒、err = 向きのずれ（度、標準偏差）、fooled = フェイントに釣られる確率
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const FROM = +process.env.FROM || 1; // 始める陣
const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route('**fonts.g*', r => r.abort());
await page.goto(new URL('../index.html', import.meta.url).href);
for (const [name, react, err, fooled] of [['達人', 0.33, 5, 0], ['慣れた人', 0.5, 11, 0.08], ['ふつう', 0.62, 16, 0.2], ['はじめて', 0.78, 21, 0.35], ['連打', 0, 0, -1]]) {
  const r = await page.evaluate(([react, err, fooled, from]) => {
    const g = IaiGame, DT = 1 / 60, res = [], at = {}; g.manual(true);
    const gs = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());
    const cut = (x, y, a) => g.slash(x - Math.cos(a) * 60, y - Math.sin(a) * 60, x + Math.cos(a) * 60, y + Math.sin(a) * 60);
    g.teach(true);
    for (let i = 0; i < 100; i++) {
      g.start(from); const G = g.G; let mark = 0, busy = 0, lastF = -9;
      while (!G.end && G.t < 1200) {
        g.step(DT); g.animate(DT); if (G.end) break; busy -= DT; if (G.wave > mark) { mark = G.wave; if (mark % 5 === 1) (at[mark] = at[mark] || []).push(G.score); } if (G.rest > 0) continue;
        if (fooled < 0) { if (G.lock <= 0) cut(g.view().CX, g.view().H * (.3 + Math.random() * .4), Math.random() * 3.14); continue; }
        if (busy > 0 || G.lock > 0) continue;
        const e = err * Math.PI / 180, d = G.duel, m = G.mob, p = g.duelAt();
        if (d && d.feintT > lastF && !d.flashed) { lastF = d.feintT; if (Math.random() < fooled) { cut(p.x, p.y, d.a + Math.PI / 2); busy = .2; continue; } }
        if (d && d.flashed) { if (d.key !== d.flash) d.key = d.flash, d.at = d.flash + react * (.85 + Math.random() * .4); if (G.t > d.at) { cut(p.x, p.y, d.a + Math.PI / 2 + gs() * e); busy = .2; } continue; }
        if (m) { if (!m.at) m.at = m.align + (react - .3) * .5 + gs() * react * .15; if (G.t > m.at) { const l = m.list.filter(o => !o.dead), x = l.reduce((s, o) => s + o.x, 0) / l.length, y = l.reduce((s, o) => s + o.y, 0) / l.length; cut(x, y, l.length > 1 ? Math.atan2(l[l.length - 1].y - l[0].y, l[l.length - 1].x - l[0].x) + gs() * e * .4 : 0); m.at = G.t + react * .6; busy = .2; } if (m.at - G.t < .3) continue; }
        const o = G.arrows.filter(o => o.shot && G.t - o.start > react).sort((a, b) => a.end - b.end)[0];
        if (o && G.t > o.end - .75) { cut(o.x, o.y, o.a + Math.PI / 2 + gs() * e); busy = .2; }
      }
      res.push([G.wave, G.score, G.t]);
    }
    const s = k => res.map(o => o[k]).sort((a, b) => a - b);
    const q = k => [10, 50, 90].map(i => Math.round(s(k)[i])).join('/');
    return `陣 ${q(0)}  点 ${q(1)}  秒 ${q(2)}` + (from > 1 ? '' : '  各出発点に着いた時の点 ' + Object.entries(at).filter(o => o[1].length > 15).map(([k, v]) => k + ':' + v.sort((a, b) => a - b)[v.length >> 1]).join(' '));
  }, [react, err, fooled, FROM]);
  console.log(name, '(下位10%/中央/上位10%)', r);
}
console.log('エラー', errors.length, errors); await b.close(); if (errors.length) process.exit(1);
