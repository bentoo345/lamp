// Part of `npm run test:editor`: the main window in a real browser, on an empty library in a temporary folder. Setup: see test/editor.js.
const fs = require('fs'), os = require('os'), path = require('path');
let pw; try { pw = require('playwright'); } catch { console.log('Playwright is not installed; see the top of test/editor.js.'); process.exit(1); }
pw.webkit.executablePath();   // Playwright finds its browsers through HOME, so it must look before HOME changes
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lamp-test-'));
process.env.HOME = process.env.USERPROFILE = home;   // nothing touches the real library, backups or settings
setTimeout(() => { console.error('FAIL  the window checks took too long'); process.exit(1); }, 90000).unref();
(async () => {
  const port = await require('../server').start(path.join(home, 'lamp.db'), 8700), B = 'http://127.0.0.1:' + port, browser = await pw[process.env.BROWSER || 'webkit'].launch();
  const api = async (u, b) => (await fetch(B + u, b === undefined ? {} : { method: 'POST', body: JSON.stringify(b) })).json();
  const song = async (title, body = '{c: Verse 1}\n' + title) => (await api('/api/songs', { title, body })).id, live = () => api('/api/live');
  let n = 0;
  const t = async (name, fn) => {   // each check starts in a fresh window
    const c = await browser.newContext({ viewport: { width: 1366, height: 768 } }), p = await c.newPage(), said = []; let bad = '';
    p.on('pageerror', e => said.push(e.message)); p.on('dialog', d => { said.push(d.message()); d.accept(); });
    try { await p.goto(B + '/operator.html'); await p.waitForTimeout(600); const r = await fn(p, said); if (r !== true) bad = JSON.stringify(r); } catch (e) { bad = e.message; }
    if (bad) { console.error('FAIL  ' + name + '\n      ' + bad + ' ' + said.join(' | ')); process.exitCode = 1; } else { n++; console.log('  ok  ' + name); }
    await c.close();
  };
  const service = (p, items, at) => p.evaluate(async ([a, at]) => { svc = a; renderLive(); await new Promise(r => setTimeout(r, 300)); goItem(at, 0); }, [items, at]).then(() => p.waitForTimeout(300));
  const key = async (p, k) => { await p.evaluate(k => k === 'next' ? next() : prev(), k); await p.waitForTimeout(400); return ((await live()).item || {}).title; };

  await t('a double-click on Save makes one song', async p => { await p.evaluate(() => edit(0)); await p.fill('#f_title', 'Twice'); await p.fill('#secs textarea', 'x'); await p.dblclick('#save'); await p.waitForTimeout(700);
    return (await api('/api/songs?q=')).filter(s => s.title === 'Twice').length === 1; });
  await t('a double-click on Save makes one presentation', async p => { await p.evaluate(() => { pdraft = new Set(); pe = { title: 'Twice', bg: null, slides: [{ text: 'a' }] }; openEditor(); }); await p.waitForTimeout(200); await p.dblclick('#psave'); await p.waitForTimeout(700);
    return (await api('/api/pres')).filter(s => s.title === 'Twice').length === 1; });
  await t('lines per slide: a live presentation stays where it is', async p => { const presId = (await api('/api/pres', { title: 'L', slides: [{ text: '1' }, { text: '2' }, { text: '3' }] })).id;
    await api('/api/go', { presId }); await api('/api/go', { slide: 2 }); await p.waitForTimeout(200); await p.selectOption('#lps', '4'); await p.waitForTimeout(300); const s = await live(); return s.slide === 2 && s.lps === 4 || s; });
  await t('lines per slide: a live song stays on the same words', async p => { await p.selectOption('#lps', '2'); const songId = await song('W', '{c: Verse 1}\na\nb\nc\nd\n\n{c: Chorus}\ne\nf\ng\nh');
    await api('/api/go', { songId }); await api('/api/go', { slide: 3, clear: true }); await p.waitForTimeout(200);   // 2 lines each: ab cd ef gh
    await p.selectOption('#lps', '4'); await p.waitForTimeout(300); const a = await live(); await p.selectOption('#lps', '1'); await p.waitForTimeout(300); const b = await live();
    return a.slide === 1 && a.clear && b.slide === 4 || [a.slide, a.clear, b.slide]; });
  await t('a song file dropped on the Songs list stays in Songs', async (p, said) => { await p.evaluate(() => { const d = new DataTransfer(); d.items.add(new File(['[Verse 1]\nhello'], 'dropped.txt', { type: 'text/plain' }));
      const e = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: d }); Object.defineProperty(e, 'dataTransfer', { value: { types: ['Files'], items: [], files: d.files } }); document.querySelector('#list').dispatchEvent(e); }); await p.waitForTimeout(900);
    const r = await p.evaluate(() => [document.querySelector('#rail button.on').dataset.v, dlg.open, F('title').value]); return r[0] === 'songs' && r[1] && !said.length || r; });
  await t('a slow answer to an older search is dropped', async p => { await song('Amazing'); await song('Zion'); await p.route(/api\/songs\?q=a&/, async r => { await new Promise(k => setTimeout(k, 400)); r.continue(); });
    await p.evaluate(() => { $('#q').value = 'a'; load(); $('#q').value = 'zion'; load(); }); await p.waitForTimeout(900); const r = await p.evaluate(() => songs.map(s => s.title)); return r.join() === 'Zion' || r; });
  await t('Next still works after an earlier song in the service is deleted', async p => { const a = []; for (const title of ['A', 'B', 'C']) a.push({ t: 'song', id: await song(title), title }); await service(p, a, 1);
    await p.evaluate(id => { delSong(id); }, a[0].id); await p.waitForTimeout(200); await p.evaluate(() => { const d = $$('dialog').find(d => d.open); [...d.querySelectorAll('button')].pop().click(); }); await p.waitForTimeout(400);
    const at = await p.evaluate(() => svcAt), r = await key(p, 'next'); return at === 0 && r === 'C' || [at, r]; });
  await t('Next, Back and a click pass over items that no longer exist', async (p, said) => { const x = { t: 'song', id: 9999, title: 'Gone' }, a = { t: 'song', id: await song('First'), title: 'First' }, b = { t: 'song', id: await song('Last'), title: 'Last' };
    await service(p, [a, x, { t: 'media', id: 9999, title: 'Photo' }, b], 0); const r = [await key(p, 'next')]; await p.waitForTimeout(100); r.push(await key(p, 'prev'));
    await p.evaluate(() => goItem(1, 0)); await p.waitForTimeout(200); r.push((await live()).item.title, await p.evaluate(() => $('#toast').textContent)); return r.join() === 'Last,First,First,“Gone” is no longer in the library' && !said.length || r; });
  console.log(n + ' window checks passed' + (process.exitCode ? ' (with failures)' : ''));
  await browser.close(); fs.rmSync(home, { recursive: true, force: true }); process.exit();
})().catch(e => { console.error(e.message); process.exit(1); });
