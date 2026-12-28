// `npm run test:editor`: the real slide editor inside the real server, on an empty library in a temporary folder.
// It needs, once:  npm install --no-save playwright && npx playwright install webkit
// (WebKit is the engine of the Mac app. BROWSER=chromium works too.)
const fs = require('fs'), os = require('os'), path = require('path');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lamp-test-'));
process.env.HOME = process.env.USERPROFILE = home;   // nothing touches the real library, backups or settings
let pw; try { pw = require('playwright'); } catch { console.log('Playwright is not installed; see the top of test/editor.js.'); process.exit(1); }
(async () => {
  if (!fs.existsSync(path.join(__dirname, '../public/deckcraft/index.html'))) throw new Error('Run `npm run deckcraft` first');
  const port = await require('../server').start(path.join(home, 'lamp.db'));
  const engine = process.env.BROWSER || 'webkit';
  const browser = await pw[engine].launch(engine === 'chromium' ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const check = (name, ok) => { console.log((ok ? '  ok  ' : 'FAIL  ') + name); if (!ok) process.exitCode = 1; };
  await page.goto(`http://127.0.0.1:${port}/operator.html`); await page.waitForTimeout(1500);
  await page.evaluate(async () => { await api('/api/pres', { method: 'POST', body: JSON.stringify({ title: 'Test', slides: [{ text: 'Hello' }] }) }); await loadPres(); });
  const open = async () => { await page.evaluate(() => editPres(pres[0].id)); await page.waitForFunction(() => dkd.open && !document.querySelector('#dkok').disabled, null, { timeout: 120000 }); await page.waitForTimeout(1500); return page.frames().find(f => f.url().includes('deckcraft')); };
  const saved = () => page.evaluate(async () => (await api('/api/pres/' + pres[0].id)).slides.length);
  let f = await open(); check('editor opens a presentation', (await f.evaluate(() => deckcraft.docInspect())) !== null);
  await f.evaluate(() => deckcraft.execute('slide.new', {})); await page.waitForTimeout(500);
  await page.click('#dkx'); await page.waitForTimeout(500); check('Cancel saves nothing', await saved() === 1);
  await page.waitForTimeout(4000);
  f = await open(); await f.evaluate(() => deckcraft.execute('slide.new', {})); await page.waitForTimeout(500);
  await page.click('#dkok'); await page.waitForFunction(() => !dkd.open, null, { timeout: 60000 }); check('Done saves', await saved() === 2);
  await page.evaluate(() => { openSettings(); document.querySelector('[data-t=dp]').click(); });
  await page.click('[data-look-id=coffee]'); check('colour scheme applies', await page.evaluate(() => document.documentElement.dataset.look === 'coffee'));
  check('no page errors', !errors.length); errors.forEach(e => console.log('      ' + e));
  await browser.close(); fs.rmSync(home, { recursive: true, force: true }); process.exit();
})().catch(e => { console.error(e.message); process.exit(1); });
