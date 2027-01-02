// Settings, screens and phones, and everything outside LAMP: this computer, Google Drive, Canva and the AI assistants. How routes work: see api.js
const fs = require('fs'), path = require('path'), QR = require('qrcode'), Screens = require('../public/screens');
const shell = require('../lib/shell'), openOS = require('../lib/platform'), net = require('../lib/net'), gemini = require('../lib/gemini'), llm = require('../lib/localllm'), listen = require('../lib/listen'), packs = require('../lib/packs'), { page } = require('./pages');

module.exports = ({ db, live, files, remote, midi, voice, drive, canva, ai, port, phones, BACKUPS, desks, lamps, online, ROOM, passes, here, trust }) => {
  const OK = { ok: 1 };
  const screens = {
    '/api/general': async q => { if (q.req.method === 'POST') { db.setSet('general', { ...live.genCfg(), ...(await q.body()) }); db.setSet('general', live.genCfg()); live.bcast(); } return live.genCfg(); },
    'POST /api/phone': async q => { db.setSet('phone', Screens.phone(await q.body())); live.bcast(); return OK; },
    'POST /api/main': async q => { const c = Screens.clean({ ...(await q.body()), type: 'audience', id: 'main', name: 'Main screen' }); c.boxes.words.on = true; if (c.pres) c.pres.boxes.words.on = true; db.setSet('main', c); live.bcast(); return OK; },
    'POST /api/screens': async q => { const list = (await q.body()).screens; if (!Array.isArray(list) || list.length > 12) return { error: 'LAMP can hold up to 12 added screens.' }; db.setSet('screens', list.map(Screens.clean).filter(s => s.id)); live.bcast(); return OK; },
    'GET /api/remote/setup': () => ({ ...remote.cfg(), ears: voice.status(), passes: passes.show(here()) }),
    'GET /api/trust': () => trust.show(),
    'POST /api/trust': async q => trust.set((await q.body()).on === true),   // the MD's iPhone (trust.js)
    'GET /api/desks': () => desks.show(online()),
    'POST /api/desks': async q => { desks.setup(await q.body()); return desks.show(online()); },   // other computers that work with this one (desks.js)
    'POST /api/desks/find': async q => { const b = await q.body(), f = require('./find'); return b.at ? { one: await f.check(b.at) } : { list: await f.look(), me: f.name() }; },   // the other way round: this computer wants to join another
    'GET /api/lights/remote': () => lamps.show(),
    'POST /api/lights/remote': async q => lamps.setup(await q.body()),   // the lighting remote: on or off, a new PIN
    'GET /api/lights/find': q => require('./lights/library').find(String(q.get('q') || '').slice(0, 80)),   // the lights that LAMP knows; the rest goes over the open line (parts.js)
    // the scan of the room (public/lights-scan.js): one file beside the library, never sent anywhere
    'GET /api/lights/room': async q => { let size; try { size = fs.statSync(ROOM).size; } catch { return q.json(404, {}); } q.res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': size, 'Cache-Control': 'no-store' }); const s = fs.createReadStream(ROOM); s.on('error', () => q.res.destroy()); s.pipe(q.res); await new Promise(r => q.res.on('close', r)); },
    'POST /api/lights/room': async q => { const b = await q.raw(); if (!b.length || b.length % 32 || b.length > 64e6) return q.json(400, { error: 'This file could not be read.' }); await fs.promises.writeFile(ROOM + '.new', b); await fs.promises.rename(ROOM + '.new', ROOM); return OK; },
    'DELETE /api/lights/room': async () => { await fs.promises.rm(ROOM, { force: true }); return OK; },
    'GET /api/midi': () => midi.status(),
    'POST /api/midi': async q => midi.set(await q.body()),   // on or off, learn a pad or pedal for an action, forget one
    'POST /api/md': async q => { const b = await q.body(); if (b.chart) live.calm(); if (b.by || b.home) return live.rise(b) || OK; return OK; },   // back to the chart, from the main window
    'POST /api/remote/setup': async q => { const b = await q.body(), c = remote.setup(b); voice.sync(b.voice || b.get ? (b.get ? 'get' : true) : false); live.bcast(); return { ...c, ears: voice.status(), passes: passes.show(here()) }; },
  };
  let reading = null;
  const computer = {
    '/api/battery': () => openOS.battery(),
    'GET /api/listen': () => listen.status(),
    // the words on slides that are pictures (a PDF, Canva, a photo): { l: one text for each slide, '' where the slide has words of its own, left: pictures still to be read }.
    // It answers at once with what is known. One reader works at a time (v2.15.3: a new one for every slide change froze LAMP with a long PDF), and each picture is remembered
    'GET /api/listen/read': q => {
      const p = db.presGet(+q.get('pres')), at = +q.get('at') || 0; if (!p || p.bible) return { l: [], left: 0 }; const C = require('../lib/pdf').C, had = db.setGet('seen', {}), has = t => String(t || '').split(/\s+/).filter(w => /\p{L}/u.test(w)).length > 2;
      const ids = p.slides.map(s => has(s.text || (s.els && C.richText(s))) || has(s.words) ? [] : [s.img, ...(s.els || []).map(e => e.img || e.fimg)].filter(Boolean).map(Number)), order = [...ids.slice(at), ...ids.slice(0, at)].flat();   // from the slide that is live
      const file = id => { const m = db.mediaGet(id); return m && m.type === 'image' ? m.file : ''; }, todo = [...new Set(order.map(file))].filter(f => f && had[f] === undefined);
      if (todo.length && !reading && listen.pics) {
        const by = new Map(todo.slice(0, 200).map(f => [files.inMedia(f), f])); let some = {}; const keep = () => { if (Object.keys(some).length) db.setSet('seen', Object.fromEntries(Object.entries({ ...db.setGet('seen', {}), ...some }).slice(-1500))); some = {}; }, every = setInterval(keep, 1000);
        reading = listen.read([...by.keys()], (f, t) => { if (by.has(f)) { some[by.get(f)] = t.slice(0, 1500); by.delete(f); } }).then(() => { clearInterval(every); for (const f of by.values()) some[f] = ''; keep(); reading = null; });   // what could not be read is not tried again and again
      }
      return { l: ids.map((l, i) => has(p.slides[i].words) ? p.slides[i].words : l.map(id => had[file(id)] || '').filter(Boolean).join('\n')), left: listen.pics ? todo.length : 0 };
    },
    'POST /api/listen/ahead': async q => { const b = await q.body(); return await llm.ready(db) ? llm.ahead(b) : { next: false, no: true }; },   // is the speaker on the next slide already? (localllm.js)
    // files that LAMP can fetch by itself, so that computers without speech recognition can listen too (packs.js)
    'GET /api/extras': () => ({ ...packs.status(), own: !!listen.status().own }),
    'POST /api/extras': async q => { const b = await q.body(); if (b.remove) { listen.stop(); voice.rest(); await new Promise(ok => setTimeout(ok, 300)); return packs.remove(String(b.remove)); } return b.cancel ? packs.cancel() : packs.add(String(b.add || '')); },
    'GET /api/listen/langs': () => listen.langs(),
    'POST /api/listen': async q => { const b = await q.body(); return b.words ? listen.words(b.words) : listen.want(b); },   // the microphone, on or off (listen.js)
    'POST /api/shell': async q => { const b = await q.body(); return { r: await shell.call(String(b.cmd), b.arg) }; },   // the desktop app's window controls, confirmations and web links
    'GET /api/net': q => net.report(port(), phones(), q.get('quick') === '1'),   // addresses, internet test and the phones connected
    'POST /api/net/own': async q => net.ownSet((await q.body()).do),   // asks for the Mac's password
    'POST /api/qr': async q => ({ svg: await QR.toString(String((await q.body()).text || ' '), { type: 'svg', margin: 1 }) }),   // a Wi-Fi password is not written into an address
    'GET /api/qr': async q => { const svg = await QR.toString(q.get('text') || '', { type: 'svg', margin: 1 }); q.res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); q.res.end(svg); },
  };
  const google = {
    'GET /api/drive': () => drive.status(),
    'GET /api/drive/callback': async q => { let msg = 'Google Drive is connected. You can close this tab and return to LAMP.'; try { await drive.callback(q.url.searchParams); } catch (e) { msg = e.message; } page(q.res, msg); },
    'POST /api/drive/connect': async q => { const b = await q.body(), url = drive.connect(b.clientId || '', b.clientSecret || '', b.mode); openOS(url); return { url, opened: true }; },
    'POST /api/drive/mode': async q => { try { drive.setMode((await q.body()).mode); return {}; } catch (e) { return { error: e.message }; } },
    'POST /api/drive/sync': async q => { const b = await q.body(); drive.run({ force: b.force, pull: !!b.pull }); return {}; },
    'POST /api/drive/backups': () => { openOS(BACKUPS); return {}; },
    'POST /api/drive/disconnect': () => { drive.disconnect(); return {}; },
  };
  // a refusal by Canva is passed on with its own code
  const cv = fn => async q => { try { return await fn(q, q.req.method === 'POST' ? await q.body() : {}); } catch (e) { return { error: String(e.message || e), code: e.canva }; } };
  const canvaRoutes = {
    'GET /api/canva/status': cv(() => canva.status()),
    'GET /api/canva/designs': cv(q => canva.designs(q.get('q'), q.get('next'))),
    'POST /api/canva/open': cv(async (q, b) => { openOS(await canva.link(String(b.id))); return {}; }),
    'POST /api/canva/pages': cv(async (q, b) => ({ pages: await canva.pages(String(b.id)) })),
    'POST /api/canva/config': cv((q, b) => { canva.config(b.id, b.secret); return canva.status(); }),
    'POST /api/canva/logout': cv(() => { canva.logout(); return canva.status(); }),
    'POST /api/canva/login': cv(() => { const url = canva.login(); openOS(url); return { url, opened: true }; }),   // sign in happens in the normal browser
    'POST /api/canva/import': cv(async (q, b) => {
      const title = String(b.title || 'Canva design').slice(0, 120), got = await canva.export(String(b.id), b.type, +b.page || 0);
      if (b.type === 'pptx') return files.readDeck(got[0].data, title);   // editable text, shapes and pictures
      if (b.type === 'mp4') { got.forEach((f, i) => files.add(title + (got.length > 1 ? ' ' + (i + 1) : ''), f.ext, f.data, 'media')); return { videos: got.length }; }
      return { title, slides: got.map((f, i) => ({ text: '', bg: null, img: files.add(title + ' – ' + (+b.page || i + 1), f.ext, f.data, 'pres'), ...(b.type === 'anim' ? { hold: true } : {}) })) };
    }),
  };
  const aiNow = () => ({ ...ai(), connect: { command: process.execPath, args: [path.join(__dirname, '..', 'lib', 'mcp.js')], env: {} } }), llmNow = async () => ({ ...llm.cfg(db), status: await llm.status(db) });
  const assistants = {
    'GET /api/ai': aiNow,
    'POST /api/ai': async q => { const b = await q.body(), a = ai(); if ('on' in b) a.on = !!b.on; if ('edit' in b) a.edit = !!b.edit; db.setSet('ai', a); return aiNow(); },
    'GET /api/gemini': () => gemini.publicCfg(db),
    'POST /api/gemini': async q => gemini.save(db, await q.body()),
    'GET /api/gemini/usage': () => gemini.usage(db),
    'POST /api/gemini/usage': async q => { if ((await q.body()).reset) gemini.resetUsage(db); return gemini.usage(db); },
    'GET /api/gemini/models': () => gemini.models(db),
    'POST /api/gemini/chat': async q => gemini.chat(db, await q.body()),
    'POST /api/gemini/tool': async q => { const b = await q.body(); return gemini.runTool(db, 'http://127.0.0.1:' + port(), String(b.name || ''), b.args, !!gemini.cfg(db).live); },
    'GET /api/llm': llmNow,
    'POST /api/llm/plan': async q => llm.plan(String((await q.body()).text || '')),   // a loosely worded request, read by Apple's model
    'POST /api/help': async q => ({ answers: gemini.help(String((await q.body()).q || '')) }),   // from the guide, without a model
    'POST /api/llm': async q => { llm.save(db, await q.body()); return llmNow(); },
  };
  return { ...screens, ...computer, ...google, ...canvaRoutes, ...assistants };
};
