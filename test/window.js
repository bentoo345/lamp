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
  await t('hotkeys: I goes through intro, interlude, instrumental and turnaround; E and O', async p => { const songId = await song('H', ['Intro', 'Verse 1', 'TURNAROUND', 'Chorus / Bridge', 'Interlude', 'Instrumental 2', 'Ending', 'Outro'].map(l => '{c: ' + l + '}\nx').join('\n\n'));
    await api('/api/go', { songId }); await api('/api/go', { slide: 1 }); await p.waitForTimeout(300); const at = []; for (const k of 'iiiiieobc') { await p.keyboard.press(k); await p.waitForTimeout(120); at.push((await live()).slide); }
    const old = await p.evaluate(() => { localStorage.ghk = JSON.stringify({ keys: { chorus: 'e' } }); const k = HK().keys; delete localStorage.ghk; return [k.chorus, k.ending, k.outro]; });
    return at.join() === '0,2,4,5,0,6,7,3,3' && old.join() === 'e,,o' || [at, old]; });
  await t('songs without chords are marked and the filter finds them', async p => { await song('Plain'); await song('Chorded', '{c: Verse 1}\n[G]x'); await p.evaluate(() => load()); await p.waitForTimeout(300);
    const marks = await p.evaluate(() => ['Plain', 'Chorded'].map(t => !![...$$('#list .row')].find(r => r.querySelector('b').textContent === t).querySelector('.nc')));
    await p.click('#fbtn'); await p.click('#fch [data-c=yes]'); await p.waitForTimeout(300); const r = await p.evaluate(() => [songs.some(s => s.title === 'Plain'), songs.some(s => s.title === 'Chorded'), $('#fnum').textContent]); await p.click('#fclr'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); if (await p.isVisible('#fpop')) return 'Escape leaves the filter open';
    return marks.join() === 'true,false' && r.join() === 'false,true,1' && await p.evaluate(() => songs.some(s => s.title === 'Plain')) || [marks, r]; });
  await t('BPM slider narrows the list', async p => { for (const tempo of [60, 100, 140]) await api('/api/songs', { title: 'T' + tempo, tempo: String(tempo), body: 'x' }); await p.evaluate(() => load()); await p.waitForTimeout(400); await p.click('#fbtn');
    const box = await p.locator('#frng').boundingBox(), y = box.y + box.height / 2; await p.mouse.move(box.x + 7, y); await p.mouse.down(); await p.mouse.move(box.x + box.width * .4, y, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(400);
    const r = await p.evaluate(() => [songs.map(s => s.title).join(), $('#fbl').textContent]); return r[0] === 'T100,T140' || r; });
  await t('whole-song view: edit, switch, chords and save', async p => { const id = await song('Whole', '{c: Verse 1}\nabc def\n\n{c: Chorus}\nghi'); await p.evaluate(id => edit(id), id); await p.click('#edm [data-w="1"]');
    const shown = await p.inputValue('#wtx'); await p.fill('#wtx', shown + '\n\n[Bridge]\njkl'); await p.selectOption('#f_root', 'G'); await p.evaluate(() => { const t = $('#wtx'), i = t.value.indexOf('def'); t.focus(); t.setSelectionRange(i, i); }); await p.click('#pal button >> nth=0');
    await p.click('#edm [data-w="0"]'); const n = await p.locator('#secs .sec').count(); await p.click('#save'); await p.waitForTimeout(500); const b = (await api('/api/songs/' + id)).body; await p.evaluate(() => localStorage.clear());
    return shown === '[Verse 1]\nabc def\n\n[Chorus]\nghi' && n === 3 && b === '{c: Verse 1}\nabc [G]def\n\n{c: Chorus}\nghi\n\n{c: Bridge}\njkl' || [shown, n, b]; });
  await t('Paste a song finds the sections and places the chords', async p => { await p.click('#new'); await p.click('#addmenu [data-a=paste]'); await p.waitForTimeout(300);
    await p.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'Verse 1\nG       C\nHello there you\n\nChorus\nplain'); $('#wtx').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
    const v = await p.inputValue('#wtx'); return v === '[Verse 1]\n[G]Hello th[C]ere you\n\n[Chorus]\nplain' || v; });
  await t('Escape asks before unsaved words are lost', async p => { const id = await song('Esc'); await p.evaluate(id => edit(id), id); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(150); const free = await p.evaluate(() => dlg.open);
    await p.evaluate(id => edit(id), id); await p.waitForTimeout(200); await p.fill('#secs textarea', 'changed'); await p.keyboard.press('Escape'); await p.waitForTimeout(150); const r = await p.evaluate(() => [dlg.open, $$('dialog').filter(d => d.open).length]); return !free && r.join() === 'true,2' || [free, r]; });
  await t('select songs, change them together, export, delete', async (p, said) => { const a = await song('Bulk A'), b = await song('Bulk B'); await p.fill('#q', 'Bulk'); await p.waitForTimeout(300); await p.click('#lsel'); await p.click('#list .row >> nth=0'); await p.click('#list .row >> nth=1');
    await p.click('#selbar [data-a=edit]'); await p.fill('#be_add', 'Easter'); await p.fill('#be_tempo', '88'); await p.click('#be_ok'); await p.waitForTimeout(500); const s = [await api('/api/songs/' + a), await api('/api/songs/' + b)];
    await p.click('#selbar [data-a=exp]'); await p.check('input[value=csv]'); await p.click('#ex_ok'); await p.waitForTimeout(500); const m = await p.textContent('#ex_m'); await p.click('#ex_no');
    await p.click('#selbar [data-a=del]'); await p.waitForTimeout(150); await p.evaluate(() => { const d = $$('dialog').find(d => d.open); [...d.querySelectorAll('button')].pop().click(); }); await p.waitForTimeout(400); const left = (await api('/api/songs?q=Bulk')).length;
    return s.every(x => x.tags === 'Easter' && x.tempo === '88' && x.body.includes('Bulk')) && /Saved in Downloads: LAMP songs .*csv/.test(m) && !left && !said.length || [s, m, left]; });
  await t('a click in the preview starts a new slide there, in every matching verse', async p => { const V = '\na\nb\nc\nd\ne', id = await song('Stanza', '{c: Verse 1}' + V + '\n\n{c: Chorus}' + V + '\n\n{c: Verse 2}' + V + '\n\n{c: Verse 3}\nx\ny');
    await p.selectOption('#lps', '2'); await p.evaluate(id => edit(id), id); await p.waitForTimeout(200); const count = () => p.evaluate(() => $$('#edpv .card').length), was = await count(); await p.locator('#edpv .cut[data-i="0"][data-k="3"]').click();
    const text = await p.evaluate(() => secs.map(s => s.text)), slides = await p.evaluate(() => $$('#edpv .card').slice(0, 3).map(c => [...c.querySelectorAll('.ln')].map(l => l.textContent.replace(/\s/g, '')).join('')));
    await p.locator('#edpv .join').first().click(); const back = await p.evaluate(() => secs.map(s => s.text.split('\n').length).join());
    return text[0] === 'a\nb\nc\n\nd\ne' && text[2] === text[0] && text[1] === 'a\nb\nc\nd\ne' && slides.join() === 'ab,c,de' && back === '5,5,5,2' && was === 10 || [text, slides, back, was]; });
  await t('Other sections have a hotkey and its tag', async p => { const songId = await song('O', '{c: Verse 1}\nx\n\n{c: Other 1}\ny\n\n{c: Outro}\nz'); await api('/api/go', { songId }); await p.waitForTimeout(300); const at = []; for (const k of 'oo') { await p.keyboard.press(k); await p.waitForTimeout(120); at.push((await live()).slide); }
    const tag = await p.evaluate(() => tagOf('Other 1', HK())); return at.join() === '1,2' && tag === 'O' || [at, tag]; });
  await t('quick phrases can be added, edited and sent', async p => { await p.click('#rail [data-v=msg]'); await p.waitForTimeout(200); await p.click('#mg_e'); await p.fill('#mg_el', 'Softer\nFaster'); await p.click('#mg_es'); await p.fill('#mg_t', 'Key change'); await p.click('#mg_keep'); await p.waitForTimeout(200);
    const l = await p.evaluate(() => $$('.mg_q').map(b => b.textContent).join()); await p.click('.mg_q >> nth=1'); await p.waitForTimeout(200); const m = (await api('/api/msg')).msg; await api('/api/msg', { text: '' }); return l === 'Softer,Faster,Key change' && m.text === 'Faster' || [l, m]; });
  await t('losing the connection is shown, and clicks then say so', async (p, said) => { await p.evaluate(() => { window.WebSocket = class { constructor() { this.readyState = 0; setTimeout(() => this.onclose && this.onclose(), 50); } }; ws.close(); }); await p.waitForTimeout(1900);
    const r = await p.evaluate(() => { go({ blank: true }); return [!!$('#offl'), $('#toast').textContent]; }); return r[0] && /not connected/.test(r[1]) && !said.length || [r, said]; });
  console.log(n + ' window checks passed' + (process.exitCode ? ' (with failures)' : ''));
  await browser.close(); fs.rmSync(home, { recursive: true, force: true }); process.exit();
})().catch(e => { console.error(e.message); process.exit(1); });
