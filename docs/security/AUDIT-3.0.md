# LAMP security audit, v3.0.0

30 December 2026. Covers the whole code of v2.16.0, its dependencies, the full Git history, and GitHub (releases, build logs, issues). Every finding marked **proven** was carried out against v2.16.0 on a temporary library by `test/security.js`, `test/pages.js` or a one-off script, and the same attack no longer works. The two test files are part of the project's tests.

## What kind of program this is
LAMP is not a website with accounts. One computer runs it, and there are four kinds of visitor:

| Who | How LAMP knows | May do |
|---|---|---|
| The operator | the request comes from this computer, addressed as this computer | everything |
| Phone remote | six-digit PIN | search and show songs, slides and media; messages |
| Music director | a PIN of its own | cue the live song, chords, tempo, notes for this service |
| Everyone else on the Wi-Fi | nothing | read what is live, and the open service |

So "does this user own this row" becomes "is this visitor allowed this request". There is no Supabase or Firebase, so there are no row-level policies to write. There is no Electron either: the window is Tauri, which has no `nodeIntegration`; the matching checks are under "Desktop app".

## Critical
None found.

## High

**H1. Anyone on the Wi-Fi could stop LAMP during a service (proven).** While the music director's page was on, one odd message, sent without a PIN, ended the program.
Cause: `String(m.pin)` on an object throws inside an unwatched promise.
Fix, `server.js` and `server/remote.js`:
```js
ws.on('message', (data, bin) => { …; hear(data, bin).catch(e => console.error('Message:', e.message)); });
ws.asked = (async () => { ws.md = typeof m.pin === 'string' && m.pin && …; })().catch(() => {});
const pin = ['string', 'number'].includes(typeof b.pin) ? String(b.pin) : '';
```
`desktop.js` also carries on after any other failed job instead of closing.

**H2. A shared Google Drive library could change this computer's settings and empty its tables (proven).** Table names and setting names in the downloaded file were used as they came, so anyone who could edit the shared library could set the remote's PIN and switch the remote on.
Fix, `db.js`: only the six tables and seven settings that belong in a library are read, and each row is checked.
```js
const lib = Object.fromEntries(PARTS.filter(t => Object.hasOwn(given, t)).map(t => [t, rowsOk(t, given[t])]));
```

**H3. Text from the library could run as code (proven).** Three ways worked: a section name on the music director's page; the positions and sizes in a presentation, on every page; and a picture's file name from a shared library, in the main window and on the projector. Code in the main window has the operator's rights.
Fix: the values are escaped in `md.js`, `core.js`, `library.js`, `output.html`, `chords.js` and `phones.js`; and `server/guard.js` sends a Content-Security-Policy with every page, so that only LAMP's own scripts run even if one is missed:
```
script-src 'self' blob: 'wasm-unsafe-eval' 'sha256-…'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'
```
The 23 `onclick="…"` attributes in `operator.html` became `data-shut` and `data-press`.

**H4. "Private address" checks could be walked around (proven).** A web page address such as `http://[::ffff:127.0.0.1]:8080/` passed as public, so a web import (also one asked for by an AI assistant) could reach the router or this computer.
Fix, `webimport.js`: IPv6 is written out in full before it is judged, more private ranges are known, and the address is checked again at the moment of connecting (`lookup`), so a website cannot change its answer in between.

## Medium

