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
  const engine = process.env.BROWSER || 'webkit', B = `http://127.0.0.1:${port}`;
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
  check('no Present button', await f.evaluate(() => { const c = document.elementFromPoint(innerWidth - 90, 19); return c.id === 'lamp_np'; }));
  const n = await shapes();
  await page.keyboard.press(mod + '+x'); check('cut', await shapes() === n - 1);
  await page.keyboard.press(mod + '+v'); check('a cut box comes back', await shapes() === n);
  await f.evaluate(() => deckcraft.execute('slide.new', {})); await page.waitForTimeout(500);
  await page.click('#dkx'); await page.waitForTimeout(500); check('Cancel saves nothing', await saved() === 1);
  await page.waitForTimeout(4000);
  f = await open(); await f.evaluate(() => deckcraft.execute('slide.new', {})); await page.waitForTimeout(500);
  await page.click('#dkok'); await page.waitForFunction(() => !dkd.open, null, { timeout: 60000 }); check('Done saves', await saved() === 2);
  await page.waitForTimeout(1000); f = await open(); await f.evaluate(async () => { await deckcraft.execute('insert.table', { rows: 3, cols: 3 }); await deckcraft.execute('insert.chart', {}); });
  await page.click('#dkok'); await page.waitForFunction(() => !dkd.open, null, { timeout: 60000 });
  const frames = () => page.evaluate(async () => (await api('/api/pres/' + pres[0].id)).slides.flatMap(s => s.els || []).filter(e => e.fr != null)); let fr = await frames();
  check('a table and a chart are drawn for the projector', fr.length === 2 && fr.every(e => e.img && e.w > 10 && e.h > 5));
  f = await open(); await page.waitForTimeout(500); await page.click('#dkok'); await page.waitForFunction(() => !dkd.open, null, { timeout: 60000 }); fr = await frames(); check('they are still there after a second save', fr.length === 2 && fr.every(e => e.img));
  await page.evaluate(() => { openSettings(); document.querySelector('#st_tabs [data-t=ge]').click(); });
  await page.click('[data-look-id=coffee]'); check('colour scheme applies', await page.evaluate(() => document.documentElement.dataset.look === 'coffee'));
  await page.evaluate(() => std.close()); await page.waitForTimeout(2500); f = await open();   // the editor takes the new colours, and still works
  check('the slide editor has the colours too', await page.evaluate(() => dkf.src.includes(LOOKS.find(l => l.id === 'coffee').light[5].slice(1)))); await f.evaluate(() => deckcraft.execute('slide.new', {})); await page.click('#dkx');
  { const q = await page.evaluate(() => dkLook()), html = await (await fetch(B + '/deckcraft/index.html?look=' + q)).text(), w = await fetch(B + '/deckcraft/' + /module_or_path: '\.\/([^']+)/.exec(html)[1]), b = Buffer.from(await w.arrayBuffer());
    check('its file is whole and holds those colours', b.length === +w.headers.get('content-length') && b.includes('"accent.solid":"#' + q.split('-')[5]) && WebAssembly.validate(b)); }
  check('no page errors', !errors.length); errors.forEach(e => console.log('      ' + e));
  await browser.close(); try { fs.rmSync(home, { recursive: true, force: true }); } catch {} process.exit();   // Windows keeps the open library locked
})().catch(e => { console.error(e.message); process.exit(1); });
