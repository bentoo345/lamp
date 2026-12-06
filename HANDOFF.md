# Gideon HANDOFF (source of truth)

**Current version: v0.5.2** (December 2026)

## What it is
Worship presentation app in the spirit of ProPresenter/OpenLP/FreeShow. Electron desktop app plus a local web server; phones on the same Wi-Fi follow the slides with chords. Long-term goal: one all-in-one tool (songs, Bible, presentations, media, later lighting).

## Owner and environment
Ben. MacBook Air (Apple Silicon), very recent macOS, Node v26. Project folder: ~/Downloads/Gideon_Project/gideon-vX.Y (new folder per version; copy node_modules across with `ditto`).
- Electron 33 crashed on his macOS (MachPortRendezvous). The working Electron came from his v0.3 folder. package.json says "latest" for fresh installs; never pin 33.
- `npm install` can break Electron (missing path.txt/Frameworks). Fix: `./fix-electron.sh` (start.command runs it automatically).
- Fallback without Electron: `npm run web` (browser; songs then live in ~/gideon.db, not the Electron data folder).

## How to run
Double-click `start.command` (first run installs). Or `npm install && npm start`.

## To update (from the previous version; give Ben this block with the right version numbers every iteration)
```
cd ~/Downloads/Gideon_Project
mkdir -p gideon-v0.5.2
ditto gideon-v0.5.1/node_modules gideon-v0.5.2/node_modules
unzip -q -o ~/Downloads/gideon-v0.5.2.zip -d /tmp/g502
ditto /tmp/g502/gideon-v0.5.2 gideon-v0.5.2
cd gideon-v0.5.2 && ./fix-electron.sh && npm start
```

## Working agreements
British spelling. Keep code structure stable (no big rewrites). Update this file each iteration. Zip is gideon-vX.Y.zip with top folder gideon-vX.Y, no node_modules, includes HANDOFF.md and start.command. Replies short: what changed, how to run, what to test. Ben starts a new chat each iteration.

