# LAMP HANDOFF (source of truth)

**Current version: v0.11.4** (2026-12-16). v0.11 theme (Ben): Settings tab and hotkeys; then UI/UX clean-up and bug fixes in later 0.11.x. v0.10 was screen editing. Renamed from Gideon to LAMP (Lights, Audio, Media & Presentation).

## Ben's standing remarks (read first)
- Keep iterations and replies tight: he is on the free plan and wants more edits for less processing, still with great results.
- Text size: each song follows the global style unless given its own. The global size may be huge; "Split: n lines" (n lines on screen) is what caps it, and he likes that. But text should not shrink more than needed, and size should not differ drastically between songs. Current answer: `SONG_FLOOR` = 0.8 in chords.js `fitSong` (tune this first if he still finds it too small or too uneven).
- Bible slides show the whole selected range on every slide.

## What it is
Worship presentation app in the spirit of ProPresenter/OpenLP/FreeShow. Electron desktop app plus a local web server; phones on the same Wi-Fi follow the slides with chords. Long-term goal: one all-in-one tool (songs, Bible, presentations, media, later lighting).

## Owner and environment
Ben. MacBook Air (Apple Silicon), very recent macOS, Node v26. The code is a GitHub repository at ~/Downloads/LAMP_Project/lamp (published with GitHub Desktop).
- Electron 33 crashed on his macOS (MachPortRendezvous). The working Electron came from his v0.3 folder. package.json says "latest" for fresh installs; never pin 33.
- `npm install` can break Electron (missing path.txt/Frameworks). Fix: `./fix-electron.sh` (start.command runs it automatically).
- Fallback without Electron: `npm run web` (browser; songs then live in ~/lamp.db, not the Electron data folder).

## How to run
Double-click `start.command` (first run installs). Or `npm install && npm start`.

## To update (give Ben this block each iteration)
```
cd ~/Downloads/LAMP_Project
rm -rf /tmp/lamp-update
unzip -q ~/Downloads/lamp-vX.Y.Z.zip -d /tmp/lamp-update
rsync -a --delete --exclude .git --exclude node_modules /tmp/lamp-update/lamp/ lamp/
cd lamp && npm install && ./fix-electron.sh && npm start
```
Once tested: `./publish.command` does everything (commit, tag, push, GitHub Release). Ben approved this in v0.6.1, replacing the older "does not push" rule. No "Push origin" or manual `gh release create`.

The name is LAMP everywhere, overriding any older instruction that says gideon.

Repository: github.com/bentoo345/lamp (folder ~/Downloads/LAMP_Project/lamp).

## Working agreements
British spelling. Keep code structure stable (no big rewrites). Each iteration: update this file, README.md, package.json version and add `## vX.Y.Z - YYYY-MM-DD` plus short bullets at the top of CHANGELOG.md (the first bullet is short: publish.command uses it as the commit summary). Return lamp-vX.Y.Z.zip with one top folder `lamp`. Never include node_modules, build output, .DS_Store, logs, zips, secrets, personal song data, SongSelect PDFs, PowerPoints or videos. Replies short.

