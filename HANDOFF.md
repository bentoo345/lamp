# LAMP handover (source of truth)

**Current version: v2.7.1** (released 2026-12-28; 2.7.0 was only tried from source). Repository: github.com/bentoo345/lamp (local: `~/Downloads/LAMP_Project/lamp`). The name is LAMP everywhere.

## What it is
Songs, Bible, presentations, media and backgrounds on a projector and extra screens; chords and remote control on phones. Long-term vision: one hub, later with sound and lighting. Desktop shell is **Tauri** (Rust, `src-tauri/`), which starts a bundled Node running the local server; the windows are web pages in the system web view (WebKit on Mac). Without Rust, `npm start` opens the browser version (library then in `~/lamp.db`).

## Ben's standing wishes
- Importing is a key feature: a PowerPoint should look as its author made it and stay editable inside LAMP.
- Few steps, intuitive, PowerPoint-like. The editor opens straight from Edit; no third-party name in the app (credits stay in README and THIRD-PARTY.md).
- Text size: global style unless a song has its own; "Split: n lines" caps size; don't shrink more than needed (`SONG_FLOOR` in chords.js). Confidence screen and phone slide behaviour is "perfect": keep it.
- Bible slides show the whole selected range on every slide.
- "Release immediately" was his habit. With Claude Code, he tries the change from source first, then releases.

## File map
| File | Role |
|---|---|
| `server.js` | local HTTP + WebSocket server, all `/api/*` routes, LAN rules |
| `db.js` | SQLite library (songs, presentations, media, Bibles, settings); daily backups |
| `public/operator.html` | the main window (large; grep for names before adding a CSS variable or class) |
| `public/output.html`, `screen.html`, `screens.js`, `screens-ui.js` | projector and extra screens |
| `public/stage.html`, `remote.html`, `phones.js` | musicians' view, phone remote, messages |
| `public/chords.js` | shared: chords, slides, slide drawing (`richBox`), animation playback (`build`), transitions |
| `public/theme.js` | light/dark and colour schemes (`LOOKS`; add a line to add a scheme) |
| `public/general.js` | Settings › General (language, clock, metronome sound, updates) and the own Wi-Fi card |
| `public/tour.js` | Settings › Help: the guided tour and the step-by-step guides |
| `decktheme.js` | the slide editor in LAMP's colours (see The slide editor) |
| `public/i18n.js`, `public/lang/*.json` | other languages: see below |
| `net.js` | addresses, internet check, the Mac's own Wi-Fi |
| `public/deckhost.js` | the slide editor window (hosts DeckCraft in an iframe) |
| `scripts/deckcraft.js` | downloads DeckCraft 0.21.0 (checksum verified) into `public/deckcraft/` |
| `pptx.js` / `deckmake.js` | reads .pptx into slides / writes slides back to .pptx |
| `deckfonts.js`, `fonts.js` | fonts for the editor, screens and phones |
| `public/editor.js` | **old slide editor, no longer reachable** (still defines some shared helpers: check before removing) |
| `canva.js`, `drive.js`, `youtube.js`, `webimport.js`, `pdf.js`, `bible.js`, `search.js` | imports, sync and search |
| `export.js` | songs to PDF (own small PDF writer), OpenLP and CSV, saved in Downloads |
| `gemini.js`, `localllm.js`, `geminiquota.js`, `mcp.js`, `public/assistant.js` | Ask LAMP and MCP |
| `desktop.js`, `shell.js`, `platform.js`, `web.js`, `start.js` | launchers and desktop bridge |
| `publish.command`, `mac-release.command`, `autopublish.sh`, `.github/workflows/build.yml` | releasing |
| `test/smoke.js`, `test/server.js` | `npm test`: helpers; the real server and library |
| `test/window.js`, `test/editor.js` | `npm run test:editor`: the main window; the slide editor |

