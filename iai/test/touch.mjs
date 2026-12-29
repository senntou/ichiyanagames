// 本物のタッチ入力で各場面を通し、画面を撮る: OUT=<保存先> node iai/test/touch.mjs
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const OUT = process.env.OUT || '.', b = await chromium.launch(), cx = await b.newContext(devices['iPhone 13']), page = await cx.newPage(), errors = [];
page.on('pageerror', e => errors.push(e.message)); await page.route('**fonts.g*', r => r.abort());
await page.goto(new URL('../index.html', import.meta.url).href);
const cdp = await cx.newCDPSession(page), T = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
const shot = n => page.screenshot({ path: `${OUT}/${n}.png` });
const ok = (n, v) => { console.log(v ? 'OK ' : 'NG ', n); if (!v) errors.push(n); };
const tick = s => page.evaluate(s => { const g = IaiGame; for (let t = 0; t < s; t += 1 / 120) { g.step(1 / 120); g.animate(1 / 120); } }, s);
async function swipe(t) { // t = {x,y,a}（ゲーム内の座標）
  const s = (await page.evaluate(() => IaiGame.view())).SC, n = 6, L = 70;
  const at = k => [(t.x + Math.cos(t.a) * L * k) * s, (t.y + Math.sin(t.a) * L * k) * s];
  await T('touchStart', at(-1)); for (let i = 1; i <= n; i++) await T('touchMove', at(-1 + 2 * i / n)); await T('touchEnd');
}
const go = (n, k) => page.evaluate(([n, k]) => IaiGame.wave(n, k), [n, k]), get = f => page.evaluate(f);
const toFlash = async d => tick(await page.evaluate(d => IaiGame.G.duel.flash - IaiGame.G.t + d, d));
await page.waitForTimeout(500); await shot('1_title');
await T('touchStart', [195, 400]); await T('touchEnd'); ok('タップで開始', await page.evaluate(() => IaiGame.screen === 'play'));
await page.evaluate(() => IaiGame.manual(true));
await tick(.4); await shot('1b_banner'); await tick(2.2); await shot('2_arrow');
await swipe(await page.evaluate(() => { const o = IaiGame.G.arrows[0]; return { x: o.x, y: o.y, a: o.a + Math.PI / 2 }; }));
ok('矢を斬る', await page.evaluate(() => IaiGame.G.combo === 1)); await tick(.05); await shot('3_arrow_cut');
const mid = () => page.evaluate(() => ({ ...IaiGame.duelAt(), a: IaiGame.G.duel.a + Math.PI / 2 }));
await go(2, 'ken'); await tick(.5);
await swipe(await mid()); ok('早すぎる一太刀は弾かれる', await get(() => IaiGame.G.duel && IaiGame.G.lock > .3)); await shot('4_early');
await toFlash(.3); await get(() => { IaiGame.G.left = 30; }); await shot('5_duel'); await swipe(await mid());
ok('剣客を斬ると時間が増える', await get(() => !IaiGame.G.duel && IaiGame.G.left > 30)); await tick(.2); await shot('6_duel_cut');
await go(2, 'ken'); await tick(.1); await get(() => { IaiGame.G.left = 30; }); await tick(4);
ok('やられると時間が減る', await get(() => IaiGame.G.left < 22)); await shot('7_hurt');
await go(3, 'zo'); await tick(.1); await tick(await get(() => IaiGame.G.mob.align - IaiGame.G.t)); await shot('8_mob');
await swipe(await get(() => ({ x: IaiGame.G.mob.x, y: IaiGame.G.mob.y, a: IaiGame.G.mob.phi }))); ok('まとめ斬り', await get(() => IaiGame.G.bestMob >= 3));
await go(6, 'kiri'); await tick(1); await shot('9_mist');
await go(7, 'yoru'); await tick(1.1); await shot('10_night'); if (await get(() => !!IaiGame.G.duel)) { await toFlash(.1); await shot('11_night_flash'); }
await go(5, 'boss'); await tick(.8); const hp = await get(() => IaiGame.G.duel.hp); await get(() => { IaiGame.G.left = 8; });
for (let i = 0; i < hp; i++) { await toFlash(.2); if (i === 1) await shot('12_boss'); await swipe(await mid()); }
ok('強敵を' + hp + '太刀で倒す', await get(() => !IaiGame.G.duel)); await tick(.3); await shot('13_boss_cut'); await tick(1.2);
ok('次の陣へ進む', await get(() => IaiGame.G.wave === 6)); await shot('14_next');
await get(() => { IaiGame.G.rest = 0; IaiGame.G.left = .1; IaiGame.manual(false); }); await page.waitForFunction(() => IaiGame.screen === 'over', null, { timeout: 15000 }); await page.waitForTimeout(900);
ok('結果画面', await get(() => IaiGame.screen === 'over')); await shot('15_over');
await T('touchStart', [195, 500]); await T('touchEnd'); ok('もう一度', await page.evaluate(() => IaiGame.screen === 'play'));
// 途中の陣から: 着いた陣 → 出発点
ok('出発点', await get(() => [5, 6, 9, 10, 11, 23].map(n => (IaiGame.record(n), IaiGame.gate())).join() === '1,6,6,6,11,21'));
for (const [n, y, want] of [['大きい札は六の陣から', 0, 6], ['小さい札は一の陣から', 62, 1]]) {
  await get(() => { IaiGame.record(9); IaiGame.manual(true); IaiGame.start(6); IaiGame.step(.01); IaiGame.G.rest = 0; IaiGame.G.left = .05; IaiGame.manual(false); });
  await page.waitForFunction(() => IaiGame.screen === 'over', null, { timeout: 15000 }); await page.waitForTimeout(900); if (!y) await shot('17_over_gate');
  const p = await page.evaluate(y => { const v = IaiGame.view(); return [v.CX * v.SC, (v.H * .44 + 152 + y) * v.SC]; }, y);
  await T('touchStart', p); await T('touchEnd'); await page.waitForTimeout(300); ok(n, await page.evaluate(w => IaiGame.G.wave === w && (w === 1 || IaiGame.G.score === 3500), want));
}
await get(() => localStorage.setItem('iai.save2', JSON.stringify({ best: 4200, wave: 9, taught: true }))); await page.reload(); await page.waitForTimeout(800); await shot('18_title_gate');
ok('前の記録（九の陣）で六の陣から始められる', await get(() => IaiGame.gate() === 6));
await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(1500); await shot('16_wide');
console.log('エラー', errors.length, errors); await b.close(); if (errors.length) process.exit(1);
