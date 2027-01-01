// Help: a guided tour that points at the real window, and short step-by-step guides (Settings > Help). The tour changes nothing.
(() => {
  const STEPS = [
    ['', 'Welcome to LAMP', 'This short tour shows each part of the window. Use the buttons or the arrow keys. Nothing you have made is changed.'],
    ['#rail', 'Choose what to work on', 'Songs, services, Bible passages, presentations, backgrounds, media, music and messages each have their own list.'],
    ['#new', 'Add songs', 'Import SongSelect or OpenLP files, paste words and chords, or start from an empty page.'],
    ['#list', 'Use a song', 'Click a song to preview it. Double-click to send it live. Press + to add it to the service, or the pencil to edit it.'],
    ['#rail [data-v=serv]', 'Plan the service', 'Make a service for each week, with songs, passages, slides, headings, notes and countdowns in order. Every service is saved.'],
    ['[data-col=pv]', 'Preview', 'Check an item here first. Only you can see it.'],
    ['[data-col=live]', 'Live', 'This is what everyone sees. Click a slide, use the arrow keys, or press the key on its orange tag. Hold Shift with the key to sing that part next.'],
    ['#mode', 'Hide the words', 'Clear hides the words and keeps the background. Black turns the screen black. Show brings everything back.'],
    ['#out', 'The projector', 'Open puts the words on the projector or TV. Edit changes how that screen looks.'],
    ['#sc_add', 'More screens', 'Add a screen for the band, a second room or a livestream.'],
    ['#talk', 'Speaker’s timer', 'Set the minutes and press Start. The time left shows on confidence screens, never on the main screen.'],
    ['#qrb', 'Musicians’ phones', 'Each musician scans this code to see the words and chords in their own key.'],
    ['[data-tour=metro]', 'Metronome', 'It starts with any song that has a tempo and a time signature. Every phone and screen beats together.'],
    ['#rail [data-v=settings]', 'That is the tour', 'Settings has the colours, language, hotkeys, phones and Google sync. To see this again, open Help there.'],
  ];
  // the Simple layout: all there is to know
  const SIMPLE = [
    ['', 'LAMP in one minute', 'You only need a list, two large buttons and one line that tells you what to do. You cannot break anything here.'],
    ['#vw_say', 'What to do now', 'Read this line whenever you are not sure. It always says what to press next.'],
    ['#vw_pj', 'Start the projector', 'Press this once, before the service. The words then show on the big screen.'],
    ['#vw_serv', 'Choose a song', 'These are today’s songs, from first to last. Click one and it is on the screen. A song that is not here is in the Library.'],
    ['#vw_ne', 'Next', 'Press this to go on: the next words, and after the last words the next song. The right arrow key does the same.'],
    ['#vw_hd', 'Hide the words', 'Use this during a prayer or when nothing should show. Press it again to bring the words back.'],
    ['#vw_ed', 'A mistake in the words', 'Press this to correct the words of this song. The screens change when you press Save.'],
    ['#vw_all', 'That is all', '“Show me how” opens this again. “Exit Simple” brings back every other button.'],
  ];
  const GUIDES = [
    ['Put a song on the projector', ['Connect the projector, then press Open beside Main screen.', 'Double-click a song.', 'Move with the arrow keys, or click a slide in the Live column.']],
    ['Prepare a service', ['Open Service in the left column. Each service is like a folder: press + New service, or ⋯ on an earlier one to copy it.', 'Drag each song, slide or picture you will use onto Service, hold it there until the service opens, and let go where it belongs. Or press + beside it. Drag the rows into order.', 'Press ⋯ at the top and choose Background for the whole service. ⋯ on a heading or a song can give that part another.', 'Press + Add for a heading or a countdown, and ⋯ on an item for a private note.', 'On the day, double-click the first item. The Live column then runs through the whole service.']],
    ['Change the order of a song', ['In the service, press ⋯ on the song and choose Song order.', 'Press the sections in the order you will sing them, or type it: V1 C V2 C B C.', 'While you sing, press a section’s key to jump to it, or hold Shift with the key to sing it next. Next then carries on with the plan.']],
    ['Plan together on several laptops', ['On each laptop, open Settings › Account and connect the same Google account.', 'Plan as usual. Songs and services from everyone are put together, also when two people change the same service.', 'The open service does not change while something is live. New changes arrive afterwards.']],
    ['Get back something you deleted', ['Open Settings › General and press Recently deleted…', 'Press Restore. Things stay there for 30 days.']],
    ['Show chords on the musicians’ phones', ['Join the phones to the same Wi-Fi as this computer.', 'Press QR code beside Musicians’ phones and scan it with each phone’s camera.', 'Each person picks their own key and text size.']],
    ['Control the slides from a phone', ['Open Settings › Connections and tick “Let phones control the slides”.', 'Scan the code shown there and type the PIN.']],
    ['Make or edit a presentation', ['Open Presentations in the left column.', 'Press + New, or Import file to bring in a PowerPoint.', 'Change the slides in the editor, then press Done.']],
  ];
  const hp = $('#st_hp'), box = document.createElement('div'); box.className = 'stc'; box.dataset.for = 'slides'; box.style.marginBottom = '10px';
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
  let at = 0, list = STEPS;
  function show() {
    const [sel, title, text] = list[at], el = sel && $(sel), hole = $('#tour_hole'), c = $('#tour_card'), W = innerWidth, H = innerHeight;
    $('#tour_t').textContent = title; $('#tour_x').textContent = text; $('#tour_n').textContent = at + 1 + ' / ' + list.length;
    $('#tour_back').hidden = !at; $('#tour_next').textContent = at === list.length - 1 ? 'Finish' : 'Next'; $('#tour_end').hidden = at === list.length - 1;
    if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = el ? el.getBoundingClientRect() : { left: W / 2, top: H / 2, right: W / 2, bottom: H / 2, width: 0, height: 0 }, p = el ? 5 : 0;
    const L = Math.max(3, r.left - p), T = Math.max(3, r.top - p), R = Math.min(W - 3, r.right + p), B = Math.min(H - 3, r.bottom + p);
    Object.assign(hole.style, { left: L + 'px', top: T + 'px', width: R - L + 'px', height: B - T + 'px' });
    const w = c.offsetWidth, h = c.offsetHeight, fit = (v, max) => Math.max(10, Math.min(v, max - 10));   // beside the part shown, on whichever side has room
    const [x, y] = !el ? [(W - w) / 2, (H - h) / 2] : W - R > w + 24 ? [R + 14, T] : L > w + 24 ? [L - w - 14, T] : [L, H - B > h + 24 ? B + 14 : T - h - 14];
    Object.assign(c.style, { left: fit(x, W - w) + 'px', top: fit(y, H - h) + 'px' }); $('#tour_next').focus();
  }
  const go = n => { if (n >= list.length) return d.close(); at = Math.max(0, n); show(); };
  const simple = () => { list = SIMPLE; $('#vw_tabs [data-l=serv]').click(); if (!d.open) d.showModal(); go(0); };
  const start = () => { list = STEPS; std.close(); const v = View.now; if (v !== 'lamp') { View.set('lamp', true); d.addEventListener('close', () => View.set(v), { once: true }); }   // the tour is about LAMP's own layout
    $('#rail [data-v=songs]').click(); d.showModal(); go(0); };
  window.Tour = { simple }; $('#tour_go').onclick = start; $('#tour_next').onclick = () => go(at + 1); $('#tour_back').onclick = () => go(at - 1); $('#tour_end').onclick = () => d.close();
  d.addEventListener('keydown', e => { const m = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (m) { e.preventDefault(); go(at + m); } e.stopPropagation(); });
  addEventListener('resize', () => d.open && show());
})();
