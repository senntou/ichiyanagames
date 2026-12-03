// 確認用: node test/shot.mjs   （playwright の場所は PW 環境変数で指定。スクリーンショットは $OUT へ）
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const PW = process.env.PW || '/home/wkanegae/.npm/_npx/e41f203b7505f1fb/node_modules/playwright';
const { chromium } = require(PW);
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const url = 'file://' + path.resolve(here, '..', process.env.PAGE || 'index.html');
const OUT = process.env.OUT || process.env.TMPDIR || '.';
const browser = await chromium.launch({ args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', e => errs.push('pageerror: ' + e.message));
await page.goto(url);
await page.waitForTimeout(800);
const shot = async n => page.screenshot({ path: path.join(OUT, n + '.png') });
const ev = f => page.evaluate(f);
await shot('01_title');
await ev(() => MiruGame.debug.reset());
await page.waitForTimeout(200);
// 1日目 チュートリアル客
await ev(() => { MiruGame.debug.skipTo(1); });
await page.waitForTimeout(700);
await shot('02_intro');
await ev(() => MiruGame.debug.start(1));
await ev(() => MiruGame.debug.sim(3));
await shot('03_order');
// 実操作: ダイヤル→豆→ハンドル（マウスで円を描く）
const st = await ev(() => MiruGame.state());
console.log('order', JSON.stringify(st.customer.order), 'set', st.set);
const g = await ev(() => { const a = MiruArt.stationGeometry(); return a; });
// 豆袋を押す
const bag = g.beanBag;
await page.mouse.move(bag.x + bag.w / 2, bag.y + bag.h / 2);
await page.mouse.down();
await ev(() => MiruGame.debug.sim(0.1));
await page.waitForTimeout(1200);
await shot('04_pour');
await page.mouse.up();
console.log('grams', (await ev(() => MiruGame.state())).work.grams);
await ev(() => MiruGame.debug.bot({}));
await ev(() => MiruGame.debug.sim(4));
await shot('05_grind_bot');
await ev(() => MiruGame.debug.bot(false));
// 手でぐるぐる
const cp = g.crankPivot, R = g.crankRadius * 1.1;
await page.mouse.move(cp.x + R, cp.y);
await page.mouse.down();
for (let i = 0; i < 90; i++) {
  const a = i * 0.14;
  await page.mouse.move(cp.x + Math.cos(a) * R, cp.y + Math.sin(a) * R);
  await page.waitForTimeout(16);
}
await shot('06_grind_mouse');
const s2 = await ev(() => MiruGame.state());
console.log('after mouse crank', JSON.stringify(s2.work), JSON.stringify(s2.crank));
await page.mouse.up();
console.log('ERRORS', JSON.stringify(errs, null, 1));
await browser.close();
