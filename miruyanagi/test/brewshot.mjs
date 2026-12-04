// 淹れるフェーズの各ステップをボットで進めて撮る。 OUT=$TMPDIR PAGE=test/stub.html node test/brewshot.mjs
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || '/home/wkanegae/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const url = 'file://' + path.resolve(here, '..', process.env.PAGE || 'index.html');
const OUT = process.env.OUT || process.env.TMPDIR || '.';
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', e => errs.push('pageerror: ' + e.message));
await page.goto(url); await page.waitForTimeout(500);
const ev = (f, a) => page.evaluate(f, a);
const shot = async n => { await ev(() => MiruGame.debug.scale(0)); await page.waitForTimeout(120); await page.screenshot({ path: path.join(OUT, n + '.png') }); await ev(() => MiruGame.debug.scale(1)); };
// [ファイル名, 日, 淹れ方, 待つ step, step 内で進める秒]
const plan = [
  ['d1_order', 1, 'drip', 'ORDER', 1.2], ['d1_drip_bloom', 1, 'drip', 'bloom', 1.0], ['d1_drip_wait', 1, 'drip', 'wait', 1.5], ['d1_drip_pour', 1, 'drip', 'pour', 4],
  ['d2_order_crank', 2, 'drip', 'ORDER', 0.2],
  ['d3_press_steep', 3, 'press', 'steep', 4.4], ['d3_press_press', 3, 'press', 'press', 1.2],
  ['d4_order_dial', 4, 'espresso', 'ORDER', 0.2], ['d4_espresso_tamp', 4, 'espresso', 'tamp', 0.8], ['d4_espresso_shot', 4, 'espresso', 'shot', 3],
  ['d5_cold_steep', 5, 'cold', 'steep', 5], ['d5_cold_pull', 5, 'cold', 'press', 1.2],
  ['d6_latte_milk', 6, 'latte', 'milk', 2.2],
  ['d7_turkish', 7, 'turkish', 'heat', 1.6], ['d7_drip_result', 7, 'drip', 'RESULT', 1.5]
];
for (const [name, day, ty, want, extra] of plan) {
  await ev(({ day, ty }) => { const D = MiruGame.debug; D.reset(); D.start(day); D.setBrew(ty); D.bot({ skill: 1, speed: 1.3 }); const f = MiruGame.state().save; }, { day, ty });
  const ok = await ev(({ want, extra }) => {
    const D = MiruGame.debug; let g = 0;
    const cond = () => { const s = MiruGame.state(); if (want === 'ORDER') return s.phase === 'order'; if (want === 'RESULT') return s.phase === 'result'; if (want === 'wait') return s.brew && s.brew.step === 'bloom' && s.brew.bloomW > 0.7; return s.brew && s.brew.step === want; };
    while (!cond() && g++ < 3000) D.sim(0.05);
    D.sim(extra);
    return cond() || want === 'wait';
  }, { want, extra });
  await shot(name); console.log(name, ok);
}
console.log('ERRORS', JSON.stringify(errs));
await browser.close();
