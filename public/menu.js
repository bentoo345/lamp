// The Mac's menu bar. What is in it is written here, so that it follows LAMP's language; main.rs only draws it and says what was chosen.
// { t: words, id: what to do (DO below), k: shortcut } or { p: one of the Mac's own, t } or null for a line. Everything here also has its place in the window.
window.MenuBar = (() => {
  const LIST = [
    { t: 'LAMP', items: [{ p: 'about', t: 'About LAMP' }, { id: 'update', t: 'Check for Updates…' }, null, { id: 'settings', t: 'Settings…', k: 'Cmd+,' }, null, { p: 'services', t: 'Services' }, null, { p: 'hide', t: 'Hide LAMP' }, { p: 'others', t: 'Hide Others' }, { p: 'all', t: 'Show All' }, null, { p: 'quit', t: 'Quit LAMP' }] },
    { t: 'File', items: [{ id: 'song', t: 'New Song', k: 'Cmd+N' }, { id: 'service', t: 'New Service…', k: 'Cmd+Shift+N' }, { id: 'pres', t: 'New Presentation' }, null,
      { id: 'insong', t: 'Import Songs…', k: 'Cmd+O' }, { id: 'inpres', t: 'Import PowerPoint or PDF…' }, { id: 'inmedia', t: 'Import Photos or Videos…' }, { id: 'inbible', t: 'Import a Bible…' }, null,
      { id: 'export', t: 'Export Songs…' }, { id: 'ready', t: 'Check This Service…' }, { id: 'practice', t: 'Practice' }, { id: 'sheet', t: 'Save Run Sheet' }, null, { id: 'bin', t: 'Recently Deleted…' }, { id: 'backups', t: 'Open Backups Folder' }] },
    { t: 'Edit', items: [{ p: 'undo', t: 'Undo' }, { p: 'redo', t: 'Redo' }, null, { p: 'cut', t: 'Cut' }, { p: 'copy', t: 'Copy' }, { p: 'paste', t: 'Paste' }, { p: 'select', t: 'Select All' }, null, { id: 'find', t: 'Find…', k: 'Cmd+F' }] },
    { t: 'View', items: [...['Songs', 'Service', 'Bible', 'Presentations', 'Backgrounds', 'Media', 'Music', 'Messages'].map((t, i) => ({ id: 'tab-' + ['songs', 'serv', 'bible', 'pres', 'bg', 'media', 'music', 'msg'][i], t, k: 'Cmd+' + (i + 1) })), null, { id: 'part', t: 'Presentation or Lights', k: 'Cmd+Shift+L' }, { id: 'layout', t: 'Layout and Colours…' }, { id: 'bigger', t: 'Bigger Text', k: 'Cmd+=' }, { id: 'smaller', t: 'Smaller Text', k: 'Cmd+-' }, { id: 'actual', t: 'Normal Size', k: 'Cmd+0' }, null, { id: 'reload', t: 'Reload LAMP', k: 'Cmd+R' }, null, { p: 'full', t: 'Full Screen' }] },
    { t: 'Window', id: 'window', items: [{ p: 'min', t: 'Minimise' }, { p: 'max', t: 'Zoom' }, null, { id: 'main', t: 'Open or Close Main Screen' }, { id: 'phones', t: 'QR Code for Phones' }] },
    { t: 'Help', id: 'help', items: [{ id: 'guide', t: 'LAMP Guide' }, { id: 'tour', t: 'Take the Tour' }, { id: 'check', t: 'Check for Problems' }, null, { id: 'news', t: 'What’s New' }, { id: 'report', t: 'Report a Problem…' }] }];
  const WEB = 'https://github.com/bentoo345/lamp/', web = p => () => window.open(WEB + p), press = s => () => $(s).click(), tab = v => () => $(`#rail [data-v=${v}]`).click(), then = (...f) => () => f.forEach(x => x());
  const DO = {
    part: () => Parts.flip(), reload: () => Parts.reload(),
    settings: () => openSettings(), layout: () => { openSettings(); $('#vw_l').scrollIntoView({ block: 'center' }); },
    song: then(tab('songs'), press('#addmenu [data-a=blank]')), service: press('#sv_new'), pres: () => editPres(0),
    insong: press('#imp'), inpres: press('#pimp'), inmedia: press('#mimp'), inbible: then(tab('bible'), press('#b_more')),
    export: () => exportSongs(null), sheet: () => Services.sheet(), ready: () => Sunday.open(), practice: () => Sunday.practise(), bin: press('#sv_bin'), backups: () => { fetch('/api/drive/backups', { method: 'POST', body: '{}' }); },
    find: () => { let f = $('#bq'); if (!f.offsetParent) { tab('songs')(); f = $('#q'); } f.focus(); f.select(); },
    main: press('#out'), phones: press('#qrb'), guide: web('blob/main/docs/GUIDE.md'), news: web('releases'), report: web('issues'), tour: press('#tour_go'),
    bigger: () => Access.grow(1), smaller: () => Access.grow(-1), actual: () => Access.grow(0),
    check: () => { if ($('#asst').hidden) askToggle(); askSend('check everything'); }
  };
  for (const { items } of LIST) for (const x of items) if (x && /^tab-/.test(x.id)) DO[x.id] = tab(x.id.slice(4));
  const FREE = ['reload', 'guide', 'news', 'report', 'backups', 'main', 'bigger', 'smaller', 'actual'];   // these leave an open editor alone
  function run(id) {
    if (!Object.hasOwn(DO, id)) return;
    if (!FREE.includes(id) && $$('dialog').some(d => d.open)) { if (std.open && (id === 'settings' || id === 'layout')) return; return alert('Close what is open in LAMP first, so that nothing is lost.'); }
    if (window.Parts && Parts.at !== 'slides' && !['part', 'settings', 'layout', ...FREE].includes(id)) Parts.show('slides');   // it is about the slides
    DO[id]();
  }
  const words = x => x && { ...x, t: x.t === 'LAMP' ? x.t : I18N.t(x.t), ...(x.items ? { items: x.items.map(words) } : {}) };
  if (window.lamp && lamp.setMenu && /Mac/.test(navigator.platform)) { const draw = () => lamp.setMenu(LIST.map(words)); lamp.onMenu(run); addEventListener('lamplang', draw); draw(); }
  return { LIST, run, words };
})();
