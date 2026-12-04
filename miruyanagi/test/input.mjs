// 実入力（マウス・キー）で淹れるフェーズを最後まで通せるか。 PAGE=test/stub.html node test/input.mjs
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
const st = () => page.evaluate(() => MiruGame.state());
const wait = ms => page.waitForTimeout(ms);
async function begin(day, ty) {
  await page.evaluate(({ day, ty }) => { const D = MiruGame.debug; D.reset(); D.start(day); D.setBrew(ty); }, { day, ty });
  for (let i = 0; i < 200; i++) { const s = await st(); if (s.phase === 'brew') return; if (s.phase === 'order') await page.evaluate(() => MiruGame.debug.toBrew()); await wait(100); }
  throw new Error('no brew phase');
}
async function untilStep(step, ms = 20000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { const s = await st(); if (s.brew && s.brew.step === step) return s; if (s.phase === 'result') return s; await wait(30); } throw new Error('timeout waiting ' + step); }
const out = [];
async function finish() { for (let i = 0; i < 200; i++) { const s = await st(); if (s.phase === 'result') return s.last; await wait(50); } throw new Error('no result'); }
// 1) ドリップ: マウス押しっぱなし制御
await begin(1, 'drip');
await page.mouse.move(660, 400);
await page.mouse.down();
while ((await st()).brew.bloomW < 0.95) await wait(20);
await page.mouse.up();
await untilStep('pour');
let hold = false;
for (let i = 0; i < 1200; i++) {
  const s = (await st()).brew; if (!s || s.step !== 'pour') break;
  const proj = s.server + 0.33 * s.bed, want = s.bed < 0.4 && proj < 0.97;
  if (want && !hold) { await page.mouse.down(); hold = true; } else if (!want && hold) { await page.mouse.up(); hold = false; }
  await wait(16);
}
if (hold) await page.mouse.up();
let r = await finish(); out.push(['drip mouse', r.stars, JSON.stringify(r.parts)]);
// 2) プレス: ドラッグで押し下げ（マウス）
await begin(3, 'press');
await page.mouse.move(660, 300); await page.mouse.down();
while ((await st()).brew.water < 1.0) await wait(15);
await page.mouse.up();
await untilStep('steep');
while ((await st()).brew.steep < 0.58) await wait(30);
await page.mouse.move(660, 300); await page.mouse.down();
for (let i = 0; i <= 52; i++) { await page.mouse.move(660, 300 + i * 4); await wait(50); }   // 208px を約 2.6 秒
await page.mouse.up();
r = await finish(); out.push(['press drag', r.stars, JSON.stringify(r.parts)]);
// 3) 水出し: キーボード Space + ↑
await begin(5, 'cold');
await page.keyboard.down(' ');
while ((await st()).brew.water < 1.0) await wait(15);
await page.keyboard.up(' ');
await untilStep('steep');
while ((await st()).brew.steep < 0.6) await wait(30);
await page.keyboard.down('ArrowUp'); await wait(1200); await page.keyboard.up('ArrowUp'); await wait(150);
await page.keyboard.down('ArrowUp'); await wait(1200); await page.keyboard.up('ArrowUp'); await wait(150);
for (let i = 0; i < 12 && !((await st()).phase === 'result'); i++) { await page.keyboard.down('ArrowUp'); await wait(900); await page.keyboard.up('ArrowUp'); await wait(100); }
r = await finish(); out.push(['cold keys', r.stars, JSON.stringify(r.parts), JSON.stringify((await st()).brew)]);
// 4) エスプレッソ: タッチ（pointer）でタンプ→止める
await begin(4, 'espresso');
await page.mouse.move(600, 420); await page.mouse.down();
while ((await st()).brew.tamp < 0.72) await wait(10);
await page.mouse.up();
await untilStep('shot');
while ((await st()).brew.shot < 0.98) await wait(10);
await page.mouse.down(); await page.mouse.up();
r = await finish(); out.push(['espresso mouse', r.stars, JSON.stringify(r.parts)]);
for (const o of out) console.log(o.join(' | '));
console.log('ERRORS', JSON.stringify(errs));
await browser.close();
