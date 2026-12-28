// `npm run test:editor`: the real slide editor inside the real server, on an empty library in a temporary folder.
// It needs, once:  npm install --no-save playwright && npx playwright install webkit
// (WebKit is the engine of the Mac app. BROWSER=chromium works too.)
const fs = require('fs'), os = require('os'), path = require('path');
let pw; try { pw = require('playwright'); } catch { console.log('Playwright is not installed; see the top of test/editor.js.'); process.exit(1); }
pw.webkit.executablePath();   // Playwright finds its browsers through HOME, so it must look before HOME changes
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lamp-test-'));
process.env.HOME = process.env.USERPROFILE = home;   // nothing touches the real library, backups or settings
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
  check('no font is sent twice', !(await f.evaluate(async () => (await deckcraft.uiInspect()).status)));
  const at = await page.locator('#dkf').boundingBox(), mod = process.platform === 'darwin' ? 'Meta' : 'Control';
  const shapes = async () => { await page.waitForTimeout(700); return f.evaluate(async () => (await deckcraft.docInspect()).slides[0].shapes); };
  await page.mouse.click(at.x + 800, at.y + 355); await page.waitForTimeout(300); await page.keyboard.press(mod + '+c'); await page.waitForTimeout(300);
  // as the Mac app does it: the key, and the paste a moment later
  await f.evaluate(mac => { const c = document.querySelector('canvas'); c.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', code: 'KeyV', metaKey: mac, ctrlKey: !mac, bubbles: true, cancelable: true })); setTimeout(() => { const d = new DataTransfer(); d.setData('text/plain', 'Hello'); c.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, 60); }, mod === 'Meta');
  check('paste adds one box, not two', await shapes() === 2);
  await page.keyboard.press(mod + '+z'); check('undo', await shapes() === 1);
  await page.keyboard.press(mod + '+Shift+z'); check('redo with Shift', await shapes() === 2);
  if (engine === 'webkit') { await page.mouse.click(at.x + 50, at.y + 92); check('the Paste button pastes', await shapes() === 3); }
  const n = await shapes();
  await page.keyboard.press(mod + '+x'); check('cut', await shapes() === n - 1);
  await page.keyboard.press(mod + '+v'); check('a cut box comes back', await shapes() === n);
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