## The slide editor
- A presentation with `deck` (media id of a .pptx) is opened from that file; otherwise `deckmake.js` builds one from the slides. Saving (`POST /api/deck`) re-reads it with `pptx.js`.
- Nothing is stored until **Done**. **Cancel** reloads the editor.
- Changing slides outside the editor (reorder, delete, backgrounds) drops `deck`, so the next edit rebuilds the file and anything LAMP cannot draw (SmartArt) is lost, and tables and charts become pictures.
- Tables and charts (`graphicFrame`) are read by `pptx.js` as an image with `fr` (its number). `dkFrames` in `deckhost.js` asks DeckCraft to draw each one alone (`deckmake.frames` makes a file with only that one) and stores a PNG. `fv: 1` on a presentation means this was done; older ones are redone when edited and saved.
- DeckCraft matches fonts by family name only, so `deckfonts.js` renames faces ("Poppins Bold") and cuts variable fonts (`subset-font`).
- The iframe is preloaded and kept, hidden with `#dkd:not([open])`.
- Video slides (Canva animations) are a still picture plus a `LAMP-KEEP-id` marker just off the slide; untouched, the video comes back.
- `dkKeys` in `deckhost.js` works round DeckCraft in a web view: the Mac app sends a key and then a copy, cut or paste event about 25 ms later and DeckCraft acted on both; ⇧⌘Z was not redo; the ribbon Paste never read the clipboard.
- Embed protocol: DeckCraft's `packaging/web/README.md`; commands via `iframe.contentWindow.deckcraft.execute`.
- Colours: DeckCraft's `.wasm` holds its theme as JSON text (`"id": "craft.artcraft"`). `?look=` on the editor's page makes the server send that `.wasm` with the JSON replaced by one of the same length made from `LOOKS`; the file on disk is not touched, and an unknown version is served as it is. `dkLoad` reloads the editor when the scheme changed.
- Upgrading DeckCraft: change `VER` in `scripts/deckcraft.js`, then run `npm run test:editor`.

## General settings, languages, metronome (v2.7)
- `general` setting = `{ lang, clock, click }`, cleaned by `genCfg()`, sent to every screen as `gen`. Appearance and "play on this computer" (`gclick`) are per computer.
- English stays in the code. `i18n.js` swaps texts as they appear, from `lang/<code>.json` (`{}` = a number or name; `{1}`, `{2}` to change the order). A text that is not in the file stays English. **Anything the user typed must be inside the `SKIP` selectors or `data-raw`**, and a select that lists names needs `data-names`. Setting `window.I18NMISS = new Set()` before loading collects untranslated texts. Not translated on purpose: section names (Verse, Chorus), assistant (MCP) and GitHub set-up steps, the old editor, errors from the server.
- All seven languages must have the same keys (`npm test` checks). Traditional Chinese was converted from Simplified, with Taiwan wording. No fluent speaker has checked any of them yet.
- Metronome: beat one is `LEAD` (200 ms) after a song goes live, so every device hears of it in time. `beat()` gives `i: -1` until then. The dots follow `beat()`; the sound comes from `Screens.clicks(get)`, which books beats 2.5 s ahead on the audio clock every 100 ms and books again when the song, sound, clock or speaker delay changes. Do not go back to booking one click per drawn frame: a busy page then loses beats.
- Own Wi-Fi: Internet Sharing needs a source with an address, so `ownSet` adds a service `LAMP network` on `lo0` (10.10.10.1) and then saves Internet Sharing's own settings (`com.apple.nat.plist`, through SCPreferences in a JXA script), all in one macOS password window. macOS starts the network when that file is saved, which is also all that System Settings does (seen in the system log of Ben's Mac, macOS 27.3). Only macOS can set the Wi-Fi name and password, so they are chosen once in System Settings; `hasPass` looks for the keychain entry and LAMP never starts a network without one. Ben confirmed 2.7.0's manual version with phones; **the one-button version still needs his test**.
- The server looks at the addresses every 2 s and sends `net` to the main window, which fires `lamp-net`: anything that shows an address must redraw on it.
- Settings has six tabs (`ge si hk nw ai hp`); a tab's page is `#st_` + its name. Ben finds Settings crowded: put new options in a card that exists, or fold them.
- Glass: Ben tried a new version in 2.7.0 and preferred the v2.6.1 look, which is back. Do not redo it unasked.
- Google account: `drive.js` `who()` asks Drive's `about` for name, address and photo, kept in `lamp-drive.json` on this computer only.

