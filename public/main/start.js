// Loaded last of these files: opens the connection to LAMP and reads the library.
api('/api/info').then(i => { info = i; renderOut() });
connect();
load();
renderSvc();
renderPv();
renderLive();
loadSettings();
loadMedia();
loadPres();
