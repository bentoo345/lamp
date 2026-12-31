# LAMP: notes for Claude Code

LAMP (Lights, Audio, Media and Projection) is a worship presentation app (ProPresenter/OpenLP style) for macOS, Windows and Linux, with live chords on musicians' phones. The owner, Ben, is a university student who builds it with Claude; he runs it on an Apple Silicon MacBook.

**Read `HANDOFF.md` before changing anything.** It holds the current version, file map, decisions, known bugs and backlog. `docs/history/HANDOFF-archive.md` explains older decisions: search it when something looks odd.

## How to work
- British spelling in the app, the docs and replies. Balanced detail, brief reasoning, full ready-to-run commands.
- Apply all of Ben's feedback in one pass. Keep the code structure; no rewrites unless he asks.
- Plain JavaScript, no build step, few dependencies. Ask before adding one (app size matters: see HANDOFF).
- Reproduce a bug before saying it is fixed. Say plainly what you have not tested.
- Verify editor changes against the real editor (`npm run test:editor`), not a stand-in.
- **One corner menu:** the round button opens the same menu on the chords, music director, worship leader and remote pages (same names, order and icons), with the speech button for team messages beside it. It is built only in `public/corner.js`. Ben has asked for this several times: compare all four pages whenever one changes.

## Commands
| Command | What it does |
|---|---|
| `npm install` | dependencies |
| `npm test` | quick offline checks, and the server on a temporary library: run after a change to the server, sign-in or helpers |
| `npm run deckcraft` | downloads the slide editor into `public/deckcraft/` (once) |
| `npm run test:editor` | real main window + editor + server, temporary library (needs Playwright: see `test/editor.js`) |
| `LAMP_NO_AUTOPUBLISH=1 npm start` | run the app from source |

## Safety rules
- **Never publish without Ben's explicit go-ahead**: no `git push`, tags, `gh release`, `publish.command`, `mac-release.command` or `autopublish.sh`.
- `npm start` normally auto-commits, pushes and releases (`autopublish.sh`). It skips this under Claude Code, but still set `LAMP_NO_AUTOPUBLISH=1`.
- `npm start` uses Ben's **real library** (`~/Library/Application Support/LAMP`). Never edit, delete or commit it. Tests use a temporary HOME.
- The repository is public. Never commit keys, `google-client.json` with values, songs, Bible text, PowerPoints, PDFs, videos or personal details.
- Do not work around site blocks or paid restrictions (Canva Pro, song sites, YouTube). Offer a legitimate fallback.

## Finishing a change
1. Run the tests for what you touched, not everything each time (Ben, 2026-12-31): `npm test` for the server, sign-in or helpers; `LAMP_ONLY=words` or `LAMP_PART=n` with `node test/window.js` for pages; `npm run test:editor` in full now and then, and whenever the editor, fonts, themes or other delicate parts changed. A new route needs a rule in `server/shapes.js`.
2. Bump `version` in `package.json`; add `## vX.Y.Z - YYYY-MM-DD` and short plain bullets at the top of `CHANGELOG.md` (the first bullet becomes the commit summary).
3. Update `HANDOFF.md`, and `docs/GUIDE.md` if users would notice (the assistant answers from it). Keep `README.md` short.
4. Commit only when Ben asks. To release, Ben double-clicks `mac-release.command` (it may prompt for input).
