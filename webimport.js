// Add a song from a web page (v0.15): fetches one page the operator or the assistant points at, finds the chord chart or lyrics in it,
// runs it through LAMP's own chart importer (Chords.parseImport) and saves it as a NEW song. The AI never retypes the lyrics.
// Only plain web pages on the public internet are fetched (no local or private addresses), one page at a time.
const dns = require('dns').promises, net = require('net'), https = require('https'), http = require('http'), mcp = require('./mcp.js');
const parseKeyLabel = k => { const p = mcp.keys.parseKey(k); return p ? p.label : ''; };
const C = mcp.C, ALLOW_LOCAL = !!process.env.LAMP_ALLOW_LOCAL;   // only the tests set this
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';

// ---- never reach into the church's own network (router pages, printers, the Mac itself)
function isPrivate(ip) {
  if (net.isIPv4(ip)) { const [a, b] = ip.split('.').map(Number); return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)) || (a === 192 && b === 0) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224; }
  if (!net.isIPv6(ip)) return true;
  // written out in full: the same address can be spelt in many ways, and some hold an IPv4 address (::ffff:7f00:1 is 127.0.0.1)
  let x = ip.toLowerCase().split('%')[0]; const v4 = /^(.*:)(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(x); if (v4) x = v4[1] + (+v4[2] * 256 + +v4[3]).toString(16) + ':' + (+v4[4] * 256 + +v4[5]).toString(16);
  const [l, r] = x.split('::'), a = l ? l.split(':') : [], z = r ? r.split(':') : [], w = (r === undefined ? a : [...a, ...Array(8 - a.length - z.length).fill('0'), ...z]).map(h => parseInt(h, 16)), four = i => isPrivate([w[i] >> 8, w[i] & 255, w[i + 1] >> 8, w[i + 1] & 255].join('.'));
  if (w.slice(0, 5).every(n => !n)) return w[5] === 0xffff ? four(6) : true;   // ::, ::1 and IPv4 in IPv6
  return (w[0] & 0xfe00) === 0xfc00 || (w[0] & 0xff80) === 0xfe80 || w[0] >= 0xff00 || (w[0] === 0x64 && w[1] === 0xff9b) || w[0] === 0x2002 || (w[0] === 0x2001 && w[1] === 0);
}
async function checkUrl(u) {
  let url; try { url = new URL(u); } catch { throw new Error('That is not a web address.'); }
  if (!/^https?:$/.test(url.protocol)) throw new Error('Only web links (http or https) can be used.');
  if (url.username || url.password) throw new Error('Links with a login in them are not allowed.');
  if (url.port && !['80', '443', '8080', '8443'].includes(url.port) && !ALLOW_LOCAL) throw new Error('That port is not allowed.');
  if (ALLOW_LOCAL) return url;
  const h = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(h)) { if (isPrivate(h)) throw new Error('That address is on a private network.'); return url; }
  if (/^localhost$|\.(local|internal|lan|home|corp)$/i.test(h.replace(/\.$/, ''))) throw new Error('That address is on a private network.');
  let a; try { a = await dns.lookup(h, { all: true }); } catch { throw new Error('Could not find that website (' + h + ').'); }
  if (!a.length || a.some(x => isPrivate(x.address))) throw new Error('That address is on a private network.');
  return url;
}

// The address is checked again at the moment of connecting: a website could answer the first question with a public address and the second with one in this building
const lookup = (h, o, done) => require('dns').lookup(h, { ...o, family: 4, all: true }, (e, l) => { if (e) return done(e); if (!ALLOW_LOCAL && l.some(x => isPrivate(x.address))) return done(new Error('private network')); o.all ? done(null, l) : done(null, l[0].address, l[0].family); });
// ---- fetch: redirects are followed by hand so each hop is checked
async function getOnce(u) {
  const opts = { headers: { 'User-Agent': UA, Accept: 'text/html,text/plain;q=0.9,*/*;q=0.5', 'Accept-Language': 'en' } };
  const viaHttps = () => new Promise((ok, no) => {
    const url = new URL(u), q = (url.protocol === 'https:' ? https : http).request(url, { method: 'GET', headers: opts.headers, timeout: 20000, family: 4, lookup }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400) { res.resume(); return ok({ status: res.statusCode, location: res.headers.location, type: '', body: '' }); }
      let b = '', n = 0; res.setEncoding('utf8'); res.on('data', d => { n += d.length; if (n > 4e6) return q.destroy(new Error('too large')); b += d; }); res.on('end', () => ok({ status: res.statusCode, location: null, type: res.headers['content-type'] || '', body: res.statusCode < 300 ? b : '' }));
    });
    q.on('timeout', () => q.destroy(new Error('timeout'))); q.on('error', no); q.end();
  });
  let last; try { return await viaHttps(); } catch (e) { last = e; }
  throw new Error('Could not open that page (' + ((last && ((last.cause && last.cause.code) || last.message)) || 'unknown') + ').');
}
async function getPage(u) {
  for (let hop = 0; hop < 6; hop++) {
    const url = await checkUrl(u), r = await getOnce(url.href);
    if (r.status >= 300 && r.status < 400 && r.location) { u = new URL(r.location, url).href; continue; }
    if (r.status === 403 || r.status === 401 || r.status === 429) throw new Error('That website would not let LAMP read the page (' + r.status + '). Try another source.');
    if (r.status < 200 || r.status >= 300) throw new Error('That page did not load (' + r.status + ').');
    if (!/html|text/i.test(r.type) && r.type) throw new Error('That link is not a web page.');
    return { url: url.href, html: r.body };
  }
  throw new Error('Too many redirects.');
}

