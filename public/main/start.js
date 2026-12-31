// Loaded last of these files: opens the connection to LAMP and reads the library.
document.documentElement.toggleAttribute('data-away', AWAY);
api('/api/info').then(i => { if (AWAY && !(i.desk && i.desk.parts.includes('slides'))) return location.replace('/join.html'); info = i; renderOut() });
connect();
load();
renderSvc();
renderPv();
renderLive();
loadSettings();
loadMedia();
loadPres();
