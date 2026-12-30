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
  await page.click('#dkx'); await page.waitForTimeout(400); await page.locator('dialog[open]').last().locator('button', { hasText: 'OK' }).click(); await page.waitForTimeout(500); check('Cancel saves nothing', await saved() === 1);
  await page.waitForTimeout(4000);
  f = await open(); await f.evaluate(() => deckcraft.execute('slide.new', {})); await page.waitForTimeout(500);
  await page.click('#dkok'); await page.waitForFunction(() => !dkd.open, null, { timeout: 60000 }); check('Done saves', await saved() === 2);
  await page.waitForTimeout(1000); f = await open(); await f.evaluate(async () => { await deckcraft.execute('insert.table', { rows: 3, cols: 3 }); await deckcraft.execute('insert.chart', {}); });
  await page.click('#dkok'); await page.waitForFunction(() => !dkd.open, null, { timeout: 60000 });
  const frames = () => page.evaluate(async () => (await api('/api/pres/' + pres[0].id)).slides.flatMap(s => s.els || []).filter(e => e.fr != null)); let fr = await frames();
  check('a table and a chart are drawn for the projector', fr.length === 2 && fr.every(e => e.img && e.w > 10 && e.h > 5));
  f = await open(); await page.waitForTimeout(500); await page.click('#dkok'); await page.waitForFunction(() => !dkd.open, null, { timeout: 60000 }); fr = await frames(); check('they are still there after a second save', fr.length === 2 && fr.every(e => e.img));
  // v3.2: what was not touched stays, the rest keeps its settings, and nothing is lost when LAMP stops
  const done = async () => { await page.click('#dkok'); await page.waitForFunction(() => !dkd.open, null, { timeout: 60000 }); }, start = async (id, at) => { await page.evaluate(([id, at]) => editPres(id, at), [id, at]); await page.waitForFunction(() => dkd.open && !document.querySelector('#dkok').disabled, null, { timeout: 60000 }); f = page.frames().find(f => f.url().includes('deckcraft')); };
  const get = id => page.evaluate(id => api('/api/pres/' + id), id), make = body => page.evaluate(async b => { const r = await api('/api/pres', { method: 'POST', body: JSON.stringify(b) }); await loadPres(); return r.id; }, body), ask = async yes => { const d = page.locator('dialog[open]').last(); await d.locator('button', { hasText: yes ? 'OK' : 'Cancel' }).last().click(); };
  const cmd = (c, a) => f.evaluate(([c, a]) => deckcraft.execute(c, a), [c, a || {}]), bare = s => JSON.stringify({ ...s, pn: 0, keep: 0 });
  const own = await make({ title: 'Own', slides: [{ text: 'A', bg: 'none' }, { text: 'B', rv: true, tr: 'zoom' }, { text: 'C', tr: 'push' }] }), was = (await get(own)).slides;
  await start(own, 1); check('the editor opens at the slide that was clicked', (await f.evaluate(async () => (await deckcraft.docInspect()).selection.slide)) === 1);
  await cmd('insert.table', { rows: 2, cols: 2 }); await cmd('slide.move', { from: 0, to: 2 }); await done(); let now = (await get(own)).slides;
  check('slides that were only moved are untouched, and the changed one keeps its settings', now.length === 3 && bare(now[2]) === bare(was[0]) && bare(now[1]) === bare(was[2]) && now[0].els && now[0].rv && now[0].tr === 'zoom' && now[0].clear && now[0].els.some(e => e.fr != null && e.img));
  await start(own); await cmd('slide.go', { index: 1 }); await cmd('slide.duplicate'); await cmd('slide.delete', { index: 0 }); const art = await cmd('insert.smartArt', { kind: 'process', items: ['x', 'y'] }).then(() => 1, () => 0); await done(); now = (await get(own)).slides;
  check('a copy of a slide is a copy in LAMP too', now.length === 3 && now.filter(s => s.text === 'C').length >= 1 && art === 1);
  await page.evaluate(async id => { const p = await api('/api/pres/' + id); p.slides.reverse(); p.slides.push({ text: 'Added', img: null, bg: null }); await api('/api/pres', { method: 'POST', body: JSON.stringify(p) }); }, own);
  await start(own); const after = await f.evaluate(async () => { const r = await deckcraft.execute('file.saveBytes', { format: 'pptx' }); return atob(r.data || r.result.data).includes('ppt/diagrams/'); }); await page.click('#dkx'); await page.waitForTimeout(400);
  check('SmartArt is still in the file after slides were moved outside the editor', after && !(await page.evaluate(() => dkd.open)) && (await get(own)).slides.length === 4);
  await start(own); await cmd('slide.new'); await page.evaluate(() => { dkTouched = true; }); await page.waitForFunction(() => dkTold !== '', null, { timeout: 15000 });
  await page.reload(); await page.waitForTimeout(1500); await page.evaluate(id => { editPres(id); }, own); await page.waitForFunction(() => [...document.querySelectorAll('dialog[open]')].some(d => /unfinished/.test(d.textContent)), null, { timeout: 30000 }); await ask(true); await page.waitForFunction(() => !document.querySelector('#dkok').disabled, null, { timeout: 60000 }); f = page.frames().find(f => f.url().includes('deckcraft'));
  const kept4 = (await get(own)).slides; await done(); now = (await get(own)).slides; check('unfinished changes come back after LAMP stopped, and untouched slides are still untouched', now.length === 5 && kept4.filter(k => now.some(s => bare(s) === bare(k))).length === 4);
  await start(own); await cmd('slide.new'); await page.click('#dkf', { position: { x: 800, y: 560 } }); await page.keyboard.press(mod + '+s'); await page.waitForFunction(() => dks.textContent === 'Saved', null, { timeout: 20000 }); const six = (await get(own)).slides.length; await cmd('slide.new'); await page.click('#dkx'); await page.waitForTimeout(400); const asked = await page.evaluate(() => [...document.querySelectorAll('dialog[open]')].some(d => /without saving/.test(d.textContent))); await ask(true); await page.waitForFunction(() => !dkd.open, null, { timeout: 20000 });
  check('⌘S saves and stays; Cancel asks, and drops only what came after', six === 6 && asked && (await get(own)).slides.length === 6);
  await page.waitForTimeout(600); check('no presentation stays open out of sight', (await f.evaluate(async () => (await deckcraft.execute('file.list', {})).documents.length)) === 0);
  await page.evaluate(() => { openSettings(); document.querySelector('#st_tabs [data-t=ge]').click(); });
  await page.click('[data-look-id=coffee]'); check('colour scheme applies', await page.evaluate(() => document.documentElement.dataset.look === 'coffee'));
  await page.evaluate(() => std.close()); await page.waitForTimeout(2500); f = await open();   // the editor takes the new colours, and still works
  check('the slide editor has the colours too', await page.evaluate(() => dkf.src.includes(LOOKS.find(l => l.id === 'coffee').light[5].slice(1)))); await f.evaluate(() => deckcraft.execute('slide.new', {})); await page.click('#dkx'); await page.waitForTimeout(400); await page.locator('dialog[open]').last().locator('button', { hasText: 'OK' }).click();
  { const q = await page.evaluate(() => dkLook()), html = await (await fetch(B + '/deckcraft/index.html?look=' + q)).text(), w = await fetch(B + '/deckcraft/' + /module_or_path: '\.\/([^']+)/.exec(html)[1]), b = Buffer.from(await w.arrayBuffer());
    check('its file is whole and holds those colours', b.length === +w.headers.get('content-length') && b.includes('"accent.solid":"#' + q.split('-')[5]) && WebAssembly.validate(b)); }
  check('no page errors', !errors.length); errors.forEach(e => console.log('      ' + e));
  await browser.close(); try { fs.rmSync(home, { recursive: true, force: true }); } catch {} process.exit();   // Windows keeps the open library locked
})().catch(e => { console.error(e.message); process.exit(1); });
