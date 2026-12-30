# LAMP handover (source of truth)

**Current version: v3.0.0** (2026-12-30, released; security). The release before it: v2.16.0 (it holds everything of v2.15.0 to v2.15.3, which had no release of their own); before it v2.14.1. v2.8.2 has no Windows download (see Status). Repository: github.com/bentoo345/lamp (local: `~/Downloads/LAMP_Project/lamp`). The name is LAMP everywhere.

## What it is
Songs, Bible, presentations, media and backgrounds on a projector and extra screens; chords and remote control on phones. Long-term vision: one hub, later with sound and lighting. Desktop shell is **Tauri** (Rust, `src-tauri/`), which starts a bundled Node running the local server; the windows are web pages in the system web view (WebKit on Mac). Without Rust, `npm start` opens the browser version (library then in `~/lamp.db`).

## Ben's standing wishes
- Importing is a key feature: a PowerPoint should look as its author made it and stay editable inside LAMP.
- Few steps, intuitive, PowerPoint-like. The editor opens straight from Edit; no third-party name in the app (credits stay in README and THIRD-PARTY.md).
- Text size: global style unless a song has its own; "Split: n lines" caps size; don't shrink more than needed (`SONG_FLOOR` in chords.js). Confidence screen and phone slide behaviour is "perfect": keep it.
- Bible slides show the whole selected range on every slide.
- "Release immediately" was his habit. With Claude Code, he tries the change from source first, then releases.

- **Do not overwhelm people** (v2.9): few features on screen at once, and the 10 usability heuristics as the test for every new one. Put a new thing where people already look (⋯, an existing card), hidden until it is useful. The Simple layout (v2.10.2) is for somebody who has never used LAMP: do not add buttons to it.
- **Installer and app together under 500 MB**, and light on CPU, GPU and memory, to leave room for his own AI later.

- **Licence: GPL-3.0-only from v2.9.0** (Ben's decision, 2026-12-28); up to v2.8.2 it was MIT. Before adding a dependency, check that its licence allows this (MIT, BSD, ISC, Apache-2.0, MPL-2.0 and OFL fonts do). `prepare.js` puts `LICENSE` and `THIRD-PARTY.md` in the app. The licences of the 186 Rust parts used only on other systems than the Mac were not checked, as they are not on Ben's Mac.

- **The assistant (v2.11.0).** Ben found Gemini and the local model too unreliable, so LAMP reads requests itself. The order is: `commands.js` (text to a list of commands; no page, no server, tested in Node) → `assistant-do.js` (`Doer.run`: does each one and returns a line that says what really happened, with buttons and one Undo) → `helpdesk.js` and `themes.js`. Only the parts that were not understood (`left`) go to a model.
  - A command must be clear or it is not done: a question ("how do I…") never acts, a name that fits several songs gives buttons, and nothing is ever deleted from the library.
  - Gemini has one tool for all of this, `lamp_command`, which takes the same plain sentences. `Doer.seen(c)` = the congregation would see it; those need the tick in Settings.
  - Apple's model (`localllm.plan`) gets a fixed list of actions and may only name things that were in the message (`planned`). In tests it still added actions that nobody asked for, so each is a button. It got questions about LAMP wrong even with the right part of the guide, so `gemini.help` shows that part of README.md instead: **what is written in README is what the assistant answers**.
  - **Ben's aim (2026-12-29): no Gemini key and no Apple model needed; the assistant runs by itself on every computer.** So improve `commands.js` first, and never make a feature depend on a model. When he sends a sentence that failed, add it to `test/smoke.js`.
  - `commands.js` reads twice (v2.11.1): `clause` for clear requests, then `loose`, which starts from the library's titles found in the sentence. `loose` changes the service at once (Undo), and gives `{ do: 'maybe', options }` (buttons) for what people would see or hear. `which` takes the service and the day out of a sentence and puts `{ do: 'service' }` before the rest; `day` reads dates (day before month). `fixVerb` and `fixThing` correct command words, never names.
  - `DO.service` opens or makes the service, and the rest of the message goes there. If it must ask first, it returns `hold`, and the rest waits for the button.
  - It reads English only. Its replies are in English too; Settings, the filter and the themes window are translated.
  - A new command: a rule in `commands.js`, a function in `DO`, a sentence in `test/smoke.js`.
- **Next, v2.11.2: AI presenter on the Mac** (Ben agreed, 2026-12-29). It listens and suggests the Bible passage or slide; going live by itself only if turned on, and the operator's click always wins. Apple's `SpeechAnalyzer` (macOS 26 and later) worked in a trial with computer voices on Ben's Mac: English and French, first words after 0.04 to 0.21 s, helper program 94 KB. It needs `NSMicrophoneUsageDescription`. Singing was not tried. Windows and Linux later (Vosk's small English model is 40 MB, Apache-2.0).

- **Several languages per song (v2.9.2):** `songs.langs` holds all of them as `{ on, last, t: { ms: [[section, words], …] } }`; the one on the slides is also in `body` as `{tr: …}` lines, and `body` counts if they differ. In the editor they live on each section (`s.tr`). `db.save` without `langs` leaves them alone. A row without `langs` came from a song that never had any or from an older LAMP, so `merge.core` keeps this side's.

