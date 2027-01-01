// Google Drive sync (v1.2). The library is kept as JSON plus the media files in the account's hidden
// app folder on Drive. Several people may plan at once: if both sides changed, the two are put together (merge.js). Only the
// very first time, when there is no record of what they had in common, does the person choose which library to keep.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), merge = require('./merge');
const { Readable } = require('stream'), { pipeline } = require('stream/promises');
const API = process.env.LAMP_DRIVE_API || 'https://www.googleapis.com', AUTH = process.env.LAMP_DRIVE_AUTH || 'https://accounts.google.com/o/oauth2/v2/auth', TOKEN = process.env.LAMP_DRIVE_TOKEN || 'https://oauth2.googleapis.com/token';
const PARTS = ['core', 'bible'];
let builtin = {}; try { builtin = JSON.parse(fs.readFileSync(path.join(__dirname, '../google-client.json'), 'utf8')); } catch {}
for (const k of ['clientId', 'clientSecret']) if (builtin[k]) builtin[k] = String(builtin[k]).trim();
const hasBuiltin = !!(builtin.clientId && builtin.clientSecret);   // when set, people just sign in to Google

function makeDrive({ db, lights, dir, MEDIA, FONTS, isLive, backup, port, changed }) {
  const file = path.join(dir, 'lamp-drive.json');   // sign-in details stay on this Mac, outside the synced library
  let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  const save = () => fs.writeFileSync(file, JSON.stringify(cfg), { mode: 0o600 });
  // what this laptop and Google Drive last agreed on, so that a merge can tell a new song from one deleted elsewhere
  const baseFile = path.join(dir, 'lamp-sync-base.json');
  let base = {}; try { base = JSON.parse(fs.readFileSync(baseFile, 'utf8')); } catch {}
  const agree = o => { base = { ...base, ...o }; fs.writeFileSync(baseFile + '.tmp', JSON.stringify(base)); fs.renameSync(baseFile + '.tmp', baseFile); };
  const forget = () => { base = {}; fs.rmSync(baseFile, { force: true }); };
  if (cfg.refresh) db.useBlock();
  const status = { state: 'off', msg: '', last: 0, pulledAt: 0 };
  let access, expires = 0, busy = false, pending = null;
  const hash = o => crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex');
  const set = (state, msg) => Object.assign(status, { state, msg });

  async function token() {
    if (access && expires > Date.now() + 60000) return access;
    const r = await (await fetch(TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, refresh_token: cfg.refresh, grant_type: 'refresh_token' }) })).json();
    if (!r.access_token) { if (r.error === 'invalid_grant') { cfg.refresh = ''; save(); } throw new Error('Google sign-in has expired. Connect again.'); }
    expires = Date.now() + r.expires_in * 1000; return (access = r.access_token);
  }
  const call = async (url, o = {}) => {
    const r = await fetch(url.startsWith('http') ? url : API + url, { ...o, headers: { ...o.headers, Authorization: 'Bearer ' + await token() } });
    if (!r.ok) throw new Error('Google Drive said ' + r.status + ' ' + (await r.text()).slice(0, 120));
    return r;
  };
  // whose account this is, to show in Settings. Kept in the sign-in file on this Mac only.
  let asked = false;
  async function who() {
    if (asked) return; asked = true;
    try { const u = (await (await call('/drive/v3/about?fields=user(displayName,emailAddress,photoLink)')).json()).user || {};
      cfg.user = { name: String(u.displayName || '').slice(0, 120), email: String(u.emailAddress || '').slice(0, 200), photo: /^https:\/\//.test(u.photoLink || '') ? u.photoLink : '' }; save(); } catch { asked = false; }   // offline: ask again next time
  }
  // Visible mode keeps the files in a folder called "LAMP Sync" in My Drive. The folder is tracked by id, so moving or
  // renaming it changes nothing; if it is gone, LAMP finds another by name or makes a new one and says so.
  async function ensureFolder() {
    const had = !!cfg.folderId, js = { 'Content-Type': 'application/json' };
    if (had) { try { if (!(await (await call(`/drive/v3/files/${cfg.folderId}?fields=id,trashed`)).json()).trashed) return cfg.folderId; } catch (e) { if (!/ 40[34] /.test(e.message)) throw e; } }
    const q = encodeURIComponent("name='LAMP Sync' and mimeType='application/vnd.google-apps.folder' and trashed=false");
    const found = (await (await call('/drive/v3/files?fields=files(id)&q=' + q)).json()).files[0];
    cfg.folderId = found ? found.id : (await (await call('/drive/v3/files', { method: 'POST', headers: js, body: JSON.stringify({ name: 'LAMP Sync', mimeType: 'application/vnd.google-apps.folder' }) })).json()).id;
    if (had) status.notice = { at: Date.now(), text: found ? 'The LAMP Sync folder was changed, so LAMP found it again.' : 'The LAMP Sync folder was deleted, so LAMP made a new one and is uploading your library again.' };
    save(); return cfg.folderId;
  }
  const visible = () => cfg.mode === 'visible';
  const FOLDER = 'application/vnd.google-apps.folder';
  async function subfolders() {
    const q = encodeURIComponent(`'${cfg.folderId}' in parents and mimeType='${FOLDER}' and trashed=false`);
    return (await (await call(`/drive/v3/files?q=${q}&pageSize=200&fields=files(id)`)).json()).files.map(f => f.id);
  }
  // Pictures from one slide set share a name apart from the number: keep each set in its own folder
  const setName = n => { const m = /^(.*?)[\s\-–—_·,(#]*(?:slide|page)?\s*\d+\)?(\.\w+)?$/i.exec(n || ''); return m && m[1].trim() ? clean(m[1]) : ''; };
  async function tidy() {
    if (!visible()) return;
    const root = await ensureFolder();
    const get = async q => (await (await call(`/drive/v3/files?q=${encodeURIComponent(q)}&pageSize=1000&fields=files(id,name,appProperties)`)).json()).files;
    const loose = (await get(`'${root}' in parents and trashed=false`)).filter(f => (f.appProperties?.key || '').startsWith('media:'));
    const sets = {}, have = await get(`'${root}' in parents and mimeType='${FOLDER}' and trashed=false`);
    for (const f of loose) { const g = setName(names[f.appProperties.key.slice(6)]); if (g) (sets[g] ||= []).push(f); }
    for (const [g, files] of Object.entries(sets)) {
      let dir = have.find(d => d.name === g);
      if (!dir && files.length < 2) continue;
      dir ||= await (await call('/drive/v3/files', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: g, mimeType: FOLDER, parents: [root] }) })).json();
      for (const f of files) await call(`/drive/v3/files/${f.id}?addParents=${dir.id}&removeParents=${root}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    }
  }
  let extras = [];   // older copies of a file that has a newer one
  const list = async () => {
    const m = {}, all = []; let pg = '', where = visible() ? 'q=' + encodeURIComponent(`(${[await ensureFolder(), ...await subfolders()].map(id => `'${id}' in parents`).join(' or ')}) and trashed=false`) : 'spaces=appDataFolder';
    do { const r = await (await call('/drive/v3/files?' + where + '&pageSize=1000&fields=nextPageToken,files(id,name,modifiedTime,mimeType,appProperties)' + pg)).json(); all.push(...r.files); pg = r.nextPageToken ? '&pageToken=' + r.nextPageToken : ''; } while (pg);
    extras = [];
    all.sort((a, b) => String(a.modifiedTime || '').localeCompare(String(b.modifiedTime || '')));
    for (const f of all) { if (f.mimeType === FOLDER) continue; const k = (f.appProperties || {}).key || f.name; if (m[k] && /^(core\.json|bible\.json|services\.json|lights\.json|media:|font:)/.test(k)) extras.push(m[k]); m[k] = f; }
    return m;
  };
  // Visible folder: to the Drive bin (kept 30 days). The hidden app folder has no bin, so there it is deleted.
  const bin = f => visible()
    ? call(`/drive/v3/files/${f.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) })
    : call(`/drive/v3/files/${f.id}`, { method: 'DELETE' });
  async function prune(files) {
    const keep = db.mediaNames();
    const gone = Object.entries(files).filter(([k]) => k.startsWith('media:') && !(k.slice(6) in keep)).map(([, f]) => f);
    for (const f of [...gone, ...extras]) await bin(f);
    if (!visible()) return;
    const root = await ensureFolder();
    for (const id of await subfolders()) {   // slide-set folders that are now empty
      const q = encodeURIComponent(`'${id}' in parents and trashed=false`);
      if (id !== root && !(await (await call(`/drive/v3/files?q=${q}&pageSize=1&fields=files(id)`)).json()).files.length) await bin({ id });
    }
  }
  async function upload(key, body, size, props, old) {
    props = { ...props, key };   // the key is what LAMP syncs by; the Drive name is only a readable label
    const meta = old ? { appProperties: props } : { name: label(key), parents: [visible() ? cfg.folderId : 'appDataFolder'], appProperties: props };
    const s = await call(old ? `/upload/drive/v3/files/${old.id}?uploadType=resumable` : '/upload/drive/v3/files?uploadType=resumable', { method: old ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) });
    await call(s.headers.get('location'), { method: 'PUT', headers: { 'Content-Length': String(size) }, body, duplex: 'half' });
  }
  let names = {};   // stored file name -> name shown in LAMP
  const clean = s => String(s).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80);
  const label = key => key === 'core.json' ? 'LAMP library (songs, slides, service).json' : key === 'bible.json' ? 'LAMP Bibles.json' : key === 'services.json' ? 'LAMP services and song history.json'
    : key === 'lights.json' ? 'LAMP lights.json'
    : key.startsWith('media:') ? 'Media - ' + (names[key.slice(6)] ? clean(names[key.slice(6)]) + (path.extname(names[key.slice(6)]) ? '' : path.extname(key)) : key.slice(6))
    : key.startsWith('font:') ? 'Font - ' + key.slice(5) : key;
  const putJson = (name, o, props, old) => { const b = Buffer.from(JSON.stringify(o)); return upload(name, b, b.length, props, old); };
  const getText = async f => (await call(`/drive/v3/files/${f.id}?alt=media`)).text();
  async function getFile(f, to) { const r = await call(`/drive/v3/files/${f.id}?alt=media`); await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(to + '.part')); fs.renameSync(to + '.part', to); }

  // the saved services and the song history: always put together, never a question. Left alone while something is live
  async function syncServices(files) {
    if (isLive()) return;
    const f = files['services.json'], rem = f && (f.appProperties || {}).hash, mine = db.exportExtra(), cur = hash(mine);
    if (rem === cur) { if (!base.extra || hash(base.extra) !== cur) agree({ extra: mine }); return; }
    let out = mine;
    if (rem && !(base.extra && hash(base.extra) === rem)) {
      const theirs = JSON.parse(await getText(f)); if (hash(db.exportExtra()) !== cur) return;   // changed here meanwhile: next time
      out = merge.extra(base.extra, mine, theirs);
      if (hash(out) !== cur) { db.importExtra(out); out = db.exportExtra(); if (changed) changed(); }
    }
    if (hash(out) !== rem) { const now = (await list())['services.json']; if (((now || {}).appProperties || {}).hash !== rem) return; await putJson('services.json', out, { hash: hash(out) }, f); }
    agree({ extra: out });
  }

  // the lights (v4.1.1): which ones there are, where they hang, the presets and the room. One file, the newest wins, and what it takes the place of is kept beside it. How a computer reaches its lights, and a scan of the room, stay on that computer
  async function syncLights(files) {
    if (!lights || isLive()) return; const f = files['lights.json'], rem = f && (f.appProperties || {}).hash, last = (cfg.last || {}).lights;
    const read = () => { try { const { cid, out, at, ...s } = JSON.parse(fs.readFileSync(lights.file, 'utf8')); if (s.room) { s.room = { ...s.room }; delete s.room.scan; } return { s, at: at || 0, any: !!(s.rig || []).length }; } catch { return null; } };
    const mine = read(), sort = v => Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sort(v[k])])) : v, mark = s => hash(sort(s)), cur = mine && mine.any ? mark(mine.s) : ''; if (rem === cur || !rem && !cur) return; cfg.last = cfg.last || {};
    if (rem && rem !== last) {   // changed somewhere else
      const theirs = JSON.parse(await getText(f)); if (!theirs || !theirs.show || !Array.isArray(theirs.show.rig) || !Array.isArray(theirs.show.looks) || !theirs.show.room) return;
      if (!cur || cur === last || theirs.at >= mine.at) {
        const now = read(); if ((now && now.any ? mark(now.s) : '') !== cur) return; let old = {}; try { old = JSON.parse(fs.readFileSync(lights.file, 'utf8')); } catch {} if (cur) fs.writeFileSync(lights.file + '.before-sync', JSON.stringify(old), { mode: 0o600 });
        const { cid, out, ...show } = theirs.show; if (old.room && old.room.scan) show.room = { ...show.room, scan: old.room.scan }; fs.writeFileSync(lights.file + '.new', JSON.stringify({ ...old, ...show, at: theirs.at }), { mode: 0o600 }); fs.renameSync(lights.file + '.new', lights.file); cfg.last.lights = rem; save(); lights.changed(); return;
      }
    }
    if (!cur) return; await putJson('lights.json', { at: mine.at, show: mine.s }, { hash: cur }, f); cfg.last.lights = cur; save();
  }

  async function run(o = {}) {
    if (!cfg.refresh) return;
    if (busy) { pending = o; return; }
    busy = true; who();
    try {
      set('syncing', 'Checking Google Drive…'); if (status.notice && Date.now() - status.notice.at > 600000) status.notice = null;
      names = db.mediaNames();
      const files = await list(); await syncServices(files); await syncLights(files);
      const force = o.force, live = isLive(), plan = {}, agreed = {};   // agreed: the copy that is really on both sides. Anything changed here while files are on their way is a new change, for next time
      for (const P of PARTS) {
        const mine = db.exportLib(P), cur = hash(mine), rem = (files[P + '.json'] || {}).appProperties?.hash, last = (cfg.last || {})[P];
        if (!rem) plan[P] = 'push';
        else if (rem === cur) { plan[P] = 'same'; agreed[P] = mine; }
        else if (force) plan[P] = force;
        else if (last === undefined) plan[P] = db.isEmpty(P) ? 'pull' : P === 'bible' ? 'merge' : 'conflict';
        else if (rem === last) plan[P] = 'push';
        else if (cur === last) plan[P] = 'pull';
        else plan[P] = P === 'bible' || base.core ? 'merge' : 'conflict';
      }
      // someone else may have saved between the look above and now: then start again rather than overwrite them
      const still = async (key, old) => { const now = (await list())[key]; if (((now || {}).appProperties || {}).hash !== ((old || {}).appProperties || {}).hash) throw new Error('Someone else is saving to Google Drive too. LAMP will try again shortly.'); };
      if (Object.values(plan).includes('conflict')) { set('conflict', 'This Mac and Google Drive both have changes. Choose which library to keep.'); return; }
      const pulls = PARTS.filter(P => ['pull', 'merge'].includes(plan[P]));
      if (pulls.length && !o.pull && !force) { set('newer', 'A newer library is on Google Drive.'); }
      else {
        cfg.last = cfg.last || {};
        for (const P of pulls) { if (live && !force) { set('newer', 'A newer library is on Google Drive. Pull it when nothing is live.'); break; } await backup();
          const before = cfg.last[P], theirs = JSON.parse(await getText(files[P + '.json']));
          if (plan[P] === 'pull' && !force && before !== undefined && hash(db.exportLib(P)) !== before) { if (P === 'bible' || base.core) plan[P] = 'merge'; else throw new Error('The library changed while it was being read. LAMP will try again shortly.'); }   // edited here in the meantime
          if (plan[P] === 'merge') {
            if (P === 'bible') db.importLib(merge.bible(db.exportLib(P), theirs));
            else { const r = merge.core(base.core, db.exportLib(P), theirs); for (const x of r.lost) x.table === 'songs' ? db.binSong(x.row.id, x.row) : db.binPres(x.row.id, x.row); db.importLib(r.lib, true); }
            plan[P] = hash(db.exportLib(P)) === files[P + '.json'].appProperties.hash ? 'same' : 'push';
          } else db.importLib(theirs, !force);
          if (plan[P] !== 'push') agreed[P] = db.exportLib(P);
          status.pulledAt = Date.now(); if (changed) changed(); }
        for (const P of PARTS) if (plan[P] === 'push') { const lib = db.exportLib(P); await still(P + '.json', files[P + '.json']); await putJson(P + '.json', lib, { hash: hash(lib) }, files[P + '.json']); agreed[P] = lib; }
        for (const P of PARTS) if (agreed[P]) { const lib = agreed[P], h = hash(lib); if (P === 'core' && (h !== cfg.last[P] || !base.core)) agree({ core: merge.rowsBase(lib) }); cfg.last[P] = h; }
        save();
        // media and fonts: add what is missing on either side; media removed from the library leaves Drive too
        names = db.mediaNames();   // again: a pull may have changed the library
        for (const [k, f] of Object.entries(files)) {   // older files get readable names once
          if ((f.appProperties || {}).key || !/^(core\.json|bible\.json|media:|font:)/.test(k)) continue;
          try { await call(`/drive/v3/files/${f.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: label(k), appProperties: { key: k } }) }); f.appProperties = { ...f.appProperties, key: k }; } catch {}
        }
        const want = new Set(Object.keys(names)), jobs = [];
        for (const [dirp, pre] of [[MEDIA, 'media:'], [FONTS, 'font:']]) {
          fs.mkdirSync(dirp, { recursive: true });
          const have = fs.readdirSync(dirp).filter(f => !f.endsWith('.part') && !f.startsWith('.'));
          for (const f of have) if (!files[pre + f] && (pre === 'font:' || want.has(f))) jobs.push(['up', dirp, pre, f]);
          for (const n of Object.keys(files)) if (n.startsWith(pre) && !have.includes(n.slice(pre.length)) && (pre === 'font:' || want.has(n.slice(pre.length)))) jobs.push(['down', dirp, pre, n.slice(pre.length)]);
        }
        let i = 0;
        for (const [d, dirp, pre, f] of jobs) {
          set('syncing', `${d === 'up' ? 'Uploading' : 'Downloading'} media ${++i} of ${jobs.length}…`);
          if (d === 'up') { const p = path.join(dirp, f); await upload(pre + f, fs.createReadStream(p), fs.statSync(p).size, {}); }
          else await getFile(files[pre + f], path.join(dirp, path.basename(f)));
        }
        if (status.state !== 'newer' && files['core.json']) await prune(files).catch(e => console.error('Drive clean-up:', e.message));
        await tidy().catch(e => console.error('Drive tidy:', e.message));
        if (status.state !== 'newer') set('ok', 'Up to date');
        status.last = Date.now();
      }
    } catch (e) { set('error', e.message); }
    finally { busy = false; if (pending) { const p = pending; pending = null; run(p); } }
  }

  const url = (st, ch) => AUTH + '?' + new URLSearchParams({ client_id: cfg.clientId, redirect_uri: `http://127.0.0.1:${port()}/api/drive/callback`, response_type: 'code', scope: 'https://www.googleapis.com/auth/drive.' + (visible() ? 'file' : 'appdata'), access_type: 'offline', prompt: 'consent', state: st, code_challenge: ch, code_challenge_method: 'S256' });
  let flow = null, spent = {};   // the last code exchanged, so a repeated request shares its result
  return {
    run, status: () => ({ ...status, connected: !!cfg.refresh, user: cfg.refresh && cfg.user || null, hasClient: !!cfg.clientId, builtin: hasBuiltin, mode: cfg.mode || (hasBuiltin ? 'visible' : 'hidden'), folderUrl: cfg.folderId && visible() ? 'https://drive.google.com/drive/folders/' + cfg.folderId : '' }),
    connect(id, secret, mode) {
      cfg.mode = mode === 'visible' ? 'visible' : 'hidden'; cfg.folderId = '';
      if (hasBuiltin) { cfg.clientId = builtin.clientId; cfg.clientSecret = builtin.clientSecret; }
      else { cfg.clientId = String(id || '').trim(); cfg.clientSecret = String(secret || '').trim(); }
      save();
      const verifier = crypto.randomBytes(32).toString('base64url'), state = crypto.randomBytes(12).toString('hex');
      flow = { verifier, state }; return url(state, crypto.createHash('sha256').update(verifier).digest('base64url'));
    },
    callback(q) {
      const code = q.get('code');
      if (code && code === spent.code) return spent.done;
      const done = this.exchange(q); if (code) spent = { code, done };
      return done;
    },
    async exchange(q) {
      if (!flow || q.get('state') !== flow.state || !q.get('code')) throw new Error('This sign-in link is not valid. Start again from LAMP.');
      const r = await (await fetch(TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, code: q.get('code'), code_verifier: flow.verifier, redirect_uri: `http://127.0.0.1:${port()}/api/drive/callback`, grant_type: 'authorization_code' }) })).json();
      flow = null; if (!r.refresh_token) throw new Error('Google refused the sign-in: ' + (r.error || 'no access given') + (r.error_description ? ' (' + r.error_description + ')' : ''));
      cfg.refresh = r.refresh_token; cfg.scope = r.scope || ''; cfg.last = {}; delete cfg.user; asked = false; save(); forget(); db.useBlock(); access = null; set('syncing', 'Connected'); run({});
    },
    setMode(mode) {
      mode = mode === 'visible' ? 'visible' : 'hidden';
      if (mode === 'visible' && !(cfg.scope || '').includes('drive.file')) throw new Error('To use the visible folder, press Disconnect, choose Visible folder, and connect again.');
      if (mode === 'hidden' && !(cfg.scope || 'appdata').includes('appdata')) throw new Error('To use the hidden folder, press Disconnect, choose Hidden folder, and connect again.');
      cfg.mode = mode; cfg.folderId = ''; cfg.last = {}; save(); forget(); run({});
    },
    disconnect() { cfg.refresh = ''; delete cfg.user; asked = false; cfg.last = {}; save(); forget(); access = null; set('off', ''); },
  };
}
module.exports = makeDrive;
