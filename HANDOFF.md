# LAMP handover (source of truth)

**Current version: v2.6.1** (released 2026-12-28; 2.6.0 was never released). Repository: github.com/bentoo345/lamp (local: `~/Downloads/LAMP_Project/lamp`). The name is LAMP everywhere.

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
- Changing slides outside the editor (reorder, delete, backgrounds) drops `deck`, so the next edit rebuilds the file and anything LAMP cannot draw (tables, charts, SmartArt) is lost.
- DeckCraft matches fonts by family name only, so `deckfonts.js` renames faces ("Poppins Bold") and cuts variable fonts (`subset-font`).
- The iframe is preloaded and kept, hidden with `#dkd:not([open])`.
- Video slides (Canva animations) are a still picture plus a `LAMP-KEEP-id` marker just off the slide; untouched, the video comes back.
- `dkKeys` in `deckhost.js` works round DeckCraft in a web view: the Mac app sends a key and then a copy, cut or paste event about 25 ms later and DeckCraft acted on both; ⇧⌘Z was not redo; the ribbon Paste never read the clipboard.
- Embed protocol: DeckCraft's `packaging/web/README.md`; commands via `iframe.contentWindow.deckcraft.execute`.
- Upgrading DeckCraft: change `VER` in `scripts/deckcraft.js`, then run `npm run test:editor`.

## Songs (v2.6)
- The editor always works on `secs`; "Whole song" is the same list written as text (`Chords.toWhole` / `fromWhole`). A line such as `[G]` is a chord, `[Verse 1]` a heading. The last view used is kept in `localStorage.gwhole`.
- The song list uses the shared multi-select (`GR`/`S`, key `songs`) with `S.songs.mode` for the Select button. `/api/songs/bulk|delete|export|reveal` do the work.
- Stanzas: `Chords.slides` never joins lines across a blank line. SongSelect PDFs do not mark stanzas (the larger row gaps come from raised chord letters), so the editor's preview has `cutAt` to add or remove the blank line, in every section of the same type and length.
- Exports are written by the server, because the desktop web view has no downloads.
- PDF letters come from Inter, then from a system font (Arial Unicode on the Mac, YaHei on Windows, Droid Sans Fallback on Linux); any letter still missing is counted and shown as "?". Scripts that join letters (Arabic, Tamil) are not shaped.
- OpenLP knows few section types, so the others are exported as "o" and come back into LAMP as "Other 1".
- A new default hotkey is left empty when you have given that key to something else (`HK()`).

## Releasing
`mac-release.command` runs `publish.command` (commit, tag, push, GitHub Release; GitHub Actions then builds Windows and Linux), then builds the Mac downloads from the tag. It needs: `gh auth login`, `~/.tauri/lamp.key` and `.pub` (**losing these stops auto-updates**), and Google `client_secret*.json` in Downloads or Desktop (or it asks). A failed build leaves a release missing files: fix it in the next version.

`autopublish.sh` (run by `npm start` on the owner's Mac) commits and pushes, and releases an unreleased version. It skips when `CLAUDECODE` or `LAMP_NO_AUTOPUBLISH` is set, or `~/.lamp-no-autopublish` exists.

## Status
Checked in a Linux browser with the real editor: open, fonts, type, Done, Cancel, reopen, Spin/Teeter/Grow, themes, clean `npm install`. v2.5.0 and v2.5.1 built all downloads. `npm run test:editor` also passes on Ben's Mac in Playwright's WebKit (not the Mac app itself). Checked by hand in the Mac app (28 Dec 2026, debug build, temporary library): the editor opens, type, ⌘C/X/V/Z, ⌘Y, ⇧⌘Z, ribbon Paste, copying boxes and slides, title, Done, reopen.

**Not yet verified:** v2.6.1 in the Mac app itself (tested in Playwright's WebKit) and its OpenLP files in OpenLP; phone remote fonts on a real phone; Canva editable import with a real account (tested with a stand-in); Intel Mac and Linux builds in use.

## Known bugs and limits
- The ribbon Paste fix in `deckhost.js` (`dkKeys`) goes by the button's position on the Home tab: check it when upgrading DeckCraft (`npm run test:editor` covers the button, not its list).
- Projector cannot draw tables, charts, SmartArt, freeform shapes, EMF/WMF/SVG pictures (the import and save messages say so).
- Editing a presentation resets per-slide background and loop settings.
- Canva's API gives PowerPoint only for some designs; refused pages arrive as still pictures. Canva animations do not come across as editable ones.
- Fonts that exist only inside a PowerPoint under another internal name may be substituted in the editor.
- Found in the v2.5.3 sweep of `server.js` and `operator.html`, all fixed by v2.6.1.
- Ids are never reused (`lastIds` in settings, per computer, not synced). Two computers that both delete and add between syncs can still pick the same id.

## Backlog (ask Ben for priorities)
1. Draw tables and charts on the projector (in `pptx.js`, or render slides with DeckCraft).
2. Shrink the app: v2.4.1 installed 299 MB = Node 113, libraries 87, editor 83, rest 16 (download 100 MB). Start with `node_modules`.
3. Remove the old editor in `public/editor.js` and dead CSS in `operator.html`.
4. Start-up window and phones following the colour scheme.
5. Sound engineer and lighting (vision only).
