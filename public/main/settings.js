// Hotkeys, the Settings window, the network and AI assistants.

// ---- hotkeys (Settings > Keyboard shortcuts; saved in localStorage `ghk`)
const noSec = (want, num) => 'No ' + want.split('|').join(' or ').replace(/^./, c => c.toUpperCase()) + (num ? ' ' + num : '') + ' in this song';
// the tag shown over a section: its digit for numbered verses, otherwise its mapped key
function tagOf(name, h) {
  const n = (name || '').trim().toLowerCase(), m = /^(.*?)\s*(\d+)?$/.exec(n), base = m[1];
  if (base === 'verse' && m[2] && +m[2] < 10) return m[2];
  for (const k of secKinds(n)) {
    const a = ACT.find(x => x[2] && x[2].split('|').includes(k));
    if (a && h.keys[a[0]]) return keyName(h.keys[a[0]])
  }
  return ''
}
function secKey(k, h, then) {
  if (!cur || kind(cur) !== 'song') return;
  let want, num = 0;
  if (/^[1-9]$/.test(k)) { want = 'verse'; num = +k } else want = secMap(h)[k];
  if (!want) return;
  const sl = SL(cur), starts = Chords.sections(sl).map(s => ({ i: s.i, n: (s.name || '').trim().toLowerCase() }));
  const ofKind = starts.filter(x => secKinds(x.n).some(k => want.split('|').includes(k)));
  let hit = null;
  // with a planned order the same section comes round several times: the nearest one ahead, so that Next carries on with the plan from there
  if (cur.order || then) {
    const here = starts.filter(x => x.i <= idx).pop(),
      parts = Chords.parts(cur.src || cur.body),
      mine = parts.filter(p => secKinds(p.name).some(k => want.split('|').includes(k))),
      exact = num && (mine.find(p => p.name.toLowerCase() === want + ' ' + num) || mine[num - 1]),
      names = (num ? [exact] : mine).filter(Boolean).map(p => p.name.toLowerCase());
    if (!names.length) return toast(noSec(want, num), 1);
    const mineAt = here && names.includes(here.n), said = starts.filter(x => x.i <= idx && names.includes(x.n)).pop();
    if (then) {
      const p = (mineAt || said) && parts.find(p => p.name.toLowerCase() === (mineAt ? here : said).n) || parts.find(p => names.includes(p.name.toLowerCase()));
      go({ insert: p.tok });
      return toast(I18N.t('Next:') + ' ' + p.name)
    }
    hit = starts.find(x => x.i > idx && names.includes(x.n)) || (mineAt ? here : null) || said;
    if (!hit) return go({ insert: parts.find(p => names.includes(p.name.toLowerCase())).tok, jump: true })
  }   // not in the plan: sung now, and the plan follows
    else if (num) hit = ofKind.find(x => x.n === want + ' ' + num) || ofKind[num - 1] || null;
  else if (ofKind.length) {
    const at = ofKind.findIndex(x => x.i <= idx && idx < (starts[starts.indexOf(x) + 1] || { i: 1e9 }).i);
    hit = ofKind[at >= 0 ? (at + 1) % ofKind.length : 0]
  }   // already inside one: the next of that kind
  if (!hit) return toast(noSec(want, num), 1);
  go({ slide: hit.i, step: 0, blank: false });
  idx = hit.i;
  lvStep = 0;
  blank = false;
  renderLive()
}
addEventListener('keydown', e => {
  if (capKey) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || $$('dialog').some(d => d.open) || e.metaKey || e.ctrlKey || e.altKey) return;
  const h = HK(), dg = e.shiftKey && /^Digit[1-9]$/.test(e.code || '') ? e.code[5] : '', k = dg || (e.key.length === 1 ? e.key.toLowerCase() : e.key);
  if (h.nav) {
    if (['ArrowRight', 'PageDown', ' '].includes(k)) { e.preventDefault(); return next() }
    if (['ArrowLeft', 'PageUp'].includes(k)) { e.preventDefault(); return prev() }
    if (h.keys.black && k === h.keys.black) return setMode(blank && !desk ? 'show' : 'black');
    if (h.keys.clear && k === h.keys.clear) return setMode(clr && !blank ? 'show' : 'clear');
    if (k === 'Enter') { e.preventDefault(); return sendPv() }
  }
  if (h.sec && !e.repeat && h.keys.again && k === h.keys.again && cur && kind(cur) === 'song') {
    e.preventDefault();
    const s = Chords.sections(SL(cur)).filter(x => x.i <= idx).pop();
    return s && go({ slide: s.i, step: 0, blank: false })
  }
  if (h.sec && !e.repeat && (secMap(h)[k] || /^[1-9]$/.test(k))) { e.preventDefault(); secKey(k, h, e.shiftKey) }
});
// ---- settings pop-up
let capKey = null;
function drawMap() {
  const h = HK();
  $('#hk_map').className = 'hkm';
  $('#hk_map').innerHTML = ACT.map(([id, l]) => `<span>${E(l)}</span><button data-id="${id}" class="${capKey===id?'cap':''}">${capKey===id?'press a key…':E(keyName(h.keys[id]))}</button>`).join('') + '<span>Verse 1 to 9</span><button disabled>1–9</button>'
}
function openSettings() {
  const h = HK();
  $('#hk_sec').checked = !!h.sec;
  $('#hk_nav').checked = !!h.nav;
  $('#dp_tags').checked = !!h.tags;
  $('#dp_scr').checked = !!h.scrTags;
  capKey = null;
  drawMap();
  $('#st_tabs [data-t="ge"]').click();
  std.showModal();
  if (window.Parts) Parts.dress()
}
std.addEventListener('close', () => { capKey = null });
$('#st_tabs').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  $$('#st_tabs button').forEach(x => { x.classList.toggle('on', x === b); $('#st_' + x.dataset.t).hidden = x !== b });
  if (b.dataset.t === 'nw' && !AWAY) nwOpen();
  if (b.dataset.t === 'ai') aiOpen()
};
std.onchange = e => {
  const h = HK();
  if (e.target.id === 'hk_sec') h.sec = +e.target.checked;
  else if (e.target.id === 'hk_nav') h.nav = +e.target.checked;
  else if (e.target.id === 'dp_tags') h.tags = +e.target.checked; else if (e.target.id === 'dp_scr') h.scrTags = +e.target.checked; else return;
  putHK(h);
  renderLive()
};
$('#hk_map').onclick = e => {
  const b = e.target.closest('button[data-id]');
  if (!b) return;
  capKey = capKey === b.dataset.id ? null : b.dataset.id;
  drawMap()
};
$('#hk_reset').onclick = () => {
  const h = HK();
  h.keys = { ...DEFK };
  putHK(h);
  capKey = null;
  drawMap();
  renderLive()
};
document.addEventListener('keydown', e => {
  if (!capKey || !std.open) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.key === 'Escape') { capKey = null; return drawMap() }
  const h = HK();
  let k = e.key;
  if (k === 'Backspace' || k === 'Delete') k = '';
  else if (k.length !== 1 || /[1-9\s]/.test(k)) return toast('Use a letter, 0 or a symbol (1–9 pick verses, Space and arrows move slides)', 1);
  else k = k.toLowerCase();
  if (k) for (const id in h.keys) if (id !== capKey && h.keys[id] === k) {
    h.keys[id] = '';
    toast(keyName(k) + ' moved here from ' + ACT.find(a => a[0] === id)[1].replace(/ \(.*/, ''), 1)
  }
  h.keys[capKey] = k;
  putHK(h);
  capKey = null;
  drawMap();
  renderLive()
}, true);
// ---- screens
if (window.lamp && lamp.onOutputClosed) lamp.onOutputClosed(() => {
  desk = false;
  $('#out').textContent = 'Open';
  $('#out').classList.remove('on');
  renderMode();
  renderOut()
});
$('#out').onclick = async() => {
  if (!window.lamp) return alert('The output window opens in the LAMP app. In a browser, open /output.html in a second window.');
  const o = await lamp.toggleOutput();
  desk = false;
  $('#out').textContent = o ? 'Close' : 'Open';
  $('#out').classList.toggle('on', o);
  renderMode()
};
// ---- network (Settings > Connections and the QR code): the Mac as the host
let nwSel = 0, nwData = null, nwTimer = 0;
const nwUrls = d => [...d.nets.map(n => ({ u: n.url, t: n.label + ' · ' + n.ip })), ...(d.hostUrl ? [{ u: d.hostUrl, t: 'By name · ' + d.host }] : [])];
async function nwQr(el, u) { el.innerHTML = u ? await fetch('/api/qr?text=' + encodeURIComponent(u)).then(r => r.text()) : '' }
let nwSaid = '';
function nwDraw() {
  const d = nwData;
  if (!d) return;
  const L = nwUrls(d);
  if (nwSel >= L.length) nwSel = 0;
  $('#nw_list').hidden = L.length < 2;   // one address needs no choice
  if (!$('#nw_list').contains(document.activeElement)) $('#nw_list').innerHTML = `<span>Address</span> <select id="nw_sel">${L.map((x, i) => `<option value="${i}"${i===nwSel?' selected':''}>${E(x.t)}</option>`).join('')}</select>`;
  Join.draw(L.length ? L[nwSel].u : '');
  const c = d.clients, fw = d.fw, onWifi = d.nets.length && d.nets[0].kind === 'wifi', warn = [];
  if (fw && fw.blockAll) warn.push('<b style="color:var(--bad)">The Mac’s firewall is set to “Block all incoming connections”, so no phone can connect.</b> Turn it off in System Settings › Network › Firewall › Options.');
  else if (fw && fw.on) warn.push('The Mac’s firewall is on. If phones cannot connect, open System Settings › Network › Firewall › Options and make sure LAMP is set to “Allow incoming connections”.');
  if (!c.length && onWifi) warn.push('If a phone on this same Wi-Fi cannot open the page, the Wi-Fi is probably blocking devices from reaching each other (see below).');
  const bad = fw && fw.blockAll ? warn.shift() : '', html = (Join.lit ? '' : c.length ? c.length + ' phone' + (c.length > 1 ? 's' : '') + ' connected' : 'No phones connected yet.') + (bad && '<div style="margin-top:6px">' + bad + '</div>') + (warn.length ? '<details style="margin-top:8px"><summary>A phone cannot connect?</summary>' + warn.map(w => '<div style="margin-top:6px">' + w + '</div>').join('') + '</details>' : '');
  if (html !== nwSaid) $('#nw_ph').innerHTML = nwSaid = html   // this runs every few seconds: what is folded out stays
}
function nwNet() {
  const i = nwData && nwData.internet;
  $('#nw_int').innerHTML = !i ? 'Checking…' : i.online ? '<b style="color:var(--ok)">Online</b> (' + i.ms + ' ms)' : '<b style="color:var(--bad)">Offline</b>' + (i.why ? ' (' + E(i.why) + ')' : '') + '. YouTube and Canva will not work until the Mac is online.'
}
async function nwLoad(quick) {
  try {
    const d = await api('/api/net' + (quick ? '?quick=1' : ''));
    if (quick && nwData && nwData.internet) d.internet = nwData.internet;
    nwData = d;
    nwNet();
    nwDraw();
    General.own(d.own)
  } catch (e) { nwSaid = ''; $('#nw_ph').textContent = 'Could not read the network: ' + e.message }
}
function nwOpen() {
  $('#nw_win').hidden = $('#nw_win2').hidden = /Mac/.test(navigator.platform);
  nwData = null;
  $('#nw_int').textContent = 'Checking…';
  nwLoad(false);
  clearInterval(nwTimer);
  nwTimer = setInterval(() => { if (!std.open || $('#st_nw').hidden) return clearInterval(nwTimer); nwLoad(true) }, 3000)
}   // phones appear within seconds
$('#nw_test').onclick = () => { $('#nw_int').textContent = 'Checking…'; nwLoad(false) };
$('#nw_list').onchange = e => { nwSel = +e.target.value; e.target.blur(); nwDraw() };
$('#nw_open').onclick = () => window.lamp && lamp.openSharing ? lamp.openSharing() : alert('Open your computer’s settings. Mac: General, Sharing, Internet Sharing. Windows: Network and internet, Mobile hotspot.');
std.addEventListener('close', () => clearInterval(nwTimer));
// ---- v0.13 AI assistants (mcp.js): two switches and the lines to paste into each assistant
let aiData = null;
async function aiOpen() {
  window.gmOpen && gmOpen();
  try { aiData = await api('/api/ai') } catch { aiData = null }
  aiDraw()
}
function aiDraw() {
  const d = aiData;
  if (!d || !d.connect) { ['#ai_cd', '#ai_cc', '#ai_gm'].forEach(k => $(k).textContent = 'Could not reach LAMP.'); return }
  $('#ai_on').checked = !!d.on;
  $('#ai_edit').checked = !!d.edit;
  $('#ai_edit').disabled = !d.on;
  const c = d.connect,
    q = x => "'" + String(x).replace(/'/g, "'\\''") + "'",
    env = Object.entries(c.env || {}),
    cfg = JSON.stringify({ mcpServers: { lamp: { command: c.command, args: c.args, ...(env.length ? { env: c.env } : {}) } } }, null, 2);
  $('#ai_cd').textContent = cfg;
  $('#ai_gm').textContent = cfg;
  $('#ai_cc').textContent = 'claude mcp add ' + env.map(([k, v]) => '--env ' + k + '=' + v + ' ').join('') + 'lamp -- ' + q(c.command) + ' ' + c.args.map(q).join(' ')
}
$('#st_ai').onchange = async e => {
  if (e.target.id !== 'ai_on' && e.target.id !== 'ai_edit') return;
  try {
    aiData = await api('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ on: $('#ai_on').checked, edit: $('#ai_edit').checked }) })
  } catch {}
  aiDraw()
};
$('#st_ai').onclick = async e => {
  const b = e.target.closest('button[data-copy]');
  if (!b) return;
  const t = $(b.dataset.copy).textContent;
  try { await navigator.clipboard.writeText(t); b.textContent = 'Copied ✓' } catch {
    const r = document.createRange();
    r.selectNodeContents($(b.dataset.copy));
    getSelection().removeAllRanges();
    getSelection().addRange(r);
    b.textContent = 'Selected: press Cmd+C'
  }
  setTimeout(() => b.textContent = 'Copy', 2200)
};
async function qrDraw() {
  let d;
  try { d = await api('/api/net?quick=1') } catch { d = null }
  const L = d ? nwUrls(d) : [], sel = $('#qrsel');
  sel.innerHTML = L.map((x, i) => `<option value="${i}">${E(x.t)}</option>`).join('');
  sel.style.display = L.length > 1 ? '' : 'none';
  const show = async() => {
    const u = Join.coded((L[+sel.value] || {}).u || '');
    $('#qrurl').textContent = u || 'No network found. Connect the Mac to Wi-Fi or Ethernet (or switch on Internet Sharing), then press the QR button again.';
    await nwQr($('#qrimg'), u)
  };
  sel.onchange = show;
  await show();
  await qrWifi()
}
// the Wi-Fi of this place beside it, once one has been saved in Settings, Connections
async function qrWifi() {
  const w = window.General && General.wifi, on = !!w && !!w.at && !!w.names.length, s = $('#qrwfs');
  $('#qrwf').hidden = $('#qrn').hidden = !on;
  $('#qrh').textContent = I18N.t(on ? 'Then scan this code.' : 'Join the same Wi-Fi as this computer, then scan this code with the phone’s camera.');
  $('#qrd').style.width = on ? 'min(640px,94vw)' : '340px';
  if (!on) return;
  s.replaceChildren(...w.names.map(n => new Option(n, n)));
  s.value = w.at;
  s.onchange = async () => { await w.pick(s.value); qrWifi() };
  $('#qrwfi').innerHTML = await w.svg()
}
$('#qrb').onclick = async() => { await qrDraw(); $('#qrd').showModal() };
addEventListener('lamp-net', () => {
  nwSel = 0;
  if ($('#qrd').open) qrDraw();
  if (std.open && !$('#st_nw').hidden) nwLoad(true)
});
