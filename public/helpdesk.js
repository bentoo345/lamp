// The help desk: looks at what LAMP is really doing and says what is wrong, with a button that puts it right. No AI model.
// check('screen' | 'phones' | 'sound' | 'metronome' | 'internet' | 'all') -> lines, as in assistant-do.js
window.HelpDesk = (() => {
  const bad = (text, names = [], t, act) => ({ ok: false, text, names, buttons: t ? [{ t, do: act }] : [] }), good = (text, ...names) => ({ ok: true, text, names }), tip = (text, ...names) => ({ ok: null, text, names, buttons: [] });
  const done = (text, ...names) => ({ ok: true, text, names }), settings = tab => () => { openSettings(); $(`#st_tabs [data-t=${tab}]`).click(); };
  const dark = c => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c || ''); return m && (parseInt(m[1], 16) * 3 + parseInt(m[2], 16) * 6 + parseInt(m[3], 16)) / 10 < 60; };

  function screen() {
    const l = [], show = () => setMode('show').then(() => done('The words are showing again.'));
    if ($('#offl')) return [bad('The window has lost touch with LAMP. Close LAMP and open it again. Your songs and service are saved.')];
    if (window.lamp && !$('#out').classList.contains('on')) l.push(bad('The main screen is closed, so nothing goes to the projector.', [], 'Open the main screen', () => { $('#out').click(); return done('The main screen is open.'); }));
    if (desk) l.push(bad('Desktop is on, so the projector shows your wallpaper.', [], 'Show the words', show)); else if (blank) l.push(bad('Black is on, so every screen is dark.', [], 'Show the words', show)); else if (clr) l.push(bad('Clear is on, so the words are hidden.', [], 'Show the words', show));
    if (!cur) { const n = near(0, 1); l.push(svc[n] ? bad('Nothing is live yet.', [], 'Start the service', () => { goItem(n, 0); return done('“{}” is live.', svc[n].title || I18N.t('Countdown')); }) : bad('Nothing is live yet. Double-click a song to show it.')); return l; }
    const s = SL(cur)[idx], name = ttl(cur) || I18N.t('Countdown');
    if (kind(cur) === 'song' && !SL(cur).some(x => !x.empty)) l.push(bad('“{}” has no words in it.', [name], 'Edit the song', () => { edit(cur.id); }));
    else if (s && s.empty) l.push(bad('The empty first slide of “{}” is live. It shows only the background until you press Next.', [name], 'Next slide', () => { next(); return done('Next.'); }));
    const st = kind(cur) === 'song' && styleFor(cur); if (st && dark(st.color) && !bgNow) l.push(bad('The words are dark and there is no background, so they cannot be seen.', [], 'Change the text', () => { textDialog(); }));
    if (!l.length) l.push(good('LAMP is sending “{}” to the main screen, slide {}.', name, idx + 1), tip('If the projector is still dark: check that it is on and set to the right input, that the cable is in, and that the computer’s display settings show a second display that is not mirrored.'));
    return l;
  }
  async function network() {
    const l = [], n = await api('/api/net?quick=1'), nets = (n.nets || []).filter(x => x.kind !== 'linklocal');
    if (!nets.length) return [bad('This computer is not on a network, so phones cannot find it. Join the same Wi-Fi as the phones.', [], 'Open Connections', settings('nw'))];
    if (n.fw && n.fw.blockAll) l.push(bad('The firewall blocks all incoming connections, so phones cannot join. Change this in System Settings, Network, Firewall.'));
    if (n.clients.length) l.push(good(n.clients.length === 1 ? '1 phone or screen is connected.' : '{} phones or screens are connected.', n.clients.length));
    else l.push(bad('No phones are connected. They must be on the same Wi-Fi as this computer, then open {}', [nets[0].url], 'Show the QR code', () => { $('#qrb').click(); }), tip('If the Wi-Fi is right but phones still cannot open the page, the network may keep devices apart. Many church and guest networks do. A small router of your own solves this: see Settings, Connections.'));
    return l;
  }
  async function phonesCheck() {
    const l = await network(); if (cur && kind(cur) === 'song' && !/\[[^\]]+\]/.test(cur.body || '')) l.push(bad('“{}” has no chords, so phones show only its words.', [cur.title], 'Edit the song', () => { edit(cur.id); })); return l;
  }
  async function metronome() {
    const { metro: m } = await api('/api/live'), l = []; if (!cur || kind(cur) !== 'song') return [bad('The metronome follows the live song. Send a song live first.')];
    if (!m.bpm || !m.sig) return [bad('“{}” needs a tempo and a time signature before the metronome can start.', [cur.title], 'Edit the song', () => { edit(cur.id); })];
    if (!m.on) l.push(bad('The metronome is off.', [], 'Start it', () => { go({ metro: { on: true } }); return done('The metronome is on.'); })); else l.push(good('The metronome is at {} BPM.', m.bpm));
    if (!localStorage.gclick) l.push(tip('Its click is silent on this computer. To hear it here, open Settings, General and tick the click sound.')); return l;
  }
  async function sound() {
    const l = []; if (cur && kind(cur) === 'media' && cur.type !== 'image') l.push(vid.mute ? bad('The live video is muted.', [], 'Turn the sound on', () => { go({ vid: { mute: false } }); return done('The sound is on.'); }) : !vid.play ? bad('The live video is paused.', [], 'Play', () => { go({ vid: { play: true } }); return done('The video is playing.'); }) : good('The live video is playing with its sound on.'));
    const t = $('#mub'); if (t && !t.hidden) l.push(good('The music player is open: “{}”.', $('#mu_t').textContent)); if (!l.length) l.push(tip('LAMP is not playing any sound now. Only videos in Media, music and the metronome make sound; backgrounds are silent.'));
    l.push(tip('If you still hear nothing: check the computer’s volume, and that its sound output is set to the cable or speaker you are using.')); return l;
  }
  async function internet() { const n = await api('/api/net'); return [n.internet && n.internet.online ? good('This computer is online.') : bad('This computer is not online. Songs, slides and phones still work. YouTube, Canva, Google Drive and songs from the web do not.', [], 'Open Connections', settings('nw'))]; }
  // what would go wrong halfway through the service
  async function service() {
    if (!svc.length) return [bad('The service is empty.')]; const words = new Map((await api('/api/songs/words')).map(s => [s.id, s])), l = [], away = [];
    for (const s of svc) { const t = svcT(s); if (t === 'song' ? !words.has(s.id) : t === 'pres' ? !(await api('/api/pres/' + s.id)).id : t === 'media' || t === 'track' ? !mById(s.id) : false) away.push(s); else if (t === 'song' && !words.get(s.id).body.replace(/\{[^}]*\}|\[[^\]]*\]/g, '').trim()) l.push(bad('“{}” has no words in it.', [s.title], 'Edit the song', () => { edit(s.id); })); }
    for (const s of away) l.push(bad('“{}” is in the service but no longer in your library.', [s.title], 'Take it out', () => { svcKeep(x => x.k !== s.k); renderLive(); return done('Removed “{}”.', s.title); }));
    if (!l.length) l.push(good('Everything in the service is ready: {} items.', svc.filter(s => svcT(s) !== 'head').length)); return l;
  }
  const PART = { screen, phones: phonesCheck, sound, metronome, internet };
  return { check: async about => PART[about] ? PART[about]() : [...await service(), ...await screen(), ...await network()] };
})();
