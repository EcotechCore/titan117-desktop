# Sources

Code we copied or adapted from other projects (guardrails §11, decisions §4). Each one's licence notice is also in the third-party notices shipped with the app, `resources/THIRD-PARTY-NOTICES.md` (started 19 Dec 2026; the packages' own notices join it in phase 5). Libraries we only depend on are covered by the licence check (`pnpm check:licenses`), not listed here.

| Project | Licence | What we took | Where | Commit |
|---|---|---|---|---|
| [jeremy-prt/bloub](https://github.com/jeremy-prt/bloub) | MIT | The framework-free avatar engine (`src/bot`): body, expressions, states, and the eyes as holes in the body. Each agent keeps one of its shapes; the shade, depth, shadow and glow finishes are ours | `src/renderer/src/avatar/bloub` | `b4bb3c1` |
| [lucide-icons/lucide](https://github.com/lucide-icons/lucide) (npm `lucide` 1.94.0) | ISC; the icons Lucide took from Feather are MIT (Copyright (c) 2013-present Cole Bemis). Checked on lucide.dev/license and the repository's LICENSE, 19 Dec 2026 | The app's icons (decisions §97): Lucide's icon drawings, read from the package as data and drawn by our own `Icon` component. Each name the app uses maps to one Lucide icon | `src/renderer/src/icons.ts`, `src/renderer/src/ui.tsx` | npm 1.94.0 |
| [openai/codex](https://github.com/openai/codex) | Apache 2.0 | The Seatbelt base rules for sandboxed commands on macOS (`codex-rs/sandboxing/src/seatbelt_base_policy.sbpl`: deny by default, processes, signals and process info within the sandbox), adapted and shortened | `src/engine/lib/shell.ts` (`seatbeltProfile`) | `ce0323f2f2d3` |
| [naptha/tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0 | Apache 2.0 | Two one-line fixes to the library itself: language data given as bytes is joined by its code (`src/worker-script/index.js`), and in Node the LSTM-only flag picks the LSTM core builds (`src/worker-script/node/getCore.js`) | `patches/tesseract.js@7.0.0.patch` (applied by pnpm on install) | npm 7.0.0 |
| [walidboulanouar/freefall](https://github.com/walidboulanouar/freefall) at commits `301ada2` and `67d3757` | MIT, Copyright (c) 2026 Freefall contributors | Faster computer use (decisions §90). Translated to TypeScript: the stream guard that hands each part of a streamed reply on once (`StreamGuard`), in `src/engine/lib/computer/lines.ts`. Translated to C#: the change gate that keeps a frame of the screen only when a small grey thumbnail differs or a heartbeat is due, and the small ring of latest frames, in `helper/computer/Frames.cs`. Ideas only, written anew: running each line of a reply when its newline arrives, numbering a step's controls and refusing a stale one, and timing each stage offline (`test/bench/computer-speed.bench.ts`). Step two, ideas only, written anew: a short list of user phrases that run with no model call (`src/freefall/instant.py`; ours is a shorter list and becomes calls through the permission layer, in `src/shared/computer-phrases.ts`), a small second model for quick yes/no questions and a local check for plain text into a named field (`decide/`, `safety/gate.py` `fast_name_ok`; ours only adds checks, in `src/engine/lib/computer/checker.ts`), and acting on a window without the pointer, with what posted messages can't do (`clients/windows/src/background.rs`; ours is C# over UI Automation with an effect check, in `helper/computer/Direct.cs`). One approval (decisions §91), ideas only, written anew: asking only when a single action is risky instead of at every final step (`safety/gate.py`; ours keeps a plan card and always asks before paying, ordering and deleting, in `src/engine/lib/final-step.ts` and `src/engine/lib/computer/service.ts`), and treating Enter in a browser's address bar as opening an address, not as sending (`search_or_address_field`). Bringing the task's window back to the front before input (`helper/computer/Front.cs`) is our own code. Keep working in other apps (decisions §90.14). Translated to C#, in `helper/computer/Direct.cs`: how a click, a drag and a single key are laid out as messages posted to a window (`point_lparam`, `key_lparam`, the button messages and their held-button flags, a wheel message keeping screen coordinates), and the rule that a shortcut with Ctrl, Alt or Shift is never posted, from `clients/windows/src/background.rs`. Ideas only, written anew: posting to the window under the point and to the target's focused window after checking they belong to the task. Our own code: pictures of the task's own windows (`Actions.Grab`, `Seen`), the effect check that keeps a press from being done twice, the pause only for input into a task's window (`Program.cs`, `Watch`), and asking before the front is taken from an app the user is using (`Front.cs`, `Busy`). Nothing of it is installed or run. Show me how (decisions §92.6). Translated to TypeScript from `src/freefall/draw.py`: the drawing lines (`box`, `arrow`, `step`, `label`, `card`, `erase`, `clear`, with `#N` for a numbered control and `@id` to name a drawing), their limits, the other names models use for them, taking links out of drawn text, and the rule that a drawing never asks for a password or a code, in `src/engine/lib/computer/guide.ts`. Ideas only, written anew: a guide that answers in writing and draws but never acts (`brain/prompt.py`'s guide prompt and `brain/loop.py`'s guide; our instructions are our own words, and here the refusal is in the engine's permission layer, not the prompt). Not taken: freefall's companion (its name, look and drawings), its colours, pen, marker, ellipse and icon drawings. Learning first and the talk bar (decisions §100), ideas only, written anew: short notes for one app given to the model only in that app (`app_notes.py`; ours are written only by the user, in `src/engine/app-notes.ts`), turning speech into text early in a pause (`early.py`; ours in `src/renderer/src/talk.ts`), and keeping what the user states as a preference (`Memory.swift`; ours in `src/engine/learn/preference.ts`). Speed and reach (decisions §100.9–§100.14), at commit `67d3757`. Translated to TypeScript: the six clocks of each action (`src/freefall/clock.py`: observation, transport, inference, dispatch, app response, feedback), in `src/engine/lib/computer/timing.ts`; the assistive pointer tolerance (three moves within 0.5 s that travel far in a straight line), in `src/engine/lib/computer/pointer.ts`, and to C# in `helper/computer/Program.cs` (`Moved`); the extra instant phrases (zoom, press, click at the pointer, type, open an address, a little more within 15 s) from `src/freefall/instant.py`, in `src/shared/computer-phrases.ts`; which addresses are opened (http, https, mailto with a subject and a body only) from `open_links.py`, in `src/shared/open-target.ts`. Ideas only, written anew: stopping a run after three turns whose every step was refused (`src/engine/runtime.ts`), throwing away keys pressed before a prompt opened (`_answers_prompt`; ours in `src/renderer/src/card-keys-lib.ts`), and the move, hold, inspect, focus, open and find commands (`src/engine/lib/computer/lines.ts`, `helper/computer/Actions.cs`, `helper/computer/Numbered.cs`). |
| [openfilm/openfilm](https://github.com/openfilm/openfilm) | MIT, Copyright (c) 2026 OpenFilm contributors (checked in its `LICENSE`, 25 Dec 2026) | Designed video scenes (decisions §111). Adapted from `FILM_CLOCK` in `plugins/film/lib/host.mjs`: a page's `performance.now()` and `Date` saying the scene's time from a fixed day, `Math.random` restarting from a seed of the moment, and running CSS and Web animations held at the moment while a CSS transition is finished and an animation the page paused is left alone. Ideas only, written anew: a page that draws any moment asked for (`frame(t)`), capturing each frame as a screenshot, and drawing a moment twice with others in between to see that it comes out the same (`look.mjs`). Our own code: the queues that hold frame callbacks and timers until the scene's time reaches them, the page's policy and its own browser profile, the text and picture checks, and the encoding (theirs is FFmpeg; ours is the browser's own encoder and our MP4 writer). Not taken: its FFmpeg download, its name and logo | `src/engine/lib/marketing/scene-host.ts` (`SCENE_CLOCK`) | `156f93201cd1` |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) at commit `7c09b18` | Apache 2.0 (checked in its `LICENSE`, 26 Dec 2026) | The Video maker's method (decisions §112.1). No code copied yet: the rules in its instructions (`src/engine/lib/agents.ts`, the designed-scene guide in `src/engine/tools/marketing.ts`) are written in our own words from its skill files (`skills/hyperframes/references/spec.md`, `motion.md`, `story.md`, `review.md`, `types/launch.md`): designed scenes before screenshots, the motion numbers, the list of things to leave out, the review as a director. GSAP, which it loads, is not used (its licence isn't open source) Also the ideas of a shelf of named parts, a review of beats, cuts and phone size, and a cut matched in direction and speed (decisions §112.4, §112.6, §112.7): `video-parts.ts`, `video-review.ts`, `scene-timeline.ts` and Push in `shared/video.ts` are our own code; none of its blocks, checks or runtime is copied, and GSAP is not used. |
| [Vincentwei1021/video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft) at commit `ab34074` | Apache 2.0 (checked in its `LICENSE`, 27 Dec 2026) | The moves of fifty ready video parts (decisions §113). No code copied: its code is written for Remotion, whose own licence we can't ship under, and was not downloaded. We read its recipe cards (`references/shots/`, each a description of one shot with its timings) and wrote each move again on our own timeline. Every such part names its card in `from` (`src/engine/lib/marketing/video-parts-app.ts`, `video-parts-words.ts`, `video-parts-product.ts`, `video-parts-brand.ts`). |

### freefall's notice (MIT)

Kept with the code translated from it, as its licence asks:

```
MIT License

Copyright (c) 2026 Freefall contributors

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

### OpenFilm's notice (MIT)

Kept with the code adapted from it, as its licence asks; the full text is in `resources/THIRD-PARTY-NOTICES.md`:

```
MIT License

Copyright (c) 2026 OpenFilm contributors
```

## Programs the app downloads and runs unchanged

Downloaded on first use, pinned and checked against hashes in `src/engine/lib/code/components.ts` and `src/engine/lib/apps/node.ts` (decisions §53, §56). Firefox and WebKit are downloaded by Playwright itself, at the revisions its version pins (it checks no hash, decisions §56.10). Their notices go into the third-party licences file with the rest.

| Program | Licence | What it is | Version |
|---|---|---|---|
| [anomalyco/opencode](https://github.com/anomalyco/opencode) (`opencode-<os>-<arch>` from npm) | MIT. The program is built with [Bun](https://github.com/oven-sh/bun) (MIT), whose runtime statically links **JavaScriptCore (LGPL-2)** from [oven-sh/WebKit](https://github.com/oven-sh/WebKit) and tinycc (LGPL-2.1); shipped unchanged, with Bun's relinking instructions at [bun.com/docs/project/license](https://bun.com/docs/project/license) | The coding engine, run as its own program on 127.0.0.1 | 1.19.6 (tag `v1.19.6`, `f4e363c`) |
| [BurntSushi/ripgrep](https://github.com/BurntSushi/ripgrep) | MIT or Unlicense | Code search for OpenCode | 15.1.0 |
| [nodejs/node](https://github.com/nodejs/node) (the official build from nodejs.org) | MIT, with bundled parts under their own permissive licences; npm is Artistic 2.0 with ISC, MIT, BlueOak, Apache 2.0 and BSD packages | Runs npm and the dev server for the apps the app builder makes | 26.13.1 |
| Playwright's Firefox build ([microsoft/playwright](https://github.com/microsoft/playwright)) | MPL 2.0 (Firefox) | Tests apps in Firefox | revision 1572 (Firefox 159.0), from `playwright-core` 1.65.1 |
| Playwright's WebKit build | LGPL 2 and BSD (WebKit, JavaScriptCore) | Tests apps in WebKit, close to Safari | revision 2388 (WebKit 27.2) |
| Playwright's ffmpeg build | LGPL 2.1 (`COPYING.LGPLv2.1` in the download) | Comes with the browsers; Playwright uses it for videos, we don't | revision 1013 |

## Model company marks (not copied from anywhere)

The model menu in the chat shows a small mark beside each model: a rounded tile in one colour with one or two letters (`src/shared/model-vendors.ts`, drawn by `VendorMark` in `src/renderer/src/ChatControls.tsx`). They are our own and are not the companies' logos: no logo file, icon set or trademarked shape is used, so there is nothing to licence. The company's name is written beside each mark. Using the companies' real logos would need each company's brand rules checked first; that is a decision for the owner (19 Dec 2026).