// ---- find the song in the page
const dec = s => s.replace(/&nbsp;|&#160;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0*39;|&apos;|&rsquo;|&lsquo;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
const nonEmpty = t => t.split('\n').filter(l => l.trim());
function fromPre(html) {   // chord sites keep chords over the words in <pre>
  let best = null;
  for (const m of html.matchAll(/<pre[^>]*>([\s\S]*?)<\/pre>/gi)) {
    const t = dec(m[1].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/\r/g, ''), ls = nonEmpty(t), chords = ls.filter(l => C.isChordLine(l)).length;
    if (chords >= 3 && ls.length >= 8 && (!best || chords > best.chords)) best = { text: t, chords };
  }
  return best && best.text;
}
const NOISE = /©|copyright|cookie|privacy|terms|subscribe|sign in|log in|login|newsletter|advert|download|share this|follow us|all rights|menu|search|http|www\.|@/i;
function fromText(html) {   // lyrics pages: the longest run of short lines
  const t = dec(html.replace(/<(script|style|noscript|nav|header|footer|aside|form|svg|iframe)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<\s*(br|\/p|\/div|\/li|\/h\d|\/tr)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ''));
  const ls = t.split('\n').map(l => l.replace(/\s+/g, ' ').trim()), ok = l => l.length >= 2 && l.length <= 80 && l.split(' ').length >= 2 && !NOISE.test(l);
  let best = [], cur = [], blanks = 0;
  const flush = () => { if (cur.filter(Boolean).length > best.filter(Boolean).length) best = cur; cur = []; blanks = 0; };
  for (const l of ls) { if (!l) { if (cur.length && ++blanks <= 2) cur.push(''); continue; } if (ok(l)) { cur.push(l); blanks = 0; } else flush(); }
  flush();
  return best.filter(Boolean).length >= 8 ? best.join('\n').trim() : null;
}
// Remarks by whoever typed up a chart are not part of the song
const REMARK = /^\W*(here(?:'s| is) (?:the|my) )?(this|these) (guitar )?(tab|chart|transcription|arrangement|chords?|version)\b|\b(tabbed|transcribed|submitted|arranged) by\b|\bthis (tab|chart|transcription) is\b/i;
// web codes such as &rsquo; back into the characters they stand for
const CODES = { rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>', amp: '&' };
const uncode = t => t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, c) => c[0] !== '#' ? (CODES[c.toLowerCase()] ?? all)
  : String.fromCodePoint(Math.min(0x10ffff, c[1].toLowerCase() === 'x' ? parseInt(c.slice(2), 16) : +c.slice(1))));
const tidyText = t => uncode(t).split('\n').filter(l => !REMARK.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
// Ultimate Guitar keeps the chart as data in an attribute, with chords marked [ch]…[/ch]
function fromUG(html) {
  const m = /class="js-store"[^>]*\sdata-content="([^"]*)"/.exec(html); if (!m) return null;
  try {
    const json = m[1].replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const chart = JSON.parse(json).store.page.data.tab_view.wiki_tab.content;
    return chart.replace(/\r/g, '').replace(/\[\/?(tab|ch)\]/g, '').trim() || null;
  } catch { return null; }
}
// Worship Together puts each chord and the words under it in their own pair of boxes
function fromWT(html) {
  const chunks = html.split(/class=["'][^"']*\bchord-pro-line\b[^"']*["'][^>]*>/); if (chunks.length < 4) return null;
  const clean = t => dec(t.replace(/<[^>]+>/g, '')).replace(/&nbsp;|\u00a0/g, ' ').replace(/[\r\n\t]+/g, '');
  const heading = t => (/(?:^|>)\s*((?:verse|chorus|bridge|intro|outro|pre-?chorus|tag|ending)(?: ?\d+)?)\s*(?=<|$)/i.exec(t) || [])[1];
  const out = [], first = heading(chunks[0].slice(-400)); if (first) out.push(first);
  for (const c of chunks.slice(1)) {
    let line = '', end = 0;
    for (const m of c.matchAll(/class=["']chord-pro-note["'][^>]*>([\s\S]*?)<\/div>\s*<div[^>]*class=["']chord-pro-lyric["'][^>]*>([\s\S]*?)<\/div>/g)) {
      const chord = clean(m[1]).trim(); line += (chord ? '[' + chord + ']' : '') + clean(m[2]); end = m.index + m[0].length;
    }
    if (line.trim()) out.push(line.trim());
    const next = heading(c.slice(end, end + 600)); if (next) out.push('', next);
  }
  return out.length >= 6 ? out.join('\n') : null;
}
function extract(html) {
  const wt = fromWT(html); if (wt) return { kind: 'chords', text: tidyText(wt) };
  const ug = fromUG(html); if (ug) return { kind: 'chords', text: tidyText(ug) };
  const pre = fromPre(html); if (pre) return { kind: 'chords', text: tidyText(pre) };
  const tx = fromText(html); if (tx) return { kind: 'lyrics', text: tidyText(tx) };
  return null;
}
const keyOf = html => { const m = /\b(?:original\s+)?key\s*(?:of|:|-)?\s*([A-G][#b]?m?)\b(?![a-z])/i.exec(dec(html.replace(/<[^>]+>/g, ' ')).slice(0, 20000)); return m ? m[1][0].toUpperCase() + m[1].slice(1) : ''; };


// ---- find pages for a song with a plain web search (no AI, no allowance used). DuckDuckGo's lite page; the address can be changed for tests.
const SEARCH_URL = process.env.LAMP_SEARCH_URL || 'https://html.duckduckgo.com/html/';
const SKIP = /(^|\.)(youtube\.com|youtu\.be|spotify\.com|apple\.com|amazon\.[a-z.]+|facebook\.com|instagram\.com|tiktok\.com|pinterest\.[a-z.]+|wikipedia\.org|reddit\.com|twitter\.com|x\.com)$/i;   // video, shops and social pages hold no chord chart
function parseResults(html) {
  const out = [], seen = new Set();
  for (const m of html.matchAll(/<a\b[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    let href = dec(m[1]); if (href.startsWith('//')) href = 'https:' + href;
    try { const u = new URL(href); if (/duckduckgo\.com$/.test(u.hostname) && u.searchParams.get('uddg')) href = u.searchParams.get('uddg'); } catch (e) { continue; }
    let host; try { host = new URL(href).hostname.replace(/^www\./, ''); } catch (e) { continue; }
    if (!/^https?:/i.test(href) || SKIP.test(host) || seen.has(href)) continue; seen.add(href);
    out.push({ site: host, title: dec(m[2].replace(/<[^>]+>/g, '')).trim().slice(0, 100), url: href });
  }
  return out;
}
// Bing also gives its results as a plain feed
async function bing(q) {
  try {
    const xml = await (await fetch('https://www.bing.com/search?format=rss&setlang=en-US&cc=US&q=' + encodeURIComponent(q.replace(/"/g, '')), { signal: AbortSignal.timeout(12000) })).text();
    const items = [...xml.matchAll(/<item><title>([\s\S]*?)<\/title><link>([\s\S]*?)<\/link>/g)];
    return parseResults(items.map(m => `<a class="result__a" href="${m[2]}">${m[1]}</a>`).join(''));
  } catch (e) { return []; }
}
// A page is only worth reading if it names the song
const plain = t => String(t).toLowerCase().replace(/&#?\w+;|['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const about = (r, title) => { const where = ' ' + plain(r.title + ' ' + r.url) + ' '; return plain(title).split(' ').every(w => where.includes(w)); };
async function searchSong(title, artist) {
  const q = `"${title}" ${artist || ''} chords lyrics`.replace(/\s+/g, ' ').trim(), u = SEARCH_URL + (SEARCH_URL.includes('?') ? '&' : '?') + 'q=' + encodeURIComponent(q);
  let found = [];
  try { found = parseResults((await getPage(u)).html).filter(r => about(r, title)); } catch (e) {}
  if (!found.length) found = (await bing(q)).filter(r => about(r, title));   // the first engine often asks for a captcha
  if (!found.length) throw new Error('The web search found no page about this song (the search site may be asking for a captcha).');
  const pages = found.slice(0, 8);
  if (!pages.length) throw new Error('The web search found no usable pages.');
  return pages;
}
async function findDup(base, title) {   // is a song with this title already in the library?
  const have = await fetch(base + '/api/songs?q=' + encodeURIComponent(title), { headers: { 'X-LAMP-Client': 'chat' } }).then(r => r.json()).catch(() => []);
  const d = (Array.isArray(have) ? have : []).find(s => String(s.title).trim().toLowerCase() === String(title).trim().toLowerCase());
  return d ? { added: false, id: d.id, title: d.title, note: 'A song with this title is already in the library, so nothing was added.' } : null;
}
// ---- the tool: fetch, convert, save as a new song (never overwrites)
async function importSong(base, a) {
  const title = String(a.title || '').trim().slice(0, 120); if (!title) return { error: 'Give the song title.' };
  if (!a.url && !a.text) return { error: 'Give the page address (url).' };
  const call = (p, o = {}) => fetch(base + p, { ...o, headers: { 'Content-Type': 'application/json', 'X-LAMP-Client': 'chat' } }).then(r => r.json());
  try {
    const have = await call('/api/songs?q=' + encodeURIComponent(title));
    const dup = (Array.isArray(have) ? have : []).find(s => String(s.title).trim().toLowerCase() === title.toLowerCase());
    if (dup) return { result: { added: false, id: dup.id, title: dup.title, note: 'A song with this title is already in the library, so nothing was added.' } };
    const { url, html } = a.text ? { url: '', html: '' } : await getPage(String(a.url)), found = a.text ? { text: String(a.text) } : extract(html);
    if (/ultimate-guitar\.com/i.test(url) && !/js-store|<pre/i.test(html)) return { error: 'Ultimate Guitar did not give LAMP the chart. Copy the chart from the page and paste it here.' };
    if (!found) return { error: 'No chord chart or lyrics could be found on that page. Try another result.' };
    if (a.searched && !(' ' + plain(html) + ' ').includes(' ' + plain(title) + ' ')) return { error: 'That page is not about this song. Try another result.' };
    const s = C.parseImport(found.text, title + '.txt'); let body = String(s.body || '').trim();
    if (nonEmpty(body).length < 6) return { error: 'That page did not look like a complete song. Try another result.' };
    // the label must match the chords: read the key the chart is written in, and move it to the key asked for (if any)
    const asked = a.key ? mcp.keys.parseKey(a.key) : null, stated = s.key || keyOf(html), hasChords = /\[[^\]]+\]/.test(body);
    if (a.key && !hasChords) return { error: 'That page has no chords, and a key was asked for. Try another result.' };
    let key = '', was = '', moved = '', note = '';
    if (hasChords) {
      const k = mcp.keys.chartKey(body, stated); was = k ? k.label : '';
      if (asked && k) { const r = mcp.keys.shiftKey(body, k.label, asked.label); if (r.note) { key = k.label; note = r.note; } else { body = r.body; key = asked.label; if (r.semitones) moved = (r.semitones > 0 ? '+' : '') + r.semitones + (r.checked ? '' : ' (could not double-check)'); } }
      else key = (asked ? asked.label : was) || '';
      if (a.key && !asked) note = '"' + a.key + '" is not a key LAMP understands, so the chart was kept in ' + (was || 'its own key') + '.';
    } else key = asked ? asked.label : (parseKeyLabel(stated) || '');
    const r = await call('/api/songs', { method: 'POST', body: JSON.stringify({ title, author: String(a.artist || s.author || '').slice(0, 120), key, body, tags: '', tempo: '', timesig: '', ccli: '' }) });
    if (!r.id) return { error: r.error || 'LAMP could not save the song.' };
    const first = nonEmpty(body.replace(/\[[^\]]*\]/g, '').replace(/\{[^}]*\}/g, '')).slice(0, 4).map(l => l.trim());
    return { result: { added: true, id: r.id, title, key: key || 'not found', ...(was && was !== key ? { chart_was_in: was, moved_semitones: moved } : {}), ...(note ? { key_note: note } : {}), has_chords: hasChords, lines: nonEmpty(body).length, from: url ? new URL(url).hostname.replace(/^www\./, '') : '', first_lines: first, note: 'Saved as a new song. The operator should open it and check the words and chords.' } };
  } catch (e) { return { error: String(e.message || e) }; }
}
// ---- the published words of a song in another language (v2.15). The page is read once, and the person checks the words before they are used
const WORDS = { zh: '歌词 简体', 'zh-Hant': '歌詞 繁體', ms: 'lirik Bahasa Melayu', id: 'lirik Bahasa Indonesia', ta: 'பாடல் வரிகள் Tamil lyrics', vi: 'lời bài hát tiếng Việt', km: 'Khmer lyrics ទំនុក', en: 'English lyrics', hi: 'Hindi lyrics बोल', ja: '歌詞 日本語', ko: '가사 한국어', fil: 'Tagalog lyrics', th: 'เนื้อเพลง ภาษาไทย', es: 'letra en español', fr: 'paroles en français', de: 'deutscher Text', pt: 'letra em português' };
const LETTERS = { zh: 'Han', 'zh-Hant': 'Han', ta: 'Tamil', km: 'Khmer', hi: 'Devanagari', th: 'Thai', ko: 'Hangul', ja: 'Han}\\p{Script=Hiragana}\\p{Script=Katakana' };
async function searchWords({ title, known, author, lang }) {
  const name = String(known || '').trim().slice(0, 120), t = String(title || '').trim().slice(0, 120); if (!name && !t) throw new Error('Give the song title.');
  const q = `"${name || t}" ${name ? '' : String(author || '').split(',')[0].slice(0, 60)} ${WORDS[lang] || 'lyrics'}`.replace(/\s+/g, ' ').trim(), u = SEARCH_URL + (SEARCH_URL.includes('?') ? '&' : '?') + 'q=' + encodeURIComponent(q);
  let found = []; try { found = parseResults((await getPage(u)).html); } catch (e) {} if (!found.length) found = await bing(q);
  const good = found.filter(r => about(r, name || t)); if (!good.length && !found.length) throw new Error('The web search found nothing, or the search site asked for a captcha. Search in your browser, then paste the words here.');
  return [...good, ...found.filter(r => !good.includes(r))].slice(0, 6);
}
// the longest run of lines in that language. Lines of the original between them (a page with both) and chords are left out
const HEAD = /^\W*(?:verse|chorus|bridge|pre-?chorus|intro|outro|ending|tag|interlude|reff?|korus|rangkap|ayat|bait|coro|verso|estrofa|refrain|strophe|副歌|主歌|橋段|桥段)[\s\d:.\])]*$/i;
function wordsIn(html, lang, original = '') {
  const t = dec(String(html).replace(/<(script|style|noscript|nav|header|footer|aside|form|svg|iframe)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<\s*(br|\/p|\/div|\/li|\/h\d|\/tr|\/td)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ''));
  const orig = new Set(String(original).split('\n').map(plain).filter(Boolean)), sc = LETTERS[lang], own = sc && new RegExp(`[\\p{Script=${sc}}]`, 'gu'), all = /\p{L}/gu;
  const ok = l => l.length >= 2 && l.length <= 90 && !NOISE.test(l) && (sc ? (l.match(own) || []).length >= Math.max(2, (l.match(all) || []).length * .6) : l.split(' ').length >= 2 && /\p{Script=Latin}/u.test(l));
  let best = [], cur = [], off = 0; const flush = () => { if (cur.filter(Boolean).length > best.filter(Boolean).length) best = cur; cur = []; off = 0; };
  for (const x of t.split('\n')) { const l = uncode(x).replace(/\s+/g, ' ').trim(); if (!l || HEAD.test(l)) { if (cur.length && cur[cur.length - 1]) cur.push(''); continue; } if (orig.has(plain(l)) || C.isChordLine(l)) continue; if (ok(l)) { cur.push(l); off = 0; } else if (++off > 2) flush(); }
  flush(); return best.filter(Boolean).length >= 4 ? best.join('\n').trim() : '';
}
async function readWords({ url, lang, original }) {
  const text = wordsIn((await getPage(String(url || ''))).html, lang, original); return text ? { text } : { error: 'No words in this language could be read on that page. Try another, or open it in your browser and paste the words here.' };
}
module.exports = { searchWords, readWords, wordsIn, searchSong, parseResults, findDup, importSong, extract, checkUrl, isPrivate, keyOf };
