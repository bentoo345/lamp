// What people see on a GitHub release (v4.5.0): `node scripts/release.js notes v4.5.0` prints the text, with one link for each computer at the top and what is new from CHANGELOG.md;
// `node scripts/release.js label v4.5.0` gives the files names that people can read. A file's own name stays, because installed copies of LAMP look for it.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const REPO = process.env.REPO || process.env.GH_REPO || 'bentoo345/lamp', OWN = 'Only for LAMP’s own updates: do not download';
// [computer, how to tell, the end of the file's name]
const FILES = [
  ['Mac with an Apple chip', 'Most Macs since late 2020. Apple menu, **About This Mac** says *Chip: Apple M…*', '_aarch64.dmg'],
  ['Mac with an Intel chip', '**About This Mac** says *Processor: … Intel*', '_x64.dmg'],
  ['Windows 10 or 11', '', '_x64-setup.exe'],
  ['Linux: Ubuntu, Debian or Mint', '', '_amd64.deb'],
  ['Linux: any other', 'Make the file executable, then run it', '_amd64.AppImage'],
];
const link = (tag, end) => `https://github.com/${REPO}/releases/download/${tag}/LAMP_${tag.slice(1)}${end}`;
function news(tag, text) {   // the entry of this version in CHANGELOG.md
  const l = text.split('\n'), a = l.findIndex(x => x.startsWith(`## ${tag} `)); if (a < 0) return '';
  const b = l.findIndex((x, i) => i > a && /^(## |---)/.test(x)); return l.slice(a + 1, b < 0 ? undefined : b).filter(x => x.trim()).join('\n');
}
const notes = (tag, text) => `## Download LAMP\n\nPress the one for your computer.\n\n| Your computer | Download | How to tell |\n|---|---|---|\n${FILES.map(([who, tell, end]) => `| **${who}** | [**Download**](${link(tag, end)}) | ${tell} |`).join('\n')}\n
You need one file only. Everything under **Assets** further down is the same files again, and files that LAMP uses for its own updates.

**The first time you open it:** on a Mac, if it is blocked, go to System Settings, Privacy & Security, **Open Anyway**. On Windows: **More info**, then **Run anyway**.

A link that does not work yet: this version is still being made. Try again in an hour.

## What’s new\n\n${news(tag, text)}\n`;
const label = name => { const f = FILES.find(x => name.endsWith(x[2])); return f ? f[0] : OWN; };
module.exports = { notes, label, news, FILES };
if (require.main === module) {
  const [what, tag] = process.argv.slice(2); if (!/^v\d+\.\d+\.\d+$/.test(tag || '') || !['notes', 'label'].includes(what)) { console.error('Use: node scripts/release.js notes|label v1.2.3'); process.exit(1); }
  if (what === 'notes') process.stdout.write(notes(tag, fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8')));
  else { const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8' }); for (const a of JSON.parse(gh('api', `repos/${REPO}/releases/tags/${tag}`)).assets) { const l = label(a.name); if (a.label !== l) gh('api', '-X', 'PATCH', `repos/${REPO}/releases/assets/${a.id}`, '-f', `name=${a.name}`, '-f', `label=${l}`, '--silent'); } console.log('The files have readable names.'); }
}
