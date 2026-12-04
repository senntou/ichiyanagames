// ボットで 8 日ぶん回して、進行・採点・保存が壊れていないか見る。 PAGE=test/stub.html node test/sim.mjs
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
await page.goto(url);
await page.waitForTimeout(500);
const skill = +(process.env.SKILL ?? 1), react = +(process.env.REACT ?? 0);
const res = await page.evaluate(({ skill, react }) => {
  const D = MiruGame.debug, out = [];
  D.reset(); D.money(0);
  for (let day = 1; day <= 8; day++) {
    D.start(day);
    D.bot({ skill, speed: 1.3, react });
    let guard = 0;
    while (MiruGame.state().scene === 'play' && guard++ < 200) D.sim(2);
    const r = D.dayRes();
    out.push({ day, scene: MiruGame.state().scene, rank: r && r.rank, avg: r && +r.avg.toFixed(2), sales: r && r.sales, tips: r && r.tips, n: r && r.served.length,
      stars: r && r.served.map(s => s.stars).join(''), used: r && +(r.served.reduce((a, s) => a + (s.used || 0), 0) / r.served.length).toFixed(2), t: guard * 2 });
    D.bot(false);
    D.go('dayintro');
  }
  return { out, save: MiruGame.state().save };
}, { skill, react });
console.log(res.out.map(o => JSON.stringify(o)).join('\n'));
console.log('money', res.save.money, 'day', res.save.day, 'cleared', res.save.cleared, 'best', JSON.stringify(res.save.best));
console.log('ERRORS', JSON.stringify(errs));
await browser.close();
