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
const only = (sec, foe) => page.evaluate(([sec, foe]) => { const G = IaiGame.G; G.t = sec; G.arrows = []; G.duel = G.mob = null; G.nextArrow = foe ? 99 : 0; G.nextFoe = foe ? 0 : 99; G.lock = 0; G.lives = 3; }, [sec, foe]);
await page.waitForTimeout(500); await shot('1_title');
await T('touchStart', [195, 400]); await T('touchEnd'); ok('タップで開始', await page.evaluate(() => IaiGame.screen === 'play'));
await page.evaluate(() => IaiGame.manual(true));
await tick(2.7); await shot('2_arrow');
await swipe(await page.evaluate(() => { const o = IaiGame.G.arrows[0]; return { x: o.x, y: o.y, a: o.a + Math.PI / 2 }; }));
ok('矢を斬る', await page.evaluate(() => IaiGame.G.combo === 1)); await tick(.05); await shot('3_arrow_cut');
await only(12, true); await tick(.6);
const mid = () => page.evaluate(() => ({ ...IaiGame.duelAt(), a: IaiGame.G.duel.a + Math.PI / 2 }));
await swipe(await mid()); ok('早すぎる一太刀は弾かれる', await page.evaluate(() => IaiGame.G.duel && IaiGame.G.lock > .3)); await tick(.05); await shot('4_early');
await tick(await page.evaluate(() => IaiGame.G.duel.flash - IaiGame.G.t + .25)); await shot('5_duel');
await swipe(await mid()); ok('剣客を斬る', await page.evaluate(() => !IaiGame.G.duel && IaiGame.G.kills > 0)); await shot('6_duel_flash'); await tick(.22); await shot('7_duel_cut');
await page.evaluate(() => { IaiGame.G.foeN = 0; }); await only(40, true); await tick(.6); await shot('8_mob_before');
await tick(await page.evaluate(() => IaiGame.G.mob.align - IaiGame.G.t)); await shot('9_mob');
await swipe(await page.evaluate(() => ({ x: IaiGame.G.mob.x, y: IaiGame.G.mob.y, a: IaiGame.G.mob.phi })));
ok('まとめ斬り', await page.evaluate(() => IaiGame.G.bestMob >= 3 && !IaiGame.G.mob)); await tick(.2); await shot('10_mob_cut');
await only(59.9, false); await tick(.3); await page.evaluate(() => { IaiGame.manual(false); }); await page.waitForTimeout(2200);
ok('結果画面', await page.evaluate(() => IaiGame.screen === 'over')); await shot('11_over');
await T('touchStart', [195, 500]); await T('touchEnd'); ok('もう一度', await page.evaluate(() => IaiGame.screen === 'play'));
await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(1500); await shot('12_wide');
console.log('エラー', errors.length, errors); await b.close(); if (errors.length) process.exit(1);
