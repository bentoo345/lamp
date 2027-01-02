// Band message banner, for confidence screens and musicians' phones
if (document.fonts) document.fonts.load('700 1em Inter');
function showMsg(text, color) {
  let el = document.getElementById('bandmsg');
  if (!el) { el = document.createElement('div'); el.id = 'bandmsg'; el.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99;background:#ffd23f;color:#111;font:700 clamp(20px,5vw,64px)/1.25 Inter,system-ui,sans-serif;text-align:center;padding:.4em .6em calc(.4em + env(safe-area-inset-bottom,0px));white-space:pre-wrap;overflow-wrap:anywhere'; document.body.appendChild(el); }
  const [bg, fg] = { red: ['#d93025', '#fff'], blue: ['#1a73e8', '#fff'] }[color] || ['#ffd23f', '#111'];
  el.style.background = bg; el.style.color = fg;
  el.textContent = text || ''; el.hidden = !text;
}
// the pointer: a red dot that follows a finger on the remote (type 'dot': x and y from 0 to 1 within the slide). box: where the slide is. Nothing heard for two and a half seconds, such as a phone that lost the Wi-Fi: it goes
let dotT = 0;
function showDot(m, box) {
  let el = document.getElementById('dot'); const on = !!m && typeof m.x === 'number'; clearTimeout(dotT);
  if (!on) { if (el) el.style.opacity = 0; return; }
  if (!el) { el = document.createElement('div'); el.id = 'dot'; el.style.cssText = 'position:fixed;left:-1.3vmin;top:-1.3vmin;width:2.6vmin;height:2.6vmin;box-sizing:border-box;border-radius:50%;background:#ff1f1f;border:.3vmin solid #fff;box-shadow:0 0 2vmin .6vmin #ff2b2bcc,0 0 .6vmin #000;z-index:100;pointer-events:none;opacity:0'; document.body.appendChild(el); }
  const r = Chords.slideRect(box), was = el.style.opacity === '1'; el.style.transition = was ? 'transform .06s linear,opacity .15s' : 'opacity .15s';
  el.style.transform = `translate(${r.left + r.width * m.x}px,${r.top + r.height * m.y}px)`; el.style.opacity = 1; dotT = setTimeout(showDot, 2500);
}
