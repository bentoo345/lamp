# Changelog

## v0.9.7 - 2026-12-14

- Search, Bible import and projector fixes
- Song search forgives typing mistakes and puts exact wording first
- Import a Bible from a single CSV
- Projector covers the whole display; presentations fill it
- Clicking a video on the projector pauses every screen together
- The Live column shows a still; the Open button follows the output window

## v0.9.6 - 2026-12-14

- Captions, YouTube title and service tags
- YouTube captions are switched off
- The YouTube title no longer shows cut off on the projector
- Service items are tagged Song, Bible, Presentation or Media

## v0.9.5 - 2026-12-14

- YouTube and fade-to-black fixes
- The YouTube window closes and clears after adding
- YouTube fills the whole projector screen
- Preview, Live and Screens play videos (muted)
- Black now fades picture and sound

## v0.9.4 - 2026-12-13

- Add YouTube videos under Media
- Paste a link, or search with your own free YouTube key
- Play, Loop, Mute and Restart work on the projector
- Slightly wider text margins

## v0.9.3 - 2026-12-13

- Larger, more consistent song text
- One long line now shrinks only its own slide
- Slightly narrower side margins on the projector
- Bible slides show the whole selected range, such as Esther 8:7–8

## v0.9.2 - 2026-12-13

- Bible text style and wrapping fixes
- Preview and Live cards show the chosen font and colour
- Very long verses are split over several slides, with more even line wrapping
- Top and bottom positions now show in the style examples

## v0.9.1 - 2026-12-13

- Style tab in the song editor, and fixed Bible text style
- A song can use its own text style; otherwise it follows the global one
- Aa Text now sets only the global styles for songs and Bible
- Background choice moved to the Style tab

## v0.9.0 - 2026-12-13

- Text style for songs and Bible passages
- Font, size, colour, alignment, position, bold, capitals and shadow, for all songs, all Bible passages or one song
- Fixed text in the "+ Add song" menu not wrapping

## v0.8.6 - 2026-12-13
- Import OpenLP songs (.xml), as many as you like: pick files, pick a folder, or drop files or a folder on the Songs list; mix them with SongSelect PDFs and text files
- The same song in two files is combined, and songs already in your library are skipped; LAMP shows a summary before saving
- Fixed: importing a file did nothing since v0.8.4 (a mistake in my change for bar lines)
- Screens column: Show, Black and Live-column slide clicks now show straight away, the window accepts the first click, and the text fitting is quicker
- Added `npm test`, a quick check of the importers

## v0.8.5 - 2026-12-12
- Bible: click a verse to preview it, double-click to send it live (the buttons are still there, and are greyed out until you select a verse)
- Fixed a small jump in the Screens column when moving to the next Bible slide: the outgoing text no longer re-wraps while it fades

## v0.8.4 - 2026-12-12
- Bible tab: the top bar (version, Import, search, send buttons) is solid and no longer lets text show through
- Bible tab: version picker and Import button at the top, and the chapter counts are gone
- PDF import: bar lines, repeat signs and dots are removed, and a line of only N.C. disappears
- Canva sign-in: tries three network routes before giving up, and the error now says what went wrong

## v0.8.3 - 2026-12-11
- One "+ Add song" button (import, paste, or write a new song), and song files can be dropped on the list
- The Bible tab opens on the list of all books; click a book to open its chapters
- PDF import: chord rows with (N.C. b65) are read as chords, and (V) markers are removed

## v0.8.2 - 2026-12-11
- New Bible tab, and more PDF import fixes
- Bible: import books.csv and verses.csv, then search a verse (John 3:16, Jn 3:16-18, 1 Cor 13, Ps 23), a book, or any words. Short forms of book names work.
- Pick verses (Shift-click for a range), choose verses per slide and verse numbers, then Preview, Send live or + Service.
- PDF import: chords such as E(4) and D2(no3) are read correctly, so instrumental lines no longer turn into lyrics.
- PDF import: "Song title - 2" page labels and "(Last x)" are removed, and a lyric line that wraps ("throne" / "room") is joined again.

## v0.8.1 - 2026-12-11
- Fixes v0.8.0, which lost its colours
- Section labels (Verse, Chorus) and the panel and dialog backgrounds, including New song, are coloured again.
- The new artist boxes no longer restyle the section labels.

