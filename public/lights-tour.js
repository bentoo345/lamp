// The tutorial in the Lights window, that goes through the window one part at a time.
window.LightTour = (() => {
  const STEPS = [
    ['show', '#rail [data-m=show]', 'Show', 'For the service itself. Everything you need on a Sunday is here.'],
    ['show', '#pads', 'Your presets', 'Press one and the lights fade straight to it. Dashed ones lie on top. Faders, at the right, set how bright each group may be.'],
    ['show', '#panel', 'The lights follow the slides', 'With this ticked, verse, chorus and bridge bring their own preset, and you only watch.'],
    ['show', '#foot', 'In an emergency', 'Blackout puts every light out. Freeze holds them as they are. Press again to go on.'],
    ['looks', '#rail [data-m=looks]', 'Presets', 'Make your own: choose lights, a colour and an effect, then save.'],
    ['setup', '#rail [data-m=setup]', 'Set up', 'Tell LAMP which lights you have and where they hang. It makes the first presets for you.'],
    ['room', '#rail [data-m=room]', 'Virtual room', 'Drag the band, screens and lights to where they stand in your church.'],
    ['show', '#power', 'Send to lights', 'Until you press this, everything happens only in the picture. So try anything you like.'],
  ];
  const d = document.createElement('dialog'); d.id = 'ltour'; d.setAttribute('aria-labelledby', 'lt_t'); d.innerHTML = '<div id="lt_hole"></div><div id="lt_card"><b id="lt_t"></b><p id="lt_x"></p><div><span class="m" id="lt_n" data-raw></span><button id="lt_end">Close</button><button id="lt_back">Back</button><button id="lt_next" class="on"></button></div></div>'; document.body.append(d);
  const $ = q => document.querySelector(q); let at = 0, mode = null, T = x => x;
  function show() {
    const [m, sel, title, text] = STEPS[at]; mode(m); let el = $(sel); if (!el.offsetHeight) el = $('#rail'); const r = el.getBoundingClientRect(), W = innerWidth, H = innerHeight, last = at === STEPS.length - 1, c = $('#lt_card');
    $('#lt_t').textContent = T(title); $('#lt_x').textContent = T(text); $('#lt_n').textContent = at + 1 + ' / ' + STEPS.length; $('#lt_back').hidden = !at; $('#lt_end').hidden = last; $('#lt_next').textContent = T(last ? 'Finish' : 'Next');
    const L = Math.max(3, r.left - 4), t = Math.max(3, r.top - 4), R = Math.min(W - 3, r.right + 4), B = Math.min(H - 3, r.bottom + 4); Object.assign($('#lt_hole').style, { left: L + 'px', top: t + 'px', width: R - L + 'px', height: B - t + 'px' });
    const w = c.offsetWidth, h = c.offsetHeight, fit = (v, max) => Math.max(10, Math.min(v, max - 10)), [x, y] = W - R > w + 24 ? [R + 14, t] : L > w + 24 ? [L - w - 14, t] : [L, t > h + 24 ? t - h - 14 : B + 14]; Object.assign(c.style, { left: fit(x, W - w) + 'px', top: fit(y, H - h) + 'px' }); $('#lt_next').focus();
  }
  const go = n => { if (n >= STEPS.length) return d.close(); at = Math.max(0, n); show(); }; $('#lt_next').onclick = () => go(at + 1); $('#lt_back').onclick = () => go(at - 1); $('#lt_end').onclick = () => d.close();
  d.onkeydown = e => { const m = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (m) { e.preventDefault(); go(at + m); } e.stopPropagation(); }; addEventListener('resize', () => d.open && show());
  return { start(setMode, tr) { mode = setMode; T = tr; d.showModal(); go(0); } };
})();