## Songs (v2.6)
- The editor always works on `secs`; "Whole song" is the same list written as text (`Chords.toWhole` / `fromWhole`). A line such as `[G]` is a chord, `[Verse 1]` a heading. The last view used is kept in `localStorage.gwhole`.
- The song list uses the shared multi-select (`GR`/`S`, key `songs`) with `S.songs.mode` for the Select button. `/api/songs/bulk|delete|export|reveal` do the work.
- Stanzas: `Chords.slides` never joins lines across a blank line. SongSelect PDFs do not mark stanzas (the larger row gaps come from raised chord letters), so the editor's preview has `cutAt` to add or remove the blank line, in every section of the same type and length.
- Exports are written by the server, because the desktop web view has no downloads.
- PDF letters come from Inter, then from a system font (Arial Unicode on the Mac, YaHei on Windows, Droid Sans Fallback on Linux); any letter still missing is counted and shown as "?". Scripts that join letters (Arabic, Tamil) are not shaped.
- OpenLP knows few section types, so the others are exported as "o" and come back into LAMP as "Other 1".
- `Chords.live(body)` = `Chords.slides` with an empty first slide (`empty: true`, name "Empty slide") unless the song opens with an intro or with chords alone. Everything that counts live slides (server, main window, screens, phones, remote, MCP) must use `live`; the editor, thumbnails and exports use `slides`. It shows the song's background, like Clear (Ben does not want it black). A search still opens a song at the matching slide (`matchSlide`). `songAgain` keeps the slide when an edit adds or removes it.
- A new default hotkey is left empty when you have given that key to something else (`HK()`).

## Releasing
`mac-release.command` runs `publish.command` (commit, tag, push, GitHub Release; GitHub Actions then builds Windows and Linux), then builds the Mac downloads from the tag. It needs: `gh auth login`, `~/.tauri/lamp.key` and `.pub` (**losing these stops auto-updates**), and Google `client_secret*.json` in Downloads or Desktop (or it asks). A failed build leaves a release missing files: fix it in the next version.

`autopublish.sh` (run by `npm start` on the owner's Mac) commits and pushes, and releases an unreleased version. It skips when `CLAUDECODE` or `LAMP_NO_AUTOPUBLISH` is set, or `~/.lamp-no-autopublish` exists.

## Status
Checked in a Linux browser with the real editor: open, fonts, type, Done, Cancel, reopen, Spin/Teeter/Grow, themes, clean `npm install`. v2.5.0 and v2.5.1 built all downloads. `npm run test:editor` also passes on Ben's Mac in Playwright's WebKit (not the Mac app itself). Checked by hand in the Mac app (28 Dec 2026, debug build, temporary library): the editor opens, type, ⌘C/X/V/Z, ⌘Y, ⇧⌘Z, ribbon Paste, copying boxes and slides, title, Done, reopen.

**Not yet verified:** v2.7.1's one-button own Wi-Fi (macOS accepts the settings only with Ben's password), the account name and photo with a real Google account (tested with a stand-in), the translations, the metronome sounds by ear; v2.6.1 and v2.7.1 in the Mac app itself (tested in Playwright's WebKit) and its OpenLP files in OpenLP; phone remote fonts on a real phone; Canva editable import with a real account (tested with a stand-in); Intel Mac and Linux builds in use.

## Known bugs and limits
- The ribbon Paste fix in `deckhost.js` (`dkKeys`) goes by the button's position on the Home tab: check it when upgrading DeckCraft (`npm run test:editor` covers the button, not its list).
- Projector cannot draw SmartArt, freeform shapes, EMF/WMF/SVG pictures (the import and save messages say so).
- Editing a presentation resets per-slide background and loop settings.
- Canva's API gives PowerPoint only for some designs; refused pages arrive as still pictures or are left out, with Canva's reason (`e.canva`: `license_required` = unpaid Pro parts). That cannot be fixed in LAMP and must not be worked round. Canva animations do not come across as editable ones.
- Fonts that exist only inside a PowerPoint under another internal name may be substituted in the editor.
- Found in the v2.5.3 sweep of `server.js` and `operator.html`, all fixed by v2.6.1.
- Ids are never reused (`lastIds` in settings, per computer, not synced). Two computers that both delete and add between syncs can still pick the same id.

## Backlog (ask Ben for priorities)
1. Have a fluent speaker check each language.
2. Shrink the app: v2.4.1 installed 299 MB = Node 113, libraries 87, editor 83, rest 16 (download 100 MB). Start with `node_modules`.
3. Remove the old editor in `public/editor.js` and dead CSS in `operator.html`.
4. Start-up window and phones following the colour scheme.
5. Sound engineer and lighting (vision only).
