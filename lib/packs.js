// Extra files LAMP can fetch by itself, for computers whose system cannot recognise speech (Windows, Linux, older Macs). Nothing is downloaded unless somebody presses Add (Settings, AI).
// They are kept next to the library, in "lamp-extras", and never inside the app: LAMP stays small and an update does not fetch them again. Every file is checked against the fingerprint written here before it is used.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib'), os = require('os');
const NPM = '2.0.4', npm = p => `https://registry.npmjs.org/sherpa-onnx-${p}/-/sherpa-onnx-${p}-${NPM}.tgz`, hf = (repo, rev) => f => `https://huggingface.co/${repo}/resolve/${rev}/${f}`;
const S = hf('csukuangfj/sherpa-onnx-streaming-zipformer-en-2023-06-26', '672fbf1b30579d6585301139bb363f42a0ad4a24'), B = hf('csukuangfj2/sherpa-onnx-nemotron-speech-streaming-en-0.6b-560ms-int8-2026-04-25', '52056fdc070914a48dcd68b31b44d6a6f5b85902'), X = '-epoch-99-avg-1-chunk-16-left-128.int8.onnx';
// file: name on this computer, url, bytes, sha: sha256 (hex) or sha512 (npm's, base64)
let LIST = {
  engine: { ver: NPM, tgz: true, files: { 'win-x64': [9321134, 'Lf1A2KpglbuiGpGDZYmZmsCmo52VzpKJD/3UU2ZGbva1vx2SdrOy6regSTJEJ5+qLS+eyJTYZ6O78gwWNFPR3g=='], 'win-arm64': [8901508, 'kYLuNMj2Gl+smZhqwrxeVa1t+TyM4Q/flcQ05aAWgt9xZp82augzRZCOozrROZ+Ez/z4teI1d92KmNp5tB/lww=='], 'linux-x64': [11957555, 'jN2ZD8zg7WNLJtE9+qBytyQ6okyppEEfnjOZYE2dRQL1fLlfCwpA94y2W1RoF99dI6KxYHanvWILIqs0jsRSBQ=='], 'linux-arm64': [14753238, 'iou2bxfwlEhQ+mx5D44dBL3RtpkZGdPmpFUrNEy2wORZRVJHZKSI4o+GyafWw/IkCpRF9eCGGZtFM0K1Nx6eMA=='], 'darwin-x64': [12045255, '5xy7EAeHETMxumpvH9XVNCu6ObK9SuSdqgYUoU73Ov3POAh7VM0axUGjPrfenRrdfkoomcs2jaTg48NvHama1Q=='], 'darwin-arm64': [10822267, 's4NckU2HXB+cdWVELMnSGcTEzPUXB4lHGipESIuCWnUdsLWE68YmGuxczykgaWqci5uHFp2Szd19YRcjsSAv4Q=='] } },
  small: { ver: '1', files: [['encoder.onnx', S('encoder' + X), 71083163, '563fde436d16cf7607cf408cd6b30909819d03162652ef389c2450ced3f45ac1'], ['decoder.onnx', S('decoder' + X), 1307236, '98da299f471e38bb4e1a8df579b8cc9122d6039576a77e357b3c60f17dd83b02'], ['joiner.onnx', S('joiner' + X), 259335, 'd944208d660d67c8d72cd2acaeac971fa5ceb8c80e76c1968148846fedd6e297'], ['tokens.txt', S('tokens.txt'), 5048, '49e3c2646595fd907228b3c6787069658f67b17377c60aeb8619c4551b2316fb'], ['bpe.model', S('bpe.model'), 244865, 'c53433de083c4a6ad12d034550ef22de68cec62c4f58932a7b6b8b2f1e743fa5']] },
  best: { ver: '1', files: [['encoder.onnx', B('encoder.int8.onnx'), 652916849, '7d932213491ad355c6e5576705dc3494731a52af87d7a1b954559340147909d8'], ['decoder.onnx', B('decoder.int8.onnx'), 7257753, '0be9702c2f427a2b6bb241d298e0d3836a558de1f5b9fd3018f1cce6e2b3fa98'], ['joiner.onnx', B('joiner.int8.onnx'), 1735862, 'a35eac38a22ebceb04d230ed7afe0d68f446ba6914a036b97f14fece95967e23'], ['tokens.txt', B('tokens.txt'), 8952, 'dc0b4584ab2e4ddbf888425c076c61b736e7356a015250db7d307e6f1a8188ff']] },
};
const here = `${process.platform === 'win32' ? 'win' : process.platform}-${process.arch}`;
const eng = LIST.engine.files[here]; let engine = eng && { ver: LIST.engine.ver, tgz: true, files: [['engine.tgz', eng[2] || npm(here), eng[0], eng[1]]] };
let root = '', busy = null, why = '', changed = () => {};
const pack = id => id === 'engine' ? engine : LIST[id], dir = id => path.join(root, `${id}-${pack(id).ver}`), has = id => !!root && !!pack(id) && fs.existsSync(path.join(dir(id), 'ok'));
const size = id => pack(id).files.reduce((n, f) => n + f[2], 0), MODELS = ['best', 'small'];   // the best one that is here is used
const model = () => has('engine') ? MODELS.find(has) || '' : '';
const mb = n => Math.round(n / 1e6);
const status = () => ({ can: !!engine, model: model(), why, busy: busy && { id: busy.id, got: mb(busy.got), all: mb(busy.all) }, list: engine ? ['small', 'best'].map(id => ({ id, here: has(id) && has('engine'), mb: mb(size(id) + (has('engine') ? 0 : size('engine'))) })) : [] });

