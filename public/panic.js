// The panic button of Presentation (v4.2): black screens and no sound, at once. Pressed again, the slide that was there comes back; what made a sound stays off until somebody starts it.
// Lights has one of its own (lights.js, and DO.panic in server/lights/program.js): neither touches the other.
window.Panic = (() => {
  const btn = $('#panic'), bar = $('#panicbar'); let on = false, sure = true; try { on = sessionStorage.panic === '1'; } catch {}
  const mark = () => { try { sessionStorage.panic = on ? '1' : ''; } catch {} btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on); bar.hidden = !on; };
  function start() {
    on = true; mark(); sure = false; setMode('black'); go({ metro: { on: false }, pad: { on: false } }); Music.stop();
    if (Sunday.practising) return;   // nobody else hears or sees practice: their messages stay
    fetch('/api/msg', { method: 'POST', body: JSON.stringify({ text: '', to: [] }) }).catch(() => {});
  }
  const end = () => { on = false; mark(); setMode('show'); };
  btn.onclick = () => on ? end() : start(); bar.querySelector('button').onclick = end; mark();
  // somebody showed a slide in another way: then it is over
  return { get on() { return on; }, heard(blank) { if (blank) sure = true; else if (on && sure) { on = false; mark(); } } };
})();
