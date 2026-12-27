// Band message banner, for confidence screens and musicians' phones
if (document.fonts) document.fonts.load('700 1em Inter');
function showMsg(text, color) {
  let el = document.getElementById('bandmsg');
  if (!el) { el = document.createElement('div'); el.id = 'bandmsg'; el.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99;background:#ffd23f;color:#111;font:700 clamp(20px,5vw,64px)/1.25 Inter,system-ui,sans-serif;text-align:center;padding:.4em .6em calc(.4em + env(safe-area-inset-bottom,0px));white-space:pre-wrap;overflow-wrap:anywhere'; document.body.appendChild(el); }
  const [bg, fg] = { red: ['#d93025', '#fff'], blue: ['#1a73e8', '#fff'] }[color] || ['#ffd23f', '#111'];
  el.style.background = bg; el.style.color = fg;
  el.textContent = text || ''; el.hidden = !text;
}