- **Which language is shown (v2.10):** `Chords.plan(song, order, sel)` makes the words of a live song, on the server (`inOrder`) and in the window (`inPlan`) alike. `sel` is '' (as set in the song), 'orig', 'zh' (that language alone), or first + second: 'orig+zh', 'zh+orig', 'zh+ms'. `langPair` also reads '1:zh' and '2:zh', which the first 2.10 test copy wrote. A service item keeps it as `lang`; the song's own setting is `langs.on` + `langs.show` ('' | 'one' | 'zh+orig'; made by `setPair`). In a live body, `{only}` at the top puts the `{tr:}` words first, `{swap}` also puts the original under them, and `{tr2:}` is a second translation. Screens with chords on always get the original.
- **Backgrounds (v2.10):** one rule, `Chords.bgOf`, used by the server (`baseBg`) and the window (`bgPlan`): this part of the service, the song's own, its heading, the service, the tab's default. Settings: `bg` (songs), `bibleBg` (true = as songs, false = none, or a media id), `presBg`, and `ownBg` = a song's own. `ownBg` is a new name on purpose: `songBg` holds choices from before v2.8.2 and is left unused. The API still calls it `songBg`. Presentations never take a service's background.
- **Layouts (v2.10.2; called Views before, and still `View`, `views.js` and `data-view` in the code).** Simple: `guide()` writes the one line that says what to do, a click in a list is live (`look`), `localStorage.gfull` is the layout that All of LAMP goes back to, and `Tour.simple` is its tutorial. `step(±1)` says what comes before or after (also used for the words on Prev and Next). The library's size: `--vlib`, `--vleft`, `localStorage.gvsz`.
- **A background on one slide (v2.10.2):** `Chords.slideBg` goes back from a slide to the last one with a mark. Marks are in the setting `slideBg` = `{ song: { 'Chorus|0|2': media } }` (section, which time round, line), so they hold when songs are split differently; they come before every other choice in `bgOf`'s order. On the first slide it is stored as the song's own instead (or this part of the service, if that has one). Choosing a background for the whole song clears the marks, unless `keep` is sent. Presentations store it in each slide's `bg`; one with a `deck` is refused, because a change outside the editor throws the .pptx away. The dragging is in `slide-bg.js`, with the pointer.
- **No SongSelect button (v2.10.3).** Ben wants one only if LAMP can fetch songs itself. CCLI's own connection is for approved partners, so he would have to apply to CCLI first. Files downloaded from SongSelect can still be imported. He does not want LAMP to look in folders by itself.
- **Dragging (v2.10.3):** every drag goes through `grab` in `live.js` (mouse after 6 px; finger after 350 ms, so lists still scroll). `drag.js` says what can be dragged into a service (`FROM`) and where it lands (`aim`). Do not cancel a drag on the window's `blur`: the slide editor takes the focus while it loads. The page after a drag (`back`) runs on a timer, because `grab` swallows the click that follows.
- **Whole service in FreeShow and Churchfront (v2.10.3):** `renderLive` draws the same `flow` as LAMP's own layout; `View.inService` keeps it on view while something from the library is live. `itemX(s)` = an item of the service as it will be shown.
- **Change the words (v2.10.3):** `simple-edit.js` shows `Chords.bare(text)`; `Chords.reword(old, words)` puts the chords back over the words they belonged to. Second-language lines and lines with chords only stay.
- **Desktop (v2.10.2):** a full-screen window on a Mac has a Space of its own, which stays black when the window is hidden. `setDesktop` in `main.rs` leaves full screen, waits for the animation, then hides; Show does the opposite.
- **Views (v2.10):** `views.js` moves five parts (`#rail`, `#v_serv`, `#v_bg`, `.bar`, the main screen's tile) to other places and back, by comments left as marks; `views.css` does the rest with grid areas under `html[data-view]`. Kept in `localStorage.gview`. FreeShow and Churchfront: Preview and Live take turns in one place (`data-mid`), and `card()` draws each slide as a picture; their rows need `grid-auto-rows:max-content`, or WebKit squeezes them and slides overlap. Churchfront: `data-left` = service or library. OpenLP: `#v_bg` is always open on the right, so its tab is hidden; closed panels are in `localStorage.gshut`. A new button in one of the columns must be looked at in all four views; `test/window.js` part 5 checks that nothing is cut off or overlaps.
- **Slide lists take no colour from a text style (v2.10.1):** `fitCards` leaves `color` out for `.ly` cards, because a style's white words vanish on a light card. Pictures (`.mon`) keep it.
- **Song editor (v2.10.1):** Ben found it messy. What is not needed for every song is folded: `panel('l' | 'c' | 'add', open)`. Language opens by itself when the song has a second language; Chords stays as last left (`localStorage.gedc`).
- **A screen in its own language (v2.10):** a screen has `lang`; the server adds `song.alt = { zh: body }` for the languages that screens ask for (`otherWords`). The table is `who()` in `screens-ui.js`.

## Security (v3.0.0)
The report with every finding and fix is `docs/security/AUDIT-3.0.md`. Rules for new work:
- **A new route that changes something needs a rule in `server/shapes.js`**; `test/security.js` fails without one. Routes that ask another company for something need a limit in `OUT` in `server/guard.js`.
- Phones are strangers until their PIN is right. A route is for the operator only unless it says otherwise.
- **No `onclick="…"` in HTML**: the page rules block it. Use `data-shut`, `data-press` or a listener. A script inside a page is allowed by its fingerprint, worked out when the page is sent.
- Text from the library goes through `E()` (or `N()` for numbers) before it becomes HTML.
- Keys and PINs live in `lamp-keys.json` beside the library, never in the database, a backup or Google Drive (`SECRET` in `db.js`). They are moved there once, when an older library is opened.
- A library from Google Drive is not trusted: `importLib` takes known tables, settings and rows only. A new shared setting must be added to `SHARED`.
- Zod was not added: `shapes.js` does the same without a dependency.

## MD mode (v2.12.0)
The music director's panel is `public/md.js`, on the musicians' page (`/stage.html#md`), so the MD keeps their own chart. Requests go to `POST /api/remote` with `as: 'md'` and the MD's own PIN (settings `remote`: `md`, `mdPin`); `server/md.js` holds everything an MD may ask, and nothing else is reachable with that PIN.
- **Cues:** `live.cue(tok, now)`. A cue for later is put into the order straight away and remembered in `state.cued` with the order before it, so another cue replaces it and the same one takes it back. It clears when the section changes or the order is changed at the computer.
- **Called chords:** `state.call = {key, list, row, was}`, letters in `key`; each device writes them its own way (`Screens.callHtml`). They end with Back to the chart, a new item, a section sent at once, or MD mode off.
- **Large chords or chords in the chart (v2.12.3):** a chord chosen first (chip, or tapped in the MD's own chart) → `state.swaps` = `[{sec, from, to, at}]`; nothing chosen → `state.call`. So the MD never picks a mode. Large chords are for free moments and end when another section starts (`partAt` in `go`), except while following a keyboard. Swaps last as long as the song is live and are never saved. `Chords.swap` puts them into the slides with the mark `\u0002`, `Chords.html` gives them the class `nw`; `at` counts chords from the start of the section (`chordsIn`).
- **One thing at a time (v2.12.1):** Ben found the first MD view rough, with too many buttons. Three tabs (Sections, Chords, Service), and since v2.12.3 four fixed messages (`QUICK`, the same list in `md.js` on both sides) and the voice button, always in the same place. No ⋯ page: the rest is in the corner menu. The key follows the live song. The MD is usually a keyboardist, guitarist or bassist with full hands, often with no in-ears or talkback.
- **Phone or iPad (v2.12.3):** under 600 px wide or 500 px high the panel fills the screen without a chart; Ben sees the phone as the MD's second device.
- **After this** tells the band by itself: `#cued` in `stage.html` until it begins, and six seconds on confidence screens.
- **Metronome:** phones cannot start or stop it any more; `MD.signed()` devices do, through `/api/remote`.
- **Defaults (v2.12.4):** After this, and Only this one; Now goes back to After this once used. Ben found changes hard to make while playing. What must never scroll away is in `#mda` (`#mdn` = After this, Now, Next); while a chord is picked or the metronome is open on a small phone, the voice button gives way (`.busy`). Check at 375 × 553, an iPhone in Safari.
- **Tempo (v2.12.4):** `MD.metro` in `server/md.js` → `live.go({ metro })`; `give` lets a song without a tempo have one until the next song. The ring is `#dial`.
- **Chord sheet on phones (v2.12.4):** `fit()` in `stage.html` never goes under 20 px on a phone (times A−/A+); `wrapWords` keeps a word and its chords together, and rows without chords lose the empty chord line. Tablets still shrink a song to fit.
- **Corner button (v2.12.3):** `public/corner.js` holds everything that was a floating button on the musicians' page, and since v2.12.4 is on the remote too. Add new things there, not as another button. The spring is a CSS `linear()` easing (`--spr`).
- **Do not** use the class `cd` on the phone page: the countdown clock writes into it.
- **Connections:** `window.Join` in `public/phones.js` draws one role's code at a time; Ben wants the three names and hardly any words. The address comes from `nwDraw` (`public/main/settings.js`).

## MD voice (v2.12.3, Mac)
- **Two recognisers (v2.12.4):** in `hold` mode `SpeechTranscriber` and `DictationTranscriber` (short form, only if its English is already on the Mac) hear the same sound. `best()` weighs every way either heard it. 0.3 s of silence goes in first: without it single words were often lost. Never add silence after, `finalize` then may never return. With three computer voices and 30 short phrases: 85 of 90 right, the other 5 do nothing.
`server/voice.js`: `understand(text, at)` (words → one command or null; tested in `test/smoke.js`) and the button (`talk`). A second copy of `lamp-listen` runs in `hold` mode: the microphone is open while an MD's page is connected, and sound only passes between `{"open":true}` and `{"open":false}`, with 0.4 s from before the press.
- **The MD's own microphone (v2.13):** browsers give a page the microphone only on a secure address, so `server/secure.js` opens an https port (8443 up) while voice commands are ticked, with a certificate made once by the Mac's `openssl` and kept beside the library (`lamp-secure.key`, never published). `public/ear.js` turns the sound into 16 kHz pieces; the listener runs with `far` and leaves the Mac's microphone closed. Safari refuses a WebSocket behind such a certificate, so `public/line.js` uses an event stream and ordinary requests there. The MD's page on both addresses is the same file.
- **Phone and tablet app: put off (2026-12-29).** Ben asked for one, but has no room for Xcode and wants no Android tools on the Mac; then asked for a way without an app. An app would still give: finding LAMP by itself (Bonjour `_lamp._tcp`, tried with `dns-sd -R` and it works) and no certificate warning.
- Otherwise the microphone is the computer's.
- **Misheard words (v2.13.1):** `guess()` in `server/voice.js` compares how words sound with the phrases in `KNOWN`, only when nothing was understood as heard, and never leads to a song. `understand()` gives `which` ("change this chord") and `this` (a new chord for the one chosen on the MD's page, sent as `pick` with `talk`). Ben hopes the local AI (3.0) will replace this list.
- **Which chord (v2.13.1):** `find()` in `server/md.js` gives each place of a chord in the section; `done()` in `server/voice.js` changes one only when it is alone or was named (`nth`, `word`, `all`), otherwise it keeps `choose` for 20 seconds and the page shows numbers (`want` in `md.js`). Ben: chords must never change by accident.
- **The remote (v2.13.1):** Ben found two columns with tabs too busy. Words run from top to bottom at every size; `Corner.side()` is the row to the left of the round button (what can be shown), `Corner.items()` the menu upwards; each opens as a card (`Corner.sheet`). `list`, `item`, `medialist`, `medialive` in `server/remote.js`.
- **Speed (v2.14.1):** measured with 400 songs and 14 items. The remote polled the state every 1.5 s; it now listens on `Line('remote')` (server: `ws.remote`, not counted as a musician's phone) and fetches with its PIN when told, with a poll every 6 s as a fallback. Metronomes on pages sleep between beats (`Screens.onBeat`) instead of drawing every frame, the MD's swinging arm is its own layer, and corner cards have no `backdrop-filter`: MD page 14.5% → 2.2% CPU. A click in the song list used to run `load()` (the whole list from the server) just to move the highlight, and a list redrawn between two clicks lost the double-click: `markSongs`, and the same in the presentations and media lists, now move only the class. The whole-service grid replaces only the items that changed (`setList` in core.js). The loading window still waits 4 s on purpose (main.rs `SPLASH`).
- **What is visible on a phone:** `corner.js` sets `--vh` (visible height) and `--kb` (keyboard) from `visualViewport`. Use these, not `100vh`, for anything fixed: on an iPhone `100vh` counts what is behind Safari's bars.
- **MD's microphone:** the first press of the voice button opens the 'ear' page while `st.mic` is set and this page cannot listen; `lmdm = 'pc'` in localStorage remembers the computer's microphone. The corner menu still has it.
- **Rehearsal (v2.14):** kept in the service's own item: `order` (as before), `swaps: { key, l }`, `bpm`, `band`, and `bandIn: { 'Verse 1': 'Keys only' }` for parts (`notes` in the state and on the phones). `plan`/`keep` in `server/md.js`; `itemOf`, `mine`, `keptSwaps` in `live.js`; `go()` puts them back, transposed (`Chords.moved`) when the song has another key by then. `keep` writes the service and sends the main window `{type:'kept'}`: `Services.kept` patches the page's own copy, which would otherwise write the old items back. `state.kept` = nothing new to keep, so *Keep…* and the line over Live hide. The card is `#mkp` in `public/md.js`; it starts from the planned order, never by itself from what was just played, because rehearsals repeat sections. The private `note` stays private; `band` is the one musicians see (`#bn`). Ben wants this uncluttered: one entry in the round button, nothing on the playing screens.
- **Key and text size (v2.13.1):** `#ctl` in `stage.html` is a card opened by `Corner.sheet()`, the same one on the MD's page. In the preview in Settings it stands under the words. **Still open: which microphones Ben's team has on stage, and whether the MD sings into one.**
- The MD's page talks over the WebSocket (`md` with the PIN, then `talk`), so that down and up arrive in order. Answers (`voice`) go only to signed-in devices.
- Apple's settled result after the button is let go is often worse than the words just before ("Go to verse 2." → ". to."), so those count and the settled one is a second opinion (`alt`). Short phrases only appear once the button is let go.
- Trial with the real listener and a computer voice, twice: chorus again, go to verse two, six minor, change four to six minor and slow down right both times, 0.27 to 0.31 s after letting go; "tag it" was mostly not heard at all ("go to the tag" was not tried). **Not tried: a person's voice, a band, any real microphone.**
- A sentence that failed: add the mishearing to the list at the top of `understand`, and a line in `test/smoke.js`.
- Later: the phone's own microphone would need `https` or an app.

## Live subtitles and the presenter (v2.15.1)
- **v2.15.2, two buttons:** `follow` and `subs` in `listen.js` (`want()`); the microphone is open while either is on. Default is to move by itself (`glism` in localStorage).
- **"Next slide" now and then:** the settled words are often fewer than the first guess, and `from` in `follow.js` then pointed past the end. It is now cut back in `hear`. A request in mid-sentence waits for a pause of 0.8 s. It runs `next()`/`prev()`, so animation clicks count.
- **Talks:** `about()` in `follow.js`: a line of the slide (2 or more words that matter), or 2 to 3 words that few other slides have; more is needed to skip ahead, and it never goes back by itself. The old rule (the end of this slide was read, so go on) is for songs and passages only.
- **Pictures:** `lamp-listen read <files>` (Apple's Vision) through `GET /api/listen/read?pres=`; kept by file name in the setting `seen` (the last 1500).
- **References:** `places`, `both`, `written` in `commands.js`; `CHAP` = chapters in each book.
- **Smaller app:** `scripts/prepare.js` packs the editor's .wasm with Brotli (`decktheme.pack`), `server/pages.js` opens it as it is sent. Packed files 204 → 144 MB: Node 104, editor 18, node_modules 19.
- `server/subs.js`: takes the words from `listen.js` and sends `{type:'sub', l:[settled, settled, so far]}` to added screens (`/?screen` in the socket's address). Nothing while a song is live (unless Clear), gone 6 s after the last word. `subs` in `listen.js` is on only while listening and starts off every time.
- `subs` in a screen's settings (`screens.js`): ticked by default for lower and upper thirds, the same in both layouts. `subs()` in `screen.html` draws two lines, in the place of the words on a third, along the bottom elsewhere. The main screen (`output.html`) has none.
- Languages: `listen en langs`; the choice is `glisl` in localStorage. No Malay, Indonesian or Vietnamese at Apple. Verse names and "next slide" are understood in English only.
- Presenter: `asks` and `place` in `follow.js`. "On the next slide we see" does nothing; "the next slide" without "please" or "go to" is only suggested. A verse of the live passage is found by its small number, so without verse numbers it is suggested as a passage of its own.

## AI control (v2.15.3)
- Ben's name for the presenter; the ids are still `lis…`. **`public/spoken.js`** (page and Node) understands requests for songs: `wish(text, list, bare)` → what to do, the song, how sure. Titles are compared by sound. `bare` is the MD's button, where a title alone counts. "take", "have", "open" only suggest. Nothing is acted on while the live song's own words are being sung. Tests: `test/smoke.js`, `test/window.js`.
- **MD's button:** `song()` in `server/voice.js`; a whole title goes before the section and chord rules, except titles such as "The Bridge". Sure → live at once. Undo is `live.before()`, because `snap()` only puts back changes inside the same item.
- **The freeze (reproduced):** each slide change gave a new `cur`, so every one started another reading of all pictures: 6 readers, the server stuck for 9 s. Now one reader at a time, at low priority, and `GET /api/listen/read` answers at once with `{ l, left }`. `renderPdf` keeps a PDF's own words per slide (`words`), without a recogniser.
- **Talks in other words:** `ahead()` in `localllm.js` asks Apple's model twice with the slides swapped; both must agree. 28 made-up cases: 27 right, 1 wrong. So one yes only suggests, a second one moves.
- **Write with AI:** `public/slide-writer.js` (window `awd`, designs) and `slides()` in `localllm.js`. No `shape` for Apple's model here: with one it gave up on a page of notes. Presenton was left out (Ben).
- **Recogniser trial** (six computer voices, en-SG and en-GB): 29 of 30 each; with noise 26 of 30, muffled 22 of 30. Misses did nothing or were suggestions.
- **Speech trial for Windows and Linux (2026-12-30, on Ben's Mac, nothing added to LAMP):** sherpa-onnx 2.0.4 with `sherpa-onnx-streaming-zipformer-en-2023-06-26` int8 (both Apache-2.0), titles given as hotwords (score 2.5). New phrases, 36 requests each, right: clear 32 (Mac's recogniser 30), noisy 18 (27), muffled 17 (24); never a wrong song. Download 57 + 9 MB (Windows) or 12 MB (Linux), about 100 MB on disk, 230 MB of memory, one thread enough. It writes no punctuation and hears "add" as "and/at/as", "eh" as "a". Not tried: Windows, Linux, a microphone, real people. See v2.16 for the stronger model.

## Listening on Windows, Linux and older Macs (v2.16.0)
- **Ben's wish:** no other application to install, LAMP small (600 MB at the very most), and bigger AI only as an optional download inside LAMP.
- **`packs.js`**: the list of files (address, size, fingerprint), download with resume, unpacking, removal. Folder `lamp-extras` next to the library. npm for the engine (each system its own), Hugging Face at a fixed revision for the models. A new version: change the revision, sizes and fingerprints together, and raise `ver`.
- **`hear.js`**: the recogniser, a process of its own (LAMP's packed Node). Same lines in and out as `listen.swift`. Small: word list from song titles (`expect`), so it reopens now and then between sentences. Best: no word list needed.
- **Sound:** `server/mic.js`. Linux: `parec`, then `arecord`; otherwise the main window's microphone (`public/mic.js`), which sends 16 kHz sound over its own connection. The window says `{type:'main'}` when it connects.
- `listen.js` `ears()` chooses: the Mac's own first. `LAMP_EARS=pack` uses the added ones on any Mac, for trying.
- **Trial** (36 requests each: clear / noisy / muffled): Small 32 / 16 / 16, Mac's own 30 / 27 / 24, Best 34 / 29 / 27. Never a wrong song. Best needs about 1.2 GB of memory and under a third of the speed of Ben's Mac with two threads. A noise remover (GTCRN) made all of them worse, so there is none.
- Reading pictures (old PDFs, photos) and the writing AI still need a Mac, or Gemini for writing. A language model for Windows and Linux (llama.cpp with a 0.8B model, about 530 MB) could be a third entry in `packs.js`.
- **Never tried: Windows or Linux itself**, their permission question for the microphone, an older Mac, Intel. Tried on Ben's Mac with a voice clip in place of the microphone, through the real window, server and recogniser.

## MIDI (v2.12.1, Mac)
`listener/midi.swift` (CoreMIDI, macOS 11 or later, about 80 KB) → `midi.js` (starts it, starts it again if it stops) → `server/midi.js` (learnt pads, actions, chord finder) → `public/midi-ui.js` (Settings › Hotkeys). WebKit has no Web MIDI, hence the helper; `scripts/prepare.js` builds it into `src-tauri/payload/lamp-midi`. It also makes a MIDI input called LAMP for Ableton Live. `LAMP_MIDI` is a stand-in for tests. Settings `midi`: `{on, map}`, ids like `n36/10` (note 36, channel 10), `c80/1`, `p5/1`.
- **Following a keyboard:** `state.follow`; ends whenever the called chords end, so a new song never starts with it on. A chord is read 70 ms after the last key; the sustain pedal does not count; two notes are not enough.
- Windows and Linux have no helper yet, so the box is hidden there.

## Listening (v2.11.2)
- `listener/listen.swift`: a 130 KB program, Apple's SpeechAnalyzer, macOS 26+. One JSON object a line (words so far, settled words, loudness, errors). Built by `scripts/prepare.js` into `payload/lamp-listen`; without swiftc or on another system LAMP is packed without it and the button stays hidden. It ends when its input closes. `listen en file x.aiff` reads a sound file, for tests.
- `listen.js` starts and stops it (`/api/listen`, refused to MCP assistants) and passes the words to the main window (`heard`). `LAMP_LISTENER` puts a stand-in in its place (`test/window.js`).
- `public/follow.js` (no window, tested in `test/smoke.js`): lays the words heard beside the words of the slides. `moved()` after every slide change, so that only new words decide. `sure` is what may move by itself.
- `public/listen-ui.js`: the button, the strip `#lisb`, and the rules: suggest first; by itself only inside a live song or Bible passage, if ticked, never while Black or Clear, and five seconds after the operator's own press. Simple has no strip, so listening stops there.
- Microphone permission text: `src-tauri/Info.plist`. From source, macOS asks on behalf of the terminal that started LAMP.
- Later: Windows and Linux (another recogniser), other languages (the matcher already splits Chinese and Japanese).
- Found while testing: `save()` in `service.js` ran before `start()` had read the open service (`views.js` calls `Services.dock()` at once), and made an extra service called "Service". It now waits for `ready`. `node test/window.js` runs eight browsers: if macOS is busy, checks time out; run its parts in turn (`LAMP_PART=1` to `8`) before believing a failure.
- The song key: `readKey` in `song-editor.js` fills it from the chords until someone chooses one (`keyAuto`).

## File map
| File | Role |
|---|---|
| `server.js` | opens the library, joins the parts in `server/`, listens; who counts as the operator |
| `public/main/views.js`, `views.css` | the other layouts of the main window |
| `public/main/slide-bg.js`, `drag.js` | a background dragged onto a slide; anything dragged into the service |
| `public/main/simple-edit.js` | Simple: change the words of a song |
| `server/live.js` | what is live: `state`, `go` (the only function that changes it), backgrounds, song order, countdown, messages |
| `server/api.js`, `routes-library.js`, `routes-service.js`, `routes-connect.js` | `/api/*`: each routes file is a table `'METHOD /path': q => answer`; the rules are at the top of `api.js` |
| `server/md.js`, `voice.js`, `midi.js` | what the music director may ask; the MD's voice; MIDI |
| `server/secure.js`, `public/line.js`, `public/ear.js` | the secure address, the open line there, and the MD's own microphone |
| `public/md.js`, `corner.js`, `midi-ui.js` | the MD's page; the corner menu of the musicians' page; MIDI in Settings |
| `server/files.js`, `pages.js`, `remote.js` | media and PowerPoint files; everything that is not `/api/`; the phone remote and its PIN |
| `db.js` | SQLite library (songs, presentations, media, Bibles, settings, services, song history, Recently deleted); daily backups |
| `merge.js` | puts two changed libraries together, against the copy both started from |
| `public/service.js` | saved services, song order, countdown and speaker's timer, Recently deleted, song history (`window.Services`) |
| `public/music.js`, `spotify.js` | the Music tab and its player (`window.Music`); commands for the Spotify app on a Mac |
| `public/operator.html` | the main window's page: only its HTML and the list of files it loads |
| `public/main/*.js` | the main window's code, by part: `core` (helpers, state, cards), `songs`, `live` (open service, Preview, Live, Screens preview), `settings` (and hotkeys, network), `song-editor` (and import, transpose), `library` (columns, text styles, multi-select, Media, Backgrounds), `slides` (presentations, Canva), `bible`, `start` |
| `public/main/base.css`, `window.css` | the main window's styles (`type.css` loads between them; the order matters). Grep for names before adding a variable or class |
| `public/output.html`, `screen.html`, `screens.js`, `screens-ui.js` | projector and extra screens |
| `public/stage.html`, `remote.html`, `phones.js` | musicians' view, phone remote, messages |
| `public/chords.js` | shared: chords, slides, slide drawing (`picture`: the one function that draws a designed, picture or video slide for the projector, Screens, Live, added screens and phones; `richBox` inside it), animation playback (`build`), transitions |
| `public/theme.js` | light/dark and colour schemes (`LOOKS`; add a line to add a scheme) |
| `public/general.js` | Settings › General (language, clock, metronome sound, updates) and the own Wi-Fi card |
| `public/tour.js` | Settings › Help: the guided tour and the step-by-step guides |
| `decktheme.js` | the slide editor in LAMP's colours (see The slide editor) |
| `public/i18n.js`, `public/lang/*.json` | other languages: see below |
| `net.js` | addresses, internet check, the Mac's own Wi-Fi |
| `public/deckhost.js` | the slide editor window (hosts DeckCraft in an iframe) |
| `scripts/deckcraft.js` | downloads DeckCraft 0.21.0 (checksum verified) into `public/deckcraft/` |
| `pptx.js` / `deckmake.js` | reads .pptx into slides / writes slides back to .pptx |
| `deckfonts.js`, `fonts.js` | fonts for the editor, screens and phones |
| `canva.js`, `drive.js`, `youtube.js`, `webimport.js`, `pdf.js`, `bible.js`, `search.js` | imports, sync and search |
| `meaning.js` | songs close in meaning (v2.15): themes and rare words, no model; `ask` lets an AI turn the request into themes and words |
| `export.js` | songs to PDF (own small PDF writer), OpenLP and CSV, saved in Downloads |
| `translate.js` | Singable translation of a song (v2.9.1): counts syllables, asks Gemini (`gemini.say`) or Apple's model (`localllm.say`), asks once more for lines that do not fit, refuses the wrong script. Apple's model only for the languages in `APPLE` |
| `public/commands.js`, `assistant-do.js`, `helpdesk.js`, `themes.js` | the assistant: understands, does, finds problems, suggests themes |
| `public/assistant.js` | the chat and Settings › AI |
| `gemini.js`, `geminiquota.js`, `localllm.js`, `mcp.js` | Gemini, help from the guide; Apple's model; MCP |
| `server/guard.js`, `server/shapes.js` | v3.0: limits, PINs, headers and page rules (CSP); what each request may contain |
| `desktop.js`, `shell.js`, `platform.js`, `web.js`, `start.js` | launchers and desktop bridge |
| `publish.command`, `mac-release.command`, `autopublish.sh`, `.github/workflows/build.yml` | releasing |
| `test/smoke.js`, `test/server.js`, `test/service.js` | `npm test`: helpers; the real server and library; v2.8's parts and two laptops with a stand-in Google Drive |
| `test/security.js`, `test/pages.js` | attacks on the real server (`npm test`); a library full of code, shown on every page (`npm run test:editor`) |
| `test/window.js`, `test/editor.js` | `npm run test:editor`: the main window (eleven parts side by side; `LAMP_ONLY=words` runs only matching checks); the slide editor |

## The slide editor
- A presentation with `deck` (media id of a .pptx) is opened from that file; otherwise `deckmake.js` builds one from the slides. Saving (`POST /api/deck`) re-reads it with `pptx.js`.
- Nothing is stored until **Done**. **Cancel** reloads the editor.
- Changing slides outside the editor (reorder, delete, backgrounds) drops `deck`, so the next edit rebuilds the file and anything LAMP cannot draw (SmartArt) is lost, and tables and charts become pictures.
- Tables and charts (`graphicFrame`) are read by `pptx.js` as an image with `fr` (its number). `dkFrames` in `deckhost.js` asks DeckCraft to draw each one alone (`deckmake.frames` makes a file with only that one) and stores a PNG. `fv: 1` on a presentation means this was done; older ones are redone when edited and saved.
- DeckCraft matches fonts by family name only, so `deckfonts.js` renames faces ("Poppins Bold") and cuts variable fonts (`subset-font`).
- The iframe is loaded when the Presentations tab is first opened (v2.9; it takes about 320 MB of memory and is ready in 0.3 s) and then kept, hidden with `#dkd:not([open])`. Emptying it later does not give the memory back (measured in WebKit).
- Video slides (Canva animations) are a still picture plus a `LAMP-KEEP-id` marker just off the slide; untouched, the video comes back.
- DeckCraft's Present button is covered (`#lamp_np` in `dkKeys`): it draws its window on one canvas and has no setting for it. If an update moves the button, move the cover; `test/editor.js` checks only that the cover is there.
- `dkKeys` in `deckhost.js` works round DeckCraft in a web view: the Mac app sends a key and then a copy, cut or paste event about 25 ms later and DeckCraft acted on both; ⇧⌘Z was not redo; the ribbon Paste never read the clipboard.
- Embed protocol: DeckCraft's `packaging/web/README.md`; commands via `iframe.contentWindow.deckcraft.execute`.
- Colours: DeckCraft's `.wasm` holds its theme as JSON text (`"id": "craft.artcraft"`). `?look=` on the editor's page makes the server send that `.wasm` with the JSON replaced by one of the same length made from `LOOKS`; the file on disk is not touched, and an unknown version is served as it is. `dkLoad` reloads the editor when the scheme changed.
- Upgrading DeckCraft: change `VER` in `scripts/deckcraft.js`, then run `npm run test:editor`.

## The main window's files (v2.8.1)
- They are plain scripts that share one set of names, loaded in the order listed in `operator.html`; no modules, no build step. A name used **while a file loads** must be in the same file or an earlier one; names used later, inside functions, can be anywhere.
- `start.js` comes after them and does the first loading (`connect()`, `load()`, `loadMedia()`…). Put anything that must run once at the start there.
- The split changed no logic: only the spacing, and those first calls moved to `start.js`.
- Something a slide shows is drawn by `Chords.picture`. Do not draw slides separately in a page: that is how Live and the projector came to differ. The remote's small pictures (`remote.html`, `thumb`) are still their own, because phones need still pictures.

## Live, Screens and projector showing the same (v2.8.1)
- `syncCard` puts the live card through the same `Chords.build` clicks as the projector (`Chords.whole` shows other cards complete). `mirror` copies the Screens preview's video on to the live card, so there is one video to keep in time, not two.
- The projector reports its position (`vpos`) for media and for slide videos that play once; `keepUp` follows it. `bgAt` is when the current background started, and `Chords.joinLoop` joins there.
- Pictures in the live previews must not have `loading="lazy"`: they are prepared off the page, where lazy pictures never load, so the preview waited 1.5 s.

## Song search and published words (v2.15.0)
- **Search by meaning:** `songs.js` `load()` asks `GET /api/songs/like` only when fewer than 8 songs have the words and no filter is on. `meaning.js` scores themes (`Themes.meant` for the request, `Themes.scores` for a song) and words by rarity; the index is rebuilt when the database changes. **Ask AI** (`POST /api/songs/ask`) shows only when Gemini or Apple's model is ready, runs only when pressed, and sends the request only. Apple's model called every request slow, so it is not asked about speed.
- **Marks:** `langs.by = { ms: 'pub', zh: 'ai' }`; no entry = not said. Translate sets `ai`, Find published sets `pub`, typed or pasted words are not marked. Kept only for languages that have words.
- **Find published:** `webimport.searchWords` and `readWords` (`/api/songs/words/find` and `/read`). `wordsIn` takes the longest run of lines in that language and drops the original's lines and chords. Nothing is saved until the person has checked the words. A site that refuses is not worked around: *Search in the browser*, then paste.

## Two languages, run sheet, setlist, templates (v2.9)
- A second language is stored in the song's own text: a line `{tr: words}` goes under the line above it. Older versions of LAMP skip such lines, so nothing breaks on a laptop that is behind. `Chords.weave`/`unweave` turn it into the text beside a section (`secs[i].second`) and back; lines pair up slide by slide (or from the top when the breaks differ), and `-` means none. `giveSecond` shares out a whole pasted song.
- `Chords.slides` puts it in `slide.two` (one list per line), never in `slide.lines`, so line counts, splitting and chords are unchanged. `Chords.html(…, two)` draws it (`.ln.l2`, size in `type.css`). Phones and added screens pass `!chords`.
- Song exports (PDF, CSV, OpenLP) do not contain the second language yet; the library, backups and Google sync do.
- Two Bible versions: `bible.js` `slides(…, second)`; plain text slides, first version, blank line, second, reference. Verses are paired by number, so versions that number verses differently (some Psalms) will not line up.
- Run sheet: `export.js` `sheet()` tries five sizes until it fits one page. The list comes from `live.setlist(service, true)`. In English for now.
- Phones: `GET /api/setlist` (and `?k=` for one song) is open to other devices, so it must only ever give the open service, without notes. `pr` in `stage.html` is the song being practised; `draw()` shows it in place of the live state.
- A template is a row in `services` with `tpl`; `all()` in `routes-service.js` keeps them out of the list. A laptop on v2.8 shows a synced template as an ordinary service without a date.
- Measured in Playwright's WebKit, main window at rest: memory 740 → 418 MB, CPU 5.8% → 2.7% (an empty page: 330 MB, 1%). `mirror` in `live.js` runs with the screen only while a video shows. GPU use was not measured.

## Services, song order, timers, history (v2.8)
- The Service tab has two views: `#sv_home` (the list) and `#sv_flow` (one open service). `Services.add(items)` opens the window that asks which service (`#adp`); `Services.told` says where it went. Adding to a service that is not open goes through `POST /api/services/add`, and does not open it.
- Ben finds a busy Service tab hard to use: an open service shows only number, title, one grey line, the private note, and Live or Next. Everything else belongs in ⋯ (`itemMenu`, `svMenu`), with short names and no "…". A background that was chosen is named beside *Background* in the menu.
- Backgrounds (v2.8.2, Ben's rule: **the song list and the service are separate**): `Chords.partBg` decides for the server and the window alike: the part's own `bg`, then its nearest heading's, then the service's, then the default (a media id, `'none'` = black, or absent). It applies only when a `go` message carries `part` (the item's `k`), which only the Service tab and Next send; the server keeps `state.part` and `state.svc`. Without `part`, the default background. A presentation's or slide's own background always wins. Bible passages follow unless `bibleBg` is off, but a part's own still shows.
- `songBg` (a background of a song's own) is no longer used or offered, but it is still stored and synced, so nothing was lost.
- A service = `{ uid, name, day, items, bg, updated }`. Items: `{ k, t, id, title, order, note, bg }` (a song also `swaps`, `bpm`, `band`, `bandIn`: see Rehearsal), where `t` is song, pres, media, `head`, `timer` or `track`. `k` never changes, and merging goes by it. The page works on `svc` as before; `Services.changed()` saves it 0.3 s after each change.
- Short section names: `Chords.short` (`SHORT` in chords.js); older typed forms (`TYPED`) still work.
- Song order = a list of section tokens (`Verse 1`, `Chorus`, `Chorus~2` for a second section with the same name). The server sends `state.song.body` **already laid out in that order**, with `order` and `src` (as written) beside it, so phones, screens and MCP need no change. `planned()` finds the order in the open service for every way of sending a song live. `go({ insert, jump })` adds a section after the live one.
- Countdown = a made-up presentation (`state.pres.timer`, with font, size and colour; slide from `Chords.cdSlide`); a ticker in `chords.js` fills in every `.cd[data-end]`. Speaker's timer = `state.talk`, screens box `timer`. All use the server's clock (`Chords.off`).
- Sync: `lamp-sync-base.json` beside the library is the last copy both sides agreed on, and `merge.js` compares both sides with it. What counts as agreed is the copy really sent or read (`agreed` in `drive.js`), never a fresh look at the library: an edit made during a sync was lost that way. Services and song history are in their own Drive file, `services.json`. A change beats a deletion; if both changed the same song, the later one stays and the other goes to Recently deleted. Nothing is taken while something is live. Each connected laptop numbers new items from its own block (`idBlock`), so ids cannot clash. "Needs your decision" is left only for the first connection of a laptop that has its own songs.
- Recently deleted is per computer (`bin` table), 30 days. Files of deleted media stay until then.
- History: a song counts once a day after 60 s live (`LAMP_PLAY_MS` changes that for tests).
- Music: files have the media scope `music`; links have the type `link`. A Spotify link plays in **the person's own Spotify app**: `spotify.js` sends it AppleScript commands through `osascript` (Mac only; elsewhere the link opens). macOS asks once (`NSAppleEventsUsageDescription` in `src-tauri/Info.plist`) and may ask again after an update, as LAMP is not signed by Apple. The embed of 2.8.1 was removed: in WebKit it cannot sign in, so it plays previews only. **Do not use Spotify's Web API or playback SDK**: they need a developer app and Premium, and its rules forbid use at public services and with lyrics or slides. Other links open in their own app.
- The hidden slide editor takes the keyboard when it loads; `deckhost.js` gives it back (hotkeys were dead until the next click).
- Package: `prepare.js` drops unused parts of `node_modules` and Node's debugging names, and packs Node whole if that fails. `beforeDevCommand` has `wait: true`: without it Cargo reads `payload/` while `prepare.js` is still removing files, and `npm start` fails. `mac-release.command` packs the .dmg with LZMA.

## General settings, languages, metronome (v2.7)
- `general` setting = `{ lang, clock, click }`, cleaned by `genCfg()`, sent to every screen as `gen`. Appearance and "play on this computer" (`gclick`) are per computer.
- English stays in the code. `i18n.js` swaps texts as they appear, from `lang/<code>.json` (`{}` = a number or name; `{1}`, `{2}` to change the order). A text that is not in the file stays English. **Anything the user typed must be inside the `SKIP` selectors or `data-raw`**, and a select that lists names needs `data-names`. Setting `window.I18NMISS = new Set()` before loading collects untranslated texts. Not translated on purpose: section names (Verse, Chorus, V1, Pre-C), assistant (MCP) and GitHub set-up steps, most errors from the server. Some texts are built from pieces (`Countdown · 5 min`), so a search for a key that finds nothing does not prove it is unused.
- All seven languages must have the same keys (`npm test` checks). Traditional Chinese was converted from Simplified, with Taiwan wording. No fluent speaker has checked any of them yet.
- Metronome: beat one is `LEAD` (200 ms) after a song goes live, so every device hears of it in time. `beat()` gives `i: -1` until then. The dots follow `beat()`; the sound comes from `Screens.clicks(get)`, which books beats 2.5 s ahead on the audio clock every 100 ms and books again when the song, sound, clock or speaker delay changes. Do not go back to booking one click per drawn frame: a busy page then loses beats.
- Own Wi-Fi: Internet Sharing needs a source with an address, so `ownSet` adds a service `LAMP network` on `lo0` (10.10.10.1) and then saves Internet Sharing's own settings (`com.apple.nat.plist`, through SCPreferences in a JXA script), all in one macOS password window. macOS starts the network when that file is saved, which is also all that System Settings does (seen in the system log of Ben's Mac, macOS 27.3). Only macOS can set the Wi-Fi name and password, so they are chosen once in System Settings; `hasPass` looks for the keychain entry and LAMP never starts a network without one. Ben confirmed 2.7.0's manual version with phones; **the one-button version still needs his test**.
- The server looks at the addresses every 2 s and sends `net` to the main window, which fires `lamp-net`: anything that shows an address must redraw on it.
- Settings has six tabs (`ge si hk nw ai hp`); a tab's page is `#st_` + its name. Ben finds Settings crowded: put new options in a card that exists, or fold them.
- Glass: Ben tried a new version in 2.7.0 and preferred the v2.6.1 look, which is back. Do not redo it unasked.
- Google account: `drive.js` `who()` asks Drive's `about` for name, address and photo, kept in `lamp-drive.json` on this computer only.

## Songs (v2.6)
- The editor always works on `secs`; "Whole song" is the same list written as text (`Chords.toWhole` / `fromWhole`). A line such as `[G]` is a chord, `[Verse 1]` a heading. The last view used is kept in `localStorage.gwhole`.
- The song list uses the shared multi-select (`GR`/`S`, key `songs`) with `S.songs.mode` for the Select button. `/api/songs/bulk|delete|export|reveal` do the work.
- Stanzas: `Chords.slides` never joins lines across a blank line. SongSelect PDFs do not mark stanzas (the larger row gaps come from raised chord letters), so the editor's preview has `cutAt` to add or remove the blank line, in every section of the same type and length.
- Exports are written by the server, because the desktop web view has no downloads.
- PDF letters come from Inter, then from a system font (Arial Unicode on the Mac, YaHei on Windows, Droid Sans Fallback on Linux); any letter still missing is counted and shown as "?". Scripts that join letters (Arabic, Tamil) are not shaped.
- OpenLP knows few section types, so the others are exported as "o" and come back into LAMP as "Other 1".
- `Chords.live(body)` = `Chords.slides` with an empty first slide (`empty: true`, name "Empty slide") unless the song opens with an intro or with chords alone. Everything that counts live slides (server, main window, screens, phones, remote, MCP) must use `live`; the editor, thumbnails and exports use `slides`. It shows the song's background, like Clear (Ben does not want it black). A search still opens a song at the matching slide (`matchSlide`). `songAgain` keeps the slide when an edit adds or removes it.
- A new default hotkey is left empty when you have given that key to something else (`HK()`).

## Releasing
`mac-release.command` runs `publish.command` (commit, tag, push, GitHub Release; GitHub Actions then builds Windows and Linux), then builds the Mac downloads from the tag. It needs: `gh auth login`, `~/.tauri/lamp.key` and `.pub` (**losing these stops auto-updates**), and Google `client_secret*.json` in Downloads or Desktop (or it asks). If GitHub reports an upload error, `upload()` compares the file's checksum with the release: whole means carry on, otherwise it removes that copy and tries again, three times in all (v2.13.1 stopped before the Intel Mac signature because the file had arrived despite the error). If the script still stops, run it again; it rebuilds the Mac files and replaces them.

`autopublish.sh` (run by `npm start` on the owner's Mac) commits and pushes, and releases an unreleased version. It skips when `CLAUDECODE` or `LAMP_NO_AUTOPUBLISH` is set, or `~/.lamp-no-autopublish` exists.

## Status
Checked in a Linux browser with the real editor: open, fonts, type, Done, Cancel, reopen, Spin/Teeter/Grow, themes, clean `npm install`. v2.5.0 and v2.5.1 built all downloads. `npm run test:editor` also passes on Ben's Mac in Playwright's WebKit (not the Mac app itself). Checked by hand in the Mac app (28 Dec 2026, debug build, temporary library): the editor opens, type, ⌘C/X/V/Z, ⌘Y, ⇧⌘Z, ribbon Paste, copying boxes and slides, title, Done, reopen.

**v2.8.2's GitHub build failed on Windows**, so that release has no `.exe` and `latest.json` has no Windows entry. LAMP passed every check there; `test/service.js` then failed to delete its temporary folder, because Windows keeps an open database locked. Fixed in v2.9.0 (all tests now ignore that), and proven: the v2.9.1 build made its `.exe`. `latest.json` gets its Windows and Linux entries only when both GitHub builds have finished.

**Not yet verified (v2.16.0):** listening on a real Windows or Linux computer. **From v2.15.3:** AI control and the MD's song requests with real people, a Singapore speaker and a band; Write with AI through Gemini. **From v2.15.2:** the presenter with a real speaker (its rules for "about this slide" come from made-up talks); reading a real, full PDF. **From v2.15.1:** subtitles with a real microphone, a real speaker or a full sermon (tried with the real recogniser and one computer voice from a file: all words right, the first shown after 1.1 s); any language but English; "next slide" and "verse 18" from a real person. **From v2.15.0:** the search by meaning on Ben's real library (tested on made-up songs); Find published on many sites (three searches were tried for real: Malay and Indonesian pages could be read, the first three Chinese ones could not); the new texts by fluent speakers. **From v2.14.1:** the cards on a real iPhone (tested with the heights Safari leaves, in WebKit on the Mac); dragging with a real finger; the Rehearsal card with the on-screen keyboard; one real rehearsal. **From v2.13.1:** the new remote and the card on a real iPad and phone; misheard words from a real person. **From v2.13:** the secure address and the microphone on a real iPhone, iPad or Android device (tested in WebKit on the Mac, with recorded voices as the microphone). **From v2.12.4:** the second recogniser on a Mac without Dictation's English, the page movement and Home Screen on a real iPhone, the MD's voice with a person, a band and a real microphone; the corner menu's movement on a real iPhone. **From v2.12.1:** a real MIDI keyboard, pad or pedal, Bluetooth MIDI and Ableton Live (tested with a made-up MIDI device on the Mac), the Intel MIDI helper (it only compiles), a real iPhone, iPad, Android phone and page-turner pedal, several phones on a church network, and the new translations by fluent speakers. Tested: the server rules, and a main window with an MD phone and a guitarist's phone in WebKit.

**Not yet verified (v2.11.2, listening):** a real microphone, a real voice, singing, a band, and the installed app's microphone question; listening on Intel. Tested: the real listener on computer-spoken files (a made-up song and Romans 8:28), the matcher on simulated singing with misheard words, and the window with a stand-in microphone.

**Not yet verified (v2.11.0 and v2.11.1):** Gemini with a real key (a stand-in Google was used); finding songs on the web beyond one hymn (that one worked); the assistant in the Mac app itself (tested in WebKit); the new translations; how good the theme suggestions are on Ben's real songs.

**Not yet verified (v2.10.3):** dragging with a real finger or pen, and on an iPad (only with made-up touch events); Desktop with a real projector (Ben tried 2.10.2 and did not mention it); a real SongSelect lyrics file. **From before:** the views, the language choices and the PIN page in the Mac app itself and on a real phone (tested in WebKit); several languages in the Mac app itself and over a real Google Drive (tested in WebKit and in the merge code); translation with a real Gemini key (only a stand-in and Apple's real model were tried); real phones; a real printer; Windows; the new app wording by fluent speakers; GPU use. The Mac app itself was clicked through on 2026-12-28 as a separate `LAMP Test` build (`npx tauri build --debug --bundles app --config '{"identifier":"com.lamp.desktop.test","productName":"LAMP Test"}'`, opened with `open --env HOME=<temporary folder>`), in a window 1249 points wide: check layouts at that size, because 1440 hides faults.

**Not yet verified (v2.8.2):** a release build with the new `server/` folder packed in it; the new translations. Ben ran it from source in the Mac app and Spotify works. (The split server gave the same answers as the old one to 363 requests sent to both.)

**Not yet verified (v2.8.1):** the main window's new files in the Mac app itself (tested in Playwright's WebKit); a real projector beside the Live column.

**Not yet verified (v2.8.0):** merging through a real Google Drive between two laptops (tested with a stand-in); the Mac app itself (tested in Playwright's WebKit); music by ear; the slimmed Node on Linux, Intel Macs and in a real release build; the new translations.

**Earlier, not yet verified:** v2.7.1's one-button own Wi-Fi (macOS accepts the settings only with Ben's password), the account name and photo with a real Google account (tested with a stand-in), the translations, the metronome sounds by ear; v2.6.1 and v2.7.1 in the Mac app itself (tested in Playwright's WebKit) and its OpenLP files in OpenLP; phone remote fonts on a real phone; Canva editable import with a real account (tested with a stand-in); Intel Mac and Linux builds in use.

## Known bugs and limits
- The ribbon Paste fix in `deckhost.js` (`dkKeys`) goes by the button's position on the Home tab: check it when upgrading DeckCraft (`npm run test:editor` covers the button, not its list).
- Projector cannot draw SmartArt, freeform shapes, EMF/WMF/SVG pictures (the import and save messages say so).
- Editing a presentation resets per-slide background and loop settings.
- Canva's API gives PowerPoint only for some designs; refused pages arrive as still pictures or are left out, with Canva's reason (`e.canva`: `license_required` = unpaid Pro parts). That cannot be fixed in LAMP and must not be worked round. Canva animations do not come across as editable ones.
- Fonts that exist only inside a PowerPoint under another internal name may be substituted in the editor.
- Found in the v2.5.3 sweep of `server.js` and `operator.html`, all fixed by v2.6.1.
- Ids are never reused (`lastIds` in settings, per computer, not synced).
- A laptop still on v2.7.1 or older does not merge and ignores saved services: update every laptop that shares a library.

## Backlog (ask Ben for priorities)
- **v2.15, in steps (Ben chose this, 2026-12-30):** 2.15.0 song search and the translation screen (built); 2.15.1 live transcription with subtitles for the lower third, and the AI presenter (built); 2.15.2 fixes for the presenter (built) and local AI (waiting for Ben's word on the download); 2.15.3 AI control, songs by name for the MD, Write with AI (built). The loading window keeps its 4 s.
  - *Ben, 2026-12-30:* he does not want to download another application. A package that LAMP fetches and manages itself might do; nothing extra is best.
  - *Size, Ben, 2026-12-30:* the app itself must stay under 500 MB (the installer matters less), with lights and mixing still to come. Advice given: keep them in LAMP, they are code and add a few MB.
  - *Local AI (decided 2026-12-30, built in v2.15.2):* Ben chose Apple's model, so nothing is downloaded. `listener/ai.swift` (`lamp-ai`, 0.1 MB) calls Apple's FoundationModels directly; before, LAMP used `/usr/bin/fm`, which needed macOS 27 and `sudo fm license`. `localllm.js` starts it when needed and stops it after 3 quiet minutes. On by default (`model: 'apple'`); somebody who turned it off before keeps it off. Gemini, if it has a key, still goes first unless Settings says otherwise. Windows, Linux and Intel Macs have no such model: a Qwen package (1.2 GB) stays possible for them, but Ben does not want downloads.
  - *Measured with computer-made requests:* song search 6 of 7 right where LAMP alone found nothing, about 1 s (the seventh, a funeral, is refused by Apple's filter; `themes.js` knows it now). Loose requests 12 of 16, so they stay buttons. Choosing a part of the guide for a question LAMP cannot find: mostly wrong, so not used.
  - *Presenton, open:* Apache 2.0, but a Python server, a Next.js server and Chromium, so it does not go inside LAMP. Its 16 designs are JSON (`templates/*/template.json`, 1280 × 720, 9 to 34 layouts each). Check the licence of its fonts before using any.
  - *Translation:* "Actual" = the published words, the official or commonly sung ones (Ben, 2026-12-30). See Song search and published words.
- **Tests (Ben, 2026-12-30):** before a commit run only what the change touches; the full run comes after the push.
- **Sizes to compare with (v2.14.1):** Mac Apple 50 MB, Mac Intel 53 MB, Windows 45 MB, .deb 80 MB, AppImage 210 MB (MB = 1,048,576 bytes); packed files on a Mac 204 MB.
- **v2.12: cues from the music director (MD); the page, MIDI and voice are built (see MD mode, MD voice, MIDI).** Ben's wish: one MD says "let's do the chorus again", "verse" or "let's go to (song)", and LAMP cues it and sends the words live; in spontaneous moments the MD gives a chord ("6 minor") and every musician's device shows it, perhaps from the MD's phone. It must have an on/off switch, and MIDI.
- **v3.0 and later: the AI.** Ben found v2.11.2 a bit slow on his Mac (he did not say whether the chat, Listen or the app). Find out which and measure it before changing anything. His aim: no Gemini key and no Apple model needed.
- **More views, if Ben wants them:** Quelea and LyricDisplay (both GPL-3.0). One entry in `VIEWS` and a grid in `views.css` each. OpenLP's columns cannot be dragged wider yet.
- **CCLI:** its SongSelect API partner programme takes no new partners, according to its own Postman page (checked by web search, 2026-12-29). No signing in or automatic downloading. What is possible: import of files people download, a link to the song on SongSelect, and the usage report (there already).
- The assistant: other languages than English; more commands as Ben misses them. Small models that choose functions (about 250 MB, about 85% right) were looked at and rejected.
- Much later: a simple mode.
1. Have a fluent speaker check each language.
2. Shrink further: the editor's `.wasm` (79 MB, 15 MB packed) and Node (104 MB, 25 MB packed) are nearly all of it now. The Linux AppImage is large because of its media libraries.
3. Start-up window and phones following the colour scheme.
4. Sound engineer and lighting (vision only).
