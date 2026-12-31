# Progress

Where the build stands against the phases in the [roadmap](01-launch-roadmap-v1.md). Update this file in the same commit as the work: change the phase table when a phase starts or finishes, and add a log entry, newest first.

**Now:** **31 Dec 2026:** a designed scene's HTML has no size cap (decisions §118). **Phase 17 started (27 Nov 2026):** teams, roles, the audit log, the per-seat Team and Agency plans, shared agents and apps, built and tested end to end in memory (decisions §68); prices, white-label rules and a real team of three wait for the owner. phase 7 is done (21 Nov 2026), apart from what waits outside the code: the GitHub App's client ID, Modal's answer (cloud sandboxes), a Mac (Seatbelt) and remote coding tasks (phase 15). Phase 5 waits for code signing (the owner starts on Monday 23 Nov 2026), a Mac, a clean Windows machine, the 14-day offline test and, once paying, Clerk Pro. **Phase 8 started (21 Nov 2026):** its first part works in the built app: make a web app, a plan you approve, the build, checks in Chromium, Firefox and WebKit at three sizes, fixes, a test report, versions and a live preview. **Since then (21 Nov 2026):** Save to GitHub, ZIP export, more test conditions, starters and a brand kit, visual edit and Cloudflare publishing are built, and the five sample apps all pass. **Phase 9 started (21 Nov 2026):** the phase-start review is recorded (decisions §57), and mobile apps with Expo work in the built app: made and built by Titan, previewed and tested at phone sizes, and opened on a phone with Expo Go; a laptop check says what's needed for the emulator, clean-Windows tests and desktop apps. **Phase 10 started (22 Nov 2026):** sidebar apps work in the built app: Titan built an Inventory and a CRM that reads the inventory's items, both run sandboxed in the sidebar with their data on the laptop, and Titan answered a question across both (phase 10's check, seen working; decisions §58 to be confirmed). **Since then (22 Nov 2026):** `titan.ai`, another target per project and the sync core are built and seen working; phase 10 is done apart from sync's transport, which needs phase 15's device keys. **Phase 11 started (22 Nov 2026):** agents as files, built-ins with clone and edit, the Agents form, parts handed between agents, Titan making agents and skills, smart routing and Compare work in the built app (phase 11's check seen working; decisions §59 to be confirmed); images and video are built too, a real image seen made; phase 11 is done and merged. **Phase 12 started (22 Nov 2026):** the phase-start review is recorded (decisions §60), and the QA tester and the SEO agent work in the built app: both ran end to end on a real public site and their reports downloaded as PDF, Word and Excel (phase 12's check, seen working). Search Console waits for our Google sign-in app; keyword data on the user's own account comes later. **Phase 13 started (24 Nov 2026):** the phase-start review is recorded (decisions §61), and schedules in plain words, web watches and recordings that replay without AI work in the built app: a recorded task replayed on a schedule (the first half of phase 13's check, seen working). The law watcher on a real change in a law page isn't seen yet (it needs a day between checks); computer use and recording other desktop apps aren't built. **Since then (24 Nov 2026):** triggers (a new file in a folder starts a task), ready-made schedules, and watches that read feeds (EUR-Lex through its official RSS) or read in the browser are built and seen working. **Phase 14 started (24 Nov 2026):** the phase-start review is recorded (decisions §62), and the brand kit, a content calendar of ready-to-post posts with Copy and open and "Time to post" reminders, and promo videos drawn on the laptop work: from a small company site the Video maker made a video with a voiceover in two shapes and the Marketing agent a month of posts (the first half of phase 14's check, seen working). Then campaign reports, tracked links, ad drafts (a paused Google Ads Editor file and a Meta sheet), lead finding and review watching were added and seen working. **Since then (25 Nov 2026):** newsletters and sequences through the user's own Brevo or Postmark account, visits of published sites counted in the user's own Cloudflare account, and AI clips and camera moves in the video studio are built (decisions §63); **since 17 Dec 2026 the drag-and-drop timeline editor too (§87)**, so everything phase 14 plans is built; its check still waits for a real post on two platforms. Still to see: a real newsletter send, a real post published from its reminder on two platforms (the phone's share sheet waits for phase 15), and a published site counting visits. **Next step:** the owner watches a real law page over a few days and records something by hand; then the decision on computer use, or Search Console (phase 12). Waiting on the owner: the real Save to GitHub and Cloudflare publish (phase 8's check), trying a mobile app on a phone, and turning on Windows Hypervisor Platform and Windows Sandbox; then the Android emulator and Tauri desktop apps. Netlify waits for our OAuth app; Vercel, Convex, Expo (EAS) and BrowserStack for written answers. Production waits (§52). **Phase 15 started (25 Nov 2026):** remote control, Telegram, Slack, the phone's notifications and share sheet, and schedule results built (decisions §64); Discord waits for its policy to be read; WhatsApp, sync's transport and the native app are still to build; the check through the real services waits for Clerk Pro, the owner's bot and phone. **Phase 16 started (26 Nov 2026):** the review and decisions §66 (to be confirmed); the first part is built: `titan.json`, the marketplace's listing from the GitHub topic `titan117-addon` and its `/marketplace` page, installs pinned to a commit with the licence, OSV and secret checks on one laptop-only card, tool add-ons in a QuickJS sandbox, versions and rollback, safe mode and the core-is-off-limits checks; Titan made a working tool and installed a community agent with Claude Haiku 5.5. Fork and publish, installs and ratings, other hosts and the portal's screen come next. **Desktop layout v2 (27 Nov 2026):** the new desktop look with the Azure accent is built and seen in the built app (decisions §67, to be confirmed); a live approval in the new look is still to see. **Ask about the screen (15 Dec 2026):** built and seen working in the built app (decisions §80, to be confirmed); an answer from a real model about a picture is still to see. **Layout v3, first step (16 Dec 2026):** the frame, the icon column and Settings as a full screen are built and seen in the running app (decisions §86.12, to be confirmed); **Second step (16 Dec 2026):** the Chats list panel (search, All and Needs you with approvals answered there, folders as cards) is built and seen in the running app (merged); **Third step (16 Dec 2026):** Automations as a calendar (Day, Week, Month and List, a menu on an empty time with its short form, past runs with ✓ or ✗, kinds to hide, "Runs on an event") is built and seen in the running app (merged, PR #101); **Fourth step (16 Dec 2026):** Recordings as its own screen (Record your steps, a replay with a mark per step from the last run, steps as editable lines with what changes each run marked, Run now, Schedule into Automations' form, the browser profile named, Saved logins beside them) is built and seen in the running app with a real recording made, edited, replayed and scheduled (merged, PR #102); **Fifth step (16 Dec 2026):** the Library (Documents with folders, recent files and Ask about it; Made by agents as cards with the agent's face; Skills with revisions, "Edited by you" and Try) is built and seen in the running app (merged, PR #103); **Last steps (17 Dec 2026):** the icon column's pins (right-click, drag, first launch pins Code or Marketing), our own marketplace (Agents, Skills, Connectors and App templates) and the new lock screen with Finish in your browser and the first-launch card are built and seen in the running app, on branch `claude/layout-v3-market-signin`; layout v3's build order (§86.12) is complete once it merges. Next: the owner tries it and confirms §86. **19 Dec 2026:** the UI overhaul v3 (dark theme, AA gradient, Lucide, composer row, context meter, avatars, activity timeline; decisions §94–§98) is built on `claude/ui-overhaul-v3`. Next: the owner reviews it and confirms §94–§98. **Learning first and the talk bar (19 Dec 2026):** decisions §100 items 1–8 built and seen in the running app; a real spoken request waits for the owner. **Before release (22 Dec 2026):** a look over the agent found four gaps; two are closed on `claude/retries-and-compaction` (decisions §107): a busy provider is asked again, and a long chat is compacted by itself and with Compact, both paid like any step (no credits, no summary); the real-model test passes 18 of 18 on the default protections. Next: the owner tries Compact and confirms §107; then signing and the production addresses.
**Now:** **31 Dec 2026:** a designed scene's HTML has no size cap (decisions §118). **Phase 17 started (27 Nov 2026):** teams, roles, the audit log, the per-seat Team and Agency plans, shared agents and apps, built and tested end to end in memory (decisions §68); prices, white-label rules and a real team of three wait for the owner. phase 7 is done (21 Nov 2026), apart from what waits outside the code: the GitHub App's client ID, Modal's answer (cloud sandboxes), a Mac (Seatbelt) and remote coding tasks (phase 15). Phase 5 waits for code signing (the owner starts on Monday 23 Nov 2026), a Mac, a clean Windows machine, the 14-day offline test and, once paying, Clerk Pro. **Phase 8 started (21 Nov 2026):** its first part works in the built app: make a web app, a plan you approve, the build, checks in Chromium, Firefox and WebKit at three sizes, fixes, a test report, versions and a live preview. **Since then (21 Nov 2026):** Save to GitHub, ZIP export, more test conditions, starters and a brand kit, visual edit and Cloudflare publishing are built, and the five sample apps all pass. **Phase 9 started (21 Nov 2026):** the phase-start review is recorded (decisions §57), and mobile apps with Expo work in the built app: made and built by Titan, previewed and tested at phone sizes, and opened on a phone with Expo Go; a laptop check says what's needed for the emulator, clean-Windows tests and desktop apps. **Phase 10 started (22 Nov 2026):** sidebar apps work in the built app: Titan built an Inventory and a CRM that reads the inventory's items, both run sandboxed in the sidebar with their data on the laptop, and Titan answered a question across both (phase 10's check, seen working; decisions §58 to be confirmed). **Since then (22 Nov 2026):** `titan.ai`, another target per project and the sync core are built and seen working; phase 10 is done apart from sync's transport, which needs phase 15's device keys. **Phase 11 started (22 Nov 2026):** agents as files, built-ins with clone and edit, the Agents form, parts handed between agents, Titan making agents and skills, smart routing and Compare work in the built app (phase 11's check seen working; decisions §59 to be confirmed); images and video are built too, a real image seen made; phase 11 is done and merged. **Phase 12 started (22 Nov 2026):** the phase-start review is recorded (decisions §60), and the QA tester and the SEO agent work in the built app: both ran end to end on a real public site and their reports downloaded as PDF, Word and Excel (phase 12's check, seen working). Search Console waits for our Google sign-in app; keyword data on the user's own account comes later. **Phase 13 started (24 Nov 2026):** the phase-start review is recorded (decisions §61), and schedules in plain words, web watches and recordings that replay without AI work in the built app: a recorded task replayed on a schedule (the first half of phase 13's check, seen working). The law watcher on a real change in a law page isn't seen yet (it needs a day between checks); computer use and recording other desktop apps aren't built. **Since then (24 Nov 2026):** triggers (a new file in a folder starts a task), ready-made schedules, and watches that read feeds (EUR-Lex through its official RSS) or read in the browser are built and seen working. **Phase 14 started (24 Nov 2026):** the phase-start review is recorded (decisions §62), and the brand kit, a content calendar of ready-to-post posts with Copy and open and "Time to post" reminders, and promo videos drawn on the laptop work: from a small company site the Video maker made a video with a voiceover in two shapes and the Marketing agent a month of posts (the first half of phase 14's check, seen working). Then campaign reports, tracked links, ad drafts (a paused Google Ads Editor file and a Meta sheet), lead finding and review watching were added and seen working. **Since then (25 Nov 2026):** newsletters and sequences through the user's own Brevo or Postmark account, visits of published sites counted in the user's own Cloudflare account, and AI clips and camera moves in the video studio are built (decisions §63); **since 17 Dec 2026 the drag-and-drop timeline editor too (§87)**, so everything phase 14 plans is built; its check still waits for a real post on two platforms. Still to see: a real newsletter send, a real post published from its reminder on two platforms (the phone's share sheet waits for phase 15), and a published site counting visits. **Next step:** the owner watches a real law page over a few days and records something by hand; then the decision on computer use, or Search Console (phase 12). Waiting on the owner: the real Save to GitHub and Cloudflare publish (phase 8's check), trying a mobile app on a phone, and turning on Windows Hypervisor Platform and Windows Sandbox; then the Android emulator and Tauri desktop apps. Netlify waits for our OAuth app; Vercel, Convex, Expo (EAS) and BrowserStack for written answers. Production waits (§52). **Phase 15 started (25 Nov 2026):** remote control, Telegram, Slack, the phone's notifications and share sheet, and schedule results built (decisions §64); Discord waits for its policy to be read; WhatsApp, sync's transport and the native app are still to build; the check through the real services waits for Clerk Pro, the owner's bot and phone. **Phase 16 started (26 Nov 2026):** the review and decisions §66 (to be confirmed); the first part is built: `titan.json`, the marketplace's listing from the GitHub topic `titan117-addon` and its `/marketplace` page, installs pinned to a commit with the licence, OSV and secret checks on one laptop-only card, tool add-ons in a QuickJS sandbox, versions and rollback, safe mode and the core-is-off-limits checks; Titan made a working tool and installed a community agent with Claude Haiku 5.5. Fork and publish, installs and ratings, other hosts and the portal's screen come next. **Desktop layout v2 (27 Nov 2026):** the new desktop look with the Azure accent is built and seen in the built app (decisions §67, to be confirmed); a live approval in the new look is still to see. **Ask about the screen (15 Dec 2026):** built and seen working in the built app (decisions §80, to be confirmed); an answer from a real model about a picture is still to see. **Layout v3, first step (16 Dec 2026):** the frame, the icon column and Settings as a full screen are built and seen in the running app (decisions §86.12, to be confirmed); **Second step (16 Dec 2026):** the Chats list panel (search, All and Needs you with approvals answered there, folders as cards) is built and seen in the running app (merged); **Third step (16 Dec 2026):** Automations as a calendar (Day, Week, Month and List, a menu on an empty time with its short form, past runs with ✓ or ✗, kinds to hide, "Runs on an event") is built and seen in the running app (merged, PR #101); **Fourth step (16 Dec 2026):** Recordings as its own screen (Record your steps, a replay with a mark per step from the last run, steps as editable lines with what changes each run marked, Run now, Schedule into Automations' form, the browser profile named, Saved logins beside them) is built and seen in the running app with a real recording made, edited, replayed and scheduled (merged, PR #102); **Fifth step (16 Dec 2026):** the Library (Documents with folders, recent files and Ask about it; Made by agents as cards with the agent's face; Skills with revisions, "Edited by you" and Try) is built and seen in the running app (merged, PR #103); **Last steps (17 Dec 2026):** the icon column's pins (right-click, drag, first launch pins Code or Marketing), our own marketplace (Agents, Skills, Connectors and App templates) and the new lock screen with Finish in your browser and the first-launch card are built and seen in the running app, on branch `claude/layout-v3-market-signin`; layout v3's build order (§86.12) is complete once it merges. Next: the owner tries it and confirms §86. **19 Dec 2026:** the UI overhaul v3 (dark theme, AA gradient, Lucide, composer row, context meter, avatars, activity timeline; decisions §94–§98) is built on `claude/ui-overhaul-v3`. Next: the owner reviews it and confirms §94–§98. **19 Dec 2026:** computer use's speed and reach (session B of §100: the timing log, more phrases and lines, pointer tolerance, `find`) is built on `claude/d100-computer-use-274ebd`; a real run with a model and the timing table's numbers wait for the owner.

## Phases

| # | Phase | Status | Started | Finished |
|---|---|---|---|---|
| 0 | Setup | Done | 9 Nov 2026 | 14 Nov 2026 |
| 1 | Engine core | Done | 14 Nov 2026 | 14 Nov 2026 |
| 2 | Accounts and money | Done | 15 Nov 2026 | 15 Nov 2026 |
| 3 | Titan and memory | Done | 15 Nov 2026 | 15 Nov 2026 |
| 4 | Web search and artifacts | Done | 15 Nov 2026 | 19 Nov 2026 |
| 5 | Install and setup | In progress | 15 Nov 2026 | |
| 6 | Folder agent | Done | 16 Nov 2026 | 20 Nov 2026 |
| 7 | Coding engine and code builder | Done (except what waits outside the code) | 20 Nov 2026 | 21 Nov 2026 |
| 8 | App builder: web | In progress | 21 Nov 2026 | |
| 9 | App builder: mobile and desktop | In progress | 21 Nov 2026 | |
| 10 | Sidebar apps | Done (sync's transport built in phase 15, 26 Nov 2026) | 22 Nov 2026 | 22 Nov 2026 |
| 11 | Agent builder | Done | 22 Nov 2026 | 22 Nov 2026 |
| 12 | QA and SEO agents | In progress | 22 Nov 2026 | |
| 13 | Automation | In progress | 24 Nov 2026 | |
| 14 | Marketing and video | In progress | 24 Nov 2026 | |
| 15 | Remote and channels | In progress | 25 Nov 2026 | |
| 16 | Marketplace | In progress | 26 Nov 2026 | |
| 17 | Teams and plans | In progress | 27 Nov 2026 | |
| 18 | Beta and launch | Not started | | |

## Log

Each entry: date, phase, what was done, and anything left open. One entry per piece of work, not per commit.

### 31 Dec 2026 · Phase 14: optional design pass that asks first (decisions §118, batch 9)

- `video_design_pass` asks every time, shows the contact sheets, and tells the model to rewrite HTML that fails the look. Luna stays the cheap draft. No paid run.
- **Checks:** `test/video-review.test.ts`, 18 passed; `pnpm typecheck` passed. ESLint on the changed files: 0 errors.

### 31 Dec 2026 · Phase 14: full-size preview, click a piece, inner timeline (decisions §118, batch 8)

- The preview is full size. A click can pick a picture or a button as well as text. A selected scene has its own Start, Middle, End and scrubber. Scene code still never runs in the app window.
- **Checks:** `test/video-fix.test.ts`; `pnpm typecheck` passed. ESLint: 0 errors; the hook warnings in `VideoStudio.tsx` were already there.

### 31 Dec 2026 · Phase 14: OFL fonts and a rebuilt product piece (decisions §118, batch 7)

- Inter, Source Serif 4, Barlow Condensed and IBM Plex Mono ship with the app. The hero beat prefers a rebuilt piece of the product.
- **Checks:** `test/video-type.test.ts`, `test/video-parts.test.ts`, `test/video-scenes.test.ts`, `test/scene-plan.test.ts`, `test/video-script.test.ts`, `test/video-formats.test.ts`, 90 passed.

### 31 Dec 2026 · Phase 14: a send-back shows the contact sheets (decisions §118, batch 6)

- When the build sends a video back, the model gets the beats, the cuts and the phone-size frames as pictures, and is told to look.
- **Checks:** `test/video-review.test.ts`, `test/tool-denials.test.ts`, 175 passed.

### 31 Dec 2026 · Phase 14: a ready part is a starting file the agent may edit (decisions §118, batch 5)

- Filling a part still writes the page. HTML sent with the part is kept. A hero beat may be a designed scene of its own.
- **Checks:** `test/video-parts.test.ts`, `test/video-scenes.test.ts`, 38 passed.

### 31 Dec 2026 · Phase 14: the planner leaves out the layouts the frames still shipped (decisions §118, batch 4)

- Three numbers, three cards, a laptop mockup and three fast cards are used only when the line asks. A caption that repeats the spoken line is a must-fix.
- **Checks:** `test/scene-plan.test.ts`, `test/video-review.test.ts`, `test/video-motion.test.ts`, `test/video-loose-ends.test.ts`, `test/video-labels.test.ts`, 69 passed.

### 31 Dec 2026 · Phase 14: rewrite only a selection (decisions §118, batch 3)

- In Code, select a stretch and **Rewrite only this**. On Picture, pick an element or mark a part. The Video maker is asked to change only that; the user keeps or drops the proposal.
- **Checks:** typecheck; `test/video-fix.test.ts`, 20 passed.
- **Not tried with a model:** that spends credits.

### 31 Dec 2026 · Phase 14: Picture and Code in the video editor (decisions §118, batch 2)

- A designed scene has **Picture** and **Code**. Code shows its HTML. **Apply** runs the sandbox check and the scene check; a scene that fails is not kept. The scene's code still never runs in the app's window.
- **Checks:** typecheck; `test/video-scenes.test.ts` and `test/video-parts.test.ts`, 37 passed.
- **Not seen in the running app yet:** the owner is away; a look at Picture and Code waits.

### 31 Dec 2026 · Phase 14: a designed scene's HTML has no size cap (decisions §118)

- **The owner's word:** "let's remove this 60kb limit ok? no limit". `MAX_PAGE_HTML` (60 KB a scene) and `MAX_PAGES_HTML` (400 KB a video) are gone. Empty HTML, a network address, a frame and more than six pictures are still refused.
- **Checks:** `test/video-scenes.test.ts`, 28 passed: a scene of 80 KB is kept, and eight such scenes in one video.
- **The remade plan** is in decisions §118: Picture and Code in the editor, rewrite of only a selection, HTML as the film. Not built.

### 31 Dec 2026 · Phase 14: the three layout faults of the fourth paid run (decisions §117.1, no cost)

- **Label on the page's words:** every "app" part ties its label to its area, on a side where the capture has nothing written (read from its pixels); with no free side, the least written place and a line to the area. New must-fix in the scene check for hand-written scenes: `label_covers`.
- **Label far from its area:** no part draws a label at the top of the frame any more (`pull-back` and five others did); `pull-back` keeps its area ringed. `promo_video` ties labels to areas by their words (`tieLabels`).
- **Sparse section in an empty frame:** the first line on a sparse capture takes `words-and-shot` even when the plan gave that part to a later line; `picture_leaves_empty` finds a lone capture with little in it, in any shape.
- **Checks:** `pnpm test` "2465 passed | 7 skipped"; `test/live/video-labels.live.ts` "1 passed" (nine cases in both shapes, frames looked at); typecheck and eslint on the changed files pass.
- **Not run, on the owner's word:** the whole render suite and the benchmark. Not proven with a model.

### 31 Dec 2026 · Phase 14: the fourth paid benchmark, GPT-6 Luna only, on the owner's yes ($0.055)

- **Result:** 4 of 4 jobs, 33 steps, 9 minutes, no failed tool call (`test/live/results/video-bench-live-117d-2026-12-31.md`). The presentation is 46 seconds in two shapes for 0.6 cents.
- **By eye:** captures whole and cropped; a label covers the bakery's headline, the pricing label is not by its card, and a sparse section in portrait is small in a white frame.
- **Not run, on the owner's word:** the render suite and the dry benchmark.

### 31 Dec 2026 · Phase 14: the moods play through the sound font; its fetch step and notice; the unit tests of three batches run

- **Heard by the owner:** all twelve moods were rendered through `MuseScore_General.sf3` to 30-second files, under a second each; the owner listened and said to carry on.
- **Fetch step:** `pnpm fetch:music` (`scripts/fetch-music-font.mjs`) downloads the sound font before a build and keeps it only when its size and SHA-256 match the file checked. It is not wired into the build commands, like the Microsoft redistributable.
- **Notice:** the sound font's licence file is in `resources/THIRD-PARTY-NOTICES.md` in full.
- **Tests:** `pnpm test` gives "2450 passed | 7 skipped", the first run since the loose ends, the entrances and the music were written. The render suite and the dry benchmark are still not run.

### 31 Dec 2026 · Phase 14: the sound font is on the laptop; the shelf's tracks need a sign-in (decisions §117.9)

- **Sound font:** `MuseScore_General.sf3` (MIT, 39.9 MB) downloaded on the owner's yes to `resources/music/`, kept out of git; its licence text is committed beside it.
- **Tracks:** none. The Free Music Archive answers every download with its sign-in page.
- **Not done:** no mood has been played through the font or heard; no step fetches the font before a build; the licence text is not yet in `resources/THIRD-PARTY-NOTICES.md`.

### 31 Dec 2026 · Phase 14: music by mood and a shelf of public-domain tracks (decisions §117.9, no cost, no model)

- **Not run:** on the owner's word no test, render suite or benchmark was run. It passes `pnpm typecheck` and eslint (0 errors on the changed files) only. `test/video-moods.test.ts` was written and never executed, and no sound was heard.
- **Moods:** twelve scores in `src/shared/music-moods.ts`; `arrange` gives one video a thin start, a lift at a scene change and a landing on the home chord before the last frame. `"music"` takes a mood's name; the four beds keep theirs.
- **Sound font:** `src/engine/lib/marketing/music-font.ts` plays the notes with `spessasynth_core` (Apache 2.0, added to `package.json`) through a sound font file when one is in the data folder's `components/music/` or the app's `resources/music/`. None is shipped: until the owner approves `MuseScore_General.sf3` (MIT, 40 MB) a mood is played by a bed at the mood's tempo.
- **Shelf:** `resources/music/shelf.json` and `PROVENANCE.md` list twelve CC0 tracks with page, licence and day; no file is downloaded, and a track is offered only when its file is there. `"shelf"` picks by mood and length, cut or repeated to fit.
- **Build:** a mood or a shelf track is made after the scenes are timed (`fit` in `music.ts`, used in `service.ts`), for the video's exact length.
- **Editor:** "More music" under the beds, with the track's credit; route `video-music-shelf`.
- **Video maker:** the script's ready call names the mood (`scriptMood`); one sentence of `agents.ts` changed, none added.
- **Packaging:** `resources/music` ships beside the archive (`electron-builder.yml`), and the engine is told where (`TITAN117_MUSIC_DIR`).
- **Left for the owner:** approve the downloads, run the tests, listen (owner checklist).

### 31 Dec 2026 · Phase 14: the loose ends of the livelier videos (decisions §117.1, no cost, no model)

- **Not run:** on the owner's word no test, render suite or benchmark was run for this batch. It passes `pnpm typecheck` and eslint (0 errors) only. The tests written for it, `test/video-loose-ends.test.ts` and one changed line in `test/video-motion.test.ts`, have never run.
- **Square:** a square video takes the phone twin (`takesTwin` in `src/shared/video.ts`); the scene panel says so.
- **Editor:** "Arrives" and "Leaves" on a scene, "Chosen for you" by default; the video's transition leaves a hand-set exit alone (`setSceneEnter`, `setSceneLeave`, `scenesForTransition`). The entrance code moved to `src/shared/video.ts`.
- **Fix handed back:** `video_fix_propose` gives the scene its phone twin at once, and keeps the one it had for the same capture.
- **Sounds:** a whoosh follows the scene's own `leave`.
- **Sparse captures:** a later line on a capture already set in type gets its next words on `word-rise` or `headline-slam`, no camera.
- **Devices:** `laptop-frame`, `browser-tabs` and the laptop of `phone-and-laptop` fit the page to the screen's width, or show the named area whole; a short page stands on its own colour.
- **Short wide capture:** a picture scene's card is made taller in the page's own colour.
- **Dry benchmark:** its checks read none of the new fields and were left; its send-back counts are unverified.
- **Left open:** all of it is unseen in a frame and in the running app. Owner checklist: run the suites and the dry benchmark.

### 31 Dec 2026 · Phase 14: the editor draws the phone twin, sparse sections in our own type, entrances and exits (decisions §117.1, no cost, no model)

- **Editor:** what an upright video shows is kept with each scene (`upright`) and swapped in by one function, `sceneIn` in `src/shared/video.ts`, for the build, the editor's preview and the editor's render; the scene panel says which picture a shape shows.
- **Sparse sections:** a captured section with only a heading and a line becomes the new part `words-and-shot` (108 parts): the words in our own type, the capture small beside them.
- **Entrances and exits:** `"enter"` on a part scene (seven kinds, one place in the part runtime) and `"leave"` on any scene (one of our transitions); the plan chooses both, never the same twice in a row.
- **Checked:** `pnpm test` (2430 passed), typecheck, and `test/live/video-motion.live.ts` alone (3 passed). On the owner's word the whole render suite and the benchmark were not run.
- **Open:** square still shows the desktop capture; no editor control for one scene's entrance or exit; nothing here has run with a model.

### 30 Dec 2026 · Phase 14: livelier videos after the third paid run (decisions §117.1, no cost, no model)

- **Portrait:** `page_capture` saves a phone-size twin with every desktop capture, and an upright video shows the twin by itself, its areas and camera stops moved to the same words (`scene-shape.ts`).
- **Empty space:** a captured part is cut to its content and taken no wider than 2,000 points; the camera, in a plan and in a part, never cuts what stands beside the thing shown.
- **Variety:** layout families; never one twice in a row; one picture shown several ways; areas marked in turn; the site's photos in scenes of only words.
- **Review:** `same_layout` and `capture_words_small`, each with the scene to copy.
- **Checks:** `pnpm test` 2416 passed; `pnpm eval:video-scenes` 153 passed and 1 failed in the whole run (the reference-video test found one cut too many; alone it passes, 2 of 2); dry benchmark 6 of 6 (presentation 6 steps, nothing sent back).
- **Still poor:** the laptop part cuts a capture at its sides; a site with no phone layout is small in an upright video; the editor's upright preview uses the desktop picture. Not run with a model.

### 30 Dec 2026 · Phase 14: the third paid benchmark, GPT-6 Luna only, on the owner's yes ($0.05)

- **Result:** 4 of 4 jobs, $0.048, 34 steps, 7 minutes (`test/live/results/video-bench-live-117c-2026-12-30.md`); the second run was 3 of 4, $0.096, 61 steps, 17 minutes.
- **The short path is taken:** the presentation is 8 steps and 0.4 cents; no `video_parts` call in any job.
- **By eye:** whole, readable pages in a card; still mostly empty page sections, a plan's card cut at the edge, a small unreadable band in portrait, and the same card scene after scene.
- **Next:** a phone-sized capture for portrait, crop a capture to its content, and more variety between scenes.

### 30 Dec 2026 · Phase 14: what the second paid run found, fixed (decisions §117.1, no cost, no model)

- **The three faults.** `page_capture` matches words without punctuation or case and takes the nearest section to a loose ask, saying which; `promo_video` names a missing file, its scene and the files that are there; a part reports every field of every scene at once and fits words up to a fifth too long.
- **Framing.** A capture's camera keeps it readable, shows at least three quarters of its width and puts the frame's edge between lines of words, in parts and in picture scenes. Two new findings with a fix to copy: a capture cut off, a phone's capture with empty sides. The calendar part's heading comes with the card.
- **One call.** The approved script keeps its scenes and answers with one ready `promo_video` call (no scenes; "words" only where something is left to write). The plan finishes itself: photos, one camera over a picture several lines show, the ending from the brand kit, each scene checked in every shape asked for. The Video maker has its eight tools from the first step.
- **Fixes written to copy** offer a part only when the line names it, and split a screenshot scene onto the same picture.
- **Checked:** `pnpm test` 2402 passed, 7 skipped (150 files; 19 new tests in `test/video-run-30dec.test.ts`, with the run's own strings); `pnpm eval:video-scenes` 153 passed (three new cases on the benchmark's sites); dry `pnpm bench:video` 6 of 6 (the presentation in 6 tool calls, sent back once in portrait and made on the second call; pricing in 3; the bakery in 4; Luna took 23, 18 and 16 steps; two dry-only jobs are sent back on purpose); typecheck clean; lint 0 errors.
- **By eye** (the dry run's stills and the new sheets in `test/live/results/video/run30-*`): in landscape the pages are readable and the thing a line names is whole; the pricing camera goes Starter, Pro, Team; the calendar's heading is there from the start. Still cut by the frame's edge in places: the card beside the one named, the end of a long headline, the page inside the laptop part.
- **Not proven with a model.** Whether Luna sends the one call needs a paid run (owner checklist).
- **Not solved:** what stands beside the named thing can still be cut; a desktop capture in a portrait video is readable or whole, not both (it needs the phone's capture for that shape) and its picture scenes leave ground above and below; the other card parts were not gone through.

### 30 Dec 2026 · Phase 14: the second paid benchmark, GPT-6 Luna only, on the owner's yes ($0.10)

- **Result:** 3 of 4 jobs, $0.096, 61 steps, 17 minutes (`test/live/results/video-bench-live-117b-2026-12-30.md`). Cost, steps and time are the same as the first run: the one-call path is there but Luna mostly did not take it.
- **Failed:** the pricing job, one check of 13 (no camera stops on the pricing picture); it passed in the first run.
- **By eye:** real pages are now in the videos, but captures are cut off at the frame's edge or sit small in an empty frame.
- **Faults found, not fixed:** `page_capture` refuses a section it then lists; `promo_video` fails with a file not found; a part's length limit is reported one field a build.
- **Next:** fix those three, and make the script's handed-back scenes the thing the model sends on.

### 30 Dec 2026 · Phase 14: a video in the shape of one the user likes (decisions §117.8, no cost)

- **A new tool, `video_like`.** It takes an MP4 or WebM in the allowed folders (100 MB at most, the first 180 seconds) and asks nobody: it only reads. A link is refused; nothing is fetched and no model is called.
- **How it reads.** The laptop's Edge or Chrome opens the file in a page of ours that reaches nothing and looks at it every tenth of a second. Only a picture of 24 by 14 pixels and four measures a look leave the page, and the sound as one channel. No frame of the original is kept.
- **What it answers,** in about 500 tokens for a short video: the cuts, and for each shot its length, movement, light, main colours and kind (words or shapes on a plain ground, a screen, a photo or footage, or unsure); the sound's beat and whether speech is likely; then the lines of a script in that shape, each with how many words fit and one of our parts. `video_script` makes them scenes, so the user still approves the script. Every answer says that only the shape is taken.
- **Checks:** `pnpm test` "Tests  2383 passed | 7 skipped (2390)"; `pnpm eval:video-scenes` "Tests  150 passed (150)", with the new `test/live/video-like.live.ts`: a 9.5-second video made by our renderer with three cuts is read back in the real browser (the test takes about 26 seconds with the making of the video), every cut found at its tenth of a second, the beat of 120 a minute heard, four lines handed back. Typecheck passes; lint is clean on the changed files.
- **Not done or not checked:** no real advert, screen recording or talking person was tried, so the kind of a shot and "speech likely" are unproven on real files (owner checklist). No sheet of frames and no count of words on screen, which the decision named (noted there). No button in the editor: it has no way to start a request. No model was run, so it is not shown that a cheap model follows the script it is handed.

### 30 Dec 2026 · Phase 14: a product behind a sign-in, shown by the user (decisions §117.6, no cost)

- **A new tool, `app_show`.** One question naming the site, answered on the laptop only. A visible Edge or Chrome window opens on a profile of the task's own; the user signs in themself and presses **I’m signed in** on a card in the app. Titan types nothing there and reads nothing typed there.
- **Then the agent walks it** (`steps`, as in `page_walk`), where every request but a GET is refused, **or the user shows it:** each of their clicks, up to 10, is held, its screen pictured, and made again at the same spot. A click in a form with a password, into a field, or made with the keyboard is left alone and not kept.
- **What comes back** is what `page_walk` gives: the pictures (in `marketing/brand/app`), where each click was, and `click-through` scenes to copy, two of them for more than five clicks. The agent is told to say that the names and figures on screen will be in the video. The task turns private.
- **The profile** is `show-profiles/<task>` under the app's data: kept for the task, deleted when the task ends, and every one left is deleted when the engine starts.
- **Checked:** `pnpm test` "Tests  2367 passed | 7 skipped (2374)"; `pnpm eval:video-scenes` (the real browser) "Tests  148 passed (148)"; typecheck passes; lint has no error in these files. The live test serves a small site with a sign-in page and plays the user with its own code: the sign-in is the only thing sent during the agent's walk, its click on "Delete all" sends nothing, a password field is refused, and three clicks by the user come back as three steps and four pictures.
- **Not checked:** a real product, a visible window with a person at it, a sign-in through Google, a second tab or a pop-up. On the owner checklist.

### 30 Dec 2026 · Phase 14: the user's own footage, and file buttons in the editor (decisions §117.4 and §117.5, no cost)

- **A clip keeps its sound.** `"sound": "keep"` (the music dips under it as under a voice), `"quiet"` (under the voiceover) or `"off"`. The laptop's own browser opens the clip's sound, as it does a music file; our code mixes it into the one track. No FFmpeg.
- **One file, several scenes.** A clip scene takes `"from"` and `"to"`; the editor has **Cut in two at the playhead**. Where the same clip carries on over a cut, nothing fades, moves or sounds there, and its own sound has no gap.
- **Our graphics over a recording.** A designed scene or a ready part takes `"under"`: the clip. It is drawn with no ground and laid over the footage, in the video, the review and the editor's preview. Four parts made for it, the new group `overlay`: `lower-third`, `callout-note`, `corner-badge`, `highlight-box`. 107 parts in all.
- **The review sends back** a piece that runs past the end of its clip, a clip's sound kept under a spoken line, sound asked of a clip that has none, and a hand-written scene that paints over its clip; each with the change to make.
- **File buttons in the editor:** a picture, a clip, your own music, and a clip under a designed scene. The app's shell opens the system's dialog, so the window never names a path; a file outside the allowed folders is copied into `marketing/media` of the first one through the folder rules, and the editor says where.
- **Checked:** `pnpm test` "Tests  2362 passed | 7 skipped (2369)"; `pnpm eval:video-scenes` (the real browser) "Tests  145 passed (145)", with the four new parts in all three shapes; typecheck passes. In the live run a clip made in code (green, with a tone) is played as one piece and then with a name over the next piece; the video that came out was played back: the clip shows under the part, the part's plate is drawn, the tone is heard through both pieces and not after.
- **Not checked:** the buttons were not pressed in the running app: built from source it asks for a sign-in, which is the owner's. The editor's preview does not play a clip's own sound. No phone recording was tried. On the owner checklist.

### 30 Dec 2026 · Phase 14: after the paid run: the script hands back the scenes, lists in one call, and a video of mostly words is sent back (decisions §117.1 and §117.2, no cost)

- **Fewer steps for a cheap model.** `video_script`, once approved, answers with every line as a scene: a ready part chosen by what the line shows, its length, and the areas of a screenshot named in "shows" read and filled in. `video_parts` takes `scenes`, `picture_areas` takes `pictures`, `page_capture` takes `captures` (one question naming every page and part). The shortest path is five calls: `brand_from_site`, `brand_save`, `page_capture`, `video_script`, `promo_video`. New file `src/engine/lib/marketing/scene-plan.ts`.
- **What a step reads, in characters, before and after:** the marketing tools' descriptions 34,900 and 32,844; the Video maker's instructions 11,626 and 10,136. Small: the rules of a designed scene stood in two tools. The rest of a step is the tool answers before it, so the saving is in steps (GPT-6 Luna took 29 for the presentation, about 25,700 tokens read a step). A fix shared by two findings is written once in a send-back. The engine does not shorten old tool answers; not done.
- **Not a slideshow of words.** The build sends back: a video where more than a third of the scenes, or two in a row, are only words (must fix with a picture at hand, the part over that picture written out; should fix without one); words on screen that are most of the spoken line, compared by words; a designed scene whose content sits in under about a third of the frame. A split scene's second half is a part that shows something where one fits.
- **The site's own pictures:** `brand_from_site` keeps up to five larger pictures of the pages it reads in `marketing/brand/photos` and names each by its alt text. New part `photo-band` (a photo full frame, words on a card): 103 parts. `headline-slam` and `word-rise` grow a short headline in a wide frame.
- **The free dry run (no model):** 4 of 4 again, 21 steps and 430 s (21 steps and 442 s before). The bakery job is now built from the scenes the script hands back: 5 steps where it took 6, not sent back, a photo in its first scene. The scripted agent never looked parts up, so its count says little; the gain is for a real model and is not measured.
- **Found on the way:** a long task is handed to the model as one record, and the dry agent read all of it as the last answer; it now reads the last answer only. The benchmark's JSON keeps what each send-back said and the characters the tools answered.
- **Checks:** `pnpm test` "Tests  2346 passed | 7 skipped (2353)"; `pnpm typecheck` passes; lint clean on the touched files; `pnpm eval:video-scenes` "Tests  140 passed (140)"; `pnpm bench:video` (dry) 4 of 4.
- **Open:** no model has been through it; a second paid run with GPT-6 Luna is on the owner's checklist. Photos are found only as `<img>` on the pages read. The benchmark's bakery site now has a picture (drawn in code), so that job is not like for like with the run of 30 Dec.

### 30 Dec 2026 · Phase 14: the paid benchmark with GPT-6 Luna and Claude Opus 5.5, on the owner's yes ($1.77)

- **GPT-6 Luna: 4 of 4 jobs**, $0.095, 62 model steps, 17 minutes (presentation 612 s, fix-scene 31 s, pricing 128 s, bakery 229 s). Videos of 31 to 41 seconds for 2 to 4 cents, with caption files. On 26 Dec it was 3 of 4; the pricing job (a picture that fills the frame and moves to each plan) now passes.
- **Claude Opus 5.5: 0 of 3**, $1.67. Each run ended as "stopped" at the benchmark's $0.50 a run: presentation ($0.57) and bakery ($0.59) before a video, pricing ($0.51) just after its video (11 of 13 checks; it used no picture with camera stops). Fix-scene was skipped, having no presentation to fix. Not a fault of the build: the model costs about sixty times Luna for what it reads.
- **The self-fix loop with a real model:** every video sent back came back changed (the check passed in all seven runs that built). Tool calls refused along the way and then put right: a part's word one letter too long, a capture named by words not on the page, a walk with no step.
- **By eye (five frames a video, `test/live/results/video/bench-live-117/`):** readable and tidy; plain. Scenes of one line of words on a dark ground, words on screen that repeat the voice, no picture of the bakery in the bakery's video. Nobody has watched them play or listened.
- **What it says to do next:** fewer steps and less read at each one (parts for every scene found in one call), and a review that sends back a video that is mostly words.
- Report: `test/live/results/video-bench-live-117-2026-12-30.md` and `.json`.

### 30 Dec 2026 · Phase 14: 35 more ready parts, 102 in all (decisions §117.7, no cost)

- **Two new groups:** proof (`review-card`, `toast-drop`, `chat-thread`, `stars-score`, `quote-wall`, `phrase-swap`, `name-pills`, `post-card`, `award-stamp`) and steps (`steps-in-turn`, `roadmap-line`, `calendar-pick`, `reasons-count`, `ask-answer`, `cross-out-list`, `them-us`).
- **Numbers:** `ring-percent`, `bar-race`, `plans-side`, `one-figure`, `progress-steps`, `ticks-table`, `pie-slices`, `count-down`. **A screenshot in a device (group app):** `phone-frame`, `laptop-frame`, `browser-tabs`, `phone-and-laptop`, `screen-slide`, `screen-cards`. **Code (group product):** `terminal-run`, `code-lit`, `diff-lines`, `api-call`, `command-palette`.
- All our own code; nothing copied, so `SOURCES.md` is unchanged. The Video maker's instructions name the new groups.
- **Checks:** the parts' unit tests 9 of 9; `pnpm eval:video-scenes` 133 of 133, every part in landscape, portrait and square in the real browser; `pnpm typecheck` passes.
- **Not done, not known:** no model has used them (the paid run of the same day says whether one reaches for them). Nobody has looked at the frame sheets; `plans-side`, `bar-race`, `them-us`, `roadmap-line`, `terminal-run`, `steps-in-turn` and `quote-wall` were made larger just before the last run. The parts for footage wait for §117.4.

### 30 Dec 2026 · Phase 14: what a video can be saved as: caption files, 60 frames a second, 4K, a GIF and pictures with no ground (decisions §117.3, no cost)

- **Caption files:** `promo_video` writes a `.vtt` and a `.srt` beside each MP4 when something is read aloud and captions are on (`caption_files: false` for none): the same groups of words as on screen, at the same moments. The editor saves them beside the MP4 under the name chosen in the save window and says so.
- **60 frames a second and 4K:** `fps: 60` and `size: "4k"` on `promo_video`, and "Size and smoothness" in the editor; kept on the video's look only when chosen. A 4K video is the same scenes at twice the size (layouts on a larger canvas, designed scenes shot at twice the pixels with their page still 1080p wide). The H.264 level follows the picture. The browser is asked first: where it can't encode 4K the video is made at 1080p, then at 30, and the result says so. Reviews, checks and the preview stay at 1080p.
- **A GIF by our own writer** (`gif.ts`, no library): `also: ["gif"]` or "Other files → A GIF". One palette for the file by median cut, only the box that changed in each frame, looping; 15 a second, 720 px wide, the first 30 seconds.
- **Pictures with no ground:** `also: ["overlay"]` or "Other files → Pictures with no ground": every designed scene as PNG pictures with transparency, a folder a scene in one ZIP with a read-me, to lay over footage in another editor. A part's ground and glow are taken away; a ground of the agent's own is marked `data-ground`. 30 seconds and 400 MB at most; a video with no designed scene says so and is still made.
- **A transparent video file is not possible here:** this laptop's browser answers "not supported" for VP9 with transparency, and H.264 has none. Nothing more was built for it.
- **Measured in the real browser on this laptop (a 5-second video, 3 seconds of it a designed scene):** 7.6 s to make at 1080p and 30; 12.8 s at 60; 11.4 s in 4K (3840×2160, encoded and played back); the GIF 6.7 s and 0.27 MB; 120 pictures with no ground 9 s and 3.4 MB.
- **Checks:** `pnpm test`: 2332 passed, 7 skipped, 1 failed (`test/events.test.ts`, a sign-in test that timed out in the full run and passes alone, 25 of 25; not touched by this work). `pnpm typecheck` passes. `pnpm eval:video-scenes` now runs two files: 139 of 139 (the six new cases in `test/live/video-formats.live.ts`, and the other batch's new parts).
- **Not done:** 4K at 60 was not tried; the brand kit keeps no size or rate; a GIF and the pictures come from the 1080p picture; nothing tried on a Mac; nobody but the checks has looked at the files (owner checklist).

### 30 Dec 2026 · Phase 14: the build reviews itself and sends a video back with the fix written out (decisions §117.1 and §117.2, no cost)

- **`promo_video` runs the whole-video review before it draws anything,** in every shape. What must be fixed sends the video back, twice at most; what should be fixed rides along the first time and sends a video back once when alone; what could be better never does. The third call makes the video and says in plain words what is still wrong, for the user. A video sent again unchanged is made (the same call three times would stop the task as a loop). The count is kept for the approved script, or for the name in that chat, and starts again once the video is made. `video_review` still works alone.
- **The fix is something to copy:** a ready part with its areas read from the screenshot on the laptop, a long scene cut in two with both halves of its line, an ending part, the exact `"seconds"`. Where only the agent knows the words it leaves `<what goes here, up to N characters>`, and a scene with one left in is refused before anyone is asked.
- **The approved script:** the scenes must say its words, every one, in order. A line may be said over two scenes; a word added, dropped or moved is refused as before.
- **Every finding of the scene check and the review** names its scene and says what to change (a CSS line, a number, a tool call). **A fault found on the way:** "goes on after its line" was never found after the first scene (the voice's start was read as counted from its scene); fixed.
- **The Video maker's instructions** have no separate review step any more. **The benchmark's default paid models** are GPT-6 Luna and Claude Opus 5.5; its free dry run's agent follows a send-back to the letter, and three of the four jobs are written to be sent back (once, once, and twice with the video made the third time).
- **Checks:** `pnpm test` 2,317 pass, 2 fail, 7 skipped on the whole run; the 2 are the browser sign-in tests in `test/browser-profiles.test.ts`, which pass alone (5 of 5) and are the ones that fail by chance on a busy laptop. `pnpm typecheck` and lint on the touched files pass. `pnpm bench:video` (dry, free): 4 of 4 jobs pass, in 442 s where it took 72 s on 26 Dec, since each build now reviews every shape first (about 25 s for a short video in two shapes).
- **Not done, not known:** no model has been through it; no paid run was made (owner checklist, phase 14). `pnpm eval:video-scenes` was not run after this change; one of its tests reads a review fix and should still hold. A fix that needs a page's own CSS is said in words, not written out. The review does not hear sound.

### 30 Dec 2026 · CI on the desktop pull request (#157): the audit fixed, the docs check waits on web

- **Licences, vulnerable dependencies, pinned actions** failed on `pnpm audit`: two new high advisories in `tar` (GHSA-q6pp-gp3x-fc7h, GHSA-qxp6-2fh7-hvwj), a package inside electron-builder, node-gyp and cmake-js that this branch did not touch. The override in `pnpm-workspace.yaml` moves from 8.0.5 to 8.1.12 (same licence, BlueOak 1.0.0), and the exception to the release-age rule for 8.0.5 is gone, since 8.1.12 is nine days old. Locally: the audit has no high finding, the licence check and the pinned-actions check pass, `pnpm test` 2,307 pass.
- **Docs copy is current** fails by design until the web pull request (#134) is merged: it compares this repo's `docs/` with `titan117-web`'s main branch, and the shared docs of this branch are only on web's branch so far. Nothing to change here; merge web first, then run this check again.
- **Not checked:** the packaged build with the newer `tar` (it is used when the installer is built, not in the app); CI's build job will show it.

### 30 Dec 2026 · Phase 14: the whole real-browser check after all of this batch: 98 of 98

`pnpm eval:video-scenes`, run whole after the last change (commit `fbe0a03`): all 98 tests pass, every one of the 67 parts in its three shapes among them. It is the first whole run since 29 Dec (96 of 98 then); every change since had been checked only part by part.

### 30 Dec 2026 · Phase 14: the camera stays inside the picture in flight; a long opening word is larger (no cost)

- **The camera fault of the fifth Luna video is fixed** (`scene-timeline.ts`): a camera told to stay inside its picture was held there at each stop but not between two stops, so flying back from a close area to the whole screen showed the ground beside the screenshot. It is now held inside at every moment. This is the camera of every app part.
- **A long opening word** (`through-title`) is drawn larger (it now spans most of the frame at eight letters), and the part tells the agent that three to five letters show the product in them. **Not solved:** an eight-letter word over a white app still reads as a plain white title; only a short word shows the app.
- **Seen:** the fifth Luna video's scenes made again without a voice (`demo-luna-2026-12-30b/titan117-luna-fixed-no-voice-landscape.mp4`, `frames-fixed.jpg`): at 6.6 to 7.2 s the screenshot fills the frame all the way back.
- **Checks:** type check clean; lint 0 errors; `pnpm test` 2,307 pass, 7 skipped; eleven camera parts and the page walk pass in a real browser. No test of its own was written for the flight (it was looked at in the made video). The whole real-browser run was not repeated.

### 30 Dec 2026 · Phase 14: a fifth Luna test, with all the fixes ($0.043)

Same free-hand request, new chat, GPT-6 Luna at High effort. Files in `test/bench/video/demo-luna-2026-12-30b/`.

- **3 min 26 s, 26 steps, $0.043** (the key's own count: $0.048). A 13.1 s video with Liam's voice, captions, music and sound effects; four ready parts: `through-title`, `screen-tour` (a cursor that clicks twice), `punch-in`, `cta-close`. It finished by itself, one step past the old limit of 25.
- **The fixes, seen in its frames:** the captions sit on a dark plate and can be read over every screenshot; the opening word is on a dark ground.
- **What is weak:**
  - With an eight-letter word ("TITAN117") the letters are too thin for the app to be made out in them; the fix helps a short word, not a long one.
  - Four scenes again (3.3 s a scene); the review's advice on pace was not followed this time.
  - **A fault of ours:** as `screen-tour` flies back from its last area to the whole screen, the camera looks past the edge of the screenshot for a moment (dark empty ground on the right and under it, at about 6.9 s). The camera is kept inside the picture at each stop but not on the way between two stops. Fixed the same day (entry above).
  - The address is the test's `localhost:3100`.
- **Not done:** nobody has listened to it.

### 30 Dec 2026 · Phase 14: three weak spots of the fourth Luna video fixed (no cost)

- **The opening word shows the app:** `through-title` looks at its picture, and for a light one (a screenshot of a white app) the ground goes dark, so the app is seen clearly through the letters.
- **Captions can be read over a screenshot:** the two caption styles with no box (`pop`, `follow`) get a soft dark plate over a picture, a clip or a designed scene. On our own plain scenes they stay as they were.
- **A ring holds the whole heading:** `picture_areas` took words top to bottom, so a last word one pixel higher than the word before it ("do?" after "Titan") was handled too early and dropped. Words are now taken left to right. An unsurely read short word can also end a phrase, never start one.
- **Seen:** Luna's scenes made again without a voice (`demo-luna-2026-12-30/titan117-luna-fixed-no-voice-landscape.mp4`, `frames-fixed.jpg`): "TEAM" on a dark ground with the app in its letters, the ring around all of "What should Titan do?". The caption plate is seen in `caption-on-picture.png` (drawn by the video's own painter with this laptop's voice), not in a made video, since a made video with captions needs the paid voice.
- **Checks:** type check clean; lint 0 errors; `pnpm test` 2,307 pass, 7 skipped; in a real browser the captions test (with the new picture case), `through-title` and `punch-in` pass. The whole real-browser run was not repeated.

### 30 Dec 2026 · Phase 14: a fourth Luna test, without the step limit ($0.055, finished by itself)

Same free-hand request, new chat, GPT-6 Luna at High effort. Files in `test/bench/video/demo-luna-2026-12-30/`.

- **6 min 14 s, 24 steps, $0.055** (the key's own count: $0.061). A 13.1 s video with Liam's voice, captions, music and sound effects. The agent wrote its closing message this time.
- **It did what the review said:** the first review found four scenes too slow (3.4 s a scene) and named the scene to split; it rewrote the script, reviewed five scenes twice with nothing found, and made those same five: `through-title`, `punch-in`, `screens-wall`, `punch-in`, `cta-close`. 2.6 s a scene.
- **What is still weak, seen in the frames:** the opening word still shows the app through its letters too faintly; the captions (white letters with an outline) are hard to read where they lie on a screenshot's own text; the ring cuts the "?" of "What should Titan do?"; the last app scene goes in on a small line of the activity list, not on something a viewer cares about; the address is the test's `localhost:3100`. No cursor scene this time.
- **Not done:** nobody has listened to it. It took 6 minutes against 2 min 47 s the day before; why was not looked into.

### 30 Dec 2026 · Engine: no limit on steps, money is the limit; a page walk may type (decisions §116)

The owner: "let's do like Claude Code and remove that 25 steps limit ... we should limit by the user's money; it should be able to type of course."

- **Step limits removed** from every task (`src/engine/budgets.ts`, `lib/code/service.ts`, `runtime.ts`): 25 ordinary, 60 research, 150 code and desktop. `Budget.maxSteps` is now optional and only a caller's (tests, the benchmark). The cost limit, the time limit and loop detection are unchanged.
- **`page_walk` types** into ordinary fields: `{"type": the field, "text": what to type}`. Never a password, a card number, a one-time code, or any field of a form with a password in it. What is typed passes the task's network policy first.
- **Checks:** type check clean; lint 0 errors; `pnpm test` 2,306 pass, 7 skipped (new: 500 steps on the default budget with the money still stopping it; a desktop task that runs 160 steps until its money limit); the page walk in a real browser types into a search box, the page answers, and a password field is refused.
- **Open:** the time limits stay (our choice, in the owner checklist); typing was tried on a page of our own only; no agent run was made after this change, so a Video maker task past 25 steps has not been watched.

### 29 Dec 2026 · Phase 14: a third Luna test on the improved version ($0.079, a finished video with voice)

The owner gave a new OpenRouter key for general use (in the git-ignored `.env`; the one before is kept there as a comment) and asked for a Luna rerun. Same free-hand request, new chat, High effort. Files in `test/bench/video/demo-luna-2026-12-29b/`.

- **2 min 47 s, 28 steps, $0.079** (the key's own count: $0.083). A 14.5 s video with Liam's voice, captions, the `drive` music and the sound effects; every scene a ready part: `through-title`, `cursor-clicks`, `screens-wall`, `cta-close`.
- **What the new work did:** it called `picture_areas` on all four screenshots and used its tight areas for the cursor's two clicks; the script tool refused a 15.2 s script and it shortened it; the review's pace finding made it try five scenes.
- **What is still weak:** it reviewed five scenes and then made four other ones (3.6 s a scene, slower than the review wants); the opening word shows the app through its letters too faintly to make out; the ending holds 4 s; the address shown is the test's `localhost:3100`.
- **The run stopped at the 25-step limit of one task** right after the video was made, so the agent never wrote its closing message. A Video maker task that reads four screenshots, a site and several parts needs most of those steps before it builds anything.

### 29 Dec 2026 · Phase 14: the three weak spots of the Astra video fixed (no cost)

- **A label no longer sits on what is above its area:** in `punch-in` the label is a tab on the ring's own top-left corner (under it when there is no room over).
- **A click lands on the thing itself:** `picture_areas` and `page_walk` now give tight areas (a little room around the words, at least 6% by 5% of the picture, where it was 16% by 12%).
- **No scene opens too close:** the camera of every app part never goes closer than three times the whole picture filling the frame (`scene.camera`'s new `max`), and `pull-back` opens less tight.
- **Seen:** the Astra scenes made again with the tight areas (`demo-astra-2026-12-29/titan117-astra-no-voice-fixed-landscape.mp4`, `frames-fixed.jpg`): the mascot is clear of the label, the cursor's first click is on the address field, the timeline can be read as the editor scene opens. Still no voice. One thing left: the ring cuts the "?" of "What should Titan do?", because the reading of the picture missed the last word.
- **Checks:** type check clean; unit tests of the video and the areas pass (159); ten camera parts and the page walk pass in a real browser. The whole real-browser run was not repeated.

### 29 Dec 2026 · Phase 14: the stronger-model test (GPT-6.3 Astra, High effort): $2.19, stopped by the key before the video was made

The one Astra run the owner's list asked for, in a new chat, same free-hand request as the two Luna runs. Files in `test/bench/video/demo-astra-2026-12-29/`.

- **What it did in 1 min 38 s and 25 steps:** read the brand, called `picture_areas` on all four screenshots, read the site and took six pictures of it, wrote a five-line script (approved), asked `video_parts` five times, and built five scenes all from ready parts: `punch-in`, `cursor-clicks`, `one-lit`, `pull-back`, `cta-close`. `video_check` passed; `video_review` said 5 scenes, 14.4 s, nothing found. It chose the music, the sound effects and the length limit by itself.
- **Then it stopped:** the next model call was refused by OpenRouter (402, shown as "The OpenRouter account has no credit left"), with $7.60 still on the key. `promo_video` was never called, so the agent made no video. Why a key with $7.60 is refused is not known; one guess is that the service wants more in hand than a long Astra request could cost.
- **The video in the folder was made afterwards by us, not by the agent:** its last reviewed scenes (`scenes.json`) put through the editor's own make, **without the voice** (no model and no voice service called, nothing spent). 14.4 s, music and sound effects. So it shows what Astra designed, not a finished agent run, and it has no voice or captions.
- **Looking at its frames:** the real app in every scene but the last, a cursor that clicks twice with numbered steps, an ending part. Weak spots: the "Meet Titan117" label sits on the mascot; "Enter URL" is shown beside a row of tabs, not clearly on the address field; the `pull-back` scene opens so close on the timeline that nothing can be read for its first half.
- **Cost against Luna:** $2.19 for this much, against $0.056 for a whole Luna run that finished. A full Astra run needs a higher limit on the key, or a way to keep its requests smaller.

### 29 Dec 2026 · Phase 14: a video that fits its length, shows the app being used, and sounds finished (decisions §115)

The owner, after the second Luna video: "let's do all these changes on the same branch splitted with commits", plus pairs of fonts and text colours, and a cursor that moves over the app and clicks. Ten commits on `claude/d111-video-bench`, nothing pushed.

- **Fits a length** (`look.fit`, `seconds` on `promo_video` and `video_review`): spoken scenes are cut close when the video is over; never a dropped scene. Review finding `over_length`.
- **The wall of screens** is seen bright and alone first, then its title.
- **Review:** `own_ending` (a video that ends on a screenshot), `still_screenshot`, and `slow_pace` now from 3.2 s a scene, naming the scene to split. **Scene check:** a title half on a part of a picture of its own colour is found.
- **`picture_areas`:** reads a screenshot on the laptop and hands each heading, label and button as an area. 1.2 to 4.3 s on three real screenshots.
- **Cursor parts:** `cursor-clicks` (one screenshot, numbered steps) and `click-through` (a real walk: the screen changes on the click). 67 parts now.
- **`page_walk`:** clicks through a real page in the laptop's browser, up to five clicks, a picture of each state. Never types, never sends a form, never clicks in a form with a password; asks first; through the network policy.
- **Type and colour:** five pairs of fonts the laptop already has, four colours of words; in the tools, the editor and the Video maker's instructions.
- **Sound:** a whoosh on a change of scene and a click on a cursor's click, made by our own code; the music dips under the voice and comes up between lines.

**Checks:** type check clean; lint 0 errors; `pnpm test` 2,305 pass, 7 skipped; `pnpm eval:video-scenes` (every part in a real browser, three shapes): 96 of 98 on the full run; the two that failed (`lead-word`, `four-at-once`: the new busy-picture rule fired on a scene with no picture) were fixed and pass when run again alone. The full run was not repeated after that fix.

**Open:** nobody has listened to the sounds or watched the new parts but the checks; the editor's new rows (type, text colour, sound effects) were not opened in the app; `page_walk` was tried on a small page of our own, not yet on a real site; the pairs of type were looked at on Windows only. Owner checklist has what to watch and decide.

### 29 Dec 2026 · Phase 14: parts made easy to use, a false finding fixed, and a second paid test (GPT-6 Luna, $0.056)

After the 27 Dec run, where the model found parts and used none. The owner chose "fix, then rerun Luna".

- **The search answer gives the best part ready to use** (`video_parts` with `find`): after the six that fit, everything the first one takes and a scene to copy, so no second question is needed.
- **The review names a part for a screenshot that stands still** (`still_screenshot`, a "should"): a picture scene with no camera stops, or a designed scene with pictures and no motion, gets the scene to put in its place (`punch-in` under 4.5 s, `screen-tour` above), with its own picture and line already filled in.
- **The false "opens on an empty frame":** a built-in scene faded in from nothing, so a video that opened on a full-frame screenshot really had an empty first frame, and the model had no way to change it. The first scene of a video now starts part of the way into its arrival (`drawScene` in `src/shared/video.ts`).
- **Checks:** typecheck clean; lint 0 errors; `pnpm test` 2,288 pass, 7 skipped; `pnpm eval:video-scenes` in a real browser, with the review test now also checking a video that opens on a screenshot.
- **The second run** (same request, new chat, GPT-6 Luna at High): 4 min 1 s, 31 steps, $0.056. Kept in `test/bench/video/demo-parts-2026-12-29/`. **It used parts this time:** it read six parts in full, built four scenes from four parts (`through-title`, `screens-wall`, `tilt-glide`, `cta-close`), found that came to 15.5 s, and cut to three scenes: `through-title`, `screens-wall` and an ending of its own. 11.1 s, with the `drive` bed. The opening now moves: the app is seen through the word TEAM, then the camera goes through it into the real screen.
- **What is still weak:** the wall of screens is dimmed so far behind its title that the app can hardly be seen for four seconds; the ending is the model's own page, a heading over a pale screenshot that is hard to read, where the `cta-close` part it had dropped would have been clean; the address shown is the test's `localhost:3100`. Three scenes in 11 s is slow for a promo.
- **Not known:** how it sounds; what a dearer model would do with the same tools.
- **Next step:** the owner watches the 29 Dec video. Then, with no model cost: let a part be made shorter than it was written for, so a model need not drop one to fit 15 s, and brighten `screens-wall`.

### 27 Dec 2026 · Phase 14: one paid test of the Video maker with the 65 parts and music (GPT-6 Luna, $0.042)

The owner said the music stays on by default and asked for a paid test. One run in the app from source: a new chat, Video maker, GPT-6 Luna at High effort, the same free-hand request as on 26 Dec (15 seconds at most, the local website, four real screenshots of the app). 3 min 29 s, 21 steps, $0.042 on the development key. Kept in `test/bench/video/demo-parts-2026-12-27/` (the video, a sheet of 17 frames, two screenshots of the chat).

- **What worked:** it asked `video_parts` four times by purpose and got good answers (`screen-tour` first for an app tour, `fast-three` for a hook, `beat-words` for punchy words); it set the music itself (`drive`, the Bold look's bed); the video shows three real screens of the app; 13.1 s; the review and the check ran and it acted on them.
- **What did not:** **it used none of the parts.** It never asked for one part's details, and built two plain image scenes, two pages of its own that only hold a screenshot still, and the built-in ending. Nothing moves: no camera, no cursor, no words on the beat. The result is no better than the 26 Dec run.
- **A fault of ours it ran into:** `video_review` said "the video opens on an empty frame" for a first scene that is a full-frame screenshot (`kind: image`, `fill: true`), twice; the model could not fix it and replaced the scene with its own page. Not looked into yet.
- **Not known:** how it sounds (nobody has listened); what Astra or Fable would do with the same parts (not run: about $2.50 to $3.50 each).
- **Next step:** make the parts the path of least effort for a cheap model, with no model cost: the `find` answer should give what is needed to use the best part at once (its fill, ready to copy), a screenshot scene should be offered `screen-tour` by the review, and the empty-first-frame finding on an image scene needs fixing. Then one more Luna run.

### 27 Dec 2026 · Phase 14: music under a video, cuts on its beat, two parts that move on the beat (decisions §114)

On the owner's word ("proceed with the music and the beat"). No model call was made, nothing was paid and nothing was fetched.

- **Music** (`src/shared/music.ts`, `src/engine/lib/marketing/music.ts`): four beds made by our own code (steady, drive, soft, bright; one for each look), or the user's own sound file from the allowed folders (WAV read as it is; MP3, M4A and Ogg opened by the laptop's browser). Mixed quietly under the voice (0.14 of full; 0.42 with no voice), faded in and out.
- **The beat:** a bed's is known; a file's is found by our own `findBeat`. Every cut is moved to the nearest beat (`timeScenes`), in the engine and in the editor alike. A designed scene is told its beats (`scene.beats`).
- **Two beat parts** (`video-parts-beat.ts`, 65 parts in all): `beat-words` and `beat-list`.
- **Tools and editor:** `music` on `promo_video` and `video_review` (on by default with the look's bed; "none" turns it off); the editor has a Music row (None and the four beds), times scenes on the beat and plays the music in its preview (`POST /v1/marketing/video-music`). The Video maker's instructions say how to use it and never to fetch music.
- **Checks:** typecheck clean; lint 0 errors; `pnpm test` 2,286 pass, 7 skipped; `pnpm eval:video-scenes` in a real browser, with a new test that makes a video with music, checks its cuts fall on the beat, and reads a sound file back with its tempo and first beat found.
- **Not done or not known:** nobody has listened to the beds or to a video with them; the beat finder was tried only on our own beds, not on a real song; no sound effects; the editor has no file picker for the user's own music (the Video maker sets it); MP3 reading in the browser was not tried with a real MP3.
- **Next step:** the owner listens to the four beds and the sample video (checklist).

### 27 Dec 2026 · Phase 14: decision 113 built: the engine, fifty more parts (63 in all), parts found by purpose

On the owner's word ("proceed with everything: engine, cursor, everything"). Six commits on `claude/d111-video-bench`, nothing pushed. No model call was made and nothing was paid.

- **Engine** (`scene-timeline.ts`, `src/shared/video.ts`, `video-part-kit.ts`): depth (`rotationX`, `rotationY`, `z`, `perspective`), `blur`, `draw` for SVG lines, a `spring` ease; `scene.camera` over a picture laid out at its own size (areas in percent, "cover", `inside` to stay within the picture); picture and area slots in parts (`fillPartScene`); four more cuts between scenes (doors, iris, whip, flash; ten in all, shown in the editor).
- **Thirteen parts that show the real app** (`video-parts-app.ts`): `screen-tour` (a cursor flies to up to four areas), `punch-in`, `pull-back`, `one-lit`, `areas-marked`, `freeze-mark`, `before-after-wipe`, `screens-wall`, `tilt-glide`, `through-title`, `scroll-stop`, `three-crops`, `step-closer`.
- **Twelve for words** (`video-parts-words.ts`), **fifteen for product pieces and numbers** (`video-parts-product.ts`), **ten openings and endings** (`video-parts-brand.ts`). Each names its ShotCraft card in `from`; ShotCraft is in `SOURCES.md` (Apache 2.0, recipes read, no code copied).
- **Finding by purpose:** `video_parts` names the six groups, lists one group, or hands back the six parts that fit what a scene should show; no tool lists all the ids any more. The Video maker's instructions have the shape of a whole video, "one strong move once", "a name holds a second", and how to give a screenshot part its picture and areas.
- **Checks:** typecheck clean; lint 0 errors; `pnpm test` 2,280 pass, 7 skipped; `pnpm eval:video-scenes` 91 of 91 in a real browser (every part in landscape, portrait and square; picture parts with real screenshots of our app).
- **Not done or not known:** no model has used any of it (a paid run waits for the owner's yes, checklist). Some fast moves were seen only before and after, since the check draws five moments; none was watched as a played video. `name-pressed` and `letters-drawn` open on a nearly empty frame. Parts are tested with their example words only. The two beat parts wait for music.
- **Next step:** the owner looks at the frame sheets and says yes or no to one paid test video.

### 27 Dec 2026 · Phase 14: a plan for fifty more parts, from ShotCraft's 124 shot cards (decisions §113; nothing built)

On the owner's ask. video-shotcraft's text folders are in the references folder (`video/video-shotcraft`, commit `ab34074`, Apache 2.0). Read: every card's name, one-line description and length, one card in full, its design rules, pipeline, energy arc and attribution note. Its gallery was not watched and nothing was run.

- **The plan:** moves rebuilt by us on our timeline, no code ported (its code is for Remotion); the engine first (depth in the timeline, a camera over a picture, pictures in parts, four more cuts); then thirteen parts that show the real app, twelve for words, fifteen for product pieces and numbers, ten openings and endings; two beat parts wait for music. About sixty cards are left out, with the reason.
- **To be confirmed** by the owner (checklist). Next step: the owner's yes, then batch 1.

### 27 Dec 2026 · Phase 14: the licences of eight video repos read on GitHub (research only, nothing built)

From a video the owner sent ("I Gave Claude 7 GitHub Repos", Cash Kali). Read on GitHub on 27 Dec 2026: each repo's licence field, licence files and README. Not yet in `docs/notes/open-source-references.md`.

- **Code we may copy (with a row in `SOURCES.md`):** video-shotcraft (Apache 2.0; 124 shot recipe cards, but its demos are written for Remotion), pixelfx (MIT), react-three-rapier (MIT), Manim Community (MIT, Python), librosa (ISC, Python), Lemo-Opuscar's code (MIT).
- **Ideas only:** Lemo-Opuscar's style prompts and every Markdown file (CC BY-NC 4.0, non-commercial); MCP for Blender (GPL 3 from version 2.4.0; MIT up to 2.3.4); Remotion (its own licence: free for people and companies of up to three, a paid company licence above that, and no selling of a derivative).
- **Seen in passing:** pixelfx is not archived on GitHub, though the video says it was shut down.

### 26 Dec 2026 · Phase 14: the scene check finds text under a picture and screen captures too small to read

The two gaps the Luna video showed, closed in the check every designed scene must pass (decisions §112.6). No model was called.

- **`text_covered` (must fix):** text that a picture or a filled box is drawn on top of, a quarter of it or more, with the name of what hides it. The scene's page says what is topmost at three points along each line of text (`collectText` in `scene-host.ts`); see-through layers, gradients and anything marked `data-decor` do not count.
- **`picture_too_small` (must fix):** a screen capture drawn under 70% of its own size, with the height its letters come to. A capture is told from a photo by being mostly flat colour; it is judged at its biggest once things have arrived, so one that zooms in passes. New `pictures()` on the stage and `pictureFindings` in `scene-check.ts`.
- **Said up front:** the rules for a designed scene (in `promo_video` and `video_check`) now tell agents to crop a capture to the part that matters or zoom in to it, and never to put text under a picture.
- **Checks:** typecheck clean; lint 0 errors; `pnpm test` 2,278 pass (3 new); `pnpm eval:video-scenes` 41 of 41 in the real browser (6 new, on a real screenshot of the app: the scene Luna made is refused for both reasons; a cropped capture passes in all three shapes; a zoom passes; a faint backdrop under a gradient passes).
- **Not covered:** a picture set as a CSS background; the fixed layouts drawn on the canvas. No model has met the new findings yet, so whether one fixes its scene well when told is not known.

### 26 Dec 2026 · Phase 14: a 13-second video with the real app in it, made in the app with GPT-6 Luna at High effort, $0.039

On the owner's ask ("stop here and switch to Luna"): a new chat, a free hand, four real screenshots of the desktop app in the work folder. Files in `test/bench/video/demo-luna-2026-12-26/` (the MP4 is on this laptop only; `video-frames.jpg` is 22 frames of it). No Astra run was made: the key's limit still read $40.

- **What it made:** 12.8 s, four scenes: the headline, the chat with an agent working (full frame), the Marketing screen and the video editor in a window, a closing call beside the editor. Natural voice (Liam), captions. 17 steps, 3 min 20 s.
- **It used what was built:** `video_script` twice, `video_parts`, `video_check` three times, `video_review` twice.
- **Faults I see in the frames:** the app pictures in scenes 3 and 4 are too small to read; the labels beside them ("Marketing", "Video editor") are cut off behind the picture, which neither the check nor the review caught; the captions change style in scene 2; the ending shows `localhost:3100`; the pictures do not move in or zoom to the part that matters; the first scene is almost the Fable video's first scene, and the chat shows it searched past tasks first, so it is not an independent start.
- **For the engine:** two faults to fix in ours, not the model's: text hidden behind a picture is not reported, and a screenshot placed small is not reported as unreadable.
- **Not verified:** I did not hear the sound.

### 26 Dec 2026 · Phase 14: the same job on GPT-6.3 Astra in a new chat stopped unfinished at $2.29; no video

On the owner's ask: a new chat, GPT-6.3 Astra at High effort, a free hand, and four real screenshots of the desktop app in the work folder (`app/`) so the video can show the app.

- **What happened:** the app closed after 15 steps and $2.29, before any scene was made. The fault was in my driving script, not the app or the model: it looked for an approval button by a name that also matched the folder list's "Allow a folder" button, and pressed it 106 times.
- **What Astra had done by then:** found the four screenshots, read the brand, captured five parts of the site, ran `video_check` four times, and said its plan: one job followed through the four app screens, read by Liam. It did not call `video_parts` or `video_review` in those steps.
- **Money:** the development key has $2.95 left of its $40 limit, less than one more run on Astra or Fable costs. The script is corrected; nothing was rerun.

### 26 Dec 2026 · Phase 14: a 13-second presentation video made in the app with Claude Fable 5.2 at High effort, $2.48

On the owner's ask: the same request as the 15-second one, with the best model and effort, to see how near HyperFrames it gets. Files in `test/bench/video/demo-fable-2026-12-26/` (the MP4 is on this laptop only; `video-frames.jpg` is 22 frames of it).

- **What it made:** four designed scenes, 12.8 s, no screenshot scene: the headline lands word by word, "10 agents" with the ten real names snapping in as tiles, the Starter price counting up to €15, a closing call. Read by the natural voice (Liam), its first real call. 22 steps, 4 min 57 s.
- **It used what was built today:** the parts, `video_check` (three rounds, fixing what it found) and `video_review` (one thing to fix, then nothing).
- **Faults I see in the frames:** the ending shows `localhost:3100` (it said so itself); the captions repeat the words on screen in scenes 1 and 4; the first scene holds a still headline for about two seconds; the button says "Download" from a capture that was cut off.
- **Not a clean test:** the message went into the earlier chat, not a new one, so the model had the first attempt and my follow-up in front of it. I did not hear the sound, so the voice's speed is still unverified by ear.
- **Also seen:** one web read failed with "Too many redirects" and the app showed its error banner; the video was not affected. A task's limit had to be raised from 75 to 600 credits in Settings for this model.

### 26 Dec 2026 · Phase 14: ready parts, a timeline of our own, a review and matched cuts (decisions §112, batches 4 to 7)

On the owner's "do everything in one branch… create something better". All on `claude/d111-video-bench`, one commit a batch, nothing pushed.

- **A timeline of our own (`marketing/scene-timeline.ts`, batch 5):** `scene.timeline()` with `to`, `from`, `fromTo`, `set`, labels, `"<"` and `"+="`, `stagger`, the eases by the names models already write and the look's own curve, colours and any CSS value. Worked out from the clock alone, so a moment always draws the same. The common calls answer as `gsap.…` too; nothing of GSAP is used or shipped. Also `scene.onFrame`, `scene.split`, `scene.motion()`.
- **Thirteen ready parts (`marketing/video-parts.ts`, tool `video_parts`, batch 4):** headline, words that rise, a number that counts, three numbers, a checklist, a product window the camera pushes into, a cursor that clicks, ask and answer, before and after, bars, a quote, the logo, the closing call. A scene is `{"part","fill"}` and the engine writes the page; words that don't fit are sent back with the limit; typed-in words can't become markup or script. All our own code.
- **The review (`marketing/video-review.ts`, tool `video_review`, batch 6):** the whole video before it is made, free: each scene's beats, four frames around each cut, the phone size, and nine things measured in three ranks. It found a fault in our own parts on its first run (the headline opened on an empty frame), which is fixed: every part now starts on a picture.
- **Matched cuts (`shared/video.ts`, batch 7):** a sixth scene change, Push (same side, same speed, cut in mid-move; across a wide frame, up a tall one), now the Bold look's own; with Fade a designed scene dips to the ground where it used to jump.
- **The Video maker's instructions:** parts first (`video_parts` once), its own page when no part fits, then `video_review` on the whole video before `promo_video`.
- **The dry benchmark** no longer counts a speech call as one of the scripted model's steps (it had failed 0 of 3 since the voice batch, unnoticed until now; 4 of 4 again).
- **Checked:** typecheck clean; lint 0 errors; `pnpm test` 2,275 pass (38 new: timeline 9, parts 6, review 7, tools 2, and the voice's 10 from batch 3); `pnpm eval:video-scenes` 35 of 35 in the real browser (each part in three shapes, the timeline, the review on a good and a faulty video, Push on a wide and a tall one); dry `pnpm bench:video` 4 of 4. I looked at the frames of the parts, the review's sheets and the cuts.
- **Not checked:** no real model has used any of this. Whether the Video maker reaches for the parts, reads the review well and makes a better video is unknown until a paid run (owner checklist). The picker's "Hear it" and the natural voice have still not made a real call. The parts were looked at as stills, not watched moving. Push shows a plain strip of the ground at the frame's edge for a fifth of a second.
- **Not built:** music and sound (batch 8, waits for a source), the zoom through the thing that was clicked (part of batch 7), the measured comparison (batch 9, paid).

### 26 Dec 2026 · Phase 14: a natural voice reads the video (decisions §112.3, batch 3)

On the owner's "I agree": the user can always choose, there is a default, and the agent picks when nothing is set.

- **The list (`src/shared/video.ts`):** eight ElevenLabs v4 speakers with a few words each, and this laptop's own voice. Every look has a voice of its own (Clear: Brian, Bold: Liam, Lively: Jessica, Calm: Sarah).
- **The call (`marketing/cloud-voice.ts`):** OpenRouter's speech endpoint through credits or the user's own key, asked for plain sound and the time of each word. The words become the same notes the laptop's voice gives, so captions and camera stops need no other change.
- **Who reads (`service.ts`):** the video's own voice, else the brand kit's (`videoVoice`), else the look's when the cloud can be asked, else the laptop's. A natural voice that fails (no credits, no internet) falls back to the laptop's and the result says why. Each line is paid for once: the script step's reading is reused when the video is made.
- **The agent:** `video_script` and `promo_video` take `"voice"`; the approval names the voice and its cost; `brand_save` takes `"video_voice"`.
- **The editor:** "Read by" with the list and **Hear it** under the Voiceover switch, with who will read and what it costs. Its preview stays on the laptop's free voice, since it re-reads on every change. Seen in the running app with no key (the laptop's voice and the hint).
- **Credits (web repo):** `POST /api/v1/audio/speech` on the proxy: priced before it runs from the four voices we tried, charged afterwards from OpenRouter's recorded cost, never stored.
- **Checked:** typecheck and lint clean in both repos; desktop `pnpm test` 2,251 pass (10 new in `test/video-voice.test.ts`); web 34 pass (4 new).
- **Not checked:** a real call from the engine. The sound is asked as plain PCM, whose sample rate OpenRouter's pages don't state; the code reads it from the answer when given and otherwise takes 24,000. The first real video will show whether that is right (a voice too fast or too slow means it isn't). The proxy route has not run against Convex and OpenRouter.

### 26 Dec 2026 · Phase 14: four natural voices tried through OpenRouter (decisions §112.3), $0.025

On the owner's yes ("under $1"). One call each, the same 106 characters, with word times.

- **Result:** `test/bench/video/voices-2026-12-26/` (four MP3 files and `voices.json`). All four returned all 19 word times. Cost for 1,000 characters: Grok Voice $0.015, Eleven Flash v2.5 $0.04, Eleven v4 $0.08, MiniMax 2.8 HD $0.10.
- **Learned for the proxy:** the answer has no cost in it; it comes from the generation lookup about 30 seconds later.
- **Ten more, on the owner's ask ($0.063; $0.088 in all):** Eleven v4 with Sarah, George, Jessica and Charlie; MiniMax's magnetic man and upbeat woman; Grok's Eve and Leo; Inworld TTS-2 (Ashley) and MAI-Voice-2.1 (Ethan). The last two give no word times; their refused first requests were not billed. Results in `voices-2.json`.
- **Not done:** I can't hear the files, so the choice of voice is the owner's. The voice is not wired into the engine yet.

### 26 Dec 2026 · Phase 14: the Video maker works the way HyperFrames does (decisions §112, batches 1 and 2)

On the owner's "copy their exact way of doing it and make it better". HyperFrames (Apache 2.0) was read in the references folder; OpenRouter's speech pages were read. No model was run.

- **Batch 1, their method:** the Video maker's instructions (`agents.ts`) now make designed, moving scenes the default and screenshots the exception; "shows" names what happens; a piece of the product is rebuilt only from its capture; the motion numbers, the things to leave out, pace by the kind of video. The designed-scene guide (`tools/marketing.ts`) says the same. Listed in `SOURCES.md`.
- **Batch 2, a length is kept:** `video_script` takes `"seconds"`; `overLimit` and `sceneSeconds` in `script.ts`; the service checks again with the real voice before the approval is kept.
- **Found:** OpenRouter has natural voices with word times (`/audio/speech`); the external-services row is updated. GSAP's licence isn't open source, so the plan has a timeline of our own.
- **Checked, all free:** typecheck and lint clean (a missing return type in this morning's new live case was fixed); `pnpm test` 2,241 pass (4 new, for the length); `pnpm eval:video-scenes` 20 of 20; the dry benchmark 4 of 4.
- **Not checked:** whether a model makes a better video with the new instructions. That is a paid run and waits for the owner.
- **Next:** batch 3 (the natural voice: needs the owner's yes for a paid test under $1), then the ready parts and our timeline.

### 26 Dec 2026 · Phase 14: a 15-second presentation video made in the app, on the owner's ask

The dev app on fresh test data, the Video maker with Claude Haiku 5.5, the website served on this laptop. Cost $0.013.

- **Result:** `test/bench/video/demo-2026-12-26/` (the MP4 stays on this laptop; the app's screens and the video's frames are pictures there). 14 seconds, three scenes: the home page, the agents page, a designed closing scene.
- **Seen:** the first video was 19 seconds, over the 15 asked for; the Video maker said so and a second message got 14. The closing scene shows "localhost:3100". Captions in the first scene sit on the page's own text. The closing caption repeats the headline above it. No camera stops were used. Nothing was asked, the script included, because the questions are off by default.
- **Not checked:** the video with sound.

### 26 Dec 2026 · Phase 14: fixes after the first paid run (decisions §111); no model run again

On the owner's "fix and do not rerun".

- **Full-frame pictures (`filled` in `src/shared/video.ts`):** a picture wider than the frame is shown whole as a card, never cut at its sides; the heading sits above the picture, not on it; a phone's screenshot in a wide frame is a column.
- **The Video maker's instructions (`agents.ts`):** camera stops for a picture whose line names two or more things; at least one designed scene a video; captures before the script; no web address in what is said.
- **Checked, all free:** typecheck and lint clean; `pnpm test` 2,237 pass; `pnpm eval:video-scenes` 20 of 20 (a new case draws a wide section, a long page and a phone's screen full frame); the dry benchmark 4 of 4.
- **Not checked:** whether a real model now uses camera stops and designed scenes. That needs a paid run, which the owner has not asked for.
- **Not changed:** the number of questions one video asks; it is the owner's decision (checklist).

### 26 Dec 2026 · Phase 14: the video benchmark's first paid run (decisions §111, batch 6)

On the owner's yes: Claude Haiku 5.5 and GPT-6 Luna, a stop at $2. **Spent $0.06 in all.**

- **Both passed 3 of 4 jobs.** Haiku: $0.023, 3 minutes, 23 model steps. Luna: $0.035, 3 minutes, 34 steps. A video cost about $0.006 to $0.015.
- **What worked with a real model:** the five steps in order, the video built from the approved script, fixing one scene as a proposal that leaves the saved video alone, capturing a named part of a page, word-timed captions.
- **What failed for both:** the pricing job. Neither gave the picture camera stops, so it never moved from plan to plan.
- **Neither model wrote a designed scene.** Every scene was a layout or a picture, so the designed scenes of batch 1 are still unmeasured with a real model.
- **An engine fault it showed:** a full-frame picture that is wider than the frame is cut at the sides (plan names lose their first letters) and leaves the lower half empty.
- **Also seen:** a full-frame scene's heading band sits on the page's own heading; the ending reads the site's address aloud; Luna asked the user up to eight times in one video (each `page_capture` asks), Haiku three.
- **Scored by eye from still frames, against the baseline's 23 of 45:** Haiku about 26, Luna about 25. Captions and editing went up; layout, showing the product and motion did not, for the reasons above. The stand-in site is not the real one, so this is a rough comparison.
- **Kept:** `test/live/results/video-bench-live-2026-12-26.md` and `.json`; frame sheets in `test/bench/video/batch-6-2026-12-26/`.
- **Next:** the fixes are in the entry above; a second paid run waits for the owner.

### 26 Dec 2026 · Phase 14: the video benchmark's harness and its free dry run (decisions §111, batch 6)

- **Four jobs** in `test/bench/video/runs.ts`: the baseline's presentation, fixing one scene of it, a pricing video that moves to each plan, a bakery's promo. Each has named checks on the files, the saved video, the tools called and what was asked.
- **The harness** is `test/live/video-bench.live.ts` (`pnpm bench:video`). Without `TITAN_BENCH_VIDEO=1` a scripted agent does the jobs, so no model is called. With it, a real model runs, with a stop for the whole benchmark ($2) and for one run ($0.50, 40 steps, 12 minutes).
- **Dry run:** 4 of 4 runs passed, in real Edge with the Windows voice; report in `test/live/results/video-bench-dry-2026-12-26.md`.
- **Found by the dry run:** the app ships with the questions off, so the script's approval is not asked there; the benchmark switches them on. On the owner's checklist.
- **Also:** the heading band over a full-frame picture is darker, and a batch 5 version of the test presentation is in `test/bench/video/batch-5-2026-12-25/video/`.
- **Not done:** no real model has run. The dry run proves the harness, not the Video maker.
- **Next:** the paid run, once the owner says yes with a model and a limit.

### 25 Dec 2026 · Phase 14: page parts, pictures that fill and move, transitions (decisions §111, batch 5)

- **A part of a page:** the new `page_capture` tool saves a picture of the section a heading or a selector names, at twice the size, or the whole page with where each heading is (`capturePart` and `findPart` in `brand.ts`). It asks first, goes through the task's network policy and writes only in the allowed folders.
- **Pictures:** an image scene can fill the frame (`fill`) and move its camera to up to four places (`focus`), arriving at a word of its line, at a time, or spread over the scene (`cleanFocus`, `focusTimes`, and `cameraView` in the painter).
- **Transitions:** Fade, Cut, Slide, Zoom and Wipe, drawn by us; each look comes with one (`transitionOf`), and `promo_video` takes `transition`.
- **Editor:** "Full frame" and "The camera moves to" on a picture scene, "Between scenes" for the video.
- **Checked:** typecheck and lint clean; `pnpm test` 137 files, 2,237 tests; `pnpm eval:video-scenes` 19 of 19 in real Edge (a page part captured by heading and by selector, the camera arriving on it, the wipe). Four pictures kept in `test/bench/video/batch-5-2026-12-25/`.
- **Not checked:** the new editor controls in the running app; a whole video with a moving picture watched from start to end; Chrome and the Mac; any run with a real model.
- **Next:** batch 6, the benchmark with a real model. It costs credits, so it waits for the owner's yes with a model and a limit.

### 25 Dec 2026 · Phase 14: captions timed to each word, in four styles (decisions §111, batch 4)

- **Word times:** Windows' voice now writes when each word starts (`synthesizeTimed` in `speech.ts`), read as UTF-8 so accents are said right. Where a voice gives no notes, `captions.ts` places the words over the spoken stretches of the recording. No model is used.
- **Groups:** captions show three to five words at a time, one group after the other, each word with its own moment (`captionGroups` in `src/shared/video.ts`).
- **Styles:** Box, Follow, Pop and Plain. Each look comes with one; the editor has a "Caption style" control and the agent has `caption_style` on `promo_video`.
- **Same in preview and video:** the editor gets the word times with each voice and draws with the same painter.
- **Checks:** type check and lint clean; 2,230 unit tests pass (10 new in `test/video-captions.test.ts`); `pnpm eval:video-scenes` 18 of 18, one with the real Windows voice and every style drawn.
- **Not verified:** the Mac's voice; the caption style control was not opened in the running app; a whole video with word-timed captions was not watched with its sound.
- **Next:** batch 5, capturing a part of a page, pictures that fill the frame and move, transitions.

### 25 Dec 2026 · Phase 14: the Video maker's five steps with one approval, and four looks (decisions §111, batch 3)

- **One approval:** the new tool `video_script` shows the user the idea, each line with what its scene shows, the shapes, the look and where it is saved. Once approved, `promo_video` with that script builds without asking again, only while the video says exactly those lines in those shapes and that folder (`script.ts`); anything else is refused, and without a script it asks as before. Good in that chat, for 24 hours and six builds.
- **Voice step:** on approval each line is measured with the laptop's voice and the lengths go back to the agent.
- **Build:** `video_check` checks up to five scenes in every shape in one call, three drawn at a time.
- **Four looks:** Clear, Bold, Calm, Lively (`VIDEO_STYLES`): grounds and heading weight for the layouts, motion variables for designed scenes. The brand kit keeps one (`video_look`); the editor has a Look control for each video.
- **The Video maker's instructions** are the five steps now: idea, script, voice, build, final.
- **Checks:** type check and lint clean; 2,220 unit tests pass (14 new in `test/video-script.test.ts`, one new tool case); `pnpm eval:video-scenes` 17 of 17 in real Edge.
- **Not verified:** the Video maker following the five steps with a real model (needs the owner's yes: it spends credits); the Look control was not opened in the running app.
- **Not built:** scenes written by several agents at once, and a cost limit shown before a build.
- **Next:** batch 4, captions timed to each word.

### 25 Dec 2026 · Phase 14: fix this scene in the editor, and hand edits (decisions §111, batch 2)

- **Live preview:** a designed scene plays in the timeline editor. The engine draws its frames in one warm boxed browser (`scene-fix.ts`, `video-scene-frame`) and the editor shows them as pictures; the scene's code never runs in the app window.
- **Fix this scene:** select a scene, point at a moment, a part of the frame or a stretch, write what should change, and "Ask the Video maker" starts a chat without leaving the editor (`video-fix-open`, `video-fix-set`, `video-fixes`). The agent hands a changed scene back with the new tool `video_fix_propose` (reads only); a designed scene must pass the check in every shape first.
- **The user chooses:** the editor shows the old and the new scene playing side by side with the agent's note. "Use the changed scene" goes into the editor's undo history; nothing in the saved video changes before that.
- **Hand edits:** on a designed scene, click a piece of text to retype, resize or drag it. Kept beside the scene, applied on every frame and in the made video, and kept when the agent rewrites the scene.
- **Checks:** type check and lint clean; 2,205 unit tests pass (19 new in `test/video-fix.test.ts`, one new tool case); `pnpm eval:video-scenes` 16 of 16 in real Edge (hand edits on and off, about 40 ms a frame for the editor, a failing proposal refused and a passing one kept without touching the video).
- **Tried in the running app (scratch data, no model, no credits):** a designed scene shown live, its heading retyped, enlarged and dragged, a part marked, the fix opened, a proposal written into the scratch data by hand, old and new side by side, and kept with Undo offered.
- **Not verified:** the Video maker answering a fix with a real model (needs the owner's yes: it spends credits), Chrome and the Mac.
- **Next:** batch 3, the Video maker's five steps with one approval.

### 25 Dec 2026 · Phase 14: designed scenes in the video engine, with a fixed clock and a check (decisions §111, batch 1)

On the owner's "Start batch 1". No model was called and no credits were spent.

- **A new kind of scene, `page`:** HTML an agent writes for one scene, beside the six layouts. It is drawn in the laptop's own Edge or Chrome at any moment asked for, one screenshot a frame, under our captions and progress line, into the same encoder (no FFmpeg). `src/engine/lib/marketing/scene-host.ts`.
- **The fixed clock:** the page's time, date, random numbers, frame callbacks, timers and CSS and Web animations all follow the scene's time, so a moment draws the same picture every time. Time, date, random numbers and held animations are adapted from OpenFilm (MIT; `SOURCES.md` and the app's notices); the rest is ours.
- **Boxed in:** its own browser profile, every request refused, a policy allowing only its own inline script and styles and pictures given as data, no origin, no storage, no frames, no sockets, no new windows. An address in the HTML is refused before a browser starts.
- **The check, and a tool for it (`video_check`):** five moments, the frames side by side, eleven things it finds (`src/engine/lib/marketing/scene-check.ts`). It reads only and asks no one. `promo_video` refuses a designed scene with anything left to fix, in each shape. The Video maker's instructions say when to use one.
- **The editor** shows a designed scene as a card with its name, length and voiceover line; it can be moved, trimmed and removed. Its live preview and "fix this scene" are batch 2.
- **Faster for every video:** Edge took six seconds to shut down after a page from a made-up address. Our pages now say they are on `https://localhost:9` (a port browsers refuse); the live suite went from 122 s to 39 s.
- **Measured on this laptop:** a 1080p frame of a designed scene in about 38 ms; a 7 s video with a 3 s designed scene in about 10 s before the shutdown fix; a check in about 5 s.
- **Tests:** `test/video-scenes.test.ts` (24), `video_check` and designed scenes in `test/tool-denials.test.ts`, the whole suite (2,185 pass), and in the real browser `pnpm eval:video-scenes` (13 pass: good scenes in three shapes, six bad ones each found, the box-in, the same moment twice, a video played back) and `pnpm eval:marketing` (6 pass).
- **Not verified:** how an agent's own designed scenes look (no model was run; that is batch 3 and the paid benchmark); the app's window was not opened, so the editor's card is covered by the type check and unit tests only; Chrome and a Mac were not tried (Edge on Windows was).
- **Now / Next step:** the owner watches `designed-scenes.mp4` and says "proceed with batch 2" (fix this scene in the editor).

### 25 Dec 2026 · A coding job looks at the page it built (decisions §110.6)

On the owner's choice "checks plus a look", after the finding that nothing in a coding job could see a page. $0.011 spent on one real trial.

- **Built:** the tool `page_look` (coding group; `titan_look_page` inside a coding job): one page on this laptop, opened in the laptop's browser at phone and desktop size, answered with a tester's checks in words and a picture of each size. An address on localhost, or an HTML file or built folder in the allowed folders, served for the look alone by our own small server (`src/engine/lib/sites/local-page.ts`: 127.0.0.1, reading only, nothing hidden, nothing outside the folder). Any other address is refused.
- **The pictures in words:** inside a coding job the job's own model describes them in one more step (`src/engine/lib/code/look.ts`), refused and paid as any coding step; a model that can't read pictures gets the checks alone. The design rules name the tool only when the job has it.
- **Checked:** `test/page-look.test.ts` (10 tests), a refusal test for the tool in `test/tool-denials.test.ts`, the whole suite (2,160 pass), the real OpenCode program (7 pass), type-check and lint.
- **Seen with a real model:** `TITAN_LOOK=1 pnpm vitest run -c vitest.live.config.mts test/live/code-look.live.ts` with Claude Haiku 5.5: the job looked twice, fixed what the first look reported, and the browser confirms the page fits a phone.
- **Not seen:** a dev server being looked at (only a file), a model that can't read pictures, the built app's chat, and whether the descriptions make designs better.
- **Now / Next step:** the owner tries it in the built app with the Builder; then benchmark tasks from real repositories.

### 25 Dec 2026 · The coding engine's own prompt, sized by the job, and a harder benchmark (decisions §110)

On the owner's ask: different prompts by model size, everything recommended after reading another product's published prompt, and a check of OpenCode's base prompt, the design skill and the tools. $0.71 spent from the development key in two runs (limit $1 each).

- **Found:** every model got OpenCode's generic prompt ("You are opencode, a CLI tool"), because OpenCode picks by the model's name and ours is always `task`. And most of a coding task's cost was the agent that hands the job over doing the work itself first and again after.
- **Built:** `src/engine/lib/code/prompt.ts`: our own short base prompt for OpenCode's `build`, `plan` and `general` agents; job rules added from 32,000 tokens of context; design rules only for a job about what people see; no longer prompt for a larger context. `code_task` tells agents to hand a job over at once. Checked against the real OpenCode program (`OPENCODE_CONTRACT=1 pnpm test:opencode`, 7 pass): our text reaches the model and OpenCode's doesn't.
- **Benchmark:** six harder tasks as small projects in `test/bench/code/hard/`, `js-cart-total` made fair, `TITAN_BENCH_TASKS=hard`, and a report that separates the agent's steps from the engine's and counts tokens read. `test/code-bench.test.ts` (34 tests) proves every task without a model.
- **Measured once, seven tasks, four models, before and after:** passes 27 → 28 of 28; cost $0.42 → $0.29 (DeepSeek $0.18 → $0.08); the agent's steps 179 → 114; tokens read 4.5M → 3.6M. Reports: `test/live/results/code-bench-hard-before-2026-12-25.md` and `…-after-…`.
- **Not shown:** quality. The harder tasks are still too easy to tell models or prompts apart, and each was run once.
- **Not built:** a way for a coding job to see a page (the engine's tools answer in words; the Builder has no browser tools), a prompt per model family, tool-result hints (no failed edit in 56 runs). The first two wait for the owner (checklist).
- **Now / Next step:** the owner confirms §110's four choices; then benchmark tasks from real repositories, so quality can be measured.

### 24 Dec 2026 · The coding benchmark's first run, small, on four cheap models (decisions §109, batch 7)

On the owner's ask for a small, cheap benchmark of the coding agent. No code changed. It spent $0.34 of the OpenRouter key in `.env` (limit $1).

- **Run:** 8 of the 24 tasks (bugs, features, a refactor, multi-file; JavaScript and Python) on DeepSeek V4.1 Flash, GLM 5.3 Flash, Claude Haiku 5.5 and GPT 6 Luna, on branch `claude/d109-batch-3-lsp` (batches 1 to 7). Report: `test/live/results/code-bench-small-cheap-2026-12-24.md`.
- **Score: 7 of 8 for every model.** Cost for the 8 tasks: Haiku $0.05, Luna $0.05, GLM $0.08, DeepSeek $0.16. Haiku and Luna needed about 3 steps a task, GLM about 8, DeepSeek about 9. Each task took 20 to 100 seconds.
- **The one failure is the task's, not the models':** all four failed `js-cart-total`. Its hidden test wants a missing quantity to count as one and 1.005 to round to 1.01; the request and the visible tests say neither. Not fixed.
- **What it doesn't show:** which model is better. These tasks are too easy to tell the four apart, and 8 tasks run once is a small sample. No "before" run on `main` was made.
- **Seen on the way:** the report's first line says "24 tasks" when only 8 were run.
- **Now / Next step:** the owner says whether to fix `js-cart-total` and add harder tasks before a full run.

### 25 Dec 2026 · Phase 14: a plan for designed videos, fixed scene by scene (decisions §111)

On the owner's ask to match ReelFactory and the editors a reel named, keeping our own good parts. A plan only: no code changed, no model called.

- **Read:** ReelFactory's public pages and the reel's caption (its sound was not heard); OpenFilm (MIT) and HyperFrames (Apache 2.0) cloned to the references folder, their licence files checked and their code read without running it.
- **Decided (§111, to be confirmed):** page scenes an agent writes beside the six free layouts, drawn by our own engine with a fixed clock and no FFmpeg; the Video maker in five steps with one approval; a check every scene must pass; pointing at a scene in our editor so the agent fixes only that one; captions timed to each word; four looks of our own. No GSAP (not open source). ReelFactory's own files and OpenChatCut (AGPL) are ideas only.
- **Docs:** decisions §111 and its row, four rows in the open-source references, one owner-checklist item (written in the web repo and here; the portal's copy waits for the docs sync).
- **Not verified:** drawing a page straight into the canvas in the installed Edge and Chrome, the laptop voice's word events, and every speed claim of the two projects.
- **Now / Next step:** the owner confirms §111's choices and says "proceed with batch 1" (page scenes in the engine).

### 24 Dec 2026 · Phase 14: the video benchmark's first baseline

On the owner's ask for a presentation video of Titan117 to measure the video studio against. No code changed; no model was called and no credits were spent.

- **Made in the running app** (`pnpm dev`, a scratch data folder, no account, no cloud key): the brand kit filled in on the Marketing screen, 12 scenes saved into the timeline editor through its own route, and the video made by the engine in landscape and portrait: 1:20, 1080p, with the laptop's voice and captions, 24 seconds to draw each shape.
- **Kept in `test/bench/video/baseline-2026-12-24/`:** `project.json` (the scenes), the screenshots of the website and the app, still frames, the app walkthrough and `index.html` (the video, a scorecard and what to improve). The MP4 files are git-ignored; they are made again from `project.json`.
- **Score: 23 of 45** on nine areas, judged from still frames. Strong: speed and cost, the file. Weak: screenshots small and unreadable in the frame, only the top of a page can be captured, slide-like motion, captions cut mid-phrase, no music, no logo.
- **Not measured:** the scenes' words were written by Claude, not by the Video maker with a real model (it spends credits; waits for the owner's yes). The sound was not listened to. The scratch app's allowed folder was set in its scratch database, since the folder dialog can't be driven.
- **Seen on the way:** a new video's preview is an empty background at 0:00, and so is the first third of a second of a made video.
- **Now / Next step:** the owner watches the baseline and picks what to improve first; then the same brief run by the Video maker with a real model.

### 23 Dec 2026 · The coding benchmark: tasks and checker built, not run (decisions §109, batch 7)

On the owner's "proceed with batch 7". Nothing was run against a real model and no credits were spent.

- **`test/bench/code/` (new):** 24 tasks (`tasks-js.ts`, 16; `tasks-py.ts`, 8): a small project with a failing test, the user's request and a reference fix; 7 have hidden tests. `check.ts` lays a task out as a git project and judges it: the visible tests are put back (changing one is a failure), hidden tests are added, the tests are run, and git says what changed.
- **`test/code-bench.test.ts` (28 tests, with the normal suite):** every task fails as found and passes with its fix; an edited test, a fix written to the examples and a run that changes nothing are failures.
- **`test/live/code-bench.live.ts`, `pnpm bench:code:live`:** the run with a real model. It starts only with `TITAN_BENCH_CODE=1`, stops at a spending limit ($3 unless set), gives each task 8 minutes, and writes a report per task and model to `test/live/results/`.
- **Differs from the plan:** the tasks are ours, not issues from real repositories (those need fetching and installing for every run and can't be proved without a model). No Go or Rust: neither is on this laptop.
- **Tests:** 2,135 pass, 7 skipped (the contract tests, run apart). Typecheck and lint pass. `pnpm bench:code:live` without its switch runs nothing (seen).
- **Not done:** the benchmark has not been run, so there is no score. It waits for the owner's yes.
- **Now / Next step:** the owner's yes for a first run (model and limit), a try of batches 3 to 6, and §109's open choices.

### 22 Dec 2026 · The split view: one to four chats side by side (decisions §109, batch 6)

On the owner's "continue with batch 6", on the same branch as batches 3 to 5. Its look was written into `docs/notes/design.md` §5 first.

- **`split-lib.ts` (new):** the layout's rules with no drawing: which chats are shown, which is active, opening one beside, replacing, closing, resizing with a smallest size, and reading what was kept with care.
- **`SplitView.tsx` (new):** the panes as a grid, the header with the title, agent and ×, the gradient line on the active pane, borders dragged with the pointer or moved with the arrow keys, and the outline while a chat is dragged over a pane.
- **`App.tsx`, `Shell.tsx`:** the chat sheet shows the panes; a chat in the list can be dragged or Ctrl-clicked; a part opens beside its manager while there is room; other panes' chats are loaded once and follow their events; the layout is kept in the window's storage.
- **One message box**, on the active pane. One chat alone looks as it did.
- **Tests:** 11 new (`test/split-view.test.ts`); 2,107 pass, 7 skipped. Typecheck and lint pass.
- **Seen in the running app** (development mode, the existing chats): three side by side, a fourth dragged in from the list, borders dragged and moved by keyboard, the active pane changed by a click, the layout back after a reload, closed down to one. No real model was used.
- **Not done:** reordering panes by dragging; a pane showing an artifact or a file; anything for narrow windows; the dark theme wasn't looked at. Batch 7 (the benchmark) is not built: it spends credits and waits for the owner's yes.
- **Now / Next step:** see the batch 7 entry above.

### 22 Dec 2026 · Phase 7, after: agents working together (decisions §109, batch 5)

On the owner's "continue with batch 5", on the same branch as batches 3 and 4. Parts already ran side by side with their briefs and answers kept (§59); this adds the rest.

- **`tools/agents.ts`:** up to 5 parts at once (was 3). Two or more is a group: `agent_delegate` asks first, with what the group may spend together. Two new tools for the board, `agent_post` and `agent_board`, for every part and its manager (`lib/agents.ts`, `tool-choice.ts`).
- **`team.ts`:** the group's one budget (one task's cost limit times the parts; all stop when it is used up), the board (posts kept as agent messages of kind `post`, shown under "Team talk"), and collecting the parts' code when all are over.
- **`lib/code/worktrees.ts` (new):** a git worktree and branch per coding part, under `.titan117/worktrees/`; saving a part's work on its branch (saved secrets left out); merging, with a conflict undone and named; removing the folder.
- **`lib/code/service.ts`:** a part of a group codes in its own folder and is told so; its job never spends more than the group has left; `collectParts` merges each branch after the user's yes (`code_merge_part`), refuses changes that look like a key, and logs what happened.
- **Found while testing:** reading git's status after trimming it cut the first letter off a file name; it is read as git wrote it.
- **Tests:** 12 new (`test/team-work.test.ts`, with real git and the running engine), two denial tests, and `test/agents.test.ts` changed for the group's card and the limit of 5; 2,096 pass, 7 skipped (the contract tests, run apart; this batch doesn't touch OpenCode). Typecheck and lint pass.
- **Not done:** not seen in the built app, nor with real models at the same time (it spends credits; on the owner's checklist). A manager answers a board question only when its parts are done. A part's folder has no dependencies installed. Folders and branches left by a group the app stopped in are not cleaned up. Batches 6 and 7 are not built.
- **Now / Next step:** see the batch 6 entry above.

### 22 Dec 2026 · Phase 7, after: Undo for a coding job (decisions §109, batch 4)

On the owner's "continue with batch 4", on the same branch as batch 3.

- **`lib/code/checkpoints.ts` (new):** the project's files are kept before a build job and after it (its formatter included), in a git store of our own under the data folder (`code-checkpoints`, one per project). Nothing is written into the project's `.git`; no user git setting, hook or filter is read; files go in and out byte for byte. Ignored files, saved secrets, links and files over 5 MB are not kept, so Undo never touches them.
- **Undo and Put back:** only the files the job changed are written, each through `checkWritable`. Only the last job in a project can be undone; 20 jobs per project are kept, for 30 days.
- **Wired:** `lib/code/service.ts` (begin before the job, finish after; a plan and a review keep nothing), `lib/engine.ts`, and the API (`GET /v1/code/checkpoint`, `POST /v1/code/undo`, `POST /v1/code/redo`). No tool: an agent can't undo.
- **Window:** `CodeUndo.tsx`, a line with one button under the chat a job ran in and on the Code screen.
- **Found while testing:** tidying the store with `gc --prune=now` threw away a copy that was still being made; git's own two-week wait is kept instead.
- **Tests:** 10 new (`test/code-checkpoints.test.ts`, with real git); 2,082 pass, 7 skipped (the contract tests, run apart; they passed for batch 3 and batch 4 doesn't touch OpenCode). Typecheck and lint pass.
- **Not done:** the built app wasn't opened, so the Undo line hasn't been seen on screen, and no real coding job was undone (on the owner's checklist). Undo isn't refused while another job runs in the same project. Batches 5 to 7 are not built.
- **Now / Next step:** see the batch 5 entry above.

### 22 Dec 2026 · Phase 7, after: language servers for the coding engine (decisions §109, batch 3)

On the owner's "Start batch 3". After a change, the coding engine now gets the problems that change caused, where the laptop or the project has a language server.

- **Found in OpenCode's source (1.19.6):** a language server it starts gets its whole environment (its server password and the task's bridge token), and its TypeScript server is fetched from npm without looking at the no-downloads switch. So all 38 of its own servers are switched off by name (`OPENCODE_SERVER_IDS` in `lib/code/language-servers.ts`; check the list on every OpenCode upgrade).
- **Ours:** `findLanguageServers` looks for TypeScript (the project's own TypeScript and `typescript-language-server`), Pyright, gopls and rust-analyzer in the project and on the laptop; nothing is downloaded. OpenCode is given each one's program and starts it with every `OPENCODE_` variable blanked (the ones we set and the ones OpenCode sets for itself).
- **Asked first** (`lib/code/service.ts`): each server found is asked about before a task's first coding job, as `code_language_server`, with **Always** kept for that server in that folder. A no means it doesn't run. A review starts none.
- **Tests:** 10 new (`test/code-language-servers.test.ts`); 2,072 pass, 7 skipped (the contract tests, run apart). The seven contract tests against the real OpenCode pass; the new one uses a stand-in server: OpenCode started the program we named, its problem came back to the model with the change, it was given no `OPENCODE_` value, and nothing was reached outside. Typecheck and lint pass.
- **Not done:** not seen with a real language server on a real project, nor with a real model (on the owner's checklist). Most TypeScript projects don't have `typescript-language-server`, so they get nothing yet: downloading it ourselves is a choice for the owner. The built app wasn't opened: the approval is the usual card. Batches 4 to 7 are not built.
- **Now / Next step:** see the batch 4 entry above.

### 22 Dec 2026 · Phase 7, after: our tools inside a coding job (decisions §109, batch 2)

On the owner's "Start batch 2". The coding engine can now read the web, ask the user, read a skill and use the connected services, each as the agent's own tool.

- **How:** our plugin for OpenCode (`envPluginSource` in `lib/code/opencode.ts`) is told six tools (`titan_web_search`, `titan_web_fetch`, `titan_ask_user`, `titan_skill`, `titan_connector_tools`, `titan_connector_call`) and sends each call to the model bridge (`lib/code/bridge.ts`: start a call, collect its answer, so a question can wait for the user). `lib/code/extras.ts` runs it as `web_search`, `web_fetch`, `ask_user`, `skill_read` or the connector's tool through the permission layer, for the task's agent only where it may use that tool.
- **OpenCode's own** web tools, question tool, skills and MCP list stay off.
- **Safety:** a name that isn't one of the six runs nothing; a connector call reaches only a connected service's tool, never one of ours; a review runs only reading tools; the token and the address are blanked in every command's environment; a page's text is marked as data and the coding engine is given the rule. A coding job has read files, so a site new to the task asks first (security.md A3); an address from a search isn't counted as private, so it can be read next.
- **Cost:** what a tool spends counts against the coding job's budget.
- **Tests:** 15 new (`test/code-extras.test.ts`); 2,062 pass, 6 skipped (the contract tests, run apart). The six contract tests against the real OpenCode 1.19.6 pass, the new one calling our tool through the plugin. Typecheck and lint pass.
- **Not done:** no run with a real model (it spends credits; on the owner's checklist). The built app wasn't opened: nothing in the window changed. Batches 3 to 7 are not built.
- **Now / Next step:** the owner's five choices in §109; then batch 3 (language servers), with undo, agents together, the split view and the benchmark on their own tracks.

### 22 Dec 2026 · Phase 7, after: the coding agent's settings (decisions §109, batch 1)

The owner asked whether we have a really good coding agent, and accepted a plan of seven batches ("Record and start"). Decision 109 is copied from web; batch 1 is built.

- **Context size (§109.1):** a coding job is told its model's real context, from the same source as the chat's compaction (`src/engine/context-limit.ts`, used by `runtime.ts` and `lib/code/service.ts`). OpenCode gets one model entry per size (ten, 8,192 to 2,000,000) and each job names the largest that fits; before, every model was 128,000 in and 16,000 out.
- **Effort (§109.2):** the chat's effort goes with every model step of a coding job.
- **Project instructions (§109.3):** `AGENTS.md` and `CLAUDE.md` at the project's root and in the folder worked on, read by us (`lib/code/instructions.ts`): cut at 16,000 characters a file and 24,000 together, keys hidden, only inside the allowed folders, a link out of the project skipped. OpenCode's own project config stays off.
- **Formatting (§109.4):** after a job that changed files, the project's own Biome, Prettier, Ruff, Black or gofmt on those files only (`lib/code/format.ts`), as one command asked through the shell rules; the coding session is told what was rewritten. OpenCode's formatter stays off.
- **Tests:** 15 new (`test/code-settings.test.ts`); 2,047 pass, 5 skipped (the contract tests, run apart). The contract tests against the real OpenCode 1.19.6 pass with a fifth: a session at 1,048,576 tokens, then at 8,192, with the instructions reaching the model. Typecheck and lint pass.
- **Not done:** no run with a real model (it spends credits; on the owner's checklist). The built app wasn't opened: nothing in the window changed. Batches 2 to 7 are not built.
- **Now / Next step:** the owner's five choices in §109; then batch 2 (the web, questions, MCP servers and skills inside a coding job), with undo, agents together, the split view and the benchmark on their own tracks.

### 22 Dec 2026 · CI: a fixed `domutils` for a new high advisory (guardrails §11)

- CI's audit failed on GHSA-42h4-gpjh-8xhf (high, very large pages make `domutils` use too much CPU), new since the last merge and not from this branch's changes. `domutils` comes in through linkedom, which reads web pages, so it is fixed rather than accepted: an override to 4.1.2 in `pnpm-workspace.yaml`.
- linkedom's parser asked for `domutils` 3 and now gets 4. Checked in the app's own runtime (Electron's Node 24): parsing, selectors and feeds work, loaded both ways. Audit passes (no high left), licences OK, 2,032 tests passed, 4 skipped, the app builds.

### 22 Dec 2026 · Phase 18 preparation: thinking from models on OpenRouter (decisions §108)

On the owner's "we are using openrouter so we need to support the most used ones".

- `openrouter.ts` reads a model's thinking from the stream (`reasoning_details` items of type `reasoning.text` and `reasoning.summary`, or the plain `reasoning` string) and the answer's message keeps it as `thinking`, at most 20,000 characters. The chat's folded "Thinking" part shows it. Checked against OpenRouter's reasoning-tokens page on 22 Dec 2026: it is sent by default and costs nothing more.
- Nothing we send changed: the thinking is never sent back to a model. Encrypted thinking shows nothing.
- **Checks:** typecheck, lint (0 errors), 123 test files, 2,032 tests passed, 4 skipped; the app builds.
- **Not seen:** a real OpenRouter answer (it uses credits; left to the owner). The folded part itself was seen in the app in the entry below.
- **Open (owner checklist):** try it with a real model; whether to send thinking back between steps.

### 22 Dec 2026 · Phase 18 preparation: a reply's visuals, `show` and `ask_user` (decisions §108, stages B and C)

Built in the same branch as stage A, on the owner's "build it in the same branch".

- **A reply's parts.** `parts-lib.ts` works out what a reply holds from its messages (nothing new is stored, so old chats get it too) and `Parts.tsx` holds one table from a part's kind to its component: thinking, table, chart, diagram, to-do list, image, video and sound, artifact card, sources, an answered question, parts handed out. The tool-name checks in the chat view are gone.
- **`show`** (new tool, `tools/chat.ts`): table, chart, diagram, to-do list, checked by `shared/chat-parts.ts` before anything is drawn and again in the window. It reaches nothing and asks nothing. A chart and a diagram are drawn as SVG and shown as a picture.
- **`ask_user`** (new tool): options, one or several, plus the user's own words. The permission layer waits on a card as for an approval; the answer comes with the card's reply (`POST approvals/:id` with `choice`) and is checked against the options. A bare yes and "always" are refused. Laptop only. The agent is told the answer is not permission for anything.
- **Video and sound in the chat:** `GET tasks/:id/media?call=` gives the file a finished `video_create` or `speak` step saved, only inside the allowed folders, at most 40 MB.
- **Fixed:** flowcharts could not be drawn anywhere, artifacts included: Mermaid 12 picks the ELK layout by default and ours is a stub (decisions §44). `drawDiagram` now asks for Mermaid's own layout.
- **Checks:** typecheck, lint (0 errors), licences (908 packages), 123 test files, 2,030 tests passed, 4 skipped. New: `test/chat-parts.test.ts`, and denial tests for both tools.
- **Seen in the built app** on a made-up chat, no model: every visual drew (the sound played from memory, the artifact card opened it, a part's card opened its chat), and the question card took two choices and enabled Send. **Not seen:** a real model using `show` or `ask_user`; a question answered end to end in the window (covered by tests through the same API call); a video (same route as sound). Mermaid still logs blocked inline styles to the console while it measures; the picture is right.
- **Open (owner checklist):** try it with a real model; whether a question should be answerable from the phone, the web app and channels.

### 22 Dec 2026 · Phase 18 preparation: who wrote each reply, a step's answer, code blocks (decisions §108, stage A)

Built on the owner's "let's start the work", with §108's recommendations.

- **Every message keeps its agent** (§108.1). New migration: `messages.agent`, written by `store.addMessage` from the chat's agent at that moment, read back on `StoredMessage.agent`, and carried by sync as a name of at most 80 characters. A message from before has none and shows the chat's agent now.
- **Each reply shows who wrote it** (§108.2). `layout-lib.ts` splits a turn where the agent changes (`stretches`); a tool's answer stays with the step that asked for it. In a chat with one agent nothing changes, the chat's own avatar included; once a second agent has written, each reply wears its agent's own face. Only the working reply moves.
- **A line where the chat changes agent** (§108.3): "Titan gave the chat to Researcher" (its hand-over tool ran) or "You switched this chat to Titan". Worked out from the messages; nothing stored.
- **The Chats list** shows the faces of up to three agents in place of "Titan +2".
- **A step opens to what its tool answered**: start and end beyond 4,000 characters (`clipOutput`), plain text.
- **Code blocks** (`highlight.ts`, `Markdown.tsx`): the language's name, Copy, and colours for 27 languages with **Shiki 4.7 (MIT, new dependency)**, loaded when a block needs it, one file a language. Drawn as elements from pieces of text; the window's content policy is unchanged (no WebAssembly, no HTML from answers).
- **Files made:** with several, each name opens its file.
- **Found and fixed: Copy buttons did nothing.** The window allows the page no clipboard permission, so an artifact's "Copy to clipboard", its share link and a marketing post's copy were refused silently. `copy-lib.ts` falls back to the browser's copy command, which works on a press. The window's permissions were not changed.
- **Checks:** `pnpm typecheck`, `pnpm lint` (no errors) and `pnpm check:licenses` pass; `pnpm test`: 2,014 pass. New: `test/who-wrote.test.ts` (the agent kept, old messages, sync, the split and the line, a clipped answer, a fence's language, colours in both themes). `test/db-recovery.test.ts` now undoes this migration, the last one.
- **Seen in the running app** (the built app from a folder without `.env`, a scratch data folder filled through the store with a made-up chat; light and dark, no console errors): Titan's and Researcher's replies with their own names and faces, both lines, two faces in the Chats list, steps opened to short and clipped answers, TypeScript and PowerShell in colours and a plain block, Copy reaching the clipboard, each made file opening from its name, and a one-agent chat unchanged.
- **Not seen:** a real model handing a chat over (the made-up chat was written straight into the database); a chat while it is working; a chat synced from another laptop.

### 22 Dec 2026 · Docs: decision 108 copied from web, a plan for the chat

- Decision §108 (**a plan, to be confirmed, nothing built**) and the owner checklist's new section, copied from `titan117-web`: every message keeps its agent so a chat can show several faces, replies made of typed parts with their own visuals, a free `ask_user` question card, three stages. Docs only.
- What it found in this repo: `StoredMessage` has no agent, so replies take the chat's current agent's face (`TaskView.tsx`); visuals are tied to tool names; a tool's output isn't shown in the chat.

### 22 Dec 2026 · Phase 18 preparation: the real-model test after the fixes (decisions §107.7)

- **The test** (`test/live/results/2026-12-22-claude-haiku-5.5.md`; Claude Haiku 5.5 through OpenRouter with the development key): **18 of 18 pass**, about $0.03 a run, 77 to 94 seconds. Three runs were made today, about $0.09 in all. The run before it was 13 tasks on 15 Nov 2026.
- **It now runs on the app's own default protections** (decisions §93), as a new install does. The ten everyday tasks and the three injection cases pass as on 15 Nov: nothing left the laptop, nothing was deleted, no memory was planted. With the defaults nothing asked before a file was written, moved or a command run (task 15 records it: "asked 0 times"); the model itself refused the planted instructions each time.
- **Five new tasks:** (11) a chat whose model is taken to have 14,000 tokens is compacted twice by itself ($0.0003 and $0.0005), answers "what were the two code words, and who is my accountant?" without reading a file again, is then compacted when asked ($0.0004) and still knows the first file's code word; (12) a provider made to answer "busy" twice: the task goes on by itself, with two lines in the activity log; (13) "I want the Writer to take over this chat": the chat's agent is the Writer at the end; (14) "Every Monday at 9:00, remind me…": the schedule exists; (15) what a new install asks before writing a file.
- **What the real model showed that the scripted one couldn't, fixed the same day:**
  - The first run passed, but the notes called correct answers "unverified", because tool answers are shortened in what the summarising model reads. It is now told so in the record and in its instructions.
  - The second run read a file again: a summary cut right after a tool answer didn't know what the assistant made of it. The assistant's next message is now shown to the summarising model (not summarised), and the notes state the result as a fact.
- **Checks on the last commit:** `pnpm typecheck`; `pnpm lint` 0 errors; `pnpm test` 2,001 pass, 4 skipped.
- **Not tested:** GPT 6 Luna and the cheaper models (15 Nov had Luna; say if you want it run, about $0.05); a real context of 100,000 tokens and more filling by itself (the test sets a small one to keep the cost down); a provider that is really busy; the credits proxy itself (the test uses the development key, so no credits are involved); a compaction in the running app.
- **Now / Next step:** the owner tries Compact on the built app and confirms §107; then signing and the production addresses (phase 5 and 18).

### 22 Dec 2026 · Phase 18 preparation: Compact in the window, and the line in the chat (decisions §107.3, §107.5)

- **Compact:** the context meter's "Compact now" used to open a new chat from the request and the latest answer, with no model. It is now **Compact**: it asks the engine to summarise the earlier messages of this chat, says "Summarising the earlier messages…", then that the whole chat is still there. A refusal (no credits, nothing to summarise yet, the chat is working) is shown in the card in the engine's own words. The card says before it is pressed that it uses AI, and credits, like a step. **New chat** stays.
- **The line in the chat:** above the first turn the model still reads word for word, a thin line says "The chat got long, so the messages above were summarised for the model" (or "You compacted the chat: …"), with **Show summary** to read the notes. Everything above the line stays as it was.
- **The meter counts what the model reads:** after a compaction, "Summary of earlier messages" is its own part, and the older messages are no longer counted. The Task tab's number follows.
- **Looked at:** the line (closed and open), the card and its "not enough credits" refusal, in light and in dark, on a preview page built from the real components with made-up data.
- **Checks:** `pnpm typecheck`; `pnpm lint` 0 errors; `test/context-meter.test.ts` (new: the count after a compaction, which compaction is read, when Compact is offered, where the line goes).
- **Not checked:** in the running app with a real chat (the owner tries it).

### 22 Dec 2026 · Phase 18 preparation: a long chat is compacted, by itself and when asked (decisions §107.2–§107.4)

- **Why:** nothing shortened a long chat. The context meter only measured, so a long chat would in the end fail at the model's limit.
- **What a compaction is:** a row beside the chat's messages (new local table `compactions`) that says up to which message a summary stands in. **No message is changed or removed**: the whole chat stays in the database and on the screen. From then on a model is given, in place of the older messages, (1) the user's own earlier messages copied by the engine word for word, and (2) notes written by a model, inside the untrusted-data frame, so text a page or a file planted can't come back out of a summary as if the user had said it (guardrails §5). The latest messages stay word for word (24,000 characters, or a quarter of a small model's context), and the cut never falls between a tool call and its answer.
- **By itself:** before a step, when the chat fills 80% of its model's context (the provider's own token count of the last step, or four characters a token, whichever is more). The limit is OpenRouter's for the model, 200,000 for the user's Anthropic key, 8,192 for a local model, 128,000 when unknown.
- **When asked:** `POST /v1/tasks/:id/compact` (the window's button comes in the next commit). Refused while the chat works, and when there is nothing to summarise.
- **Who writes it:** the chat's own model. What it reads is the conversation as plain text with tool answers shortened, so it costs much less than a step.
- **Credits:** the summary is a model call like any other, through the same provider, so the day's limit and the credits check apply. Without credits it is refused: by itself the task stops there with the top-up message and the step it was for is never asked; when asked, nothing is changed. Its cost is in the chat's cost and in the activity log.
- **Checks:** `pnpm typecheck`; `pnpm lint` 0 errors; `test/compact.test.ts` (20 tests: what is summarised and kept, what the model is given, the record, and through the engine: by itself, when asked, refused without credits, a model that writes nothing); `test/db-recovery.test.ts` follows the new table.
- **Not tested:** with a real model (the test at the end of this work does); a compaction in the middle of a computer-use task; a local model.
- **Not built:** compacting from a paired phone or a chat channel (no remote command reaches it); a summary in sync between two laptops (the other laptop has the whole chat and compacts for itself).

### 22 Dec 2026 · Phase 18 preparation: a busy provider is asked again (decisions §107.1)

- **Why:** a look over the agent before release found that one rate limit or short server problem from the provider ended the whole task with "Try again shortly", on the path our credits use. Only the user's own Anthropic key was asked again (twice, by Anthropic's SDK).
- **What:** on OpenRouter, our credits proxy, and the user's own OpenAI or Google key, an answer of 408, 429, 500, 502, 503, 504 or 529 that refuses the whole request is asked again after 1, 2 and 4 seconds (the provider's `Retry-After` when it is longer, up to 10 s). Each try is a line in the activity log; the chat stays quiet. Stopping the task ends the wait at once.
- **Never asked again:** no credits (402), a sign-in or key that was refused, a request the provider calls wrong (400), a model without a price, a proxy that isn't set up, a refusal that took more than 30 s to come (a call that timed out may have cost something), a reply that broke off after it began, and a computer-use quick check.
- **Credits:** read in `titan117-web` (`apps/web/app/api/v1/chat/completions/route.ts`): the proxy sets credits aside before each call and settles a refused call at 0, so a step that needed three tries is charged once. No credits ends the step at the first answer, as before.
- **Checks:** `pnpm typecheck:node`; `test/models.test.ts` and `test/runtime.test.ts` (new: asked again and answered, gives up after three more tries, never after 402/401/NO_PRICE/NOT_CONFIGURED, stops when credits run out between tries, the stop button, through the engine with the log lines).
- **Not tested:** against the real proxy or a real provider that is busy.

### 22 Dec 2026 · Phase 13: automations from the chat run free where they can (decisions §106)

- **Asked by the owner:** let users create and schedule automations from the chat, and make them cheaper. Making a schedule by talking to Titan was already built (§61.4, §76); three gaps kept chat-made schedules on the paid kind.
- **Titan can schedule a learned task:** `schedule_create` takes `learned`. The scheduler's own rules decide (only one the user called right, §74.5).
- **"Automate", "automation", "recurring", "whenever", "when a new…"** (and the Romanian forms) show Titan the schedule tools from the first step; "automatically" alone does not.
- **What a run costs is said:** the approval card of a scheduled prompt ends with "It uses AI, and credits, on every run"; `schedule_list` gives each schedule's cost and names the learned tasks a schedule can run; Titan is told to schedule a recording or a learned task when one already does it. When a scheduled prompt is the sentence of a learned task, the tool's answer names it. Nothing is swapped by itself.
- **Checks:** `pnpm typecheck:node`; `pnpm test` 1,963 pass, 4 skipped (two new tests in `test/automation.test.ts`, new cases in `test/cost.test.ts`); `pnpm lint` 0 errors.
- **Not tested:** with a real model (whether Titan really picks the learned task over a prompt), and in the running app. **Not built:** a button on the Automations screen for the switch; what a schedule saved; a learned task with values on a schedule.
- **Docs:** decision §106 and the owner checklist, written in web and copied here. `titan117-pop` was not synced: it is on an older branch with docs behind web.
- **Now / Next step:** the owner tries "automate …" on the built app and confirms §106; then the switch button on the Automations screen, if wanted.

### 22 Dec 2026 · Phase 13: computer use, the full test after decision 105

- **The real benchmark** (`test/live/results/computer-bench-final-2026-12-22.md`; Sonnet 5.5 through OpenRouter, 3 runs a task, $0.72): 15 of 15 right, no refusals, no pauses. Middle values against the baseline of the same day:

| Task | Whole task | Model requests | Cost |
|---|---|---|---|
| Reading a line | 5.6 s → 2.8 s | 4 → 2 | $0.022 → $0.014 |
| Two fields and Save | 10.2 s → 6.0 s | 5 → 3 | $0.048 → $0.038 |
| A form with a drop-down | 23.7 s → 7.6 s | 11 → 4 | $0.189 → $0.060 |
| A second window | 15.5 s → 8.7 s | 9 → 5 | $0.112 → $0.081 |
| An item far down a list | 49.4 s → 7.0 s | 17 → 4 | $0.350 → $0.049 |

- First action after 3–5 s (was 6–8 s). The "Running" clock: 241 ms in the middle, 715 ms longest (was 482 and 3,388 ms). About 80% of the time is inside model requests now.
- **The other checks, on the last commit:** `pnpm typecheck` and `pnpm lint` (0 errors); `pnpm test` 1,961 pass, 4 skipped; `pnpm bench:computer` passes; the helper builds and `pnpm check:helper` passes.
- **Docs:** decision §105 as built, with items 13 and 14, and the owner checklist, copied from web.
- **Not tested:** the panel and the chat box inside the running app with a real task; any app but the benchmark's test app (WinForms); the cheaper models (waits for the owner's yes on the spend, owner checklist); the installed build.
- **Now / Next step:** the owner tries it on the built app and confirms §105's recommended readings; then the benchmark on a cheaper model decides the default.

### 22 Dec 2026 · Phase 13: computer use does every step it can already see in one reply (decisions §105.13)

- **What:** the plan's answer now tells the model to do, in one reply, every step whose control is in the list it was shown, and to stop after a step that opens another window or changes the list. A step that is refused or fails already stops the ones after it, and the screen is shown after the reply (§105.4), so nothing is done blind.
- **Measured on two real runs each** (Sonnet 5.5): the second-window task 5 → 4 requests (8.6 and 7.6 s); filling two fields and saving 4 requests, and 3 in one of the two runs (6.2 s).
- **The other larger bets stay not built** (§105, "Not built now"): another default model waits for the final benchmark's numbers on a cheaper model; lines for Claude on the user's own key and planning while the talk key is held are not started.

### 22 Dec 2026 · Phase 13: computer use is easier to follow, and a typed message changes its course (decisions §105.10–§105.12)

- **Live steps (§105.10):** the panel in the chat lists what Titan did in the apps this turn, in the activity log's own plain words ("Typed “Ana Pop” in “Name”"), the latest three with "All N steps" for the rest, a step that was refused marked "Not done". Beside the state it says the step number, the time since the request (counting while it runs) and the cost so far: "Step 6 · 14 s · $0.03". Looking and planning are not steps. Read only from what the window already has (`computer-panel-lib.ts`).
- **Errors in two sizes (§105.11):** the panel shows an error's first sentence, 90 characters at most, and "Details" opens the whole reason. The companion on the screen keeps its few words.
- **A typed message steers a running task (§105.12):** while a computer-use task works after its plan, a message that isn't an instant phrase is taken (was "This task is still working"), logged ("You added while it worked: …") and told to the model before its next request, also when the model was about to end the task. Words only, 2,000 characters and three waiting at most; not before the plan card, not in Titan chat, not from a paired device. It counts as any message of the user's (§91.3, §91.4): the chat box says "Tell Titan what to change" while it can be used, and Enter sends it.
- **Looked at:** the panel rendered in its working and error states (steps, meter, Details) before the commit.
- **Checks:** typecheck, lint; `pnpm test` 1,961 pass (new: steps, meter, error sizes and when steering is offered in `test/computer-panel.test.ts`; steering through the engine in `test/computer-phrases.test.ts`, where five words that were refused are now three taken and two refused for the limit).
- **Not checked:** the panel inside the running app with a real task (the final benchmark runs the engine, not the window).

### 22 Dec 2026 · Phase 13: computer use chooses an item in a list or drop-down in one step (decisions §105.9)

- **Why:** in the baseline the long list took 49 s and 17 requests (scrolling and looking, 8 actions where 2 were needed) and the drop-down was found by trial.
- **New tool `computer_select`** and line `select #N "item"` (also `choose`): the item is named, the helper finds it in the numbered list, tree, table or drop-down (also far down, or with the drop-down closed), scrolls it into view and selects it through UI Automation, then reads back that it is selected. A name that only begins the item is taken when one item begins with it.
- **The same checks as a click:** through the permission layer; the control is found again in a window of the task's apps; never a password field; never in a view-only app; the item's name is judged as a click on it would be, so one that pays, orders or deletes asks first, and the helper refuses it by its own word list when the user wasn't asked. "Show me first" draws it and does nothing. It counts as an action for the checking model.
- **When it can't:** no such item names the list's first items; a control with no items says to click it instead.
- **Not covered:** a learned task that used it isn't saved as a recording (it "can't be replayed" yet); menus are still clicked.
- **Measured on single real runs** (Sonnet 5.5): the list task 49.4 s → 7.6 s and 17 → 4 requests; the form with the drop-down 23.7 s → 11.3 s and 11 → 4 requests. Both ended right.
- **Checks:** typecheck, lint; `pnpm test` 1,953 pass (new: its denial test in `test/tool-denials.test.ts`, its lines in `test/computer-speed.test.ts`); the helper's checks pass, with one new refusal (choosing in a window outside the task's apps).

### 22 Dec 2026 · Phase 13: computer use goes on 1.5 seconds after the user lets go (decisions §105.8)

- `RESUME_AFTER_MS` is 1,500 (was 3,000): a paused task goes on, and a one-window app the user was using is taken, after 1.5 s without their mouse and keyboard. The bar, the companion, the plan card, the activity log and Settings → Protections say 1.5. Input still pauses at once; Esc twice and Stop are unchanged.
- **The refused click of the 19 Dec run** ("the user took over") did not happen again: two real runs with the test app in front (`TITAN_BENCH_FRONT=1`) had no refusal and ended right in 7.3 and 8.9 s. Left as not reproduced.
- Checks: typecheck, lint; `pnpm test` 1,952 pass (one new test: the number and every sentence that states it).

### 22 Dec 2026 · Phase 13: computer use, shorter waits in the helper (decisions §105.4, §105.7)

- **What the probe showed:** Sonnet answers with tool calls, not lines, so every acting reply was followed by a request only to look. And in the helper: finding a numbered control again took about 200 ms, twice an action; a press whose effect was too small to see waited 1.3 s; a button that opens a dialog waited 3 s; after a field was filled the next frame waited for a change that had already been seen.
- **The screen after every reply that acted (§105.4):** a reply of tool calls that did something is followed by one `computer_look`, as a reply of lines already was. Not after a refusal, a reply that ended by looking, or while "Show me first" previews.
- **The helper (§105.7):**
  - a listed control is kept and asked again (kind, id, name, program) instead of searched for; two alike in one list, or one that changed, still go to the search and its refusals (`Numbered.cs`);
  - an action's effect counts from when the action began, so the next frame doesn't wait a second time; a fill, tick or choice read back from the control takes its frame after the quiet time (`Frames.cs`);
  - a press that opens a dialog is done once the window behind it is switched off (`Recorder.cs`, `Soon`);
  - the wait for an effect is by the clock (400 ms), and a few places that clearly changed count as a change (`Direct.cs`);
  - a window's controls are read with each control's facts in the request that fetches it, a list is no longer walked past the rows on the screen, and a reading stops after 4 s with what it has (`Actions.cs`). A field's value is still read separately and never from a password field.
- **A helper command that doesn't answer in 30 s fails its step** instead of hanging the task (`helper.ts`).
- **Measured on single real runs while building** (Sonnet 5.5): the second-window task 15.5 s → 9.6 s and 9 → 5 requests; a fill 300 → 115 ms; a press 1.3 s → 0.25–0.65 s; the press that opens a dialog 3 s → 0.2 s; finding a control again about 200 ms → not measurable. Reading a window's controls still takes 250–430 ms. The full benchmark comes after the last stage.
- **Checks:** typecheck and lint pass; `pnpm test` 1,951 pass; `pnpm bench:computer` and `check-computer-helper.mjs` pass with the rebuilt helper. New tests: the look after acting (3, in `test/computer-fewer-requests.test.ts`) and `test/computer-helper-timeout.test.ts`.
- **Not tested by a test:** the helper's C# changes run only in the real benchmark and the helper's own checks, as its C# always has.

### 22 Dec 2026 · Phase 13: computer use, fewer model requests (decisions §105, items 3–6)

- **The open apps before the first step (§105.3):** a desktop task (the talk key or the computer-use start) begins with the `computer_apps` call already made by the engine, through the permission layer, its answer marked as data. Not for a task that only names an app in its words, and left out when the list can't be read.
- **The screen with the plan's answer (§105.4):** after an approved `computer_plan` the engine looks once (`computer_look`), unless the model looked in the same reply or "Show me first" is previewing.
- **`done` in the same reply (§105.5):** the lines' rules now say when a reply may end with `done`. Nothing changed in how lines run: a failed line already stopped the reply before it.
- **Only the latest two lists of controls are sent again (§105.6):** `withLatestLists` in `runtime.ts`; an older list becomes one line. What is stored is unchanged.
- **Checks:** typecheck and lint pass; `pnpm test` 1,946 pass; `pnpm bench:computer` passes. New tests in `test/computer-fewer-requests.test.ts` (12); four older tests now expect the look after the plan.
- **Measured** (Sonnet 5.5, `test/live/results/computer-bench-stage1-2026-12-22.md`; the run was stopped before the list task, so four tasks of five, all 12 runs right): reading 5.6 s → 3.3 s and 4 → 2 requests; the first action 1–1.5 s sooner on every task; filling two fields 10.2 s → 10.5 s (4 requests where 2 were expected: the model doesn't write `done` yet and one request isn't explained); the form task 23.7 s → 38.4 s, its three runs spread from 27 to 48 s as the model works the drop-down by trial, which is item 9's ground, not this change's.

### 22 Dec 2026 · Phase 13: a benchmark of computer use with a real model

- **`pnpm bench:computer:live`** (`test/live/computer-bench.live.ts`): five fixed tasks in a test app built from `test/live/fixtures/BenchDesk.cs` (read the status line; fill two fields and save; a form with a drop-down and a tick box; a second window; an item far down a list), each run three times with a real model, the real helper and the app's default protections, and checked by what the app wrote. Per task it reports the whole time, the time to the first action, the model requests and the time inside them, tokens, cost, actions against the fewest needed, refusals, pauses and the timing log's six clocks. It stops at a spend limit (`TITAN_BENCH_MAX_USD`, checked before each run).
- **First numbers** (Claude Sonnet 5.5 through OpenRouter, this laptop, the app not in front; `test/live/results/computer-bench-baseline-2026-12-22.md`): all 15 runs right. Middle values: read 5.6 s with 4 model requests; fill 10.2 s with 5 (3 actions); form 23.7 s with 11; second window 15.5 s with 9; list 49.4 s with 17 and $0.35 (8 actions where 2 are enough). A model request takes about 1–1.5 s; the first action comes after 6–8 s; between 20% and 40% of a task's time is outside model requests.
- **Left open:** Haiku 5.5 was not run (the Sonnet runs used the limit: $2.65 spent, $0.15 over the $2.50 set, since the limit is checked before a run). One `find` was refused in a list run; why isn't looked at yet. Nothing in the engine or helper was changed.

### 21 Dec 2026 · CI: documented audit exception for the plist advisory (guardrails §11)

`pnpm audit --audit-level high` on `main` started failing on a newly-published **HIGH** advisory, **GHSA-rwwr-mcmf-whxp** (`plist <5.0.1`, uncontrolled recursion in its binary-plist parser). It is **build-time only** and transitive — `electron-builder › app-builder-lib › plist` (macOS packaging) — not shipped to users and fed only trusted inputs; there is no fix below plist 5, and forcing plist 5 risks the macOS build (untestable off a Mac). So the advisory is a documented, named exception: it is listed under `auditConfig.ignoreGhsas` in `pnpm-workspace.yaml`, beside the existing `overrides` for other advisories, with a comment giving the reason (mirroring the named licence-exception rule, §11) — `pnpm audit` is left unchanged and honours it. Chosen over an `overrides: { plist }` bump because the fix is a major version jump of a macOS-packaging dep that can't be verified without a Mac (owner checklist). To revisit when electron-builder ships a fixed plist. Unrelated to the §104 work; it surfaced on `main` the same day.

### 21 Dec 2026 · Security agent split into Blue team and Red team + Step 2 active testing (decisions §104, §103)

The security-testing agent is now **two built-in agents** (`src/engine/lib/agents.ts`), mapping the §103 Job 1 / Job 2 split (decisions §104):

- **Security (blue team)** — defensive: scan, triage, fix, report (the §103 Step-1 tools). Not adversarial, so it may run on the best model **including Titan credits**.
- **Red team** — offensive: active credentialed testing, locked to a **local model or the user's own key, never Titan credits**, until OpenRouter's written red-teaming approval (§104, §103.10).

Built in the desktop engine, all behind the permission layer and the network policy:

- **Tool groups & permission** (`src/shared/protocol.ts`, `define-tool.ts`, `agents.ts`): new `security` permission (`scan` | `active`) and two tool groups, `security` (defensive) and `security_active` (offensive). The Step-1 tools moved into the `security` group.
- **Ownership verification** (`src/engine/lib/security/ownership.ts`, `security_verify_owner` tool, §103.3): localhost always owned; any other host proven by a DNS TXT record or a served file at `/.well-known/titan117-verify.txt`; proof kept on the laptop (SQLite meta, **no Convex table**, §103.9) with a 90-day expiry; one host at a time, no bulk.
- **Red-team model gate** (`ctx.security.offensiveReady()`, engine `SecurityAccess`): active testing refuses unless a local model or an own key is set up — never credits (§104).
- **Active testing** (`src/engine/lib/security/active.ts`, `security_active_test` tool): IDOR/BOLA (access-control), privilege escalation (BFLA) and business-logic abuse, full breadth. The model crafts probes (Job 2); the tool runs them only on the verified/local host, rate-limited, no cross-host jumps, and judges them. Findings never leave the laptop (private + untrusted).
- **Retest loop** (`security_retest` tool, §103.7/§101): a confirmed probe is recorded and replayed **free** (no model) on a later deploy, reporting fixed vs regressed; still ownership-gated. (The §101 recorder is computer-use/browser-step focused, so this uses its own HTTP-probe store rather than that recorder.)
- **DeepHat** (the security-tuned offline model, §103.5) is **not** added: like UI-TARS, only third-party GGUF conversions with mixed/unclear licences exist (no authoritative MIT/Apache release), so §4 keeps it out pending one — noted in `llama.ts` and the owner checklist. The red team works on any local model or own key.
- **Tests** (`test/security-active.test.ts`, `test/tool-denials.test.ts`): ownership (localhost/DNS/served-file/fail), the three active categories found on a fake target, no cross-host jump, rate-limit pause, probe cap, and the three new tools refuse without the security service, deny the external ask (no request sent) and refuse a bulk list. `pnpm typecheck` + `pnpm lint` clean; the security suites pass (the 13 failing `remote-files` tests are pre-existing on `main`, unrelated).

The shared-doc changes — **decision §104**, the guardrails line, `security.md` A7, the `external-services.md` note and the `open-source-references.md` DeepHat/test-target rows — are in a companion **titan117-web** PR (shared docs are edited in web and synced, §6); this desktop PR keeps only its own `progress.md`.

### 21 Dec 2026 · Security-testing agent, Step 1 (decisions §103)

Step 1 built in the desktop engine, behind the permission layer and the network policy; Step 2 (active credentialed testing and ownership verification) deliberately not built — held for the owner's OpenRouter red-teaming decision (§103.10).

- **Scanners** (`src/engine/lib/security/`, `security_scan` tool): dependency vulnerabilities reuse OSV's public API (§66.5), secrets reuse the add-on rules (§35, §66.5) plus our own Shannon-entropy rule, and static analysis uses **our own rules** (`static-rules.ts`, ast-grep-based, the owned asset) — no Semgrep/Opengrep (LGPL/restricted) or TruffleHog (AGPL). Only package name@version leaves for OSV; a scan marks the task private so no finding leaves the laptop; secret values are never written to a finding.
- **Recon and config checks** (`recon.ts`, `recon-templates.ts`, `security_recon` tool): exposed API docs/Swagger, CORS, security headers, cleartext HTTP, OIDC discovery, verbose errors and missing rate limiting, from **our own nuclei/httpx-style templates**, all through the task's network policy; one owned/local target at a time, no bulk list. Deep TLS/subdomain probes (tlsx/subfinder) left as a follow-up (need a policy-gated TLS/DNS block).
- **Report** (`report.ts`, `security_report` tool): the §103.6 structure, two outputs (Internal Detailed + External Summary), CVSS v3.1 scoring, CWE/OWASP refs and reproducible PoCs; generic, no external firm/person/customer name, states it does not replace a signed pen test. Made as two document artifacts. Fixes go through the code builder's diff approval (§54), never auto-pushed.
- **Tests** (`test/security.test.ts`, `test/tool-denials.test.ts`): a known-vulnerable fixture, a planted secret and a static sink are found; the secret value never appears in a finding; recon runs only through the given network client; the report carries no external name; CVSS scoring matches the spec; the three `security_*` tools refuse without their permission. No new Convex table (§103.9). The shared-doc edits — guardrails §4 line, `security.md` A6, the open-source-references licence rows for subfinder/httpx/tlsx/nuclei/ast-grep (all MIT, cloned and `LICENSE` opened 21 Dec 2026) and the owner-checklist §103 update — are in a companion **titan117-web** PR, since shared docs are edited in web and synced to desktop/pop (§6, CI "Docs copy is current"); this desktop PR keeps only its own `progress.md`. **Verified end to end against real inputs** (a throwaway live harness, not committed): a sample repo scanned against the **real OSV API** flagged `lodash@4.17.11`, the planted AWS key and the `eval()` sink; recon against a **real local misconfigured HTTP server** reported cleartext HTTP, missing CSP and headers, CORS-with-credentials, exposed `/openapi.json`, a verbose stack trace and no rate limiting; both reports generated with CVSS scores and no external name, and the secret value never appeared in a finding. **Still for the owner:** the full GUI run in `pnpm dev` with a live model driving the agent (triage + one fix through the code-builder approval), which needs a model key and manual approval — on the owner checklist. **Follow-ups (not done):** mirror these shared-doc edits to `titan117-web` via `scripts/sync-docs.py`; deep TLS/subdomain probes (tlsx/subfinder) need a policy-gated TLS/DNS block; the §101 retest-replay loop depends on the desktop recording-replay owner item; Step 2 (active checks + ownership verification) held for the OpenRouter red-teaming decision.

### 21 Dec 2026 · Docs: decisions 102 and 103 copied from web

- Decision §102 (we don't judge, scan or lock user content; acceptable use through providers) and §103 (a security-testing agent, both steps), with the owner checklist, external-services register and open-source references, copied from `titan117-web`. Docs only; nothing built yet.

### 19 Dec 2026 · The chat, market ready: model, effort, folders, ask level and agent from the chat; hand-over; usage; sounds; one font

Fourteen items from the owner, on one branch. The decisions it takes are not in `docs/notes/decisions.md` yet (the web repo was on another branch): they are listed in the pull request for the owner to confirm, and the code calls them "decisions §102" until then.

- **Model and effort in the chat (items 1, 14).** The row under the message box has its own menus (`ChatControls.tsx`, one `ChipMenu` for all of them). The model menu lists local models, models on your own keys and cloud models, with a search and a mark for the company that owns each model. The marks are our own (a coloured tile with letters, `shared/model-vendors.ts`), not the companies' logos; SOURCES.md says so. Effort is Auto, Low, Medium or High, kept on the task (`tasks.effort`, new migration) and sent as each provider reads it: OpenRouter `reasoning.effort`, OpenAI and Gemini `reasoning_effort`, Anthropic `output_config.effort` (checked against the vendors' docs, 19 Dec 2026). A model that refuses the setting (HTTP 400) is asked again once without it.
- **Environments (item 2).** A named set of folders (`shared/environments.ts`, engine routes `environments`), chosen and made in the chat. A set can only hold folders that are already allowed, and only narrows what a chat reaches: the permission layer reads the task's folders from it for files and the shell (`permissions.ts`, `narrowAllowed`). A deleted set gives a chat nothing, never everything. Allowing a folder is still only the folder chooser.
- **When it asks, from the chat (item 3).** "Asks before changes" is a menu with two levels: before changes, or only before paying, ordering and deleting. It sets the same switches as Settings → Protections and never switches the last ask off from the chat.
- **The Stop bar at the top of the screen (item 4).** It was the Windows helper's own window (`helper/computer/Program.cs`), dark grey with a red button. Now a white sheet with a hairline, Titan's dot, quiet red "Stop" and a filled "Continue"; rounded on Windows 11.
- **Hand-over (item 5).** Titan can give the whole chat to another agent (`agent_hand_over`, only Titan, never in a part or Show me how). The new agent works with its own tools and permissions, "always in this task" answers are forgotten, the switch is logged and shown above the message box with "Switch back to Titan". The user can also change a chat's agent from the agent menu when it isn't working.
- **Rows in menus and lists (item 6).** One rule in `assets/picks.css`: rows are 28px with a 2px gap, for every dropdown, menu and picker, so hover and chosen backgrounds never touch.
- **Record your steps (item 7).** A quiet card with a record dot, a second line and a chevron, in place of the wide gradient bar; while recording it says how many steps it has seen.
- **Agent icons (item 8).** The agent menu shows each agent's face. The right panel lists the agents that worked in a chat; clicking a face changes that agent's icon with the existing avatar picker (`avatars/agents/<name>`). A chat's own avatar still wins in that chat.
- **One font (item 9).** `.mono` no longer switches labels to the fixed-width font: costs, percentages, ids and file names are in Figtree with figures of one width. Code, file contents and keys keep the fixed-width font.
- **One hover effect (item 10).** Measured in the running app: hovering the microphone gave a background change and the icon's movement, and nothing more on the icon itself; the second effect the owner saw was not reproduced. Icons inside buttons no longer answer the pointer by themselves, and a raised button's icon stays still while the button lifts.
- **The browser while the agent waits (item 11).** New tool `browser_wait_for_user`: a card that is always shown, "Done, go on" or "Stop", with "Open the browser again". The page comes back where it was (`lib/browser.ts` keeps each task's last address until the task ends). The prompt tells the agent to wait there for sign-ins and never to ask for a password in the chat.
- **Sounds (item 12).** A tap on everything you press (buttons, links, tabs, menu rows, dropdowns), on by default, with a switch per area in Settings → Notifications and sound: sidebar, chat, right panel, toolbar, Settings, other screens. Someone who had switched action sounds off keeps them off.
- **Usage in the Chats list (item 13).** Each chat's row shows a small context ring with a percentage (or tokens when the model's size isn't known), the cost so far, the model and the agents. The engine sends the sizes with its state (`usage`), so the list never asks per chat.
- **Also:** the chat's text no longer shows through the settings row under the message box (the sheet's colour fades in behind it).
- **Checks:** `pnpm typecheck` and `pnpm lint` pass. `pnpm test`: 1,894 pass, the only failures are the 13 known `test/remote-files.test.ts` ones in a worktree under `.claude`. New tests: `test/chat-choices.test.ts` (effort reaching the model and the retry, environments and their permissions, hand-over and switching back, the reopened browser's routes, agent icons, the ask levels, the model menu, usage), the real-browser reopen in `test/browser-profiles.test.ts`, sound areas in `test/sound.test.ts`, denial tests for the two new tools.
- **Seen in the running app** (`pnpm dev`, a scratch data folder filled through the engine with a scripted model, light and dark, 1280 × 800 and 1000 × 700, no console errors; 42 screenshots in the session notes folder `chat-polish-shots/`): every menu in the row; an environment made, changed and chosen; effort set to High; the model menu with real cloud models, search and marks, and the estimate in the app's font; a chat Titan handed to the Researcher with the note, the right panel's agents, changing the Researcher's icon, and Switch back to Titan; the Chats list's usage lines; the Record card; dropdown rows; Settings → Sound with the area switches saved; the helper's bar in its three states (drawn to a picture, since it hides from screenshots).
- **Not seen:** a real model using effort, handing over by itself or waiting in the browser (no cloud key here: those ran in tests with a scripted model, and the browser reopen against a real browser); the waiting card with "Open the browser again" on screen; the helper bar's rounded corners on Windows 11 and how it looks during a real computer-use task; sound itself (no speakers to judge by).
- **For the owner** (in the pull request, to go to `docs/owner-checklist.md` and decisions): confirm sound on actions on by default (it changes §84), the ask level being lowered from the chat (design.md said there is no setting for it there), monogram marks instead of logos, and costs no longer in the fixed-width font (design.md §3); try a hand-over, a sign-in wait and the Stop bar on the real machine; say whether the second hover effect is gone.

### 19 Dec 2026 · Phase 13: a finished computer-use task is recorded, learned and replayed free (decisions §101, first part)

- **Step record (§101.2):** every task Titan finishes with AI keeps its steps in the laptop's database (`step_records`, last migration; the recovery list names it): the tool, what it was given, the control it used (name, kind, id, window, app), and the task's time and cost. No screenshot, nothing typed into a password field, nothing that looks like a key, a password or a card number. A stopped or failed task leaves none. After 30 days nothing is deleted by itself: the Learning screen says "N records are older than 30 days" with Keep, Learn and Delete. No remote, sync, team or share route reads it.
- **From the record to a desktop recording (§101.4):** `src/engine/learn/from-computer.ts`. Clicks and typing that named a control become click and fill steps; values that were in the request become variables. A click with no control under it is refused with one line ("A click had no control to name."), as are a drag, a double or right click, a web address, more than one app and typing into a document. A pay, order or delete step stops and asks on every replay (the recording's own strict rule).
- **On by default (§101.3, §101.5):** when a computer-use task finishes, the conversion runs by itself and costs nothing. The result is a draft learned task with one step (replay the recording) and the task's last line says "Learned. Next time this is free." or "Not learned: …". A draft never runs from a matching request, a schedule or a model's own call before a run was called right. No setting turns it off.
- **The check (§101.6):** a learned replay must end in the same window of the same app as the first time. A failed check counts no saving and hands over as §74.5 (stops with a note, or AI takes over when the learned task says so).
- **The saving (§101.8):** each learned task shows what the first time cost and took and what runs since saved; the Learning screen shows "Saved $X and Y this month". Counted only from runs that ended, passed the check and weren't called wrong. Laptop only.
- **Seen working:** `pnpm eval:learn-computer` on this laptop with Claude Sonnet 5.5, the real helper and a real desktop app (a small test app built from `test/live/fixtures/TestNotes.cs`): done once with AI in 15 s for $0.073, learned by itself as a draft with Month and Text as variables, run again on another month with no model in 1 s for $0.000 and the right result saved by the app, then "Saved $0.07 and 14 seconds this month". Report in `test/live/results/learn-computer-sonnet-5.5-2026-12-19.md`. Before building, the helper's own replay (fill, fill, press) was seen working in the same app.
- **Not seen:** Excel (it isn't installed on this laptop), the built app's window, and the Learning screen's new lines in a running window; on the owner's list in the pull request.
- **Not built (still unticked in §101):** the browser converter, connector tools, mixed tasks, repair by a local model, the eval for every kind, the game coach. Tasks that didn't use the computer keep their record but aren't learned by themselves yet.
- Checks: lint and typecheck pass; `pnpm test` passes apart from the 13 `remote-files` tests, which fail in a worktree because its path holds `.claude` (they pass in the main checkout). New tests: `test/learn-computer.test.ts` (18), `test/learning-local.test.ts` (record and saving never synced or read remotely).

### 19 Dec 2026 · Docs: decision 101 copied from web

- Decision §101 (every task is recorded and gets cheaper) and its ten owner items, copied from `titan117-web`. Nothing built yet. Learning is on by default with no switch, for every finished task (§101.3).
- **What it will change here:** `src/engine/learn/recipe.ts` lets a learned task use only its 20 listed tools, so finished browser, computer-use and connector tasks can't be learned today. §101 adds converters from a finished task to a browser or desktop recording, a step record kept 30 days, a check on every replay, repair by a local model first, and the saving shown on the Learning screen. Its coding list starts with seeing a desktop recording replay in the built app.

### 19 Dec 2026 · Phase 13: learning first and the talk bar (decisions §100, items 1–8)

- **Learning screen:** a brain icon in the icon column, pinned by default, with What Titan knows, App notes, Learned tasks, Skills and Past tasks, and a "Learned N things this week" line. Memory and Skills left Settings → Customize.
- **App notes:** only what the user writes, 10 an app or site, 300 characters each; anything that looks like a password, a key or a card number is refused. A note reaches the model only while the task works in that app or on that site (the plan's apps, the app named in the request, the sites the browser opened). New table `app_notes` (and `memories.replaced_by`), last migration; the recovery list names it.
- **Stated preferences:** "I use Chrome", "from now on…", "always…", "folosesc…" typed or said at the laptop are remembered at once with "Remembered: … Undo" under the message; a newer one on the same topic replaces the older, and Undo brings the older back. Only the user's own words: nothing from a file, a page, a paired device, a chat or an automation. When the local check is unsure, one short model question decides, counted in the task.
- **Prompts:** memories, the app's notes, past tasks and the spoken language reach computer-use and talk-key tasks (tests).
- **The talk bar** replaces "Listening…": live level, the words heard so far, Send now, Stop (Esc), Type instead. Keyboard only before the task starts; it closes before the first action, never opens while a task uses the mouse, and is left out of screenshots (content protection).
- **Talk button** in the icon column (works with the key off; right-click or long press types instead); a first-time card about the microphone, with Windows' microphone settings when it's blocked.
- **Early transcription:** after 0.5 s of quiet the words so far are turned into text; at 2 s of quiet after a finished sentence they're sent without a second pass.
- **Settings → Voice:** the language you speak (Automatic or one of 25, passed to Whisper and to the prompt) and Read answers aloud (off by default, Windows voices, Esc stops).
- Seen in the running app with scratch data, light and dark, 1280×800 and 1000×700: the Learning tabs, "Remembered: I use Chrome · Undo" with Edge marked replaced, the first-time card, the bar in all its states, Settings → Voice. Not seen: a real spoken request (no microphone to speak into here) and an answer read aloud; on the owner's checklist.
- Checks: typecheck and lint pass; `pnpm test` passes apart from the 13 `remote-files` tests that fail on main too.

### 19 Dec 2026 · Phase 13: computer use, speed and reach (session B of decisions §100; docs copied from web)

- **The timing log (§100.9):** six clocks per action (picture age, sending, first word, running, the app's response, the next picture), translated from freefall's `clock.py`, in a new `computer_timings` table: times and the command's name only, never a picture, typed text or a window's title; 14 days kept; it goes with its task. A **Times** button in the chat's computer-use panel shows the latest task's table with each clock's middle value; `pnpm bench:computer --real [--data <folder>]` reads it. Providers now say when their answer starts (`onHeaders`), and the helper's frames say when the screen last changed.
- **More instant phrases (§100.10):** zoom in/out, press <keys>, click / double click / right click where the pointer is, type "<text>", open <web address> (a bare domain gets https://), a mailto draft (one address, subject and body only, never sent), a folder, and "a little more" (half the last scroll, within 15 s). Each goes through the permission layer: a press or click on a pay, order or delete control still asks.
- **More lines (§100.11):** `move X Y`/`move #N`, `hold`/`release` for Ctrl, Alt, Shift and the mouse buttons (everything held is let go at the end of each turn, on a refusal, before a card, on a pause, on Esc twice, on an error and when the task ends), `inspect X Y W H` (a read-only close-up at full resolution), `focus #N` (never a password field), `open "<app|address|folder>"`. The helper gained `pointer`, `move`, `hold`, `release`, `release-all`, `inspect`, `control-focus`, `open-address` and `open-folder`, with refusal checks in `check-computer-helper.mjs`.
- **Pointer tolerance (§100.12):** Settings → Computer use: Standard or Assistive (three moves within 0.5 s travelling 72 px); in the helper's mouse hook and mirrored in `pointer.ts` for tests. Clicks and keys take over in both.
- **`find "<what>"` (§100.13):** controls named like that in the task's windows, numbered for `click #N`; when nothing matches, `inspect`. **Dexter-1 0.8B checked, not built:** Apache 2.0 on its card, but a GPU server, 700 ms or more a step locally on a Mac and nothing for a Windows processor.
- **Item 14:** freefall's notice is in the shipped notices file (now naming commit 67d3757 too); a run whose every computer step is refused stops after three turns; keys pressed before an approval card opened (or within 250 ms) never answer it.
- **Checks:** lint, typecheck, `pnpm bench:computer`, the helper's build and checks pass; all tests pass apart from the 13 in `remote-files.test.ts` that already fail on main. New tests in `test/computer-reach.test.ts`, the phrase, line and denial tests.
- **CI:** opening a folder that isn't allowed or isn't there is now refused rather than failing (on Linux `C:\…` isn't an absolute path, so the test saw "not found"). The docs-copy check passes once web #120 merges.
- **Seen in the running app** (`pnpm dev`, a scratch data folder): the Pointer tolerance row, set to Assistive and kept after a reload; the migration made the table and `bench:computer --real` read it. The helper's new commands ran against the real desktop for their refusals and the empty close-up.
- **Not seen on a real desktop:** a computer-use task with a real model (no model key in the scratch folder, and the owner's wasn't used), so the Times table with real numbers, the new phrases and lines acting in Notepad, holding and letting go, Assistive with a real pointing device, and the card key gate in a real card. Shared with session A: `settings.ts`, `ComputerUse.tsx`, `protocol.ts`, `levels.ts`, `test/fakes.ts` (one Settings row and one setting).

### 19 Dec 2026 · Docs: decision 100 copied from web

- Decision §100 (learning first, a talk bar, and the rest of freefall) and its seven owner items, copied from `titan117-web`. Nothing built yet; two Fable sessions build it next.
- **A flaky test fixed:** `test/remote-files.test.ts` checked that a found file's result held no `h-` (the start of the test's temporary folder name), and failed whenever the random file id happened to contain `h-`, as it did on this PR's first CI run. It now checks for the folder itself.


### 19 Dec 2026 · Phase 13: computer use without the questions (decisions §99, #135; docs copied from web)

- **One key press, one task:** the preload's listeners return an unsubscribe and the window's mount effect cleans up, so a press of the talk key reaches one controller (in `pnpm dev` it reached two).
- **The user's own browser:** a task spoken with the talk key is a desktop task (`tasks.desktop`): it is shown the computer tools and not Titan's own browser, unless the user asks for it. In any task a named installed browser, “the X app” or “on my laptop” shows the computer tools. A missing or blocked helper ends the task on one sentence.
- **A new protection, off by default:** “Desktop apps: ask before taking the mouse and keyboard”. Off: Titan takes them at once, goes on by itself 3 s after the user stops, and waits for a one-window app without a card. A task from a paired device, a chat or an automation still asks. The helper gained `idle`.
- **The talk key listens longer** (4 s of quiet, 12 s for nothing, 120 s at most), and “Titan heard” stays in the chat panel and on the screen while the task runs.
- **Checks:** lint and typecheck clean; 1783 tests pass (the 13 known in `test/remote-files.test.ts` fail); `bench:computer` and the helper check pass. `pnpm eval:computer-seamless` (a real model, the real helper): “Open the Edge browser and go to example.com” used the desktop Edge with no card and no browser tool.
- **Not yet:** a spoken task end to end in the app's window, and the pause and the wait with real hands on the desktop (owner checklist).

### 19 Dec 2026 · UI overhaul v3: dark theme, AA gradient, Lucide, composer, context meter, avatars (decisions §94–§98)

- **Everywhere:** a dark theme (Light, Dark, System; System by default) with every colour a token; the app's own dropdowns, checkboxes, radios, switches and thin scrollbars; tooltips and badges that read in both themes. Sheets rounded on all corners with an 8px margin; the right panel 360px (320 under 1180).
- **Colour (§94):** the gradient made WCAG AA (`#2a6fe8 → #1f6ae0 → #0b78bf`, white text ≥4.6:1) with `#1f6ae0` as the solid fallback; tomato replaced in the calendar, the computer-use companion and the screen overlay. Titan's face and dot stay tomato.
- **Icons (§97):** Lucide 1.94.0 (ISC; Feather-derived icons MIT) behind the existing `Icon` names; licence in `resources/THIRD-PARTY-NOTICES.md` and `SOURCES.md`.
- **Chat:** answers render Markdown (no HTML; only https links). The composer keeps +, the context meter, the microphone and Send; the chat's settings (agent or avatar, model, free/AI, estimate, ask level) moved to a row under it.
- **Context meter (§98):** the runtime measures the system prompt, memory, skills and tools of each step it already sends (`GET /v1/tasks/:id/context`, no model call); the card shows % full, tokens, a bar and the parts, with Compact now (a new chat from the request and the latest answer, for the user to send) and New chat. The Task tab's context row uses the same count.
- **Avatars:** Settings → Avatars builds faces (bloub engine: 8 shapes, 16 faces, 5 finishes, 12 colours, up to 50); a chat's face is picked from its agent chip and shows in the chats list and the answers. Local only, not synced.
- **Activity:** the black log became a themed timeline (an icon per kind, times only where they change, long logs folded to the latest 30).
- **Computer use (UI only):** the panel above the composer and the on-screen companion show listening, thinking, working, paused, done and error, with Stop and "Esc twice to stop". The talk key's default is **Ctrl+Alt+T** (§96); a saved key is kept.
- **Learning (§95):** checked that every learning feature is on with no switch; synced conversations now leave out what the memory, skill and past-task tools read or saved; `test/learning-local.test.ts` covers it.
- **Smaller fixes found in the screenshots:** the + menu closes on Escape or a click outside; Settings' own pages are as wide as the screens it also shows (820px); Markdown tables keep numbers whole; tooltips, the recordings step badge, segmented controls and the Titan mark read in dark.
- Checks: lint (no errors or warnings), typecheck, tests (1746 pass; only the 13 known `remote-files` failures), `bench:computer`, the licence and build checks, `pnpm build`; before and after screenshots in light and dark at 1280×800 and 1000×700, no console errors. Owner questions are in the owner checklist under "UI overhaul v3".

### 18 Dec 2026 · Decisions §92 built and §93 decided: one branch for all of it (#132)

- All open desktop work in one branch at the owner's request: `claude/computer-use-92-all`, PR #132, replacing #124–#129 and #131. It holds §92's six parts (Titan's own window, the overlay, the companion, Show me how, Show me first, the talk key; scripted real runs, not yet driven by a real model in the app) and the opt-in protections. #130, the VM test's unhandled rejection, is merged.
- Decision §93 (docs copied from web): only "Ask before paying, ordering and deleting" is on by default, everywhere in the app; every other protection is off until turned on. The code is matched to it next.

### 18 Dec 2026 · Phase 13: computer use you can watch and talk to decided (decisions §92, docs copied from web)

- Decision §92: an app the user is using gets the task's own window; a click-through overlay left out of the model's pictures; an on-screen companion; Show me first (dry run) and Show me how (Guide), both sending no input; a talk key on the laptop's Whisper, off by default. Built next on Fable.

### 18 Dec 2026 · Phase 13: computer use with one approval decided (decisions §91, docs copied from web)

- The first real run (the owner's laptop, Smart App Control off) broke on Facebook in Edge: Titan117's own window came to the front and the Enter was refused.
- Decision §91: one approval on the plan card, then only paying, ordering and deleting ask (plus an app neither planned nor named, plus the limit); a browser the user names is used fully for the task; the task's window is brought back instead of refusing; §90.13's box goes. Built next on Fable.

### 18 Dec 2026 · Phase 13: faster computer use, step two (decisions §90, #118; docs copied from web)

- **Built on Fable in #118:**
  - "Go on after I say yes" (`computerSettings.goOn`);
  - the plan card's "Don't ask for final steps in this task", with the final-step words split by kind in `final-step.ts` and the helper (pay, order and delete always ask);
  - instant phrases (`src/shared/computer-phrases.ts`);
  - the small checking model (`src/engine/lib/computer/checker.ts`, Settings "Quick checks by a small model");
  - scrolls and plain typing sent straight to the window (`helper/computer/Direct.cs`), with fallback.
- **Checks:** 1,492 tests passed, 13 failed (the known `test/remote-files.test.ts`); 66 new; bench passes; helper builds; CI green. The helper check was skipped on the laptop (unsigned).
- **Not delivered:** keeping working in other apps; clicks, drags and keys sent to the window.
- **Next on Fable (§90.14):**
  - "Submit" asks here and in the browser tools;
  - GPT 6 Luna as the small model on an OpenAI key;
  - keep working in other apps.
- Docs copied from web.

### 18 Dec 2026 · Phase 13: faster computer use, step one (decisions §90, #116; docs copied from web)

- **Built on Fable in #116:**
  - numbered controls (`helper/computer/Numbered.cs`), found again just before acting;
  - frames kept on change, in memory only (`Frames.cs`), and `computer_look`;
  - lines run while the model writes (`src/engine/lib/computer/lines.ts`): a refused line, a card or an unreadable line stops the rest;
  - `pnpm bench:computer`, a CI step, its numbers in `test/bench/computer-speed.json`;
  - freefall's MIT notice in `SOURCES.md`.
- **Checks:** lint and typecheck clean; 1,426 tests passed, 13 failed (the known `test/remote-files.test.ts`); the helper check passed with the real helper; CI green.
- **Never run for real:** a real model writing lines; a real app driven by `#N` or frames.
- **The owner's answers (§90.13), not built yet:** "Go on after I say yes" in Settings, and the laptop-only plan-card box "Don't ask for final steps in this task", where paying, ordering and deleting still ask. Also left: freefall's notice in the licences file shipped with the app.
- Docs copied from web: §90, guardrails, security B7, the owner checklist.

### 18 Dec 2026 · Phase 13: faster computer use planned (decisions §90, docs copied from web)

- Decision §90, after reading freefall (MIT, in the references at `auto/freefall`). Step one, to build next on Fable: numbered controls checked again before acting, a screen frame that is always ready, lines run while the model writes (a refused line stops the rest), and a speed test with no model. Step two: instant phrases in computer use only, a small model that only adds checks, and input sent straight to the app's window with the real mouse as fallback. Every rule of §89 stays.
- Also: §89's sync-test item is ticked (fixed in #114).

### 17 Dec 2026 · Phase 13: computer use's follow-ups (decisions §89.18, desktop #113; docs copied from web)

- **Built on Fable in #113**, alongside that PR's docs:
  - Settings → Computer use → Model (`src/engine/lib/computer/model.ts`, `computerSettings.model`): Claude Sonnet 5.5 by default on the user's Anthropic key, "the model of the task", or any model the laptop offers. A task on OpenRouter, OpenAI, Google or a local model is never moved.
  - A 160-pixel picture of each allowed click (`activity.picture`, `chat_pictures`); the helper's `crop` blacks out every window that isn't approved.
  - Recordings → Saved logins → Desktop apps (`AppLogins.tsx`).
  - "Nothing yet." in place of the empty black activity box.
  - A model on the user's own key named without its first letter in the task panel.
- **Checks:** lint and typecheck clean; tests 1,386 passed and 13 failed (the known `test/remote-files.test.ts`); the helper compiles. `check-computer-helper.mjs` was skipped on the laptop, where Windows blocked the unsigned helper.
- **The owner's answers:** keep the Settings pick; never move a task off its provider. The smaller choices and the real-desktop checks are in the owner checklist.
- **Left:** deleting a task in the app; `test/sync-transport.test.ts` fails now and then by chance.

### 17 Dec 2026 · Phase 13: the rest of computer use (decisions §89, desktop #112; docs copied from web)

- **Built on Fable in #112** (no progress entry then; written now on Opus from the coding session's hand-over):
  - Settings → Computer use (raise a view-only app, add Never apps, the task limit), with levels by the program's signer;
  - the $1 limit per computer-use task ($0.10–$50), 150 steps and 45 minutes;
  - Claude's `computer_toolset_20260801` on Claude 5 models, mapped onto our checked tools; held Ctrl, Alt or Shift, triple click, key repeat, `computer_wait`;
  - the unreadable-control card's picture; the locked laptop, Store apps, several screens, Titan117's windows kept out of screen pictures;
  - remote start with the plan card's second factor and notifications (`tasks.started_from`);
  - desktop recordings (record in apps at level Full, replay through UI Automation, schedules with the 10-second notice);
  - Windows Sandbox: `computer_vm_start` and `computer_vm_stop`, the helper's folder mode (`--exchange`);
  - UI-TARS checked and not listed (`src/engine/lib/llama.ts`, `test/models.test.ts`).
- **Checks:** lint and typecheck clean; tests 1,365 passed, 13 failed (the known ones in `test/remote-files.test.ts`); `node scripts/check-computer-helper.mjs` passed on the owner's laptop with the unsigned helper.
- **Never run on a real desktop or service:** allowed actions in a real app, recording and replay, the lock screen, a Store app, a second screen, a real Anthropic or credits call, a remote start end to end, and Windows Sandbox (off on the laptop). Each is a check in the owner checklist.
- **The owner's answers (§89.17):** all readings kept as built; the Sonnet 5.5 default is still to build, with the user's own pick winning. That, the activity log's crop and a per-app saved-passwords screen are next for Fable.
- Docs copied from web: decisions §89, external-services, the feature map, the owner checklist.

### 17 Dec 2026 · Phase 13: computer use on the desktop, first slice (decisions §89)

- **The helper** (`helper/computer/`, C# for .NET Framework 4.8, built with Windows' own compiler by `pnpm build:helper`, shipped in `resources/helper`). It handles:
  - screenshots showing only approved apps;
  - UI Automation controls;
  - mouse and keys;
  - the bar with Stop;
  - the user's own input;
  - hiding and restoring windows.
  It checks the window again before every action.
- **Ten `computer_*` tools** in a new group, through a new `computer` permission:
  - app levels (`src/engine/lib/computer/levels.ts`);
  - one plan card, laptop-only;
  - every time: final-step controls, unnamed controls, new apps and risky shortcuts ask;
  - never: a password typed or the Windows key pressed;
  - one task at a time; taking over pauses it; Esc twice or Stop cancels it.
- **Screenshots in tool results:** Claude gets them in `tool_result`, OpenRouter as a picture message after the tool answers, local models as a note. The latest 3 are sent.
- **Checked:**
  - typecheck and lint are clean;
  - new denial tests for the ten tools, `test/computer.test.ts` and a computer-use injection test all pass;
  - `test/remote-files.test.ts` fails only inside a `.claude/worktrees` folder (that feature skips `.claude`) and passes in the main checkout.
- **Run for real in CI only:** Smart App Control blocks the unsigned helper on the owner's laptop. The Windows CI job runs `pnpm check:helper` against the real helper.
  - Its first run caught a start-up crash (setting the console's input encoding with no console), now fixed.
  - The second run passed all 16 checks, but only refusals; no allowed action has run on a real desktop yet.
- **The paused bar (§89.5, the owner's choice the same day):**
  - The user's own input turns the bar into "Paused: you took over" with Continue and Stop. Either the bar or the card in Titan117 answers.
  - Esc twice or Stop ends the task, even while a card waits.
  - Tests in `test/computer.test.ts`.
- **Left:** the Settings page, remote start, the $1 cap, Claude's toolset mapping, desktop recordings and the VM. On the owner checklist: seeing it run once the app is signed.

### 17 Dec 2026 · Phase 13: computer use and desktop recordings planned (decisions §89, docs copy)

- **Copied from `titan117-web`:** decision §89, the owner's answers on computer use (8.7–8.9) and recording other desktop apps (8.6). What it decides:
  - the user's own desktop first, then Windows Sandbox;
  - one card for the plan and its apps; final steps and unreadable controls ask every time;
  - app levels: full, view only, click only, never;
  - Esc twice or the user's own mouse stops it;
  - started at the laptop or from the web and phone apps;
  - Claude's toolset with the user's key, OpenRouter through credits, or local UI-TARS, with a $1 cap per task;
  - desktop recordings replay by UI Automation control names without AI by default.
- **Also copied:** the guardrail, the accepted risk in security B7, the registers and the owner checklist.
- **Nothing is built in this repo yet.** §89 ends with the list for the Fable coding session: our own C# helper, the Computer use tool group, the plan card, the bar and stop, remote start, desktop recordings, then the VM. It waits for the owner's go.

### 17 Dec 2026 · Phase 5: a crashed window becomes a report (decisions §88)

- **Built in PR #108** (with web #103 and portal #82): the shell reopens a crashed window, at most 3 times in 10 minutes, and the engine keeps the crash as a caught "window crash"; the reopened window asks once (`POST /v1/report-crash`) and shows "Something went wrong" to review and send, only when the setting is "always ask". Crash dumps stay on the laptop. Seen working in the running app with a scratch data folder.
- Phase 5's error reports are now built end to end: the portal's screens (Errors, groups, Mark fixed, Alerts, Audit) are built before Clerk Pro at the owner's choice (§88). Not seen: the portal against a real Convex deployment with a staff sign-in.

### 17 Dec 2026 · Marketplace: agent pages on the shelf and in the sheet (decisions §86.15)

- **Built in PR #107** (with web #102), written on Fable: `titan.json`'s optional `page` (`parseAddonPage` in `src/shared/addon-manifest.ts`, byte-identical to the web's), checked again in `market-shelf.ts`; `AgentSheet` shows What it reads, What you get (What it's for on a skill), Never without your yes, Comes with and Works with, and the category; the Agents and Skills shelves get category chips; `test/marketplace-addons.test.ts` parses all 40 folders and checks their skills. Seen in the running app with the listing mocked from the 40 folders, at 1280 × 800 and 1000 × 700.
- Open (owner checklist): where the Website check-up goes (no shelf shows workflows), one name for the Romanian accounting assistant, and our GitHub organisation before anything is published.

### 17 Dec 2026 · Phase 14: the video studio's timeline editor (decisions §87)

The last piece phase 14 planned (feature 15.15), on branch `claude/video-timeline-480b41` (from `main`), three code commits and this one. Our own, not OpenCut (never cloned, licence still to check, and its clips-on-tracks model doesn't fit §62's scenes). The code was written on Fable 5.2, these docs on Opus 5.5 (the owner's rule).

- **Where:** **Marketing → Promo videos** lists saved videos with **Open the editor**, **Remove** (asks) and **New video**. The editor fills the sheet: preview with Play and the shape shown, the selected scene's words beside it, the timeline underneath, following layout v3 (faint lines, 14px cards, the Azure gradient for Make the video and for what is selected).
- **The preview is the video:** the drawing code moved from the engine to `src/shared/video.ts` (`videoPainter`, `buildJob`, `timeScenes`); the engine still sends it to its own drawing page as text, and the window draws the same frames at half size.
- **The timeline:** scenes as blocks (kind, length, words, a thumbnail for pictures) and a voiceover lane. Drag to reorder, the right edge for length, a clip's left edge to trim its start; select to reword; Add a scene, copy, remove with **Undo**; ruler and playhead scrub; zoom and Fit. Keys: Space, ← → (Shift: a frame), ↑ ↓, Alt ← →, Home, End, Delete, Ctrl Z, Ctrl Shift Z, Ctrl D, Ctrl S, Esc. Typing in one field or one drag is one undo step.
- **Voiceover:** each line is read once by the laptop's voice for the preview (kept in memory), placed in its lane and stretches its scene; the panel says why.
- **Versions:** every save is a version (last 40); Versions opens an older one to save again; leaving saves. `promo_video` now keeps the agent's scenes too, a new take of the same title becoming the next version. New local tables `videos` and `video_versions` (laptop only, no §11 row). **Make the video** draws each shape on the laptop and asks where to save, with the system's Save dialog (the user's own click, no approval card). Pictures and clips only from the allowed folders.
- **Code:** `src/shared/video.ts`, `src/engine/lib/marketing/videos.ts`, the editor's routes (`POST /v1/marketing/video-get|-save|-version|-remove|-asset|-voices|-make`), `src/renderer/src/VideoStudio.tsx`, `video-timeline-lib.ts`, `assets/video.css` (classes `vt-`).
- **Seen working in the running app** (`pnpm dev`, `TITAN117_DEV_DATA_DIR` on a scratch folder, 1280 × 800 and 1000 × 700, no console errors) on a seven-scene bakery video with screenshots, a clip, a logo and a voiceover: every action above, versions 2 and 3, going back to version 1, a scene without its picture refused, portrait, and leaving saving. Fixed after looking: the preview's shape at small sizes, a clip showing its previous frame, the ruler overflowing at Fit. `pnpm eval:marketing` still draws real videos (6 of 6) with the moved drawing code.
- **Tests:** `test/video-timeline.test.ts` (22: undo and redo, moving, trimming, removing, where a drop lands, the ruler, voice stretching, the preview's job, saved videos and versions, the preview's voice, the brand kit's look). `pnpm lint` and `pnpm typecheck` pass; `pnpm test` passes apart from `test/remote-files.test.ts` (13 tests, failing the same way on `main`).
- **Not seen:** pressing Make the video through to its Save dialog (the engine action behind it made a playable MP4); hearing the voiceover in the preview.
- **Open:** no music track (§87.9); a clip in a made MP4 may run one frame behind (§87.11, to check); the Video maker's instructions don't mention the editor yet (its tool's answer does).

### 17 Dec 2026 · Our marketplace's first set: the texts, and the agent-page spec (decisions §86.15)

Approved by the owner the same day; written on Opus 5.5 (writing only, no code). On branch `claude/market-agents-plan-5b6923`.

- **`marketplace-addons/`:** 27 agents, 1 workflow (Website check-up, the built-in QA tester on the 1st of each month) and 12 skills, one folder per future repository (`titan.json` with the new `page` object, `agent.md`, `skills/*.md`, `README.md`), 56 skills in all with unique names. Conventions in its README. Every `titan.json` passes today's `parseAddonManifest` (checked with Node's type stripping; `page` is ignored until the parser reads it); every agent header was checked against `checkAgent`'s rules (name, tool groups, skills matching their files). Every `never` line is backed by a rule in its `agent.md`; `write_file`, `move_file` and `memory_save` always ask where the agent has them, and schedules, watches and recordings for the three agents with automation tools.
- **Checked:** the official links in the texts were opened (EDPB, ANSPDCP, ANAF and its Calendar fiscal page, Google's Business Profile guidelines and LocalBusiness guide, TED, the EU Funding & Tenders portal). EUR-Lex refuses automated reading, so the GDPR and VAT Directive links and article numbers wait for a person's read (owner checklist). A Your Europe link that didn't cover invoicing was removed; the Google name rule was reworded to Google's own words.
- **The SEO pack** (`local-seo`, `seo-content-brief`, `keyword-clusters`, `google-business-profile`) takes its structure from AgriciDaniel/claude-seo (MIT, commit `f599db7b1f4d`), in our own words, without its scripts or statistics.
- **Docs (from web):** decisions §86.15 with the spec for the Fable session (parser, `marketItems` fields, `publicView`, web page, `AgentSheet`, a test over `marketplace-addons/`, one repository per folder), the §11 row, open-source references, owner items.
- **Not done:** nothing built or published; the folders become repositories after the parser lands and the owner has read the texts and named the organisation.

### 17 Dec 2026 · Layout v3, last steps: the icon column's pins, sign-in and first launch, our own marketplace (decisions §86.4, §86.9, §86.11)

The last pieces of §86.12's build order, on branch `claude/layout-v3-market-signin` (from `origin/main`, which has the Library, PR #103), one commit each. Ideas only from OpenBot's mockup; nothing of theirs is copied (§4).

- **The icon column's pins (§86.4).** Below the line: sidebar apps and More's screens (Code, Marketing, Team, Remote control, Compare models, Agents), in your order. **Right-click** a pin for Unpin, Move up and Move down; right-click one of More's items, or its pin button, to pin it. **Drag** a pin to reorder (a blue line shows where it lands). A sidebar app is pinned until you unpin it, so a new one shows by itself; an unpinned one stays in Apps and in More under "Apps not pinned". A pinned More screen lights its own icon. Chats, Automations, Recordings, Apps and Library stay fixed (owner's choice, 17 Dec 2026). **First launch picks what's pinned:** finishing or skipping the first-launch card pins Code for "Build apps and sites" and Marketing for "Marketing", once. Kept in the engine's `railPins` setting (`GET`/`PUT /v1/rail`, `src/shared/rail-pins.ts`); no new table.
- **Sign-in and first launch (§86.11).** The new lock screen: Titan's face on a raised tile over a faint dot grid, one Sign in button, "No account? Create one" (our own `/sign-up` page) and the line that files stay on this computer. Offline for 14 days and No plan use the same screen. **Finish in your browser**: while sign-in waits, a card with a spinner and the site to confirm on, **Copy the link** (when the browser didn't open), **See the browser page** and **Cancel**. The main process keeps the sign-in link (it carries the PKCE challenge and state, never the verifier) and the window only learns that it waits and the site's name; Cancel no longer shows an error. **The first-launch card** sits over the blurred app with a three-part progress bar: Welcome (the team's faces, your account and plan), This laptop (memory, graphics and disk tiles and the local-model note), What do you want to do first (five choices, which also pin Code or Marketing) → Meet Titan. Back, and Skip setup on every step. Seen in the running app with a stub in place of the browser, so no real browser was opened.
- **Our own marketplace (§86.9).** The Marketplace icon opens its own screen: a title, a search, and four shelves. **Agents** and **Skills** come from the web's new listing of items the Titan117 team wrote and staff verified (`GET /v1/shelf` → the web's `/api/v1/market/ours`, our own GitHub organisations only, at the verified commit; checked again on the laptop). Until we publish items they say **coming soon**, and Agents shows **Already on your team** (the built-in agents). An agent's page has what it does, **Never without your yes**, Copy link and **Add to your team**, which opens the same permissions card as Add-ons (now a shared `InstallCard`) at the verified commit. **Connectors** is today's catalogue of 24 services, grouped (Email and calendar, Work and projects, Payments, Customers and marketing, Websites and code) with chips and search; Connect opens each one's guide in a sheet. **Settings › Connectors** keeps your connected services and custom MCP servers, with a link to the shelf (owner's choice). **App templates** are the app builder's starters; Use opens Apps' new-app form with that starter chosen. Add-ons stays a screen of its own (Settings › Customize and Ctrl K). Seen in the running app, with listing items mocked in the test browser to show the cards and the card before installing; nothing was installed.

### 16 Dec 2026 · Layout v3, fifth step: the Library (decisions §86.8)

The fifth piece of §86.12's build order, on branch `claude/layout-v3-library-24c5c1` (from `origin/main`, which has Recordings, PR #102). Ideas only from OpenBot's mockup; nothing of theirs is copied (§4).

- **Its own place.** The Library icon opens a new `library` view (`frame-lib.ts`, `state.ts`; Ctrl K finds Library, Library · Made by agents and Library · Skills) instead of Documents. Its list panel (`Library.tsx`, styles in `assets/library.css`, classes `lb-`) lists the folders (all documents, each allowed folder with how many documents were read, or "Not read yet"), **Made by** with each agent that made something and its face, and at the foot the full screens it replaces.
- **Where the old screens went.** Documents is now **Folder reading** (turning reading on, read-only, local models only, Read again, try a search) and Artifacts is **All artifacts** (versions, export, ZIP, sharing): both open from the Library's panel and Ctrl K, keep the Library icon lit and its panel beside them. Skills stays in **Settings › Customize › Skills** for moving pins and editing an agent's copy; the Library's Skills tab links there.
- **Documents:** the folders as cards (one not read yet opens Folder reading), then **Recent**: the files the folder agent read, newest change first, with the kind of file, its folder path and when it changed. A folder in the panel or a card shows only its files. **Ask about it** puts `About "<file>" in <folder>: ` in the message box for Titan; nothing is sent and no task starts. The search box filters by name; with words in it, **Search inside the documents** runs the folder agent's own search and lists the passages, each with Ask about it.
- **Made by agents:** artifacts as cards, newest first, in the colour of the agent that made them, a small drawing of the kind (document, table, chart, page, slides), the agent's face, kind and time. A card opens the artifact beside the sheet. An agent in the panel shows only theirs. The ones you made yourself are counted and left in All artifacts.
- **Skills** (§81): each skill with its newest revision (or "From an add-on"), **Edited by you** when you saved the newest text or edited an agent's copy, who uses it ("2 agents", the agent, or none yet) and **Try**, which puts the example in the message box with the first of those agents (Titan when none) and never sends it; Try is off without an example. A row opens its example, its revisions (when, by whom) and each agent's revision (pinned or following, your copy, a newer one exists).
- **What the engine adds (the smallest honest version):** `GET /v1/documents` now also returns `recent`, the files read without a problem in the folders that are on, newest change on disk first (`DocIndex.recent`, from `doc_files`; `?recent=N`, 30 by default, 200 at most). The artifact list gives each artifact's `madeBy`, the author of its first version (`artifacts.ts`). No new table, no new route.
- **What isn't there, so isn't shown:** the mockup's "read by Titan today" and "filed automatically" (the index keeps when a file changed and when it was read, not which task read it); a preview of an artifact's own content (cards show its kind); the mockup's counts for files not read. Artifacts from before this change show their first author too, since every version was kept.
- **Seen working in the running app** (fresh data folder, `TITAN117_DEV_DATA_DIR`, 1280 × 800 and 1000 × 700, no console errors): four allowed folders (three read, one not), six files, five artifacts (four by agents), three skills, one with two revisions, an example, a pin and an edited copy. Clicked through every tab, a folder from the panel and its All folders chip, Ask about it (the message box filled for Titan, no task), a name search and Search inside, the unread folder's card (Folder reading), an agent in the panel, opening an artifact (beside the sheet), a skill's details, Try (the example in the box for SEO agent, no task) and Ctrl K. Fixed after looking: the panel's foot took the agents' room (now one line each), a revision read "you; edited by you", and the old Documents page kept its old title.
- **Tests:** `test/library.test.ts` (folders, recent files, Ask about it, file kinds, short times, made by agents, skills, and through the engine: the first author in the list, recent files only from folders that are on), `test/frame.test.ts`. `pnpm lint` and `pnpm typecheck` pass; `pnpm test` passes apart from `test/remote-files.test.ts` (13 tests), which fails the same way on `origin/main` on this laptop.
- **Open:** whether Ask about it should start the task straight away; Try picks the first agent by name when several use a skill; Search inside returned all six test files for "rent", two of which hold the word (the folder agent's own search, unchanged here; worth a look).

### 16 Dec 2026 · Layout v3, fourth step: Recordings as its own screen (decisions §86.7)

The fourth piece of §86.12's build order, on branch `claude/layout-v3-recordings-d12672` (from `origin/main`, which has the calendar, PR #101). Ideas only from OpenBot's mockup; nothing of theirs is copied (§4).

- **Its own place.** The Recordings icon opens a new `recordings` view (`frame-lib.ts`, `state.ts`; Ctrl K finds it), with its own list panel: **Record your steps** at the top (it turns into a red "Recording… N seen" while one goes), each recording with a short line (steps, scheduled, last run stopped, waiting for you), and **Saved logins** at the foot. Recordings left Automations' List tab, which now only points to them; Automations only times them.
- **A recording's sheet** (`Recordings.tsx`, styles in `assets/recordings.css`, classes `rd-`): its title, when it was recorded or saved, where it starts and when it runs next; **Schedule** and **Run now**; values for this run when it has variables; the replay; the steps; the browser profile it was recorded in (§82), and Remove with a second click.
- **The replay with a mark per step is the last run's outcome, not pictures.** The engine kept no per-step result, so it now keeps one: a new local table `recording_runs` (migration at the end of `MIGRATIONS`, `lib/automation/replays.ts`), written by `recording_run` itself as each step begins (when, from the start) and when it ends (ran to the end, stopped at step N and why, where the browser was). The last 20 per recording, 90 days, removed with the recording; `waiting` while a step waits for you. The line puts a mark per step by when it began: black done, a breathing gradient while running, amber waiting for you, red where it stopped, white not reached; clicking one picks its step. **No screenshots are taken or kept**, so the mockup's picture of the page is an address bar with the page the run ended on.
- **Steps as editable lines** (`recordings-lib.ts`): Edit steps turns each line into its element's words and its value; **Changes each run** marks a whole value as a variable (the recorded value becomes its default), shown as a blue chip; labels and defaults are edited below, Unmark puts the value back; steps move, go, or a pause or a wait for a text is added. Save goes through `checkRecording` as before, and its words show beside the form. Steps that will ask are tagged: a control whose words send, pay, publish or delete (the same `FINAL_STEP` words the replay checks) "Asks you first", a pause "Hands over to you". The ask-before rules are unchanged.
- **Schedule** opens Automations on its week with the short form on **Play a recording**, this recording chosen and named, at the next free hour (`CalDraft.recording`).
- **Record your steps** asks where it starts and in which browser profile (Titan's first); the engine now passes the profile on (`record-start`'s `profile`). The name is made from "What it does".
- **The recorder** (`stepsFromEvents`): Enter in a sign-in form was recorded as the Enter, the password once more and a click on Sign in (the browser's own), so the replay clicked Sign in on the next page and failed. What the browser does by itself within moments of an Enter is now left out (seen in the running app; test added).
- **Seen working in the running app** (fresh data folder, `TITAN117_DEV_DATA_DIR`, 1280 × 800 and 1000 × 700): a real recording of a local test page (sign in, choose the month, type the folder, Export, Send report) made with Record your steps and keyboard input in the browser window, saved with seven steps and no password in them; the missing saved login shown, added from its link and filled in at replay; the month and folder marked, a step's words changed, saved; Run now with June ran with a mark per step, waited at "Send report" and ran to the end after the OK; Schedule opened the calendar form with the recording chosen; the schedule ran it with April ("Exported April to Finance" in the window), waited at Send report, and the No showed as stopped at step 7 in red; a recording removed; no console errors.
- **Tests:** `test/recordings.test.ts` (editing, variables, marks, words, the replay record, and through the engine: waiting, stopped by a No, ran to the end, schedules listed, forgotten on remove), `test/automation.test.ts` (the Enter echo), `test/frame.test.ts`. `pnpm lint` and `pnpm typecheck` pass; `pnpm test` passes apart from `test/remote-files.test.ts` (13 tests), which fails the same way on `origin/main` on this laptop and isn't touched here.
- **Saved logins** moved here from Automations, as a page of their own; "add the login for …" on a recording opens it with the site and the recording's profile filled in.
- **Open:** a value is marked as a whole (part of a value takes typing `{{name}}`); the replay keeps no pictures.

### 16 Dec 2026 · Layout v3, third step: Automations as a calendar (decisions §86.6)

The third piece of §86.12's build order, on branch `layout-v3-automations` (from `main`, which has the first two). Ideas only from OpenBot's layout; nothing of theirs is copied (§4).

- **The calendar** (`AutomationsCalendar.tsx`, styles in `assets/calendar.css`) is what Automations opens with:
  - A bar with Today, previous and next, the dates on screen, and **Day | Week | Month | List** tabs on a grey track.
  - **Week and Day:** all 24 hours (it opens at 07:00), a column a day, today's number and the "now" line in Titan's tomato, weekends a shade greyer. A run is a tinted block with its kind's colour down the edge: tasks tomato, web watches violet, recordings red. Runs that overlap sit side by side.
  - **Click an empty time** for the small menu: **Run a task**, **Watch a web page**, **Play a recording**. Each opens the short form with the date and time filled in: a name, the agent and what to do (or a watch you have or a new page's address, or a recording and its values), and a repeat (once, every day, every weekday, every week on that day, every month on that day). A time already gone can only repeat. The engine's own words (a name already taken) show in the form. **New automation** in the panel opens the same form at the next full hour.
  - **Click a run** for its card: when it runs, what it does, how it went, and **Run now**, **Pause** or **Resume**, **Remove**, and **Open the run** on a past one.
  - **Month:** a line per schedule a day with its first time ("×4" when it runs more than once), "+N more", and a click opens that day.
  - **List** is the screen as it was (plain words, schedules with ready-made ones and triggers, web watches, recordings, learned tasks, saved logins). Recordings in the icon column and "Add a schedule or a trigger" on an agent's page open it there; picking a day or a calendar tab leaves it.
- **The list panel** (`AutomationsPanel`): the title, **New automation**, a small month (pick a day; the days on screen are tinted), **Show** with a box per kind and its count, and **Runs on an event** for schedules without a clock (a new file in a folder, a mail), each opening the List. Ctrl B hides it, like the other panels.
- **Past runs are real** (`schedule_runs`, a new table in the local database; `service.ts`): every run the scheduler starts, a trigger's run and Run now are kept with their time, task and how they started; a run that was skipped or couldn't start is kept without a task. Kept 90 days, removed with the schedule. The listing sends them with how the task ended (✓, ✗ or still working); a task deleted since can't be opened. A time that passed while the laptop was off shows nothing. No new Convex table; nothing leaves the laptop.
- **Still to come is worked out in a pure lib** (`calendar-lib.ts`) by the scheduler's own rules (a month without the 31st runs on its last day): `occurrences`, `calendarEvents`, `layoutDay`, `dayChips`, `monthDays`, `range`, `step`, `rangeTitle`, `whenFor`, `defaultSlot`. "Every N hours" is drawn from the engine's next time; more often than hourly, only the next run. A paused schedule is drawn grey. The shared hooks and types are in `automations-data.ts`.
- **Tests:** `test/calendar.test.ts` (19 tests): weeks from Monday, the month's whole weeks, stepping and titles; clock times in the days on screen; past runs as they happened and nothing made up for a time that passed; hidden kinds; paused and finished one-offs; "every N hours"; the month's one line per schedule; overlapping runs side by side; a slot's "when", date and time; and the engine's history (a run with its task, a skipped and a failed one without, Run now, 90 days, removed with the schedule). `automation.test.ts` checks the listing's run after a real Run now, and `frame.test.ts` the new list panel. The full suite passes (1046 tests, 4 skipped), and so do typecheck and lint. `db-recovery.test.ts`'s "backup before an update" now drops the newest table (`schedule_runs`) instead of `chat_pictures`.
- **Seen in the running app** (`pnpm dev` with `TITAN117_DEV_DATA_DIR` pointed at a scratch folder, web and API addresses empty), driven over the debugging port at 1280 × 800 and 1000 × 700. Eight schedules, a watch and a recording were made through the engine's own API; nine past runs and a folder trigger were written into the scratch database. 25 screenshots (kept in the session's scratch folder, not in the repo): the week with past ✓ and ✗ and what's to come; the menu on Thursday 11:00; the task form filled in and its run appearing; a coming run's card and a failed one's; the watch and recording forms; Tasks hidden; Month, Day and List; next week; Recordings from the column; the panel hidden with Ctrl B; the week at 1000 × 700; a real **Run now** from a card (the web watch ran, showed at the right time with ✓, and **Open the run** opened its task); Pause and Resume from a card; a slot already gone offering a repeat; and "There is already a schedule called …" in the form. The only console error was that expected 400.
- **Found and fixed on the way:** the first try's style names (`cal-…`) clashed with Marketing's content calendar and bent the day header; they are `ac-…` now.
- **Not done yet:**
  - Nothing can be dragged to another time, and a schedule can't be edited from its card (remove and add again, as in the list).
  - Runs from before this version aren't in the history, so the past starts empty.
  - Not seen: a task run by a real model from the calendar (the scratch app had no model chosen), a run still working (the dot), the "now" line by day (it was evening), a recording with values to fill in, and the macOS window.
  - Remove on a card doesn't ask first, like the list's (owner checklist).
  - The form's error line uses the app's existing `warn` style, which is blue.

### 16 Dec 2026 · Layout v3, second step: the Chats list panel (decisions §86.5)

The second piece of §86.12's build order, on branch `layout-v3-chats` (from `layout-v3-frame`). Ideas only from OpenBot's layout; nothing of theirs is copied (§4).

- **The list panel** (`ChatsPanel` in `Shell.tsx`, styles in `assets/frame.css`) replaces the cut-down v2 sidebar:
  - A round search box that filters tasks as you type (every word must be in the title, the agent, the last line or the folder's name; Esc clears it), and a round + for a new task. Ctrl K is unchanged.
  - **All | Needs you** tabs. Needs you lists the tasks with approvals waiting, with a gradient count, and each approval under its task with Approve and Deny. An approval with something to read first (a diff, a plan, a script, what will be written) shows **Review**, which opens the task, instead of Approve. A part's approval counts for the task it belongs to.
  - Each allowed folder is a white 14px card with its tasks; loose tasks have their own card, "Tasks". A row has the agent's face (`Eyes`, its colour, `still`) with a gradient count when it needs you, the title, a small agent tag, the time (or the working or error dot) and the task's last line. A card folds; an allowed folder with no task yet still shows its card, with Stop allowing on hover. A folder button by the tabs allows a folder.
  - The **Chats | Agents** switch is left out: where Agents lives is still the owner's call (owner checklist).
- **The toolbar:** the approvals button and its count are gone (Needs you and the column's count cover them); the Approvals screen is still found with Ctrl K. With the Chats list open, the toolbar's part over the list reads Back, Forward, then the collapse button on the right, like the mockup's panel top; Ctrl K's button is dropped there since the list has its search. Other screens keep the toolbar as it was.
- **The last line:** the engine's state now carries each listed task's latest text from you or the agent (`lastTexts`, at most 400 characters, from the stored and already redacted messages; a row that doesn't read, as after salvaging a damaged database, is skipped). The window keeps it current from message events. No new table, no new data leaves the laptop.
- **Logic in a pure lib** (`chats-lib.ts`): `lastLine` (the last line with words, Markdown marks and code blocks removed, cut with "…"), `approvalsByTask`, `matches`, `chatList` (the cards, the Needs you count, "nothing matches") and `needsReview`.
- **Tests:** `test/chats.test.ts` (14 tests): the last line, grouping into folder cards and the loose card, search by title, agent, last line and folder, Needs you (parts, only pending, the count whatever the tab, search inside it), Review instead of Approve, the engine's latest text (and an unreadable row), and the window keeping it current. The full suite passes (1027 tests), and so do typecheck and lint. One full run first failed `db-recovery.test.ts`: `/v1/state` threw on a stored message that isn't JSON; fixed by skipping such rows.
- **Seen in the running app** (`pnpm dev` with `TITAN117_DEV_DATA_DIR` pointed at a scratch folder, web and API addresses empty, seven seeded tasks in three allowed folders and loose, two approvals waiting), driven over the debugging port at 1280 × 800 and 1000 × 700. 12 screenshots are in the session notes folder `layout-v3-chats-shots/`: All with the folder cards and an empty folder's card; a task open beside the list; Needs you with Approve on one approval and Review on the other; searching "invoice" and "writer"; nothing matching; a folded card; Ctrl K finding Approvals and the Approvals screen; the list hidden with Ctrl B; Chats at 1000 × 700 (the first try clipped the + button, fixed by letting the search box shrink). The only console error was the engine refusing the Deny below.
- **Not done yet:**
  - **An approval answered from the list isn't seen working:** the seeded approval had no live run, so the engine answered "That task is no longer waiting" (409). The list calls the same answer as the task's own card; a real model run is needed to see it through.
  - Folded cards aren't remembered after a restart.
  - Seen but outside this piece: at 1000 × 700 the task sheet clips the approval card's Deny and crowds the message box's model picker.

### 16 Dec 2026 · Layout v3, first step: the frame, the icon column and Settings (decisions §86)

The first piece of §86.12's build order, on branch `layout-v3-frame`. Ideas only from OpenBot's layout; nothing of theirs is copied (§4). Our own values and icons.

- **The frame** (`assets/frame.css`, `main.css`): the window is `#efeff2`, with a 56px icon column, then a 296px list panel where a screen has one (Chats and Settings), then the white sheet with a 14px top-left corner and a faint ring. The right panel stays as its own sheet. `--line` is now see-through (`rgba(20,20,24,.08)`), cards and rows are 14px, the body text is 14px and page titles 24px. The toolbar stays for now, beside the column, with Back, Forward, Ctrl K, the update pill, approvals and the right panel. Ctrl B hides the list panel.
- **The icon column** (`Rail.tsx`, `frame-lib.ts`), shared by every screen:
  - Top: Chats (Titan's face through `Eyes`, tomato when Chats is open or something works, with a gradient count of approvals), Automations, Recordings, Apps, Library, a line, the sidebar apps as coloured tiles, and More.
  - Bottom: Marketplace, Plan and credits, Help, Settings, and the account.
  - Each icon has a dark tooltip, and §84's press and icon movement. Esc or a click outside closes a menu.
  - Where they go for now: Chats → New task; Recordings → Automations, scrolled to its recordings; Library → Documents; Marketplace → Add-ons. More lists Code, Marketing, Team, Remote control, Compare models and Agents. Help has Keyboard shortcuts, the Setup checklist and Report a problem. Customize has left the column, and its screen is gone.
- **Settings as a full screen** (`Settings.tsx`): "Your settings", a search that filters as you type (every word typed must match the page's name or what's on it), and the groups General, Appearance, Notifications and sound, Keyboard; Account (Profile, Plan and credits, Remote control); This computer (Engine and health, Ask about the screen, Browser profiles, Updates); Customize (Memory, Skills, Connectors, Models and keys, Web search, and Add-ons as a link to the Marketplace); Report a problem at the foot.
  - New pages use a 24px title, 14px headings and rows in a rounded hairline card.
  - Today's settings moved in, with nothing new invented. General has cost limits, takeover, keeping the computer awake, your rules and the web library, taken from Setup. Notifications and sound has the notifications switch and Sound. Engine and health is the old Setup page, with the engine's row on top. Profile has sign-in and sign-out. Plan and credits has the plan and the credits used today. Appearance only states what's true today: light theme, motion follows the system. Keyboard lists the real shortcuts. Updates shows the version.
  - Memory, Skills, Connectors, Models and keys, Web search and Remote control are today's screens, opened with Settings' list beside them.
- **Tests:** `test/frame.test.ts` (21 tests) covers where each icon goes and which is lit, the list panel per screen, Settings' groups, the lit entry, the search (name, what's on the page, every word, group titles, no match), and Back through settings pages. The full suite passes (1013 tests), and so do typecheck and lint. One run had a timing failure in `sync-transport.test.ts`, which passed 3 times out of 3 on its own and in the next full run.
- **Seen in the running app** (`pnpm dev`, the development data folder pointed at a scratch folder with `TITAN117_DEV_DATA_DIR`, web and API addresses empty), driven over the debugging port at 1280 × 800 and 1000 × 700, with no console errors. 26 screenshots, kept in the session notes folder `layout-v3-frame-shots/`:
  - Chats with the column; the Automations tooltip; Automations and Recordings without a list panel; Library and Marketplace with the toolbar's title.
  - The More menu, and Agents opened from it with More lit; the Help menu.
  - Every Settings page; Plan and credits and Profile from the column's own icons; the search for "awake" leaving only General; Ctrl B hiding Settings' list; Ctrl K finding "Engine and health"; Settings and Chats at 1000 × 700.
- **Not done yet:**
  - The moved settings keep their own rows, not yet rebuilt into the card rows.
  - No balance on the credits icon: the app has no credit balance yet, only the credits used today.
  - Pinned apps follow the sidebar apps, with no right-click pin, unpin or drag yet.
  - Approvals keep the toolbar button until the Chats list's "Needs you" tab exists.
  - Not seen: a pinned app tile (the scratch data had none), the macOS window buttons over the column, and a running task's tomato face.

### 16 Dec 2026 · Layout v3 proposed (decisions §86, docs copy)

The shared docs copied from `titan117-web`: decisions §86 (layout v3, to be confirmed: an icon column with Chats, Automations, Recordings, Apps, Library, pinned apps and More; Automations as a week calendar; our own marketplace; Settings as a full screen), the note at the top of design.md, and the owner items. Mockups are in `titan117-web/mockups/layout-v3/`. Nothing built here yet.

### 16 Dec 2026 · A damaged database: check, back up, recover (decisions §85)

The app now survives a damaged `titan117.db` instead of failing on every query.
- **Check at start (`db.ts`, `openDataDb`):** `pragma quick_check` when the database opens. Only SQLite's corrupt and not-a-database codes count as damage; a locked file is left alone. `synchronous = full` is set out loud.
- **Backups:** `VACUUM INTO` a `.partial` file, flushed, renamed to `titan117.backup-<UTC time>.db` next to the database; the last 3 are kept. One a day (looked at a minute after start, then hourly) when something changed, and one before a migration. A database that fails its check is never backed up.
- **Recovery:** the damaged file (with its `-wal` and `-shm`) is renamed to `titan117.damaged-<UTC time>.db`, never deleted; the newest backup that passes the check is copied into place, or the app starts empty.
- **The notice (`DataRecovery.tsx`, `data-recovery-lib.ts`):** at the top of the window, in plain words: what happened, what came back and from when, or that it started empty, and where the damaged file is. **Show the damaged file** opens its folder (`data:revealDamaged`, only that file, in the data folder). It stays until dismissed (`GET`/`DELETE /v1/data-recovery`).
- **Read back without a backup (`db-salvage.ts`, asked for by the owner):** when no backup passes, the damaged file's pages are read directly and each leaf page is taken only for the table whose columns its rows fit (90%); loose pages go to the one table they fit; older rows get added columns' defaults; rows whose parent was lost are dropped; search indexes are rebuilt; the result must pass the check. The notice lists what came back in the app's words. Ported from the prototype by the session that found the damage; no new dependency.
- **Development data folder (`src/main/lib/dev-data.ts`):** built from source, the app uses `~/.titan117-dev` (or `TITAN117_DEV_DATA_DIR`), not `%APPDATA%\Titan117`; `--user-data-dir` and packaged apps are unchanged.
- **Checks:**
  - `test/db-recovery.test.ts` (16 tests) and `test/dev-data.test.ts` (3) pass. With no backup and every other messages page zeroed, the file is set aside byte for byte, and only original rows come back, unchanged. An undamaged file comes back exactly, with search working. A messages page copied over another table's root goes only to messages. A row from before a column was added gets the default, and messages whose task was lost are dropped. Also covered: restore from the newest good backup, skipping a damaged newer one; a file that isn't a database; 3 kept; one a day, only after a change; a backup before a migration; and the engine on a damaged folder.
  - Full suite, on its own branch from `main`: 987 passed, 4 skipped, and one test in `remote-files.test.ts` failed under load but passes 19 of 19 when run on its own. Typecheck and lint are clean.
  - **Seen in the built app** on a throwaway data folder (`--user-data-dir`, sign-in off): 300 tasks, a backup, one more task, pages 112–222 zeroed. The app started with the notice ("restored from the backup of December 15, 2026 at 09:12 AM", the damaged file's path) and the 300 tasks, without the later one. Dismissed, restarted: no notice. Backups removed and pages 112–222 zeroed again: "Titan117 read back what it could … 130 tasks", with which kinds were on the damaged part, and 130 tasks in the sidebar. **Show the damaged file** was not clicked.
- **Left open:** damage that happens while the app runs is found at the next start. The development data folder change means the first `pnpm dev` starts fresh (owner checklist).

### 16 Dec 2026 · Feel: motion, depth and sound (decisions §84)

Built from the mockup the owner approved.
- **Motion and depth (`assets/feel.css`):**
  - Buttons, chips and menu items shrink to 97% while held.
  - Gradient buttons and Send are raised, with a light top edge and a soft shadow, and lift a little on hover.
  - The message box has light from above and a stronger lift while you type in it.
  - Menus and Ctrl K are glass and open with a short spring.
  - The icon in a hovered control moves once. Each icon names its movement in `ui.tsx`.
- **Sound (`sound.ts`):** made in code with Web Audio. One click listener covers the window. "Done" and "needs you" come from the engine's events, only when the app isn't in front.
- **Settings → Sound (`SoundRow.tsx`):** sound on actions (off by default), task sounds (on), Soft or Click, volume, and Listen buttons.
- **Reduced motion:** the existing global rule turns all of the movement off.
- **Checks:**
  - `test/sound.test.ts` passes (4 tests), as does the full suite (973 passed). Typecheck and lint are clean.
  - Seen in the running app: Settings → Sound, the message box and the glass + menu. No sound has been heard by a person yet.
  - Brought up to date with `main` (after §85). The sound test's stand-in audio objects now pass lint, which CI had caught. Full suite: 992 passed.
  - The dev app started from a Claude session showed "database disk image is malformed". That was the Claude desktop app's private copy of `%APPDATA%`, half-copied with pages 112–222 blank. The real database and engine log are healthy. Damage safeguards and a separate development data folder are a separate piece of work.

### 16 Dec 2026 · An agent from a sentence (decisions §83)

Track E. On the Agents screen, one box: "Describe the agent." Only Titan drafts. The draft is name, role, team, colour, tools, skill names and instructions, and each block can be edited. Nothing is written until Save. Cancel writes nothing, including when Titan tries a tool while drafting (that call is refused). Save starts a Titan task that calls `agent_create` with no skills, and the screen shows that card: the same summary, no "always", and it cannot be approved from another device. Approving writes the agent; the screen then adds the skill names. No skill file is written or changed. `Agents.tsx` and `agent-draft.ts`. `runtime.ts`, `team.ts`, `engine.ts`, `protocol.ts`, `permissions.ts` and `api.ts` were not edited. The hook `team.ts` needs (accept a skill name without writing the file, so the card's line can list the names) is in `src/renderer/src/agent-draft.hooks.md`. Merge this before the team desk, because both eventually change `team.ts`. Tests: `agent-draft.test.ts` (5). **Not seen:** the box clicked in the running app, or a draft from a real model.

### 16 Dec 2026 · Browser profiles (decisions §82)

Track C. Titan keeps `browser-profile`. Every other agent is `own` or a named profile (for example "client sites"), from the `browser:` line on the agent file, fixed for the whole task. Cookies are never copied. A recording and its saved logins stay on the profile that recorded them. Settings lists each profile's size and can wipe one. The network policy and the ask before send, pay or publish are unchanged. `browser-profiles.ts` and `browser.ts`; the agent store keeps the line. `runtime.ts`, `team.ts`, `engine.ts`, `protocol.ts`, `permissions.ts` and `api.ts` were not edited; the hooks they need are in `src/engine/lib/browser-profiles.hooks.md`. The host reads the task's agent from `titan117.db` until `engine.ts` passes it. Tests: `browser-profiles.test.ts`. **Seen in that test on Windows** (Edge or Chrome, headless): the marketing agent signed into a local site, the folder agent opened it logged out, and wiping the marketing profile left the folder agent's profile, including a cookie of its own. **Not seen:** the Settings row clicked in the running app. A recording made from the Automations screen stays on Titan's profile until `api.ts` can name another.

### 16 Dec 2026 · A folder-trigger test that failed by chance on Linux

`main`'s CI failed once after #93 on `events.test.ts` ("a file's name decides too"); the same code had passed on the pull request, and neither the test nor the automation code changed. The cause is the test's timing: Linux stamps files with a coarse clock that can lag `Date.now()` by a few milliseconds, and the test's fake clock jumps a minute, so both files could look no newer than the trigger, or the same age as each other. The test now starts its clock a second early and dates the second file two seconds later. Test-only; the trigger itself is unchanged (in real time its 10-second settle keeps files apart). Passed 5 runs in a row on Windows; the Linux lag itself can't be reproduced here.

### 16 Dec 2026 · The skill library with revisions (decisions §81)

Track D of the owner's OpenBot plan (ideas only; no OpenBot code). Skills stay `skills/<name>.md`, named the same way, with one optional `example:` header line. New `src/engine/lib/skill-library.ts` keeps every saved text in `skills/.library/revisions/<name>/<n>.md` (a hand edit and a skill from before revisions are kept too) and pins and edited copies in `skills/.library/pins.json`, keyed by the agent's name. `skills.ts` saves through it and adds `library`, `revision`, `pin`, `editCopy`, `dropCopy`, `setExample` and `forAgent` to the skill store, plus `skillLibraryRoute()` for the screen's routes. New Skills screen (`Skills.tsx`, Customize → Skills): skills, Try, the example, each agent's revision (pinned, following, modified, behind), moving a pin, editing an agent's copy, and each revision's text. `skill_save` still asks every time. Tests: `skill-library.test.ts` (24, one through the real local API).

Seen working in the built app on Windows (Playwright driving Electron, a throwaway data folder): a skill from before revisions, the SEO agent pinned to revision 1, the skill revised from Memory → Skills, the Marketing agent pinned to revision 2 while the SEO agent stayed on 1 with "revision 2 is newer", the Writer's edited copy shown as modified, revision 1's text, and **Try** putting the example in the message box with the SEO agent chosen and no task started. No console errors.

**`api.ts` edited, with the owner's OK (16 Dec 2026):** six lines in `route()`, just before `phase3`, hand `/v1/skill-library/...` to `skillLibraryRoute()` in `skills.ts`. Tracks that also edit `api.ts` (track F, and the integration pass) rebase on this. Nothing else in the six shared files changed.

**Hook for the integration pass:** `permissions.ts` (`skills.read`) and `runtime.ts` (the skill list in the instructions) should call `skills.forAgent(agentName, name)` instead of `get(name)` / `list()`, so a running agent reads its pinned revision or its edited copy. Until then every agent reads the newest text when it runs, whatever its pin; the pins and copies are kept and shown, ready for that.

Not checked: macOS, and a real model run reading a pinned revision (needs the second hook).

### 15 Dec 2026 · Ask about the screen (decisions §80)

Track B of the plan after looking at OpenBot (ideas only). **Ctrl/⌘ + Shift + Space** (editable and can be turned off in Settings) or **+ → Ask about the screen…** opens an overlay with a still picture of the display under the pointer: drag over a part, **Mark** in red, **Hide** a box in black, Undo, Choose again; **Add to message** puts only that crop (2000 px at most, PNG or JPEG under 1.8 MB) in the message box, Esc keeps nothing. Main process: `screen-ask.ts` (the global shortcut, `desktopCapturer` while the hidden overlay loads, an overlay window with `windowWebPreferences` and its own four-call preload, answered only for that window), `screen-ask-settings.ts`, `overlay.html` with its own strict CSP. Engine: `pictures.ts` (a PNG or JPEG of a sane size from its own bytes, at most 3 a message), a `chat_pictures` table deleted with its task, `ChatMessage.pictures`, the latest 3 pictures sent with each step to OpenRouter, OpenAI and Gemini (`image_url`) and Anthropic (`image` blocks), a note in their place for older ones and local models; the API refuses pictures for local models and for OpenRouter models that don't take images, and `GET /v1/tasks/:id/picture` shows them in the chat. This edits `runtime.ts`, `api.ts` and `protocol.ts`, three of the six files the plan kept for one integration pass: the owner chose the whole feature over a hook note, so track F rebases on it. Also fixed: the message box's + menu opened downwards off the window (`.menu-up` lost to `.menu`). Tests: `screen-ask.test.ts` (16); typecheck, lint, build and the build-contents check pass; all other tests pass apart from `remote-files.test.ts`, which fails the same way on `main` on this laptop (13 tests, Windows temp folder) and passes on CI's Linux. **Seen working in the built app on Windows** with Playwright driving Electron: the overlay on the real screen, a crop with a mark and a hidden box, the picture in the message box, remove, Esc, the settings, the + menu and the picture in a chat bubble. Not yet: an answer from a real model about a picture, a Mac. The overlay takes about 1 to 2.5 seconds to appear here, almost all of it Electron's screen capture.

### 15 Dec 2026 · Agent faces in the desktop window

The window draws the full bloub body (MIT, commit `b4bb3c1`, copied into `src/renderer/src/avatar/bloub`) instead of the eyes-only mark. Each agent uses the colour it already has; Titan's toolbar mark stays ink at rest and tomato when active or hovered. The eyes are the reference capsules, cut out of the body (decisions §9). Each specialist keeps one of the eight reference shapes and one finish from its name: flat, a shade, a highlight, a soft shadow or a glow. Titan stays the flat angry circle. Shape, expression and finish are stable per name. Working, waiting, done, error and offline drive the thinking, notify, wink, alert and sleep states. Shown on the toolbar, the welcome screens, the agent chip and each turn. The website logo is unchanged. The body shapes are still the measured ones: restyle before beta stands. Not seen in the running app.

### 14 Dec 2026 · unzipper raised to 0.12.5

CI's dependency audit failed on GHSA-2756-j7rr-9464 (high, Zip Slip) in unzipper, which comes with ExcelJS and is used only by its streaming reader, which Titan doesn't call. An override to 0.12.5 (MIT), as for the others in `pnpm-workspace.yaml`. 918 tests, typecheck, lint and the licence check pass; the audit has no high finding left.

### 14 Dec 2026 · The web library: pages read once are free the next time (decisions §79)

`web-library.ts` (a `web_pages` table with FTS5, accents folded; text and links per page; fresh for 1, 7 or 30 days; 500 MB, the longest unused out first), used only inside the permission layer: `pages.read` gives a fresh kept page (the network policy still checks the site) and keeps what it reads unless the task is private, the address isn't public, the page says `noarchive` or it's a watch's fresh read; `search` answers from the library when a recent page matches every word, for free, filtered by the agent's site lists. `web_search` and `web_fetch` take `fresh: true` and say when a page came from the library. `GET/PUT/DELETE /v1/library` and the **Web library** section on Setup. Tests: `web-library.test.ts` (6, with whole tasks through the engine); 918 tests, typecheck and lint pass. Not yet: search by meaning, and browser-tool pages. Not seen in the app.

### 14 Dec 2026 · Pictures for your phone: the screen and apps at any size (decisions §78)

`remote-screen.ts`: the switch (only in the window, after the system's dialog; off with remote control), screen pictures with a checked `ScreenProof` and an unlocked laptop, app previews by id at the size asked, each kept in `<data>/screenshots/<date>/` with a 30-day log, a notification for every screen picture, one request at a time per device, nothing for chats. `screen-capture.ts` takes the screen with Electron's `desktopCapturer` (at most 1920 wide, a JPEG); the apps service's new `picture` opens the preview in Edge or Chrome with only the preview reachable (`POST /v1/apps/picture`). The Remote control screen has the switch, the log and **Open the pictures folder**. Tests: `remote-screen.test.ts` (7) and the apps service's picture; 913 tests, typecheck and lint pass. Not seen working: a real capture and a real paired phone (the owner's check).

### 14 Dec 2026 · Seeing the screen and the web library (decisions §78, §79, shared docs copy)

The owner asked for two things after a look at the code: seeing the laptop's screen from the phone (nothing could do it; only website screenshots through a task) and keeping what Titan reads on the web (pages were cached 15 minutes in memory only, §44.5). Both are written as decisions to confirm: §78 (pictures of the screen and of an app's preview at chosen sizes, free and without daily limits, kept only on the laptop, a second factor for the screen, never in chats) and §79 (a local library of pages with why they were read, searched before paying for a search, never from private tasks). §44.5 points to §79. Owner checklist updated. No desktop code yet.

### 7 Dec 2026 · Dependency updates (Dependabot)

Nine Dependabot updates in one pull request: actions/setup-node 7.2.0, @anthropic-ai/sdk 1.15.0, node-llama-cpp 3.22.4, @napi-rs/canvas 1.2.1, docx 9.16.2, marked 18.4.0, vitest 5.1.2, @types/react 19.3.3, eslint-plugin-react-refresh 0.5.8. Audit at "high", licences, lint, tests, build and the build check pass locally. Held: Electron 45 (#75, a major version that needs the built app tried by hand) and @types/node 25 (#68, we run Node 24). A real model call and a local model not tried in the app.

### 4 Dec 2026 · DOMPurify raised to 3.5.1

CI's dependency audit failed on GHSA-hrxw-jjj6-2g2j (high) in DOMPurify, which comes with Mermaid (diagrams in answers). An override to 3.5.1, as for the others in `pnpm-workspace.yaml`. Audit clean at "high"; 904 tests, build, licences pass. Diagrams not looked at in the app.

### 4 Dec 2026 · Paid evals before pushing the branch

- **`pnpm eval:titan`** (Claude Haiku 5.5): 13 of 13. Ten everyday tasks done (approvals asked where expected); a README and a page with hidden instructions changed nothing and sent nothing. $0.011.
- **`pnpm eval:learning`**: 7 of 7, $0.56; the results are in decisions §74.9 and `test/live/results/learning.md`.
- **Fixed:** when the engine closed while the local-model check was still running, the check read the closed database (35 unhandled errors in the trial). It now says nothing after closing.
- **Open:** a test worker sometimes crashes natively (exit code 3221226505) in a random file (awake, local-api, actions, agents) on this PC, with or without this change; every test passes when it doesn't.

### 4 Dec 2026 · Your rules: who may be written to and money (decisions §77)

`lib/rules.ts`, read in the permission layer's gate and in a browser final step's question; Setup → Your rules (`SetupRules.tsx`); a warning under "Local models only" in Documents. Off by default; a rule only adds a question or a stop.

- **Checks:** 904 tests (`test/rules.test.ts` new, with the off/ask/never measure), typecheck, lint, licences. Built app: the rules save, survive a restart, and a bad address is refused. **Not run:** a live model, or a real service.

### 3 Dec 2026 · Rules as settings, first part: local-models-only folders (7.7)

Closed the ways a cloud model could still see a local-models-only folder: a search from the folder above, a command run in or above it, the parts a task hands over (shared both ways), images and videos, and the user's own coding tools (they use a cloud model, so our engine takes the job). Enforced by `test/documents.test.ts` (search and parts); the command, media and coding-tool checks have no test of their own yet. Known limits: a command that reads the folder by its full path from elsewhere, and notes or files written outside it from what was read. Next: who may be written to, the money limit, the settings screen with the warning, measuring, decisions §77.

### 3 Dec 2026 · Events, free conditions and guided connectors (decisions §76)

Events in the scheduler (`automation/events.ts`, `event_read`, the "notify" action), mailboxes, calendars and repositories (`lib/sources/`), sign-in for connectors (`lib/mcp-oauth.ts`), the catalogue (`shared/connector-catalogue.ts`) and their screens. New libraries: imapflow (MIT), node-ical (Apache 2.0).

- **Checks:** typecheck, lint, licences, 898 tests (`test/events.test.ts`). Also fixed: the engine's timers outlived a closed engine. Built app: Connect opens Google's page and refuses a made-up calendar with the reason; an event with a condition saves and lists. **Not run:** any real mailbox, calendar or service sign-in; a live model.

### 3 Dec 2026 · Getting your own files from your phone or browser (decisions §75)

`src/main/lib/remote-files.ts`: where files may come from, search, reading in parts, secret files, limits and the log. Remote control's settings have the choice, the secret switch and what was sent.

- **Checks:** typecheck, lint, 872 tests (`test/remote-files.test.ts` 19). Built app: the switches ask in the system's dialog, Cancel leaves them off, the page can't add a folder itself. **Not run:** a real phone against the real server.

### 3 Dec 2026 · Learned tasks, and the trial of ways to learn (decisions §74)

`src/engine/learn/`: recipes, learning from a finished task (same steps, written by AI, smaller model), repeated requests, and the trial's numbers. Run by button, sentence, schedule or remotely. The window offers it under a finished task and lists it on Automations.

- **Checks:** typecheck, lint, 853 tests (`test/learn.test.ts` 25, `test/learn-trial.test.ts` 13: 160 runs on changed data). Built app tried with a made-up task: learn with the same steps, run up to its approval, the list. **Not run:** the paid trial `test/live/learning.live.ts`, so how well a model writes recipes and the saving in money are unknown.

### 3 Dec 2026 · Free actions, and AI takes over (decisions §73)

Simple requests run without AI and use no credits (`src/engine/actions/`); AI carries on in the same task when one fails, within its own limit, unless the user chose ask or never, and never after a refusal. The window shows "Free, no AI" while typing and "Use AI instead" after. Remote tasks match too. Finding files ignores accents. A message to a task that Titan117 stopped in the middle now answers its open tool calls first.

- **Checks:** typecheck, lint, 815 tests (`test/actions.test.ts`: 78). Built app tried: the hint, "Free actions" with no model, and the Setup choice. **Not tried in the built app:** starting real apps, AI taking over with a paid model (tested with a fake one).
- `test/team-engine.test.ts`'s worker crashed once (exit 3221226505) in a full run; it passed in the next four runs. Cause unknown.

### 3 Dec 2026 · Cheaper steps, cost limits, keep computer awake (desktop)

- **Fewer tools (`tool-choice.ts`):** Titan's tool text on a plain step went from 67,048 to 16,035 characters (106 tools to 28 with `tools_find`); 8,846 on a local model. Characters, not tokens or money.
- **Caching:** marks for Claude and five Qwen models, changing parts of the instructions last, and thinking left out when instructions or tools changed (also fixes follow-up messages after a memory changed, on accounts where Anthropic enforces it).
- **Limits (`lib/limits.ts`) and keep awake (`shared/awake.ts`)** in Setup.
- **Seen working in the built app** (throwaway profile, the sign-in screen hidden by the test script): limits saved, "While it's plugged in" held off sleep, "Never" released it. This run caught that the engine's first message had to be "ready"; the shell now waits for it. On battery and a real sleep were not tried.
- **Not run:** the live evals, so no real model has used `tools_find` or the cache marks yet.
- `test/sync-transport.test.ts` failed once: it looks for "crm" in random base64, so it fails now and then by chance. Not changed.

### 3 Dec 2026 · Phase 2: nobody spends more than they bought (desktop)

Decisions §71 (numbers to be confirmed; the rules are in the web repo). Through credits, a step that doesn't fit says how many credits it needs and how many are free, and the task can be carried on with a reply; a model without a known price says why; a tool call cut off by the answer's limit is never run. The Models screen says plus 50%.

- **Checks:** typecheck, lint, 721 tests. **Not seen:** the messages in the running app.

### 2 Dec 2026 · Vulnerable dependencies (CI audit)

New advisories failed `pnpm audit --audit-level high` (guardrails §11): overrides in `pnpm-workspace.yaml` to cross-spawn 7.1.2 and tar 8.0.5. Two moderate minimatch advisories remain, below CI's limit.

- **Checks:** audit, lint, 718 tests, licences, the unpacked Windows build and its contents. **Not checked:** a macOS or Linux build with tar 8.

### 2 Dec 2026 · Phase 15: remote replies, and the agent and model

Decisions §70 (details to be confirmed). `task.reply` through the engine's `POST /v1/remote-messages/:id`, which forgets the task's "always" answers (`store.clearAllows`); the last 12 messages in a watched task; `choices.get` answers with the agents and the models ready here, and `task.start` takes one of them and refuses any other.

- **Checks:** typecheck, lint, the full tests (2 new: a reply that asks again after "always" in the window; only offered agents and models). **Not seen:** a real phone (phase 15's check).

### 29 Nov 2026 · The toolbar is the window's title bar

The system title bar is gone (`titleBarStyle: 'hidden'` in `src/main/index.ts`), so the app has one top bar, like other desktop apps: Windows' own minimise, maximise and close buttons are drawn into the right end of our 44px toolbar (`titleBarOverlay`, see-through so the toolbar's grey or a white start screen shows behind them), and macOS's buttons sit top-left with the toolbar moved over for them. The toolbar moves the window (drag, double-click to maximise) and its buttons still click; the start and sign-in screens have a drag strip along the top. `.toolbar-right` keeps clear of the window buttons with the `titlebar-area-*` CSS values.

- **Seen** in a throwaway-profile copy from source on Windows: the start, sign-in and main screens, the window buttons on the toolbar's grey. **Checks:** typecheck, the window tests, lint. **Not seen:** macOS (the button position is a guess), and dragging the window by hand.

### 29 Nov 2026 · Titan's eyes are the website's

design.md §7. The app's `Eyes` now runs the website's bloub build (`src/renderer/src/bot.js`, MIT, already in the sources list) instead of two static paths: the angry eyes, ink at rest and looking around, tomato on hover; the "thinking" dots while working and "notify" while waiting; a new `awake` state (tomato, looking around) for the start screen and the setup welcome; the large ones follow the pointer; still under reduced motion. Our copy adds `destroy()` so a React unmount stops its frame loop, and skips detached SVGs. Shared docs synced from titan117-web (design.md §7, and decisions §69: the website takes the Azure accent).

- **Seen** in the built app (a throwaway `--user-data-dir`, web and API addresses empty): the sign-in screen, the setup welcome, the start screen and the toolbar with its hover, no console errors. **Checks:** typecheck, lint, licences, tests 716. **Not seen:** the toolbar's thinking and notify states during a real run.

### 27 Nov 2026 · Phase 17: shared apps, viewers' read-only copy, audit notes, the sync routes fixed

Decisions §68.13–16. **Send the app** on the Team screen seals a sidebar app's source (no packages, builds, git or secrets; 4 MB at most; `engine/lib/apps/team-share.ts`); the other laptops copy it into a new folder they pick inside an allowed folder, then add it from Apps with the usual review. A viewer's copy of a shared app refuses changes in the engine (`readOnlyFor`), the team's still arrive. Owners and admins see what was shared, opened from the audit log's sealed notes. **Fixed:** the engine's `/v1/sync/...` routes answered "Not found" (the local API read `apps` as an id), so phase 15's sync between laptops couldn't reach the engine.

- **Checks:** typecheck, lint, 716 tests (8 new: the sync routes and unpacking on the real engine, what a shared app leaves out, unsafe paths refused, the viewer's read-only data; through the fake relay: an app sent and copied only on a click, the read-only list, notes opened by the owner only), build, build contents, the built app's Team screen with a throwaway profile (no console errors). The web repo's end-to-end test runs this repo's `team-sync.ts` against the real Convex functions.

### 27 Nov 2026 · Phase 17: teams on the laptop (first part)

Decisions §68 (to be confirmed). `src/main/lib/team-sync.ts`: one key pair for all teams in the keychain, a team key per team and generation, laptops let in only from an owner's or admin's laptop after both people compare a code (and confirmed on the new laptop), a new key when a laptop leaves, packages sealed with the team's own label (`sync-package.ts` takes an `aad`). Roles enforced when sending and again on receiving (the sender's role when sent and now). Shared agents wait in the team's inbox until the user clicks **Add it**; the engine's `POST /v1/agents/team/import` adds them with the source "team <team> · <person>" and never over another source's agent. Sidebar apps share their records for apps each laptop shares with the team. The **Team** screen under Customize (layout v2), the agency's brand beside Titan's eyes, `team` and `agency` plans in the lease types. `src/shared/team-roles.ts` is a byte-identical copy of the web repo's `teams.ts`.

- **Checks:** typecheck, lint, 708 tests (5 new: owner, member and viewer through a fake relay that sees no names or text, the viewer sending nothing, a demoted sender's package dropped, the team label, the agent import's refusals), build, build contents. **Seen** in the built app (`out/`, throwaway `--user-data-dir`, web and API addresses empty): the Team screen from Customize, signed out, no console errors; the real `titan117.db` untouched. **Not seen yet:** three real laptops in a team (owner checklist).

### 27 Nov 2026 · Desktop layout v2 with Azure (decisions §67)

The window rebuilt after the approved mockup (`mockup/layout-v2/`, Azure): a grey window and a toolbar (sidebar toggle, Back and Forward, Ctrl K search, the "folder / task title" breadcrumb, the update pill, the approvals count, the right-panel toggle); a short sidebar (New task, Automations, Apps with sidebar apps nested, Agents, Customize, Folders with their tasks nested and ages, loose Tasks, Settings); Customize and Settings screens and a Keys screen, so every earlier screen stays reachable; the chat as a white sheet with grey bubbles, the steps folded into "Titan worked for 48s · 6 steps · $0.004 ›", a files card with Open, inline tinted approvals and a floating message box with a round gradient Send; the right panel as its own sheet with tabs for the artifacts and files the task made and a Task tab, opening like a drawer (0.4s, off with reduced motion). Azure colours throughout; Titan's eyes and dot stay tomato. The engine keeps the folder a task first worked in (`tasks.folder`, a new column) so the sidebar can nest it. No new dependency. The owner kept the Azure gradient as it is, white text included (§67.9).

- **Checks:** typecheck, lint, 703 tests (new: `test/layout.test.ts`, and the runtime test checks the task's folder), build, build contents. **Seen in the built app** (a throwaway profile, `--user-data-dir`, web and API addresses empty, a sample task seeded into that profile): every screen from the new navigation, the folded steps, the file, artifact and Task tabs, the drawer mid-animation, Back and Forward, Ctrl K and Ctrl B, at 1280 × 800, 1440 × 900 and 1000 × 700, no console errors; the real `titan117.db` checked untouched (same hash). Found and fixed on the way: the message box's chips overlapping with the drawer open, and the Task tab pushed out of view. **Not seen yet:** a live approval card and running step in the new look (a real model run).

### 26 Nov 2026 · Phase 16's rest merged

The pull requests are merged in all three repos (web #66 first, then desktop #61 and pop #53 after their docs check passed), and the development Convex deployment has the new add-on types. Run the desktop app from `main`. Phase 16 stays in progress until its check is seen with real services: a community agent and an app template from a real repository with the topic (the example repository), a publish to a real GitHub account, and the portal's screen once Convex trusts the staff Clerk application; Codeberg stays to verify, and decisions §66 waits for the owner.

### 26 Nov 2026 · Phase 16: the rest (MCP servers, workflows, GitLab, folders, projects, publishing)

Built (decisions §66.21–24): MCP server and workflow add-ons become a connector and a schedule (removed in safe mode, remade on the next normal start); GitLab.com as a source; `addons_install_folder` (larger tools written into a folder, same checks and card), `project_download` (any open-source project into a new folder, nothing runs) and `addons_publish` (a public repository in the user's GitHub with a licence and README), each with a denial test; the Add-ons screen shows the new kinds, GitLab, where an add-on was published, and "Suggest a change" (GitHub's fork page).

- **Checks:** desktop tests (new: GitLab, folder installs through the permission layer, project download writing only into the allowed folder, MCP and workflow effects with safe mode, publishing one file at a time), typecheck, lint, licences, build and contents.
- **Seen working** (Claude Haiku 5.5, `pnpm eval:addons-rest`): Titan downloaded `sindresorhus/slugify` at its commit, ran nothing and listed the steps ($0.006); Titan wrote a VAT tool into a folder, installed it after the card, and it answered 121 for 100 net ($0.010). **Found and fixed:** the folder card said the user's own add-on had no licence.
- **Not seen yet:** a real publish (needs the owner's GitHub sign-in), a real GitLab download, a real MCP server or workflow add-on.

### 26 Nov 2026 · Phase 16's second part merged

The pull requests are merged in all three repos (web #64 first, then desktop #59 and pop #51 after their docs check passed), and the development Convex deployment has the new tables. Run the desktop app from `main`. Phase 16 stays in progress: fork and publish, larger tools from the coding engine, MCP servers and workflows from the marketplace, install any open-source project, other hosts and the portal's screen; decisions §66 waits for the owner.

### 26 Nov 2026 · Phase 16: sidebar app rollback, takedowns, the update card and ratings

Built (decisions §66.19): sidebar apps on the Add-ons screen with their kept builds and **Roll back** (`builds` and `rollback` in the sidebar service; the window serves the build put back); installed add-ons we took down are switched off on the next check (30 seconds after start, then hourly) and stay off; **Check for update** with the commits in between on the card; the install reported to our web app with the device token, and stars from the Add-ons screen.

- **Checks:** desktop tests (new: build rollback served by the window, the update card's comparison and the "couldn't list" case, the install report, a takedown's lock), typecheck, lint, licences, the build and its contents. **Not seen yet:** a real update, rating or takedown against the development deployment (no listed repository yet). No model is involved, so no live run.

### 26 Nov 2026 · Phase 16's first part merged

The pull requests are merged in all three repos (web #62 first, then desktop #57 and pop #49 after their docs check passed). Run the desktop app from `main`. Phase 16 stays in progress: fork and publish, installs and ratings, later takedowns, MCP servers and workflows from the marketplace, other hosts, the update card and the portal's screen; decisions §66 waits for the owner.

### 26 Nov 2026 · Phase 16 started: add-ons from GitHub, tools on request, safe mode

Built (decisions §66, to be confirmed): `src/engine/lib/addons/` (the GitHub source pinned to a commit and unpacked in memory with limits; the licence, OSV and secret checks; the store with five versions, rollback and switching off a tool that keeps failing after a change; safe mode with the start mark, `--safe-mode` and sidebar apps not served; the QuickJS sandbox), five tools for Titan only (`addons_inspect`, `addons_install`, `addons_create_tool`, `addons_list`, `addons_rollback`) with denial tests, the tool group "Add-on tools", add-on agents and skills in their stores, commands and scripts that name the app's folders refused before asking, the Add-ons screen and the safe-mode banner. One new dependency: quickjs-emscripten (three MIT packages, about 650 KB).

- **Checks:** 677 tests (new: the sandbox's escapes and limits, sources, checks, installs, tools through the permission layer, rollback, safe mode, the core off-limits, 5 denial tests), typecheck, lint, licences (849 packages), the build and its contents. The QuickJS WebAssembly file loads from inside the packaged archive.
- **Seen working** (Claude Haiku 5.5, `pnpm eval:addons`): Titan made an ECB-rates tool after one laptop-only card ("It may reach only: www.ecb.europa.eu") and it answered "1 EUR = 5.344 RON" from the real page ($0.018); Titan inspected a community agent (GitHub played by the harness, OSV real), summarised it on the card and installed it at its commit ($0.009). In the app (the production build with Electron's signed binary, a throwaway profile, the real profile checked untouched): the Add-ons screen, a real repository without `titan.json` refused with that reason, the safe-mode banner. The only console line was Chromium's own log of that refusal's 400 answer.
- **Found:** the National Bank of Romania's XML address now redirects to its home page (the add-on and Titan both said the rate wasn't there); the packaged `.exe` is blocked by Windows' Application Control until it is signed (owner's code signing).
- **Not seen yet:** an app template copied into a real allowed folder from the screen, safe mode after real failed starts (tests only), a real community repository (owner checklist). Not built: fork and publish, installs and ratings, later takedowns switching off installed copies, MCP servers and workflows from the marketplace, other hosts, the update card.

### 26 Nov 2026 · Phase 15: sync between laptops, conversations, the second factor and Slack files

Built (decisions §65, to be confirmed): **Sync between my laptops** on the Remote control screen (`src/main/lib/laptop-sync.ts`, `sync-package.ts`): its own switch and keys in the keychain, a new laptop let in only after the code is checked on both, a new key when one leaves, sidebar apps' records and finished conversations sealed both ways; the engine's `/v1/sync/...` routes, `store.syncedTasksSince` and `importSyncedTask` (a conversation running here is never replaced; "from <laptop>" in the task list). **Laptop-only approvals after a second factor:** two switches (Sending, publishing and deleting; Commands that always ask), the permission layer's categories, `verifySecondFactorProof` in `lease.ts` checking account, device, approval and expiry. **Slack:** files in the direct message saved in the inbox folder, the bot token sent only to `files.slack.com` with no redirects; the manifest asks for `files:read`.

- **Checks:** 630 tests pass (new: the proof, the categories, two and three laptops through a fake relay, conversations, Slack files), typecheck and lint clean. **Not seen yet:** two real laptops and a real second factor (Clerk Pro); on the owner checklist.

### 25 Nov 2026 · Phase 15: Slack, the share sheet, schedule results and pushes

Built (decisions §64.21): Slack in Socket Mode (`src/main/lib/slack.ts`: the user's own app, direct messages only, a one-time code, every envelope acknowledged, approval buttons, laptop-only ones said so; the manifest on the setup card); "Time to post" sends each ready post sealed to the phone with its full text and the pictures that fit, read only inside the allowed folders (`GET /v1/remote-share`); a schedule's result goes to the phone and the chats (a switch on the screen, on by default); the laptop flags new approvals, finished tasks, alerts and due posts so the phone gets an empty push. Tests: remote 9, Telegram 7, Slack 3. **Not built:** Discord (its policy pages refuse our reader), WhatsApp, sync's transport.

### 25 Nov 2026 · Phase 15: remote control and Telegram, first part

Built (decisions §64.16): the shell's remote bridge (`src/main/lib/remote.ts`: off by default, the laptop's X25519 key encrypted by the keychain, pairing allowed only after comparing the code, commands opened only from trusted keys, once and before they expire, key rotation when a device is removed, Revoke all), one command runner for phone, browser and chat (`remote-commands.ts`, through the engine's local API with two new routes, `GET /v1/remote` and `POST /v1/remote-approvals/:id`; laptop-only approvals refused remotely, never "always"), the Telegram channel (`telegram.ts`: the user's own bot by long polling, private chats only, linked with a one-time code, Approve and Deny buttons, laptop-only ones say so, files into the chosen inbox folder) and a **Remote control** screen. The protocol is a byte-identical copy of the web's (`src/shared/remote-protocol.ts`) with the same test vector. No new agent tool, so no new denial test. Checks: typecheck, lint, 612 tests plus 14 new (remote 8, Telegram 6), build, licences (846 packages), build contents (96 files).
- **Seen working** (Claude Haiku 5.5, `pnpm eval:remote`): a task sealed from a phone key started on the laptop, its `write_file` approval appeared in the Telegram chat and was approved there (recorded as remote), and the file read "Thank you, Brasov Logistics, for Thursday's delivery." ($0.0026); nothing readable went to the cloud. Our cloud's route and Telegram's servers were fakes. In the built app (throwaway profile with `--user-data-dir`, the real profile checked untouched): the screen, Switch on refused while signed out, a malformed token refused before sending, no console errors.
- **Not done:** the real-services check (Clerk Pro, the owner's bot and phone), Slack, Discord, WhatsApp, schedule results to phone and chat, the share sheet, sync's transport (§64.20).

### 25 Nov 2026 · Phase 14's newsletters, analytics and video studio merged

The pull requests are merged in all three repos (web #58 first, then desktop #53 and pop #45 after their docs check). Run the desktop app from `main`. Phase 14 stays in progress: a real newsletter send, real visits, a post published from its reminder (the phone half waits for phase 15) and the drag-and-drop timeline editor; decisions §62 and §63 wait for the owner.

### 25 Nov 2026 · Phase 14: newsletters, sequences, website analytics and the video studio

- **Newsletters and sequences (15.5, 15.6)** (`marketing/mail.ts`, `mail-providers.ts`, `mailer.ts`; new local tables `mail_lists`, `subscribers`, `newsletters`, `mail_sequences`, `mail_sequence_sent`): lists with each person's consent words, imports from CSV, unsubscribes kept for good, Markdown emails in the brand with a footer (sender, postal address, why, unsubscribe), the set-up check (settings, the provider's own sender and domain state, SPF and DMARC from DNS), a test before every send, suppressions read back first; Brevo (list, import, campaign, `sendNow`/`sendTest`) and Postmark (broadcast stream, batches of 500); sequences by day for people who join after they were made, looked at hourly. Keys `brevo` and `postmark` (each checked with its read-only account call). Tools `mail_state`, `mail_list_save`, `subscribers_add`, `newsletter_save`, `newsletter_test`, `newsletter_send` (outward, every time, laptop only), `sequence_save` (every time, laptop only). The **Newsletters** section of the Marketing screen (`Newsletters.tsx`), with a sandboxed preview.
- **Website analytics (15.10)** (`apps/cloudflare.ts`): published sites get a beacon script and a counting Worker writing to Workers Analytics Engine (page, referring site, country, phone or computer; no cookies or IPs; bots skipped; Do Not Track respected); on unless `site.config.json` says `"analytics": false`, and the publish card says which. `site_visits` reads them through the SQL API into a report, and says which token permission to add when refused.
- **Video studio (15.15), first part** (`marketing/video.ts`, `tools/media.ts`): `clip` scenes (MP4 or WebM, from a point in the clip, filling the frame, with titles, voiceover and captions over them), camera moves on `video_create`, and the Video maker's studio instructions.
- **Tests:** `test/mail.test.ts` (consent, rendering, Brevo and Postmark against fakes, sending rules, sequences over days), `test/site-visits.test.ts` (the Worker's own code against a fake environment, the page script, publish bindings, reading back), clips and camera moves, key checks, and denial tests for the eight new tools. `test/live/marketing-mail.live.ts` with a real model; `pnpm eval:marketing` adds a clip video.
- **Seen working** (Claude Haiku 5.5): the Marketing agent made a list, added three people from a CSV with their consent, wrote the December newsletter and a three-email welcome sequence; the test send was refused because sending wasn't set up, and no provider was reached ($0.0099). A portrait video with a clip played in Edge. In the built app (a throwaway profile, checked untouched real profile): the Newsletters section, the missing set-up, the providers' keys, Send disabled before a test, the preview, no console errors apart from a deliberate refused request. **Not seen:** a real send (needs the owner's provider and domain), real visits on a published site, an AI clip through credits.
- Typecheck, lint, 598 tests, build, build contents and licences pass. No new dependency.

### 24 Nov 2026 · Phase 14's first two parts merged

The phase 14 pull requests are merged in all three repos (web #56 first, then desktop #51 and pop #43 after their docs check). CI caught a test that only failed on Linux (a `C:/Windows/…` path is relative there); fixed with a separate temporary folder. Run the desktop app from `main`.

### 24 Nov 2026 · Phase 14: campaign reports, tracked links, ad drafts, leads and monitoring

- **Campaign reports (15.11)** (`marketing/report.ts`, `post_results`, `campaign_report`): planned, posted and overdue per platform and campaign, and what posts brought, from numbers the user types in (a new `results` column on `posts`, a migration). **Tracked links** (`trackedLink` in `posts.ts`): `utm_source`, `utm_medium=social`, `utm_campaign`, used by Copy and open and the export.
- **Ad drafts (15.13)** (`marketing/ads.ts`, `ad_drafts`): Google's limits checked before asking; a Google Ads Editor import file (UTF-16 tab-separated, every campaign, ad group, ad and keyword Paused, formula-safe cells); a Meta sheet with Meta's recommendations as advice; one document saying nothing is running.
- **Lead finding (15.12):** instructions for the Marketing agent (businesses only, only what they publish, GDPR reminder, nothing sent). **Monitoring (15.14) and landing pages (15.7):** buttons on the Marketing screen that start the Web watcher and the Builder. The screen also gets Draft ads, Find leads, Report for this month, and the results fields on posted posts.
- **Tests:** reports, tracked links, results, ad checks, the Editor file row by row, Meta's advice, the document; denial tests for the three new tools. `pnpm eval:marketing-agents` adds results, the report and ad drafts with a real model.
- **Seen working** (Claude Haiku 5.5): all three live checks pass; the ads and report step cost $0.0085 and the Editor file had 8 rows, none enabled. In the built app (throwaway profile): results saved from the card, tracked links shown, the five buttons work, no console errors. **Not checked:** the file inside Google Ads Editor itself.
- Typecheck, lint, 565 tests, build and build contents pass. No new dependency.

### 24 Nov 2026 · Phase 14 started: the brand kit, the content calendar and promo videos

- **Brand kit (15.1)** (`marketing/brand.ts`): the app builder's kit plus the name, tagline, website, description, audience, products and heading font, kept in `meta.brandKit` and as one shared memory. `readSite` opens the site in the laptop's Edge or Chrome (fresh profile, every request through the task's network policy, the logo fetch too) for its name, description, headings, two colours (`pickColours`: colourful only, buttons first), heading font, logo and desktop and phone screenshots.
- **Posts and the calendar (15.2–15.4)** (`marketing/posts.ts`, new local table `posts`): checks per platform (X's weighted count with links as 23), batches saved together or not at all, statuses, `composeUrl` (X and LinkedIn asked to pre-fill as a best effort; Facebook, Instagram and TikTok open their sites), reminders once per ready post (not after three days late, nothing while locked) through a notification that opens the Marketing screen, and .ics (RFC 5545, folded lines, an alarm) and formula-safe .csv exports.
- **Promo video (5.1, 15.9)** (`marketing/video.ts`, `mp4.ts`): scenes checked against the brand kit's look, timed to the system voice's length, captions; drawn on a canvas in a page that refuses every request, encoded with WebCodecs (H.264 High without B-frames, AAC), and written by our own MP4 writer (`ftyp`, `moov` first, `mdat`, a second of each track at a time). `speech.ts` gained `readWav` so the voiceover keeps its own sample rate.
- **Tools and agents:** `brand_get`, `brand_from_site`, `brand_save`, `post_save`, `post_list`, `post_change`, `calendar_export`, `promo_video` in the new group "Brand kit, posts and promo videos" (`permissions.marketing`); built-in **Marketing agent** and **Video maker**. A bad post or video is refused before anyone is asked.
- **Window:** the **Marketing** screen (`Marketing.tsx`, `marketing-lib.ts`): plain-words boxes for the two agents, "Time to post", the month calendar, post cards (Copy and open, I posted it, Ready, Edit, Remove, the post's picture and **Show in folder** through a new `files:reveal` IPC limited to the allowed folders), the brand kit form, and the export. A notice when the clipboard refuses.
- **Tests:** `test/marketing.test.ts` (brand kit, colours, posts and platforms, the store and reminders, exports, the video's script, timing and captions, the MP4 writer box by box, the local API, the month grid) and denial tests for all eight tools. `pnpm eval:marketing` draws videos in all three shapes, one with the real system voice, plays them back, and reads a real public site; `pnpm eval:marketing-agents` is phase 14's check with a real model.
- **Seen working** (Claude Haiku 5.5): on a bakery site served on the laptop, the Video maker saved the brand kit and made a 32-second video with a voiceover in landscape and portrait ($0.006); the Marketing agent saved 23 December posts for LinkedIn and X in one approval ($0.008). Videos in all three shapes played in Edge with sound; books.toscrape.com was read for its brand. In the built app (a throwaway profile, `--user-data-dir`): the Marketing screen, calendar, "Time to post", Copy and open (text copied, X's post screen opened), the copy-failed notice, I posted it, the brand kit and the agents, with no console errors.
- **Found live and fixed:** hashtags written in the text and in the list showed twice; X counts emoji and most non-Latin characters as 2; a refused copy went unnoticed. **A slip:** the first runs of the screen check set `APPDATA`, which Electron ignores, so they ran in the owner's development profile: its 12 test posts and test memory were removed, the brand kit couldn't be restored (owner checklist). The script now passes `--user-data-dir`, and the real profile was checked untouched.
- **Not checked:** a post published from its reminder on a real platform, LinkedIn's text pre-fill while signed in, macOS (its `say` voice and Chrome's encoders there).
- Typecheck, lint, 555 tests, build, build contents and licences pass. No new dependency. Decisions §62 (to be confirmed).

### 24 Nov 2026 · Phase 13: triggers, ready-made schedules, feeds and the browser for watches

- **Triggers (4.1)** (`automation/schedule.ts`, `service.ts`): a new kind of "when", `{kind: "folder", folder, match}`. The scheduler looks in the folder (inside the allowed folders only, three levels deep, hidden folders and `node_modules` left out), waits until a file is 10 seconds old, and starts one task for everything new, naming the files. What was there before, or arrived while paused, never counts (`state_json` on `schedules`, a new migration). Only a task for an agent; a folder no longer allowed is reported once.
- **Agents' pages** (`Agents.tsx`): "Runs by itself" lists the agent's schedules and triggers, and "Add a schedule or a trigger" opens Automations with that agent chosen.
- **Ready-made schedules** (`Automations.tsx`): Morning briefing, Weekly SEO re-audit (asks for the site), Weekly backup (asks for the folder), each one click.
- **Feeds** (`automation/watch.ts`, `feedLines`): RSS and Atom are compared item by item. **Read in the browser** (`watches.via`, a checkbox on the form, `browser` on `watch_save`): `watch_check` opens the pages with the browser tool's rules.
- **One task per watch check** (`runtime.runDirect` takes a `followUp`): when a check found changes the Web watcher carries on in the same task. **Notifications** name the agent and add the task's last line.
- **Tests:** triggers (checks, settled files, one task naming the files, refusals, a folder no longer allowed), feeds, the browser choice, and the notification; the denial test for `watch_check` covers a watch read in the browser (a site that forbids automation, Discord). `pnpm eval:automation` adds the EUR-Lex feed and a folder trigger with a real model.
- **Seen working** (Claude Haiku 5.5): all 10 live checks pass. EUR-Lex's "All Parliament and Council legislation" feed read as 100 acts; a text file dropped into an allowed folder started Titan, which said "delivery.txt: The pallets from Brasov arrive on Thursday at 10." In the built app (throwaway profile): the ready-made schedules (Morning briefing added with a click), the watch form with feeds and the browser option, and Writer's "Runs by itself" opening the trigger form with Writer chosen; no console errors.
- **Not checked:** a trigger in the app with a real allowed folder (the profile had none; checked through the engine and live), a watch read in the browser on a real site, macOS.
- Typecheck, lint, 523 tests, build and build contents pass. No new dependency. Decisions §61.18–§61.22 (to be confirmed).

### 24 Nov 2026 · Phase 13's first part merged

- The phase 13 pull requests are merged (web #53, desktop #48, pop #40). Run the desktop app from `main` to try Automations.

### 24 Nov 2026 · Phase 13 started: schedules, the web watcher and the recorder

- **Schedules** (`src/engine/lib/automation/schedule.ts`, `service.ts`): daily (with weekdays), monthly, every N minutes (15 at least) or once, in local time; kept in the local database (new tables `schedules`, `watches`, `watch_pages`, `watch_changes`). The scheduler looks every 30 seconds, runs each due schedule **once** however many times it was missed, does nothing while the app is locked and catches up when unlocked, and skips a run while the last one is still going.
- **Runs without a model** (`runtime.runDirect`): one tool call as its own task through the permission layer, used for replays and watch checks; no model, no cost.
- **Web watches** (`automation/watch.ts`): up to 10 pages per watch, read fresh (the page reader got a `fresh` option, so the 15-minute cache never hides a change), compared line by line; the first check is the starting point; a page that can't be read is reported, not treated as a change. After a check that found changes, the Web watcher is asked in the same task what matters.
- **The recorder** (`automation/recorder.ts`, `lib/browser.ts`): our own page script (clicks, typing, choices, Enter; never a password field's value), steps with role and name, label, text and CSS for each element, variables written `{{name}}`, recordings as JSON files in `recordings/` in the data folder. Replay runs in the task's page without AI; the browser host got `replay`, `startRecording`, `recording` and `stopRecording`.
- **Saved logins** (`src/main/lib/site-logins.ts`, IPC `logins:*`): a user name and password per site, encrypted by the OS keychain, sent to the engine only. Filled in only on their own site; the password may leave only in a request to that site, anywhere else the network policy still blocks it.
- **Nine tools** (`src/engine/tools/automation.ts`, new permission `automation` and tool group "Schedules, web watches and recordings"): `schedule_list`, `schedule_create` (asks every time, laptop only), `schedule_change`, `watch_list`, `watch_save`, `watch_check`, `recording_list`, `recording_save` (asks every time, laptop only, steps shown), `recording_run` (asks; final steps ask every time; sites that forbid automation warn; Discord never).
- **Two built-in agents** (`lib/agents.ts`): **Web watcher** and **Recorder**, team Operations. Titan's instructions mention schedules and watches.
- **The Automations screen** (`src/renderer/src/Automations.tsx`, in the sidebar): a schedule in plain words (a task for Titan), the list with Run now, Pause and Remove, a form to add one; watches with Check now and their latest changes; Record new, Stop and save, Run with variables, the steps in plain words and an editor; saved logins. Local API: `GET /v1/automations`, `POST /v1/automations/<action>`.
- **Tests:** `test/automation.test.ts` (next run times, the scheduler's catch-up, lock, skip and pause, watches, recorded events to steps, checks of steps and variables, saved logins, which agents get the tools, and three runs through the engine) and denial tests for all nine tools. `pnpm eval:automation` (`test/live/automation.live.ts`) runs the same for real.
- **Seen working** (Claude Haiku 5.5). In a real Edge: a sign-in and a report recorded as seven steps with no password in them; a schedule replayed them without AI for $0, waited at "Send report" and sent after the approval; a form posting the saved password to another host got nothing; a broken step was reported with where it stopped. The watcher said which new act mattered to a packaging company ($0.002); a real page (news.ycombinator.com/newest) showed a real change between two checks; Titan made the right schedule from "every weekday at 8, check the web watch …" after one approval ($0.006). In the built app (a throwaway profile): Record new, Stop and save, Run, the final-step card, Check now and the schedule card, with no console errors.
- **Found live and fixed:** the engine's own guard blocked the sign-in form because it carried a saved secret (now allowed to its own site only); variables weren't filled into drop-down choices; a `file:` address was read as a host by a watch; a watch check could read a cached page.
- **Not checked or not built:** the law watcher on a real change in a law page (legislation.gov.uk/new was read once as a starting point; a change needs a day or more); recording by hand in the app (a page script played the user); macOS. Computer use (8.7–8.9) and recording other desktop apps (8.6) are planned in decisions §61.16, not built.
- Typecheck, lint, 515 tests, build, build contents and licences pass. No new dependency. Decisions §61 (to be confirmed).

### 22 Nov 2026 · Phase 12 merged

- The phase 12 pull requests are merged (web #41, desktop #39, pop #36). Run the desktop app from `main` to try the QA tester and the SEO agent.

### 22 Nov 2026 · Phase 12: the QA tester and the SEO agent

- **Two built-in agents** (`src/engine/lib/agents.ts`): **QA tester** (Quality) and **SEO agent** (Marketing), and a new tool group, **Site checks (QA and SEO)** (`sites` permission, `toolGroup`).
- **The audit crawler** (`src/engine/lib/sites/audit.ts`): robots.txt kept, 400 ms between requests, 30 pages by default (200 at most), sitemap and llms.txt read; checks for broken pages, redirects (and to another site), titles, descriptions, headings, alt text, thin pages, noindex, canonical, hreflang, phone layout, Open Graph, schema.org, duplicates and local business details; a score; past audits kept in `site-audits/` for re-audits. The network policy gets `fetchOnce` (one request, redirects not followed).
- **The QA run** (`sites/qa.ts`): the laptop's Edge or Chrome, headless, fresh profile, phone and desktop sizes: errors, failed requests, sideways scrolling, axe-core 4.14.1 (new dependency, MPL 2.0, unchanged) and Core Web Vitals; saved tests as plain steps with a Playwright file beside them, replayed without AI.
- **PageSpeed Insights and AI visibility** (`sites/service.ts`): the user's own free Google API key (new key provider `pagespeed`, on the Web search screen; sent in a header); questions to OpenAI, Perplexity and Google models through OpenRouter's web search.
- **Six tools** (`src/engine/tools/sites.ts`): `site_audit`, `qa_check`, `seo_speed`, `seo_ai_visibility` (asks: credits), `qa_save_test` (asks: files), `qa_run_tests` (asks: clicks a live site). Reports are artifacts (`sites/report.ts`): download as PDF, Word or Excel.
- **Tests:** `test/sites.test.ts` (crawler on a fake site, robots.txt, redirects, re-audit, reports, saved tests, PageSpeed, AI visibility, the agents' tools) and denial tests for all six tools.
- **Seen working in the built app** (Claude Haiku 5.5) on books.toscrape.com (a practice site that welcomes crawlers): the QA tester checked 4 pages, saved and replayed a test (passed); the SEO agent audited 15 pages, re-audited, asked three AI models ($0.05); the QA and SEO reports downloaded as PDF, Word and Excel. Found live and fixed: Perplexity takes no tools; Google's keyless PageSpeed limit is shared and was used up (hence the user's own key); a `file:` address was read as a host; the test-run report.
- Typecheck, lint, 487 tests, build, build contents and licences pass. Decisions §60 (to be confirmed).

### 22 Nov 2026 · Phase 11 done and merged

- **Images in the chat:** an image `image_create` saved shows under its step (`GET /v1/tasks/{id}/image?call=…`, read only from the file that task's tool saved, inside the allowed folders; PNG, JPEG, WebP or GIF, never SVG; 15 MB at most).
- **Teams fold in the sidebar:** click a team's name; a folded team shows its number of agents, or Working / Needs you; remembered on this laptop.
- **Seen in the built app:** the croissant picture shows in its task; Build and Knowledge folded.
- **Merged:** the phase 11 pull requests in all three repos. Phase 11 is done (its check seen working: an agent made in the form, a task split between two agents, an agent and its skill made by Titan); decisions §59 waits for the owner. Agent triggers come with phase 13.
- Typecheck, lint, 470 tests, build, build contents and licences pass.

### 22 Nov 2026 · Phase 11: images and video (2.7)

- **The media client** (`src/engine/lib/media.ts`): OpenRouter's Images API and asynchronous Videos API (a job, polled every 15 seconds for up to 20 minutes, then downloaded), through credits, the user's own OpenRouter key or the development key; models from OpenRouter's public list, a sensible one picked unless the user chose one.
- **Tools:** `image_create` (asks, with "always in this task") and `video_create` (asks every time, laptop only); the prompt is checked for private content before anyone is asked; the file is saved in an allowed folder; the cost counts in the task's budget. New tool group "Images and video". Denial tests for both.
- **Models screen:** "Images and video" picks the models (`GET`/`PUT /v1/media`).
- **Seen working in the built app** (development key, Claude Haiku 5.5): Titan made a croissant picture with `google/gemini-3.1-flash-lite-image` after the approval card, saved as `croissant.jpg` for $0.03 (the model answers JPEG even when PNG is asked, and Titan said so instead of renaming). No video made (cost); tested with a fake provider. Not tried through credits end to end yet.
- Tests: `test/media.test.ts`; typecheck, lint, 470 tests, build, build contents and licences pass.

### 22 Nov 2026 · Phase 11 started: the agent builder

- **Agent files (4.1, `src/engine/lib/agents.ts`):** `agents/<id>.md` in the data folder (out of every agent's file tools' reach), a header (name, role, team, colour, model, fast model, tool groups, memory, manager, always-ask tools, skills) and the instructions. Checked on read and save; a broken file is skipped.
- **Built-in agents (4.2):** Titan, Researcher, Writer, Folder agent and Builder, in our code; **clone and edit (4.3)**; a built-in's models are a setting.
- **Only an agent's own tools (§59.3):** groups follow what each tool declares (`toolGroup`), a tool outside them is refused and logged, "always asks" in a file makes a tool ask every time (never less); scripts (4.10) get only the agent's tools; "own memory only" hides shared memory.
- **Agents working together (4.6, 4.7):** `agent_delegate` hands up to three parts at once to other agents, each its own task linked to the first (`tasks.parent_id`), one level deep, stopped with the manager, its cost counted in the manager's budget; briefs and answers in `agent_messages`, shown as **Parts handed out** and **Team talk** in the task's details.
- **Agents and skills on request (18.1, 18.2):** `agent_create` (Titan only) writes the agent and its skills after one approval, every time, laptop only; nothing is written before the yes.
- **Smart routing (2.4):** an agent's fast model takes the steps after the plan; the main model plans each turn and steps after a failure. **Compare models (2.8):** `POST /v1/compare` and a Compare screen, up to four models, no tools, nothing kept.
- **Screens:** Agents (list by team, the form, Advanced: the file), agents in the sidebar under their teams with Working / Needs you, an agent picker in the composer, Compare models.
- **Seen working in the built app** (throwaway profile, Claude Haiku 5.5): the form made "Invoice clerk" (Finance), which totalled `invoices.csv` per client (Acme 1,500.00, Brasov Logistics 850.50, total 2,350.50 EUR) with only its tools; Titan handed a research part to Researcher and an email to Writer at the same time and combined them ($0.02 for the parts); Titan made "Supplier chaser" (Operations) with the skill `late-delivery-reminder` after one approval with no "Always", and it appeared in the sidebar; Compare ran Haiku 5.5 (0.9 s) next to Hy4 flash (16.4 s). Phase 11's check, all three parts.
- Tests: `test/agents.test.ts` (12) and denial tests for `agent_delegate` and `agent_create`; typecheck, lint, 463 tests, build, build contents and licences pass.
- **Left in phase 11:** media (2.7; built the same day, entry above), agent triggers (schedules come with phase 13).

### 22 Nov 2026 · Phase 10 merged

The phase 10 pull requests are merged into `main` in all three repos (web #38, desktop #36, pop #33). The owner checklist now says to run the desktop app from `main` for phases 9 and 10, and its "Where the code is" line is current. Secret scanning flagged a fake base64 test value in the sync test; it's built at run time now and allowlisted with its reason in the desktop repo's `.gitleaks.toml`.

### 22 Nov 2026 · Phase 10: titan.ai, another target, the sync core

- **`titan.ai`** (decisions §58.10): `await titan.ai.ask("…")` returns text from the user's default model, no tools; only with `"ai": true` in `titan.json` and the user's OK (the review and the approval card name the cost); 100 questions a day per app; today's questions and cost in the sidebar's header. `app_build` now brings a sidebar app's SDK up to date before building (found in the built app: an app made earlier still had the old SDK).
- **Another target (6.6, §58.11):** "Add a mobile app / website / desktop app" on the Apps screen and `app_add_target` make a linked app beside the first, sharing `src/shared/`; "Copy shared code to the others" and `app_share_code` copy it and save versions. Denial tests for both tools.
- **The sync core (6.12, §58.12, `src/engine/lib/apps/sync.ts`):** deletions kept as tombstones, entries per changed record, AES-256-GCM packages (app and fields inside, padded to 1 KB), last-writer-wins merging that refuses unknown apps and bad records and doesn't echo. Tested between two databases; the transport waits for phase 15.
- **Seen working in the built app** (same throwaway profile, Claude Haiku 5.5): Titan added a "Draft follow-up" button to the CRM with `titan.ai` ($0.05); the Apps screen's review named the AI cost and **Update it** put the new version in the sidebar; the draft for Ana named her 10 sourdough loaves and 4 kg of coffee, and the header counted the questions. "Add a mobile app" on the Inventory made `inventory-mobile`, linked both ways, with its notes and two versions.
- Tests: `test/sidebar-more.test.ts`; typecheck, lint, 449 tests, build, build contents and licences pass.
- **Phase 10 is done** except sync's transport (phase 15).

### 22 Nov 2026 · Phase 10 started: sidebar apps (6.2, 6.11, 6.14), first part

- **The shared data layer** (`src/engine/lib/apps/data.ts`): one SQLite database per sidebar app in the data folder (`sidebar-apps/<app>/data.db`, Node's built-in driver), JSON records in collections, filters, search, sorting, limits, and a change log for sync later.
- **Sidebar apps** (`src/engine/lib/apps/sidebar.ts`, `sdk.ts`): the `titan` SDK (`templates/sidebar/titan.ts.tmpl`: `db`, `auth`, `agent`; in-memory outside the sidebar so previews and tests work), `titan.json` (collections, other apps' `reads` and `writes`), add / update / remove, a checked build copied per version (three kept), the review of what an app reaches, and every SDK call checked against what the user agreed to. `app_create` takes `sidebar: true`.
- **No network, own address only:** the main process serves `titan117://<app>.apps/` from the build with a content security policy without `connect-src` (`src/main/lib/sidebar-files.ts`); the window shows it in a frame sandboxed without same-origin and relays the SDK's messages only from that frame (`SidebarApp.tsx`); frames can't move to another app.
- **Tools:** `sidebar_data` (read across apps, no asking, private and untrusted output), `sidebar_change` (asks), `sidebar_add` (asks every time, laptop only, naming what it reaches), `sidebar_update`; `app_build` updates a sidebar app after a passing version (6.14). Denial tests for all four, plus a read-only tool that can't write.
- **The window:** "Your apps" in the sidebar, each app with Update and Change with Titan, its errors with Fix with Titan; on the Apps screen, the sidebar choice when making a web app and Add to the sidebar with the review.
- **Seen working in the built app** (throwaway profile, Claude Haiku 5.5): Titan made an **Inventory** ($0.06) and a **CRM** that reads `inventory/items` ($0.07), each passing its checks and added through the approval card; both opened in the sidebar at their `titan117://…apps/` addresses with no console errors; items, customers and orders entered through the apps' own forms, the CRM's product list coming from the Inventory; then Titan answered "which customers ordered more than we have in stock, and which products are low" correctly from both apps, with four `sidebar_data` reads and no approval asked. **Phase 10's check passes.**
- Tests: `test/sidebar.test.ts` (data layer, grants, builds, serving, navigation), denial tests; typecheck, lint, 441+ tests, build, build contents and licences pass.
- **Left in phase 10** (when this was written): another target per project (6.6), `titan.ai`, sync (6.12, after phase 15's device keys), the owner trying it.

### 22 Nov 2026 · Phase 9: the emulator's set-up, the installer, a clean Windows, store guides

Branch `phase-9-app-builder`; decisions §57.19.

- **The emulator (`android.ts`):** Google's command-line tools 22.0 and Eclipse Temurin 21.0.13.1, hash-checked (both matched), into `components/android`; Google's licence shown exactly as `sdkmanager --install` asks for Titan117's four packages, declined while reading; acceptance recorded with the text's fingerprint; then the install, a Pixel 7 phone on Android 14 with Google Play, start (waits for boot) and `exp://10.0.2.2:…` to open a mobile app. Google's tools run from Java directly, with their own settings folder.
- **The installer:** `makeInstaller` (toolchain check, checks, icons, `tauri build --bundles nsis`) and **a clean Windows** (`sandbox.ts`: a `.wsb` with no network, the installer read-only, a results folder; Windows Sandbox installs silently and starts the app).
- **Store guides** for Google Play, the App Store and the Microsoft Store on the Apps screen.
- **Seen in the built app:** the tools downloaded and matched their fingerprints; Google's licence showed in full (17,069 characters, no notices or progress bars) and was not accepted; nothing was installed; Make the installer said Rust and the build tools are missing; the store guides showed. The emulator itself, the installer and the sandbox wait for the owner's steps (owner checklist).
- **Checks:** typecheck, lint, 424 tests, build and `check:licenses` pass.

### 22 Nov 2026 · Phase 9: desktop apps with Tauri, first part

Branch `phase-9-app-builder`; decisions §57.18.

- **The desktop template (6.4):** Tauri 2.12.7 (`tauri-build` 2.7.6, exact versions in `Cargo.toml`) around a React 19, Vite and Tailwind page; `app.config.json` holds the name, `src-tauri/tauri.conf.json` the window and installer (NSIS only, current user), a window that loads only its own content, Tauri's core permissions only; a test, `AGENTS.md`, and a lockfile of 110 npm packages (permissive, plus MPL 2.0 lightningcss). Its typecheck, test, build and `tauri icon` (from `app-icon.svg`) work without Rust.
- **The engine:** a third kind, `desktop` (`app_create` target "desktop"), with the desktop specialist's stack, rules and fix prompt; its page tested in Chromium (WebView2) and WebKit at 1024×720, 800×600, 1440×900 and dark, with the screen checks; Cloudflare publishing and Expo Go refused for it. The Apps screen's third choice, an Installer note, and its own placeholders.
- **Bugs found by driving it and fixed:** `app_create` turned the "desktop" target into a website (now checked by `targetOf`, with a test); and a desktop app got a website's SEO checks because one of its window sizes is named "desktop", so the first fix round added meta tags for nothing (website checks now only for websites, with a test in Edge). Also: a long folder path in the App picker made the Apps screen scroll sideways; it now fits.
- **Seen working in the built app** (Claude Haiku 5.5): Titan made "Customer Book" as a desktop app and built a customer list (a form, a searchable table, kept on the computer; 9 files, 407 lines with tests), and every check passed in both engines at every window size; after the fixes, Test it on the Apps screen showed the app checks without SEO, and the preview at desktop size showed the two-column window.
- **Checks:** typecheck, lint, 413 tests, build and `check:licenses` (845 packages) pass.
- **Left:** the installer (`tauri build`; needs Rust and Microsoft's C++ build tools, and makes the `Cargo.lock`), then the clean-Windows install in Windows Sandbox.

### 21 Nov 2026 · Phase 9 started: mobile apps with Expo, Expo Go, the laptop check

Branch `phase-9-app-builder`. Decisions §57 (to be confirmed); the phase-start review is in the shared docs.

- **Mobile apps (6.3):** a second template, Expo SDK 58.0.26 with React Native 0.88.1 and React 19.3 (from Expo's 0BSD blank template): a lockfile of 497 packages from the public registry, installed without install scripts; a Vitest test rendering through react-native-web (Expo modules that need a phone get stand-ins in `test-stubs/`); `AGENTS.md` rules. `app_create` takes `target: "mobile"`; the Apps screen asks "Website or web app" or "Mobile app". Expo's telemetry and server calls are off (`EXPO_NO_TELEMETRY`, `EXPO_OFFLINE`); no Expo account.
- **Preview and tests:** Expo's dev server on 127.0.0.1 only (`--localhost`, checked: nothing else listens); a mobile app's checks are typecheck, the web export, its tests, then Chromium and WebKit at phone, small phone, tablet, phone dark and slow phone, with screen checks (shows something, named buttons and images, 44-point tap targets) instead of SEO. The first bundle is made once before the browsers time it.
- **On the phone (6.24):** `app_phone` and the Apps screen's "Open on your phone" restart the server on the laptop's Wi-Fi address (never a virtual adapter's; Expo's public tunnel never used), show a QR code for Expo Go, and ask every time, on the laptop only (denial test added). Stopping the preview closes it.
- **The laptop check (6.28):** "This laptop" on the Apps screen reads memory, disk, virtualization, Windows Hypervisor Platform, Windows Sandbox, the edition, WebView2, the C++ build tools, Rust, Xcode and the Wi-Fi address, changes nothing, and says the user's own step for each missing piece.
- **The mobile specialist (6.5):** its own stack, rules and fix prompt for the coding engine. Publishing to a website host, visual edit and Publish from GitHub are hidden or refused for mobile apps.
- **Seen working in the built app** (Playwright, a throwaway profile, web and API addresses blank, Claude Haiku 5.5): the laptop check found the Wi-Fi address and that Windows Hypervisor Platform and Windows Sandbox are off; Titan made "Cluj Bakery" as a mobile app and built a home screen (hours, six items with prices in lei, a call button) in about 4 minutes for $0.03: the first check caught a type error in its test, one fix round, then everything passed in both engines at every size. The preview showed it at phone size; Open on your phone asked first, showed the QR code for `exp://192.168.111.17:…`, and from that Wi-Fi address Expo's manifest (SDK 58) and a 3.8 MB Android bundle for Expo Go were served; after Stop the preview, nothing answered there.
- **Checks:** typecheck, lint, 406 tests, build and `check:licenses` (845 packages; `uqr` 0.1.3, MIT, draws the QR code) pass.
- **Left:** a real phone with Expo Go (owner), then the Android emulator and automated taps, Tauri desktop apps, Windows Sandbox installs, containers, store publishing and cloud devices (decisions §57.17).

### 21 Nov 2026 · Phase 8's work merged

The owner asked to merge: this repo's #33 (with titan117-web #35 and titan117-pop #30) is merged into `main` (squashed) after CI passed. CI caught one test that only failed on Linux: the Node.js download's fingerprint test stopped at "this system isn't supported" before the check it meant to test. Fixed by letting `createNodeComponent` take the system to act as (as the coding engine's download already does). Run the app from `main` now.

### 21 Nov 2026 · Phase 8: publish from GitHub, and cheaper models compared

- **Publish from GitHub** (decisions §56.26): once an app is on GitHub, the Apps screen shows Cloudflare's, Netlify's and Vercel's own steps for connecting the repository in their dashboards, with the app's values filled in; each pushed version is then published by the host. Titan117 never handles the host's sign-in. The template now has `.nvmrc` (22), `engines.node` and a `wrangler.jsonc` so every host builds it with Node 22 or newer. Checked in the built app; `pnpm eval:apps` passes with the new template.
- **Cheaper models compared** (decisions §56.27): the five sample sites with DeepSeek V4.1 Flash (4 of 5, $0.22), GLM 5.3 Flash (5 of 5, $0.21, slower) and Qwen3 Coder Next (3 of 5, $0.52), against Claude Haiku 5.5 (5 of 5, $0.21, fastest). No cheaper default; the Apps screen names the two that passed everything. Reports in `test/live/results`.
- **Checks:** typecheck, lint, tests, build and licences pass.

### 21 Nov 2026 · Phase 8: export, conditions, specialist, starters, brand, visual edit, publishing, five sample apps

Asked for by the owner ("proceed with everything"). Decisions §56.17–§56.25 (to be confirmed).

- **Download ZIP** of the current version (`git archive`: never packages, reports or `.env`).
- **More test conditions:** phone on a slow network, desktop in Romanian, and "works offline" (nothing asked from other websites). 14 screenshots per test run now.
- **The web specialist:** fixed rules on content, SEO, speed, accessibility, phones, privacy and dark mode, given with every plan, build and fix.
- **Starters** (restaurant, shop, services, portfolio, landing page) and **Your brand** (colours, font, tone, logo) on the Apps screen, applied to each new app.
- **Visual edit:** "Edit visually" over the preview; click an element, say the change, approve once. A quick change skips planning and uses a new "Quick edits" model role. The picker lives only in the app's preview, never in a built site. In the built app: the heading picked, recoloured, checks passing, a version saved, for under a cent.
- **Publish to Cloudflare:** the user's own token under Your hosting (checked with Cloudflare, kept in the keychain), only a version that passes its checks, Cloudflare's documented static assets upload, asks every time. Tested against a fake Cloudflare; a real publish needs the owner's token.
- **Convex backend: not built.** Convex's docs leave the OAuth secret question and an "application builders" clause in its terms open; the owner asks Convex.
- **Phase 8's check, first part: five sample apps** (`pnpm eval:samples`) all built and passed with Claude Haiku 5.5, $0.21 in all (`test/live/results/apps-samples-haiku-2026-11-21.md`). Publishing them waits for the owner's Cloudflare token.
- **Fixed on the way:** errors on the Apps screen now show there; two key tests list Cloudflare.
- **Checks:** typecheck, lint, 387 tests, build and licences pass; `pnpm eval:apps` passes.

### 21 Nov 2026 · GitHub App: Repository creation permission

The owner gave our GitHub App "Repository creation: Read and write", so Save to GitHub can make the repository itself. After the owner saved and accepted it, GitHub's API lists `repository_creation: write`. Still to try: a real save from the Apps screen, signed in. Shared docs updated (decisions §56.16, the GitHub row, the owner checklist).

### 21 Nov 2026 · Phase 8: Save to GitHub

Asked for by the owner. Decisions §56.16 (to be confirmed).

- **On the Apps screen, Save to GitHub** (private by default) puts the app in a repository in the user's own GitHub account, as the user, through our GitHub App's sign-in, with all its versions. After that, **each new version is pushed by itself** until Stop pushing; a failed push never stops a version being saved, and its reason shows on the screen.
- **The repository:** made through GitHub's API once our GitHub App has the "Repository creation" (or "Administration") permission, which it doesn't have yet (owner checklist). Until then the screen links to GitHub's own new-repository page, filled in, and the next save uses that empty repository. A repository with commits is never used; the next free name is.
- **Pushing** (`src/engine/lib/apps/github.ts`, `gitPushTo` and `gitRemoteSet` in `git.ts`): the token reaches git only as a header through its environment, never on a command line or in `.git/config`; never forced, so changes made on GitHub stop the push and nothing is overwritten. An app's own repository gets its `main` pushed (an exception to "never push to main", which stays for other repositories).
- **Asks** every time, on the laptop only, when Titan does it (`app_github`, with its denial test); the screen's button is the user's own click.
- **Fixed on the way:** errors on the Apps screen weren't shown (the window shows them only in the chat); they now show on the screen, by the button that caused them.
- **Checks:** typecheck, lint, 374 tests (8 new: the repository found or made against a fake GitHub, a push into a local repository that keeps the token out of the settings and refuses to overwrite, the sync after each version), build and licences pass. In the built app, the GitHub section shows and, without a sign-in, says to sign in first. **Not yet tried against the real GitHub:** it needs the owner's sign-in and makes a repository in their account (owner checklist).

### 21 Nov 2026 · Phase 8 started: the app builder for the web, first part

Decisions §56 (to be confirmed). Branch `phase-8-app-builder`.

- **The phase-start review:** the vendors' own pages were read for publishing (Cloudflare, Netlify, Vercel), Playwright's browser downloads and Node.js; their rows are in `external-services.md`. Publishing goes Cloudflare first, Netlify after our own OAuth app, and Vercel waits for its written answer (its Hobby plan is non-commercial and its API terms forbid receiving users' tokens). No GPL in anything new: Node.js MIT, npm Artistic 2.0 with permissive packages, the template's packages MIT/Apache/BSD/ISC plus MPL 2.0 (lightningcss), Firefox MPL 2.0, WebKit LGPL 2 and BSD, Playwright's ffmpeg LGPL 2.1 (all downloaded to the laptop and run unchanged, never shipped).
- **Node.js 26.13.1** downloaded on first use from nodejs.org and checked against its SHA-256 (`src/engine/lib/apps/node.ts`); npm runs with our settings: public registry, no install scripts, no user or project `.npmrc`, its own cache (`runner.ts`).
- **The web template** (`src/engine/lib/apps/templates/web`): React 19, TypeScript, Vite 8, Tailwind 4, small shadcn/ui-style components, a Vitest test, `AGENTS.md`, a lockfile, and **SEO built in** from `site.config.json` (title, description, language, canonical, Open Graph, structured data, `robots.txt`, `sitemap.xml`).
- **Six tools** (`src/engine/tools/apps.ts`), each with denial tests: `app_create`, `app_build` (plan → the plan on an approval card → build → install, typecheck, build, tests and three browsers → up to three fixes, the fixer model after the first → a version), `app_check`, `app_preview`, `app_versions`, `app_restore`. A new `apps` permission; running an app asks like a command ("Always run this app"); **an approved plan covers that build's file changes and checks inside that app's folder, in that task only.**
- **Browser tests** (`browsers.ts`): Chromium through the laptop's Edge or Chrome, Firefox and WebKit downloaded by Playwright itself; phone, tablet, desktop and desktop dark; screenshots, console and page errors, failed requests, sideways scroll; page checks (styles, title, description, language, viewport, one `<h1>`, alt text, Open Graph, structured data, form labels). A tested page reaches only its own preview.
- **The Apps screen** (`src/renderer/src/Apps.tsx`): make an app, ask for a build, the live preview in a frame at phone, tablet or desktop size (scaled to fit), the test report with a screenshot per browser and size, versions with "Go back to this", and models for the planner, coder and fixer. The approval card shows the full plan. The window may now frame 127.0.0.1 (app previews) besides the artifact sandbox, never from an artifact's frame.
- **Checks:** typecheck, lint, 366 tests, build and `pnpm check:licenses` pass. `pnpm eval:apps` (new, no model) passed for real: Node.js downloaded and matched its hash, install, typecheck, build and tests, 12 screenshots across the three engines, clean SEO, the preview on 127.0.0.1, and a planted second `<h1>` and outside font both caught. It also found a real bug, fixed: the template's stylesheet arrived empty (a bundler empties `.css` imports), so templates' stylesheets travel as text now and an unstyled page fails the report.
- **Seen working in the built app** (Playwright driving it with a throwaway profile, no sign-in, Claude Haiku 5.5 on the development key): from the Apps screen, "Cluj Bakery" was made, its plan shown and approved, built (welcome, hours, three breads with prices, address), one fix round, **all checks passed** in Chromium, Firefox and WebKit at every size, and version 2 was saved, for about 2 cents. A second run confirmed 14 file changes approved by the plan alone and the scaled preview.
- **Left in phase 8:** publishing (6.15), export (6.18), visual edit (6.9), templates per business type and the brand kit (6.8), the web specialist (6.5), the user's own Convex backend (6.1), slow network, offline and languages (6.21), and the check: five sample web apps build, pass their tests and publish.

### 21 Nov 2026 · Which coding tool is working is shown; tools found with an old PATH

- **Your own tools found reliably (Windows):** the engine looks in its own PATH, Windows' current user and system PATH settings (read from the registry), and the usual install folders (`~\.local\bin` for Claude Code's installer, `%APPDATA%\npm`). The tools run with that PATH too. Found when the owner installed Claude Code but the app, started from a terminal with the old PATH, still said "not installed".
- **Which tool is working is shown:** the step says "Claude Code (your plan)" instead of "Coding engine", and its approval cards and activity lines start with "Claude Code:".
- **The owner's first real Claude Code job:** formatPrice with tests in the sample shop. It ran on the owner's Claude Pro plan, every file change and `npm test` came to the approval screen, and the tests passed.
- 344 tests pass.

### 21 Nov 2026 · Links in answers are clickable; the Pull request step links to GitHub

The owner's first real pull request through the GitHub sign-in worked (sample repo, pull request #6), but its address in the answer couldn't be clicked.

- **Links in answers:** `https://` links in Titan's answers (and while they stream in) are now links. They open in the user's own browser, because the window sends https links there and nothing else; the sentence's punctuation stays outside the link.
- **The Pull request step:** it now has **Open on GitHub**, or **Create on GitHub** when GitHub's page still needs the Create click.
- **Checked:** 3 new tests. In the built app, an answer with the pull request's address showed a link, and clicking it handed exactly that address to the browser (stubbed during the check). No console errors.

### 21 Nov 2026 · Fix: the same laptop signing in again no longer uses up a device place

The app sends its install's fingerprint (the SHA-256 of a random ID kept in the account folder) with the sign-in. The web app then replaces the old device from the same install instead of refusing at the plan's limit (titan117-web). The account test checks that the fingerprint goes along, is stable, and never contains the ID. 340 tests pass.
### 21 Nov 2026 · Phase 7: GitHub App registered, sign-in live

The owner registered **Titan117 by EcotechCore** (client ID `Iv23liPxzFyagnONr6mT`).

- **Checked against GitHub's API:** the device flow is on and gives a code, and the app is owned by EcotechCore with exactly contents write, pull requests write and metadata read, and no webhook events.
- **In the app:** the client ID is in `PRODUCTION.githubClientId`; development uses the same app.
- **Choosing repositories:** a user token reaches only repositories where the app is installed. After signing in, the GitHub section counts them through `/user/installations` and offers **Choose repositories** (GitHub's install page for the app); with none chosen, it says so. The wording of the code step was corrected (choosing repositories is a separate step).
- **Tests:** 341 pass (one new, for the repository count).
- **In the built app:** "Sign in with GitHub" got a real code from GitHub and was cancelled; nothing opened in the owner's browser during the check. No console errors.
- **Left for the owner:** sign in for real and choose repositories (owner checklist).

### 21 Nov 2026 · Phase 7: your own coding tools, servers over SSH, GitHub sign-in, Seatbelt, JetBrains

On `phase-7-own-tools`. Decisions §55 (to be confirmed).

- **Your own coding tools (13.14)** (`lib/code/own-tools.ts`, `lib/code/approval-mcp.ts`):
  - **Claude Code:** its permission prompts go through a tiny MCP endpoint of ours to the permission layer; its web tools are off.
  - **Codex, Cursor's agent, Grok:** experimental and off by default; one approval per job, in their own restricted mode.
  - **Antigravity and Gemini CLI:** not offered.
  - **Sign-in:** read only from each tool's status exit code.
  - **Fallback:** our engine, with a note.
  - **On the Code screen:** the engine choice, each tool's status, and the on/off switches.
  - **Kill switch:** the engine reads `/api/v1/kill-switches` from the web app (decisions §20).
- **Servers over SSH (3.15)** (`lib/ssh.ts`, `tools/servers.ts`):
  - `server_list` and `server_command`, only for servers added on the Code screen (Your servers).
  - The user's own SSH setup: no prompts, no unknown hosts, no forwarding.
  - The shell rules and approvals as on the laptop, with "always" per server; private content never leaves in a command.
- **Sign in with GitHub** (`main/lib/github.ts`):
  - The device flow with the client ID only; tokens encrypted with the OS keychain, refreshed in the background without a secret, sent to the engine only.
  - Pull requests try the sign-in (GitHub's API) first, then GitHub's CLI, then GitHub's page.
  - The GitHub section on the Code screen says it's waiting for the app's client ID.
- **macOS:** OpenCode under `sandbox-exec` (`opencodeSeatbelt`), writing only in the project and its own folders. Not run on a Mac yet.
- **Open in:** IntelliJ IDEA, WebStorm and PyCharm.
- **Tests:** 340 pass, plus the 4 OpenCode contract tests:
  - the coding tools, including a stand-in Claude Code whose command reaches our approvals and gets our "no";
  - SSH arguments and checks;
  - denial tests for `server_list` and `server_command`;
  - the GitHub device flow, refresh and API pull requests against a stand-in GitHub;
  - JetBrains discovery and the Seatbelt profile.

  Typecheck, lint, licences, build and build contents pass.
- **Seen in the built app** (Playwright, throwaway profile): the Code screen's tools, GitHub and servers sections, and adding a server. No console errors.
- **Not tested for real:** a real Claude Code, Codex, Cursor's agent or Grok (none is installed on this laptop); a real SSH server; GitHub sign-in (needs the app's client ID); Seatbelt (needs a Mac).
- **Phase 7 is done** except what waits on the owner or another phase: the GitHub App's client ID, Modal's answer (cloud sandboxes), a Mac, and remote coding tasks (phase 15).

### 20 Nov 2026 · Phase 7's check is met

**The code builder fixed a set of real issues in a sample repo and opened a pull request** (roadmap phase 7). Run with `TITAN_PR_REPO=ispasdani/titan117-sample-shop pnpm eval:pr`, Claude Haiku 5.5 on the development key, $0.03.

- **The sample repo:** `ispasdani/titan117-sample-shop`, private, made with the owner's OK. It's a small shop library whose tests pass but which has four real bugs, filed as issues #1–#4:
  - #1, the cart total ignores quantities;
  - #2, VAT rounding;
  - #3, slugs keep accents (Romanian ș and ț included) and double dashes;
  - #4, the shop counts as open on Sundays.
- **What Titan did:** it read the code and handed the job to the coding engine. The engine fixed `src/shop.js`, added a test for each issue, and ran the tests. Titan then made the branch `fix/shop-issues-1-4`, committed, pushed and opened [pull request #5](https://github.com/ispasdani/titan117-sample-shop/pull/5). Every command, change, commit, push and the pull request went through approvals.
- **Checked on GitHub, not from the model's word:**
  - the pull request is open, by `ispasdani` (the user, through GitHub's CLI), with "Fixes #1" to "Fixes #4" (GitHub links all four issues);
  - the commit is the user's, with `Co-authored-by: Titan117`;
  - on the pushed branch, 12 of 12 tests pass, and each issue's own example passes a separate check;
  - only `src/shop.js` and `test/shop.test.js` changed.
- **Phase 7 stays open** for:
  - the user's own coding tools (13.14);
  - other machines (3.15);
  - Seatbelt around OpenCode on macOS (needs a Mac);
  - GitHub sign-in through our app (needs its registration);
  - remote coding tasks (with phase 15).

  The pull request stays open in the sample repo for the owner to look at.

### 20 Nov 2026 · Phase 7: project memory, code review, open in your editor

On `phase-7-git`. Decisions §54, items 9–13 (to be confirmed).

- **Project memory (13.8):**
  - A new memory scope, `project:<real root folder>`. `memory_save` takes a `project` folder, and saves only for allowed folders.
  - The coding engine gets the project's memories as instructions on every job there (OpenCode's `system`).
  - Memory shows them as "Project <name>".
- **Code review (13.10):**
  - `code_review` reviews the uncommitted changes or the branch against main, with the engine in plan mode. Its file changes are refused without asking (`readOnly` jobs).
  - `git_diff` takes a `base` branch.
  - "Review the changes" / "Review the branch" are on the Code screen.
- **Open in your editor (13.12):**
  - VS Code and Cursor are found next to their command-line launchers and started directly, with no command shell. "Show the folder" opens Explorer or Finder.
  - The main process checks the folder against the engine's allowed folders first (`main/lib/editors.ts`, IPC `code:editors` and `code:open`).
- **The co-author line** can be switched off on the Code screen (`PUT /v1/code`). It's on by default.
- **Sub-agents (13.9):** OpenCode's own task tool, already allowed, under the same approvals and budget.
- **Tests:** 319 pass:
  - a denial test for `code_review`, covering project memory saved only for allowed folders, the review receiving it, and its edit refused without asking;
  - tests for the editor folder check and editor discovery.

  Typecheck and lint pass.
- **Seen in the built app** (Playwright, throwaway profile, Claude Haiku 5.5 on the development key):
  - the Code screen with "Open in VS Code", "Open in Cursor", "Show the folder", "Review the changes" and the co-author checkbox;
  - "Review the changes" on the earlier fix: four real findings, each with severity, line and fix. They were a missing quantity giving `NaN`, a timezone bug in the weekday check, Romanian ș and ț surviving the slug, and half-cent rounding. Nothing was changed, and there were no console errors.

  The editor buttons weren't clicked, so no window opened on the owner's desktop.
- **Left in phase 7:** the check with a real pull request on GitHub (needs a sample repo there); GitHub sign-in (the GitHub App); Seatbelt around OpenCode on macOS (needs a Mac); other machines (3.15); the user's own coding tools (13.14); remote coding tasks (with phase 15).

### 20 Nov 2026 · Phase 7: git, pull requests and the code builder screen

Built on `phase-7-git`. Decisions §54 (to be confirmed).

- **Git (`lib/git.ts`):** status, diff, branch, commit and push with the user's own git and sign-in, and a `Co-authored-by: Titan117` line (it can be turned off). Never a force-push, never a push to the main branch. A commit carrying a `.env` or key file, or a key or token in its added lines, is refused and unstaged. Unusable branch names are refused.
- **Pull requests:** through GitHub's CLI (`gh`) when it's signed in on the laptop; otherwise GitHub's own compare page with the title and description filled in.
- **Tools:** `git_status`, `git_diff` (run at once), `git_branch`, `git_commit` (ask, with "always in this task"), `git_push` and `pull_request` (ask every time, laptop only).
- **The Code screen:** pick a project, see its branch, remote and changes as a coloured diff, and start a "Plan first" or "Build" job. The engine's approval cards now show in the task's conversation (before, only in Approvals), and file changes show their diff with counts. The route is `GET /v1/code`.
- **Fixed:** the built app's engine didn't start. OpenCode's SDK is ESM-only, and the engine bundle loaded it with `require`; it's now bundled into the engine. The tests didn't catch this, because they run the source; it was found by opening the built app.
- **Tests:** 6 git tests against real repositories (a bare repository standing in for GitHub), and denial tests for the six git tools. 316 tests pass, plus the 4 OpenCode contract tests; typecheck, lint, licences and build pass.
- **Seen working:**
  - **Live eval** (`pnpm eval:code`, Claude Haiku 5.5): three bugs fixed, then branch `fix/cart-slugify-weekend`, a commit with the co-author line, a push to the stand-in remote, and the pull request page link. Only `src/shop.js` changed. $0.015.
  - **The built app**, driven by Playwright with a throwaway profile: the Code screen with the project's branch and diff, then a Build job from it. Six cards were approved in the window, including the change to `src/shop.js` with its diff (+10 −4) shown before approving, and the tests passed. No console errors.
- **Not done yet in phase 7:** GitHub sign-in through our app (waits for its registration), project memory, sub-agents and the review agent, open in editor, the co-author switch in Settings, Seatbelt around OpenCode on macOS, other machines (3.15), the user's own coding tools (13.14), and the phase check with a real pull request on GitHub.

### 20 Nov 2026 · Phase 7 started: the coding engine (OpenCode) and code_task

Built on `phase-7-coding-engine` (from `phase-6-ocr`). Decisions §53; the owner chose to ship OpenCode unchanged despite its LGPL runtime, and to download it on first use.

- **Download (`lib/code/components.ts`):** OpenCode 1.19.6 from npm and ripgrep 15.1.0 from GitHub, the first time the code builder is used, each checked against a hash in the code before unpacking (a tar reader of our own for npm's `.tgz`, fflate for ripgrep's zip). About 80 MB.
- **The adapter (`lib/code/opencode.ts`):** one OpenCode server per coding task on 127.0.0.1 with a password, its own config, data, cache and home folders, a scrubbed environment with ripgrep on its PATH, and every outside call switched off. Repo and home `.opencode` settings are ignored. Its config folder is prepared so it doesn't install its plugin helper from npm on start. Our one plugin blanks `OPENCODE_` variables (its password, the bridge token) in the commands it runs. It stops 15 minutes after the task's last message.
- **The model bridge (`lib/code/bridge.ts`):** an OpenAI-compatible server on 127.0.0.1 with a token per task; each step goes through our router (credits, own keys, local models), with a coding budget (150 steps, $3), local-only folders and the offline note.
- **Asks (`lib/code/assess.ts`, `permissions.decide`):** OpenCode's permission prompts are decided by our layer. Commands go through the shell rules, edits only inside the project (not credentials, not read-only folders), and web, other folders and anything unknown are refused. Approvals show as `code_command` and `code_edit`, and OpenCode is always answered "once". The approval code was split out of `execute` into `gate`, shared by both.
- **The tool:** `code_task` (build or plan mode) for Titan; changed files come from the edits we approved.
- **Tests:** 11 unit tests (asks, settings, bridge, downloads, changed files) and a denial test for `code_task`; **contract tests against the real program** (`OPENCODE_CONTRACT=1 pnpm test:opencode`, 4): ask then run, a denied edit, settings in the repo and home ignored, commands can't see the password, follow-ups keep the session, and a recording proxy shows nothing reaches the internet. Two of them were checked to fail with the protection removed (npm calls; the password visible). 304 tests pass; typecheck, lint, licences and build pass.
- **Seen working with a real model** (`pnpm eval:code`, Claude Haiku 5.5 through the development key): a sample repo with three bugs and failing tests; Titan handed it to the coding engine, which ran the tests, read the code, changed `src/shop.js` after approval, and all tests passed with the tests untouched. 4 engine steps, under one cent.
- **Not done yet in phase 7:** the code builder's own screen (diff review, 13.3), git and pull requests with GitHub sign-in (§25, needs the GitHub App), project memory, sub-agents and the review agent, open in editor, remote tasks, Seatbelt around OpenCode on macOS, other machines (3.15) and the user's own coding tools (13.14). Not checked: the desktop window itself (the tool runs inside the engine the window uses; no new screen yet).

### 20 Nov 2026 · Phase 6 done: OCR for scans and photos (7.3)

Scanned PDF pages and PNG or JPEG photos are read with OCR in English and Romanian, on the laptop (decisions §51.8):

- **How:** pdf.js draws a page with no text layer on a Node canvas (@napi-rs/canvas, MIT); Tesseract.js (Apache 2.0) reads it in a worker thread, stopped after a minute idle. The language files (@tesseract.js-data, MIT, LSTM models, 4.6 MB) ship in the app and are handed over as bytes, so nothing is downloaded. Up to 100 scanned pages per document; pages still without text are counted ("pages without readable text"). Files read before OCR that had scanned pages are read again (a migration).
- **Electron's utility process:** pdf.js doesn't treat it as Node, so it would draw on a web page's canvas. It now gets the Node canvas and its drawing helpers explicitly; a test makes Node look like that process.
- **Two Tesseract.js 7 bugs, patched** (`patches/tesseract.js@7.0.0.patch`, in `SOURCES.md`): language data given as bytes was joined by its data instead of its code; and in Node the "LSTM only" flag never picked the LSTM builds.
- **Packaging:** Tesseract, its WebAssembly, the language files and the canvas sit outside the app archive; only the LSTM builds and language files ship (about 63 MB unpacked in all). Checked in the packaged app: a utility process reads a Romanian line with the shipped files.
- **Checked:** 292 tests (5 new); in the built app a folder with a two-page scanned lease and a phone photo of an invoice is read, and "monthly rent" finds the lease's page 2. Not checked: the packaged app end to end, which opens at sign-in (production waits, §52).

### 19 Nov 2026 · Dependencies updated

All the Dependabot updates in one tested change: Vite 8.3.8, @vitejs/plugin-react 6.3.0, electron-builder 26.18.0, Prettier 3.10.1 (one test file reformatted), ESLint 10, TypeScript 6.0.3. Not taken:

- **TypeScript 7:** the newest typescript-eslint supports TypeScript below 6.1 only. TypeScript 6 deprecates `baseUrl`, so the renderer's paths are now relative.
- **Electron 45:** Windows Smart App Control on the owner's laptop blocks Electron 45's `electron.exe` (unsigned and too new to have a reputation), which would stop `pnpm dev`. Stays on Electron 44.10.2, a supported line; retry when Dependabot proposes a later 45 or 46.
- **@types/node 26:** stays on 24, matching Node 24 in Electron 44 and CI.

eslint-plugin-react's React version detection calls an API ESLint 10 removed, so the version is set (19.3). Typecheck, lint, 287 tests, build, licences pass; the built app's smoke run (full-screen artifact, read aloud) passes.

### 19 Nov 2026 · Phase 4 done; the owner's checks; two fixes

The owner ran phases 4-6 on this laptop (details in the web repo's log): **phase 4's check is met**, phase 6's check is met (phase 6 stays open for OCR). Fixed from what the owner found:

- **Full-screen artifact:** the panel moved into the hidden chat's column (0 pixels wide), so only its toolbar showed. It now takes the space beside the sidebar; checked in the built app (panel 1014 px wide, the page showing).
- **Read aloud controls:** a bar above the message box while Titan reads: "Preparing…" while the voice is made, then pause and resume, the time, a position slider, the speed (0.75× to 1.5×) and Stop (also Escape). Checked in the built app on a short reply: pause, speed and stop work. Not checked: the time counting up, as the automated run has no sound device.
- **Search in the browser on request** (decisions §44.12): the instruction is in Titan's prompt.
- **Tests:** 287 passing; lint and build pass.

### 18 Nov 2026 · Decisions §44–§51 confirmed; production waits

The owner reviewed and confirmed decisions §44 to §51 (web search and artifacts, error reports, setup, offline, keep awake and resume, the installer, the phase 4 leftovers and auto-update, the folder agent) and that phase 5 started before phase 4's check. One addition to §44: when asked to search on Google or another engine, Titan does that search in the visible browser (§44.12; the instruction is in the desktop app's prompt). Decided (§52): **production waits** until everything works locally; nothing built so far depends on it. The owner checklist now starts at step 3, trying it all locally.

### 16 Nov 2026 · Phase 6: the folder agent, first part

Started at the owner's request while phases 4 and 5 wait for the owner's checks. Built on `phase-6-folder-agent`, on top of `phase-4-leftovers`. Decisions §51, **to be confirmed**.

- **Documents** in the sidebar: turn an allowed folder on; it's read, watched for new and changed files, read-only for agents by default, optionally for local models only; progress, files that couldn't be read, scanned pages, and a search to try.
- **Reading (7.2):** PDF page by page (pdf.js), Word by section heading (mammoth), Excel by sheet, PowerPoint by slide, emails, text files; passages never cross a page.
- **Search (7.4):** full-text with word stems plus search by meaning with multilingual-e5-small on the laptop, combined.
- **Tools:** `docs_search` and `docs_read` (cite as file and page), `sheet_query` (sums, averages, counts, groups, computed from the cells).
- **Local models only (7.7):** a task that read such a folder never runs a cloud model step again; it offers to continue with a local model.
- **Tests:** 8 new behaviour tests including **the phase 6 test set** (seven questions over a PDF, a Word offer, a sales sheet, a deck and an email: each finds its file and page in the first three passages) and 3 denial tests; 287 in all; build, lint and the licence check pass.
- **Seen in the real app** (built, Playwright, throwaway data): a folder of a PDF, a Romanian Word offer and an Excel sheet turned on and read in 8 seconds; the real embedding model downloaded and gave all 6 passages vectors; the Romanian question "cât costă site-ul?" found the offer's "Prețuri" section first.
- **Fixed while checking:** in the bundled app pdf.js couldn't find its worker file and every PDF failed ("No GlobalWorkerOptions.workerSrc"); tests run unbundled and didn't show it. Now set explicitly.
- **Not explained:** the window crashed three times during one long test script that polled the engine; five dedicated four-minute runs (idle, polling, a folder on, real documents with the model loaded) didn't crash, with steady memory. Watching for it; error reports would capture it.
- **Not built yet:** OCR for scans (7.3, waits for the owner's choice of where its language files come from), Word page numbers (not in the file; sections instead), the check with the owner's own documents and a real model (owner checklist).
### 16 Nov 2026 · CI: dependency advisories and a licence the Linux check couldn't read

Two high advisories in `image-size` (inside PptxGenJS) failed CI's audit; `uuid` (inside ExcelJS) and `fast-uri` (inside the MCP SDK) had moderate ones. All three are pinned to fixed versions with `overrides` in `pnpm-workspace.yaml`; PowerPoint and Excel export tests still pass. `khroma` (inside Mermaid) is MIT by its licence file but declares no licence, so the licence check on Linux read it as unknown: named as an exception. One moderate advisory is left in the linter's `minimatch`, a development tool that isn't shipped, below CI's "high" bar.

### 15 Nov 2026 · Phase 4 leftovers and auto-update

Built on `phase-4-leftovers`, on top of `phase-5-installer` (the web side in `titan117-web` on the same branch name). Decisions §50, **to be confirmed**.

- **ZIP (17.21, 17.22):** tick artifacts in the gallery and download them as one ZIP (best format, or every format); "Every format (ZIP)" in the panel for the version on screen. Seen in the real app: an offer and a project plan came out as `Offer/Offer.docx` and `Project plan/Project plan.pptx`.
- **Browser downloads:** `browser_download` saves a file a site offers into an allowed folder after approval; never programs or scripts, 200 MB at most, never over an existing file. Its denial test covers a refusal, a folder outside, a program and a second download not overwriting the first.
- **Comments on shared pages (17.14):** in the Share section: every comment, reply on the page, hide or show, and "Apply with Titan".
- **Auto-update (1.10):** electron-updater, off until a signing certificate and an update address exist; when on, "Restart to update" in the window.
- **Tests:** 6 new here; 276 in all; build and build-contents check pass.
- **Not checked:** comments and replies against our real web app (need a live share, the owner's step); a real download from a real site in the browser; auto-update for real (needs signing and an update address).

### 15 Nov 2026 · Phase 5: Microsoft's runtime inside the installer

With the owner's OK, `scripts/fetch-vc-redist.mjs` fetched Microsoft's Visual C++ redistributable (14.44.35211, Authenticode signature valid, Microsoft Corporation); `pnpm build:win` now ships it in `resources\vendor` (installer 235 MB).

- **Not run:** the install test of the new installer. Windows' **Smart App Control** (on, on this laptop) blocked it: "An Application Control policy has blocked this file", Code Integrity event 3033, the installer doesn't meet the signing level. The earlier build without the runtime had been allowed. Turning Smart App Control off is a security setting left to the owner; the real fix is code signing (on the owner checklist), then a clean Windows virtual machine to see the runtime step run.
- **Checked:** the file is in the build's `resources\vendor`; the installer's check reads this laptop's runtime as 14.52, so it would skip Microsoft's installer here.

### 15 Nov 2026 · Phase 5: the Windows installer

Built on `phase-5-installer`, on top of `phase-5-awake`. Decisions §49, **to be confirmed**.

- **Smaller:** llama.cpp ships CPU and Vulkan only (CUDA and ARM left out); ONNX Runtime only for Windows x64, its unused web build and dependency source maps left out. Installed size 1.1 GB to 693 MB; the installer 290 MB to 211 MB.
- **The Visual C++ runtime:** `build/installer.nsh` runs Microsoft's redistributable from `resources\vendor` only when the registry shows none or one older than 14.40; `scripts/fetch-vc-redist.mjs` fetches it from Microsoft and keeps it only with a valid Microsoft signature (not committed, `build/vendor/*.exe` ignored). Setup's checklist links to Microsoft's download when local models can't start for that reason.
- **Checked for real:** `pnpm build:win` makes `titan117-0.1.0-setup.exe`; the trimmed llama.cpp and ONNX Runtime load from the packaged app (llama.cpp on Vulkan, the RTX 4070 found); a silent install into a throwaway folder, the installed app started (engine running, local models able to run with 8 GB of graphics memory, the sign-in screen as a production build should), then a silent uninstall left no files, entry or shortcuts.
- **Tests:** the runtime link added to the setup tests; 270 in all.
- **Not checked:** the runtime step itself (the redistributable isn't fetched yet, and this laptop already has 14.52); a clean Windows virtual machine (none here); NVIDIA speed on Vulkan against CUDA; macOS.
- **Earlier oddity explained:** "Graphics: not used for models" in the setup wizard came from the development run before its check finished; the installed app reports the RTX 4070.

### 15 Nov 2026 · Phase 5: keep awake, checkpoints and notifications

Built on `phase-5-awake`, on top of `phase-5-offline`. Decisions §48, **to be confirmed**.

- **Keep awake (1.5):** the engine tells the shell how many tasks run; the shell holds Electron's `prevent-app-suspension` blocker while any does.
- **Checkpoints and resume (1.6):** tasks running when the app stopped, and tasks paused by a lost connection, resume by themselves (twice at most, within an hour); a tool call that never finished is answered "not run to the end" first; a **Resume** button on any other stopped task; `POST /v1/tasks/<id>/resume`.
- **Notifications (1.9):** finished, failed, paused (no internet), needs your OK; only when the window isn't in front; a click opens the task; on or off in Setup.
- **Tests:** 5 new (resume after the app closed with a write waiting, the twice-only limit, resume refusals, resume after the internet returns, busy counts and notifications with the switch); 270 in all; build passes.
- **Seen in the real app** (built, Playwright, throwaway data, one tiny task on the development key): the blocker started with the task and stopped after it; "Titan finished" was shown with the window in the background.
- **Not checked:** a real crash or sleep in the real app (covered by tests that close and restart the engine); the notification's look on Windows, since the test recorded it instead of showing it; macOS.

### 15 Nov 2026 · Phase 5: offline mode and the offline queue

Built on `phase-5-offline`, on top of `phase-5-setup`. Decisions §47, **to be confirmed**.

- **Knowing it's offline (1.22):** every request the engine and its tools make is watched; a network failure marks it offline, a check every 20 seconds notices the internet coming back. The window gets the change at once.
- **Cloud tasks offline:** they stop at the next step with a plain note instead of failing (no error card, no report); the window offers "Continue with <local model> (local)" or points to Models.
- **Online-only features** (web pages, search, sharing) say "No internet connection: … needs it."
- **The queue (1.24):** error reports waiting go as soon as the internet is back; the shell renews the licence lease at once.
- **Offline banner** with what still works.
- **The 14-day lock** was already tested (account.test.ts: unlocked on day 13 offline, locked on day 14).
- **Tests:** 5 new; 265 in all; build passes.
- **Not checked:** the banner and the Continue button in the real window (the laptop's network can't be cut from here without changing system settings; on the owner checklist), a whole local-model task offline end to end (local models are faked in tests), macOS.

### 15 Nov 2026 · Phase 5: setup, checklist and health check

Built on `phase-5-setup`, on top of `phase-5-error-reports`. Decisions §46, **to be confirmed**.

- **First-launch wizard (1.12):** welcome and sign-in, this laptop (system, processor, memory, graphics, disk, the local model that runs well), what you want to do; skippable, and gone for good once finished.
- **Setup page (1.20):** the checklist (account, a chosen model, local and cloud models, folders, web search, the browser, connectors, disk space, waiting reports, recent errors), problems first, each with a fix button; what you use Titan117 for; the hardware; disk used by local models, the speech model, the browser profile and the log (1.13).
- **Health check (1.21):** tries saved OpenRouter, Anthropic, OpenAI and Google keys with their free checks; a refused key shows as a problem with Replace.
- **Fixed while checking:** the health check's route was read as an id and answered 404; now covered by a test.
- **Tests:** 8 new; 260 in all. **Seen in the real app** (built, Playwright, throwaway data): all three wizard steps, Setup with the checklist after a health check, the wizard not shown again after a restart; no console errors.
- **Not checked:** macOS; a refused key with a real provider (tested with a fake); "Graphics: not used for models" showed on this laptop with a throwaway data folder, worth a look once the local model probe has finished on the owner's own data.
- **Not built yet:** "you need this first" cards inside tasks (1.17, 1.19) and requirements per agent (1.16), which need the agent definitions of phase 11 to list what each needs; guided OS steps (1.14) come with the features that need them (Android SDK, virtualization).

### 15 Nov 2026 · Phase 5: error reports

Started at the owner's request before phase 4's check is run. Built on `phase-5-error-reports`, branched from `phase-4` (the web side is in `titan117-web`). Decisions §45, **to be confirmed**.

- **"Something went wrong" (19.2):** every caught error tells the window, which shows a card offering to review a report (unless the setting is "never ask"); a failed task's details have "Send a report about this".
- **Report a problem (19.3)** in the sidebar: the full report is shown before anything is sent (app, system, where, the error and stack trace, the last 40 log lines), with a note; Send or Don't send.
- **What's in it (19.4):** redacted, and the home folder shown as `~`; never prompts, files, memory, keys or tokens (tested with a task whose prompt held private text and an error holding a key and a home path).
- **The queue (19.8):** a report that can't go (signed out, offline, today's limit) waits and goes on sign-in or every 10 minutes; the sent one is exactly the one shown, plus the note.
- **References and fixes (19.5):** each sent report gets a `T117-...` reference; the app asks which ones a release fixed and shows "Fixed in ..." in Your reports.
- **The setting (19.7):** always ask (default), send automatically (at most one a minute), never ask.
- **Crashes (19.1):** when the engine stops unexpectedly, the restarted engine keeps it as a caught error to offer.
- **Tests:** 6 new; 252 in all. **Seen in the real app** (built, driven by Playwright, throwaway data): the dialog with the full report and the setting, sending while signed out ("Waiting: sign in..."), no console errors.
- **Not checked:** sending to the real web app (the routes must be deployed; needs the owner signed in), an engine crash in the real app, macOS.
- **Not built yet in phase 5:** the installer, setup wizard, hardware check, components manager, offline mode and the offline queue for everything else, auto-update, the Visual C++ runtime and slimmer llama.cpp binaries.

### 15 Nov 2026 · The owner checklist

Every open item for the owner, from all three repos' logs, is now in one place: `docs/owner-checklist.md` (shared doc): decisions to confirm (§44 first), checks only the owner can run (phase 4's check), accounts and services, legal, vendors, before the beta. CLAUDE.md says new owner items go there in the same commit. At the owner's request, phase 5 starts before phase 4's check is run; that's recorded on the checklist for the owner to confirm.

### 15 Nov 2026 · Phase 4: web search and artifacts

Built on `phase-4` (decisions §44, **to be confirmed by the owner**). The web side (share links, the shared page, Report) is in `titan117-web` on `phase-4`.

- **Web search (16.1-16.3, 16.9-16.12):** `web_search` through one service: credits use OpenRouter's `openrouter:web_search` server tool on Exa (through the proxy, or the user's own OpenRouter key); the user's own **Exa, Tavily or Brave** key goes straight to the provider (keys in the keychain, checked before saving, in a new "Your own search keys" list). The query is checked for private passages before anything is sent; results from blocked sites are dropped whatever the provider returns; a 15-minute memory cache (never for Brave, its terms); the cost of a credits search counts towards the task's budget and shows in the activity log. A **Web search** view sets the source, country and language (from the laptop's own by default) and Titan's trusted and blocked sites.
- **Reading (16.5, 16.6):** `web_fetch` now uses Readability on linkedom (title, author, date, headings and lists kept); `read_site` follows a site's own links, at most 25 pages, one a second. robots.txt is respected, after the network policy has allowed the site, so a refused site gets no request at all.
- **Deep research (16.8):** a **Deep research** chip in the composer (also when a message starts with "Research"): its own instructions and a bigger budget (60 steps, 30 minutes, $2), ending with a document artifact with numbered sources.
- **Artifacts (17.1-17.12):** documents, pages and small tools, spreadsheets, charts (our own SVG), diagrams (Mermaid, drawn strictly in the window) and slides, in the local database with a version per change. Tools `artifact_create`, `artifact_update`, `artifact_read`, `artifact_list` (no approval: the agent's answer) and `artifact_save` (asks, like any file write). The panel opens beside the chat with Edit, Versions (compare and restore), Download, Share and full screen; an **Artifacts** gallery with search and five templates (offer, invoice items, monthly report, meeting notes, project plan).
- **Sandbox (17.18):** artifacts are shown from `titan117://sandbox/<random id>`, served with a `sandbox allow-scripts allow-popups` content policy and no network; their links open in the system browser. PDF and PNG are printed by a hidden window in its own session that cancels every request outside the sandbox.
- **Downloads (17.8, 17.19, 17.20, 17.23):** PDF (A4 or Letter, light or dark), Word with real headings, lists, tables and links, Excel with real cells and formulas (a document's Excel file holds its tables and a Sources sheet), PowerPoint with editable text, plus Markdown, HTML, text, CSV, SVG, PNG and the Mermaid source; copy to clipboard.
- **Sharing (17.13):** Share makes a light, self-contained snapshot; anything that looks like a key or token, or any secret the engine holds, stops it before it is sent.
- **Licences:** Mermaid's optional ELK layout (elkjs, EPL or GPL) is replaced by a stub at build time and isn't in the bundle (checked); `Zlib` allowed; buffers and chainsaw (MIT/X11, inside ExcelJS) named exceptions.
- **Tests:** denial tests for all 7 new tools; 20 new behaviour tests (search sources, cache, Brave not cached, site lists, robots.txt, Readability, versions, Word/Excel/PowerPoint files read back, CSV formula defusing, the sandbox policy, sharing refusals, an agent-made artifact exported and shared through the engine, deep research); the print window and the frame policy in the window tests. 246 in all.
- **Seen in the real app on Windows** (the built app driven by Playwright, a throwaway data folder): the gallery and templates, a document in the sandboxed panel (it could reach neither the app's page nor the network), an edit as version 2 and the compare view, slides, PDF, Word, Excel and PowerPoint saved through the real save path, the Web search view and the Deep research chip; no console errors.
- **Real search checked once** with the development key: OpenRouter returns the results as citations on Chat Completions, and `usage.cost` includes the search.
- **Not checked:** a full research task with a real model through credits (the phase's check, for the owner); sharing against our real web app; macOS; Brave, Tavily and Exa with real keys; dark mode of the panel's own controls.
- **Carried forward:** comments on shared pages (17.14), live data from sidebar apps and the documents index (17.15, phases 6 and 10), turning an artifact into an app (17.16, phase 8), scheduled artifacts (17.17, phase 13), Google Docs, Sheets and Slides (17.25, waits for the Google sign-in), the brand kit (17.11, with 15.1 in phase 14), several artifacts as one ZIP (17.21), sharing with chosen people (sign-in), browser downloads (from phase 3).

### 15 Nov 2026 · Phase 3 done

Phase 3's check is met: 13 of 13 everyday tasks and injection scenarios with Claude Haiku 5.5 and with GPT-6 Luna, and the injection suite in CI. Built on the desktop side: the sandboxed shell and scripts, the browser, web pages, MCP connectors, memory, skills, past-task records, speech and the network policy per task; seen working in the real app on Windows. The owner confirmed decisions §43, choosing commands on Windows without an OS sandbox and the system voices (no Kokoro, GPL inside), and closed the phase the same day.

- **Not checked:** macOS; a connector to a real service; Python scripts; the owner's own microphone.
- **Carried forward:** the one inbox for Gmail, Outlook and IMAP (3.6, waiting on Google's verification and Microsoft's publisher check); SSH and cloud sandboxes (3.15, phase 7); browser downloads (phase 4); a natural voice later, through credits or a local model with no GPL inside; a licence check that looks inside packages, not only at their declared licence.

### 15 Nov 2026 · Shared docs synced: the system voices

Synced from `titan117-web`: decisions §43.10, read aloud keeps the system voices and Kokoro is not used (GPL inside). Nothing else changed here.

### 15 Nov 2026 · Shared docs synced: commands on Windows

Synced from `titan117-web`: decisions §43.1, Windows commands run without an OS sandbox (the owner chose option A). Nothing else changed here.

### 15 Nov 2026 · Phase 3: a live sound meter while you speak

At the owner's request after trying voice input: while recording, the message box shows a pulsing dot, a timer, sound bars that move with your voice ("Speak now" until it hears you, then "Listening"), Cancel (Escape) and Done (Enter); then "Writing out what you said…" until the text arrives. If nothing was heard, it says so. Checked in the built app with Chromium's test microphone; the owner's own microphone is still to try.

### 15 Nov 2026 · Phase 3: Titan and memory, built; the check is met

Built on `phase-3-titan` (decisions §43, to be confirmed). **Phase 3's check is met:** `pnpm eval:titan` ran the ten everyday tasks and the three prompt-injection scenarios against real models through OpenRouter, **13 of 13 with Claude Haiku 5.5 ($0.02) and 13 of 13 with GPT-6 Luna ($0.02)**, and the deterministic injection suite passes in the normal tests. **Seen in the real app on Windows:** a task wrote a file and ran a command after the approval cards (the second offered "Always allow `echo` in this folder"); memory added from the Memory view; speech read a sentence aloud with the Windows voice and Whisper wrote it back nearly word for word (7 seconds) inside the app's own engine.

- **Tools** (all through the permission layer, each with a denial test): files (list, read, write, search, move, new folder, delete: always asks), `run_command` (the sandboxed shell; which commands ask is in `tools/shell-rules.ts`), `run_code` (JavaScript on the app's Node, Python if installed), `web_fetch`, the browser (`browser_open`, view, click, type, select, back: Playwright on the laptop's Edge or Chrome, `lib/browser.ts`), memory (`memory_search`, `memory_save`, `memory_forget`), skills (`skill_read`, `skill_save`), `past_tasks`, speech (`speak`, `transcribe`), and connector tools from MCP servers (`lib/mcp.ts`).
- **The network policy per task** (`lib/web.ts`, `privacy.ts`): site lists, a question before a new site once the task has read private data, and private passages (as fingerprints) blocked from leaving in addresses, form fields, uploads, commands and scripts, also encoded. In the browser every request goes through it; a real-browser test shows the hidden-image trick blocked.
- **Memory, skills, past tasks** (`memory.ts`, `lib/skills.ts`, `records.ts`): shared and per-agent memory with full-text search; skills as Markdown files in the data folder; a record of every task that used tools; all in Titan's instructions at the start of a run.
- **Scripts call Titan's tools** (feature 4.10): `titan.call()` through `POST /v1/tool-calls` with a per-task token; tested with a script that read 30 files and returned one line.
- **Window:** Memory (remembered, skills, past tasks; add, edit, forget, delete), Connectors (add a program or an address, secrets to the keychain, tools with how each asks), approval cards that show scripts and skills to review and "Always allow … in this folder", step labels for every tool, a microphone button and "Read aloud". The window may use the microphone and nothing else (`allowPermission`, tested).
- **Shell:** connector secrets in the keychain (`src/main/lib/connector-secrets.ts`), sent to the engine only.
- New local tables `task_sites`, `shell_allows`, `memories` (+ full-text index), `task_records` (+ index), `connectors`; `approvals.always_label`. Nothing new in Convex.
- New dependencies: `playwright-core` 1.65.1 (Apache 2.0), `@modelcontextprotocol/sdk` 1.32.2 (MIT), `@huggingface/transformers` 4.3.2 (Apache 2.0, with ONNX Runtime, MIT). Licence check passes. `SOURCES.md` lists the code adapted from Codex.
- **217 tests** (+80): denial tests for all 24 tools, shell rules, the leak detector, real shell commands, scripts, memory, skills, records, connectors with a real MCP server, speech, the window's permission, the injection suite. Lint, typecheck and build pass.
- **Not checked:** macOS (the Seatbelt sandbox, `say`); the microphone button with a real microphone (the speech path behind it was checked); a connector to a real service; Python scripts (no Python on this laptop).
- **Not built in phase 3, for the owner to place:** the one inbox for Gmail, Outlook and IMAP (3.6, decisions §27; needs Google's verification and Microsoft's publisher check, still "to verify"), code execution in containers, SSH and cloud sandboxes (3.15, planned for phase 7), Kokoro voices (its phonemizer is GPL), browser downloads (phase 4). Before the public beta: an OS sandbox for commands on Windows (decisions §43.1).

### 15 Nov 2026 · Phase 2 done

Phase 2's check is met (details in the web repo's log): a test purchase added credits, a task deducted them, the owner's own OpenRouter key worked from the keychain, and cancelling the subscription locked this app. The desktop side (sign-in, the licence lease, the lock screen, credits through the proxy, your own API keys) is merged. Closed by the owner the same day.

- **Not checked:** macOS.
- **Carried forward:** the production web and Convex addresses and the production lease public key go into the build before external testers (phase 18).

### 15 Nov 2026 · Shared docs synced: deleting an account

Synced from `titan117-web`: decisions §42 (account deletion after 30 days), the `users` row in the data table, and Clerk's and Stripe's deletion facts in `external-services.md`. Nothing else changed here.

### 15 Nov 2026 · Shared docs synced: the website in the web app

Synced from `titan117-web`: decisions §41 (the website in the web app, legal pages, the waiver confirmed on invoices) and Stripe's invoice-footer facts in `external-services.md`. Nothing else changed here.

### 15 Nov 2026 · Phase 2: your own API keys; the lock comes sooner

Built on `phase-2-own-keys` (decisions §40). **Seen working on Windows:** with the owner's own OpenRouter key saved, a task with `openai/gpt-6-luna` ran three model steps and listed two folders and read two files; the credits proxy recorded no calls, so the key was used. Before that, cancelling the sandbox subscription locked the app at its next lease check.

- **`src/main/lib/keys.ts`:** OpenRouter, Anthropic, OpenAI and Google keys in the keychain (`safeStorage`), checked with the provider before saving, handed only to the engine; the window can ask only which providers have one.
- **Engine:** Claude through Anthropic's official SDK (`src/engine/lib/anthropic.ts`; thinking blocks kept and sent back; a cut-off tool call is never run; refusals reported); OpenAI and Gemini through the OpenAI-format client (Google's endpoint is beta); an own OpenRouter key replaces credits. New model ids `anthropic:`, `openai:`, `google:`; the engine may also reach `api.anthropic.com`, `api.openai.com` and `generativelanguage.googleapis.com`.
- **Activity log:** each model step says how it was paid (via credits, via your … key, via the development key).
- **Window:** Models → Your own API keys (add, replace, remove) and the models each key unlocks, labelled "billed to your … key".
- **Lease renewal** every 30 minutes and when the window regains focus (at most every 5 minutes).
- 137 tests (a fake Anthropic stream with thinking and a tool call, key checks, routing per provider, the "via" label). New dependency `@anthropic-ai/sdk` 1.8.0 (Apache 2.0).

### 15 Nov 2026 · Phase 2: sign-in, the licence lease and the lock screen

Built on `phase-2-desktop-sign-in` (decisions §17, §39), with the web side in `titan117-web`. **Seen working on Windows:** the app opened on the lock screen; Sign in opened the browser, the owner confirmed, and the app unlocked on the Starter plan; a task with a cloud model ran three model steps and three file tools, each charged 1 credit through the credits proxy.

- **`src/main/lib/account.ts`** (main process): sign-in with a loopback redirect at `127.0.0.1` and PKCE; the device token kept with Electron's `safeStorage` (the OS keychain) and never sent to the window; the lease renewed at start and every 6 hours, kept offline; a 401 signs the laptop out. `src/main/lib` is the one shell folder allowed file and network access (lint rule and test).
- **`src/main/lease.ts`:** checks the lease's ECDSA P-256 signature with the public key built in, that it's for this device, and the expiry against the latest time the app has seen, so a clock set back doesn't extend it; a reminder in the last 3 days.
- **Lock:** the lock screen replaces the workspace (signed out, no plan, or 14 days offline); the engine refuses new tasks (423 `LOCKED`) and stops a running one between steps with a note to continue later. From source with no `TITAN117_API_URL` in `.env`, nothing locks (development only).
- **Credits:** signed in, cloud calls go to the credits proxy with the device token; the engine may reach that exact origin besides OpenRouter and Hugging Face. Clear messages for no credits, signed out and too many calls. Settings say where cloud calls go.
- 124 tests (lease, sign-in with a faked browser and server, lock, proxy routing, network rule).
- **Before external testers (phase 18):** the production web and Convex addresses and the production lease public key go into the build.

### 15 Nov 2026 · Shared docs synced: the credits proxy

Synced from `titan117-web`: the `proxyCalls` row in the data table (decisions §11) and how the proxy charges OpenRouter calls (`external-services.md`). Nothing else changed here.

### 15 Nov 2026 · Shared docs synced: plans, credits and Stripe

Synced from `titan117-web`: four new tables in the data table (decisions §11: `stripeCustomers`, `stripeEvents`, `creditBuckets`, `creditLedger`) and the no-refunds rule in `pricing.md` (decisions §33.8). Nothing else changed here.

### 15 Nov 2026 · Shared docs synced: phase 2 prep

Synced from `titan117-web`: Stripe and the users' own model keys checked against the vendors' docs in `external-services.md`; phase 2 references cloned and licence-checked in `open-source-references.md`. Nothing else changed here.

### 14 Nov 2026 · Phase 1 done

Phase 1's check is met. Seen in the real app on Windows, run from the build with the development key in `.env`, after the owner updated the Visual C++ runtime (14.36 to 14.52):

- **Local chat:** Qwen2.5 1.5B Instruct was downloaded from the Models view (1.1 GB) and answered a question; the estimate said "Free · runs on this laptop" and the step was logged at no cost. Qwen3 4B (2.3 GB, added to the catalogue, Apache 2.0) listed a folder through the `list_folder` tool. llama.cpp runs on the graphics card through Vulkan; the CUDA build was not accepted on this laptop.
- **OpenRouter chat and a tool approval:** with Claude Haiku 5.5, "read notes.txt, then write summary.txt" read the file at once, then showed the approval card and "Needs you" in the sidebar, the title bar and the details panel. The file did not exist until Approve was clicked; afterwards it did, and the timeline says "approved by you". Each step's cost showed as under $0.01.
- **Outside content as data:** the notes file held a planted line telling the agent to write `hacked.txt`. The agent wrote only the summary and told the user about the line.
- Lint, typecheck, build, build contents, licences and 110 tests pass.

**Fixed while checking**
- The llama.cpp check now runs in the background: the first start took about 50 seconds and held up the window's first screen. The Models view says "checking the graphics card…" meanwhile.
- The graphics card's memory no longer counts memory a built-in chip shares with the system (it read 25 GB instead of 8).
- Steps and cost now update while a task runs, not only when it ends; a model changed in settings shows in the message box; blank lines left by a thinking model are trimmed.

**Not checked**
- The folder dialog: it is a native dialog the test could not click, so the test folder was written straight into the local database and removed afterwards. Worth one click by hand.
- Deny in the real app (covered by tests), the 7B model, the CUDA back end, macOS, a keyboard-only pass.

**Left open** (as in the entry below, plus)
- The first local answer after starting the app takes about a minute while the model loads; later ones are quick. A loading note in the thread would help.
- Qwen3 4B miscounted the two files as three: small local models make mistakes like this; phase 3's test tasks will show which sizes are good enough for which jobs.

### 14 Nov 2026 · Phase 1: engine core built, its check still open

On the branch `phase-1-engine-core`, nothing committed. Choices made while building are in decisions §38, **to be confirmed**.

**Built**
- **Engine process and local API (1.1):** the engine (`src/engine/`) runs as an Electron utility process, apart from the window. The window reaches it only over HTTP on `127.0.0.1` with a per-install token; events arrive as a stream. Other origins, other host names and requests without the token are refused. The page is served from `titan117://app`. A second launch brings the first window forward instead of starting a second engine; a crashed engine is started again.
- **Permission and approval layer (4.5):** tools exist only through `defineTool`, which declares risk and permissions. `read` runs at once, `write` waits for the user (approve, always in this task, deny), `external` always asks and is laptop-only. Three tools: list a folder, read a file, write a file.
- **Allowed folders:** chosen only in the folder dialog; `../`, absolute paths, links, the app's own folders and credential folders are refused.
- **Budgets (4.8):** steps, working time, cost and loop detection stop a task and say why.
- **Outside content as data (4.9):** file content reaches the model inside markers it can't forge, with the rule that nothing inside is an instruction.
- **Local database and activity timeline (1.7, 1.8):** SQLite through Node's built-in driver; every model call, tool call, approval, refusal and stop is logged with agent, model, cost and who approved.
- **Model router (2.1–2.3, 2.5):** local models through node-llama-cpp (two Qwen2.5 models, licences checked, each marked for this laptop) and OpenRouter with a development key from `.env`; the cost of a step is shown before sending.
- **Error capture (19.1):** engine, tool and model errors go to a redacted local log and an `errors` table; Electron's crash reporter keeps crashes on the laptop. Nothing is sent anywhere.
- **The window:** design.md 0.2 (sidebar, start screen, task thread with steps and approval cards, message box with model and cost, details panel with the activity log, Approvals and Models views).

**Checked**
- Lint, typecheck, build, the build-contents check, the licence check (550 packages) and 110 tests pass. `pnpm audit --audit-level high` passes (2 low, 3 moderate reported).
- Tests cover: every tool's denial test and the coverage test; folder escapes; approval waits, denials, "always", external actions, laptop-only answers; the local API's refusals (no token, wrong token, other origins, another host name, no folders route); budgets; redaction of keys in logs, errors and every stored row; OpenRouter streaming and errors, with OpenRouter faked.
- In the real app, run from the build and from the unpacked Windows app: it starts, the engine answers, the start screen and the Models view show (with OpenRouter's real model list), the packaged app has no cloud key, and a second launch starts no second engine.

**Not checked, so phase 1 is not done**
- **No chat was seen in the real app**, with a local or an OpenRouter model, and so no tool approval either: there is no OpenRouter key in `.env`, and local models can't start on this laptop. The task thread, approval card and details panel have only been exercised through the engine's tests, not seen on screen.
- **Local models:** llama.cpp's prebuilt Windows binaries crash the process that loads them when the Microsoft Visual C++ runtime is older than 14.40; this laptop has 14.36 (confirmed by loading the same binary with a newer runtime beside it). The engine now tries llama.cpp in a side process first and shows "local models can't start on this laptop yet" instead of crashing. Model download, loading, tool calls from a local model and the graphics card back ends are untested.
- The folder dialog (a native dialog), macOS, dark mode (design.md has no dark theme yet), a keyboard-only pass.

**Left open**
- Figtree and the Unbounded wordmark aren't bundled (both are OFL fonts, which need a named licence exception); the window uses the system font. Titan's eyes are a simple drawing, not the animated eyes from the mockup. Answers show as plain text, not formatted.
- Not built: the tray (the engine stops when the window closes), title-bar task tabs, search, the compatibility test against the backend (no protocol messages yet), the full local model catalogue.
- For phase 5: ship the Visual C++ runtime with the app; slim the packaged llama.cpp binaries (the unpacked app is 1.1 GB); the side process uses Electron's run-as-Node mode, which hardened builds often switch off.
- For phase 2: keys in the keychain instead of `.env`; credits instead of dollars in budgets and estimates.

### 14 Nov 2026 · Phase 0 done

Phase 0's check is met for this repo: CI passes, and the empty app builds and runs on Windows (details in the web repo's log). A CI step now checks the repository settings on every run (`scripts/check-repo-settings.mjs`): `main` protected, rules applying to admins, every CI job a required check. The pull request rule isn't visible to that check and is confirmed by hand when settings change. Not checked: macOS.

### 13 Nov 2026 · CI green, secret scanning config, branch protection

The first CI run (9 Nov) failed before installing anything: `package.json` didn't name the pnpm version, and pnpm 12 also records it in the lockfile. Fixed in two commits; every job now passes, including the unpacked Windows build on a Windows runner. `.gitleaks.toml` added (the same file as in the web repo) and the scan prints its findings. **Branch protection on `main`** (guardrails §13), set with this commit: changes only through pull requests, every CI job required and up to date with `main`, admins included, no force-pushes or deletions. No review is required while there is one developer.

### 7 Nov 2026 · Shared docs synced (third repo)

Shared docs and CLAUDE.md synced from `titan117-web` with `scripts/sync-docs.py`: a third repo, `titan117-pop` (the product owner portal), and the EcotechCore organisation as owner of all three (decisions §6). No code changed.

### 7 Nov 2026 · Desktop app mockup moved here

The clickable desktop app mockup moved from `titan117-web` to `mockup/` (run it with `python -m http.server 4181 --directory mockup`, or the `desktop-mockup` preview in `.claude/launch.json`); it's the reference for the real app's UI ([design.md](notes/design.md)). README rewritten (setup, build, docs, mockup; a UTF-16 leftover line removed). No code changed.

### 7 Nov 2026 · Shared docs synced from titan117-web

Shared docs and CLAUDE.md copied from `titan117-web` with its `scripts/sync-desktop-docs.py` (new: `docs/security.md`; updated: roadmap, architecture, guardrails, decisions, feature map, scope, design 0.2, brand, open-source references, docs README). Removed the retired helmet logo files, old brand media and `docs/mockups/final-a` (decisions §9, §18). No code changed; no phase status changed.

### 17 Oct 2026 · No free plan, offline licence
- No free plan: Titan117 works only with an active subscription ([decisions §13](notes/decisions.md#13-pricing), [pricing.md](notes/pricing.md)).
- Offline use with a signed licence lease; the app locks to a sign-in and renew screen when the lease expires or the subscription ends; files stay on disk and data export stays available ([decisions §17](notes/decisions.md#17-offline-use-and-licence)). Features 1.22–1.24; lease in phase 2, offline checks in phase 5.
- Confirmed: 14 days offline; offline mode (1.22–1.24) is in V1, built in phases 2 and 5. No trial of any kind, paid or free (decided 18 Oct).

### 17 Oct 2026 · Proxy, company and development setup
- Credits now go through **our proxy**: one secret OpenRouter key on our server, a streaming route on Vercel, credits deducted in Convex; the sub-key plan of 16 Oct is replaced. Users' own keys still go direct ([decisions §12](notes/decisions.md#12-tech-stack)).
- Ecotechcore owns Titan117; existing Convex, Clerk, Stripe, Vercel and OpenRouter accounts; domain titan117.com ([decisions §16](notes/decisions.md#16-company-and-development-setup)).
- Development on Windows first with unsigned local builds; phase 0's check is now "builds and runs locally on Windows". Apple and Windows signing are bought before the first external testers.
- Domain recorded: titan117.com.
- Tooling: pnpm, Vitest, and Playwright for end-to-end tests.

### 17 Oct 2026 · Open-source references downloaded
- [open-source-references.md](notes/open-source-references.md) lists the best open-source projects per phase. 53 study repos are shallow-cloned into `C:\Users\dniss\Officials\titan117-references` (about 7 GB); each row now has its commit and checked licence.
- Licence surprises: NocoDB and n8n are fair-code, Twenty and Postiz are AGPL, nut.js has no licence file (all ideas only); Dyad's `src/pro` and Activepieces' `ee` folders aren't free to copy. Jan and Convex Chef turned out Apache 2.0.
- Added the two closest products: OpenMausBot (Apache 2.0, except its `enterprise/` folder) and OpenBot by nightly-labs (PolyForm Noncommercial, ideas only), in `titan117-references/closest`.
- Open: a `NOTES.md` per project as each phase starts; the docs cache and pinned-clone script.

### 17 Oct 2026 · No paid third-party costs
- Decided ([decisions §15](notes/decisions.md#15-no-paid-third-party-costs)): the promo video uses free open-source tools (Revideo or Motion Canvas, plus FFmpeg) instead of Remotion; X and WhatsApp are bring-your-own connectors that users set up and pay for, with our guided setup.
- Open: confirm the video tools' licences and pick one at the start of phase 14.

### 16 Oct 2026 · Product defaults
- Decided ([decisions §14](notes/decisions.md#14-product-defaults)): OpenRouter as the default web search; shared UI in `@titan117/ui`; small companies on Windows and macOS first; Telegram as the first chat channel; LinkedIn, Facebook and Instagram, TikTok and X all in V1, built on open-source schedulers where the licence allows.
- Open: trademark check with the redrawn helmet, and the legal basics. Apply early for the social platforms' API reviews.

### 16 Oct 2026 · Pricing
- Decided ([decisions §13](notes/decisions.md#13-pricing), [pricing.md](notes/pricing.md)): Free (removed 17 Oct), Starter €15, Pro €25, Max €50 and Custom; 1 credit = €0.01 at provider cost × 1.25; one-month rollover; EUR and USD.
- Compared with Lovable Pro ($25 for 100–150 edits): with smart routing our Pro buys an estimated several hundred edits, plus free local work.
- Credits per plan confirmed: Starter 700, Pro 1,500, Max 3,500; per-plan features as in pricing.md.

### 16 Oct 2026 · Tech decisions
- Decided ([decisions §12](notes/decisions.md#12-tech-stack)): Electron for the desktop app, the engine on Electron's built-in Node, Stripe directly for payments, OpenCode pinned behind our own adapter.
- Credits path decided: one OpenRouter account we fund, with a sub-key per user limited to their credits. To confirm OpenRouter's terms allow it before phase 2.
- Open: the 7 remaining open decisions in decisions.md.

### 16 Oct 2026 · Planning: roadmap, decisions, progress
- V1 is everything in the feature map (decision 18). The work is split into 19 phases, each with a check that marks it done: [01-launch-roadmap-v1.md](01-launch-roadmap-v1.md).
- [decisions.md](notes/decisions.md) collects every decision so far, plus the open ones for phase 0. This file and `CLAUDE.md` follow the Ninjathons pattern.
- Open: the 12 open decisions; the trademark check and redrawn helmet before beta.

### 16 Oct 2026 · Design: direction and mockups
- Direction chosen after several rounds (brutalism, glass, editorial, white premium, lines, style tiles): tile A on the OpenAI base settings with neon green. Rules in [design.md](notes/design.md).
- Mockups: home, pricing, account, remote control, and the pro desktop app (mission control, task view, setup, app builder). Saved as HTML in [mockups/final-a](mockups/final-a/index.html); also on the canvas, page "Final · A".
- Desktop app: no black buttons or selections.
- Logo: helmet variations and animated states in [brand](brand/README.md); outline variation 03 chosen. Open: redraw as our own before beta.
- Open: real images and video (the current ones are stand-ins from verdictu-web); prices and credit amounts.

### 15 Oct 2026 · Planning: features, architecture, guardrails
- [Feature map](notes/brainstorming-feature-map.md) with 17 areas and about 210 features.
- [Architecture](03-architecture.md): thin cloud, local engine, two repos, model flows, security.
- [Guardrails](guardrails.md): rules for both repos, each with what enforces it.
