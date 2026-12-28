// LAMP in other languages. English stays in the pages; this swaps each text for its translation as it appears on screen.
// The words are in /lang/<code>.json: { "English": "translation" }, where {} stands for a number or a name.
// Songs, slides, Bible text and names the user typed are never translated: see SKIP.
(() => {
  const SKIP = 'script,style,textarea,svg,.mon,.ly,.ln,.chip,.card,.row .rt,[contenteditable],[data-raw],#clk,#bat,#qr,.am.u,.am.a,#wrap,#nst,#ttl,#body,#title,#slist button,#plist button,#slides .sl,.row>div>b,.mc .nm,.cvd,.bkh,.bh,.vh,.stg,#pvt,#lvt,#mg_qs button', ATTR = ['title', 'placeholder', 'aria-label'], root = document.documentElement;
  const NAMES = { '': 'English', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文', ms: 'Bahasa Melayu', id: 'Bahasa Indonesia', ta: 'தமிழ்', vi: 'Tiếng Việt', km: 'ភាសាខ្មែរ' };
  let lang = '', words = null, forms = [];
  const texts = new WeakMap(), attrs = new WeakMap(), seen = new Set();   // what each place said in English
  const tidy = s => s.replace(/[\uFE0E\uFE0F]/g, '').replace(/\s+/g, ' ').trim();
  function say(s) {
    if (!words || !/[A-Za-z]{2}/.test(s)) return s;
    const k = tidy(s), pre = s.match(/^\s*/)[0], post = s.match(/\s*$/)[0]; if (words[k]) return pre + words[k] + post;
    for (const [re, to] of forms) { const m = re.exec(k); if (m) { let i = 0; return pre + to.replace(/\{(\d?)\}/g, (_, n) => { return m[n ? +n : ++i] || ''; }) + post; } }
    if (window.I18NMISS) window.I18NMISS.add(k);   // for the test that looks for missing translations
    return s;
  }
  // a longer message: whole, else line by line
  const T = s => { s = String(s); const w = say(s); return w !== s ? w : s.split('\n').map(say).join('\n'); };
  const free = el => !el || (el.closest && el.closest(SKIP));
  function text(n) {
    const was = texts.get(n), src = was && was.out === n.data ? was.src : n.data; if (!was && !words) return; if (free(n.parentElement)) return;
    const p = n.parentElement; if (p.tagName === 'OPTION') { if (!p.hasAttribute('value')) p.setAttribute('value', p.text);   // its value must stay in English
      else if (!was && p.value === src && p.closest('[data-names]')) return; }   // a font, theme or version
    const out = say(src); texts.set(n, { src, out }); if (out !== src || was) seen.add(new WeakRef(n)); if (n.data !== out) n.data = out;
  }
  function attr(el) {
    if (free(el) && !(el.tagName === 'TEXTAREA')) return;
    for (const a of ATTR) { const v = el.getAttribute(a); if (!v) continue; const all = attrs.get(el) || {}, was = all[a], src = was && was.out === v ? was.src : v; if (!was && !words) continue;
      const out = say(src); all[a] = { src, out }; attrs.set(el, all); if (v !== out) el.setAttribute(a, out); }
  }
  function walk(n) {
    if (n.nodeType === 3) return text(n); if (n.nodeType !== 1) return;
    if (n.matches('script,style')) return; attr(n); if (n.matches(SKIP)) return;
    for (const x of n.querySelectorAll('[title],[placeholder],[aria-label]')) attr(x);
    const w = document.createTreeWalker(n, 4), l = []; while (w.nextNode()) l.push(w.currentNode); l.forEach(text);
  }
  const mo = new MutationObserver(l => { if (!words) return; for (const m of l) { if (m.type === 'childList') m.addedNodes.forEach(walk); else if (m.type === 'characterData') text(m.target); else attr(m.target); } });
  const watch = () => mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR });
  async function set(l) {
    l = NAMES[l] ? l : ''; if (l === lang) return; lang = l; try { localStorage.glang = l; } catch {}
    const got = l ? await fetch('/lang/' + l + '.json').then(r => r.ok ? r.json() : null, () => null) : null; if (l !== lang) return;
    words = null; walk(document.body);   // back to English first
    words = got; forms = got ? Object.entries(got).filter(([k]) => k.includes('{}')).sort((a, b) => b[0].length - a[0].length).map(([k, v]) => [new RegExp('^' + k.split('{}').map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)') + '$'), v]) : [];
    root.lang = l || 'en-GB'; root.classList.toggle('tr', !!words); if (words) walk(document.body);
    dispatchEvent(new Event('lamplang'));
  }
  for (const k of ['alert', 'confirm', 'prompt']) { const f = window[k]; if (f) window[k] = (s, ...r) => f.call(window, s == null ? s : T(s), ...r); }
  window.I18N = { set, t: T, NAMES, get lang() { return lang; } };
  const go = () => { watch(); let l = ''; try { l = localStorage.glang || ''; } catch {} if (l) set(l); };
  document.body ? go() : addEventListener('DOMContentLoaded', go);
})();
