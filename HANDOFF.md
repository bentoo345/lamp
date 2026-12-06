# Gideon HANDOFF (source of truth)

**Current version: v0.4.5** (December 2026)

## What it is
Worship presentation app in the spirit of ProPresenter/OpenLP/FreeShow. Electron desktop app plus a local web server; phones on the same Wi-Fi follow the slides with chords. Long-term goal: one all-in-one tool (songs, Bible, presentations, media, later lighting).

## Owner and environment
Ben. MacBook Air (Apple Silicon), very recent macOS, Node v26. Project folder: ~/Downloads/Gideon_Project/gideon-vX.Y (new folder per version; copy node_modules across with `ditto`).
- Electron 33 crashed on his macOS (MachPortRendezvous). The working Electron came from his v0.3 folder. package.json says "latest" for fresh installs; never pin 33.
- `npm install` can break Electron (missing path.txt/Frameworks). Fix: `./fix-electron.sh` (start.command runs it automatically).
- Fallback without Electron: `npm run web` (browser; songs then live in ~/gideon.db, not the Electron data folder).

## How to run
Double-click `start.command` (first run installs). Or `npm install && npm start`.

## Working agreements
British spelling. Keep code structure stable (no big rewrites). Update this file each iteration. Zip is gideon-vX.Y.zip with top folder gideon-vX.Y, no node_modules, includes HANDOFF.md and start.command. Replies short: what changed, how to run, what to test. Ben starts a new chat each iteration.

## File map
- main.js: Electron windows, output window on second display, IPC (toggle-output, set-desktop), Cmd/Ctrl+R/F5 reload and crash auto-reload, min window 1180x640
- preload.js: exposes gideon.toggleOutput / gideon.setDesktop
- server.js: HTTP + WebSocket server; REST: /api/songs, /api/facets, /api/info, /api/qr, /api/pdf; only localhost may edit or control; phones read-only
- db.js: SQLite (better-sqlite3) with FTS5 search; columns title, author, skey, tempo, tags (themes), body, ccli, timesig; search filters and facets
- pdf.js: reads a SongSelect PDF (pdfjs-dist). Merges raised chord numbers, splits two-column pages by section-heading x, places each chord on the lyric run whose x matches (falls back to proportional width estimate), joins ' - ' syllable hyphens. Verified on a pdfplumber run-dump of a real PDF (The Heart of Worship), not yet through pdfjs itself. Debug: `node -e "require('./pdf.js')(require('fs').readFileSync(process.argv[1])).then(console.log)" file.pdf`
- web.js: starts the server without Electron
- public/chords.js: shared library (parse ChordPro, chords-above-lyrics to ChordPro, slides, sections, transpose, chord variations, key chords, section colours, SongSelect parsing, lyric search match)
- public/operator.html: main four-column UI (rail | library | preview | live | screens) and song editor
- public/output.html: projector page (lyrics only, auto-fit, fade)
- public/stage.html: phone chord view (transpose, capo, chords toggle, auto-fit text, clock)
- start.command, fix-electron.sh, docs/ (CHANGELOG, ROADMAP, feedback)

## Decisions
- Song body is ChordPro with `{c: Verse 1}` section headers; a blank line inside a section starts a new slide.
- Live state lives in server memory: {song, slide, blank, fade, lps}; WebSocket message `go` with songId/slide/blank/fade/lps. `lps` = lines per slide (default 2, 0 = off) is applied client-side via `Chords.lps` in `Chords.slides()`, so every page splits identically; operator is the source of truth and re-sends it on connect. Phones receive the same state.
- Click = preview, double-click = live (timing-based detector, not the dblclick event). Preview shows chords (toggle); Live and output show lyrics only.
- Output modes: Show, Black (blank), Desktop (output window hidden so wallpaper shows).
- Editor: two TABS (Lyrics & chords | Details) plus Next/Back buttons. Tab 1 = title, key, sections/lyrics/chords; page 2 = artist, CCLI, themes (comma separated), time signature, tempo. Global `[hidden]{display:none!important}` is needed (author display rules otherwise defeat hidden).
- Phone view: a section title is shown only on the first block of that section. Chords on/off plus ABC/123 (Nashville numbers relative to the song key, relative major for minor keys); numbers ignore transpose/capo. Sections are tinted blocks with bold coloured headings.
- Live controls: Show/Black/Desktop and Fade stay on one row (Live column min width 320px). Sections chosen from a list with a number; intro/outro/interlude/instrumental are chords-only.
- Chord variations replace the chord under the cursor or the one just inserted.
- Section colours: Verse blue, Chorus coral, Pre-Chorus purple, Bridge teal, Tag pink, Intro/Outro/Interlude grey.
- Layout has a minimum width (1180px) so columns never squash.

## Known bugs and limits
- SongSelect PDF import: v0.4.3 matches the real sample's layout in tests; if a real import still looks wrong, run the debug command above on that PDF and compare (pdfjs may split text runs differently from the test dump).
- Desktop mode and the output window are untested on a real projector.
- Phone clock uses the phone's own clock.
- Bible, Presentations, Media tabs are placeholders.
- No song order/arrangement; duplicate a section to repeat a chorus.
- Fade crossfade can glitch if slides change faster than the fade time.

## Backlog (priority order)
1. v0.5 media pipeline: Media tab (images/video, add to service, send live), backgrounds (global default plus per-song override), PowerPoint import then basic editing.
2. Bible tab.
3. Import options per song (control how each imported song is split and displayed: lines per slide, section grouping); per-song/per-section override of lines per slide; song order/arrangement; per-section hotkeys; fewer clicks (more keyboard shortcuts).
4. Phone remote-control mode; hosting phones without a router.
5. Add/edit screens; global settings (hotkeys, dark/light/system).
6. Better PDF import (v1.0); swipe-to-delete.
7. Canva sign-in; lighting control.

## Changelog
- v0.4.5: chord extensions drawn small/raised (Chords.fmt), Nashville numbers too; editor 'Transpose song' (▼ ▲, to-key dropdown, Undo) via Chords.transposeText.
- v0.4.4: automatic lines-per-slide split (shared setting); section title only on the first block of a section in Preview, Live and phone view.
- v0.4.3: editor tabs, phone section title only on first block, 'All time sig', PDF import rebuilt for the real SongSelect layout (two columns, superscripts, header tempo/time).
- v0.4.2: fade on one row with pill UI, two-page editor restored (Details bug fixed), phone tinted section blocks, ABC/123 Nashville toggle, PDF chord placement rewrite.
- v0.4.1: clock to header, fade layout fix, no editor page toggle (collapsible Details), key/theme/time filters, right-click song menu, lighter phone section labels, start.command, HANDOFF.md.
- v0.4: double-click in Preview, "Key of X", section colours, left rail, live transport, Show/Black/Desktop, typed fade, clock, reload shortcut, editor pages, chord replace, PDF import.
- v0.3: preview/live split, sections editor, search jump. v0.2: four columns, QR. v0.1: first release.