## File map
- main.js: Electron windows, output window on second display, IPC (toggle-output, set-desktop), Cmd/Ctrl+R/F5 reload and crash auto-reload, min window 1180x640
- preload.js: exposes gideon.toggleOutput / gideon.setDesktop
- server.js: HTTP + WebSocket server; REST: /api/songs, /api/facets, /api/info, /api/qr, /api/pdf, /api/media (GET list, POST upload raw body ?name=, PUT rename, DELETE), /api/settings (global background + per-song override), /api/pres (list, GET/DELETE by id, POST save), /api/pptx (POST raw .pptx, creates a presentation); /media/<file> serves uploads with Range support (video seeking); only localhost may edit, control or fetch media; phones read-only. `view()` builds the broadcast state, including the resolved background (`effBg()`).
- pptx.js: dependency-free .pptx reader (zlib): slide text in presentation order plus the first picture per slide. Only the fallback now (text-only import).
- convert.js: .pptx to PDF with LibreOffice headless (/Applications/LibreOffice.app, Homebrew paths, `soffice` on PATH, or env GIDEON_SOFFICE); `ready()` backs GET /api/convert. Keynote was removed in v0.5.2 (it opened and crashed on Ben's Mac). The browser then draws the PDF pages (pdf.js served from node_modules at /vendor/pdfjs/) to JPEGs, so PowerPoint and PDF slides keep their exact look.
- install-libreoffice.command: double-click helper (Homebrew cask, else opens the download page, then opens LibreOffice once so macOS approves it)
- db.js: SQLite (better-sqlite3) with FTS5 search; columns title, author, skey, tempo, tags (themes), body, ccli, timesig; search filters and facets. v0.5 tables: media(id,name,type,file,scope,owner; scope = media | bg | pres, owner = presentation id for scope pres, null while a draft), pres(id,title,data JSON {bg,slides:[{text,img,bg}]}), settings(k,v JSON: `bg`, `songBg`). Uploaded files live in `<db name>-media/` next to the database (Electron: userData/gideon-media; `npm run web`: ~/gideon-media).
- pdf.js: reads a SongSelect PDF (pdfjs-dist). Merges raised chord numbers, splits two-column pages by section-heading x, places each chord on the lyric run whose x matches (falls back to proportional width estimate), joins ' - ' syllable hyphens. Verified on a pdfplumber run-dump of a real PDF (The Heart of Worship), not yet through pdfjs itself. Debug: `node -e "require('./pdf.js')(require('fs').readFileSync(process.argv[1])).then(console.log)" file.pdf`
- web.js: starts the server without Electron
- public/chords.js: shared library (parse ChordPro, chords-above-lyrics to ChordPro, slides, sections, transpose, chord variations, key chords, section colours, SongSelect parsing, lyric search match)
- public/operator.html: main UI (rail | library | preview | live | screens), song editor, Media tab, Presentations tab and editor (#pd). Helpers near the top: kind()/same()/SL() treat song, pres and media uniformly; pcard/mcard/slideMon draw non-song slides; setHtml() skips redraws when markup is unchanged (stops video thumbnails flickering). Column widths: COLS/cw/.grip block near the end.
- public/output.html: projector page: background layer (cross-fades, hidden on Black), then lyrics / presentation text / full-screen picture or video; auto-fit text, fade
- public/stage.html: phone chord view (transpose, capo, chords toggle, auto-fit text, clock); shows slide text for presentations and the name of live media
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

- v0.5 media model: server state is {song, pres, media, slide, blank, fade, lps, vid, bg}; exactly one of song/pres/media is live. WebSocket `go` accepts songId, presId, mediaId, slide, blank, fade, lps and `vid` ({play, loop, mute, restart}). Video plays on the output window only (the operator monitor shows a still); `vid.rs` is a counter that triggers restart.
- Backgrounds: resolved as slide > presentation > per-song override > global default; `'none'` means no background, null means "use the default". Songs and text slides use them; picture slides and live media ignore them. Videos work as looping muted backgrounds. Black hides the background too.
- Service items are typed: {t:'song'|'pres'|'media', id, title, ...}; items saved before v0.5 have no `t` and count as songs. Next on the last slide moves to the next service item of any type.
- Presentations are our own format (text slides + picture slides), edited in the Presentations tab. PowerPoint import keeps text and pictures only: a slide with a picture and text becomes a text slide using the picture as background, a slide with only a picture becomes a picture slide. Old .ppt files are not supported (save as .pptx).
- Desktop columns: Library, Preview, Live and Screens each have their own pixel width (drag the handle on a column's right edge; double-click a handle to reset it; saved in localStorage `gcols`). Spare space stays empty on the right; if the total is wider than the window the main area scrolls sideways. Minimums: 200 / 200 / 320 / 220.
- Song editor: transpose has no Undo (removed on Ben's request in v0.5); Cancel discards.

- v0.5.1 tabs (Ben's definitions): Presentations = import a PowerPoint, PDF, folder of PNGs or one picture to make a presentation; Media = videos, photos and miscellaneous items; Backgrounds = backgrounds, mainly for songs. Media rows carry a `scope`; the Media tab shows scope media, Backgrounds shows bg, and a presentation's own pictures (scope pres) never appear in either. Saving a presentation claims its pictures (owner); deleting it deletes them; cancelling a draft discards them (/api/assets/discard; the server also drops unowned pres pictures at start-up).
- Import is draft-first: Import file / Import folder / + New open the editor and nothing is saved until Save (Cancel leaves no trace). Several PowerPoints/PDFs selected at once are saved straight away, one presentation each. All pictures in one selection or folder become one slideshow (natural filename order); folder name = title.
- Imported PowerPoint/PDF pages are picture slides (exact look, not editable text). Slides can still be added as text slides.
- Presentation backgrounds: none unless set (presentation level, overridable per slide); the default background applies to songs only. Backgrounds pick only from the Backgrounds tab (plus whatever an older setting already points to).
- Selection: plain click selects one and previews, shift-click selects a range, ctrl/cmd-click adds, right-click opens a menu (delete, add to service), Delete/Backspace deletes with confirmation, Esc clears, ctrl/cmd-A selects all. Works in Media, Backgrounds and Presentations (S/GR/selClick/selMenu in operator.html).
- The Screens preview plays the live video (muted) and follows Pause/Restart/Loop; looping background videos play there too. Preview and Live cards stay still by design.

- v0.5.2: Screens preview (setMon in operator.html) keeps a persistent background layer and a separate text layer, so a background video is never rebuilt when the slide or even the song changes (same file = same element); Black/Desktop hide the layer instead of removing it (matches the output page, where the video keeps running). The Live column only toggles the `on` class when the slide list is unchanged.
- v0.5.2: Presentations tab shows whether PowerPoint import is ready (checkConvert, GET /api/convert) and a "How to install" help. Default background is shown on its card (★ Default badge) with a text button "Set as default" / "★ Default background" (the old ▣ icon was not clear).

## Known bugs and limits
- SongSelect PDF import: v0.4.3 matches the real sample's layout in tests; if a real import still looks wrong, run the debug command above on that PDF and compare (pdfjs may split text runs differently from the test dump).
- Desktop mode and the output window are untested on a real projector.
- Phone clock uses the phone's own clock.
- Bible tab is a placeholder.
- LibreOffice may substitute fonts that are not installed on the Mac (PowerPoint's own fonts live inside its app bundle); if text looks different, exporting a PDF from PowerPoint is exact. Verified headless (v0.5.2) that LibreOffice keeps a full-slide background picture, foreground picture, fonts and sizes.
- Text-only .pptx fallback (no LibreOffice) loses layout; it is offered with a warning.
- v0.5.1 was tested headless against the real server with LibreOffice (conversion, PDF, folder, PNG, multi-select, video monitor); not yet on Ben's Mac or in Electron. Keynote conversion is untested. Without LibreOffice or Keynote, .pptx import offers a text-only fallback, or the user exports a PDF from PowerPoint.
- Media imported by v0.5 (pptx pictures) stays in the Media tab; Ben can multi-select and delete it.
- v0.5 was tested in a headless browser against the real server code (with a SQLite shim); not yet on Ben's Mac, a real projector or in Electron. Video sound plays from the output window; HEVC .mov may not play (use MP4/H.264).
- Large videos are copied into the media folder (no transcoding; the thumbnail is the first frame).
- PowerPoint import ignores layout, fonts, animations and speaker notes; pictures on the slide master are not imported.
- Deleting a media item that a presentation uses leaves that slide blank; no warning yet.
- Per-song background is stored in settings (not in the song row), so it is not exported with the song.
- No song order/arrangement; duplicate a section to repeat a chorus.
- Fade crossfade can glitch if slides change faster than the fade time.

## Backlog (priority order)
1. Test v0.5.2 on Ben's Mac after installing LibreOffice (real .pptx fidelity, fonts), and fix what he finds. Then a usability pass against Nielsen's 10 heuristics (Ben noted the default-background control was not obvious; check icon-only buttons across the app).
2. Bible tab.
3. Media follow-ups: video scrubber, per-media volume, timer/countdown slides, transitions, richer presentation editing (text size/position), PDF-to-slides, duplicate presentation. Import options per song (control how each imported song is split and displayed: lines per slide, section grouping); per-song/per-section override of lines per slide; song order/arrangement; per-section hotkeys; fewer clicks (more keyboard shortcuts).
4. Phone remote-control mode; hosting phones without a router.
5. Add/edit screens; global settings (hotkeys, dark/light/system).
6. Better PDF import (v1.0); swipe-to-delete.
7. Canva sign-in; lighting control.

## Changelog
- v0.5.2: Keynote conversion removed (crashed); LibreOffice-only route with a ready/not-ready status line, clearer messages and install-libreoffice.command; Screens preview no longer flashes or restarts background video when slides change; clearer default-background button and badge.
- v0.5.1: Presentations / Media / new Backgrounds tabs with separate storage; presentation pictures no longer land in Media; import is draft-first (Cancel leaves nothing); import PowerPoint (converted to PDF via LibreOffice/Keynote for exact look), PDF, folder of PNGs or single picture; shift-click multi-select with right-click delete (also ctrl/cmd-click, Delete key); live video moves in the Screens column; presentations default to no background.
- v0.5: media pipeline. Media tab (upload images/video, drag-and-drop, preview, send live, add to service, rename, delete), video controls (play/pause, restart, loop, mute), default background plus per-song override (song editor, Details tab), Presentations tab (own editor, PowerPoint .pptx import, slideshow from images), typed service items, output/phone pages handle media and presentations; desktop columns resizable independently; transpose Undo button removed.
- v0.4.5: chord extensions drawn small/raised (Chords.fmt), Nashville numbers too; editor 'Transpose song' (▼ ▲, to-key dropdown, Undo) via Chords.transposeText.
- v0.4.4: automatic lines-per-slide split (shared setting); section title only on the first block of a section in Preview, Live and phone view.
- v0.4.3: editor tabs, phone section title only on first block, 'All time sig', PDF import rebuilt for the real SongSelect layout (two columns, superscripts, header tempo/time).
- v0.4.2: fade on one row with pill UI, two-page editor restored (Details bug fixed), phone tinted section blocks, ABC/123 Nashville toggle, PDF chord placement rewrite.
- v0.4.1: clock to header, fade layout fix, no editor page toggle (collapsible Details), key/theme/time filters, right-click song menu, lighter phone section labels, start.command, HANDOFF.md.
- v0.4: double-click in Preview, "Key of X", section colours, left rail, live transport, Show/Black/Desktop, typed fade, clock, reload shortcut, editor pages, chord replace, PDF import.
- v0.3: preview/live split, sections editor, search jump. v0.2: four columns, QR. v0.1: first release.
