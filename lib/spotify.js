// v2.8.2: plays Spotify links in full, in the person's own Spotify app and account, on a Mac. It uses the commands that app offers to other apps (AppleScript):
// play, pause, jump and volume. LAMP never sees the Spotify sign-in, holds no key and receives no sound. macOS asks once whether LAMP may do this.
const fs = require('fs'), os = require('os'), path = require('path'), { execFile } = require('child_process');
const TOOL = () => process.env.LAMP_OSASCRIPT || 'osascript';   // a stand-in, for the tests
const here = () => !!process.env.LAMP_OSASCRIPT || (process.platform === 'darwin' && ['/Applications', path.join(os.homedir(), 'Applications')].some(d => fs.existsSync(path.join(d, 'Spotify.app'))));
const LINK = /^(?:https:\/\/open\.spotify\.com\/|spotify:)(track|album|playlist|episode|show|artist)[/:]([A-Za-z0-9]+)$/;
const uri = link => { const m = LINK.exec(String(link || '')); return m ? `spotify:${m[1]}:${m[2]}` : ''; };

const tell = lines => ['on run argv', 'tell application "Spotify"', ...lines, 'end tell', 'end run'].join('\n');
const SCRIPTS = {
  // asking an app that is closed would open it, so this looks first
  state: ['on run argv', 'if application "Spotify" is not running then return "closed"', 'tell application "Spotify"',
    'set s to (player state as string)', 'if s is "stopped" then return s',
    'return s & linefeed & (round (player position * 1000)) & linefeed & (duration of current track) & linefeed & (name of current track) & linefeed & (artist of current track)', 'end tell', 'end run'].join('\n'),
  play: ['on run argv', 'if application "Spotify" is not running then', 'tell application "Spotify" to launch', 'repeat 30 times', 'delay 0.5', 'try', 'tell application "Spotify" to get player state', 'exit repeat', 'end try', 'end repeat', 'delay 1.5', 'end if', 'tell application "Spotify" to play track (item 1 of argv)', 'end run'].join('\n'),
  resume: tell(['play']),
  pause: tell(['pause']),
  seek: tell(['set player position to ((item 1 of argv) as integer)']),
  fade: tell(['set v to sound volume', 'repeat with i from 19 to 0 by -1', 'set sound volume to (round (v * i / 20))', 'delay 0.2', 'end repeat', 'pause', 'delay 0.3', 'set sound volume to v']),
};
const WHY = e => /-1743|not authori[sz]ed/i.test(e) ? 'macOS is stopping LAMP from using Spotify. Allow it in System Settings, Privacy & Security, Automation.' : /-1712|timed? ?out/i.test(e) ? 'Spotify did not answer. Open it, sign in, and try again.' : 'Spotify could not do that. Open it, check that you are signed in, and try again.';
let line = Promise.resolve();   // one command at a time
const run = (name, ...args) => line = line.then(() => new Promise(ok => execFile(TOOL(), ['-e', SCRIPTS[name], ...args], { timeout: 90000 }, (e, out, err) => ok(e ? { error: WHY(String(err || e.message)) } : { out: String(out).trimEnd() }))));

async function state() {
  if (!here()) return { app: false };
  const r = await run('state'); if (r.error) return { app: true, error: r.error };
  const [s, pos, dur, name, artist] = r.out.split('\n'); return { app: true, state: ['playing', 'paused'].includes(s) ? s : s === 'closed' ? s : 'stopped', pos: (+pos || 0) / 1000, dur: (+dur || 0) / 1000, name: name || '', artist: artist || '' };
}
// link: what the person saved. do: play, resume, pause, seek (to: seconds) or fade
async function act(b, link) {
  if (!here()) return { app: false };
  let r; if (b.do === 'play') { const u = uri(link); if (!u) return { error: 'That is not a Spotify link.' }; r = await run('play', u); }
  else if (b.do === 'seek') r = await run('seek', String(Math.max(0, Math.round(+b.to || 0))));
  else if (['resume', 'pause', 'fade'].includes(b.do)) r = await run(b.do); else return { error: 'Unknown command.' };
  return r.error ? { app: true, error: r.error } : state();
}
module.exports = { state, act, uri, here, SCRIPTS };
