# LAMP

**Lights, Audio, Media & Presentation**

A worship presentation app for macOS: songs, slides and media on the projector, with live chords on every musician's phone.

![version](https://img.shields.io/badge/version-0.8.6-e0a63a) ![platform](https://img.shields.io/badge/platform-macOS-555) ![built with](https://img.shields.io/badge/built%20with-Electron-47848f)

**[Download the latest release](../../releases/latest)** · [Changelog](CHANGELOG.md) · [Roadmap](docs/ROADMAP.md)

![LAMP operator window](docs/images/operator.png)

## Features

- **Songs:** searchable library with sections, chords, transpose, Nashville numbers, several artists per song, and import from SongSelect PDF (experimental), OpenLP song files (.xml), text chord charts and ChordPro, from the "+ Add song" menu or by dropping files or folders on the list. Import removes copyright notes, page labels, bar lines and repeat signs, (N.C.) and directions such as (To Ch. 3), and joins split words like "Ho - ly".
- **Bible:** import your own Bible from two CSV files (books.csv and verses.csv). The Bible tab opens on the list of all books; click a book to see its chapters. The version picker and Import button sit at the top. Or search by reference or abbreviation (John 3:16, Jn 3:16-18, 1 Cor 13, Ps 23, Rom 8:28,31) or by any words. Click a verse to preview it and double-click to send it live, like everywhere else in LAMP. Shift-click selects a range, and the buttons stay greyed out until something is selected. No Bible text is included with LAMP.
- **Whole service on one page:** the order of worship runs top to bottom in the Live column, with a coloured title bar for each part (songs blue, presentations purple, media green); keep pressing Next, or Prev to go back.
- **Live control:** separate Preview and Live columns, service order, cross-fades, and Show, Black or Desktop output. A clock and the computer's battery level sit at the top.
- **Lyrics that stay put:** "Split: 2 lines" puts exactly two lines of the song on the projector (the last slide of a section may have fewer). Each line stays on one line and the whole song uses one text size. Preview and Live cards never squeeze words; a long line simply wraps.
- **Phones:** musicians on the same Wi-Fi scan a QR code and follow along with chords. No app to install.
- **Presentations:** import PowerPoint (editable, including embedded fonts), PDF or pictures, bring in Canva designs, and edit slides in the app.
- **Transitions and animation:** cross-fade, push, wipe, zoom or cut between slides, PowerPoint click animations within a slide (appear, fade, fly, wipe, zoom, blinds, chequerboard, box, circle, diamond, split, wheel, wedge, strips and more), and animated Canva slides.
- **Media and backgrounds:** pictures, video and looping backgrounds.

Lighting and audio control, and Bible verses, are not built yet. See the [roadmap](docs/ROADMAP.md).

## Search and Bibles
Song search looks at titles, artists, themes and lyrics, forgives typing mistakes and lists exact wording first. A Bible can be imported from one CSV (Book Name, Book Number, Chapter, Verse, Text) or from separate books.csv and verses.csv files.

## YouTube videos
In **Media**, press **+ Add from YouTube…** and paste a link. To search inside LAMP, create a free YouTube Data API v3 key in Google Cloud Console and save it in the same window. Preview, Live and Screens play a muted copy; the projector fills the screen, trimming the edges slightly. Videos stream through YouTube's player, so internet is needed and adverts may appear. Nothing is downloaded.

## Text style
**Aa Text** above the Preview column sets the global style (font, size, colour, alignment, position, bold, capitals, shadow) for all songs or all Bible passages. To make one song different, edit it, open the **Style** tab and tick **Use this song's own text style**. The song's background is chosen on the same tab. Text that would not fit is shrunk automatically, and very long Bible verses are split over several slides.

## Requirements

- A Mac. LAMP is developed on Apple Silicon; Intel Macs, Windows and Linux are untested.
- [Node.js](https://nodejs.org) 20 or newer (the LTS installer is fine).
- An internet connection for the first start, to download dependencies.

## Install and run

1. Open the [latest release](../../releases/latest), download **Source code (zip)** and unzip it. (Or run `git clone https://github.com/bentoo345/lamp.git`.)
2. Install Node.js if you do not have it.
3. Double-click `start.command`. The first start takes a few minutes.

**macOS may block `start.command`** because it was downloaded. Open **System Settings → Privacy & Security**, click **Open Anyway**, then double-click it again.

To use Terminal instead, run this inside the LAMP folder:

```bash
npm install
./fix-electron.sh
npm start
```

Allow incoming connections when macOS asks, so that phones can connect.

### Dependencies

`npm install` fetches everything: Electron (the app window), better-sqlite3 (song library), pdfjs-dist (PDF import), qrcode and ws (phone connection), and electron-builder (installers).

### Other ways to run

- `npm run web` runs LAMP in a web browser without Electron. It keeps a separate library, and the output window and Desktop mode need the app.
- `npm run dist` builds an installer into `dist/` (untested).

## Using LAMP

1. **Add songs.** In **Songs**, press **+ New song** or **Import…**.
2. **Build the service.** Press **+** on a song, or right-click an item and add it to the service.
3. **Open the screen.** Connect the projector as a second display (not mirrored), then press **Open** under Main screen.
4. **Present.** Click to preview, double-click to send live.
5. **Connect musicians.** Press **QR code** and have them scan it on the same Wi-Fi.

| Key | Action |
| --- | --- |
| → , Page Down or Space | Next slide |
| ← or Page Up | Previous slide |
| Enter | Send the preview live |
| B | Black screen on or off |
| Cmd + R | Reload the window |
| Esc | Leave full screen |

**Presentations** imports PowerPoint, PDF or picture files. **Backgrounds** holds backgrounds, mainly for songs. **Media** holds videos and photos. MP4 (H.264) is the safest video format.

### Running a service

Add songs, presentations and media with **+**, then arrange them in the **Service** tab. With **Whole service** on (above the Live column), every item is listed in order. Press **Next** (or the right arrow or space) to start and keep going: it plays any animation clicks, then the next slide, then the next item. **Prev** (left arrow) steps back the same way. Click any slide to jump to it.

**Fade** is the time, in seconds, to cross-fade to whatever comes next, including Black. 0 cuts.

**Remove or delete:** a cross (×) only takes an item out of the service. The bin icon deletes it.

### Transitions and animation

Edit a presentation and choose **Transition** at the top for every slide, or under a single slide. **Standard** is a cross-fade over the Fade time. When Fade is above 0 it also sets the length of the other transitions. PowerPoint slide transitions are matched to the nearest LAMP one on import.

PowerPoint entrance and exit animations are imported too: appear, fade, fly in, float, wipe and zoom (others become a fade). Each **Next** plays one click. Emphasis effects and motion paths are not played. Re-import decks added before v0.7.1.

**Points one by one:** tick **Points on click** under a slide. Each **Next** then brings in one more line. On a designed slide with several text boxes, the top box is treated as the title and stays.

### Importing songs

Use **+ Add song** on the Songs tab, then **Import from files** (pick as many as you like) or **Import a folder**. You can also drop files or a whole folder onto the song list.

- **SongSelect PDFs** (letter or Nashville number charts), **OpenLP song files** (`.xml`, the OpenLyrics format), text chord charts and ChordPro can be mixed in one import.
- **OpenLP:** title, alternate title, authors, CCLI number, key, themes, tempo, chords and the slide breaks are kept, and the verse order is followed. If a file has no key, one is worked out from its chords.
- **Many files at once:** LAMP shows how many songs it found, combines files that are the same song (matched by CCLI number or title, for example a PDF and an OpenLP file) and skips songs already in your library, then asks you to confirm. Files it cannot read are listed.
- **Clean-up:** copyright footers, page labels, bar lines, repeat signs, "(N.C.)" and directions such as "(To Chorus)" are dropped. Number charts are converted to letters in the song's key, so transposing works and phones can still show numbers.
- **One file** opens in the editor and is saved only if you press **Save**.

### Canva (optional)

Open **Presentations → Canva** and follow the one-off set-up shown there. Each design can be imported three ways:

- **Still slides:** one picture per page.
- **Animated slides:** one short video per page. The slide waits on its first frame until you press **Next** (untick **Play on click** to play straight away). Tick **Loop** to repeat one. Exporting takes a while for long designs.
- **One video:** the whole design, added to Media.

Imported Canva pages are pictures or video; to edit the text in LAMP, download the design from Canva as a PowerPoint and import that.

## Updating

Download the newest release, unzip it and double-click `start.command`. Your library is kept outside the app folder, so it carries over.

## Your data

Songs, media, fonts and Canva keys stay on your computer, in `~/Library/Application Support/LAMP`, and are never part of this repository. Data from the app's earlier name, Gideon, is copied across on first start. Only use songs and media that you are licensed to use.

## For developers

[HANDOFF.md](HANDOFF.md) describes the architecture, decisions and known issues. `npm test` runs quick checks of the importers (no extra installs).

To release a tested version, double-click `publish.command`. It commits, tags, pushes and creates the GitHub Release. It needs the [GitHub CLI](https://cli.github.com), signed in once with `gh auth login`, and write access to the repository.
