// Help: a guided tour that points at the real window, and short step-by-step guides (Settings > Help). The tour changes nothing.
(() => {
  const STEPS = [
    ['', 'Welcome to LAMP', 'This short tour shows each part of the window. Use the buttons or the arrow keys. Nothing you have made is changed.'],
    ['#rail', 'Choose what to work on', 'Songs, Bible passages, presentations, backgrounds, media and messages each have their own list.'],
    ['#new', 'Add songs', 'Import SongSelect or OpenLP files, paste words and chords, or start from an empty page.'],
    ['#list', 'Use a song', 'Click a song to preview it. Double-click to send it live. Press + to add it to the service, or the pencil to edit it.'],
    ['#rail [data-v=serv]', 'Plan the service', 'Put the songs, Bible passages, slides and videos in order before people arrive.'],
    ['[data-col=pv]', 'Preview', 'Check an item here first. Only you can see it.'],
    ['[data-col=live]', 'Live', 'This is what everyone sees. Click a slide, use the arrow keys, or press the key on its orange tag.'],
    ['#mode', 'Hide the words', 'Clear hides the words and keeps the background. Black turns the screen black. Show brings everything back.'],
    ['#out', 'The projector', 'Open puts the words on the projector or TV. Edit changes how that screen looks.'],
    ['#sc_add', 'More screens', 'Add a screen for the band, a second room or a livestream.'],
    ['#qrb', 'Musicians’ phones', 'Each musician scans this code to see the words and chords in their own key.'],
    ['[data-tour=metro]', 'Metronome', 'It starts with any song that has a tempo and a time signature. Every phone and screen beats together.'],
    ['#rail [data-v=settings]', 'That is the tour', 'Settings has the colours, language, hotkeys, phones and Google sync. To see this again, open Help there.'],
  ];
  const GUIDES = [
    ['Put a song on the projector', ['Connect the projector, then press Open beside Main screen.', 'Double-click a song.', 'Move with the arrow keys, or click a slide in the Live column.']],
    ['Prepare a service', ['Press + beside each song you will use.', 'Open Service in the left column and put the items in order with the arrows.', 'On the day, double-click the first item. The Live column then runs through the whole service.']],
    ['Show chords on the musicians’ phones', ['Join the phones to the same Wi-Fi as this computer.', 'Press QR code beside Musicians’ phones and scan it with each phone’s camera.', 'Each person picks their own key and text size.']],
    ['Control the slides from a phone', ['Open Settings › Connections and tick “Let phones control the slides”.', 'Scan the code shown there and type the PIN.']],
    ['Make or edit a presentation', ['Open Presentations in the left column.', 'Press + New, or Import file to bring in a PowerPoint.', 'Change the slides in the editor, then press Done.']],
  ];
  const hp = $('#st_hp'), box = document.createElement('div'); box.className = 'stc'; box.style.marginBottom = '10px';
  box.innerHTML = `<h4>Learn LAMP</h4><div style="display:flex;gap:14px;align-items:center;margin-bottom:8px"><span class="m" style="flex:1">A two-minute tour of the window, one part at a time.</span><button id="tour_go" class="on">Start the tour</button></div>` +
    GUIDES.map(([t, l]) => `<details style="margin:6px 0"><summary>${t}</summary><ol class="ows">${l.map(x => `<li>${x}</li>`).join('')}</ol></details>`).join('');
  hp.prepend(box);
  const mt = $('#mt_on').closest('.tile') || $('#mt_on').parentElement.parentElement; mt.dataset.tour = 'metro';

  const d = document.createElement('dialog'); d.id = 'tour'; d.setAttribute('aria-labelledby', 'tour_t');
  d.innerHTML = '<div id="tour_hole"></div><div id="tour_card"><b id="tour_t"></b><p id="tour_x"></p><div><span class="m" id="tour_n" data-raw></span><button id="tour_end">Close</button><button id="tour_back">Back</button><button id="tour_next" class="on"></button></div></div>';
  const css = document.createElement('style');
  css.textContent = `#tour{position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:none;overflow:hidden}#tour::backdrop{background:none}
    #tour_hole{position:fixed;border-radius:12px;box-shadow:0 0 0 3px var(--a),0 0 0 200vmax rgba(0,0,0,.62);transition:all .3s ease;pointer-events:none}
    #tour_card{position:fixed;width:min(330px,90vw);box-sizing:border-box;padding:16px;border-radius:14px;border:1px solid var(--b);background:var(--p);color:var(--t);box-shadow:0 12px 34px rgba(0,0,0,.4)}#tour_card>b{font-size:16px}#tour_card p{margin:8px 0 14px;line-height:1.5}#tour_card>div{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#tour_card>div span{flex:1}
    @media (prefers-reduced-motion:reduce){#tour_hole{transition:none}}`;
  document.head.append(css); document.body.append(d);
  let at = 0;
  function show() {
    const [sel, title, text] = STEPS[at], el = sel && $(sel), hole = $('#tour_hole'), c = $('#tour_card'), W = innerWidth, H = innerHeight;
    $('#tour_t').textContent = title; $('#tour_x').textContent = text; $('#tour_n').textContent = at + 1 + ' / ' + STEPS.length;
    $('#tour_back').hidden = !at; $('#tour_next').textContent = at === STEPS.length - 1 ? 'Finish' : 'Next'; $('#tour_end').hidden = at === STEPS.length - 1;
    if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = el ? el.getBoundingClientRect() : { left: W / 2, top: H / 2, right: W / 2, bottom: H / 2, width: 0, height: 0 }, p = el ? 5 : 0;
    const L = Math.max(3, r.left - p), T = Math.max(3, r.top - p), R = Math.min(W - 3, r.right + p), B = Math.min(H - 3, r.bottom + p);
    Object.assign(hole.style, { left: L + 'px', top: T + 'px', width: R - L + 'px', height: B - T + 'px' });
    const w = c.offsetWidth, h = c.offsetHeight, fit = (v, max) => Math.max(10, Math.min(v, max - 10));   // beside the part shown, on whichever side has room
    const [x, y] = !el ? [(W - w) / 2, (H - h) / 2] : W - R > w + 24 ? [R + 14, T] : L > w + 24 ? [L - w - 14, T] : [L, H - B > h + 24 ? B + 14 : T - h - 14];
    Object.assign(c.style, { left: fit(x, W - w) + 'px', top: fit(y, H - h) + 'px' }); $('#tour_next').focus();
  }
  const go = n => { if (n >= STEPS.length) return d.close(); at = Math.max(0, n); show(); };
  const start = () => { std.close(); $('#rail [data-v=songs]').click(); d.showModal(); go(0); };
  $('#tour_go').onclick = start; $('#tour_next').onclick = () => go(at + 1); $('#tour_back').onclick = () => go(at - 1); $('#tour_end').onclick = () => d.close();
  d.addEventListener('keydown', e => { const m = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (m) { e.preventDefault(); go(at + m); } e.stopPropagation(); });
  addEventListener('resize', () => d.open && show());
})();