// the programs of an npm package (a .tar.gz): only plain files, by their own name, never by the path written in the package
function unpack(file, to) {
  const b = zlib.gunzipSync(fs.readFileSync(file)); let n = 0;
  for (let i = 0; i + 512 <= b.length && b[i];) {
    const name = b.toString('latin1', i, i + 100).replace(/\0.*$/s, ''), len = parseInt(b.toString('latin1', i + 124, i + 136), 8) || 0, kind = String.fromCharCode(b[i + 156] || 48), base = name.split(/[\\/]/).pop();
    if (kind === '0' && /^[\w.-]+\.(?:node|dll|dylib|so(?:\.\d+)*)$/.test(base)) { fs.writeFileSync(path.join(to, base), b.subarray(i + 512, i + 512 + len), { mode: 0o755 }); n++; }
    i += 512 + Math.ceil(len / 512) * 512;
  }
  if (!n) throw Error('empty');
}
async function fetchFile(url, to, bytes, sha, job) {
  const kind = /^[0-9a-f]{64}$/.test(sha) ? ['sha256', 'hex'] : ['sha512', 'base64'], part = to + '.part'; let at = 0;
  for (let go = 0; ; go++) try {   // carries on where it stopped, also after LAMP was closed
    at = fs.existsSync(part) ? fs.statSync(part).size : 0; if (at > bytes) { fs.rmSync(part); at = 0; } const base = job.done;
    if (at < bytes) {
      const quiet = new AbortController(); let t = setTimeout(() => quiet.abort(), 30000);
      try {
        const r = await fetch(url, { headers: at ? { range: `bytes=${at}-` } : {}, signal: AbortSignal.any([job.stop.signal, quiet.signal]) }); if (!r.ok) throw Error('HTTP ' + r.status); if (at && r.status !== 206) at = 0;
        const out = await fs.promises.open(part, at ? 'a' : 'w');
        try { for await (const d of r.body) { clearTimeout(t); t = setTimeout(() => quiet.abort(), 30000); await out.write(d); at += d.length; job.got = base + at; if (at > bytes) throw Error('size'); job.tell(); } } finally { await out.close(); }
      } finally { clearTimeout(t); }
    }
    if (at !== bytes) throw Error('size'); const h = crypto.createHash(kind[0]); for await (const d of fs.createReadStream(part)) h.update(d);
    if (h.digest(kind[1]) !== sha) { fs.rmSync(part, { force: true }); throw Error('check'); } fs.renameSync(part, to); job.done = base + bytes; job.got = job.done; return;
  } catch (e) { if (job.stop.signal.aborted || ['ENOSPC', 'EACCES', 'EPERM', 'EROFS'].includes(e.code) || go >= (e.message === 'check' ? 1 : 3)) throw e; await new Promise(ok => setTimeout(ok, 1500 * (go + 1))); }
}
async function get(id, job) {
  const p = pack(id), to = dir(id), tmp = to + '.new'; if (has(id)) return; fs.mkdirSync(tmp, { recursive: true });
  for (const [name, url, bytes, sha] of p.files) { const f = path.join(tmp, name); if (fs.existsSync(f)) { if (fs.statSync(f).size === bytes) { job.done += bytes; job.got = job.done; continue; } fs.rmSync(f); } await fetchFile(url, f, bytes, sha, job); }
  if (p.tgz) { unpack(path.join(tmp, p.files[0][0]), tmp); fs.rmSync(path.join(tmp, p.files[0][0])); }
  fs.writeFileSync(path.join(tmp, 'ok'), p.ver); fs.rmSync(to, { recursive: true, force: true }); fs.renameSync(tmp, to);
}
// fetches a model, and the engine if it is not here yet. Answers at once; status() says how far it is
function add(id) {
  if (!engine || !MODELS.includes(id) || busy || !root) return status(); why = '';
  const need = ['engine', id].filter(x => !has(x)), job = busy = { id, got: 0, done: 0, all: need.reduce((n, x) => n + size(x), 0), stop: new AbortController(), at: 0, tell() { if (Date.now() - this.at > 400) { this.at = Date.now(); changed(); } } };
  (async () => {
    fs.mkdirSync(root, { recursive: true }); const d = await fs.promises.statfs(root).catch(() => null); if (d && d.bavail * d.bsize < job.all * 1.6 + 5e8) throw Object.assign(Error(), { code: 'ENOSPC' });   // never fills the disk
    for (const x of need) await get(x, job);
  })().catch(e => { if (!job.stop.signal.aborted) { why = { ENOSPC: 'space', EACCES: 'write', EPERM: 'write', EROFS: 'write' }[e.code] || (e.message === 'check' ? 'check' : 'net'); console.error('Extra files:', e.code || e.message); } })
    .finally(() => { if (job.stop.signal.aborted) try { fs.rmSync(dir(id) + '.new', { recursive: true, force: true }); if (!MODELS.some(has)) for (const d of [dir('engine'), dir('engine') + '.new']) fs.rmSync(d, { recursive: true, force: true }); } catch {} busy = null; changed(true); });
  return status();
}
const cancel = () => { if (busy) busy.stop.abort(); return status(); };
// only the folders LAMP made itself are removed; the engine goes with the last model
function remove(id) {
  if (busy || !root || !MODELS.includes(id)) return status(); const gone = [id, ...(MODELS.some(x => x !== id && has(x)) ? [] : ['engine', ...MODELS])];
  try { for (const x of gone) if (pack(x)) for (const d of [dir(x), dir(x) + '.new']) fs.rmSync(d, { recursive: true, force: true }); if (fs.existsSync(root) && !fs.readdirSync(root).length) fs.rmdirSync(root); why = ''; } catch (e) { why = 'write'; console.error('Extra files:', e.code); }   // Windows keeps files that are in use
  changed(true); return status();
}
module.exports = { fake(l) { LIST = { small: { ver: 't', files: l.small }, best: { ver: 't', files: l.best } }; engine = { ver: 't', tgz: true, files: l.engine }; },   // small stand-ins, for the tests
  init(folder, fn) { root = path.join(folder, 'lamp-extras'); changed = fn || changed; }, status, add, cancel, remove, model, dir, unpack, here };
