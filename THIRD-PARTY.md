# Third-party credits

## The layouts (v2.10)
Three layouts of the main window (Settings, General, Layout) follow the arrangement of other worship apps, from which we also learnt how an operator works through a service, and that each screen can be told what to show:

- [FreeShow](https://github.com/ChurchApps/FreeShow), GPL-3.0
- [OpenLP](https://gitlab.com/openlp/openlp), GPL-3.0
- Churchfront Screens, Apache-2.0. "Churchfront" is a registered trademark of its owner

`public/main/views.js` and `views.css` were written for LAMP. No code, logo or artwork of these apps is included. Their names are used only to say which arrangement a layout follows; LAMP is not made, endorsed or supported by them.

## subset-font / HarfBuzz
Used to cut a variable font to the weight a slide asks for. [subset-font](https://github.com/papandreou/subset-font) (BSD-3-Clause), [harfbuzzjs](https://github.com/harfbuzz/harfbuzzjs) (MIT).

## Listening on Windows, Linux and older Macs (v2.16)
Not part of LAMP: fetched from their makers' own pages when somebody presses Add in Settings, AI, and checked against fixed fingerprints (`packs.js`).

- [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 2.0.4, Apache-2.0, with ONNX Runtime (MIT)
- Small: [streaming zipformer, English](https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-en-2023-06-26), Apache-2.0
- Best: [Nemotron Speech Streaming 0.6B](https://huggingface.co/nvidia/nemotron-speech-streaming-en-0.6b) by NVIDIA, prepared by sherpa-onnx, NVIDIA Open Model License

## DeckCraft
From v2.3.0 LAMP also ships DeckCraft's official browser build (version 0.21.0, unchanged, with its own licence files), downloaded from its GitHub release by `scripts/deckcraft.js` and checked against the published SHA-256.

The layout of the slide editor that LAMP had up to v2.8.1 (ribbon tabs, numbered slide list, canvas, status bar with zoom) followed [DeckCraft](https://github.com/storytold/deckcraft) by the ArtCraft Team and contributors. DeckCraft is written in Rust; LAMP's version was rewritten in HTML and JavaScript. No DeckCraft names, logos or artwork are used. LAMP uses DeckCraft under its MIT licence option:

```
MIT License

Copyright (c) 2026 ArtCraft Team and the DeckCraft contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
