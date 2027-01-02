# LAMP guide

Everything LAMP does, and how. New here? Start with [Using LAMP](#using-lamp). The assistant inside LAMP answers from this page.

**Start here:** [Features](#features) · [Using LAMP](#using-lamp) · [The menu bar (Mac)](#the-menu-bar-mac)

**Services and songs:** [Services](#services) · [Search and Bibles](#search-and-bibles) · [Themes for songs](#themes-for-songs) · [Text style](#text-style) · [Two languages on one slide](#two-languages-on-one-slide) · [Adding songs from the web](#adding-songs-from-the-web) · [YouTube videos](#youtube-videos) · [Animated Canva slides](#animated-canva-slides)

**Screens and phones:** [Layouts](#layouts) · [Added screens](#added-screens) · [Lights (beta)](#lights-beta) · [The main screen and slide fonts](#the-main-screen-and-slide-fonts) · [Musicians' phones](#musicians-phones) · [Pad](#pad) · [Metronome](#metronome) · [Phone remote and messages](#phone-remote-and-messages) · [Another computer](#another-computer) · [Music director (MD mode)](#music-director-md-mode) · [MIDI (Mac)](#midi-mac) · [Without a router: your own network for the band](#without-a-router-your-own-network-for-the-band)

**AI and assistants:** [LAMP AI (the built-in assistant)](#lamp-ai-the-built-in-assistant) · [Listening](#listening) · [AI assistants (MCP)](#ai-assistants-mcp)

**Keeping it all safe:** [Google Drive sync](#google-drive-sync) · [Appearance and help](#appearance-and-help) · [Troubleshooting](#troubleshooting) · [Updating](#updating) · [Your data](#your-data)

## Features
- **Lights (beta):** work the stage lights from LAMP, see them in 3D, and let them follow the slides.
- **Slide editor:** press ✎ on any presentation to edit it in a full PowerPoint-style editor (DeckCraft), then **Done**. Your fonts are loaded for you, and PowerPoint animations and transitions are kept. Tables and charts are drawn for the projector as you save; a few other items (such as SmartArt) stay in the file but do not show. Right-click a presentation for slide order, backgrounds and video-slide settings. The editor is downloaded once, on first start or build (`npm run deckcraft` repeats it). **Done** saves and **Cancel** discards. The editor follows LAMP's light or dark setting.
- **Appearance:** Settings > General has nine colour schemes with previews. The slide editor follows them.
- **Empty first slide:** a song without an *Intro* section goes live on its background with no words; press **Next** for the first words. Add an Intro section to leave it out. If you searched for words, a double-click still jumps to the slide that has them.
- **Canva:** import a presentation as editable slides, still pictures or animated videos (only editable slides can be changed, and they do not bring Canva's animations).
- **Drive mirrors your library:** songs are kept in one library file; deleted media and backgrounds are removed from Drive at the next sync (the visible folder’s copies go to the Drive bin).
- **Type:** Inter for the interface and lyrics, with Plus Jakarta Sans headings, JetBrains Mono clocks, Geist in the dark console, and SF Pro on Apple devices. Song and slide fonts can still be changed.
- **Coloured messages:** send band messages in yellow (default), red or blue.
- **Look:** a short loading window on start-up, and on macOS a Dock icon that follows light and dark mode while LAMP is open.

- **Songs:** searchable library with sections, chords, transpose, Nashville numbers, several artists per song, and import from SongSelect PDF (experimental), OpenLP song files (.xml), text chord charts and ChordPro, from the "+ Add song" menu or by dropping files or folders on the list. Filter by key, theme, time signature, BPM or chords, edit one song by section or as one text, change many at once, and export to PDF, OpenLP or CSV. Import removes copyright notes, page labels, bar lines and repeat signs, (N.C.) and directions such as (To Ch. 3), and joins split words like "Ho - ly".
- **Added screens:** make your own stage screens, TV screens or livestream lower thirds, each with its own formatting. Open one on a connected display, or on any phone, tablet or computer on the same Wi-Fi.
- **Layouts:** five layouts of the same window, under **Settings › General**: LAMP's own, a Simple one for somebody who has never used LAMP, and three that follow FreeShow, OpenLP and Churchfront Screens. See [Layouts](#layouts).
- **Metronome:** follows each song's tempo and time signature, and beats together on every added screen. Choose its sound under **Settings › General**.
- **Languages:** use LAMP in English, Vietnamese, Khmer, Simplified or Traditional Chinese, Malay, Indonesian or Tamil (**Settings › General**). The phones follow. Songs, slides, Bible text and names are never translated, and the slide editor and some technical set-up text stay in English. The translations were made with AI, so corrections are welcome: they are in `public/lang`.
- **Bible:** import your own Bible from CSV. The Bible tab opens on the list of all books; click a book to see its chapters. The version picker and Import button sit at the top. Or search by reference or abbreviation (John 3:16, Jn 3:16-18, 1 Cor 13, Ps 23, Rom 8:28,31) or by any words. Click a verse to preview it and double-click to send it live, like everywhere else in LAMP. Shift-click selects a range, and the buttons stay greyed out until something is selected. No Bible text is included with LAMP.
- **Two languages on one slide:** a second language under each line of a song, or two Bible versions together. Paste the translation, or let AI draft one that fits the tune.
- **Run sheet:** the service on one printable page, with keys, song sections and notes.
- **The service on phones:** musicians can open any song in the service to practise, without changing what is live.
- **Saved services:** start from a template, or keep a list of your services, like folders. Name and date each one, give it its own background (or one for each part), open or copy an earlier one, and add headings, notes, countdowns and music. Several people can plan on their own laptops (see [Google Drive sync](#google-drive-sync)).
- **Song order:** arrange a song for one service (V1 C V2 C B C) and still change it on the spot with a key.
- **Timers:** a countdown on the main screen, and a speaker's timer that only confidence screens show.
- **Recently deleted and song history:** get things back for 30 days, and see how often each song was used.
- **Music:** play your own sound files, and Spotify links through your own Spotify app (on a Mac).
- **Whole service on one page:** the order of worship runs top to bottom in the Live column, with a coloured title bar for each part (songs blue, presentations purple, media green); keep pressing Next, or Prev to go back.
- **Hotkeys and settings:** press a key to jump the live song to its chorus, bridge, verse and so on. Orange tags at the top right of each section in the Live column remind you of its key. An experimental option (off by default) also tags the screens that show a slide. **Settings** (bottom of the left column) opens a pop-up where you can turn hotkeys on or off, remap every key and choose which tags to show.
- **Live control:** separate Preview and Live columns, service order, cross-fades, and Show, Black or Desktop output. A clock and the computer's battery level sit at the top.
- **Lyrics that stay put:** "Split: 2 lines" puts exactly two lines of the song on the projector (the last slide of a section may have fewer). Each line stays on one line and the whole song uses one text size. Preview and Live cards never squeeze words; a long line simply wraps.
- **Phones:** musicians on the same Wi-Fi scan a QR code and follow along with chords and the metronome. No app to install, and you choose what they see.
- **The Mac as the host (experimental):** **Settings › Connections** lists the addresses phones can use, tests the Mac's internet and shows which phones are connected, so you can run a band without a router (see below).
- **LAMP AI:** press **AI** in the left rail and say what you want: add songs to the service, set the metronome, send the band a message, or find out why nothing is showing. It works offline, without a key. Gemini and Apple's model are optional helpers (see below).
- **AI assistants (MCP):** let Claude or Gemini run LAMP for you: search songs, put one live, jump to the chorus, look up a Bible passage, black out the screen, or write a new slideshow (see below).
- **Presentations:** import PowerPoint (editable, including embedded fonts), PDF or pictures, bring in Canva designs, and edit slides in the app.
- **Transitions and animation:** cross-fade, push, wipe, zoom or cut between slides, PowerPoint click animations within a slide (appear, fade, fly, wipe, zoom, blinds, chequerboard, box, circle, diamond, split, wheel, wedge, strips and more), and animated Canva slides.
- **Media and backgrounds:** pictures, video and looping backgrounds.

## Using LAMP

1. **Add songs.** In **Songs**, press **+ Add song**.
2. **Build the service.** Press **+** on a song, or right-click an item and add it to the service.
3. **Open the screen.** Connect the projector as a second display (not mirrored), then press **Open** under Main screen.
4. **Put a song on the projector.** Click it to preview it, double-click to send it live. Slides, Bible passages and media work the same way.
5. **Connect musicians.** Press **QR code** and have them scan it on the same Wi-Fi.

| Key | Action |
| --- | --- |
| → , Page Down or Space | Next slide |
| ← or Page Up | Previous slide |
| Enter | Send the preview live |
| . (full stop) | Black screen on or off |
| 0 | Clear: hide the words or slide on audience screens, keep the background; press again to bring it back |
| 1 to 9 | Verse 1 to 9 |
| C | Chorus; press again for the next chorus |
| P, B, T, H | Pre-Chorus, Bridge, Tag, Post-Chorus |
| I | Intro, Interlude, Instrumental and Turnaround; press again for the next one |
| E | Ending |
| O | Outro and Other; press again for the next one |
| Cmd + R | Reload the window |
| Esc | Leave full screen |

Section hotkeys act on the live song and are ignored while you type or a window is open. Turn them (or the navigation keys) off, or change any key, under **Settings**.

**Presentations** imports PowerPoint, PDF or picture files. **+ New › Write with AI** turns your notes into slides, in one of four looks, and opens them in the slide editor. It needs the AI under Settings › AI. Check the facts before you use them. **Pinned:** press the pin beside a presentation you use every week (or right-click it, **Pin to the top**), and it stays at the top of the list, also on the phone remote. Press it again to unpin. **Backgrounds** holds backgrounds, mainly for songs. **Media** holds videos and photos. MP4 (H.264) is the safest video format.

**Editing slides.** Press the pencil beside a presentation, or right-click a slide in Preview or Live and choose **Edit this slide**. **Done** saves and closes. Cmd + S (Ctrl + S) saves and stays. **Cancel** drops what you changed since the last save, and asks first. Slides you do not touch stay exactly as they were. To move, copy or delete slides without the editor, right-click the presentation and choose **Slide order and backgrounds**; the PowerPoint inside LAMP is changed too, so SmartArt, charts and notes stay.

**If LAMP or the computer stops while you are editing** slides or a song, LAMP offers your unfinished changes the next time you open it. A copy is made every few seconds.

### Running a service

Add songs, presentations and media with **+**, then arrange them in the **Service** tab. With **Whole service** on (above the Live column), every item is listed in order. Press **Next** (or the right arrow or space) to start and keep going: it plays any animation clicks, then the next slide, then the next item. **Prev** (left arrow) steps back the same way. Click any slide to jump to it.

**Fade** is the time, in seconds, to cross-fade to whatever comes next, including Black. 0 cuts.

**Remove or delete:** a cross (×) only takes an item out of the service. The bin icon deletes it.

### Transitions and animation

Edit a presentation and choose **Transition** at the top for every slide, or under a single slide. **Standard** is a cross-fade over the Fade time. When Fade is above 0 it also sets the length of the other transitions. PowerPoint slide transitions are matched to the nearest LAMP one on import.

PowerPoint entrance and exit animations are imported too: appear, fade, fly in, float, wipe and zoom (others become a fade). Each **Next** plays one click. Emphasis effects and motion paths are not played. Re-import decks added before v0.7.1.

Clicking the live slide again in the **Live** column, or clicking the projector window, also plays the next animation click.

**Points one by one:** tick **Points on click** under a slide. Each **Next** then brings in one more line. On a designed slide with several text boxes, the top box is treated as the title and stays.

### Importing songs

Use **+ Add song** on the Songs tab, then **Import from files** (pick as many as you like). You can also drop files or a whole folder onto the song list. **Paste a song** takes words and chords copied from anywhere.

- **SongSelect PDFs** (letter or Nashville number charts), **OpenLP song files** (`.xml`, the OpenLyrics format), text chord charts and ChordPro can be mixed in one import.
- **OpenLP:** title, alternate title, authors, CCLI number, key, themes, tempo, chords and the slide breaks are kept, and the verse order is followed. If a file has no key, one is worked out from its chords.
- **Many files at once:** LAMP shows how many songs it found, combines files that are the same song (matched by CCLI number or title, for example a PDF and an OpenLP file) and skips songs already in your library, then asks you to confirm. Files it cannot read are listed.
- **Clean-up:** copyright footers, page labels, bar lines, repeat signs, "(N.C.)" and directions such as "(To Chorus)" are dropped. Number charts are converted to letters in the song's key, so transposing works and phones can still show numbers.
- **One file** opens in the editor and is saved only if you press **Save**.

### Editing and finding songs

- **Folders:** press **All songs** above the list to open a folder, or to make, rename or delete one. To fill it, right-click a song (or several you have selected) and choose **Folders…**. A song can be in several folders. What you make while a folder is open goes into it. Deleting a folder leaves everything in it in LAMP. Media has folders of its own, and so has Presentations, where they are also rows in the list and **+ New › New folder…** makes one. The Simple layout always shows everything.
- **Moving about:** click a line in the preview to go to its words. Drag a section by its heading to move it. After you delete or move a section, or change the key, **Undo** appears at the bottom until you type again. Cmd + S (Ctrl + S) saves and keeps the editor open.
- **By section or Whole song:** the switch at the top of the song editor changes between a box for each section and the whole song as one text. In one text, `[Verse 1]` on its own line starts a section, a blank line starts a new slide, and `[G]` in the words is a chord.
- **Keep stanzas apart:** if the end of one stanza shares a slide with the start of the next, click between those two lines in the editor's preview. A new slide starts there, whatever number of lines you show, and verses of the same length follow (untick the box above the preview to change only one). **Join with the slide above** undoes it.
- **Filter** (next to the search box): key, theme, time signature, with or without chords, and a slider for the BPM. Songs with words only carry a **No chords** label.
- **Several songs at once:** press **Select**, or Shift-click and Cmd/Ctrl-click, then **Edit…** to add or remove themes, or to set the artists, time signature or tempo. Only what you fill in changes.

### Exporting songs

Press **Export…** above the song list to export every song shown, or select some first. Files go to your Downloads folder.

- **PDF:** a song sheet for each song, with or without chords.
- **OpenLP:** one `.xml` file per song (OpenLyrics format), with chords, themes, slide breaks and the verse order. OpenLP has no Post-Chorus, Tag, Interlude or similar, so those become "Other".
- **CSV:** one table for Excel, Numbers or Google Sheets.

### Canva (optional)

Open **Presentations → Canva** and follow the one-off set-up shown there. Each design can be imported three ways:

- **Still slides:** one picture per page.
- **Animated slides:** one short video per page. The slide waits on its first frame until you press **Next** (untick **Play on click** to play straight away). Tick **Loop** to repeat one. Exporting takes a while for long designs.
- **One video:** the whole design, added to Media.

- **Editable slides:** text, shapes and pictures you can change in LAMP. Canva offers this only for some designs; if it refuses, LAMP asks page by page and brings any refused page in as a still picture, or leaves it out if Canva refuses that too. Canva's animations do not come across.

**Canva Pro elements:** Canva does not release Pro photos, graphics or other premium parts that your Canva account has not paid for, and LAMP does not work round that. It names the pages concerned and has an **Open in Canva** button. Replace those parts with free ones, or pay for them in Canva, then import again. If Canva lets you download the design as a PowerPoint (**Share › Download › PPTX**), **Import file** opens it.

Still and animated imports are pictures or video and cannot be edited as objects.

## The menu bar (Mac)
The menus at the top of the screen reach the same things as the buttons in the window.

- **LAMP:** check for updates, and open Settings (Cmd + ,).
- **File:** a new song (Cmd + N), service (Shift + Cmd + N) or presentation; import songs (Cmd + O), PowerPoint, PDF, photos, videos or a Bible; export songs, save the run sheet, open Recently deleted or the backups folder.
- **Edit:** undo, copy and paste, and **Find** (Cmd + F), which goes to the search box of your songs or Bible.
- **View:** Cmd + 1 to 8 open Songs, Service, Bible, Presentations, Backgrounds, Media, Music and Messages.
- **Window:** open or close the main screen, and show the QR code for phones.
- **Help:** this guide, the tour, and **Check for Problems**, which looks for what is wrong and offers to put it right.

## Services

Open **Service** in the left column to see all your services, with their dates. Click one to open it, and **All services** to go back. **⋯** beside a service renames, copies or deletes it. Changes are saved as you make them.

- **Add:** press **+** beside a song, passage, slide, picture or music file. A window asks which service it goes into, or makes a new one. **+ Add** in an open service has *Heading* and *Countdown*.
- **Background:** press **⋯** at the top and choose **Background** for the whole service, or black. **⋯** on a song or passage gives it another (for a countdown, under *Edit*); on a heading, it goes behind everything under it. Without a choice, a song's own background is used, then the heading's, the service's, and last the default for songs or for the Bible.
- **Notes for whoever runs it:** press **⋯** on an item, then **Note**, and write something like *Dim the lights*. It shows above **Live** when that item is next and while it is live, in the Simple layout too, and it is on the run sheet. A note on a heading shows with the item after it. The screens and phones never show them.
- **Check this service:** press **⋯** at the top, then **Check this service** (on a Mac also in the File menu). LAMP looks for songs, pictures, files and fonts that are missing, songs without words, without a key or with too many lines on a slide, words too small to read, a closed main screen, a computer running on its battery, and a YouTube video without the internet. Each line has a button that goes there, where one can help. Listen to the sound and look at the projector yourself.
- **Practice:** press **⋯** at the top, then **Practice**, and go through the service as on Sunday. A blue bar shows that you are practising: the screens and phones stay as they are, messages are not sent, service music does not play, and no song counts as used. Changes to songs and to the service are real. **End practice** brings back what is live.
- **Band notes:** press **⋯** on a song, then **Band note**: one for the whole song, and one for each part. Musicians see the first at the top of their phones and the others above their part, while the song is live or being practised. **Rehearsal changes**, in the same menu, shows the chords and tempo the music director kept, and removes them.
- **Run sheet:** press **⋯** at the top, then **Run sheet**. LAMP saves a PDF in Downloads and opens it, ready to print: the order, keys, tempos, song sections and your notes.

- **Templates:** press **⋯** at the top, then **Save as template**. Next time, **+ New service** offers it under *Start from*. Songs and Bible passages are left out. Saving with the same name replaces it.

- **Song order:** press **⋯** on a song, then **Song order**. Press the sections in the order you will sing them, drag to move one, press **×** to remove one, or type it: `V1 C V2 C B C` (`Cx2` repeats). It belongs to that service only; the song itself does not change.
- **Changing it on the spot:** a section's key (such as **C** for chorus) jumps to it, and Next then carries on with the plan from there. **Shift** and the key sings that section next. **R** starts the section again. The row of sections above the live slides does the same with the mouse (right-click for more), and **Back to the plan** undoes the changes.
- **Countdown:** choose words, a number of minutes or a time of day, a background, the font, size and colour, and whether to go on to the next item at zero. While it is live, **− 1 min** and **+ 1 min** change it.
- **Speaker's timer** (under Screens): set the minutes and press **Start**. It shows on confidence screens only, orange near the end and red when over. While it runs, **−1 min** and **+1 min** change it, and beside them is the time it finishes. Behind **⋯**: **Finish at** a time of day, such as 11:30 (up to five hours away; it starts at once), and when it turns **Orange**. Automatic is five minutes before the end, or one minute if the timer is ten minutes or shorter. The phone remote has the same timer, in the round button's menu.
- **A timer for a heading:** press **+ Add**, then **Heading**, and fill in the minutes beside **Speaker's timer** (for a heading you already have: **⋯**, then **Name and timer**). The timer starts when the first item under that heading goes live, and ends when the next heading begins. If a song interrupts a sermon, the time runs on. The heading shows **▶ 25 min**: press it to start the timer yourself, for a sermon without slides. The phone remote has the same button under **Service**. The minutes are on the run sheet too, and stay when you copy the service or save it as a template.
- **Music:** open **Music** in the left column to add sound files (MP3, M4A, AAC, WAV, FLAC, AIFF), which play through this computer with loop and fade out. On a Mac, ▶ on a Spotify link plays the whole song in your own Spotify app, with pause, position and fade out in LAMP. Install Spotify and sign in there first; the first time, macOS asks whether LAMP may control Spotify. A free account keeps its adverts and limits. On Windows and Linux the link opens instead. Spotify does not allow its music at public services, so use it for rehearsal.
- **Undo a deletion:** press **Undo** straight away, or open **Settings › General › Recently deleted…** within 30 days (on the computer where it was deleted).
- **Song history:** **Settings › General › Song history…** shows when each song was used and exports a table to help with CCLI reports. A song counts once a day, after a minute live. Remove a day if it was only a rehearsal.

## Search and Bibles
Song search looks at titles, artists, themes and lyrics, forgives typing mistakes and lists exact wording first. When few songs have the words, songs that are **close in meaning** come after them, with the reason: try "slow songs about trusting God in a storm", "something for Good Friday" or a line you half remember. This works without the internet or AI. If nothing is found, the Mac's own AI looks by itself. **Ask AI** looks again; the AI gets what you typed, not your songs. A Bible can be imported from one CSV (Book Name, Book Number, Chapter, Verse, Text) or from separate books.csv and verses.csv files.

## Themes for songs
**Suggest themes and group by theme:** under **Songs › Filter**, press **Suggest themes**. LAMP reads the words of your songs and suggests up to three themes for each. Press the ones you do not want, then **Save**. Tick **Group by theme** to sort the list by them. The suggestions come from a list of words, so check them.

## Text style
**Change the font and size:** **Aa Text** above the Preview column sets the global style (font, size, colour, alignment, position, bold, capitals, shadow) for all songs or all Bible passages. To make one song different, edit it, open the **Style** tab and tick **Use this song's own text style**. The **Backgrounds** tab sets a default for songs, for the Bible and for presentations. A song can have its own (right-click it, *Background*), and so can a service or any part of it. Right-click a background for the same choices. Text that would not fit is shrunk automatically, and very long Bible verses are split over several slides.

## Two languages on one slide
**Songs:** edit the song, press **Language** and tick **Second language**. A second box opens beside the words. If you have the translation, type or paste it there. If not, there are two ways. **Find published…** searches the web for the words churches sing in that language: press a page, check the words, then **Use these words** (use only what your church licence covers; some websites cannot be read, so you can also search in your browser and paste). **Translate with AI** writes a draft with about as many syllables in each line as the original. Sing it through, change what you like, and ask someone who speaks the language to check it before a service. A song can keep several languages: choose another in the list and paste or translate that one too. Every language of the song shows as a button, marked **Published** or **AI**; press one to write in it, or change the mark below. Under **Language**, the first list is what the screens show first; tick **Second language** and choose what goes under it. Either can be the original or a translation, and a service can choose for each song (⋯, *Languages*). The original language is in *Details*. Unticking *Second language* hides it but keeps the words; to remove a language, clear its boxes. Translating needs a free Gemini key (*Settings, AI*) or, on a Mac with macOS 27, Apple's own model, which does not know every language. A translation of a copyrighted song may need permission from its owner. Each line goes under the matching line, and a blank line starts a new slide in both. Type `-` to leave a line without. In *Whole song* you can paste the complete song at once; sections are matched by their headings, or in order. The second language is smaller, and shows on the main screen and audience screens. Phones and confidence screens show it when chords are off.

**Bible:** import two versions, then choose the other one under **Second version**.

## Adding songs from the web

Ask the assistant for a song. If it cannot read a chart itself, it opens a search in your browser; paste the chart or its address back into the chat.

## YouTube videos
In **Media**, press **+ Add from YouTube…** and paste a link. To search inside LAMP, create a free YouTube Data API v3 key in Google Cloud Console and save it in the same window. Preview, Live and Screens play a muted copy; the projector fills the screen, trimming the edges slightly. Videos stream through YouTube's player, so internet is needed and adverts may appear. Nothing is downloaded.

## Animated Canva slides
Import with animations and LAMP looks for the places where each slide's video rests, so that **Next** moves through them one click at a time. For presentations imported earlier, open the editor, wait for **Clicks checked**, then **Save**. If a slide is wrong, edit its **Clicks at** times (in seconds: before the first click, then after each one). Added screens show the next click in **Next slide**.

While a video or YouTube link from the Media tab is live, phones and added screens show it too, without sound, following Pause and Restart and staying in step with the projector, even after a phone has been asleep (phones need internet for YouTube). Lower thirds, upper thirds and blank screens leave videos out; tick **Live videos and pictures** in a screen's options to change that. The metronome's time signature can be changed from the **Metronome** tile; it lasts until the next song.

## Layouts
**Settings › General › Layout** lays the main window out in another way. The songs, slides, services, shortcuts and menus are the same in each, and what is live stays live when you change it. The choice is kept on this computer only.

| View | Layout |
| --- | --- |
| LAMP | columns: library, Preview, Live, screens |
| Simple | large words and few buttons: the service or a song on the left, this slide and the next one, and Back, Next, Hide the words, Black screen and **Change the words** (chords stay in place). One click on a song is live. **Show me how** opens a one-minute tutorial; **Exit Simple** goes back |
| FreeShow | service, one large grid of slides, screens; the library along the bottom. One click on a slide sends it live |
| OpenLP | library, Preview, Live; on the right the service, the backgrounds and the screens. Click **Backgrounds** or **Screens** to open or close it |
| Churchfront | buttons along the top; the service or the library on the left, a large grid of slides, all screens on the right |

**Dragging** works in every layout: drag songs, Bible verses, presentations, media and music into the service, and drag its rows into order. Where the library covers the service, hold what you drag over **Service** until it opens. Esc gives up; **Undo** takes it back.

FreeShow and Churchfront show the slides of the whole service, one item under another; **Whole service** above them turns this off. There, drag a background from the library onto a slide: it goes on from there until the next slide with one of its own. Drag the edge of the library to make it larger.

In the last three, the **Library** panel holds your songs, Bible, presentations, backgrounds, media and music. These layouts follow the layouts of [FreeShow](https://freeshow.app), [OpenLP](https://openlp.org) and Churchfront Screens, with thanks to the people who make them. LAMP is not made by them or connected with them, and uses none of their code or artwork.

## Added screens
Under **Screens**, press **+ Add screen** and pick a starting point:

| Start from | For | Starts with |
| --- | --- | --- |
| Confidence screen | musicians and singers | chords, next slide, title, key, clock, beat dots |
| Audience screen | a second room or TV | words and backgrounds; slides fill the screen |
| Lower third / Upper third | a livestream | words along the bottom or top on green, ready to key out |
| Blank screen | your own mix | nothing: tick only what you want |

- **Arrange:** in the editor, drag each item (words, next slide, title, key, clock, beat dots) on the preview, and pull its corner to resize it. **Reset positions** puts them back.
- **Format:** font, size, colours, alignment, bold, capitals, shadow, a box behind the words, chords or numbers, how presentation slides appear, whether it fades between slides and whether it goes black on **Black**. Fade is off for stage screens to start with.
- **Label:** **+ Text label** and **+ Border** add your own headings and rectangles. Drag a label by its box, or a border by its name tag, and pull the corner to resize.
- **Songs and slides:** tick **Separate layout for slides and media**, then switch between the **Songs** and **Slides and media** tabs. Each has its own items, labels and formatting.
- **What each screen shows:** a table of all added screens, with a tick for words, next slide, backgrounds and videos, and a language for the songs. A screen for another room can show the Chinese words of a song that has them. The main screen follows the service.
- **Organise:** drag a screen by its title to reorder the column, and double-click the title to rename it.
- **Open** shows the screen in its own window (a spare display is filled; Esc leaves full screen). **Link** gives a QR code and address for another device on the same Wi-Fi.

Other devices can fetch the presentation slide that is live (and the next one), plus the live background or media once a screen shows them; nothing else from your library. Other devices are also sent the fonts used by the live presentation and by your screens. Fonts that exist only as `.ttc` files on the Mac are not sent.

**Confidence screen or Musicians’ phones?** A **confidence screen** is a monitor facing the band: you design it and everyone sees the same thing. **Musicians’ phones** is the built-in page people open with the QR code: each person chooses their own key, capo, chords or numbers and text size, and there is nothing to set up.

## The main screen and slide fonts
Press **Edit** on the **Main screen** tile to move the words and add a title, key, clock, text labels and borders. Font, size and colour stay in **Aa Text**. Tick **Separate layout for slides and media** to arrange slides differently from songs. In an added screen's options, **Use this font on slides too** and **Use this text size on slides too** make PowerPoint and Canva slides match the screen.

## Musicians' phones
**Service**, in the corner button of the phone page, lists the open service. Tap a song to read and practise it on that phone only; **Back to live** returns. Phones can read only the songs in the open service, never your private notes or the rest of the library. A practised song has the order, chords and band note kept at the rehearsal. Untick **Setlist button** in the window below to turn it off.

Press **Edit** on the **Musicians' phones** tile to choose what every phone shows: title, key, clock, section names, next slide, chords, the key, capo, numbers, view and text size buttons, and the metronome. A preview updates as you tick; press **Save** to apply.

Phones can also flash the edge of the screen on the beat (tick **Flash the screen edge on the beat** in the same window), which makes a phone work like another confidence monitor. When the live song has a metronome, phones show the beat with a speaker button for the click sound. **Start/Stop** is only on the computer and on devices signed in with the music director's PIN, and applies to everyone.

## Who is signed in, and who may look
**Who is signed in:** in **Settings › Connections**, choose **Music Director**, **Worship Leader** or **Remote** (and **Remote** in Lights). Under **Signed in** is each phone that has typed the PIN, with when it was last here.
- **Sign out** sends that phone out at once. The others stay.
- Somebody who still knows the PIN can type it again. If they should not come back, press **New PIN**: it signs out everybody on that page.
- A phone types the PIN once. After that it has a pass of its own, and the PIN is not kept on it. A phone that has not been used for 60 days has to type the PIN again.

**Only people with the code:** in **Settings › Connections › Musicians**. Without it, anyone on the same Wi-Fi can read the chords and the service. With it, each phone scans LAMP's QR code once, or types the eight numbers shown there.
- Switch it on before the service, not during it: phones and added screens that are connected have to scan the code or open their new link.
- Who signs in with a PIN needs no other code. Joined computers and the lighting remote are not affected.
- **New code** sends everybody out, and they scan again. After ten wrong codes a phone has to wait five minutes.
- The connection is still not encrypted, so use a network you trust.

## LAMP on a phone's Home Screen
LAMP can sit beside the other apps on an iPhone, iPad or Android phone. There is nothing to buy or download, and it never expires: it is LAMP's own page, opened full screen.

1. Scan a QR code from **Settings › Connections**, so that the page opens in the browser.
2. Press the round button, then **Home** (on the lights remote it is under **⋯**), then **Add LAMP to the Home Screen**.
3. Follow the three steps: **Share**, **Add to Home Screen**, **Add**.

- The icon asks **What are you doing today?** the first time: play or sing, music director, worship leader, slides, or lights. After that it opens the page you used last. **Home** in the menu goes back to all five, the lights too, and says which computer you are connected to.
- The app keeps its own memory, so a PIN has to be typed once more.
- **Android (Samsung and others):** the pages are the same. The icon may open as an ordinary browser tab instead of full screen, because LAMP's address has no certificate that Android trusts.
- Where the network allows it, the icon uses the computer's name instead of its number, so it goes on working when the number changes.
- The phone has to be on the same Wi-Fi, and LAMP has to be open on the computer. If the line breaks, the page keeps what it shows, says **Looking for LAMP…** and joins again by itself. If LAMP answers at another of the computer's addresses, **Open** takes you there. If you open the icon while LAMP is closed, the phone shows its own error page: open LAMP, then the icon again.
- The screen stays on while a page is open, from the first touch.
- **Voice commands:** in the app, the music director speaks to the computer's microphone, unless the iPhone has been set up as below. On other phones, open Chrome or Safari and scan the music director's code there to use the phone's own microphone; the browser warns about the certificate, because your own computer made it.
- **The MD's iPhone uses its own microphone in the app, without internet or a warning.** Set it up once: in LAMP on the computer, open **Settings › Connections › Music Director**, tick **Voice commands** and **Use the iPhone's own microphone**, open **Set up the iPhone (once)** and scan that code with the iPhone. Follow its three steps: install LAMP's certificate; switch it on under Settings › General › About › Certificate Trust Settings; press **Open LAMP** and add it to the Home Screen (delete an old LAMP icon first). From then on open LAMP from its icon, and scan nothing. The iPhone may ask for the microphone again when the app is opened anew. The code at the top is for a phone without this set-up. The certificate lasts a little over two years, for this computer's name only: if the computer gets another name, do the steps again. To undo it: iPhone Settings › General › VPN & Device Management › LAMP › Remove Profile.
- **When is that microphone on?** From your tap on the big button until you leave the app, lock the iPhone or close it. While it is on, the iPhone shows an orange dot at the top. Leaving the app closes the microphone, and the orange dot goes out shortly after. When you come back, the button says **Microphone off. Tap to turn it on.** While it is on, LAMP uses only what you say with the button held.
- **If LAMP gets another address** (another Wi-Fi, for example), the app says so. Delete the icon, scan LAMP's code and add it again: an icon belongs to one address.
- On an iPad held sideways, chords show what is sung now and what comes next beside each other in larger words, a full song in two columns, and the remote keeps the service open on the right.

## Wi-Fi in different places
A web page cannot change a phone's Wi-Fi, but the phone's camera can, from a code.

1. Join the computer to the Wi-Fi of the place.
2. Open **Settings › Connections › Wi-Fi code**, type that Wi-Fi's name and password, and press **Save**. LAMP remembers each place; **Change** edits it.
3. In **Live**, press **QR code** beside **Musicians' phones**. Choose the place. Everyone scans **1. Join the Wi-Fi**, then **2. Open LAMP**.

- **Quickest when you move about:** take a small travel router with you. Computer and phones join it once and find it again everywhere.
- Some guest networks stop devices from reaching each other. Then use your own router, or the Mac's own Wi-Fi (**Without a router**).
- Names and passwords stay on this computer. They are not in the library, a backup or Google Drive. Anyone who sees the code can join.

## Pad
A soft chord that goes on under the music, for prayer or between songs. It comes from the loudspeakers of the LAMP computer. Press **Start** on the **Pad** tile, under Metronome. It has the key of the live song, and glides to the next key when another song goes live; press the key to choose another and keep it there. The slider is its volume. It has only the root and the fifth, so it fits major and minor. The music director has the same: press the tempo at the top of their page, then **Pad**. Musicians, the worship leader and the phone remote do not have it.

## Metronome
The metronome follows the live song's **tempo and time signature** (the song's **Details** tab; SongSelect PDFs fill both in). A song without both, a presentation or a media item has no metronome. **Stop** turns it off until you press **Start**. While no beat is possible, the button says **Turn off** or **Turn on** instead, for the songs to come, and the note under it says what is missing. **−**, **+** and **Tap** adjust the tempo for the moment without changing the song.

A new song starts on beat one, at its own tempo. **Settings › General** sets the sound, pitch and loudness of the first beat and of the others for every device, and can also play the click on this computer.

Each screen can show beat dots, flash its edge, or both. In a screen's window or on another device, press **Click sound** to hear it; on iPhone and iPad (iOS 16.4 or newer) it plays with the silent switch on. Each screen measures the delay to the LAMP computer. If one device still looks or sounds early or late, use **−** and **+** beside the sound button; Bluetooth speakers add delay of their own.

## Phone remote and messages

**Phone remote:** open **Settings › Connections**, choose **Remote**, tick **Allow remotes**, then scan the QR code on a phone on the same network and enter the PIN. You see every slide of the live item from top to bottom: tap one to jump to it, or use **Prev**, **Black** and **Next**. Everything else comes out of the round button in the corner. To the left:

- **Service:** the open service; tap an item to show it.
- **Songs:** the whole library, with search.
- **Bible:** browse books and chapters, or search a reference or word; show a verse or a passage.
- **Presentations:** all of them, with search. Live slides show as pictures. An animated slide has one card before clicking and one per click, so you can see what Next will bring (new items are outlined in orange; video slides show the frame each click stops on); tap any card to jump there.
- **Media:** videos and pictures, with search.

Upwards: **Pointer**, **Speaker’s timer** and **Message**, then the same as on every page: **Chords**, **Music director** and **Remote**, **Text size**, light or dark, and **Sign out**, with **Home** above them for all pages.

**Pointer:** the live slide shows large on the phone. Drag a finger on it, and a red dot shows at that place on the main screen and on added screens that show the slide. It goes when you let go. **Prev**, **Black** and **Next** go on working; **Done** brings the list back. On slides and pictures the place is exact. On songs and Bible words it is only close, so watch the screen while you move.

The remote is off by default. **New PIN** replaces the old one and signs out every remote. To send out one phone only, see **Who is signed in** below. The connection is not encrypted, so use a network you trust. After ten wrong PINs a phone has to wait five minutes, and phones that ask too much are slowed down.

**Messages:** open **Messages** in the left column, type and press Enter. Choose where it goes under **Send to** (main screen, musicians' phones, any added screen) and how long it stays (**Clear after**). **Quick phrases** send with one click: press **Edit** to write your own, or **Keep as phrase** to save what you have typed. Phones with the remote can use them but not change them.

The version you are running is shown at the bottom of **Settings**.

## Lights (beta)
LAMP can work the stage lights and show them in 3D, so that you can prepare at home. Open them with **Lights** at the top of the window, or choose **Lights** when LAMP opens. In the Simple layout, choose it in **Settings › General**, **When LAMP opens**.

**New to stage lights?** Most of them listen to a signal called DMX. A *channel* is one number from 0 to 255, for example how much red. A light uses a few channels in a row, and its *address* is the first of them. Its *mode* says how many it uses. You set the address and the mode on the light itself, usually with small buttons at the back. LAMP tells you which.

**Try it first:** press **Try an example room**. Nothing is sent anywhere.

**Your own lights**, under **Set up**:
1. Press **+ Add lights** and type the maker or name on the label. Choose the mode, how many, and where they hang. Not in the list? Choose a plain light such as *LED par, RGBW*, or press **Mine is not here** and say what each channel does.
2. Click a light in the list. LAMP shows the address and mode to set on it. **Blink it** helps you find it in the room.
3. Drag the lights to their places in the picture. The size of your room is under **Virtual room**.
4. In Lights, open **Settings › Connections** and choose a network box (Art-Net or sACN) or a USB box that works like the ENTTEC DMX USB Pro. A plain USB cable without a box inside does not work.
5. Press **Send to lights**. Until then everything stays in the picture. LAMP asks for this again each time it opens.

**Which light is which?** A light cannot tell LAMP where it hangs: DMX goes one way, like a radio station. Every light on the cable hears everything and listens only to its own channels. So you match them once, under **Set up**, with **Send to lights** on:
- **Match the lights…** blinks them one by one. If another light blinks than the one with the ring, click that light in the picture, and the two change places.
- **Find a light's address…** is for a light whose address nobody knows. LAMP switches parts of the signal on and off and asks what you see, about ten times. Unplug fog machines first; moving heads may turn, and lights may flash.
- A *universe* is one cable with 512 channels. Most churches need one. **How does this work?** shows it in a picture.

**With another lighting desk** (such as an Avolites): only one may work a light at a time, or the lights flicker. Use one or the other, or let LAMP's signal go into the desk, if the desk can take Art-Net or sACN in.

**Show:** press a preset and the lights go straight to it. The dashed buttons lie on top of a preset; **Big hit** works while you hold it. **Follow the slides** changes the preset by itself with each verse, chorus and bridge. A preset you press yourself stays until the next part. In the list on the right, give one part of one song a preset of its own. **Blackout** makes everything dark; **Freeze** keeps the lights exactly as they are. **Previous slide** and **Next slide** move the slides, so that one person can do both.

**Panic**, at the top beside the clock: plain warm light on the stage, house lights up, and nothing moves, flashes or smokes. **Back to the show** returns to the preset you had. It does not touch the slides; Presentation has a Panic button of its own.

**Remote for the lighting engineer:** in Lights, open **Settings › Connections › Remote**, tick **Allow a lighting remote**, scan the code with a phone on the same Wi-Fi and type the PIN.
- **Presets:** press one, or hold **Big hit**. **Follow the slides**, **Blackout** and **Freeze** are below.
- **Lights:** the room from above. Choose lights or a group, then tap the plan where they should shine, for example where you stand. The arrows move that place a little: say whether you face the stage or the seats, so that left is your left. **Where it hangs** moves the light in the picture. **Blink** shows which light it is. Then **Save in** the preset, or **Forget changes**. Only moving heads turn by themselves; for other lights this changes the picture.
- **Levels:** the master, house lights, haze, fog and each group.

This remote has its own PIN and opens nothing of the slides or the band, and their PINs open nothing here. It cannot press **Send to lights** or change addresses.

**Keys:** 1 to 9 for the presets and B for blackout. To choose your own, open **Settings › Hotkeys** in Lights, press a key and choose what it does: a preset, an effect, Blackout, Freeze, or the next slide. Or press a preset's **⋯**, then **Hotkey**. Each preset shows its key. The left and right arrows move the slides. The keys work while Lights is in front.

**Change a button:** press its **⋯** for the name, the colour, the fade and the parts of a song that bring it. **Change its lights…** opens it in Presets.

**Faders** (beside **Buttons**) set how much of its light a group gives, in every preset, in percent. **Show lights** opens a group: its lights stand beside it in one frame. Double-click a fader for 100%. The green bar is what the light gives now.

**Tempo:** the lights first go straight to the next preset. Once they are there, the song's tempo (BPM) moves them. **Gently**: the back lights breathe together. **Fully**: light runs along them, and the heads sweep in the chorus. The front lights keep still, so that faces stay lit. Choose this, or **Not at all**, under **Settings › General** in Lights. Presets with effects of their own are left alone.

**Presets:** press one below the picture to change it. Press a group of lights on the right, or click a light in the picture, and change its brightness, colour and effects. For moving heads, press **Point at a place** and click on the stage. Under **The whole room**, tick **Haze** or **House lights** if this preset should set them; without a tick they stay as they are. Then press **Save** (Cmd+S or Ctrl+S), or **Save as new**. Until then the panel says **Changed, not saved yet**, the slides do not change the lights, and LAMP asks before your changes are lost. To change a dashed button such as **Slow waves**, press its **⋯**, then **Change its lights**. In **Set up** and **Virtual room** there is nothing to save: every change is kept at once. The presets LAMP made follow your lights when you add more; one that you have changed stays as you made it. **From the song's background** offers the main colours of what is on the screen.

**Virtual room:**
- Drag a singer, an instrument or a screen from the list into the picture. There are acoustic, electric and bass guitars, a keyboard, an organ, a piano and drums. Drag anything in the picture to move it, lights too. It lines up with the middle and with other things; hold Alt to place it freely.
- Turn a thing at its green knob, or press R. Arrow keys move it a little, Cmd+D makes another one, Delete removes it.
- Click beside everything to see the orange knobs: they make the stage wider, deeper or higher. **Whole room**, **From above** and **From a seat** are in the corner of the picture. For a seat, click a place on the small plan, or choose Front, Middle or Back.
- **Ready-made stages:** band, acoustic, choir, preaching or empty. Screens, seats and lights stay. **Undo** takes it back.
- **Screens:** choose how many, and what each one shows: the main screen, a screen you added in Presentation under **Screens**, or nothing. The picture shows what LAMP really shows at this moment. Say whether it is an **LED screen or TV**, which lights the stage in front of it, or a **Projection**, which fades when stage light or house lights fall on it.
- **House lights:** the slider shows the room brighter or darker. If your house lights are on DMX, add them under **Set up** and tick **This is a house light**: they then follow the slider. Blackout does not change them, and a preset does only if you tick **House lights** in it.
- **Shadows** come from the eight strongest lights (nine with **Quality** on **High**). With **Quality** on **Light** there are none, and they do not fall on a scan of your room.

**Your real room (beta):** walk round your church with a scanning app such as Scaniverse or Polycam. Save the scan as a Gaussian splat (.ply, .splat or .spz), bring it to this computer, and press **Choose a scan…** under Virtual room. Then turn and move it until the band stands on your stage. **Set the size…**: click both ends of something you know the length of, such as a door, and type its real length. The scan stays on this computer and is not synced. LAMP keeps the 1.2 million most visible spots of a bigger scan. If the picture becomes slow, choose **Light** under **Quality** in the settings.

**Fog, haze and strobe:** a fog machine runs only while you hold its button, for 15 seconds at most. A hazer follows the **Haze** slider. Strobe is off until you allow it in the settings: fast flashing can cause a seizure in some people. The effects never flash faster than twice a second.

**With a Google account**, your lights, presets, keys and virtual room are the same on every computer that signs in. The newest change wins; the one it replaces is kept beside your library. The light box and a scan of the room stay on each computer.

**Settings** is the same window as in Presentation, with the cards for the lights on top. **Help** there has a tutorial.

**MIDI pads** can press presets: see [MIDI](#midi-mac). **An iPad or another computer** can work the lights: see [Another computer](#another-computer), and tick Lights there.

Lights are in beta. Rehearse with them first, and keep your present way of working the lights ready.

## Another computer
Two or more computers can work with the same LAMP: one shows the slides while another plans the service or fixes a song.

1. On the main computer, open **Settings › Connections**, choose **Computer** and tick **Allow another computer**.
2. On the other computer, on the same Wi-Fi, open LAMP and choose **Work with another computer** on the start page (or in **Settings › Connections**). Pick the main computer, or type its address, then type the PIN. Give the computer a name, so that you know it in the list. A computer or tablet without LAMP can open the address in its browser instead.
3. Choose Presentation or Lights, if it may control both. **Back to my own LAMP** returns to its own library.

It can show slides, clear or black the screens, plan the service, add or edit songs, and send messages. It cannot delete anything from the library, or change screens, accounts, keys, AI or other settings of the main computer. Changes appear on both. If both change the service at once, both changes are kept; if both edit the same song at once, the one saved last stays.

**Remove** beside a name sends that computer out at once, and **New PIN** sends out all of them. **Leave**, at the top of the other computer, does the same from there. The main computer must stay on, with LAMP open. The connection is not encrypted, so use a network you trust. After ten wrong PINs a computer has to wait five minutes.

## Music director (MD mode)
In **Settings › Connections**, choose **Music Director**, tick the switch and scan the code on the MD's phone or iPad, then type the PIN. On an iPad the chart stays in view beside or above the buttons; on a phone there are only buttons.

- **Sections:** tap one to go to it. It waits until the section being sung has finished (**After this**), and every musician sees "Next Chorus" at the top until then. Press **Now** first to go at once; it counts for one press. Tap it again to take it back.
- **Chords, in the song:** tap a chord of the slide (its word is under it), then the new one. It takes the old chord's place in every musician's chart, on green, for as long as the song is live. **Only this one** changes, unless you choose **Everywhere in this part**. On an iPad you can also tap the chord in the chart itself. **Original chords** puts them back. The song in your library is not changed. To have the changes back on Sunday, press **Keep…** (see Rehearsal).
- **Chords, on the spot:** for free moments, tap a chord without choosing one first. Everyone sees it large at the top, in their own key, capo or numbers, until **Back to the chart** or the next section. **More** has minor or major, 7, sus, flat, another bass note, **Loop** for several in a row, and **Follow my keyboard**.
- **Loop:** repeats the part being sung until you press it again, or go to another part. Phones show "Repeating Chorus".
- **Key for everybody:** first tick **The music director can change the key** in Settings › Connections. Then, under **Chords**, choose the new key. Every phone shows "Next part in A" and the charts change when the next part starts, never in the middle of one. Capo and own keys still work. A musician can press **Not ready**: the change then waits until you press **Change anyway** or **Stay in G**. The song in your library keeps its key.
- **What the team says:** see Team messages below. While you look at the chords you are still the MD, and your answers carry that name.
- **Count in**, on the metronome page: every phone shows a large 1, 2, 3, 4 at the song's tempo.
- **Metronome:** tap the tempo at the top. Turn the ring, tap the beat or press **−** and **+**; the whole band follows. **Song's own tempo** goes back.
- **Service:** the open service. Tap a song and it goes live.
- **Lower, Higher, Speed up, Slow down:** one tap tells the band, from any tab.
- **Rehearsal**, in the corner button: keeps what the band decided, for the song that is live, with this service. The card shows the changed chords, a new tempo, the song's order and notes for the band. Drag a section to move it. Press **Change** to add sections or take them out; whatever has a red minus sign goes when you tap it. A note can be for the whole song or for one part. Then press **Keep**. **As just played** takes over the order you have just played. It all comes back whenever the song goes live in this service. The library and other services keep the song as it was. A copy of the service keeps it too.
- **The round button** in the corner: at the top Rehearsal, Key and chords, and what a Bluetooth page-turner pedal does. Below that it is the same on every page: **Chords**, **Music director**, **Worship leader** and **Remote** (those that are ticked in Settings › Connections), then **Text size**, light or dark, and **Sign out**.

**Worship leader:** has a page, a QR code and a PIN of their own. Open **Settings › Connections**, choose **Worship Leader**, tick **Allow a worship leader**, then scan the code and type the PIN. The page looks like the music director's, in pink, with the sections, Loop, Next, the service, the voice button and **Lower, Higher, Speed up, Slow down**. **Order** adds, moves and takes out sections of the live song, for this service only. It shows the tempo but cannot change it, and it has no chords, key changes, metronome or pad: LAMP refuses those from the leader's PIN.

## Team messages
The musicians, the music director, the worship leader, the remote and the person at the computer share one chat. Nothing in it shows on the projector or any other screen.

**On a phone or tablet:** press the **speech button** beside the round button. You see what was said, by whom and when. Tap a ready message (**Ready**, **Wait**, **What song?**, **Which part?**, **Which key?**, **Say that again**, **I can't hear**, **Yes**, **No**): it goes to the whole team at once and the chat closes, so two taps are enough. Or type your own words. A number on the button counts what you have not read.

**On the computer:** open **Messages** and choose **Team chat**. **On screens**, beside it, is for messages the congregation or the band's screens show. Whatever tab is open, what the team says appears in colour across the top of the window, with the answers beside it; click it to open the chat. A number on **Messages** counts what is new. In the Simple layout you can read and answer at the top, but there is no chat.

- **Your name:** a musician picks one once (Keys, Drums or their own). It is the coloured button at the top of the chat, such as **Guitar**: press it to pick another. Each instrument and role has its own colour, the same for everybody. The computer and the remote can be Projection, Sound or a name.
- **Questions** stay at the top of everyone's page, large and in colour, until somebody answers or five minutes have passed. The music director and the computer see the answers as buttons; a musician taps the question first. Words typed in the chat answer the question that is waiting, unless they end with a question mark. The first answer ends it for everyone, and is large on the phone of the person who asked. The **✕** hides it on your own phone; for the music director and the computer it takes the question away for everyone.
- **What song?** asks the team what comes next, also when it is not planned. LAMP shows the next song in the service as "In the plan"; that is only a hint. To answer with another song, press **Another song…** and type it. The music director and the computer get matching titles from the library. Answering only tells the team: the screens do not change until somebody sends the song live.
- **History:** the last 80 messages, for up to 12 hours, until LAMP is closed. They are never saved. People who join later can read them.
- **Foot pedal:** a musician with a Bluetooth page-turner pedal can choose one message for it: press your name, then **A foot pedal sends**.
- **Mute**, beside a message in the computer's chat, ignores that phone until LAMP is opened again.
- **Switch it off:** Settings › Connections, **Musicians**, untick **Team messages**. It works without a music director too.

**A song in a message:** when somebody names a song of your library (“let's do Amazing Grace next”), the computer and the phone remote show a button with its title. On the computer it opens the words in **Preview**; on the remote it finds the song in **Songs**. Nothing goes on a screen until you send it live.

## MIDI (Mac)
Connect a pedal, pad or keyboard to the Mac by USB or Bluetooth, then tick **Use MIDI pedals, pads and keyboards** in **Settings › Hotkeys**. Click an action (next slide, verse, chorus, bridge, black and others), then press the pad: from then on the pad does it, at once. In Ableton Live, choose the MIDI output called **LAMP**.

**Follow my keyboard** shows the chords you play to every musician, until the next song or section. Switch it on with a pad, or on the MD's phone under **Chords**, **More**. It needs three notes or more held together.

## Without a router: your own network for the band
Phones need to reach the Mac over Wi-Fi. On busy networks (churches, schools, hotels, guest Wi-Fi) that often fails: many have *client isolation* or a firewall, so devices can reach the internet but not each other, and LAMP cannot get past it. The cure is a network only you control. Open **Settings › Connections** for the Mac's addresses, a QR code, the phones connected, and a check of the Mac's firewall (a *Block all incoming connections* setting stops every phone).

1. **A small travel router (most reliable).** About US$25 to 40 (for example GL.iNet or TP-Link). Plug it into power only, then join the Mac and every phone to it. No internet or venue network needed, and it works the same every week. The Mac has no internet on it, so YouTube, Canva and the assistant do not work during the service; songs, slides and phone chords do.
2. **The Mac makes its own Wi-Fi, with nothing plugged in (experimental).** In **Settings › Connections**, open *No router? Use this Mac's own Wi-Fi* and press **Turn on the Mac’s Wi-Fi**. macOS asks for your password (LAMP never sees it), and a few seconds later the phones can join; the address and QR codes change by themselves. The first time, choose the Wi-Fi’s name and password in the Mac’s Sharing settings: LAMP shows the steps, and will not start a network that has no password. The Mac leaves its present Wi-Fi and has no internet meanwhile. LAMP adds one harmless network entry, *LAMP network*, so that the Mac has something to share from; **Remove what LAMP added** undoes it. If the button does not work on your macOS, the steps to switch it on by hand are below it. Apple does not support this use, so try it well before a service.
3. **The Mac shares another connection.** The Mac shares *from* an iPhone on a USB cable (Personal Hotspot on, tap Trust) or Ethernet through an adapter; it cannot share the Wi-Fi it is itself using. In **System Settings › General › Sharing › Internet Sharing**, share from that connection to computers using *Wi-Fi*, set a name and a WPA2/WPA3 password, and switch it on. Phones join it like any Wi-Fi (their addresses start `192.168.2.`). Some Macs and macOS versions let phones see the network but not join it; try another channel in *Wi-Fi Options*, restart, or use option 1.
4. **Everyone on one iPhone hotspot.** Join the Mac and all phones to the iPhone's Personal Hotspot (turn on *Maximise Compatibility*). If a phone joins but never appears in the phone count, the hotspot is not letting devices talk to each other.

The first time, macOS asks whether LAMP may accept incoming connections: choose **Allow**. LAMP changes the Mac's network settings only when you press **Set up** or **Remove the network entry**. Not tried by the developer: option 2 with real phones, and whether an iPhone hotspot isolates devices.

## LAMP AI (the built-in assistant)
Press **AI** in the left rail and type what you want, in English. It needs no key, no account and no internet: LAMP reads your request itself, on this computer, and uses the names in your own library. Small typing mistakes are fine, and so is looser wording, such as "we won't be doing Amazing Grace this week". If people would see or hear the change at once, or LAMP is less sure, it shows buttons first.

| You can say | |
|---|---|
| **The service** | "add Amazing Grace, How Great Thou Art and Psalm 23" · "put it after the welcome" · "remove the third song" · "move the offering to the end" · "replace Holy Holy Holy with Be Thou My Vision" · "add three songs about grace" · "add a heading called Communion" |
| **Which service** | "add Amazing Grace to a new service on 4 January" · "add Psalm 23 for Sunday" · "make a youth service for Friday with Amazing Grace" · "open the service on 3 January". Without a day or a name, it is the service that is open. A service is only a list of things for a day, so any occasion works: "I have something on 4 January" · "add Amazing Grace to 4 January" · "we have a youth camp on 8 January, add Psalm 23" |
| **From another service** | "build Sunday's service from last week's and swap the second song" · "same as last week but without the offering" · "copy the youth service to 15 January and call it Youth night" · "add last week's songs" · "what did we sing last week?" · "open last week's service" |
| **Several at once** | "add three songs about grace, a welcome slide and John 3:16" · "swap the first two songs" · "remove everything after the sermon" · "put them after the welcome" · "add a note to Amazing Grace: start softly" · "rename this service to Carols" |
| **The screens** | "show Amazing Grace" · "go to the chorus" · "next slide" · "black screen" · "show the words" · "start a five minute countdown" |
| **The band** | "set the metronome to 72" · "tell the band last chorus twice" · "start a 30 minute timer" |
| **Songs** | "change Amazing Grace to the key of G" · "put the first song in D and the second in G" · "take every song down a tone" · "find songs about hope" · "songs in E" · "when did we last sing Amazing Grace?" · "suggest themes for my songs" |
| **Help desk** | "nothing is showing on the projector" · "the phones cannot connect" · "there is no sound" · "check everything" |

Several things in one message are fine: LAMP does them in order, and "it" and "them" mean what the step before was about. Every part gets its own line that says what really happened. If a name fits several songs, LAMP asks which one. If you say "swap the second song" without saying for what, it suggests songs; press one or type a name. **Undo** takes back the whole message. Copying a service never changes the old one. A key or tempo you give is changed in the song itself, so it is the same in every service. It never deletes anything from your library.

**Help desk.** LAMP looks at what is really going on (is the main screen open, is Black on, are phones connected, is a song missing) and gives you a button that puts it right.

**Songs from the web.** If a song is not in your library, ask for it by name ("add Amazing Grace by John Newton to the service") and press **Find it on the web**. LAMP finds pages with a plain web search (if you have a Gemini key, Google Search is a backup), opens the best one, reads the chord chart or lyrics from it with LAMP's own importer, and saves a **new** song. It never types the lyrics itself and never overwrites a song you already have. It tells you which website it used and the song's first line; always open the song and check the words and chords, because web charts are often wrong. If you name a key ("in the key of E"), LAMP reads the key the chart is really written in from its chords and moves the chords to yours, and says so. To change the key of a song you already have, say "change Amazing Grace to the key of G"; this also repairs a song whose key label does not match its chords. Pages that load their chords with JavaScript or refuse automated visitors cannot be read; LAMP tries the next result; or paste a link, or the song itself. Only public web pages are opened, one at a time, and never addresses on your own network. **Licensing:** most lyrics and chord charts are copyrighted. Use this for public-domain hymns and for songs your church licence (for example CCLI) covers; LAMP shows a reminder the first time. For licensed charts, **Add song › SongSelect PDFs** remains the proper route.

**Two optional helpers** in **Settings › AI**, for what LAMP cannot read by itself:

- **The Mac's own AI** (Apple's model; a Mac with an Apple chip, macOS 26 or later, and Apple Intelligence turned on): free, on by itself, nothing to download, and nothing leaves the Mac. When the song search finds nothing, it looks for songs that fit ("for a friend in hospital"). It drafts translations, and it works out loosely worded requests, such as "the drummer thinks 68 would be better". It can be wrong, so it shows you buttons and does only what you press.
- **Gemini** (Google, needs a free key): longer jobs, conversation, writing a slideshow or drawing a background. Get a key at `aistudio.google.com/apikey` (**Create API key**), paste it in **Settings › AI**, press **Save key**, then **Test and list models**. It cannot make photographs. It may change what is on the screens only if you tick **Let Gemini change what is on the screens**.

**Gemini's free limits.** The free Gemini allowance is small and Google changes it without notice. Limits belong to your Google project and to each *model* separately (so a new key in the same project gives you nothing), and daily limits reset at midnight Pacific time. In practice regular Flash models allow only a handful of requests a day, while **Flash-Lite** allows far more, so LAMP defaults to Flash-Lite; **Test and list models** in Settings › AI suggests the most generous model for your key. Each question costs one request and each job (add a song, build a service) a few more. LAMP keeps requests small, and when one model's allowance runs out it moves to the next model automatically and pauses the empty one until it resets. **Settings › AI › Usage and limits** shows what LAMP has sent today (requests and tokens per model), the limits Google has told it about, which models are paused, and when daily limits reset. Google does not let apps ask how much allowance is left, so these are LAMP's own counts for this Mac (use of the same key elsewhere also counts); the true figures are in Google AI Studio (aistudio.google.com, Usage).

Ways to stay within the free allowance: use Flash-Lite; ask for several things in one message; do the building before the service rather than during it; and press **New chat** for unrelated questions. There is no unlimited free Gemini. If you outgrow it, Google's pay-as-you-go tier is inexpensive for this kind of use (its terms say paid-tier data is not used to improve Google's products, which the free tier's can be). What LAMP does by itself has no limits.

**Privacy:** what LAMP does by itself, and what Apple's model does, stays on your computer. A web search for a song sends its title to a search site. If you use Gemini, only what LAMP could not do itself is sent to Google, with the song, service and Bible text that Gemini looks up. On the free tier Google may use this to improve its products, so do not type private information. The key is kept only in LAMP's own data on your computer.

## Listening
**Which computers?** A Mac with an Apple chip and macOS 26 or later can do this at once. On Windows, Linux and other Macs, open **Settings › AI** and press **Add** under **Listening**. LAMP fetches the files itself, once; there is no other program to install, and it works without the internet afterwards.

| | Download | Good for |
|---|---|---|
| **Small** | about 82 MB | clear speech, a microphone close by |
| **Best** | about 670 MB | a noisy room, accents and mumbling; it also writes full stops and commas. For a computer with 16 GB of memory |

If both are there, LAMP uses Best. **Remove** deletes them again. They understand English. The first time, the computer asks whether LAMP may use the microphone.

Two buttons above the live slides use the computer's microphone: **AI control** and **Subtitles**. Use either, or both. Press again to turn it off.

**AI control follows.** In a song it goes to the next slide as the last words are sung, or to another part. In a presentation it goes to the slide whose words are being spoken: a line of it, or a few words that other slides do not have. When a speaker uses other words, the Mac's own AI (if it has one) first suggests the next slide and moves when the next sentence agrees. PDFs work too: their words are kept when you import them. Older PDFs, Canva slides and photos are read once by the Mac, in the background.

**AI control does what you ask:**

| Say | What happens |
|---|---|
| "Can we do Amazing Grace", "put up Amazing Grace" | the song goes live |
| "Add Amazing Grace to the service" | it goes to the end of the service |
| "Add this song", "put this song up" | the same, for the song in Preview |
| "Next song", "previous song" | the next or previous song of the service |
| "Next slide", "previous slide" | the same as Next and Prev, animation clicks first. During a song, say it on its own |
| "Turn to John 3:16"; "verse 18" while a passage is live | the passage is offered; the verse is shown |
| "Black screen", "clear the screen", "show the words" | the same as Black, Clear and Show |

Everyday and broken English work, and a title that is heard slightly wrong. **Undo** is in the button underneath for a few seconds. When LAMP is not sure, that button shows its guess: press it to accept. Whatever you press comes first: AI control then waits five seconds. Untick **Act by itself** to get suggestions only. Pick your kind of English (Singapore, India, Australia and others) in the list next to it. You can also type "start listening" or "stop listening" in the AI.

**Subtitles** shows what is said on your **Lower third** (add one under Screens), two lines at a time, in the place of the slide's words. They go away a few seconds after the last word. Songs keep their own words. For another added screen, press its **Edit** and tick **Live subtitles**: they run along the bottom. Subtitles are off again each time LAMP stops listening, so a microphone never puts words on a livestream by surprise.

Choose the spoken language in the list; the first time, macOS may need to fetch Apple's speech file for it. Malay is not among Apple's languages. "Next slide" and Bible verses are understood in English only. Speech recognition makes mistakes, with names above all. For good results, use the sound from the mixer as the Mac's microphone (System Settings › Sound › Input).

**Move slides by itself** lets LAMP turn the slides of the song or passage that is live. It is off until you tick it. Verses and other songs always wait for you. Whatever you press comes first: LAMP then waits five seconds. It never moves while the screens are black or cleared.

- It needs a Mac with macOS 26 or later and an Apple chip, and listens for English. On other computers the button is not shown. It is not in the Simple layout.
- The first time, macOS asks whether LAMP may use the microphone. If you said no: **System Settings › Privacy & Security › Microphone**. If the Mac has no speech file for English yet, LAMP asks before macOS fetches it from Apple.
- Speech works best. Singing with a loud band is harder: a microphone feed from the sound desk with only the voices helps. LAMP uses the microphone chosen in **System Settings › Sound › Input**.
- Nothing leaves the Mac, and no sound or words are kept.

## AI assistants (MCP)
LAMP includes an [MCP](https://modelcontextprotocol.io) server, so assistants such as **Claude Desktop**, **Claude Code** and **Gemini CLI** can work the app while you talk to them: "find our songs about grace and put the best one live", "go to the chorus", "black out the screen", "show John 3:16-18" or "make a welcome slideshow from these announcements".

1. Open LAMP and go to **Settings › AI**. Assistants are allowed to control the screens by default (untick to block them). Tick **Let assistants add and edit songs and presentations** only if you want them to; they can never delete anything.
2. Open the section for your assistant. It shows the exact lines to paste, with this computer's paths filled in, and a **Copy** button.
3. Restart the assistant (Claude Desktop) or run the command (Claude Code). Keep LAMP open while you use it.

Assistants can search the library, read a song, list presentations and media, look up the Bible you imported, put an item live, move to the next or previous slide, a numbered slide or a named section, black or clear the screen, set the fade and lines per slide, control a live video, and add songs or text slideshows. They cannot change the service list yet. The MCP bridge runs on your Mac and sends nothing anywhere itself, though what you ask the assistant and what it reads from LAMP go to that assistant's own service. Do not use it with songs you do not want an AI service to see. The Gemini phone and web apps cannot use local MCP servers, but Gemini CLI can.

## Google Drive sync

LAMP can keep songs, presentations, Bibles, pictures and videos, fonts, shared styles and the service order the same on every laptop that signs in to the same Google account. Everything is stored in a hidden app folder in that account's Google Drive, so it does not appear in your normal files and uses your Drive storage. Each laptop keeps its own full copy and works offline.

**Where are the files?** You choose under **Settings › Account › Keep files in**:

- **A hidden app folder** (the default). Google hides it from the Drive file list, but it uses your storage. To remove it, open Google Drive on the web, then **Settings › Manage apps**, find your LAMP app, and choose **Options › Delete hidden app data**.
- **A visible folder, "LAMP Sync", in My Drive.** You can see and open it. You can move or rename it freely: LAMP follows it. If it is deleted, or a file is removed from it, LAMP says so on the Account tab and puts everything back at the next sync, with no action needed. Choose the folder type before you connect; changing it later means pressing **Disconnect** and connecting again once. Files in it have readable names, such as "Media - Easter Background.jpg"; please do not rename, move or edit the files inside.

Each laptop keeps its own full copy, so nothing is lost if the Drive copy goes.

**Signing in:** if your copy of LAMP includes a Google client (see below), press **Sign in with Google** and approve in your normal browser, where passkeys and saved logins work. If not, follow the one-off setup.

**For whoever publishes LAMP (once):** do steps 1 to 3 below, then put the client ID and secret in `google-client.json` and share that version. Everyone who downloads it can then sign in without any setup. Google treats the secret of a desktop app as non-confidential. The two Drive scopes used are not "sensitive", so Google verification should not be needed; check the OAuth consent screen after publishing.

**One-off setup (about ten minutes):**

1. Go to [console.cloud.google.com](https://console.cloud.google.com), create a project, and under **APIs & Services › Library** enable **Google Drive API**.
2. Under **OAuth consent screen**, choose **External**, fill in the app name (LAMP) and your email, and add the scopes `.../auth/drive.appdata` and `.../auth/drive.file`. Then press **Publish app**, otherwise sign-in expires after a week.
3. Under **Credentials**, create an **OAuth client ID** of type **Desktop app**. Copy the client ID and client secret.
4. In LAMP open **Settings › Account**, paste both and press **Connect**. Approve in the browser. Google warns that the app is unverified: choose **Advanced**, then **Go to LAMP**.
5. On every other laptop, paste the **same** client ID and secret and sign in with the **same** Google account.

**How it works:** several people can work at the same time. LAMP checks every two minutes. If both sides changed, it puts the changes together: new songs and services from everyone are kept, and two people can plan the same service. If two people changed the same song, the later change stays and the other version goes to Recently deleted. Nothing changes while something is live. LAMP asks which library to keep only when a laptop that already has its own songs connects for the first time. Every laptop needs version 2.8 or later. A backup is made before any library is replaced. Deleting a picture or font on one laptop does not delete it from Drive. Remote and screen settings, the PIN, and sign-in details stay on each laptop.

## Appearance and help

**Settings › General** has nine colour schemes, each with a light and a dark side, shown as previews: LAMP Classic, Milk and Honey, Cedars of Lebanon, Mount of Olives, Still Waters, Rose of Sharon, Lydia's Purple, Burning Bush and Morning Star. **Theme** there sets the app to follow your computer's dark or light mode, or to stay dark or light. Screens (the projector, confidence monitors) stay black. The phone remote is always dark. The musician phone view is dark by default and has Light mode and Dark mode in its corner button. The slide editor has the same colours. **Settings › Help** has a guided tour of the window, short step-by-step guides, quick fixes and answers to common problems.

### Accessibility

**Settings › General › Accessibility**:

- **Text and buttons:** 100, 110, 125 or 150%. On a Mac also **View › Bigger Text** (Cmd and +) and **Smaller Text** (Cmd and -); on Windows and Linux, Ctrl with + or -. At 150% on a small screen, the window scrolls sideways; the **Simple** layout has the most room.
- **Contrast:** High uses black, white and one strong colour. LAMP follows your computer's own setting unless you choose here.
- **Movement in this window:** None stops sliding and fading in LAMP's own window. The slide changes on the projector stay as you set them.
- **Do not rely on colour:** the live slide also says Live, and what is chosen has a line under it.
- **No flashing:** the metronome never flashes the edge of a screen or phone, for everybody.

**Without a mouse:** **Tab** goes to the next list or button, and the up and down arrows move in a list. **Enter** on a song or slide shows it in Preview; **Enter** again puts it live. **Shift + F10** opens its menu. **Space** is always the next slide. On a Mac, first turn on **Keyboard navigation** in System Settings › Keyboard, so that Tab reaches buttons. A screen reader (VoiceOver, Narrator) reads out what goes live.

## Troubleshooting
- **Something goes wrong during a service:** press **Panic**, at the top beside the clock. The screens go black, and music, pad, metronome and messages stop. **Back to the show** brings the slide back; start the sound again yourself. In the Simple layout there is no Panic button: use **Black**.
- **A window looks wrong or does not answer:** press Cmd+R (Ctrl+R on Windows and Linux). You come back to the same part, and the slides, lights and phones go on meanwhile. On a Mac this also works when the window has frozen. On Windows and Linux, close a frozen LAMP and open it again.

- **No GitHub Release appeared (project owner):** open `autopublish.log` in the project folder. The usual reasons are that `gh` is not installed or not signed in (`brew install gh`, then `gh auth login`), or that GitHub has newer changes (click Pull origin in GitHub Desktop).
- **AI cannot find or read a song on the web:** the computer must be online, and some sites block automated readers. Paste a link to a chord page into the chat, copy the song itself and paste that, or use **Add song**.
- **AI does not understand a request:** say it more plainly, with the name of the song: "add Amazing Grace to the service". It reads English only.
- **AI says every Gemini model is at its free limit:** what LAMP does by itself still works. Wait for the time it gives you, or until the daily reset shown in **Settings › AI › Usage and limits**.
- **AI says it could not reach Google, or the key was not accepted:** the Mac must be online (not on an offline phone network), and a VPN, proxy or firewall must not block `generativelanguage.googleapis.com`. Press **Test and list models** in **Settings › AI**: it names the problem and shows how fast Google answers. "Google is overloaded" is common on the free tier; LAMP retries and switches to a lighter model by itself, so just try again in a minute.
- **Phones cannot open the page:** see [your own network for the band](#without-a-router-your-own-network-for-the-band), and check **Settings › Connections** for a firewall warning.
- **An assistant says LAMP is not running:** open the LAMP app first, and check that **Settings › AI** is ticked.

## Updating

LAMP looks for a new version each time it starts and offers to install it. To look yourself: **LAMP › Check for Updates** in the Mac's menu bar, or **Settings › General › Updates**. Your library is kept outside the app, so it carries over.

## Your data

Songs, media, fonts and Canva keys stay on your computer, in `~/Library/Application Support/LAMP`, and are never part of this repository. LAMP keeps a daily copy of the library database (the newest seven) in `lamp-backups` in the same folder. To restore one, quit LAMP, move `lamp.db`, `lamp.db-wal` and `lamp.db-shm` aside, then copy the backup there as `lamp.db`. Pictures and videos are not included, so keep your originals. Only use songs and media that you are licensed to use.