## File map
- start.js: `npm start` launcher; runs Electron and filters the macOS "Window move completed without beginning" line from stderr
- main.js: Electron windows, output window on second display, IPC (toggle-output, set-desktop), Cmd/Ctrl+R/F5 reload and crash auto-reload, min window 1180x640
- migrate.js: first-start copy of Gideon data (gideon.db, -media, -fonts, Local Storage) to LAMP names; old files kept; db copied last so a failed copy retries
- preload.js: exposes lamp.toggleOutput / lamp.setDesktop
- server.js: HTTP + WebSocket server; REST: /api/songs, /api/facets, /api/info, /api/qr, /api/pdf, /api/media (GET list, POST upload raw body ?name=, PUT rename, DELETE), /api/settings (global background + per-song override), /api/pres (list, GET/DELETE by id, POST save), /api/pptx (POST raw .pptx, creates a presentation); /media/<file> serves uploads with Range support (video seeking); only localhost may edit, control or fetch media; phones read-only. `view()` builds the broadcast state, including the resolved background (`effBg()`).
- pptx.js: native .pptx reader, no dependencies and no extra software. Each slide becomes a designed slide {w,h (pt), bgc, bgi, els:[...]} where an element is a `box` (text box or shape: x,y,w,h in % of the slide, rot, fill, fimg, ln, geom, va, ins, nw, paras:[{al,ml,ind,ls,sb,sa,bu,runs:[{t,sz (pt),c,f,b,i,u,up}]}]) or an `img` (x,y,w,h, img id, crop). Follows master > layout > slide inheritance (placeholder positions, text styles, theme colours/fonts, backgrounds, master/layout pictures and shapes, groups). Pictures go to the `store` callback (server saves them as scope-pres assets, de-duplicated per file). Not imported (counted in `skipped` and reported): tables, charts, SmartArt, freeform shapes, diagonal lines, EMF/WMF/SVG pictures. A line break inside a paragraph is split into its own paragraph.
- db.js: SQLite (better-sqlite3) with FTS5 search; columns title, author, skey, tempo, tags (themes), body, ccli, timesig; search filters and facets. v0.5 tables: media(id,name,type,file,scope,owner; scope = media | bg | pres, owner = presentation id for scope pres, null while a draft), pres(id,title,data JSON {bg,tr,slides:[{text,img,bg,tr,trd,loop}]}), settings(k,v JSON: `bg`, `songBg`). Uploaded files live in `<db name>-media/` next to the database (Electron: userData/lamp-media; `npm run web`: ~/lamp-media).
- pdf.js: reads a SongSelect PDF (pdfjs-dist). Merges raised chord numbers, splits two-column pages by section-heading x, places each chord on the lyric run whose x matches (falls back to proportional width estimate), joins ' - ' syllable hyphens. Verified on a pdfplumber run-dump of a real PDF (The Heart of Worship), not yet through pdfjs itself. Debug: `node -e "require('./pdf.js')(require('fs').readFileSync(process.argv[1])).then(console.log)" file.pdf`
- web.js: starts the server without Electron
- fonts.js: finds fonts (Office app bundles, Office cloud fonts, system folders, `<db name>-fonts/` for user-added .ttf/.otf); /fonts.css, /fonts/<n>, /api/fonts
- canva.js: Canva Connect API (OAuth PKCE, list designs, export png/mp4); routes /api/canva/{status,config,login,logout,designs,import} and /canva/callback in server.js; keys and tokens in settings key `canva`
- public/screens.js: shared by server, screen.html, stage.html and operator: screen and phone settings (`BASE`, `PRESETS`, `clean`, `phone`) and metronome maths and click (`beat`, `bpmOf`, `beatsOf`, `click`)
- public/screen.html: renderer for added screens (`?id=`; `preview=1` hides the sound button; `edit=1` takes a draft by postMessage and shows sample words)
- public/screens-ui.js: operator's Screens column additions (thumbnails, editor dialog #scd, open/link/delete, metronome controls); exposes only `window.ScreensUI`
- public/editor.js: slide editor (loaded after operator.html's script and shares its globals, so top-level names must not clash)
- test/smoke.js: `npm test`, no-install checks of the importers, PDF clean-up, merging and Bible parsing. Run it before every release.
- bible.js: Bible CSV import, reference/abbreviation parsing, search route, passage-to-slides. db.js holds the tables (bible_books, bible_verses, bible_fts).
- public/chords.js: shared library (`fitSong` one text size per song, `joinHyphens`, `frames` incl. mask effects; parse ChordPro, chords-above-lyrics to ChordPro, slides, sections, transpose, chord variations, key chords, section colours, SongSelect parsing, lyric search match)
- public/operator.html: main UI (rail | library | preview | live | screens), song editor, Media tab, Presentations tab and editor (#pd). Helpers near the top: kind()/same()/SL() treat song, pres and media uniformly; pcard/mcard/slideMon draw non-song slides; setHtml() skips redraws when markup is unchanged (stops video thumbnails flickering). Column widths: COLS/cw/.grip block near the end.
- public/output.html: projector page: background layer (cross-fades, hidden on Black), then lyrics / presentation text / full-screen picture or video; auto-fit text, fade
- public/stage.html: phone chord view (transpose, capo, chords toggle, auto-fit text, clock); shows slide text for presentations and the name of live media
- start.command, fix-electron.sh, publish.command (checks gh sign-in and that origin is not ahead; commit, annotated tag, atomic push, `gh release create`; re-runnable), .gitignore, README.md, CHANGELOG.md, docs/ (ROADMAP.md, images/operator.png: README screenshot using a public-domain hymn)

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
- Presentations are our own format: text slides, picture slides (PDF pages, folder pictures) and designed slides (imported PowerPoint, or "+ Designed slide"). Designed slides are drawn by `Chords.richBox` (public/chords.js) with CSS; font sizes use cqh so a slide looks the same at any size. The same function draws the Preview/Live cards, the Screens preview, the projector page and the slide editor. Edit a designed slide with "Edit slide…" (public/editor.js, see v0.5.4 below).
- Desktop columns: Library, Preview, Live and Screens each have their own pixel width (drag the handle on a column's right edge; double-click a handle to reset it; saved in localStorage `gcols`). Spare space stays empty on the right; if the total is wider than the window the main area scrolls sideways. Minimums: 200 / 200 / 320 / 220.
- Song editor: transpose has no Undo (removed on Ben's request in v0.5); Cancel discards.

- v0.5.1 tabs (Ben's definitions): Presentations = import a PowerPoint, PDF, folder of PNGs or one picture to make a presentation; Media = videos, photos and miscellaneous items; Backgrounds = backgrounds, mainly for songs. Media rows carry a `scope`; the Media tab shows scope media, Backgrounds shows bg, and a presentation's own pictures (scope pres) never appear in either. Saving a presentation claims its pictures (owner); deleting it deletes them; cancelling a draft discards them (/api/assets/discard; the server also drops unowned pres pictures at start-up).
- Import is draft-first: Import file / Import folder / + New open the editor and nothing is saved until Save (Cancel leaves no trace). Several PowerPoints/PDFs selected at once are saved straight away, one presentation each. All pictures in one selection or folder become one slideshow (natural filename order); folder name = title.
- Imported PowerPoint/PDF pages are picture slides (exact look, not editable text). Slides can still be added as text slides.
- Presentation backgrounds: none unless set (presentation level, overridable per slide); the default background applies to songs only. Backgrounds pick only from the Backgrounds tab (plus whatever an older setting already points to).
- Selection: plain click selects one and previews, shift-click selects a range, ctrl/cmd-click adds, right-click opens a menu (delete, add to service), Delete/Backspace deletes with confirmation, Esc clears, ctrl/cmd-A selects all. Works in Media, Backgrounds and Presentations (S/GR/selClick/selMenu in operator.html).
- The Screens preview plays the live video (muted) and follows Pause/Restart/Loop; looping background videos play there too. Preview and Live cards stay still by design.

- v0.5.2: Screens preview (setMon in operator.html) keeps a persistent background layer and a separate text layer, so a background video is never rebuilt when the slide or even the song changes (same file = same element); Black/Desktop hide the layer instead of removing it (matches the output page, where the video keeps running). The Live column only toggles the `on` class when the slide list is unchanged.
- v0.5.2: Default background is shown on its card (★ Default badge) with a text button "Set as default" / "★ Default background" (the old ▣ icon was not clear). The LibreOffice route (v0.5.1/0.5.2) was removed in v0.5.3 in favour of native import.

- v0.5.3: layout. Library, Preview and Live have their own widths (drag the handle on a column's right edge, double-click resets; localStorage `gcols3`); Screens takes the rest and has no handle, so the window edge is the limit; widths shrink with the window (applyCols) and nothing scrolls sideways.
- v0.5.3: the Screens preview mirrors the projector's timing: text/picture/video layer fades out, swaps, fades in over the Fade time; the background layer fades over 0.4 s on Black; a background video keeps playing (setMon in operator.html).
- v0.5.3: reload while a presentation is live: slides draw before the media list arrives, so `loadMedia` now re-renders Preview and Live, and cards fall back to the server-resolved `im`/`files`.
- v0.5.3: a toast confirms adding to the service (svcAdd/toast). Cards in Media and Backgrounds no longer have an edit button; rename is in the right-click menu. Esc leaves full screen (main.js before-input-event).

- v0.5.4 slide editor: works on a copy of all slides (Done keeps, Cancel confirms then discards). Click selects, second click or double-click types in place; formatting applies to highlighted words, else the whole box. The model is the truth: typing is read back from the contenteditable (`readBack`). Text and picture slides can be "made editable".
- v0.5.4 renderer: `Chords.richBox` resets inherited page styles (this was the "everything bold" bug) and uses single-quoted url() inside style attributes (this was the missing-background bug). Keep both.
- v0.5.4 Canva: designs are exported into Gideon (pictures per page, or MP4) rather than presented from canva.com, so it works offline on the day and uses the normal output, fade and service order. Imports are draft-first. Slides from Canva are pictures; edit the design in Canva and import again.
- v0.5.4: video buttons are 34px high; Fade is a plain text field; Rename uses its own dialog (Electron has no prompt()).

- v0.5.5 fonts: pptx.js returns `embedded` [{family, style, data}] (raw or EOT-wrapped TTF/OTF); server.js saves them via fonts.addEmbedded to `<db>-fonts/pptx~<name>~<style>.ttf`, registered under the name the slides use. A face with no bold partner is declared for all weights (prevents double bold). Installed fonts are never replaced.
- v0.5.5: Canva is a sub-tab of Presentations (#psub, #v_mine, #v_canva, presSub()).

- v0.6.0 rename: userData is now `.../Application Support/LAMP` (package.json productName). localStorage keys g* in operator.html are kept on purpose so settings survive. Older history below says "Gideon"; it is the same app.
- v0.6.1: GitHub Desktop did not push the command-line tag for v0.6.0, so publish.command pushes it itself.
- v0.6.0: releases are made with `gh release create` (no GitHub Actions workflow, which would clash with it). GitHub attaches the source zip itself.

- v0.7.0 transitions: presentations only (songs and media use the Fade box). `tr` on the presentation, `tr`/`trd` per slide (slide wins; '' = standard fade-out/fade-in). Choosing at presentation level clears slide choices. Shared code in chords.js (`TRANS`, `trans`, `transTime`, `ghost`, `animate`), used by output.html and the Screens preview; the old layer is a `.ghost` copy underneath. No transition when coming back from Black.
- v0.7.0 animated slides: a picture slide whose `img` is a video (plays once and holds the last frame; `loop` per slide). Cards show the last frame (`video[data-end]`). Canva `anim` import = one MP4 export per page (`format.pages:[n]`), requested page by page from the browser; 429 is retried.
- v0.7.0 lines: song lyric lines never wrap (`.ly`); `Chords.fitLines` shrinks the projector and Screens text, `fitCards` shrinks Preview/Live cards (minimum 8px). Presentation text slides still wrap.
- v0.7.0 layout: column minimums are now 270 / 270 / 320 / 220 (replaces the figures above); applyCols never shrinks below them.
- v0.7.0 icons: bin (`TRASH` in operator.html, also used by editor.js) = delete; × = remove from service only.
- v0.7.0 header: clock ticks on the second boundary; battery level via navigator.getBattery (level and charging, not LAMP's own power use).

- v0.7.1 builds: designed slides only. Per element `an:[{k,fx,out,dir,p,dl,d}]` (k = click, 0 = on arrival; p = paragraph range). `Chords.steps/build` in chords.js; server `state.step` (reset when `slide` changes). pptx.js `animationsOf` reads the main sequence only. Note: editor.js owns a global `step()`, so operator.html uses `lvStep`.
- v0.7.1 fade (replaces the fade-out/fade-in of earlier versions): every change cross-fades over `state.fade` (0-10 s) via `Chords.ghost/animate`; the projector's `#fg[data-iso]` + plus-lighter stops a dip to black. Fade above 0 overrides a slide's imported transition length.
- v0.7.1 service: `svcAt` is the live service position (so a repeated song works); "Whole service" (`flowOn`) lists every item in the Live column; `goItem`, `next`, `prev` cross items both ways. `cache`/`itemData` hold item data for the view and thumbnails, cleared after any songs/pres write.
- v0.7.1 lines (replaces the v0.7.0 card fitting): split n takes n lines, remainder last; all lyric cards are 14px and an over-long line is narrowed with scaleX. List rows with thumbnails use class `rt` (`.th` is already the media thumbnail).

- v0.7.2 import: pdf.js recovers ligatures from the PDF's `/ActualText` marks (pdfjs returns NUL); number charts are detected (no lettered chord lines) and converted to letters in the song key; `Chords.dropNotes` removes (To …), (1.), (x2) but keeps bracketed chords (Ben undecided); lettered sections are renumbered; Post-Chorus added. A single imported file is a draft until Save; several ask for confirmation.
- v0.7.2 lines (replaces the v0.7.1 rule): split n never leaves one line alone; it joins the previous slide (n+1).
- v0.7.2 clicks: slide `rv` (Points on click, `Chords.reveal`, overrides imported `an`), slide `hold` (animated video waits for Next; set by Canva anim import).
- v0.7.2 layout: the Live column does not scroll as a whole; only `#lvgrid` does.

- v0.8.0 split (replaces the v0.7.2 rule): `Chords.slides(text, n)` gives exactly n lines per slide; the last slide of a section may have fewer, even one. Reason (Ben): the point of the button is that the projector shows n lines, assuming each imported line is a good break. A line-break editor may come later. Reverse only if Ben asks.
- v0.8.0 squish removed: cards (Preview/Live) wrap long lines (`fitCards` is now an empty stub, kept so call sites stay). Projector and Screens preview keep one lyric line per line and use `Chords.fitSong`: the smallest size that fits every slide of the song, cached (only when split is on; split off fits each slide).
- v0.8.0 import: `Chords.dropNotes` also removes (N.C.)/N.C., broader (To Ch. 3)-style notes, and any bracketed non-chord group beside chords (alternative chords such as (Am) or (4) stay). `tr()` never transposes N.C. (older saved songs too). `IGN` accepts bar lines, repeat marks and dots. pdf.js: a raised "sus"/"2" is glued to a root that ends a longer run (intro line); everything below the CCLI/copyright line is cut by y; `joinHyphens` fixes "Ho - ly" (also used for pasted text). fromSongSelect splits "A | B | C" into "A, B, C" for the artist.
- v0.8.0 artists: Details tab has chips (`arts`, `addArt`); stored as one string "A, B, C" (no schema change; split on , | ;).
- v0.8.0 effects: pptx.js `FX` maps more PowerPoint preset numbers (blinds, checker, box, circle, diamond, split, wheel, wedge, strips, stretch, grow; dissolve = fade). `Chords.frames` animates a registered `--p` number through CSS masks/clip-paths (Chromium/Electron only). Subtype numbers for blinds/split directions are from memory of PowerPoint's file format, so directions may be swapped. Decks must be re-imported.
- v0.8.0 service bars: Live column item headers (`.fh`) are tinted by type (song blue, presentation purple, media green); the current item is solid. Ben asked for service "breaks" to look different; a real heading/break item type (e.g. Welcome, Offering) is not built.

- v0.8.1 lesson: operator.html's CSS variables (`--bg --p --b --t --m --a --c --tc`) and class names (`.chip` = section label, `.card`, `.sec`, `.fh`) are shared. v0.8.0 registered a CSS property named `--p` (panel colour), which blanked every `var(--p)` background, and reused `.chip` for artists. Animation property is now `--fxp`; artist chips are `.arc`. Before adding a variable or class, grep for it first.
- v0.8.1 testing: the operator page can be loaded headless (Playwright + a static server on public/, `/api/*` mocked) to catch CSS and script errors without Electron.

- v0.8.2 Bible: tables `bible_books` (shared) and `bible_verses` (per version, FTS5 index). Import replaces a version of the same name. A chosen passage becomes a normal presentation (title like "John 3:16–18 (ESV)", data.bible=1), reused when the same passage is sent again and hidden from the Presentations list; so preview, service, projector and stage need no Bible-specific code. Service items use sub:'Bible'. Slides: verse numbers as superscripts, reference line at the bottom; per slide Auto (about 300 characters, never across a chapter) or 1-3 verses. Ben's CSV format: books.csv (book_id, testament_id, book_name, book_abbreviation), verses.csv (book_id, chapter, verse, text). Ben asked for opinions on the layout; Bible text is not shipped (licence).
- v0.8.2 import: `REST`/`NUMTOK` accept "no" (D2(no3)); a row that failed chord detection was read as lyrics. pdf.js `cleanPage` drops the "Title - N" label (top of later pages) and everything under the copyright line; `chordTokens` glues "(G2" + ")" and "D" + "2(no3)"; a short lyric row under a full-width lyric row is joined to it (wrapped line). dropNotes also removes (Last x), (To Instr.2), (1.).
- v0.8.2 test setup: Node 22 `node:sqlite` can stand in for better-sqlite3 (small shim) to run db.js and bible.js without Electron; Playwright drives operator.html against a stub server.

- v0.8.3: the Songs list has one "+ Add song ▾" menu (Import from files / Paste a song / Write a new song) because Ben kept pressing "New song" when he meant Import; files can also be dropped on the list (`importSongs(files)`). The Bible tab's default page is the book list (OT/NT, accordion to chapters; `/api/bible/status` now returns chapter `counts`); "☰ All books" returns to it. Import: "(N.C. b65)" drops N.C. and its bracket (`dropNotes` balances brackets); lone brackets are removed in `chordTokens`; "(V)" style markers are notes.

- v0.8.4 import: bar lines `|`, `||:`, `:||`, `%` and rest dots are dropped everywhere (`BARS` in chords.js and pdf.js; a line of only symbols is removed), because Ben says they mean nothing to him. (Rhythm dots in "4 . . 6m" go too.)
- v0.8.4 Bible header: `#bhead` is one sticky block (version select + Import… + search + the send bar) with a solid background and negative margins to cover the column padding. Do not make the pieces sticky separately: text showed through the gaps. Chapter counts are no longer shown.
- v0.8.4 Canva: `http()` in canva.js tries Electron `net.fetch`, then Node fetch, then `https` over IPv4, with a readable error (`why(e)` reads e.cause.code). Ben's "fetch failed" on sign-in is probably one network path failing (IPv6, proxy or VPN); the real cause is unconfirmed, as it could not be reproduced without network access.

- v0.8.5 Bible clicks: single click on a verse selects it AND previews it (`bMake(previewPres)`); double-click sends it live; Shift/Cmd-click still select ranges (and preview them). A text-search hit opens its chapter with that verse selected and previewed. Disabled buttons now look disabled (`button:disabled{opacity:.38}` is global).
- v0.8.5 Screens glitch: with a Fade time set, the ghost (outgoing) layer in a `.mon` was stretched to the full monitor width while the live text shrink-wraps, so the old text re-wrapped at the start of every crossfade (most visible on long Bible slides). `Chords.ghost()` now freezes the ghost at the live layer's measured box when the parent is `.mon` (not for full/ly layers). The projector (output.html) was not changed.

- v0.8.6 OpenLP: `Chords.fromOpenLyrics` (regex based, no DOM needed) reads OpenLyrics/OpenLP .xml: titles (alternates become "Title (Alt)"), authors, ccliNo, key (or OpenLP's `[=E]` marker, else `guessKey` from the chords), themes -> tags, tempo, timeSignature, verses with `<chord name|root|structure|bass>`, `<br/>`, and `<p/>` page breaks -> blank line (a new slide). verseOrder is followed, so a repeated chorus is written out again. Second-language copies of a verse are ignored. No copyright field exists in LAMP, so it is not kept.
- v0.8.6 mass import: `importSongs(files)` in operator.html accepts pdf/xml/txt/ChordPro, reads in turn (PDFs through /api/pdf), merges same-song files in the batch (`Chords.sameSong` by CCLI or normalised title without brackets; `Chords.mergeSongs` keeps the copy with chords, then the fuller one, then the PDF, and fills blanks from the other), skips songs already in the library (`/api/songs/index`), asks once, saves 100 at a time. One file still opens in the editor. Folder import uses a `webkitdirectory` input and dropped folders are walked with `webkitGetAsEntry`.
- v0.8.6 BUG LESSON: in v0.8.4 a `\n` typed inside a patch string became a literal backslash-n inside a `//` comment in chords.js, which swallowed `const NCH` and broke every file import and transposing, while my tests (which never called parseImport) still passed. test/smoke.js now covers parseImport; run `npm test` and exercise the real import path before shipping.
- v0.8.6 Screens column: Ben reported that a Live-column slide click sometimes did not reach the Screens preview (the projector was fine) and Show/Black needed two clicks. Not reproducible in headless Chromium against the real server and WebSocket code (single clicks always worked), so the cause is unconfirmed. Changes made as likely causes: Electron windows now use `acceptFirstMouse: true` (a click on an inactive window used to only focus it) and `backgroundThrottling: false`; Show/Black and same-item Live clicks update the preview at once instead of waiting for the server echo; `fitLines` estimates the size from one measurement instead of shrinking 3% at a time (a long song could block the window for a while on its first view); `renderOut` is wrapped so one error cannot leave the preview stale and shows a toast. If it persists, ask Ben whether the Screens preview stays on the old slide or freezes, and for the Electron console output (View > Toggle Developer Tools).

- v0.9.0 text style: settings key `styles` {song, bible, songs:{id:partial}}; a song override stores only what differs from All songs. server `styleNow()` sends `state.style`; `Chords.textStyle/styleSize` apply it on output.html and the Screens preview. Not applied to Preview/Live cards, phones or ordinary presentations. Dialog: "Aa Text" in the Preview header. Fix: `.amenu button` must allow wrapping (global button rule is nowrap).

- v0.9.1 (Ben): per-song style lives in the song editor's Style tab (pg3) behind an "own style" tick; `styles.songs[id]` is a full style plus `on` (unticked keeps values). Aa Text is global only. Background select moved to Style. Bible style bug: `db.presGet` had dropped the `bible` flag.

- v0.9.2: cards are styled by `fitCards` (no longer a stub). Non-song styled text uses `.in.tx`. `fitLines` binary-searches wrapped text and sums child heights (scrollHeight misses upward overflow). bible.js `splitLong` cuts slides over 300 characters and collapses CSV whitespace.
- Ben is on the free plan: keep iterations and replies lean.

- v0.9.4 YouTube: media row type `youtube`, file = video id; youtube.js (oEmbed title, Data API search, key in settings `ytKey`); output.html embeds the player and sends postMessage commands; Preview/Live/Screens show the thumbnail only (no second player). Never download videos. Margins: projector 4vh 4vw; Ben is happy with the text sizing, keep it.

- v0.9.5: Black no longer removes content: output.html fades `#fg`/`#bg` opacity (and volume via `setLevel`), pausing video after the fade; setMon does the same. Ben wants Preview/Live/Screens to play video (replaces the v0.5 stills rule for media items); they are separate muted players, so may drift. Projector YouTube is scaled to cover the screen (edges trimmed).

- v0.9.6: captions removed with postMessage `unloadModule` (undocumented, retried on timers). Projector iframe is 400px taller than the cover size so title/logo are off-screen; note YouTube's API terms disallow obscuring player parts. Service tags come from the item type (`svcSub`).

- v0.9.7: song search is search.js (in-memory, typo-tolerant, phrase matches exclude scattered ones; the FTS table is now unused by songs). `bible.readSingle` imports a one-file CSV. Projector: simple full screen on macOS, `fill()` stretches presentation slides if shape differs under ~13%, clicks toggle `vid.play` in server state. Live column shows stills (saves a player); Preview and Screens play. package.json files list already includes everything.

- v0.10.0 added screens: stored in settings key `screens` (max 12), sent in every state message with `now`; POST /api/screens (local only). Thumbnails and editor preview are screen.html in a 1280x720 iframe scaled down, so they are exactly what the screen shows. Main screen and Stage & phones are unchanged and not editable as screens. Electron IPC toggle-screen/close-screen/open-screens.
- v0.10.0 metronome: `state.metro` {on,bpm,beats,t0}; changed by `go` with `metro`. A new live song sets tempo and beats and restarts the bar. Screens estimate the server clock from `now`. Tempo changes are not saved to the song. In 6/8 etc. the BPM is the click rate, with a lighter accent every third beat.
- v0.10.0 LAN media: non-local devices may fetch only the live picture/video files, and only if an added screen has "Backgrounds and media".
- v0.10.0 packaging: electron-builder removed from devDependencies (`npm run dist` uses npx); .npmrc turns audit/fund off; built app excludes tests and scripts, English locales only.

- v0.10.1 (replaces the v0.10.0 screen settings and metronome notes where they differ): each screen has `type` and `boxes` {words,next,title,clock,metro: on,x,y,w,h in %}, `flash`, `fade`, `slides` box|fill|text; `clean()` upgrades v0.10.0 screens. Editor overlay #sc_ov drags and resizes. Tile order and built-in names are in localStorage (`gscr`, `gnames`); tiles use CSS order so iframes never move in the DOM.
- v0.10.1 metronome (Ben): from the live song only, needs tempo AND time signature, otherwise off. Start/Stop is remembered (setting `metroOn`, default on). Tap and −/+ are temporary and only for songs with both.
- v0.10.1: clicking the live slide again plays its next click (it no longer restarts the slide).
- v0.10.1 LAN media: live and next presentation slide files are readable on the network (phones); background/media only if a screen shows them.

- v0.10.3 screens: boxes gained `key` (title no longer includes it; `clean()` splits an old title box via `withKey`). `extras` [{t:'text'|'rect',text,color,line,x,y,w,h}] max 12. `pres` = null or a full second set of settings used when a presentation or media item is live (`cfg` in screen.html; `lay()` in screens-ui.js). The editor posts {draft, mode}.
- v0.10.3 phones: settings key `phone` (`Screens.phone`, POST /api/phone, sent as `state.phone`), edited from the Musicians' phones tile with a stage.html?preview=1 iframe. Phones may send only `{type:'time'}` and `{type:'metro',on}` (if `metro` and `metroCtl`). `Screens.click` is shared with screen.html.
- v0.10.3 fonts (replaces "fonts only on the LAMP computer"): other devices get /fonts.css and /fonts/<n> only for families on the live presentation or a screen; fonts.js also lists installed .ttf/.otf (`sys`), sent only to other devices. .ttc fonts are not sent.

- v0.10.4 clicks: hold slides carry `stops` [seconds] (before any click, then after each click; [] = none found, one click plays all). `findStops` in operator.html finds still periods (0.6 s) at import and on opening the editor; editable there ("Clicks at"). Helpers in chords.js: `stopAt`, `vid`, `upNext`. "Next" boxes show the next click.
- v0.10.4 no-flash rule: never put new slide HTML straight into a visible box. Build it with `Chords.stage`, then `Chords.whenReady` moves the same nodes in once pictures and video frames can be painted (1.5 s limit). Used by stage.html, screen.html and setMon.
- v0.10.4: `video[data-live]` + `Chords.follow` mirror the live media video (muted) on screens and phones, shown even when a screen hides backgrounds; phones may fetch the live media file. `go.metro.sig` changes the time signature until another song goes live (not saved to the song).

- v0.10.5: screen setting `videos` (live Media-tab videos, YouTube and pictures; default on for Confidence and Audience, off for lower/upper/blank, also for older saved screens). YouTube on screens and phones is an iframe from `Chords.ytTag`, driven by `Chords.follow` through the player API. `Chords.ready` copies each video's first picture into the video's own CSS background so it never shows black while starting.
- v0.10.5: Pause / Restart / Loop reach `#mon_out` and `#mon_stage` (`monVid`, `syncLive`).

- v0.10.6 video sync: `state.vid` has `pos` (seconds) at `since` (server ms), moved on every `go` and reset on restart or a new item. The projector (output.html) is the master: it sends `{type:'vpos',t}` every 4 s while a Media-tab video plays. Screens and phones run `Chords.follow(root, vid, blank, now)` every second and when a tab wakes, and seek if more than 0.7 s out (YouTube: 1.2 s, using the player's `infoDelivery` messages after `ytWatch`).
- v0.10.6 YouTube on screens and phones: iframe 220 px taller than the picture inside a clipping box (`Chords.ytTag`), so its title and buttons are cropped. Phones hide the top row and controls while media plays, and the controls while a presentation plays.
- v0.10.6 `build()` never seeks to where a video already is, and stops an animation on a video frame without jumping back; both caused blinks. `ready()` keeps a frame copy as background unless it is all black.
- v0.10.6 main screen layout: settings key `main` (`Screens.clean`, type audience, POST /api/main, `state.main`), edited with the same dialog (`isMain`: hides name, options and formatting; font, size and colour stay in Aa Text). output.html `layout()` sets the words box and `overlay()` draws title, key, clock, labels and borders. With "Separate layout for slides and media" it uses `main.pres`; without it, slides and media stay full-bleed. Screen settings `forceFont` / `forceSize` restyle designed slides in screen.html (`unify`).

- v0.11.0 Settings: rail button `data-v="settings"` (class `bot`, pinned to the bottom) shows `#v_settings` in the Library column. Switches `#hk_sec` and `#hk_nav` save `{sec,nav}` in localStorage `ghk` (default both on). Hotkeys are one keydown handler in operator.html (`HK`, `SECK`, `secKey`): ignored in inputs, with a dialog open, or with Cmd/Ctrl/Alt. `secKey` finds section starts in `SL(cur)` by slide `name`, matches by lower-case base name ("verse 2" -> verse), digits pick Verse N, and pressing a letter while already inside a section of that kind goes to the next of that kind. Black moved from B to `.` because Ben wants B = Bridge; with `sec` off, B is Black again. Not editable yet (backlog: custom key map).
- v0.11.0 blink fix: `Chords.handover(el,nodes,sec)` (chords.js) puts new content in at once and keeps a frozen copy of the old on top until the new has painted (2 frames), or fades it out over `sec`. Used by screen.html (words, full, next) and stage.html (#body). It never moves YouTube iframes or live videos. The old screen `fade()` (new slide faded in from 0, a dip) is gone: fade is now a cross-fade. Cause is inferred (a decoded picture still needs a paint after moving into the page; the projector hides this with its ghost layer); not seen on a real iPhone or real Canva.
- v0.11.0 screen editor (#scd): order is Name, Show on this screen (items), Text (font, size, colour, align, position), then a collapsed "More options" (separate layout, options, bold/caps/shadow/box, slide mode, chord/beat and background colours, labels and borders). Same ids and `data-k`/`data-box` keys as before, so screens-ui.js is unchanged. Songs/Slides tabs sit at the top when the separate layout is on. Ben may want it simpler still.
- v0.11.1 Settings is now a dialog `#std` (rail button `data-v="settings"` calls `openSettings()`, no longer a Library view). Tabs: Hotkeys (toggles `hk_sec`, `hk_nav`, key map `#hk_map`, reset) and Display (`dp_tags`, `dp_scr`). All saved in localStorage `ghk` = `{sec,nav,tags,scr,keys:{verse,chorus,pre,bridge,tag,post,intro,inter,outro,black}}`; defaults in `DEFK` (v c p b t h i l o and `.` for Black). `ACT` lists the actions. 1-9 are fixed (Verse N). The A key was removed. Remap: click a key button, press the new key (Backspace clears, Esc cancels; digits/space/arrows refused; a key already used elsewhere is taken from the other action).
- v0.11.1 tags: `card(...,hk)` adds an orange `.hkt2` tag after the section chip, only in the Live column and only for the current item (`cardsOf(x,true)`). `screenTags()` adds `.stg` chips to the live card (screens with `now`) and the next card (`next`); `ScreensUI.shows()` (screens-ui.js) returns each screen's `now`, `next`, `black`, in column order. "Shown" means configured to show it (words box on / next box on; blank-type screens never), not that a window is open; screens with Goes-black are hidden from the chips while on Black.
- v0.11.1 flashes: `Chords.handover` now keeps the old copy until new `video`s present a frame (`requestVideoFrameCallback`, max 600 ms) as well as 2 frames. In screen.html the Next box waits up to 4 s for its pictures/videos (`whenReady(box,fn,ms)`), and `#next/#words/#full video` have a black underlay. Cause of the white Next flash is a best guess (cold video load, then unpainted insert); not reproduced.
- v0.11.1 captions: Screens-column YouTube previews (`ytFrame`) lacked `cc_load_policy=0` and the YouTube "listening" handshake, so the unload-captions commands were ignored; both added (also the same params on output.html).
- v0.11.2 Next-box flash, isolated in headless Chromium: `Chords.handover` stacked the old copy over the new one, and the Next box is 45% opaque, so the two layers added up (grey 115 -> 178 for ~70 ms; a white PPT slide shows it as a flash). Fix: while the old copy is held, the new layer is set to opacity .01 and restored afterwards; with a fade time both layers cross-fade (verified 115 / 116 / 115). Hold-video (Canva) swaps through `stage`, `whenReady`, `handover`, `build` were also run with a real WebM, cold and with a 1.2 s slow load, and showed no flash, so Ben's original Canva-only flash on Next is still NOT reproduced (open: ask whether the Canva slide is an animated video or a still).
- v0.11.2 hotkey tag `.hkt2` is absolute, top right of the card. V removed from `ACT` (verse = digits only); `HK()` now only keeps keys for ids in `ACT`, so old saved settings are safe. "Shown on" tags are controlled by `ghk.scrTags` (default 0; the old `scr` field is ignored). Presentations rows: thumbnail column is `clamp(56px,30%,84px)`, `.tm` is clipped (`contain:paint`) and the text sits above it; could not reproduce the overlap in a plain row test at 100 to 360 px, so this is defensive.
- v0.11.3 Confidence-screen glitch with borders/labels, isolated by driving the real screen.html in headless Chromium (Playwright, mocked WebSocket and files): `Chords.handover` gave the old copy `z-index:5`, so for ~70 ms it covered `#extra` (borders/labels) and the `#edge` flash. The copy now has no z-index, so it sits at the box's own place in the stack; verified the border stays above it. Test harness recipe: route `http://localhost:8000/**` to `public/` and `ws://localhost:8000/**` with `page.route_web_socket`, send `{type:'state',...}` built from `Screens.clean({...Screens.PRESETS.stage,extras:[...]})`; `*{pointer-events:auto!important}` plus `elementsFromPoint` shows paint order.
- v0.11.3 Clear: server `state.clear` (set by `go {clear}`, reset by any `slide` change or new item). Hides `#words`/`#full` on screen.html for non-`stage` screens (opacity, with the screen's fade), the projector foreground in output.html (`gone=blank||(clear&&!media)`), and the main-screen monitor (`setMon(...,clr)`). Confidence (`stage`) screens and phones ignore it, so musicians keep their words. Songs and presentations only (media ignores it). UI: Clear button in the Show/Black segment and hotkey `0` (action `clear` in `ACT`, remappable; press again to restore). The legacy "B is Black when section hotkeys are off" was removed.
- v0.11.3 two clicks on Canva: an animated (`hold`) slide with no detected stops counted 1 click (`Math.max(1,...)`), even when the video never changes. `findStops` now returns `[0]` for a video that is a single still (first frame equals the held frame); `Chords.steps` gives 0 clicks for `stops.length===1` and `stopAt` returns that stop. Existing slides with `stops:[]` are re-checked once when the presentation is opened in the editor (`s.chk=1` marks it), then Save keeps the result. Cause is inferred from the code (Ben's slides were not available); the "Play on click" box is the manual override.
- v0.11.3 phone metronome: phone config gains `metroFlash` (default off; `Screens.phone`), a checkbox in the phones dialog, and `#edge` in stage.html flashes the screen border on the beat (brighter on beat 1). Dots (`metro`) and flash are independent; Start/Stop lives in the dots bar.
- v0.11.3 Settings key capture was listening on the dialog and lost focus when the buttons were redrawn; it now listens on the document while capturing (found by the browser test).
- v0.11.4 Screens-column main monitor dipped between slides (white to white fell to ~191/255, reproduced by driving operator.html with a mocked server): `Chords.animate` only uses the true cross-fade (`mix-blend-mode:plus-lighter`) inside a `data-iso` wrapper, which the projector's `#fg` has but the `.mon` monitors did not. `setMon` now sets `data-iso` on the monitor when there is no background behind it (`el.toggleAttribute('data-iso',!bg)`, CSS `.mon[data-iso]{isolation:isolate}`); with a background the old behaviour stays (blending over a background would brighten it). Now stays 254-255.
- v0.11.4 Confidence lyrics were ~80 ms late because `Chords.handover` held the old copy for two frames even for words only. Words-only content (no `.vis`, img, video, iframe, svg or url() background) now skips the hold (~16 ms, one frame) and, with a fade time, cross-fades at once. Pictures, slides and videos keep the 0.11.3 behaviour exactly (Ben: slides on the confidence screen and phones are perfect, keep them).

## Import patterns (Ben: importing is a key feature; learn from every file)
Each fixed pattern gets a synthetic case in test/smoke.js (no real lyrics in the repo). Run the real PDF through `pdfToText` then `Chords.fromSongSelect`, and read every line, before saying an import works.
- Syllable splits: "a - way", "Ho -    ly", "- -", and a chord on either side of the hyphen ("a [C]- lone"). A hyphen with no spaces, or before a capital ("El - Shaddai"), stays.
- Raised chord parts (G(4), F2(no3), Cmaj7/E), N.C., bar lines, "(To Chorus)" notes, two columns, page labels and footers, ligatures, number charts, sections 1A/1B, wrapped lines: see the older notes above.
- Songs already saved are not re-processed; delete and import again.
- Sandbox: real pdfjs-dist is at /opt/npm-tools/node_modules (newer than the app's 4.x); symlink it into node_modules to test, then remove the link.

- v0.10.2: every page that shows a slide (output, screen.html, stage.html, operator monitors) must call `Chords.build` with `state.step`, and only when slide or step changes. Names: built-in tile "Musicians’ phones" (stage.html), added preset "Confidence screen" (Ben was confused by two "Stage"s).
- v0.10.2 timing: screen.html measures the server clock with `{type:'time'}` pings (best round trip), draws beats on animation frames, subtracts audio output latency; per-device nudge in localStorage `metroNudge`.

## Known bugs and limits
- v0.11.3: Settings, Clear, hotkeys and the screen.html swap were exercised in headless Chromium with a mocked server (not in Electron, on a phone, or with real PowerPoint/Canva files). v0.11.1 (and 0.11.0) were checked only for script syntax, `npm test` and a node simulation of the hotkey jumps; not run in a browser, Electron, on a phone or with real Canva. Ben's remaining items: PowerPoint editing tool (planned for 2.1, much later); more UI/UX polish; hotkeys cannot be remapped.
- v0.10.6 tested headless in Chromium (uploaded video, three-way sync, pause and restart, main screen layout, forced font and size). Not tested: real YouTube (no internet in the sandbox, so crop height and seek-sync are untried), iOS pausing, a real Canva MP4 for the flash fix, Electron. The main screen's overlay and words box are in % of the screen and do not shrink text beyond what Aa Text fits. The main screen has no beat dots or next-slide box.
- v0.10.5: tested headless in Chromium only (uploaded video, not real YouTube: needs internet on the phone). Projector window (output.html) was not changed for the Canva flash, as it was not reported there.
- v0.10.4: click finding was tested only on a made-up WebM, not on a real Canva MP4. Continuous animation or very short pauses give wrong or no stops (correct them by hand). Flash fix not seen on a real iPhone.
- v0.10.3 tested headless in Chromium (real server, SQLite stand-in, phone on a non-local address). Not in Electron, on a real iPhone or with Ben's PowerPoint. A font that exists only as .ttc on the Mac still falls back on phones. Phones have no beat timing nudge buttons. Labels sit above slides; there is no label text size beyond resizing its box.
- v0.10.2 not tried on a real iPhone or over real Wi-Fi: silent-switch sound and beat timing are unconfirmed. "Words only" screens show all text of a designed slide at once.
- "VALIDATION_ERROR_DESERIALIZATION_FAILED ... blink.mojom.WidgetInputHandler" (Ben, v0.10.0): Electron/macOS refuses a malformed input event, often after an app switch; input can stick until Cmd+R. Not caused by LAMP code (public reports, e.g. electron#56084). Do not filter it out of the log.
- v0.10.1 tested headless in Chromium only (dragging, rename, reorder, metronome on/off, slides on stage screen and phone, repeat clicks) and the PDF with pdfjs-dist 6. Not in Electron, on a second display or a real phone.
- v0.10.0 tested headless in Chromium against the real server (stand-ins for SQLite, ws and qrcode): adding and editing screens, stage/lower-third/phone layouts, metronome controls, live edits, LAN access. NOT run in Electron, on a second display, on a real device, or with click sound heard; install time and size not measured; `npm run dist` untested.
- Added screens: fade is a fade-in only; no slide transitions; YouTube shows a still; video is not synchronised and is muted; Desktop mode does not affect them.
- v0.9.7 not run in Electron or on a projector. (Video position is synchronised since v0.10.6.)
- v0.9.6 captions and title fix not tried with real YouTube.
- v0.9.5 not run in Electron, on a projector or with real YouTube.
- v0.9.4 YouTube playback and search not tried (no internet in the build sandbox). Possible trouble: embed error 153 or autoplay with sound in Electron; adverts may show; going to Black restarts the video.
- v0.9.3 sizing not checked in a browser, Electron or on a projector. With split on, an outlier slide is smaller than the rest of its song.
- v0.9.2 layout not checked in a browser, Electron or on a projector.
- v0.9.0 not run in Electron or on a projector.
- If Canva sign-in still fails after v0.8.4, the new message names the underlying error (for example ENOTFOUND or ETIMEDOUT): ask Ben for it.
- Bible: not tried in Electron or with a second version; no verse-by-verse live navigation (a passage is slides), no cross-version compare, no abbreviations in other languages.
- PDF import was checked against pdfjs-like item data built from Ben's PDFs and hand-made items, not pdfjs itself; Ben to re-import Wild Rushing Wind and Gratitude.
- v0.8.1 tested headless in Chromium (operator page with mocked API) (mask animations, font fit) and with synthetic PDF text items, not with pdfjs on the real SongSelect PDFs (Holy Forever, Firm Foundation) or in Electron. Ben to re-import both PDFs: check intro "sus", N.C., (To Ch. 3), footer, "Holy".
- Checkerboard is an approximation (squares wipe in as a grid), not PowerPoint's exact pattern.
- One very long lyric line makes the whole song's projector text smaller when split is on.
- Ben reported that PowerPoint animations did not play in v0.7.1. The parser passes PowerPoint-like test XML, so the cause is unknown: need his .pptx. The import now says how many slides had animations.
- Canva animated slides cannot be split into separate points (one video per page).
- v0.7.2 tested with pdfjs-dist 6 in the sandbox; the app pins 4.x, so check "offer" and "fire" on the Mac.
- v0.7.1 tested headless in Chromium with python-pptx files carrying hand-written timing XML; not with a deck animated in PowerPoint itself, in Electron, or on a projector.
- Animations cannot be added or edited inside LAMP; deleting or adding lines in an animated text box can shift which line animates.
- The Screens preview cross-fade can dim slightly half-way (the projector does not).
- v0.7.0 tested headless in Chromium with a SQLite shim (lines, column widths, transitions, a video slide, PowerPoint transitions from a python-pptx file). Not tested in Electron, on a Mac or projector, with a real PowerPoint-made transition, or with real Canva (animated export follows Canva's API reference only).
- PowerPoint emphasis effects and motion paths are not played (reported on import).
- A very long lyric line makes that slide's text small; break the line in the song editor.
- v0.6.1 publish.command tested against a local remote with a stand-in `gh`, not real GitHub.
- v0.6.0 migration tested with plain Node on dummy files, not in Electron on the Mac.
- No LICENSE file yet (Ben to choose).
- PowerPoint's own font embedding (MTX-compressed) is not read; those fonts are listed as missing. Embedded fonts may be subsets, so newly typed characters could fall back to another font.
- Canva slides cannot be edited in Gideon (they are pictures). Ben signed in successfully with real Canva.
- Presentations imported before v0.5.5 need re-importing only if their embedded fonts were never saved.
- v0.5.5 tested headless with Ben's 100-slide Canva-exported deck (SQLite shim); not in Electron or on the Mac.
- SongSelect PDF import: v0.4.3 matches the real sample's layout in tests; if a real import still looks wrong, run the debug command above on that PDF and compare (pdfjs may split text runs differently from the test dump).
- Desktop mode and the output window are untested on a real projector.
- Phone clock uses the phone's own clock.
- Bible tab is a placeholder.
- Fonts: a PowerPoint font that is not installed, inside Office or readably embedded falls back to a system font (listed after import; add the file with "+ Font").
- PowerPoint import still skips tables, charts, SmartArt, diagonal lines, EMF/WMF pictures, build animations and notes; freeform shapes become rectangles; no recolour/duotone.
- Slide editor: no crop tool, gradient editor, grouping or zoom.
- Canva: sign-in works for real. Needs Ben's own developer app (MFA on; type Public; Private needs Enterprise). Redirect URL includes the port, so if 8000 is busy the new URL must be added too. Client secret is stored unencrypted in the local database. Canva's developer portal is renaming "integrations" to "apps".
- v0.5.4 was tested headless (SQLite shim): PowerPoint import, editor typing/formatting/move/resize/undo, projector page, fade field, button heights. Not in Electron or on the Mac.
- v0.5.3 was tested headless against the real server (SQLite shim): import of PowerPoint (placeholders, groups, shapes, backgrounds), slide editor drag/edit, reload while live, toast, fades, column limits, PDF/folder import. Not yet on Ben's Mac or in Electron.
- Media imported by v0.5 (pptx pictures) may still sit in the Media tab; multi-select and delete.
- v0.5 was tested in a headless browser against the real server code (with a SQLite shim); not yet on Ben's Mac, a real projector or in Electron. Video sound plays from the output window; HEVC .mov may not play (use MP4/H.264).
- Large videos are copied into the media folder (no transcoding; the thumbnail is the first frame).
- Deleting a media item that a presentation uses leaves that slide blank; no warning yet.
- Per-song background is stored in settings (not in the song row), so it is not exported with the song.
- No song order/arrangement; duplicate a section to repeat a chorus.
- Fade crossfade can glitch if slides change faster than the fade time.

## Backlog
- Chorus 1 and Chorus 2 share one hotkey (press again for the next). Ben asked for options: C then a digit within a second; tags showing C1, C2; Shift+letter for the last one. (priority order)
0. Built in v0.9.4 (youtube.js): search YouTube from the Media tab (proposed: YouTube Data API key or paste a link, play through the embedded player; no downloading).
1. Bible follow-ups (Ben's opinions): styling of slides, verse navigation while live, favourites.
2. Service headings/breaks (a title item between parts of the service), line-break editor for imported songs.
3. Canva editing: "update from Canva" / "edit in Canva" for an imported presentation.
4. Test on Ben's Mac and a real projector; usability pass (Nielsen heuristics).
4b. (Bible tab done in v0.8.2.)
5. Media follow-ups: video scrubber, per-media volume, countdown slides, duplicate presentation, adding animations in the slide editor. Per-song/section lines per slide; song order/arrangement; hotkeys (basic section hotkeys built in v0.11.0; custom key map still to do).
6. Phone remote-control mode; phones without a router.
7. Screens follow-ups: remember which screens were open; reorder phone elements; images or lines on screens. Global settings.
8. Better PDF import (v1.0); lighting control.

History: see CHANGELOG.md.