## v0.8.0 - 2026-12-10
- Cleaner song splitting, better PDF import, more animations and several artists
- "Split: 2 lines" now gives exactly two lines per slide on the projector, with one text size for the whole song. Preview and Live no longer squeeze words; a long line wraps.
- SongSelect PDF import: "sus" chords are read correctly, (N.C.) and notes such as (To Ch. 3) are removed, the copyright footer is no longer treated as lyrics, and "Ho - ly" becomes "Holy".
- (N.C.) is never transposed.
- A song can have several artists, added one by one.
- More PowerPoint effects play: blinds, chequerboard, box, circle, diamond, split, wheel, wedge, strips, stretch and grow (re-import decks to apply).
- Each part of the service has a coloured title bar in the Live column.

## v0.7.2 - 2026-12-09
- Song import fixes and click-by-click points
- SongSelect PDFs: "ff" and "fi" are read correctly, number (Nashville) charts import as chords, and directions such as "(To Chorus)" are removed.
- "1A" and "1B" sections become 1 and 2; new Post-Chorus section.
- An imported song is only saved when you press Save.
- "Points on click" reveals lines one at a time; animated Canva slides can wait for a click.
- Split lines no longer leaves a single line on its own slide.
- Item titles in the Live column no longer cover Prev and Next.
- A harmless macOS window message is hidden from the Terminal.

## v0.7.1 - 2026-12-09
- PowerPoint click animations, whole-service view and true cross-fades
- Entrance and exit animations (appear, fade, fly, float, wipe, zoom) play click by click; re-import existing decks.
- The Fade time is now a direct cross-fade to the next slide, item or Black, up to 10 seconds.
- The Live column can show the whole order of service; Next and Prev walk through it in both directions.
- Service and presentation lists show thumbnails.
- "Split: 3 lines" now fills three lines before starting a new slide, and lyric cards share one font size.

## v0.7.0 - 2026-12-08
- Slide transitions, animated Canva slides and a battery indicator
- Presentations can cross-fade, push, wipe or zoom between slides; PowerPoint transitions are imported (re-import to apply).
- Canva "Animated slides" keeps each page's animation as its own slide.
- Song lines no longer wrap, so "Split: 2 lines" shows two lines on screen.
- Row buttons stay on one line when columns are narrowed.
- Delete is now a bin icon; a cross only removes from the service.
- The clock now changes on the second.

## v0.6.1 - 2026-12-08
- One double-click now publishes a release
- publish.command commits, tags, pushes and creates the GitHub Release, and can be run again if a step fails.

## v0.6.0 - 2026-12-08
- Gideon is now LAMP: Lights, Audio, Media & Presentation
- Your songs, media, fonts and settings are copied across automatically on first start.
- New README with download, set-up and usage instructions.
- GitHub release notes now include how to install.

## v0.5.5 - 2026-12-08
- Fonts inside PowerPoints are now used; Canva moved under Presentations
- Fixes the misaligned text on decks exported from Canva (re-import to apply).
- Fewer false "freeform shapes" warnings after an import.
- Repository tidied: new README, changelog, .gitignore and publish.command.

## v0.5.4 - 2026-12-08
- PowerPoint-style slide editor and Canva sign-in and import
- Fixed missing backgrounds and pictures, and unwanted bold text, in PowerPoint import.
- Fixed video button heights, the fade field and renaming in the desktop app.

## v0.5.3
- Built-in, editable PowerPoint import (nothing extra to install)
- Screens preview fades exactly like the projector.
- Fixed black live slides after reload; Esc leaves full screen.

## v0.5.2
- Smoother Screens preview and a clearer default background
- Removed the Keynote conversion route.

## v0.5.1
- Backgrounds tab, PDF and folder import, multi-select delete

## v0.5
- Media and presentations, backgrounds and resizable columns

## v0.4.5
- Small raised chord extensions and whole-song transpose

## v0.4.4
- Automatic lines-per-slide splitting

## v0.4.3
- Tabbed song editor and rebuilt SongSelect PDF import

## v0.4.2
- Nashville numbers and tinted sections on phones

## v0.4.1
- Song filters, right-click menu and start.command

## v0.4
- Section colours, Show/Black/Desktop modes and PDF import

## v0.3
- Separate Preview and Live, and a section-based song editor

## v0.2
- Four-column layout, QR code for phones and chord suggestions

## v0.1
- First release: song library, local server and phone chord view

---
Release dates before v0.5.4 were not recorded.
