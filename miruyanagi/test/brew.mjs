// 淹れ方ごとにボットを回して、所要時間・淹れ点・星を見る。 PAGE=test/stub.html SKILL=1 node test/brew.mjs
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || '/home/wkanegae/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const url = 'file://' + path.resolve(here, '..', process.env.PAGE || 'index.html');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', e => errs.push('pageerror: ' + e.message));
await page.goto(url); await page.waitForTimeout(400);
const skill = +(process.env.SKILL ?? 1), N = +(process.env.N ?? 6);
const res = await page.evaluate(({ skill, N }) => {
  const D = MiruGame.debug, out = {};
  D.reset();
  for (const ty of ['drip', 'press', 'cold', 'espresso', 'latte', 'turkish']) {
    const rows = [];
    for (let i = 0; i < N; i++) {
      D.start(7); D.setBrew(ty); D.bot({ skill, speed: 1.3 });
      let t0 = null, tb = null, g = 0, got = null;
      while (g++ < 4000 && MiruGame.state().scene === 'play') {
        D.sim(0.1);
        const st = MiruGame.state();
        if (st.phase === 'brew' && tb == null) tb = st.customer.pat;
        if (st.phase === 'result' && st.last && !got) { got = { stars: st.last.stars, parts: Object.fromEntries(Object.entries(st.last.parts).map(([k, v]) => [k, +v.toFixed(2)])), pat: +st.customer.pat.toFixed(1), tb: +(tb || 0).toFixed(1), patMax: +st.customer.patMax.toFixed(1), brewT: +(st.customer.pat - (tb || 0)).toFixed(1), issues: (MiruGame.state().brew || {}).issues }; break; }
      }
      rows.push(got || { stuck: MiruGame.state().phase + '/' + (MiruGame.state().brew || {}).step });
    }
    out[ty] = rows;
  }
  return out;
}, { skill, N });
for (const [ty, rows] of Object.entries(res)) {
  const ok = rows.filter(r => r.stars);
  const avgQ = ok.reduce((a, r) => a + r.parts.brew, 0) / Math.max(1, ok.length), avgT = ok.reduce((a, r) => a + r.brewT, 0) / Math.max(1, ok.length);
  console.log(ty.padEnd(9), 'stars', rows.map(r => r.stars ?? 'X').join(''), 'qBrew', avgQ.toFixed(2), 'brewSec', avgT.toFixed(1), 'patMax', ok[0] && ok[0].patMax, rows.some(r => r.stuck) ? 'STUCK ' + JSON.stringify(rows.filter(r => r.stuck)[0]) : '');
}
if (process.env.V) console.log(JSON.stringify(res, null, 0));
console.log('ERRORS', JSON.stringify(errs));
await browser.close();
