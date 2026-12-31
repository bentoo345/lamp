// The music director (MD) on the musicians' page. The MD plays an instrument, so: one thing at a time (Sections, Chords or Songs) in large buttons, with four quick messages and the voice button always in the same place.
// On an iPad the MD's own chart stays beside or above the panel; on a phone the panel fills the screen. The rest is in the corner menu (corner.js).
// Shown only while MD mode is on in LAMP; it opens with the MD's own PIN. What a tap does is decided on the computer: server/md.js, and server/voice.js for the voice.
window.MD = (() => {
  if (window !== top) return { on: () => false, signed: () => false, here: () => false, band() {}, state() {}, mark() {}, heard() {}, metro() {}, room() {} };   // the preview in Settings
  const css = document.createElement('style'), E = Chords.esc, T = t => I18N.t(t), $q = s => document.querySelector(s);
  let pin = '', st = null, last = '', key = '', keyFor = '', open = false, busy = 0, row = false, list = [], when = '', bass = false, tab = 'cue', edit = false, turn = null, sent = 0, taps = [], items = null, ok = false, err = '', asking = false;
  let pick = null, done = null, want = null;   // pick: the chord of the chart that is to be changed, { sec, from, at, one }. done: the change made last, which "More" goes on with. want: LAMP heard "D to G" and there are several: { sec, from, to }
  const keep = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} }, kept = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  css.textContent = `#mdp,:is(#mdl0,#ldp){font:16px -apple-system,BlinkMacSystemFont,Inter,sans-serif}:is(#mdp,:is(#mdl0,#ldp)) :is(button,select){font:inherit;color:#f2f3f5;background:#2a2e37;border:1px solid #3d434e;border-radius:14px;min-height:54px;padding:0 12px;touch-action:manipulation;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;-webkit-appearance:none;appearance:none;transition:transform .35s var(--spr,ease),background .15s}
:is(#mdp,:is(#mdl0,#ldp)) button:active{transform:scale(.955);filter:brightness(1.3);transition-duration:.08s}#mdp .on{background:var(--md);color:#06211c;border-color:var(--md);font-weight:700}
#mdp{position:fixed;left:0;right:0;bottom:0;z-index:55;background:#191c21;border-top:1px solid #353a44;display:grid;grid-template:"h" auto "b" auto "g" minmax(0,1fr) "a" auto "t" auto/minmax(0,1fr);max-height:60vh}
#mdh{grid-area:h;display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top,0px)) 12px 6px}#mdh div{flex:1;min-width:0}#mdh p{margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#mdh .big{font-size:25px;font-weight:800;line-height:1.2}#mdh .big small{font-size:17px;font-weight:600;color:var(--m)}#mdh .sub{font-size:14px;color:var(--m)}#mdp #mdm{min-height:44px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;display:flex;align-items:center;gap:8px;border-radius:22px}#mdm svg{width:24px;height:24px;margin-left:-2px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;overflow:visible}#mdm .mtp{position:relative;width:24px;height:24px;margin-left:-2px}#mdm .mtp svg{position:absolute;inset:0;margin:0}#mdm .arm{transform-origin:12px 16px;transform:rotate(28deg);transition:transform .3s ease-in-out;will-change:transform}#mdp .bts i{width:10px;height:10px;border-radius:50%;background:currentColor;opacity:.35;transition:transform .3s var(--spr,ease),opacity .3s}
#mdp .mt{display:grid;gap:10px;justify-items:center}#dial{position:relative;width:min(250px,64vw,34vh);min-width:150px;aspect-ratio:1;touch-action:none;cursor:grab;-webkit-user-select:none;user-select:none;transition:transform .5s var(--spr,ease)}#dial.hold{transform:scale(1.05);cursor:grabbing}#dial svg{width:100%;height:100%;transform:rotate(-90deg);overflow:visible}#dial circle{fill:none;stroke:#2a2e37;stroke-width:9;stroke-linecap:round}#dial .arc{stroke:var(--md);transition:stroke-dashoffset .35s var(--spr,ease)}#dial.hold .arc{transition:none}#dial .halo{stroke:var(--md);stroke-width:3;opacity:0}#dial .halo.hit{animation:halo .5s ease-out}#dial .halo.hit.a{stroke:#fff}@keyframes halo{from{opacity:.9;r:44px}to{opacity:0;r:56px}}#dial div{position:absolute;inset:0;display:grid;place-content:center;text-align:center;pointer-events:none}#dial b{font-size:clamp(44px,9vh,68px);line-height:1;font-weight:800;font-variant-numeric:tabular-nums}#dial small{color:var(--m);font-size:14px;margin-top:4px}#mdp .bts{display:flex;gap:9px;justify-content:center;margin-top:10px}#mdp .bts i.hit{opacity:1;color:var(--md);transform:scale(1.5);transition-duration:.04s}#mdp .bts i.hit.a{color:#fff}#mdp .mc{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;width:100%}#mdp .mc .w{grid-column:1/-1;font-weight:700;font-size:18px;min-height:60px}
#mdp .st{display:grid;grid-template-columns:1fr 58px 84px 58px;gap:8px;align-items:center}#mdp .st b{text-align:center;font-variant-numeric:tabular-nums}#mdp .li :is(.st,.sg2) button{text-align:center}#mdp .st button{font-size:22px;font-weight:700;padding:0}
#mdg{grid-area:g;min-height:0;overflow:auto;padding:10px 10px 4px;display:grid;gap:8px;align-content:start;grid-template-columns:minmax(0,1fr)}
#mda{grid-area:a;padding:6px 10px 8px;display:grid;gap:8px}#mdq{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}#mdp #mdq button{padding:0 2px;font-size:15px;font-weight:600;line-height:1.15;background:#22262e}#mdp #mdq button.sent{background:#ffd23f;color:#14161a;border-color:#ffd23f}
#mdr{display:flex;gap:8px}#mdp #mdk{flex:1;min-width:0;min-height:64px;display:flex;align-items:center;justify-content:center;gap:10px;font-weight:700;font-size:17px;background:#22403b;border-color:#2f6b61;touch-action:none}#mdk svg{flex:none;width:24px;height:24px}#mdk span{min-width:0;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-height:1.2}#mdp #mdk.live{background:#e5484d;border-color:#ff8a8d;color:#fff;box-shadow:0 0 0 5px #e5484d40}#mdp #mdk.said{background:#22262e;border-color:var(--md)}#mdp #mdk.miss{background:#22262e;border-color:#ff8a7a}#mdp #mdk.off{filter:grayscale(1)}#mdp #mdu{flex:0 0 96px;font-weight:700}
#mdb{grid-area:b;padding:4px 10px 2px;display:grid;gap:6px}#mdb>div{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:2px 0}#mdp #mdb button{flex:none;min-height:44px;border-radius:22px;padding:0 14px;font-size:16px;white-space:nowrap}#mdp #mdb .who{background:#22262e;border:2px solid var(--c)}#mdp #mdb .who b{color:var(--c)}#mdp #mdb .who.on{background:var(--c);color:#14161a}#mdp #mdb .who.on b{color:inherit}#mdp #mdb .x{color:#a8b0bd}
#mdt{grid-area:t;display:flex;gap:4px;border-top:1px solid #2c313a;padding:4px 70px calc(6px + env(safe-area-inset-bottom,0px)) 8px}#mdp #mdt button{flex:1;border:0;border-radius:14px;background:none;color:#a8b0bd;min-height:50px;padding:0 4px}#mdp #mdt button.on{background:#37c5ab26;color:#5fe0c8;font-weight:700}
#mdp .cs{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:8px}#mdp .cs span{white-space:nowrap}#mdp .cs button{min-height:72px;padding:4px 6px;font-size:19px;font-weight:700;line-height:1.15;border:2px solid var(--c)}#mdp .cs button.at{background:var(--c);color:#14161a}#mdp .cs button.nx{border-style:dashed;border-width:3px}#mdp .cs small{display:block;font-size:13px;font-weight:600}
#mdn{display:grid;grid-template-columns:1.7fr .8fr .9fr;gap:8px}#mdp .sg2{display:flex}#mdp .sg2 button{flex:1;padding:0 6px}#mdp .sg2 button:first-child{border-radius:14px 0 0 14px}#mdp .sg2 button:last-child{border-radius:0 14px 14px 0;border-left:0}#mdp .sg2 button:only-child{border-radius:14px;border-left:1px solid #3a404b}
#mdp .pd{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}#mdp .pd button{min-height:74px;padding:2px 0;font-size:27px;font-weight:800;line-height:1.1;color:#fff}#mdp .pd small{display:block;font-size:16px;font-weight:700;color:#5fe0c8;margin-top:2px}#mdp .pd .on{color:#06211c}#mdp .pd .on small{color:inherit}#mdp .pd .f{font-size:17px;font-weight:600}
#mdp .hc{display:grid;grid-template-columns:repeat(auto-fill,minmax(78px,1fr));gap:6px}#mdp .hc small{display:block;font-size:13px;font-weight:500;color:#cfd3da;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.2}#mdp .hc .nw small{color:inherit}#mdp .hc button{min-width:0;padding:2px 4px;min-height:56px;line-height:1.1;font-size:20px;font-weight:800;color:#ffc857;background:#2b2618;border-color:#6a5626}#mdp .hc button.nw{background:var(--md);color:#06211c;border-color:var(--md)}#mdp .hc button{position:relative}#mdp .hc button.dim{opacity:.3}#mdp .hc i{position:absolute;left:-4px;top:-6px;min-width:22px;border-radius:11px;background:#fff;color:#14161a;font:700 14px/22px inherit;font-style:normal;text-align:center}#mdp .hc button.pk{outline:3px solid #fff;outline-offset:-1px}
#mdp .ed{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}#mdp .m{font-size:14px;color:#a8b0bd;text-transform:none;margin:0}#mdp .li{display:grid;gap:8px}#mdp .li button{text-align:left;font-weight:600}#mdp .li .m{margin-top:6px}#mdp label{display:flex;gap:10px;align-items:center;justify-content:space-between}
#mdp .err,:is(#mdl0,#ldp) .err{color:#ff8a7a;margin:0;min-height:1.3em}
#mkp{padding:16px;font:16px -apple-system,BlinkMacSystemFont,Inter,sans-serif;color:#f2f3f5}#mkp p{margin:0 0 4px}#mkp .m{font-size:14px;line-height:1.4;text-transform:none;margin:0;color:#a8b0bd}#mkp h4{margin:16px 0 7px;font-size:14px;font-weight:600;color:#a8b0bd}#mkp button{font:inherit;color:#f2f3f5;background:#ffffff1a;border:0;border-radius:14px;min-height:44px;padding:0 13px;touch-action:manipulation;-webkit-tap-highlight-color:transparent}#mkp button:active{background:#fff3}#mkp .cp{display:flex;flex-wrap:wrap;gap:6px}#mkp .cp button{font-weight:700}#mkp .cp button:has(i){padding-right:7px;display:inline-flex;align-items:center;gap:8px}#mkp .cp i{flex:none;width:24px;height:24px;border-radius:12px;background:#e5484d;position:relative}#mkp .cp i::after{content:"";position:absolute;left:6px;top:11px;width:12px;height:2px;border-radius:1px;background:#fff}#mkp .cp .s{touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;cursor:grab}#mkp .cp .s.mv{position:relative;z-index:2;box-shadow:0 6px 18px #000a;cursor:grabbing;opacity:.95}#mkp .cp .w{font-size:15px}#mkp .cp .w.on{background:#f2f3f5;color:#14161a}#mkp .cp .w.has::after{content:"";display:inline-block;width:7px;height:7px;border-radius:4px;background:#ffc857;margin-left:6px;vertical-align:2px}#mkp .cp+textarea{margin-top:9px}#mkp .cp .s{color:#14161a;background:var(--c)}#mkp .cp .a{background:none;box-shadow:0 0 0 1.5px var(--c) inset;color:var(--c)}#mkp .cp+.cp{margin-top:10px}#mkp .ln2{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}#mkp .ln2 button{font-size:14px}#mkp textarea{width:100%;font:16px/1.35 -apple-system,BlinkMacSystemFont,Inter,sans-serif;color:#f2f3f5;background:#0004;border:1px solid #fff3;border-radius:14px;padding:10px 12px;resize:none;display:block}#mkp .ok{width:100%;min-height:52px;margin-top:16px;font-weight:700;background:var(--md);color:#06211c}#mkp .err{color:#ff8a7a}
.mdtag{display:inline-block;background:var(--md);color:#06211c;font-weight:800;border-radius:6px;padding:1px 8px;letter-spacing:.04em}#top .mdtag{display:none}body.mdo #top .mdtag{display:inline-block}.ch.pk{outline:3px solid #fff;outline-offset:2px;border-radius:.2em}body.mdo .ch{cursor:pointer}
body.mdo :is(#cued,#mb){display:none}body.mdo #top{margin:0}body.mdo #bandmsg{top:0!important;bottom:auto!important}body.mdo.own #bandmsg{display:none}#mdp .m b{margin-left:.3em}
:is(#mdl0,#ldp){position:fixed;inset:0;z-index:90;background:#14161a;overflow:auto;text-align:center}:is(#mdl0,#ldp)>div{max-width:330px;margin:0 auto;padding:7vh 12px 30px}:is(#mdl0,#ldp) .big{display:grid;place-items:center;width:84px;height:84px;margin:0 auto;border-radius:24px;background:var(--md);color:#06211c;font-size:32px;font-weight:800}:is(#mdl0,#ldp) h2{margin:18px 0 6px;font-size:24px}:is(#mdl0,#ldp) p{margin:0 0 20px;color:var(--m);line-height:1.45}
:is(#mdx,#ldx){position:relative;display:grid;grid-template-columns:repeat(3,1fr) 2px repeat(3,1fr);gap:8px}:is(#mdx,#ldx) i{font:600 26px/53px Inter,system-ui,sans-serif;height:56px;border:1.5px solid #3a3f49;border-radius:12px;background:#1d2026}:is(#mdx,#ldx) i:nth-of-type(4){grid-column:5}:is(#mdx,#ldx) i.at{border-color:var(--md);box-shadow:0 0 0 3px #37c5ab33}:is(#mdx,#ldx).no{animation:mdno .35s}@keyframes mdno{25%{transform:translateX(-7px)}50%{transform:translateX(6px)}75%{transform:translateX(-4px)}}
:is(#md_pin,#ld_pin){position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:16px;z-index:1}:is(#mdl0,#ldp) :is(#md_ok,#ld_ok){width:100%;margin:18px 0 0;background:var(--md);color:#06211c;border:0;font-weight:700}:is(#mdl0,#ldp) :is(#md_ok,#ld_ok):disabled{background:#1d2026;color:var(--m)}:is(#mdl0,#ldp) :is(#md_no,#ld_no){background:none;border:0;color:var(--m);margin-top:8px}
@media(prefers-reduced-motion:reduce){:is(#mdx,#ldx).no{animation:none}#mdp button{transition:none}}
@media(orientation:landscape) and (min-width:640px) and (min-height:500px){#mdp{left:auto;top:0;width:min(390px,42vw);max-height:none;border-top:0;border-left:1px solid #353a44}#mdg{align-content:safe center}#mdh .big{font-size:20px}body.mdo{padding-right:min(390px,42vw)}}
@media(max-width:599px),(max-height:499px){#mdp{top:0;max-height:none;border:0}body.mdo :is(#bar,#over,#body,#gz,#vw){display:none}body.mdo #bandmsg{font-size:22px!important}#mdp #mdk{min-height:78px}}
@media(max-width:599px) and (min-height:500px){#mdp.cue #mdg{grid-template-rows:minmax(min-content,1fr)}#mdp.cue .cs{grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:minmax(56px,1fr);height:100%;max-height:calc(var(--r)*128px);align-self:end}#mdp.cue .cs button{min-height:56px}#mdp .pd button{min-height:min(74px,10.5vh)}#mdp.cue .cs button{font-size:21px}#mdp #mdq button{min-height:52px}#mdp #mdk{min-height:66px}}
@media(max-width:599px) and (min-height:500px) and (max-height:720px){#mdp.busy:not(.ask) #mdr,#mdp.ask #mdq{display:none}#mdp.ask #mdk{min-height:52px}#dial{width:min(200px,27vh)}#mdp .hc button{min-height:46px}#mdp.busy .sg2 button{min-height:44px;font-size:14px}#mdp.busy .pd button{min-height:50px;font-size:23px}#mdp.busy .pd small{font-size:14px;margin:0}#mdp.busy #mdg{gap:6px;padding-top:4px}#mdp.busy .mc button{min-height:46px}}
#mdn button{white-space:nowrap}#mdn>button{padding:0 4px}
@media(max-height:499px){#mdn .sg2 button{font-size:14px;padding:0 3px}#mdp{grid-template:"h h" auto "b b" auto "g a" minmax(0,1fr) "t t" auto/minmax(0,1fr) min(300px,38vw)}#mdh{padding-top:6px;padding-bottom:0}#mdh .big{font-size:20px}#mdg{gap:6px;padding:6px 10px;padding-left:calc(10px + env(safe-area-inset-left,0px))}#mda{align-content:start;padding-right:calc(10px + env(safe-area-inset-right,0px))}#mdq{grid-template-columns:1fr 1fr}#mdr{min-height:0}#mda{padding-top:0;gap:6px}#mdp #mdk{min-height:54px}#mdp .mt{grid-template-columns:auto 1fr;align-items:center}#dial{width:min(170px,48vh);min-width:130px}#dial b{font-size:40px}#mdp .mc .w{min-height:44px}:is(#mdp) :is(button,select){min-height:44px}#mdp .cs button{min-height:54px}#mdp .pd button{min-height:54px;font-size:21px}#mdp .pd small{font-size:14px}#mdp #mdt button{min-height:42px}#mdp .hc button{min-height:46px}:is(#mdl0,#ldp)>div{padding-top:12px}:is(#mdl0,#ldp) .big{display:none}}`;
  const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="2.500" width="6" height="11.500" rx="3" fill="currentColor"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3.500"/></svg>', MTR = '<span class="mtp"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.200 3h5.600L19 21H5zM6.200 16h11.600"/></svg><svg class="arm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4"/></svg></span>', QUICK = ['Lower', 'Higher', 'Speed up', 'Slow down'];
  const box = document.createElement('div'), login = document.createElement('div'); box.hidden = login.hidden = true; box.id = 'mdp'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Music director'); login.id = 'mdl0'; login.setAttribute('role', 'dialog'); login.setAttribute('aria-label', 'Music director');
  box.innerHTML = `<div id="mdh"><div><p class="big" data-raw></p><p class="sub" data-raw></p></div><button id="mdm"></button></div><div id="mdb" hidden></div><div id="mdg"></div><div id="mda"><div id="mdn"></div><div id="mdr"><button id="mdk" class="idle">${MIC}<span></span></button><button id="mdu" hidden></button></div><div id="mdq">${QUICK.map((t, i) => `<button data-a="t:${i}">${t}</button>`).join('')}</div></div><div id="mdt"></div>`;
  document.head.append(css); document.body.append(box, login); { const t = document.createElement('span'); t.className = 'mdtag'; t.textContent = 'MD'; $q('#top').prepend(t); }
  login.innerHTML = `<div><div class="big" aria-hidden="true">MD</div><h2>Music director</h2><p>Type the MD’s PIN. It is in LAMP, under Settings, Connections, Music director.</p><div id="mdx"><i></i><i></i><i></i><i></i><i></i><i></i><input id="md_pin" type="text" inputmode="numeric" autocomplete="off" maxlength="6" aria-label="PIN, six digits"></div><button id="md_ok" disabled>Connect</button><button id="md_no">Back to chords</button><p class="err" role="alert"></p></div>`;
  pin = kept('lmdp'); when = 'next'; const pedal = { r: 'next', l: 'again', ...JSON.parse(kept('lmdf') || '{}') };
  const take = () => { const m = /^#md=(\d{6})$/.exec(location.hash); if (m) { pin = m[1]; ok = false; history.replaceState(null, '', location.pathname + '#md'); } open = Corner.at() === 'md'; }; take();   // the address says whether this is the MD's page
  const small = () => matchMedia('(max-width:599px),(max-height:499px)').matches;   // a phone: no chart, only buttons

  async function call(o) {
    busy++; try {
      const r = await (await fetch('/api/remote', { method: 'POST', body: JSON.stringify({ ...o, as: 'md', pin }) })).json();
      err = r.error || ''; if (r.denied) { ok = false; pin = ''; keep('lmdp', null); metro(); } return r;
    } catch { err = 'Cannot reach LAMP. Check the Wi-Fi.'; return { error: err }; } finally { busy--; draw(); }
  }
  const act = o => { if (navigator.vibrate) navigator.vibrate(12); return call(o); };
  async function enter() { const r = await call({ do: 'list' }); if (!r.error) { ok = true; items = r.items; keep('lmdp', pin); metro(); } last = ''; draw(); return ok; }

  // ---- the PIN: six boxes, as on the phone remote
  const P0 = login.querySelector('#md_pin'), X0 = login.querySelector('#mdx');
  const { boxes, no } = Corner.pin(P0, X0, login.querySelector('#md_ok'), () => { err = ''; login.querySelector('.err').textContent = ''; }, () => connect());
  async function connect() { const v = boxes(); if (v.length < 6 || asking) return; asking = true; pin = v; const yes = await enter(); asking = false; P0.value = ''; boxes(); if (yes) return; no(); }
  login.querySelector('#md_ok').onclick = connect; login.querySelector('#md_no').onclick = () => leave();
  const leave = () => Corner.go('chords');
  addEventListener('lamp-page', () => { take(); err = ''; pick = null; tab = 'cue'; mark(); if (open && pin && !ok) enter(); draw(); render(); });

  // ---- what there is to press
  const song = () => st && st.song, parts = () => song() ? Chords.parts(song().src || song().body) : [], slides = () => song() ? Chords.live(song().body) : [];
  const now = () => { const x = Chords.sections(slides()).filter(x => !x.empty && x.i <= st.slide).pop(); return x ? x.name : ''; }, next = () => { const x = Chords.sections(slides()).find(x => !x.empty && x.i > st.slide); return x ? x.name : ''; };
  // 1 to 7 in the key, also when it is a minor key: the way LAMP writes numbers elsewhere
  const pad = () => Chords.diatonic(key).map(c => ({ c, n: Chords.nash(c, key) })).sort((a, b) => parseInt(a.n) - parseInt(b.n));
  const look = c => { if (P.nash) return Chords.fmt(Chords.nash(c, key)); const n = (P.t || 0) - (P.cp || 0); return Chords.fmt(Chords.lent(c, n, Chords.useFlat(key, n))); };   // as this musician reads chords, with capo and own key
  const send = () => { done = null; return act({ do: 'chords', key, list, row }); }, sect = kind => () => { act({ do: 'section', kind, now: when === 'now' }); when = 'next'; };
  const ACTS = { next: ['Next slide', () => act({ do: 'step', d: 1 })], prev: ['Previous slide', () => act({ do: 'step', d: -1 })], again: ['This section again', () => act({ do: 'again' })], chorus: ['Chorus', sect('chorus')], verse: ['Verse', sect('verse')], bridge: ['Bridge', sect('bridge')], talk: ['Voice command', () => { if (Ear.can && !Ear.on) return Ear.start(); if (offer()) return; line({ type: 'talk', on: true, tap: true, later: when === 'next', far: Ear.on, pick: picked() }); Ear.down(); }], loop: ['Loop this section', () => act({ do: 'loop', on: !st.loop })], countin: ['Count in', () => act({ do: 'countin' })], chart: ['Back to the chart', () => chart()], none: ['Nothing', () => {}] };
  const chart = () => { list = []; row = bass = edit = false; return send(); };

  // ---- the chords of the section that is live, each once, to change one of them in everybody's chart
  const secNow = () => { const s = slides().slice(st.slide).find(x => !x.empty); return s ? s.name : ''; };
  const chips = () => { const sl = slides(), i = sl.findIndex((x, i) => i >= st.slide && !x.empty), sec = i < 0 ? '' : sl[i].name, w = (st.swaps || []).filter(s => s.sec === sec); return { sec, l: Chords.chordsIn(sl).filter(x => x.i === i).map(x => ({ ...x, to: (w.find(s => s.from === x.c && s.at === x.n) || w.find(s => s.from === x.c && s.at === undefined) || {}).to })) }; };
  const swap = (x, to) => { done = { ...x, to }; list = []; return act({ do: 'swap', sec: x.sec, from: x.from, to, ...(x.one ? { at: x.at } : {}) }); };
  const same = (a, b) => a === b || Chords.tr(a, 0, false) === Chords.tr(b, 0, false);
  $q('#body').addEventListener('click', e => {   // a chord tapped in the MD's own chart
    if (box.hidden || small()) return; const sg = e.target.closest('.sg'), el = sg && sg.querySelector('.ch'), sl = el && el.closest('.sl'); if (!el || !el.textContent.trim() || !song()) return;
    const i = +sl.id.slice(1), n = chordEls(sl).indexOf(el), x = Chords.chordsIn(slides()).filter(x => x.i === i)[n]; if (!x) return;
    pick = pick && pick.sec === x.sec && pick.at === x.n ? null : { sec: x.sec, from: x.c, at: x.n, one: true }; bass = false; tab = 'chords'; last = ''; draw(); mark();
  });
  const chordEls = sl => [...sl.querySelectorAll('.ch')].filter(c => c.textContent.trim());
  function mark() {   // the chord that is about to change has a white line round it
    document.querySelectorAll('#body .ch.pk').forEach(c => c.classList.remove('pk')); if (!pick || box.hidden) return; const all = Chords.chordsIn(slides());
    document.querySelectorAll('#body .sl').forEach(sl => { const i = +sl.id.slice(1), l = all.filter(x => x.i === i); chordEls(sl).forEach((c, n) => { const x = l[n]; if (x && x.sec === pick.sec && x.c === pick.from && (!pick.one || x.n === pick.at)) c.classList.add('pk'); }); });
  }

  // ---- changes to the chord called or changed last: minor or major, 7, sus4, flat, another bass
  const CH = /^([A-G][#b]?)(m|dim)?(7|sus4|sus2|maj7)?(?:\/(.+))?$/, build = (r, m, x, b) => r + (m || '') + (x || '') + (b && b !== r ? '/' + b : ''), lastOne = () => done ? done.to : list[list.length - 1] || '';
  const put = c => { if (done) return swap(done, c); list[list.length - 1] = c; return send(); };
  function change(k) {
    const m = CH.exec(lastOne()); if (!m) return; let [, r, q, x, b] = m;
    if (k === 'q') { q = q === 'm' ? '' : 'm'; if (x === 'sus4') x = ''; } else if (k === '7') x = x === '7' ? '' : '7'; else if (k === 'sus') { x = x === 'sus4' ? '' : 'sus4'; q = ''; } else if (k === 'b') r = Chords.tr(r, -1, true);
    put(build(r, q, x, b));
  }
  function tap(c) {
    if (bass) { bass = false; const m = CH.exec(lastOne()); if (m) return put(build(m[1], m[2], m[3], CH.exec(c)[1])); }
    if (pick) { const x = pick; pick = null; mark(); return swap(x, same(x.from, c) ? x.from : c); }
    if (!row) list = [c]; else if (list.length < 8) list.push(c); else return; send();
  }

  // ---- the voice button: hold it, speak, let go. Slide the finger off it to cancel. A short tap listens for a moment and stops by itself
  const K = box.querySelector('#mdk'), U = box.querySelector('#mdu'); let voice = null, voiceT = 0, downAt = 0, off = false, greeted = null, been = false, wasAway = false;
  const line = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  const greet = () => { if (!box.hidden) been = true; const on = been && ok && !!st.md, k = on ? ws : null, away = box.hidden; if (k === greeted && (!on || away === wasAway)) return; if (ws && ws.readyState === 1) { greeted = k; wasAway = away; line({ type: 'md', pin: on ? pin : '', mic: Ear.on, away }); } };
  Ear.use(b => { if (ws && ws.readyState === 1) ws.send(b); }, () => { greeted = null; if (st) greet(); say(); });
  // the MD's device could use its own microphone, but does not yet: asked at the first press, until the MD chooses the computer's
  const offer = () => { if (Ear.can || !st || !st.mic || kept('lmdm') === 'pc') return false; tab = 'ear'; pick = null; mark(); $q('#mdg').scrollTop = 0; draw(); return true; };
  K.onpointerdown = e => { if (e.button) return; if (Ear.can && !Ear.on) { if (Ear.state !== 'ask') { voice = null; say(); } return; } if (offer()) { e.preventDefault(); return; } e.preventDefault(); K.setPointerCapture(e.pointerId); downAt = Date.now(); off = false; if (navigator.vibrate) navigator.vibrate(12); clearTimeout(voiceT); voice = { on: true, wait: true, text: '' }; say(); line({ type: 'talk', on: true, later: when === 'next', far: Ear.on, pick: picked() }); Ear.down(); };
  K.onclick = () => { if (Ear.can && !Ear.on) Ear.start(); };   // a whole tap: browsers do not count a finger that only goes down as permission to start sound
  K.onpointermove = e => { if (!downAt) return; const r = K.getBoundingClientRect(), o = e.clientX < r.left - 40 || e.clientX > r.right + 40 || e.clientY < r.top - 40 || e.clientY > r.bottom + 40; if (o !== off) { off = o; say(); } };
  K.onpointerup = () => { if (!downAt) { if (Ear.can && !Ear.on) Ear.start(); return; }   // lifting the finger counts as permission to ask, however long it was held
    const short = Date.now() - downAt < 350; downAt = 0; if (off) { Ear.up(); line({ type: 'talk', drop: true }); } else if (short) line({ type: 'talk', tap: true }); else if (Ear.on) setTimeout(() => { Ear.up(); line({ type: 'talk', on: false }); }, 150); else line({ type: 'talk', on: false }); off = false; say(); clearTimeout(voiceT); voiceT = setTimeout(() => { if (voice && voice.on) { voice = null; say(); } }, 6000); };   // no answer: the line was broken
  K.onpointercancel = () => { if (downAt) { downAt = 0; off = false; Ear.up(); line({ type: 'talk', drop: true }); } }; K.oncontextmenu = e => e.preventDefault();
  K.onkeydown = e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); ACTS.talk[1](); } };
  U.onclick = () => { const v = voice; voice = null; say(); if (v && v.ask) return act({ do: 'item', k: v.ask }); line({ type: 'unvoice' }); };
  const EAR = { '': 'Tap to use this device’s microphone', ask: 'One moment…', no: 'The browser does not allow the microphone. Tap to ask again.', none: 'No microphone was found. Tap to try again.' };
  const picked = () => pick && { sec: pick.sec, from: pick.from, ...(pick.one ? { at: pick.at } : {}) };
  const WHY = { mic: 'LAMP may not use the microphone. Allow it on the computer.', device: 'No microphone was found on the computer.', old: 'This computer cannot recognise speech.', language: 'The computer needs Apple’s speech file. See Settings, Connections.' };
  function say() {
    $q('#mdr').hidden = !(st && st.voice); const v = voice, s = K.querySelector('span'), live = v && v.on; K.className = off ? 'off' : live ? 'live' : !v ? 'idle' : v.miss || v.bad ? 'miss' : 'said';
    s.textContent = off ? T('Let go to cancel') : live ? v.text || T(v.wait ? 'One moment…' : 'Listening…') : !v ? T(Ear.can && !Ear.on ? EAR[Ear.state] : 'Hold and speak') : v.bad ? T(WHY[v.bad] || WHY.device) : v.miss && v.text ? T('Not understood') + ': “' + v.text + '”' : v.a && v.a.includes('{}') ? T(v.a).replace('{}', () => v.which ? plainLook(v.b) : v.b) : T(v.a) + (v.b ? ': ' + (v.a === 'Told the band' ? T(v.b) : v.a === 'Chords' ? v.b.split(' ').map(c => c === '→' ? c : plainLook(c)).join(' ') : v.b) : ''); s.dataset.raw = '';
    U.hidden = !(v && (v.undo || v.ask)); U.textContent = T(v && v.ask ? 'Go' : 'Undo'); U.className = v && v.ask ? 'on' : '';
  }
  const plainLook = c => { const x = document.createElement('i'); x.innerHTML = look(c); return x.textContent; };
  function heard(m) { if (!m.on) Ear.up(); if (m.which) { want = m.which; pick = null; mark(); draw(); } else if (m.a && want) { want = null; draw(); } if (m.open && tab !== m.open) { tab = m.open; draw(); } else if (m.a === 'Chords' && pick) { pick = null; mark(); draw(); } if (!m.on && !m.a && !m.bad && m.text !== undefined && voice && voice.on) { voice.text = m.text; return say(); } voice = m.on || m.a || m.bad ? m : null; clearTimeout(voiceT); if (voice && !voice.on) voiceT = setTimeout(() => { voice = null; say(); }, m.ask ? 15000 : m.bad ? 9000 : 6000); say(); }

  // ---- the Rehearsal card, from the corner button: what was changed for the live song is kept with this service. What it shows is what is kept; a tap takes something out
  const KP = document.createElement('div'); KP.id = 'mkp'; KP.className = 'sheet'; KP.setAttribute('role', 'dialog'); KP.setAttribute('aria-label', 'Rehearsal'); document.body.append(KP); let kp = null;
  async function rehearsal() {
    const id = song() && song().id, r = await call({ do: 'plan' }); if (!song() || song().id !== id) return; const have = parts().map(p => p.tok), now = tempo();
    kp = r.error ? { id, err: r.error } : { id, sv: r.sv, own: have, plan: r.order || have, sung: ((st.cued ? st.cued.before : song().order) || have).filter(t => have.includes(t)), order: [...(r.order || have)], swaps: [...(st.swaps || [])], bpm: now && now !== ownTempo() ? now : 0, band: r.band, notes: { ...r.notes }, at: '', add: false }; KP.innerHTML = ''; drawKeep(); KP.scrollTop = 0; Corner.sheet(KP);
  }
  const like = (a, b) => a.join('\n') === b.join('\n');
  function drawKeep() {
    if (kp.err) { KP.innerHTML = `<p class="err" style="margin:0">${E(T(kp.err))}</p>`; return; } const ps = parts(), names = [...new Map(ps.map(p => [p.name, p])).values()], note = kp.at ? kp.notes[kp.at] || '' : kp.band;
    const chip = (a, x, c, k) => { const p = ps.find(p => p.tok === x); return p ? `<button data-k="${a}:${k}" class="${c}" style="--c:${Chords.color(p.name)}" data-raw aria-label="${E((c === 'a' ? '+ ' : '') + p.name)}">${c === 'a' ? '+ ' : ''}${E(p.code)}${c === 's' && kp.add ? '<i></i>' : ''}</button>` : ''; };
    KP.innerHTML = `<p style="font-weight:700">${T('Keep for this service')}</p><p class="m"><span data-raw>${E(song().title)} · ${E(kp.sv)}</span><br>${T('The song in the library does not change.')}</p>`
      + (kp.swaps.length ? `<h4>${T('Changed chords')}</h4><div class="cp">${kp.swaps.map((s, i) => `<button data-k="s:${i}" data-raw><span style="color:${Chords.color(s.sec)}">${E(Chords.short(s.sec))}</span> ${look(s.from)} → ${look(s.to)}<i></i></button>`).join('')}</div>` : '')
      + (kp.bpm ? `<h4>${T('Tempo')}</h4><div class="cp"><button data-k="b:0" data-raw>${kp.bpm} BPM<i></i></button></div>` : '')
      + (ps.length > 1 ? `<h4>${T('Song order')}</h4><div class="cp od">${kp.order.map((x, i) => chip('o', x, 's', i)).join('')}<button data-k="add:0" aria-expanded="${kp.add}" aria-label="${T('Change order')}">${T(kp.add ? 'Done' : 'Change')}</button></div>` + (kp.add ? `<div class="cp">${ps.map((p, i) => chip('a', p.tok, 'a', i)).join('')}</div><p class="m" style="margin-top:8px">${T('Drag a section to move it. Tap it to take it out.')}</p>` : '')
        + `<div class="ln2">${!like(kp.sung, kp.plan) && !like(kp.sung, kp.order) ? `<button data-k="sung:0">${T('As just played')}</button>` : ''}${!like(kp.own, kp.order) ? `<button data-k="own:0">${T('As written')}</button>` : ''}</div>` : '')
      + `<h4>${T('Note for the band')}</h4>${names.length > 1 ? `<div class="cp"><button data-k="n:" class="w${kp.at ? '' : ' on'}${kp.band.trim() ? ' has' : ''}" aria-pressed="${!kp.at}">${T('Whole song')}</button>${names.map((p, i) => `<button data-k="n:${i}" class="w${kp.at === p.name ? ' on' : ''}${(kp.notes[p.name] || '').trim() ? ' has' : ''}" aria-pressed="${kp.at === p.name}" aria-label="${E(p.name)}" data-raw>${E(p.code)}</button>`).join('')}</div>` : ''}<textarea rows="2" maxlength="200" aria-label="${T('Note for the band')}" placeholder="${E(kp.at ? kp.at + ': ' + T('such as keys only') : T('Such as: keys only in verse 1'))}"></textarea>${kp.bad ? `<p class="err" role="alert" style="margin-top:10px">${E(T(kp.bad))}</p>` : ''}<button class="ok" data-k="ok:0">${T('Keep')}</button>`;
    KP.querySelector('textarea').value = note;
  }
  KP.oninput = e => { if (e.target.tagName !== 'TEXTAREA') return; if (kp.at) kp.notes[kp.at] = e.target.value; else kp.band = e.target.value; };
  // a section is dragged to its place in the order, with a finger or the mouse; the others make room
  { let d = null, moved = false;
    KP.addEventListener('pointerdown', e => { const q = e.target.closest('.od .s'); moved = false; if (q && !e.button) d = { q, x: e.clientX, y: e.clientY, on: false }; });
    KP.addEventListener('pointermove', e => {
      if (!d) return; let dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.on) { if (Math.hypot(dx, dy) < 7) return; d.on = moved = true; KP.setPointerCapture(e.pointerId); d.q.classList.add('mv'); if (navigator.vibrate) navigator.vibrate(12); }
      const q = d.q, home = () => { q.style.transform = ''; return q.getBoundingClientRect(); }, l = [...KP.querySelectorAll('.od .s')], at = l.indexOf(q), r = home();
      // the place under the finger: the last section whose middle has been passed, row by row
      const to = l.filter(x => x !== q).filter(x => { const b = x.getBoundingClientRect(); return e.clientY > b.bottom + 3 || e.clientY > b.top - 3 && e.clientX > b.left + b.width / 2; }).length;
      if (to !== at) { const rest = l.filter(x => x !== q); if (to < rest.length) rest[to].before(q); else rest[rest.length - 1].after(q); const n = home(); d.x += n.left - r.left; d.y += n.top - r.top; dx = e.clientX - d.x; dy = e.clientY - d.y; }
      q.style.transform = `translate(${dx}px,${dy}px)`;
    });
    const drop = e => { if (!d) return; const was = d; d = null; if (!was.on) return; kp.order = [...KP.querySelectorAll('.od .s')].map(x => kp.order[+x.dataset.k.split(':')[1]]); drawKeep(); setTimeout(() => { moved = false; }, 0); };
    KP.addEventListener('pointerup', drop); KP.addEventListener('pointercancel', drop); KP.addEventListener('click', e => { if (moved) { e.stopImmediatePropagation(); moved = false; } }, true); KP.addEventListener('contextmenu', e => { if (e.target.closest('.s')) e.preventDefault(); });
    KP.addEventListener('keydown', e => { const q = e.target.closest('.od .s'), s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!q || !s) return; e.preventDefault(); e.stopPropagation(); const i = +q.dataset.k.split(':')[1], j = i + s; if (kp.order[j] === undefined) return; kp.order.splice(j, 0, kp.order.splice(i, 1)[0]); drawKeep(); KP.querySelector(`[data-k="o:${j}"]`).focus(); });
  }
  KP.onclick = async e => {
    const q = e.target.closest('button'); if (!q || !kp) return; const [a, i] = q.dataset.k.split(':'); if (navigator.vibrate) navigator.vibrate(12);
    if (a === 'n') { kp.at = i === '' ? '' : [...new Set(parts().map(p => p.name))][+i]; drawKeep(); return KP.querySelector('textarea').focus(); } if (a === 's') kp.swaps.splice(+i, 1); else if (a === 'b') kp.bpm = 0; else if (a === 'add') kp.add = !kp.add; else if (a === 'o') { if (kp.add) kp.order.splice(+i, 1); else kp.add = true; }   // the first tap only opens the order: nothing goes by accident
    else if (a === 'a') kp.order.push(parts()[+i].tok); else if (a === 'sung') kp.order = [...kp.sung]; else if (a === 'own') kp.order = [...kp.own];
    else if (a === 'ok') { const me = kp, r = await act({ do: 'keep', id: kp.id, order: kp.order, swaps: kp.swaps, bpm: kp.bpm, band: kp.band, notes: kp.notes }); if (kp !== me) return; if (r.kept) { q.textContent = T('Kept') + ' ✓'; setTimeout(() => { if (kp === me && KP.classList.contains('up')) Corner.close(); }, 700); return; } kp.bad = r.error || err; }
    drawKeep();
  };

  // ---- drawing
  const b = (a, text, cls = '', more = '') => `<button data-a="${E(a)}" class="${cls}" ${more}>${text}</button>`, opts = v => Object.entries(ACTS).filter(([k]) => k !== 'talk' || st.voice).map(([k, x]) => `<option value="${k}"${k === v ? ' selected' : ''}>${T(x[0])}</option>`).join('');
  // the key of the whole band: it comes with the next section, and everybody sees it first
  const tuning = () => { const r = st.rise, at = n => Chords.tr(key, n, Chords.useFlat(key, n)), l = [-2, -1, 1, 2]; if (r) return `<p class="m">${r.hold ? `<b style="margin:0;color:#ffd23f">${T('{} is not ready').replace('{}', `<span data-raw>${E(r.hold)}</span>`)}</b>` : T('Everybody changes key with the next part')}: <b data-raw>${E(key)} → ${E(r.key)}</b></p><span class="sg2">${r.hold ? b('hgo', T('Change anyway'), 'on') : ''}${b('hno', T('Stay in {}').replace('{}', key))}</span>`;
    return `<p class="m">${T('Key for everybody, from the next part')} <b data-raw>${E(key)}</b></p><div class="pd kk">${l.map(n => b('h:' + n, `${E(at(n))}<small>${n > 0 ? '+' : '−'}${Math.abs(n)}</small>`, '', 'data-raw')).join('')}</div>${st.shift ? b('hhome', T('The song’s own key')) : ''}`; };
  const VIEW = {
    cue() {
      const at = now(), q = st.cued, cs = parts(); if (!cs.length) return `<p class="m">${T('No song is live. Press Service to choose one.')}</p>`;
      return `<div class="cs" style="--r:${Math.ceil(cs.length / 3)}">${cs.map(p => { const nx = q && q.tok === p.tok; return b('c:' + p.tok, `<span>${E(p.name)}</span>` + (nx ? `<small>${T('Next')}</small>` : ''), (p.name === at ? 'at' : '') + (nx ? ' nx' : ''), `data-raw${p.name === at ? ' aria-current="true"' : ''} style="--c:${Chords.color(p.name)}"`); }).join('')}</div>`;
    },
    chords() {
      const L = pick ? '' : lastOne(), on = L && !bass ? CH.exec(L)[1] : '', { sec, l } = chips(), sw = (st.swaps || []).length; let no = 0;
      if (want && want.sec === sec) return `<p class="m" style="font-size:16px;color:#f2f3f5">${T('Which {}? First, last, all…').replace('{}', () => look(want.from))} <b data-raw>→ ${look(want.to)}</b></p><div class="hc">${l.map(x => { const y = x.c === want.from; if (y) no++; return b('y:' + x.n, (y ? `<i>${no}</i>` : '') + look(x.to || x.c) + `<small>${E(x.t.trim().split(/\s+/)[0] || '·')}</small>`, y ? 'pk' : 'dim', 'data-raw' + (y ? '' : ' disabled')); }).join('')}</div><span class="sg2">${b('y:all', T('All of them'))}${b('y:no', T('Cancel'))}</span>`;
      return (l.length ? `<p class="m">${pick ? T('Now tap the new chord') : T('Change a chord in the song')} <b data-raw style="color:${Chords.color(sec)}">${E(sec)}</b></p><div class="hc">${l.map(x => { const p = !!pick && pick.from === x.c && (!pick.one || pick.at === x.n); return b('p:' + x.n, look(x.to || x.c) + `<small>${E(x.t.trim().split(/\s+/)[0] || '·')}</small>`, (x.to ? 'nw' : '') + (p ? ' pk' : ''), `data-raw aria-pressed="${p}"`); }).join('')}</div>` : '')
        + (pick && pick.at !== undefined ? `<span class="sg2" role="group">${b('one:1', T('Only this one'), pick.one ? 'on' : '', `aria-pressed="${pick.one}"`)}${b('one:0', T('Everywhere in this part'), pick.one ? '' : 'on', `aria-pressed="${!pick.one}"`)}</span>` : '')
        + (pick ? '' : `<p class="m">${T('Or call one out, large at the top')}</p>`)
        + `<div class="pd">${pad().map(x => { const n = E(x.n.replace('dim', '°')), c = look(x.c).replace('dim', '°'), other = P.nash ? E(x.c.replace('dim', '°')) : n; return b('k:' + x.c, c + `<small>${other}</small>`, on === x.c.replace(/m$|dim$/, '') ? 'on' : '', 'data-raw'); }).join('')}${b('edit', T('More'), 'f' + (edit ? ' on' : ''), `aria-expanded="${edit}"`)}</div>`
        + (edit ? (bass ? `<p class="m">${T('Now tap the bass note above.')}</p>` : '') + `<div class="ed">${b('m:q', T('min/maj'))}${b('m:7', '7')}${b('m:sus', 'sus')}${b('bass', T('/bass'), bass ? 'on' : '')}${b('m:b', '♭', '', `aria-label="${T('Flat')}"`)}${b('row', T('Loop'), row ? 'on' : '')}</div>${st.keys ? b('follow', T(st.follow ? 'Following your keyboard' : 'Follow my keyboard'), st.follow ? 'on' : '', `aria-pressed="${!!st.follow}"`) : ''}` : st.follow ? b('follow', T('Following your keyboard'), 'on', 'aria-pressed="true"') : '')
        + (st.call ? b('chart', T('Back to the chart'), 'on') : sw ? (st.kept ? b('orig', T('Original chords')) : `<span class="sg2">${b('orig', T('Original chords'))}${b('keep', T('Keep') + '…', 'on')}</span>`) : '') + (st.tune && song() && !pick ? tuning() : '');
    },
    songs: () => `<div class="li">${(items || []).map(x => x.t === 'head' ? `<p class="m" data-raw>${E(x.title)}</p>` : x.t === 'track' ? '' : b('i:' + x.k, E(x.title) + (x.key ? ` <span class="m">${E(x.key)}</span>` : ''), st.part === x.k ? 'on' : '', 'data-raw')).join('') || `<p class="m">${T('Nothing in the service yet.')}</p>`}</div>`,
    // the metronome of the whole band: turn the ring, tap the tempo, or one beat at a time
    metro: () => `<div class="mt"><div id="dial"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/><circle class="arc" cx="50" cy="50" r="44" pathLength="100" stroke-dasharray="100 200"/><circle class="halo" cx="50" cy="50" r="44"/></svg><div><b data-raw></b><small data-raw></small><span class="bts"></span></div></div><div class="mc">${b('q:-1', '−', 'f', `aria-label="${T('Slower')}"`)}${b('tap', T('Tap'), 'f')}${b('q:1', '+', 'f', `aria-label="${T('Faster')}"`)}${b('beat', '', 'w')}${song() ? b('countin', T('Count in'), '', 'style="grid-column:1/-1"') : ''}${b('own', '', '', 'style="grid-column:1/-1"')}${ph().metro ? b('click', '', '', 'style="grid-column:1/-1"') : ''}</div></div>`,
    // to the secure address, where the browser lets a page use the microphone
    ear: () => `<div class="li"><p style="margin:0;font-weight:700">${T('Use this device’s microphone')}</p><p class="m">${T('LAMP opens at a secure address on your computer. The browser warns that it does not know the certificate, because your own computer made it. Go on only if you are on your own Wi-Fi.')}</p><p class="m"><b style="margin:0">iPhone, iPad:</b> ${T('Show Details, then visit this website')}<br><b style="margin:0">Android:</b> ${T('Advanced, then Proceed')}</p><p class="m">${T('Then tap the voice button once and allow the microphone.')}</p>${b('earyes', T('Continue'), 'on', 'style="text-align:center"')}${b('earpc', T('Use the computer’s microphone'), '', 'style="text-align:center"')}</div>`,
    pedal: () => `<div class="li"><p class="m">${T('Bluetooth pedal on this device')}</p><label>${T('Right')}<select data-p="r">${opts(pedal.r)}</select></label><label>${T('Left')}<select data-p="l">${opts(pedal.l)}</select></label>${b('tab:cue', T('Done'), 'on', 'style="text-align:center"')}</div>`,
  };
  // ---- the metronome. turn: the tempo while the ring is being turned or tapped, before the computer has answered
  const LO = 40, HI = 200, tempo = () => turn || (st.metro && st.metro.bpm) || 0, ownTempo = () => song() ? Screens.bpmOf(song().tempo, 0) : 0; let pulse = 0, running = '', beatAt = null, turnT = 0;
  const ask = (bpm, now) => { turn = Math.max(30, Math.min(300, Math.round(bpm))); beat(); clearTimeout(turnT); const go = () => { sent = Date.now(); act({ do: 'metro', bpm: turn }).then(() => { clearTimeout(turnT); turnT = setTimeout(() => { turn = null; beat(); }, 400); }); }; if (now || Date.now() - sent > 300) go(); else turnT = setTimeout(go, 300); };
  function beat() {
    const m = st.metro || {}, B = box.querySelector('#mdm'), D = $q('#dial'), bpm = tempo(); B.hidden = !song(); const h = MTR + (bpm || T('Tempo')); if (B.dataset.h !== h) { B.innerHTML = h; B.dataset.h = h; } B.setAttribute('aria-label', T('Metronome')); B.classList.toggle('on', tab === 'metro'); B.style.color = m.on && tab !== 'metro' ? '#5fe0c8' : '';
    if (D) {
      D.querySelector('b').textContent = bpm || '–'; D.querySelector('small').textContent = 'BPM' + (m.sig ? ' · ' + m.sig : ''); D.querySelector('.arc').style.strokeDashoffset = 100 - 100 * Math.max(0, Math.min(1, ((bpm || LO) - LO) / (HI - LO)));
      const d = D.querySelector('.bts'); if (d.children.length !== (m.beats || 0)) d.innerHTML = '<i></i>'.repeat(m.beats || 0); const q = k => box.querySelector(`[data-a="${k}"]`), own = ownTempo();
      q('beat').textContent = T(m.on ? 'Stop' : 'Start'); q('beat').classList.toggle('on', !m.on); q('beat').disabled = !m.ready; q('own').hidden = !own || own === bpm; q('own').textContent = T('Song’s own tempo') + ': ' + own; const c = q('click'); if (c) { c.textContent = T('Click on this device') + ': ' + T(sound ? 'On' : 'Off'); c.classList.toggle('on', sound); }
    }
    const run = m.on && !box.hidden ? [m.bpm, m.t0, m.beats].join() : ''; if (run !== running) { running = run; if (pulse) pulse(); pulse = 0; beatAt = null; if (run) pulse = Screens.onBeat(tick); else { box.querySelectorAll('.bts i').forEach(x => x.className = ''); const p = box.querySelector('#mdm .arm'); if (p) p.style.cssText = ''; } }
  }
  function tick() {   // the same beat as everywhere: worked out from the LAMP computer's clock
    const m = st && st.metro; if (!m || !m.on || box.hidden) { pulse = 0; return null; } const x = Screens.beat(m, Date.now() + Chords.off + 20 - (+localStorage.metroNudge || 0)); if (x.n === beatAt) return x.wait; beatAt = x.n; if (x.i < 0) return x.wait;
    const p = box.querySelector('#mdm .arm'); if (p) p.style.cssText = `transition-duration:${60 / m.bpm}s;transform:rotate(${x.n % 2 ? -28 : 28}deg)`; const D = $q('#dial'); if (!D) return x.wait;
    [...D.querySelectorAll('.bts i')].forEach((e, i) => { e.className = i === x.i ? 'hit' + (x.accent ? ' a' : '') : ''; }); const h = D.querySelector('.halo'); h.setAttribute('class', 'halo'); void h.getBoundingClientRect(); h.setAttribute('class', 'halo hit' + (x.accent ? ' a' : '')); return x.wait;
  }
  { let from = null; const ang = e => { const r = $q('#dial').getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI; };   // a whole turn is 60 beats a minute
    box.addEventListener('pointerdown', e => { const D = e.target.closest('#dial'); if (!D || !song()) return; e.preventDefault(); D.setPointerCapture(e.pointerId); D.classList.add('hold'); from = { a: ang(e), v: tempo() || 80, moved: false }; });
    box.addEventListener('pointermove', e => { if (!from) return; let d = ang(e) - from.a; if (d > 180) d -= 360; if (d < -180) d += 360; from.a += d; from.v = Math.max(LO, Math.min(HI, from.v + d / 6)); const v = Math.round(from.v); if (v !== tempo()) { from.moved = true; ask(v); } });
    for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, () => { if (!from) return; const D = $q('#dial'); if (D) D.classList.remove('hold'); if (from.moved) ask(from.v, true); from = null; }); }
  function tapTempo() {   // the last few taps; a pause starts again
    const t = performance.now(); if (taps.length && t - taps[taps.length - 1] > 2000) taps = []; taps.push(t); taps = taps.slice(-6); if (taps.length > 2) ask(60000 * (taps.length - 1) / (t - taps[0]));
  }
  // names of sections stay on one line: a long one ("Turnaround") in smaller letters
  const pen = document.createElement('canvas').getContext('2d');
  function fitNames() { box.querySelectorAll('.cs button').forEach(q => { const s = q.firstElementChild; s.style.fontSize = ''; const f = getComputedStyle(q); if (!q.clientWidth) return; pen.font = `700 ${f.fontSize} ${f.fontFamily}`; const big = parseFloat(f.fontSize) * (P.z || 1), w = pen.measureText(s.textContent).width * (P.z || 1), room = q.clientWidth - 14; if (P.z !== 1) s.style.fontSize = Math.min(big, q.clientHeight * .6) + 'px'; if (w > room) { const z = big * room / w; s.style.fontSize = Math.max(13, z) + 'px'; s.style.whiteSpace = z < 13 ? 'normal' : ''; } }); }
  // ---- what the musicians and the worship leader say: a name and a few words each. A tap opens the answers, which go to that one phone
  let said = [], who = ''; const TINT = ['#ffc857', '#7ab8ff', '#ff9d7a', '#c49bff', '#8fdc8a', '#ff8fc0'], tint = n => TINT[[...n].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7) % TINT.length];
  const replies = x => x.lead ? [] : [...(x.t === 'Which part?' ? [(st.cued ? st.cued.name : next()) || now()] : x.t === 'Which key?' ? [key] : []).filter(Boolean), 'Yes', 'No', 'Wait', 'OK'];
  function drawBand() {
    const B = $q('#mdb'), x = said.find(x => x.k === who); if (!x) who = ''; const h = !said.length ? '' : `<div>${said.map(y => `<button data-a="b:${E(y.k)}" class="who${y.k === who ? ' on' : ''}" style="--c:${y.lead ? '#fff' : tint(y.name)}" aria-expanded="${y.k === who}"><b data-raw>${E(y.lead ? T('Leader') : y.name)}</b> <span data-raw>${E(y.own ? y.t : T(y.t))}</span></button>`).join('')}</div>`
      + (x ? `<div>${x.lead ? b('bdo', T('Do it'), 'on') + b('br:No', T('No')) : replies(x).map(t => b('br:' + t, E(T(t)), '', 'data-raw')).join('')}${b('br:', '✕', 'x', `aria-label="${T('Dismiss')}"`)}${x.lead ? '' : b('bm', T('Mute'), 'x')}</div>` : '');
    B.hidden = !h; if (B.dataset.h !== h) { const l = B.firstElementChild ? B.firstElementChild.scrollLeft : 0; B.innerHTML = h; B.dataset.h = h; if (B.firstElementChild) B.firstElementChild.scrollLeft = l; }
  }
  function band(l, n) { if (been && ok) line({ type: 'got', n }); const fresh = l.some(x => !said.some(y => y.k === x.k && y.t === x.t)); said = l; if (box.hidden) return; if (fresh && navigator.vibrate) navigator.vibrate([20, 50, 20]); if (!who && l.length === 1) who = l[0].k; drawBand(); room(); }
  function draw() {
    const on = !!(st && st.md), show = on && open; box.hidden = !show || !ok; document.body.classList.toggle('mdo', show && ok);
    const ask = show && !ok && !pin && !asking || show && !ok && asking; if (ask && login.hidden) { login.hidden = false; boxes(); P0.focus(); } login.hidden = !ask; if (ask) login.querySelector('.err').textContent = err ? T(err) : '';
    greet(); if (box.hidden) { last = ''; return room(); }
    document.body.classList.toggle('own', !!st.msg && QUICK.includes(st.msg.text)); box.querySelectorAll('#mdq button').forEach((q, i) => { q.textContent = T(QUICK[i]); q.classList.toggle('sent', !!st.msg && st.msg.text === QUICK[i]); }); say();
    { const n = $q('#mdn'), c = tab === 'cue' && !!parts().length, h = c ? `<span class="sg2" role="group">${b('w:next', T('After this'), when === 'next' ? 'on' : '', `aria-pressed="${when === 'next'}"`)}${b('w:now', T('Now'), when === 'now' ? 'on' : '', `aria-pressed="${when === 'now'}"`)}</span>${b('loop', '↻ ' + T('Loop'), st.loop ? 'on' : '', `aria-pressed="${!!st.loop}" aria-label="${T('Loop this section')}"`)}${b('next', T('Next') + ' ▶', '', `aria-label="${T('Next slide')}"`)}` : ''; n.hidden = !c; if (n.dataset.h !== h) { n.innerHTML = h; n.dataset.h = h; } }
    { const a = now(), n = st.cued ? st.cued.name : next(), s = song(); box.querySelector('.big').innerHTML = `<span style="color:${a ? Chords.color(a) : ''}">${E(a || (s ? s.title : (st.pres || {}).title || (st.media || {}).name || T('Nothing is live')))}</span>${n ? `<small> → ${E(n)}</small>` : ''}`; box.querySelector('.sub').textContent = s ? s.title + ' · ' + key : ''; }
    if (document.activeElement && document.activeElement.matches('#mdp select')) return;   // a list that is open is left alone
    const g = $q('#mdg'), h = (err ? `<p class="err" role="alert">${E(T(err))}</p>` : '') + VIEW[tab]() + '\0' + [['cue', 'Sections'], ['chords', 'Chords'], ['songs', 'Service']].map(([t, n]) => b('tab:' + t, T(n), tab === t ? 'on' : '', `aria-pressed="${tab === t}"`)).join('');
    if (h !== last) { const top = g.scrollTop; [g.innerHTML, $q('#mdt').innerHTML] = h.split('\0'); last = h; g.scrollTop = top; } drawBand(); fitNames(); beat();
    box.classList.toggle('ask', !!pick && !!st.voice); box.classList.toggle('busy', !!pick || tab === 'metro' || tab === 'ear'); box.classList.toggle('cue', tab === 'cue' && !!parts().length); room();
  }
  let wide = 0; const room = () => { const side = !box.hidden && box.offsetTop === 0 && box.offsetLeft > 0; document.body.style.paddingBottom = (side ? 16 : box.hidden ? 76 + (window.Band ? Band.bar : 0) : box.offsetHeight + 16) + 'px'; const w = $q('#body').clientWidth; if (w !== wide) { wide = w; fit(); } };   // the chart keeps clear of the panel

  // the corner menu while the panel is open
  Corner.items(() => box.hidden ? [ph().setlist && ['setlist', 'Service', 'list', setlist], window.Band && Band.item(), KEYS()] : [song() && ['keep', 'Rehearsal', 'keep', rehearsal], KEYS(), !Ear.can && st.voice && st.mic && ['ear', 'Use this device’s microphone', 'mic', () => { tab = 'ear'; draw(); }], ['pedal', 'Pedal', 'pedal', () => { tab = 'pedal'; draw(); }], ]);
  Corner.size({ on: () => ph().zoom, get: () => P.z, set: z => { P.z = z; save(); last = ''; draw(); } }); Corner.places(() => ({ md: st && st.md, lead: st && st.lead, remote: st && st.rm }));
  Corner.out(() => box.hidden ? window.Band && Band.out() : () => { pin = ''; ok = been = false; keep('lmdp', null); leave(); });
  box.addEventListener('change', e => { const t = e.target; if (!t.dataset.p) return; pedal[t.dataset.p] = t.value; keep('lmdf', JSON.stringify(pedal)); t.blur(); last = ''; draw(); });
  box.querySelector('#mdm').onclick = () => { tab = tab === 'metro' ? 'cue' : 'metro'; pick = null; taps = []; mark(); $q('#mdg').scrollTop = 0; draw(); };
  box.addEventListener('click', async e => {
    const t = e.target.closest('button[data-a]'); if (!t) return; const [a, ...r] = t.dataset.a.split(':'), v = r.join(':');
    if (a === 'tab') { tab = v; pick = want = null; mark(); $q('#mdg').scrollTop = 0; if (v === 'songs') { const x = await call({ do: 'list' }); if (!x.error) items = x.items; } }
    else if (a === 'w') when = v;
    else if (a === 'c') { act({ do: 'cue', tok: v, now: when === 'now' }); when = 'next'; }   // Now is for one press: a slip later cannot jump
    else if (a === 'i') { const x = await act({ do: 'item', k: v }); if (!x.error) tab = 'cue'; }
    else if (a === 't') act({ do: 'say', n: +v });
    else if (a === 'p') { const c = chips(), x = c.l.find(x => x.n === +v); pick = !x || pick && pick.at === x.n ? null : { sec: c.sec, from: x.c, at: x.n, one: true }; bass = false; mark(); }
    else if (a === 'y') { const w = want; want = null; if (v !== 'no') act({ do: 'swap', sec: w.sec, from: w.from, to: w.to, ...(v === 'all' ? {} : { at: +v }) }); }
    else if (a === 'q') ask(tempo() ? tempo() + +v : 80, true); else if (a === 'tap') tapTempo(); else if (a === 'beat') MD.metro(!st.metro.on); else if (a === 'own') ask(ownTempo(), true); else if (a === 'click') { $('snd').click(); beat(); }
    else if (a === 'one') { pick = { ...pick, one: v === '1' }; mark(); }
    else if (a === 'k') tap(v); else if (a === 'm') change(v); else if (a === 'bass') bass = !bass && !!lastOne(); else if (a === 'edit') { edit = !edit; bass = false; } else if (a === 'follow') act({ do: 'follow', on: !st.follow });
    else if (a === 'earpc') { keep('lmdm', 'pc'); tab = 'cue'; } else if (a === 'earyes') { keep('lmdm', null); location.href = 'https://' + location.hostname + ':' + st.mic + '/stage.html#md=' + pin; return; }
    else if (a === 'b') who = who === v ? '' : v; else if (a === 'bdo') act({ do: 'answer', k: who, yes: true }); else if (a === 'br') act({ do: 'answer', k: who, text: v }); else if (a === 'bm') act({ do: 'mute', k: who });
    else if (a === 'h') act({ do: 'key', by: +v }); else if (a === 'hgo') act({ do: 'key', go: true }); else if (a === 'hno') act({ do: 'key' }); else if (a === 'hhome') act({ do: 'key', home: true });
    else if (a === 'keep') return rehearsal(); else if (a === 'orig') { done = null; act({ do: 'original' }); }
    else if (a === 'row') { row = !row; done = null; if (list.length) { if (!row) list = list.slice(-1); send(); } }
    else if (ACTS[a]) ACTS[a][1]();
    draw();
  });
  const show = () => Corner.go('md');
  // a page-turner pedal types arrow keys, Page Up and Page Down, or Space and Return, depending on how it is set
  addEventListener('keydown', e => {
    if (!ok || !st || !st.md || !$q('#set').hidden || e.metaKey || e.ctrlKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    const k = ['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key) ? 'r' : ['ArrowLeft', 'ArrowUp', 'PageUp', 'Enter'].includes(e.key) ? 'l' : ''; if (!k) return;
    e.preventDefault(); if (!e.repeat) (ACTS[pedal[k]] || ACTS.none)[1]();
  });
  addEventListener('resize', () => { draw(); room(); });
  const ALT = { Db: 'C#', 'D#': 'Eb', Gb: 'F#', 'G#': 'Ab', 'A#': 'Bb' };

  return {
    show, mark, heard, band, on: () => !!(st && st.md), signed: () => been && ok && !!(st && st.md), here: () => !box.hidden, metro: on => act({ do: 'metro', on }),
    state(s) {
      const first = !st, was = st && st.song && secNow(); st = s; if (!s) return;
      if (kp && (!s.song || s.song.id !== kp.id)) { kp = null; if (KP.classList.contains('up')) Corner.close(); }   // the card was about the song before
     
      const k = s.song ? s.song.key || Chords.guessKey(s.song.body) : '', id = s.song ? s.song.id + '/' + k : '-'; if (id !== keyFor) { keyFor = id; const m = /^([A-G][#b]?)(m)?/.exec(k || ''); key = m ? (ALT[m[1]] || m[1]) + (m[2] || '') : key || 'C'; list = []; row = bass = false; pick = done = null; }   // the key is the live song's, also when it is changed on the computer
      if (was && was !== secNow()) { pick = done = want = null; mark(); }
      if (!busy) { if (!s.call) { if (list.length) { list = []; row = bass = false; } } else { list = [...s.call.list]; row = s.call.row; done = null; } }   // what everyone sees, also from the keyboard or another MD's tap
      if (first && s.md && pin) enter(); draw();
    }, room,
  };
})();
