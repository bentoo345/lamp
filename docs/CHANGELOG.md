# Gideon changelog

## v0.5.3
- PowerPoint import is now built in: no LibreOffice or anything else to install. Slides come in as editable designed slides (backgrounds, pictures, shapes, fonts, sizes, colours, bullets, placeholders from the layout and master).
- New slide editor ("Edit slide…"): select, move and resize boxes, edit text, font, size, bold/italic/underline, colour, alignment, fill and position; add text boxes, pictures and shapes; change the slide background; "+ Designed slide" makes a blank one.
- A green "Added to the service" message appears at the bottom left.
- The main screen preview in the Screens column now fades exactly like the projector (lyrics, pictures, video, fade to black) and keeps background video moving.
- Fixed: after Ctrl/Cmd+R the live presentation's slides went black until clicked.
- Fixed: the play/pause button no longer shifts the other video buttons.
- The Screens column can no longer be dragged or scrolled out of the window; columns shrink with the window.
- Esc now leaves full screen.
- Removed the non-working edit button from Media and Background cards (rename with a right-click).

## v0.5.2
- PowerPoint import: removed the Keynote route (it opened Keynote and crashed). LibreOffice is the converter; the Presentations tab now says whether it is ready, explains how to install it, and there is an install-libreoffice.command helper. Clearer messages when conversion is not possible or fails.
- Screens column: the live preview no longer flashes, and a background video keeps playing instead of restarting every time you move to the next lyric.
- Backgrounds: the default is marked with a ★ Default badge and a plain-text "Set as default" button instead of an icon.

## v0.5.1
- New Backgrounds tab (backgrounds for songs). Media is now for videos, photos and miscellaneous items. Presentations are for imported or built slide sets.
- Presentation pictures stay inside their presentation and no longer fill the Media tab. Cancelling a new or imported presentation now leaves nothing behind.
- Import a PowerPoint (exact look, via LibreOffice or Keynote), a PDF, a folder of PNGs or a single picture to make one presentation. Folder or multi-picture selections become one slideshow.
- Shift-click selects a range of media, backgrounds or presentations; right-click to delete (or add to the service). Ctrl/Cmd-click adds one, Delete key deletes, Esc clears.
- The live video now moves in the Screens column too.
- Presentations no longer pick up the default song background unless you choose one.

## v0.5
- Media tab: add images and video (button or drag-and-drop), preview, double-click to send live, add to the service, rename, delete. Video controls in the Live column: Play/Pause, Restart, Loop, Mute (sound plays from the output window).
- Backgrounds: one default background (Media tab, ▣ button) plus a per-song override (song editor, Details tab: Default / No background / any media). Images and videos both work; Black hides them.
- Presentations tab: create and edit presentations (text slides with their own background, picture slides), import PowerPoint (.pptx: text and pictures), or make a slideshow from a batch of images. The service order can now hold songs, presentations and media.
- Desktop view: Library, Preview, Live and Screens columns can each be resized by dragging the handle on their right edge (double-click a handle to reset).
- Song editor: removed the Undo button after transposing the song (Cancel discards the change).

## v0.4.5
- Chord extensions (the 2 in D2, 7 in Em7, sus4, maj7...) are drawn smaller and raised next to the main chord, in letters and in Nashville numbers (D2 in the key of D now reads 1 with a small 2, not 12).
- Song editor: Transpose song controls (▼ ▲ semitone buttons and a "to key" dropdown) change every chord and the key; Undo available until you save.

## v0.4.4
- Long sections now split automatically into slides (default 2 lines per slide; choose off or 1 to 4 in the Preview header). The setting is shared with the output screen and phones.
- A section's title shows only on its first block in Preview, Live and the phone view; later blocks of the same section keep the colour with no title.

## v0.4.3
- Song editor: Lyrics & chords / Details are now real tabs (Next and Back buttons kept).
- Phone view: a section's title shows only on its first block; later blocks stay tinted without a title.
- Filter label reads "All time sig".
- SongSelect PDF import rebuilt around the real layout: two-column pages, raised chord numbers (D2, A7sus, A2/C#) merged, chords placed on the exact word, "a - way" syllable hyphens joined, artist/tempo/time signature read from the header.

## v0.4.2
- Fade control always sits on the same row as Show/Black/Desktop and has a cleaner pill design.
- Song editor is two clear pages again: 1 Lyrics & chords (title, key, sections), 2 Details (artist, CCLI, themes, time signature, tempo). Fixes the broken Details button.
- Phone view: sections are tinted blocks with a bold coloured heading; chords can be shown as letters (ABC) or Nashville numbers (123), with the Chords button turning them off.
- PDF import places chords from their positions on the page; a single imported song opens in the editor for checking.

## v0.4.1
- Clock moved to the top right of the window; fade box no longer breaks when the window is resized (minimum window size added).
- Song editor: no page toggle. Title, artist and key sit at the top; a Details panel (CCLI, themes, time signature, tempo) opens on demand.
- Filter songs by key, theme and time signature.
- Right-click a song for Preview, Send live, Add to service, Edit or Delete.
- Phone view: section label is now a coloured bar with coloured caps instead of a filled chip.
- start.command and fix-electron.sh added; HANDOFF.md added.

## v0.4
- Double-click now works in Preview as well (single click selects, double-click sends live).
- Song rows read "Key of E"; service rows show the key too.
- Section colours in Preview, Live, the editor and the phone view (Verse blue, Chorus coral, Pre-Chorus purple, Bridge teal, Tag pink, Intro/Outro/Interlude grey).
- New left rail replaces the tab grid. Live panel has a transport bar: Prev/Next, a Show/Black/Desktop switch, and a typed fade time (0 to 3 s, e.g. 0.2).
- Desktop mode hides the output window so the wallpaper shows on the projector display.
- Clock in the Screens column and on the phone view.
- Cmd/Ctrl+R or F5 reloads the app; a crashed window reloads itself.
- Song editor split in two pages: 1 Lyrics & chords (key, sections), 2 Details (artist, CCLI number, themes, tempo).
- Section types chosen from a list with a number; quick-add buttons; intro/outro/interlude are chords-only.
- Alternative chords now replace the chord under the cursor (or the one just inserted) instead of adding a second one.
- Import SongSelect chord-sheet PDFs (experimental).

## v0.3
- Preview and Live are separate: click = preview, double-click = send live (songs, service items, slides). Enter sends the previewed slide live.
- Preview has its own Chords on/off. Live shows lyrics only, as the congregation sees them.
- Live panel holds Prev, Next, Blank, Show desktop and Fade (transition time).
- Tabs: Songs, Service, Bible, Presentations, Media (Service works; the others are placeholders).
- Searching lyrics then opening a song jumps to the matching section.
- Song editor works in sections (Verse 1, Chorus, Bridge...): add, label, reorder, duplicate, delete, or paste a whole song and split it automatically.
- Phone view: auto-fit text with no mid-line wrapping, fixed button positions, landscape layout, no highlight on Slide/Full song.

## v0.2
Four-column layout, QR code for phones, word wrapping, key selectors, chord variation suggestions, Alt+1..7 chord shortcuts.

## v0.1
First release: song library, host server, phone chord view with transpose and capo.