| | Finding | Fix |
|---|---|---|
| M1 | A phone could send 50 MB before its PIN was looked at (proven) | `api.js`: 64 KB for phones, then 413 |
| M2 | No limits on how often anyone may ask; PINs could be guessed from many devices at once (proven) | `guard.js`: limits for each device, for open lines and messages; 200 wrong PINs in ten minutes from everybody together lock out devices that have not been right before. PINs are compared in constant time |
| M3 | No limits on services with an allowance or a price (Gemini, YouTube, Canva, translation) (proven) | `guard.js` `OUT`: a limit a minute for each |
| M4 | Values in requests were hardly checked; a damaged save became an empty song (proven) | `shapes.js`: a rule for every request that changes something. A test fails if a new route has none |
| M5 | An uploaded SVG, or an `.html` in a shared library, opened as a page of LAMP (proven) | `pages.js`: only picture, video and sound types are sent, with `sandbox` and `nosniff` |
| M6 | Other websites could make the browser ask LAMP for things, and could show LAMP in a frame (proven) | `server.js` `outsider()` reads `Sec-Fetch-Site`; `frame-ancestors 'self'` |
| M7 | Gemini, Canva and YouTube keys and the PINs were inside the library file and its backups (proven) | `db.js`: moved once, automatically, to `lamp-keys.json` beside the library, readable by this person's account only. The library, media, fonts and backups are now private to the account too |
| M8 | A small PowerPoint could unpack to more than the memory (proven) | `pptx.js`, `pdf.js`: `maxOutputLength` |
| M9 | The release build trusted moving tags of other people's build steps, while holding the signing key; Node was downloaded without checking it | `build.yml`: fixed commits and `npm ci`; `mac-release.command`: checks Node's fingerprint |
| M10 | Two known faults in Linux desktop libraries (RUSTSEC-2026-0740 and 0741) | `Cargo.lock`: zbus 5.19.2, zvariant 5.15.2 |

## Low, also fixed
- Error messages told phones about this computer (proven). They are now general.
- `/api/info` gave any phone the version and every network address (proven). Now the operator only.
- The path check for LAMP's pages would have accepted a neighbouring folder whose name begins with `public`.
- The Mac app contained the user name of the Mac that built it, in file paths. `mac-release.command` removes it from the next release.

## Checked and found in order
- **Keys:** none in the code, in any of the 105 commits, in release texts, in 65 build logs (secrets show as `***`), and there are no issues, comments or gists. The installers contain Google's sign-in client, which every desktop app has to carry and which Google does not treat as a secret; it gives no access to anyone's Drive. No signing key, database or personal file is in them.
- **Database:** every value is passed as a parameter. The only names put into SQL are fixed ones, since H2.
- **Permissions:** every operator route refuses phones; websites that point their own name at this computer are refused; other folders cannot be read.
- **Sign-ins:** Google and Canva use PKCE and a one-time `state`.
- **Programs started by LAMP:** no shell and no text from requests, except the Mac Wi-Fi switch, whose only variable part must match `en` and a number.
- **npm packages:** 71 checked, none with a known fault. Rust packages: 472 checked, see M10.

## Desktop app
Tauri's equivalent of `contextIsolation: true` and `nodeIntegration: false` holds: LAMP's pages get no Tauri permissions at all (`capabilities: []`, `withGlobalTauri: false`), so a page cannot reach files or programs. `bridge.js` gives them a fixed list of window commands, and only on this computer's own address. Updates are accepted only with LAMP's signature.

## Known and accepted
1. **The Wi-Fi line is not encrypted**, so somebody on the same network with the right tools could read a PIN. Use a Wi-Fi password, and new PINs when helpers change. Encryption for phones would bring a browser warning on every phone.
2. **Any program on the operator's computer can use LAMP**, and "Let assistants…" is a courtesy switch, not a lock.
3. **The Mac app is not signed by Apple**, which needs a paid developer account.
4. **Backups made before v3.0.0 still contain the old keys** until they are replaced, after about seven days of use. They are now private to the account.
5. Three Rust packages used on Linux are no longer maintained; they come with Tauri.

## Why no Zod
It would do the same job as `server/shapes.js` (about 60 lines) and be one more dependency to keep safe.

## How it was tested, and what was not
Passed on the final code: `npm test` (113 checks), all window checks, `test/pages.js` and the slide editor, in WebKit, the engine the Mac app uses. PDF import, the YouTube player and moving the keys of a v2.16.0 library were checked separately. The Rust part compiles.

Ben also ran it from source on his Mac before the release. Not tested before the release: the built v3.0.0 app itself, Windows and Linux (Windows shows LAMP with another engine), real phones, and signing in to Google Drive or Canva with a real account.
