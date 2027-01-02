// "Only people with the code" (2027): without it anyone on the Wi-Fi may read the chords and the service, as before. With it a phone must have come in by LAMP's QR code, or have typed the eight numbers under it. Off until it is switched on.
// The code travels in the QR code (?k=) and is then kept by the browser as a cookie that scripts cannot read. This computer, joined computers and the lighting remote have their own ways in.
const { randomInt } = require('crypto'), guard = require('./guard'); const NAME = 'lamp_in';
module.exports = ({ cfg }) => {
  const tries = guard.pins(), right = k => { const c = cfg(); return typeof k === 'string' && !!c.code && guard.same(k, c.code); }, has = req => (new RegExp(`(?:^|;\\s*)${NAME}=(\\d{8})(?:;|$)`).exec(req.headers.cookie || '') || [])[1] || '';
  return {
    make: () => String(randomInt(10000000, 100000000)), right, on: () => !!cfg().only, has, open: req => !cfg().only || right(has(req)),
    cookie: () => `${NAME}=${cfg().code}; Path=/; HttpOnly; SameSite=Lax; Max-Age=15552000`,
    // somebody brings a code: is it the right one? Guessing is slowed down as with a PIN
    knock(k, ip) { const who = ip + ' door'; if (!cfg().only || tries.wait(who)) return false; if (!right(k)) { tries.wrong(who); return false; } tries.right(who); return true; },
    forget: tries.forget,
  };
};
