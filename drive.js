// Google Drive sync (v1.2). The library is kept as JSON plus the media files in the account's hidden
// app folder on Drive. One person edits at a time: if both sides changed, the person chooses which to keep.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { Readable } = require('stream'), { pipeline } = require('stream/promises');
const API = process.env.LAMP_DRIVE_API || 'https://www.googleapis.com', AUTH = process.env.LAMP_DRIVE_AUTH || 'https://accounts.google.com/o/oauth2/v2/auth', TOKEN = process.env.LAMP_DRIVE_TOKEN || 'https://oauth2.googleapis.com/token';
const PARTS = ['core', 'bible'];

function makeDrive({ db, dir, MEDIA, FONTS, isLive, backup, port }) {
  const file = path.join(dir, 'lamp-drive.json');   // sign-in details stay on this Mac, outside the synced library
  let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  const save = () => fs.writeFileSync(file, JSON.stringify(cfg), { mode: 0o600 });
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
  const list = async () => { const m = {}; let pg = ''; do { const r = await (await call('/drive/v3/files?spaces=appDataFolder&pageSize=1000&fields=nextPageToken,files(id,name,appProperties)' + pg)).json(); r.files.forEach(f => m[f.name] = f); pg = r.nextPageToken ? '&pageToken=' + r.nextPageToken : ''; } while (pg); return m; };
  async function upload(name, body, size, props, old) {
    const meta = old ? { appProperties: props } : { name, parents: ['appDataFolder'], appProperties: props };
    const s = await call(old ? `/upload/drive/v3/files/${old.id}?uploadType=resumable` : '/upload/drive/v3/files?uploadType=resumable', { method: old ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) });
    await call(s.headers.get('location'), { method: 'PUT', headers: { 'Content-Length': String(size) }, body, duplex: 'half' });
  }
  const putJson = (name, o, props, old) => { const b = Buffer.from(JSON.stringify(o)); return upload(name, b, b.length, props, old); };
  const getText = async f => (await call(`/drive/v3/files/${f.id}?alt=media`)).text();
  async function getFile(f, to) { const r = await call(`/drive/v3/files/${f.id}?alt=media`); await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(to + '.part')); fs.renameSync(to + '.part', to); }

  async function run(o = {}) {
    if (!cfg.refresh) return;
    if (busy) { pending = o; return; }
    busy = true;
    try {
      set('syncing', 'Checking Google Drive…');
      const files = await list(), force = o.force, live = isLive(), plan = {};
      for (const P of PARTS) {
        const cur = hash(db.exportLib(P)), rem = (files[P + '.json'] || {}).appProperties?.hash, last = (cfg.last || {})[P];
        if (!rem) plan[P] = 'push';
        else if (rem === cur) plan[P] = 'same';
        else if (force) plan[P] = force;
        else if (last === undefined) plan[P] = db.isEmpty(P) ? 'pull' : 'conflict';
        else if (rem === last) plan[P] = 'push';
        else if (cur === last) plan[P] = 'pull';
        else plan[P] = 'conflict';
      }
      if (Object.values(plan).includes('conflict')) { set('conflict', 'This Mac and Google Drive both have changes. Choose which library to keep.'); return; }
      const pulls = PARTS.filter(P => plan[P] === 'pull');
      if (pulls.length && !o.pull && !force) { set('newer', 'A newer library is on Google Drive.'); }
      else {
        cfg.last = cfg.last || {};
        for (const P of pulls) { if (live && !force) { set('newer', 'A newer library is on Google Drive. Pull it when nothing is live.'); break; } await backup(); db.importLib(JSON.parse(await getText(files[P + '.json']))); status.pulledAt = Date.now(); }
        for (const P of PARTS) if (plan[P] === 'push') { const lib = db.exportLib(P); await putJson(P + '.json', lib, { hash: hash(lib) }, files[P + '.json']); }
        for (const P of PARTS) if (plan[P] !== 'conflict' && !(plan[P] === 'pull' && status.state === 'newer')) cfg.last[P] = hash(db.exportLib(P));
        save();
        // media and fonts: add what is missing on either side; nothing is ever deleted
        const want = new Set(db.mediaFiles()), jobs = [];
        for (const [dirp, pre] of [[MEDIA, 'media:'], [FONTS, 'font:']]) {
          fs.mkdirSync(dirp, { recursive: true });
          const have = fs.readdirSync(dirp).filter(f => !f.endsWith('.part') && !f.startsWith('.'));
          for (const f of have) if (!files[pre + f]) jobs.push(['up', dirp, pre, f]);
          for (const n of Object.keys(files)) if (n.startsWith(pre) && !have.includes(n.slice(pre.length)) && (pre === 'font:' || want.has(n.slice(pre.length)))) jobs.push(['down', dirp, pre, n.slice(pre.length)]);
        }
        let i = 0;
        for (const [d, dirp, pre, f] of jobs) {
          set('syncing', `${d === 'up' ? 'Uploading' : 'Downloading'} media ${++i} of ${jobs.length}…`);
          if (d === 'up') { const p = path.join(dirp, f); await upload(pre + f, fs.createReadStream(p), fs.statSync(p).size, {}); }
          else await getFile(files[pre + f], path.join(dirp, path.basename(f)));
        }
        if (status.state !== 'newer') set('ok', 'Up to date');
        status.last = Date.now();
      }
    } catch (e) { set('error', e.message); }
    finally { busy = false; if (pending) { const p = pending; pending = null; run(p); } }
  }

  const url = (st, ch) => AUTH + '?' + new URLSearchParams({ client_id: cfg.clientId, redirect_uri: `http://127.0.0.1:${port()}/api/drive/callback`, response_type: 'code', scope: 'https://www.googleapis.com/auth/drive.appdata', access_type: 'offline', prompt: 'consent', state: st, code_challenge: ch, code_challenge_method: 'S256' });
  let flow = null;
  return {
    run, status: () => ({ ...status, connected: !!cfg.refresh, hasClient: !!cfg.clientId, service: db.setGet('service', []) }),
    connect(id, secret) {
      cfg.clientId = String(id).trim(); cfg.clientSecret = String(secret).trim(); save();
      const verifier = crypto.randomBytes(32).toString('base64url'), state = crypto.randomBytes(12).toString('hex');
      flow = { verifier, state }; return url(state, crypto.createHash('sha256').update(verifier).digest('base64url'));
    },
    async callback(q) {
      if (!flow || q.get('state') !== flow.state || !q.get('code')) throw new Error('This sign-in link is not valid. Start again from LAMP.');
      const r = await (await fetch(TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, code: q.get('code'), code_verifier: flow.verifier, redirect_uri: `http://127.0.0.1:${port()}/api/drive/callback`, grant_type: 'authorization_code' }) })).json();
      flow = null; if (!r.refresh_token) throw new Error(r.error_description || 'Google did not give LAMP access.');
      cfg.refresh = r.refresh_token; cfg.last = {}; save(); access = null; set('syncing', 'Connected'); run({});
    },
    disconnect() { cfg.refresh = ''; cfg.last = {}; save(); access = null; set('off', ''); },
  };
}
module.exports = makeDrive;
