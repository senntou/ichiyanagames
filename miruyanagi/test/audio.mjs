// WebAudio の合成が例外を出さないか（headless では音は聞けない。ノード構築とスケジューリングだけ確認）
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || '/home/wkanegae/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const url = 'file://' + path.resolve(here, '..', process.env.PAGE || 'index.html');
const browser = await chromium.launch({ args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.goto(url); await page.waitForTimeout(400);
await page.mouse.click(10, 10);
const r = await page.evaluate(async () => {
  MiruAudio.init(); await new Promise(r => setTimeout(r, 200));
  const out = { ready: MiruAudio.ready() };
  MiruAudio.music(true);
  for (const n of MiruAudio.names()) MiruAudio.play(n, 2);
  for (let s = 1; s <= 5; s++) MiruAudio.jingle(s);
  MiruAudio.fanfare();
  MiruAudio.pour(10); MiruAudio.grind(1.5, 0.3, 0.5, true); MiruAudio.sizzle(true); MiruAudio.setRhythm(0.8);
  await new Promise(r => setTimeout(r, 3000));
  MiruAudio.pour(0); MiruAudio.grind(0, 0, 0.5, false); MiruAudio.sizzle(false);
  out.errors = MiruAudio.errors.slice(); out.names = MiruAudio.names().length;
  return out;
});
console.log(JSON.stringify(r), 'pageerrors', JSON.stringify(errs));
await browser.close();
