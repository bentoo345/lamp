// Settings, screens and phones, and everything outside LAMP: this computer, Google Drive, Canva and the AI assistants. How routes work: see api.js
const path = require('path'), QR = require('qrcode'), Screens = require('../public/screens');
const shell = require('../shell'), openOS = require('../platform'), net = require('../net'), gemini = require('../gemini'), llm = require('../localllm'), listen = require('../listen'), { page } = require('./pages');

module.exports = ({ db, live, files, remote, midi, voice, drive, canva, ai, port, phones, BACKUPS }) => {
  const OK = { ok: 1 };
  const screens = {
    '/api/general': async q => { if (q.req.method === 'POST') { db.setSet('general', { ...live.genCfg(), ...(await q.body()) }); db.setSet('general', live.genCfg()); live.bcast(); } return live.genCfg(); },
    'POST /api/phone': async q => { db.setSet('phone', Screens.phone(await q.body())); live.bcast(); return OK; },
    'POST /api/main': async q => { const c = Screens.clean({ ...(await q.body()), type: 'audience', id: 'main', name: 'Main screen' }); c.boxes.words.on = true; if (c.pres) c.pres.boxes.words.on = true; db.setSet('main', c); live.bcast(); return OK; },
    'POST /api/screens': async q => { const list = (await q.body()).screens; if (!Array.isArray(list) || list.length > 12) return { error: 'LAMP can hold up to 12 added screens.' }; db.setSet('screens', list.map(Screens.clean).filter(s => s.id)); live.bcast(); return OK; },
    'GET /api/remote/setup': () => ({ ...remote.cfg(), ears: voice.status() }),
    'GET /api/midi': () => midi.status(),
    'POST /api/midi': async q => midi.set(await q.body()),   // on or off, learn a pad or pedal for an action, forget one
    'POST /api/md': async q => { if ((await q.body()).chart) live.chart(); return OK; },   // back to the chart, from the main window
    'POST /api/remote/setup': async q => { const b = await q.body(), c = remote.setup(b); voice.sync(b.voice || b.get ? (b.get ? 'get' : true) : false); live.bcast(); return { ...c, ears: voice.status() }; },
  };
  const computer = {
    '/api/battery': () => openOS.battery(),
    'GET /api/listen': () => listen.status(),
    'POST /api/listen': async q => { const b = await q.body(); return b.words ? listen.words(b.words) : b.on ? listen.start(b) : listen.stop(); },   // the microphone, on or off (listen.js)
    'POST /api/shell': async q => { const b = await q.body(); return { r: await shell.call(String(b.cmd), b.arg) }; },   // the desktop app's window controls, confirmations and web links
    'GET /api/net': q => net.report(port(), phones(), q.get('quick') === '1'),   // addresses, internet test and the phones connected
    'POST /api/net/own': async q => net.ownSet((await q.body()).do),   // asks for the Mac's password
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
  const aiNow = () => ({ ...ai(), connect: { command: process.execPath, args: [path.join(__dirname, '..', 'mcp.js')], env: {} } }), llmNow = async () => ({ ...llm.cfg(db), status: await llm.status(db) });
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
