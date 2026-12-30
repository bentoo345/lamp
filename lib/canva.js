// Canva Connect API (OAuth 2.0 with PKCE): sign in, list designs, export a design's pages into LAMP.
const crypto = require('crypto');
let electronNet; try { electronNet = require('electron').net; } catch (e) {}
const why = e => { const c = e && e.cause; return (c && (c.code || c.message)) || (e && e.message) || String(e); };
// Same shape as fetch. Tries Electron's own network stack (uses the Mac's proxy, VPN and certificates), then Node's fetch, then plain https over IPv4,
// because "fetch failed" is usually one network path failing (IPv6, proxy) while another works.
function viaHttps(url, o = {}) {
  return new Promise((ok, bad) => {
    const body = o.body instanceof URLSearchParams ? o.body.toString() : o.body;
    const r = require('https').request(new URL(url), { method: o.method || 'GET', family: 4, timeout: 25000, headers: { ...(o.headers || {}), ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}) } }, resp => {
      const ch = []; resp.on('data', d => ch.push(d));
      resp.on('end', () => { const buf = Buffer.concat(ch); ok({ ok: resp.statusCode >= 200 && resp.statusCode < 300, status: resp.statusCode, json: async () => JSON.parse(buf.toString()), arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) }); });
    });
    r.on('timeout', () => r.destroy(new Error('timed out'))); r.on('error', bad); if (body) r.write(body); r.end();
  });
}
async function http(url, opts = {}) {
  const tries = [];
  if (electronNet && electronNet.fetch) tries.push(() => electronNet.fetch(url, opts));
  tries.push(() => fetch(url, { ...opts, signal: AbortSignal.timeout(25000) }), () => viaHttps(url, opts));
  let last;
  for (const t of tries) { try { return await t(); } catch (e) { last = e; } }
  throw new Error('Could not reach Canva (' + why(last) + '). Check your internet connection, VPN or firewall, then try again.');
}
const AUTH = 'https://www.canva.com/api/oauth/authorize', API = 'https://api.canva.com/rest/v1';
const SCOPES = 'design:meta:read design:content:read';

module.exports = (db, getPort) => {
  let pending = null, refreshing = null;
  const cfg = () => db.setGet('canva', {});
  const save = o => db.setSet('canva', { ...cfg(), ...o });
  const redirect = () => `http://127.0.0.1:${getPort()}/canva/callback`;

  async function token(params) {
    const c = cfg();
    const r = await http(API + '/oauth/token', { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(c.id + ':' + c.secret).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('Canva sign-in failed: ' + (j.error_description || j.message || r.status));
    save({ access: j.access_token, refresh: j.refresh_token, expires: Date.now() + (j.expires_in - 60) * 1000 });
  }
  async function access() {
    const c = cfg();
    if (!c.refresh) throw new Error('Not signed in to Canva.');
    if (Date.now() < c.expires) return c.access;
    // refresh tokens work only once, so concurrent requests must share one refresh
    if (!refreshing) refreshing = token({ grant_type: 'refresh_token', refresh_token: c.refresh }).catch(e => { save({ access: '', refresh: '' }); throw e; }).finally(() => { refreshing = null; });
    await refreshing; return cfg().access;
  }
  async function call(url, opts = {}) {
    let r;
    for (let i = 0; ; i++) {
      r = await http(API + url, { ...opts, headers: { Authorization: 'Bearer ' + await access(), 'Content-Type': 'application/json' } });
      if (r.status !== 429 || i >= 5) break;
      await new Promise(ok => setTimeout(ok, 15000));   // Canva limits exports per minute (animated import asks once per page)
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error('Canva: ' + (j.message || r.status)), r.status !== 401 && r.status !== 429 ? { canva: j.code || 'refused' } : {});
    return j;
  }
  return {
    status: () => { const c = cfg(); return { configured: !!(c.id && c.secret), connected: !!c.refresh, redirect: redirect(), clientId: c.id || '' }; },
    config: (id, secret) => save({ id: String(id).trim(), secret: String(secret).trim(), access: '', refresh: '' }),
    logout: () => save({ access: '', refresh: '' }),
    login() {
      const verifier = crypto.randomBytes(64).toString('base64url'), state = crypto.randomBytes(24).toString('base64url');
      pending = { verifier, state };
      return AUTH + '?' + new URLSearchParams({ code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 's256', scope: SCOPES, response_type: 'code', client_id: cfg().id, state, redirect_uri: redirect() }).toString().replace(/\+/g, '%20');
    },
    async callback(q) {
      if (q.get('error')) throw new Error(q.get('error_description') || q.get('error'));
      if (!pending || q.get('state') !== pending.state) throw new Error('This sign-in link is out of date. Press Sign in again in LAMP.');
      const p = pending; pending = null;
      await token({ grant_type: 'authorization_code', code: q.get('code'), code_verifier: p.verifier, redirect_uri: redirect() });
    },
    async designs(query, continuation) {
      const u = new URLSearchParams(); if (query) u.set('query', query); else u.set('sort_by', 'modified_descending'); if (continuation) u.set('continuation', continuation);
      const j = await call('/designs?' + u);
      return { items: (j.items || []).map(d => ({ id: d.id, title: d.title || 'Untitled design', pages: d.page_count, thumb: d.thumbnail && d.thumbnail.url })), next: j.continuation || null };
    },
    // the page where this design is edited, for the web browser
    async link(id) { const u = ((await call('/designs/' + encodeURIComponent(id))).design.urls || {}).edit_url; if (!/^https:\/\/www\.canva\.com\//.test(u || '')) throw new Error('Canva gave no link to this design.'); return u; },
    pages: async id => (await call('/designs/' + encodeURIComponent(id))).design.page_count || 1,
    // type: 'png' (one picture per page), 'mp4' (whole design as one video) or 'anim' (one video of one page). Returns [{data, ext}]
    async export(designId, type, page) {
      const video = type === 'mp4' || type === 'anim';
      const only = page ? { pages: [page] } : {};
      const format = type === 'pptx' ? { type: 'pptx', ...only } : video ? { type: 'mp4', quality: 'horizontal_1080p', ...(type === 'anim' ? { pages: [page || 1] } : {}) } : { type: 'png', ...only };
      let job = (await call('/exports', { method: 'POST', body: JSON.stringify({ design_id: designId, format }) })).job;
      for (let i = 0; job.status === 'in_progress' && i < 200; i++) { await new Promise(r => setTimeout(r, 1500)); job = (await call('/exports/' + encodeURIComponent(job.id))).job; }
      // e.canva = Canva's own reason: license_required (Pro parts not paid for), approval_required or internal_failure
      if (job.status !== 'success') throw Object.assign(new Error('Canva could not export this design' + (job.error ? ': ' + job.error.message : ' (timed out)')), { canva: (job.error || {}).code || 'timeout' });
      const out = [];
      for (const u of job.urls) { const r = await http(u); if (!r.ok) throw new Error('Download from Canva failed (' + r.status + ')'); out.push({ data: Buffer.from(await r.arrayBuffer()), ext: video ? 'mp4' : type === 'pptx' ? 'pptx' : 'png' }); }
      return out;
    }
  };
};
module.exports._http = http;   // for tests
