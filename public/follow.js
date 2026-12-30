// Works out from the words heard (listen.js) where the service is: the next slide, another part of the song, another song of the open service, or a Bible verse named.
// It only answers; the main window (listen-ui.js) shows the answer or acts on it. No model: the words are laid beside the words of the slides, allowing for words misheard, left out or sung twice.
(function (root) {
  const cjk = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}', WORD = new RegExp(`[${cjk}]|(?:(?![${cjk}])[\\p{L}\\p{N}\\p{M}])+`, 'gu');
  const split = s => String(s || '').toLowerCase().replace(/['’‘]/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').match(WORD) || [];
  const SMALL = new Set('a an the and or of to in on is are am be it its i you we he she they my your our his her their me us him them for with that this so as at by oh ooh yeah will all'.split(' '));
  const worth = w => SMALL.has(w) ? .4 : 1;
  function near(a, b) {   // the same word, as far as an ear can tell
    if (a === b) return true; const n = Math.min(a.length, b.length), m = Math.max(a.length, b.length); if (n < 4 || m - n > 3) return false;
    if (a.slice(0, n) === b.slice(0, n)) return true;   // sing / singing, love / loves
    const most = m > 6 ? 2 : 1; if (m - n > most) return false;
    let row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) { const r = [i]; for (let j = 1; j <= b.length; j++) r[j] = Math.min(row[j] + 1, r[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = r; }
    return row[b.length] <= most;
  }
  // The best run of the words heard (T) within a slide (S): how strong it is, how many words fit, where in the slide it ended, and how many words were heard since
  function fit(T, S) {
    const none = { s: 0, w: 0, n: 0, end: -1, after: T.length }; let best = none, prev = Array(S.length + 1).fill(none);
    for (let i = 1; i <= T.length; i++) {
      const row = [none];
      for (let j = 1; j <= S.length; j++) {
        const d = prev[j - 1], hit = near(T[i - 1], S[j - 1]), v = worth(S[j - 1]), up = prev[j], left = row[j - 1];
        let c = hit ? { s: d.s + v, w: d.w + v, n: d.n + 1 } : { s: d.s - .5, w: d.w, n: d.n };
        if (up.s - .4 > c.s) c = { s: up.s - .4, w: up.w, n: up.n }; if (left.s - .4 > c.s) c = { s: left.s - .4, w: left.w, n: left.n };
        if (c.s <= 0) c = none; row.push(c);
        if (hit && c.s > best.s + 1e-9) best = { ...c, end: j - 1, after: T.length - i };   // of two equal places, the first
      }
      prev = row;
    }
    return best;
  }
  // what the recogniser makes of "slide" after "next", and the word "next" as a sentence of its own
  const SLIDE = /^(.*?) ?\b(next|nex|mix|mixed|neck|nest|necks|text|previous|last) (?:slides?|slight|flights?|strides?|sides?|slice|sly|slights?|slate|slime|sled|sliding|light|page|one|verse)( please| pls| now| thanks| thank you| can| lah| la| ah)?$/, NEXT = /^(?:(?:ok|okay|alright|and|right|so|yes) )?(?:next(?: next)?(?: please| pls| lah| la| ah| can)?|(?:can|please|go|move) (?:go )?next|move on|next one)$/;
  // Somebody speaks about the slides: which one do the words belong to? A line of it was said, or several of its own words (those that few other slides have).
  // The next slide needs least. Another one ahead needs more, and one that is past is only suggested
  function about(T, S, slides, at) {
    const big = w => !SMALL.has(w) && (w.length > 3 || !/^[a-z0-9]+$/.test(w)), sets = S.map(s => new Set(s.filter(big))), recent = T.slice(-18), few = Math.max(1, Math.floor(S.length / 4)), here = S[at] || []; let best = null;
    sets.forEach((set, i) => {
      if (i === at || !set.size) return; const next = i === at + 1;
      const own = [...set].filter(w => !here.some(x => near(x, w)) && sets.filter(x => x.has(w)).length <= few), said = own.filter(w => recent.some(x => near(x, w))).length;
      let line = 0; for (const l of String(slides[i]).split('\n')) { const L = split(l), n = L.filter(big).length; if (n < 2 || !L.some(w => own.includes(w))) continue; const g = fit(T, L); if (g.n >= Math.ceil(L.length * .75) && g.s >= L.reduce((a, w) => a + worth(w), 0) * .7 && g.after <= 8) line = Math.max(line, n); }
      const s = line * 1.5 + said + (next ? 1.5 : 0), sure = next ? line >= 2 || said >= Math.min(3, Math.max(2, own.length)) : i > at && (line >= 3 || said >= 5), maybe = sure || line >= 2 || said >= (next ? 2 : 4);
      if (maybe && (!best || s > best.s)) best = { kind: 'slide', i, sure, s };
    });
    return best && { kind: best.kind, i: best.i, sure: best.sure };
  }
  // slides: the words on each slide of what is live, in order; at = the slide showing
  function make() {
    let done = [], part = [], from = 0, raw = '', rawPart = '', sung = 0, last = '';   // last: the sentence heard last
    const all = () => done.concat(part);
    return {
      hear(text, final) {
        if (final) { done = done.concat(split(text)); part = []; raw = (raw + ' ' + text).slice(-400); rawPart = ''; if (done.length > 400) { const cut = done.length - 200; done = done.slice(cut); from = Math.max(0, from - cut); } } else { part = split(text); rawPart = text; }
        from = Math.min(from, all().length); last = String(text).trim().split(/[.?!;:,]+\s+/).pop();   // the settled words are often fewer than the first guess: what comes next must still count as new
      },
      moved() { from = all().length; sung = 0; },   // another slide: only what is heard from now on says when to leave it
      clear() { done = []; part = []; from = 0; sung = 0; raw = rawPart = last = ''; },
      since: n => all().slice(Math.max(from, all().length - n)).join(' '),   // the words heard since the slide changed
      tail: (n = 9) => (raw + ' ' + rawPart).trim().split(/\s+/).slice(-n).join(' '),
      // place: the book and chapter that is live, { ref: 'John 3', digits }, so that "verse 18" is enough. asks: "next slide, please" counts. talk: somebody speaks about these slides and does not read them out
      look({ slides = [], at = 0, others = [], refs, place, asks, talk }) {
        const heard = all(), T = heard.slice(Math.max(from, heard.length - 24)), S = slides.map(split);
        // a verse named just now
        const named = refs ? refs((raw + ' ' + rawPart).trim().split(/\s+/).slice(-14).join(' ')) : [], full = named[named.length - 1] || '';
        if (place) {
          const m = [...place.digits(T.slice(-12).join(' ')).matchAll(/(?:\bchapter (\d+) )?\bverses? (\d+)(?: (?:(?:to|through|until|and) )?(?:verse )?(\d+))?\b/g)].pop();
          if (m && !new RegExp('[:–-]' + m[2] + '\\b').test(full)) return { kind: 'ref', ref: (m[1] ? place.ref.replace(/\d+$/, m[1]) : place.ref) + ':' + m[2] + (+m[3] > +m[2] ? '-' + m[3] : ''), v: m[1] && m[1] !== /\d+$/.exec(place.ref)[0] || +m[3] > +m[2] ? 0 : +m[2] };
        }
        if (full) return { kind: 'ref', ref: full, ...(named.alt ? { alt: named.alt } : {}) };
        // "next slide, please". "On the next slide we see" is not a request; when that is not certain it is only suggested
        if (asks) {
          const S9 = T.slice(-9).join(' '), m = SLIDE.exec(S9), one = !m && /(?:^| )(?:next|on)(?: next)?( please| pls| lah| la| ah| can| one)?$/.exec(S9) && NEXT.test(split(last).join(' ')), lead = m && m[1].replace(/ ?\bthe$/, '').split(' ').pop(), dir = one || m && !/^(?:previous|last)$/.test(m[2]) ? 1 : -1;
          // sure: at once. Otherwise the main window waits for a short pause, in case the sentence goes on
          if ((m || one) && !(m && /^(?:last|text|neck|nest|necks|mix|mixed)$/.test(m[2]) && !/^(?:slides?|slight)$/.test(S9.replace(/( please| pls| now| thanks| thank you| can| lah| la| ah)$/, '').split(' ').pop())) && !(m && / one$/.test(m[0]) && m[1]) && !(m && /^(?:on|in|this|that|of|for|a|my|our|your|his|her|their)$/.test(lead))) return { kind: 'slide', i: Math.max(0, Math.min(slides.length - 1, at + dir)), dir, asked: true, sure: !!m && (!!m[3] || lead === 'to' || !m[1]) };
        }
        if (talk) return about(heard.slice(Math.max(from, heard.length - 30)), S, slides, at);
        const none = { s: 0, w: 0, n: 0, end: -1, after: 99 }, cur = S[at] && S[at].length ? fit(T, S[at]) : none, next = S[at + 1] && S[at + 1].length ? fit(T, S[at + 1]) : none, len = (S[at] || []).length; sung = Math.max(sung, cur.n);
        const on = (f, i) => f.end >= S[i].length - 1 && f.after <= 1 && S[i + 1] ? i + 1 : i;   // that slide has been sung to its end as well
        if (S[at + 1] && len) {
          // the end of this slide is being sung, or the next one already is
          const need = Math.min(3, len), ends = c => c.end >= len - (len > 7 ? 2 : 1) && c.after <= 1 && c.n >= need && c.s >= Math.min(2, len * .5), late = ends(cur) ? cur : fit(T.slice(-8), S[at]);   // or its last line once more
          if (ends(late)) return { kind: 'slide', i: at + 1, sure: late.n >= Math.min(4, len) && late.s >= Math.min(2.4, len * .6) };
        }
        if (next.n >= 3 && next.s >= 2 && next.s > cur.s + .5 && next.after <= 2) return { kind: 'slide', i: on(next, at + 1), sure: next.s >= 2.6 };
        // another part of the song: more words are needed; of several the same, the nearest one ahead, or the one just sung if nothing of this slide was (the chorus again)
        let hop = null; S.forEach((s, i) => { if (i === at || i === at + 1 || !s.length) return; const f = fit(T, s), d = sung < 3 ? (i < at ? at - i : S.length + i - at) : i > at ? i - at : S.length + at - i; if (f.after <= 2 && (!hop || f.s > hop.f.s + .01 || Math.abs(f.s - hop.f.s) <= .01 && d < hop.d)) hop = { i, f, d }; });
        if (hop && hop.f.n >= 4 && hop.f.s >= 2.6 && hop.f.s > cur.s + 1 && hop.f.s > next.s + .8) return { kind: 'slide', i: on(hop.f, hop.i), sure: hop.f.s >= 3.4 && hop.f.n >= 5 };
        // another song of the service: its title, or a line of it
        const here = Math.max(cur.s, next.s, hop ? hop.f.s : 0), R = heard.slice(-12); let best = null;
        for (const o of others) {
          const t = split(o.title), f = t.length > 1 ? fit(R, t) : none; if (f.n === t.length && f.s >= t.reduce((a, w) => a + worth(w), 0) - .05 && f.s >= 1.4 && f.after <= 3 && f.s > here && (!best || f.s > best.s)) best = { s: f.s, o, i: 0 };
          (o.slides || []).forEach((x, i) => { const g = fit(R, split(x)); if (g.n >= 4 && g.s >= 3 && g.after <= 2 && g.s > here + 1 && (!best || g.s > best.s + .01)) best = { s: g.s, o, i }; });
        }
        return best && { kind: 'item', n: best.o.n, title: best.o.title, i: best.i };
      },
    };
  }
  const F = { make, fit, split, near }; if (typeof module === 'object') module.exports = F; else root.Follow = F;
})(this);
