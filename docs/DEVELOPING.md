# Building and releasing LAMP

## Run from source
1. Install [Node.js](https://nodejs.org) 22 or newer.
2. Clone or download this repository.
3. Mac: double-click `start.command`. Windows: double-click `start.bat`. Or, in a terminal, run `npm install && npm start`.

`npm install` fetches `better-sqlite3`, `pdfjs-dist`, `qrcode`, `ws`, `subset-font`, the app fonts and the Tauri command-line tool. With [Rust](https://rustup.rs) installed (on macOS, also run `xcode-select --install`), `npm start` opens the desktop app; without it, LAMP opens in the browser. LAMP no longer uses Electron. If macOS will not open `start.command`, right-click it and choose **Open**.

## For developers

Start with [HANDOFF.md](../HANDOFF.md) (architecture, decisions, known issues); [CLAUDE.md](../CLAUDE.md) holds the working rules for Claude Code. `npm test` runs offline checks; `npm run test:editor` drives the real slide editor (see the top of `test/editor.js`).

**Auto-publish (project owner only):** each time LAMP starts from a Git copy on a Mac where the GitHub CLI is signed in as the owner, `autopublish.sh` runs in the background (not when `LAMP_NO_AUTOPUBLISH` is set or Claude Code started it). It commits any changes, pushes the branch and, if this version has no GitHub Release yet, tags it and creates the Release from the top `CHANGELOG.md` entry (it needs the [GitHub CLI](https://cli.github.com) signed in once: `brew install gh`, then `gh auth login`). It never pushes over newer work on GitHub and refuses to commit personal files (databases, PDFs, PowerPoints, videos, keys). `autopublish.log` in the project folder shows what the last run did. Switch it off with `touch ~/.lamp-no-autopublish`, or just the releases with `touch ~/.lamp-no-autorelease` (delete the file to switch back on).

**MCP:** `lib/mcp.js` is the assistant bridge (plain Node, no dependencies; see [AI assistants](GUIDE.md#ai-assistants-mcp)). `HANDOFF.md` lists its tools.

To release by hand (for example if auto-publish could not), double-click `publish.command`. It commits (if anything is left), tags, pushes and creates the GitHub Release, and does nothing if the version is already released. It needs the GitHub CLI signed in with `gh auth login` and write access to the repository.

## Where things are
| Folder or file | What it holds |
|---|---|
| `public/` | the pages: the main window, projector, phones and added screens |
| `server/` | the local server (`index.js`) and what each page may ask for |
| `lib/` | one job each: the library, Bible, PowerPoint, Canva, Drive, AI and so on |
| `listener/` | small Mac helpers: speech, MIDI and Apple's model |
| `scripts/` | packing the app, and fetching the slide editor |
| `start.js` | `npm start` |
| `src-tauri/` | the desktop window (Rust) |
| `test/` | the checks |
| `HANDOFF.md` | the full file map and every decision |

## Releasing (maintainer)
Raise the version in `package.json`, add its entry to `CHANGELOG.md`, then double-click `mac-release.command`. It publishes to GitHub (which builds Windows and Linux) and builds the Mac downloads on your Mac.

## One-click Google sign-in (maintainer, once)

In [Google Cloud Console](https://console.cloud.google.com): create a project, enable the Google Drive API, set up the consent screen (External, then **Publish app**), and create an OAuth client of type **Desktop app**. Add its two values as repository secrets `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (Settings, Secrets and variables, Actions). Releases built afterwards only ask people to sign in.

## Automatic updates (maintainer, once)

Run `npx tauri signer generate -w ~/.tauri/lamp.key`. Add repository secrets `TAURI_SIGNING_PRIVATE_KEY` (contents of `lamp.key`), `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` and `TAURI_UPDATER_PUBKEY` (contents of `lamp.key.pub`). Keep the key safe and never commit it: losing it stops updates for installed copies. Installed copies then offer each new release at launch (not the `.deb`).
