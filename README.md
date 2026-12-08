# Gideon

**Worship presentation for macOS: songs, slides and media on the projector, with live chords on every musician's phone.**

![version](https://img.shields.io/badge/version-0.5.5-e0a63a) ![platform](https://img.shields.io/badge/platform-macOS-555) ![built with](https://img.shields.io/badge/built%20with-Electron-47848f)

![Gideon operator window](docs/images/operator.png)

## Features

- **Songs:** a searchable library with sections, chords, transpose, Nashville numbers and SongSelect PDF import.
- **Live control:** separate Preview and Live columns, service order, fades, and Show, Black or Desktop output.
- **Phones:** musicians on the same Wi-Fi scan a QR code and follow along with chords.
- **Presentations:** import PowerPoint (editable, including embedded fonts), PDF or pictures, or bring in Canva designs.
- **Media and backgrounds:** pictures, video and looping backgrounds.

## Getting started

You need [Node.js](https://nodejs.org) 20 or newer.

**Easiest:** double-click `start.command`. The first run installs what Gideon needs.

**From Terminal:**

```bash
npm install
./fix-electron.sh
npm start
```

`npm run web` runs Gideon in a web browser without Electron (it keeps a separate song library). `npm run dist` builds an installer in `dist/`.

Allow Gideon through the firewall when macOS asks, so that phones can connect.

## Connecting Canva (optional)

Open **Presentations → Canva** and follow the one-off set-up shown there. Imported Canva pages are pictures; edit them in Canva and import again. To edit the text in Gideon instead, download the design from Canva as a PowerPoint and import that.

## Your data

Songs, media, fonts and Canva keys stay on your computer, outside this repository. Only add songs and media that you are licensed to use.

## Project documents

- [Changelog](CHANGELOG.md)
- [Roadmap](docs/ROADMAP.md)
- [Developer handoff](HANDOFF.md): architecture, decisions and known issues

## Releasing

After testing a version, double-click `publish.command` to commit and tag it, then click **Push origin** in GitHub Desktop.
