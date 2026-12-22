# design.md · Titan117 design system (desktop app)

Version 0.4 · 19 Dec 2026 (replaces 0.3 of 27 Nov 2026; decisions §67, §94–§98)

The desktop app's design rules. Layout v2 was worked out in the clickable mockup `titan117-desktop/mockup/layout-v2/index.html` with the **Azure** accent, the owner's choice of several. Its layout and neutral palette take their direction from the layout of Google's Antigravity app, as **our own version**: no Antigravity logo, icons or exact visual details. The mockup is a direction, not a pixel spec. The website keeps its own system in [`homepage-grid/design.md`](../../homepage-grid/design.md); the website and the logo keep tomato.

**What changed from 0.3 (19 Dec 2026, decisions §94–§98):**
- **A dark theme**, with Light, Dark and System (the default) in Settings → Appearance. Every colour is a token with a light and a dark value (§2.5); the window's own buttons follow it.
- **The gradient passes WCAG AA:** `#2a6fe8 → #1f6ae0 → #0b78bf`, white text at least 4.6:1 on every stop, with `#1f6ae0` as the solid fallback (§2.2). It replaces tomato wherever tomato still marked an action or a state: the calendar's tasks and today, the computer-use companion and the screen overlay. Titan's own face and dot stay tomato.
- **Lucide icons** (ISC) everywhere in the app (§6).
- **The window:** the chat and the right panel are rounded on all four corners (14px) with an 8px margin; the right panel is 360px (320px under 1180px).
- **The composer:** the box keeps what you do with a message (+, the context meter, the microphone, Send); the chat's settings (agent or the chat's avatar, model, free or with AI, the estimate, the ask level) move to a quiet row under it.
- **Answers render Markdown** (headings, lists, tables, code, quotes, https links), and the activity log is a themed timeline instead of the black box.
- **Avatars:** the user can build faces for chats (§7).

**What changed from 0.2:** the window is grey with the chat and the right panel as two white rounded sheets; the sidebar is short (folders with their tasks nested, everything settings-like under Customize); the steps fold into one line; the message box floats. **Tomato is no longer the action colour in the app:** actions use the Azure gradient with white text, and Send is that gradient (0.2's rule "tomato for actions" and the tomato send button are replaced; "no black buttons" still holds). Titan's own colour stays tomato.

> **Layout v3 proposed, 16 Dec 2026 (decisions §86, to be confirmed).** When confirmed it replaces §5 below and parts of §1, §4 and §6: an icon column (Chats, Automations, Recordings, Apps, Library, pinned apps, More; Marketplace, credits, Help, Settings and the account at the bottom), a list panel and a white sheet on a `#efeff2` frame; faint see-through lines (`rgba(20,20,24,.06–.08)`) instead of `--line`; cards 14px with no shadow at rest; one size scale (12, 13, 14, 18, 24); Settings as a full screen with groups and search; Customize leaves the column. Figtree, the Azure gradient for actions, Titan tomato and §84's motion stay. Mockups: `titan117-web/mockups/layout-v3/`. Until it's confirmed and built, the rules below describe the app as it is.

---

## 1. Principles

1. **Quiet confidence.** Greys do the work. The interface doesn't shout.
2. **Ink is for reading.** Text and done marks. Never a button, never a selection. (The activity log is no longer black: §6.)
3. **The gradient is for acting.** Approve, Send, the update pill, counts that need you, the running step. Everything else stays neutral.
4. **Agents have faces.** Each agent keeps its own colour for its eyes and dot (Titan tomato); at rest the eyes are grey.
5. **Sheets on grey.** The window is grey; the chat and the right panel are white sheets rounded 14px on all four corners, 8px apart and 8px from the window's edge. Shadows only on floating things: the message box, menus, Ctrl K.
6. **Readable first.** Text on white is at least 4.5:1; state always has a label or icon as well as a colour.

---

## 2. Colour

### 2.1 Neutrals

| Token | Value | Use |
|---|---|---|
| `--ink` | `#1f1f1f` | Body text, headings, done marks, progress bars (16.5:1 on white) |
| `--soft` | `#3c4043` | Secondary text in rows and steps (10.5:1) |
| `--muted` | `#5f6368` | Captions, icons at rest, the "worked for" line (6.1:1) |
| `--faint` | `#6c7277` | Hints, placeholders, section labels, ages (4.9:1 on white, 4.6:1 on `--side`). The agreed `#80868b` reads 3.7:1, so the app uses the nearest grey that passes |
| `--line` | `#e3e3e3` | Every hairline and outline |
| `--side` | `#f7f7f7` | The window, the sidebar, your message bubbles |
| `--hover` | `#ebebeb` | Hover on rows and icon buttons, empty meters |
| `--sel` | `#e9e9e9` | The selected row and tab |
| `--panel` | `#fafafa` | The right panel's Task tab |
| `--white` | `#ffffff` | The chat and right sheets, cards, the message box |
| Activity log | the sheet's colours | ~~The one black surface~~ A themed timeline since 0.4 (§6) |

### 2.2 Accent: Azure

| Token | Value | Use |
|---|---|---|
| `--grad` | `linear-gradient(135deg, #2a6fe8 0%, #1f6ae0 50%, #0b78bf 100%)` | Fills with white text: Approve, Send, Share, the update pill, counts, Needs you, the running status; the running step's dot |
| `--grad-solid` | `#1f6ae0` | The solid fallback: thin lines, rings, small dots, the context meter, the calendar's tasks and today, and any surface that can't paint a gradient (5.0:1 under white) |
| `--grad-text` | the gradient on light; `#8cb8ff → #5b9dff → #5fc8f5` on dark | Gradient-coloured words ("Titan is working · step 2"): at least 4.6:1 on white, 6:1 on the dark sheet |
| `--accent` | `#2f7cf6` | Focus ring, checkboxes and switches (never text: 3.9:1) |
| `--accent-deep` | `#1a5fd0` | Links and blue text on white (5.9:1) |
| `--tint` | `#f1f7ff` | Approval cards, chosen chips |
| `--tint-line` | `#d2e4ff` | Outline of tinted cards |

**White text on the gradient passes WCAG AA** (decisions §94, the owner's request of 19 Dec 2026): every stop is at least 4.6:1. This replaces the lighter Azure (`#5b9dff → #3a86ff → #2fb4f0`, 2.4–3.5:1) kept on 27 Nov 2026. Where tomato marked an action or a state (the calendar, the companion and the overlay), the gradient or its solid does now; Titan's own face and dot keep tomato as its identity.

Red stays red: errors `#e24b4a` (text `#b42318`), the recording dot, removed lines in a diff, setup problems.

### 2.3 Agent colours

Only for an agent's own eyes, its dot and its icon, never for text, actions or large areas.

| Agent | Colour | Agent | Colour |
|---|---|---|---|
| Titan | `#ff6347` | Code builder | `#0db5ed` |
| Folder agent | `#2f6fed` | QA and tests | `#2a9a30` |
| Recorder | `#14a37f` | Marketing | `#ec4899` |
| Web watcher | `#8b5cf6` | SEO agent | `#7c3aed` |
| App builder | `#f6a825` | Promo video | `#e24b4a` |

### 2.4 Status

| State | Shown as |
|---|---|
| Idle | Grey eyes, no label; the task's age in the sidebar |
| Working | Eyes in the agent's colour, "thinking"; a gradient dot on the task's row; "Titan is working · step 3" in gradient text |
| Needs you | Eyes in the agent's colour, "notify"; a gradient dot on the task's row; the approvals count on the toolbar |
| Done | Black check marks; a green pill `#e3f3e4` / `#1c6b21` in the Task tab |
| Error | `#e24b4a` dot (text `#b42318`) |
| Waiting | Amber pill `#fdf0d9` / `#8a5300` |

### 2.5 Dark theme

Settings → Appearance: **Light, Dark or System** (the default, which follows the computer). It is applied before the first paint, stored on this computer only, and the window's own buttons follow it. Every colour above is a token; the dark values:

| Token | Dark | Token | Dark |
|---|---|---|---|
| `--frame` (window) | `#0f0f12` | `--ink` | `#ececef` |
| `--white` (sheets, cards) | `#1b1b1f` | `--soft` | `#cfcfd4` |
| `--side` | `#232328` | `--muted` | `#a8a8b0` |
| `--hover` / `--sel` | `#2b2b31` / `#303037` | `--faint` | `#8d8d96` |
| `--line` | white at 10% | `--accent` / `--accent-deep` | `#5b9dff` / `#8cb8ff` |
| `--tint` / `--tint-line` | `#16233a` / `#284673` | errors (`--bad-ink`) | `#ff9d92` |

See-through lines and fills use `rgb(var(--ink-rgb) / a)`, so they flip with the theme. Tooltips and small solid badges use `--tip-bg` / `--tip-ink`, dark in both themes. Titan's mark at rest is the page's ink (dark on light, light on dark).

---

## 3. Typography

**Figtree** (400, 500, 600) for everything; **Unbounded 600** for the TITAN117 wordmark only (website); `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` for costs, file names, shortcuts and the activity log.

| Role | Size / line height | Weight |
|---|---|---|
| Start screen heading | 22px / 1.3 | 600, -0.02em |
| View title | 15px / 1.4 | 600, -0.01em |
| The answer | 13.5px / 1.6 | 400 |
| Body, steps, rows | 13px / 1.5 | 400 (500 for the selected row, the running step) |
| Breadcrumb | 13.5px | 400, the task title 500 |
| Captions, labels, ages | 12px | 400, `--faint` (labels are sentence case now, not uppercase) |
| Mono details | 10.5–12px | 400 |

---

## 4. Spacing, radius, elevation

- **Spacing:** 4px steps inside controls, 8px grid for layout (8, 12, 16, 24, 40). The two sheets are 8px apart.
- **Radius:** 7–9px on rows, buttons, chips and tabs; 12px on the sheets' top corners, cards and approvals; 16px on the message box and bubbles; 50% on dots, Send and avatars.
- **Elevation:** none for surfaces. The message box `0 8px 28px rgba(24,24,27,.08)`; menus and Ctrl K `0 18px 40px -18px rgba(0,0,0,.35)`.
- **Borders:** 1px `--line`.

---

## 5. Layout

The window is `--side` grey: a **toolbar** 44px across the top, then a grid of **sidebar** 252px, the **chat sheet**, and the **right sheet** 360px (320px below 1180px wide) with an 8px gap and an 8px margin at the window's right and bottom edges. The minimum window is 900 × 600; the usual sizes are 1280 × 800 (the default), 1440 × 900 and 1000 × 700.

### Toolbar
Titan's eyes (ink at rest; tomato while something works or waits), the sidebar toggle (Ctrl B), Back and Forward (Alt ← / →), search (Ctrl K); then the breadcrumb "folder / **task title**" (or the screen's name); on the right the update pill ("Restart to update →", gradient), approvals with a gradient count, and the right-panel toggle (Ctrl .).

### Sidebar (top to bottom)
1. **New task**: white, outlined with a hairline, `Ctrl N`. Not a filled button.
2. **Automations, Apps** (the user's sidebar apps nested under it), **Agents, Customize** ("memory, keys…").
3. **Folders**: each allowed folder (+ to allow one, × on hover to stop allowing it) with the tasks that worked in it nested below, each with its age on the right, or a dot when it works, needs you or failed.
4. **Tasks**: tasks that haven't worked in a folder.
5. **Foot:** Settings (account, engine and version, report a problem).

**Customize** gathers Memory, Connectors, Add-ons, Models, Keys, Web search, Remote control, Setup and Compare as cards, then "More screens": Approvals, Code, Documents, Artifacts and Marketing. **Ctrl K** searches tasks, screens, agents and folders.

### Chat sheet
The conversation in a centred column of 760px. The message box floats over the bottom of the sheet; the chat scrolls under it.

### Split view (decisions §109, batch 6)
The chat sheet holds **one to four chats side by side**. One chat is the sheet as it always was: no header, nothing new on screen.

- **Arrangement:** two and three chats stand as columns; four stand two by two. Each pane scrolls by itself; its conversation stays a centred column of at most 760px.
- **Opening one beside:** drag a chat from the list into the sheet, or Ctrl-click it. While it is dragged over a pane, that pane shows a dashed Azure outline (1.5px, 12px radius, a 6% Azure wash) with "Open beside this chat"; with four shown already it says "Show it here instead" and the chat takes that pane's place. A part handed to another agent opens beside its manager while there is room.
- **Pane header** (only with two or more): 36px, the chat's title in 13px semibold cut with an ellipsis, the agent's name in 12px `--muted`, and a 24px × to close the pane. A hairline (`--line-faint`) under it; a hairline between panes. No shadow, no card: panes are parts of one sheet.
- **The active pane** is the one the message box writes to and the right sheet describes. It carries a 2px line of the gradient across the top of its header, and its title is `--ink` (the others `--soft`). Clicking or tabbing into a pane makes it active. Never a black or filled header.
- **Borders:** the line between two columns, and between the two rows of four, is dragged to resize (a 9px grab area, Azure at 18% on hover and focus; `col-resize` and `row-resize` cursors). Arrow keys move a focused border a twentieth at a time. No pane goes under a fifth of the sheet.
- **The message box** stays one box floating over the bottom of the whole sheet; every pane leaves room for it.
- **Kept:** the chats shown, the active pane and the sizes come back after a restart. Opening a chat from the list that isn't shown takes the active pane's place; closing a pane gives its room to the others at even sizes.
- **Narrow windows:** panes get narrow fast with the right sheet open; close it (Ctrl .) for room. Nothing is hidden or stacked by itself.

### Right sheet
Its own rounded white sheet. Tabs for each artifact and file the task made, then **Task**: status, the folder, agent and model, context used, cost so far, steps, what it made, the sites it reached, parts handed out, team talk and the activity log. A file tab shows what was written with Show in folder; an artifact tab shows the artifact with its tools. It opens on its own when an agent makes an artifact, and from a "files made" card's Open.

**The drawer:** opening and closing animates the grid column and slides the sheet 48px with a fade, in 0.4s with `cubic-bezier(.2, .8, .2, 1)` (the fade 0.25s). With `prefers-reduced-motion` it opens and closes at once. An artifact at full width takes the chat's column.

---

## 6. Components

**Icons:** [Lucide](https://lucide.dev) (ISC; the icons that came from Feather are MIT), drawn by our `Icon` component at 1.75px stroke, `currentColor`. One set everywhere in the app; the licence ships in `resources/THIRD-PARTY-NOTICES.md` and is listed in `SOURCES.md`.

**Controls:** dropdowns are the app's own (`appearance: base-select`): 32px, radius 9, a hairline, a popup with the float shadow; checkboxes, radios and switches are drawn with `--grad-solid`; scrollbars are thin and follow the theme.

**Buttons** (28–34px in the app)
- Primary: the gradient, white text, weight 600 (Approve, Share, Resume). Hover brightens 6%.
- Secondary: white, 1px `--line`, `--soft` text; hover `--hover`.
- Icon buttons: 28px, no fill; hover `--hover`.
- **Never** a black or `--ink` fill.

**Selection:** the selected row or tab is `--sel` grey, text `--ink` weight 500. No coloured bars, no black fills, no white-with-hairline (0.2).

**Your message:** a `--side` bubble, no hairline, right-aligned, radius 16px, at most 75% wide.

**Agent reply:** no bubble. One line, "● Titan worked for 48s · 6 steps · $0.004 ›" in `--muted` with the agent's dot; while it works, "Titan is working · step 2" in gradient text. The line folds the steps: folded when done, open while working. Steps sit on a 2px `--line` rail: a black check when done, a pulsing gradient dot when running, struck through in `--faint` when not run; words said between steps stay with them. Then the answer, at 13.5px.

**Files made:** a hairline card, "2 files made: `november-totals.csv`, `late-clients.md`" (names in mono, green). With one file, an Open button; with several, each name opens its own file in the right sheet (underlined on hover).

**Who wrote a reply** (decisions §108): the reply line carries the name and face of the agent that wrote it, not of the agent that has the chat now. In a chat where a second agent has written, each reply wears its agent's own face; only the reply that is working moves. Where the chat changes agent, a thin line across the chat like the compaction line, with the users icon: "Titan gave the chat to Researcher" or "You switched this chat to Titan". In the Chats list, a chat with several agents shows their faces at 16px, three at most, then "+2".

**A step's answer** (decisions §108): a step line with an answer is a button with a small chevron at its end. Open, it shows what the tool answered in a well (`--fill`, 8px radius, mono 12px, `--soft`), at most 260px high, scrolling inside.

**Code blocks** (decisions §108): a well (`--fill`, 10px radius) with a bar on top: the language's name in `--muted` at 12px on the left, **Copy** on the right (the copy icon; a check and "Copied" for a moment after). Colours are GitHub's light and dark themes, following the app's theme.

**A reply's parts** (decisions §108): what a reply holds besides its words sits under its worked line, each in its own visual, in the order it came. All use hairline outlines (`--line`, 12px radius), 12px `--muted` labels and no fill of their own.
- **Table:** a bar with its title and **Copy** (copies cells, to paste into a spreadsheet), then the chat's table style; numbers right-aligned; scrolls inside itself past 420px.
- **Chart and diagram:** a picture in a hairline box, full width, at most 460px tall. A diagram has its title and **Copy source**; while it is drawn, "Drawing…"; if it can't be, its source in a code well.
- **To-do list:** title, "2 of 3 done", then lines with a small square; a done line has the gradient square with a white check and its text struck through in `--faint`.
- **Thinking:** one muted line with the brain icon, closed; open, the text in `--soft` behind a hairline rule.
- **Sources:** "3 sources" with the globe, then pills: the site in bold, the page's title in `--muted`, cut with an ellipsis.
- **Artifact:** the files-made card: icon, title in bold, "Document · made" under it, **Open**.
- **Answered question:** the question in `--soft` behind a hairline rule, "You answered: …" in ink under it.
- **Handed-out parts:** one card each: the agent's face, "Researcher · Done", its brief on one line, **Open**.
- **Video and sound:** the player, and the file's name under it with its icon.

**Question card** (decisions §108): the approval card's fill and place. "Choose one:" or "Choose one or more:", the question, then the options as full-width rows (hairline, 10px radius; a round mark for one, a square for several). A chosen row has the accent outline, `--sel` fill and a gradient mark with a white check: never black. Under them a line "Or write your own answer", then **Send answer** (gradient, off until something is chosen or written) and **Skip**, and one muted line: "Your answer tells the agent what you want. It allows nothing by itself." In the Needs-you list a question shows **Review** and **Skip**, not Approve.

**Approval card:** inline in the chat, `--tint` fill, `--tint-line` outline, a bold question, one line of what will happen, review folds, then Approve (gradient), Always in this task, Deny. Also listed in Approvals and counted on the toolbar.

**Start screen** (an agent with no task): Titan's eyes at 64px in tomato, "What should the … do?", one line on approvals, suggested prompts as cards.

**Message box:** floating, white, hairline, 16px radius, the soft shadow; a textarea ("Ask Titan anything…"), then: + (allow a folder, ask about the screen, deep research, Show me how), the chips of what's on for the next task, the **context meter**, the microphone, and a round gradient Send (grey when empty; Stop while it works). Enter sends, Shift+Enter adds a line.

**The row under the box** (0.4): the chat's settings, quiet, 26px: the agent picker (on a chat, its face, which opens the avatar picker), the model picker, "Free, no AI" when a learned task can run free, the estimate in mono and the ask level ("🔒 Asks before changes": it says how approvals work; there is no setting to lower it). As the row narrows the estimate goes first, then the ask level's words.

**Context meter** (decisions §98): a small ring beside Send, the gradient's solid (amber from 60%, red from 85%). It opens a card: "Context N% full", "N of M tokens", a bar in parts, and the parts: system prompt, memory, tools, skills and agents, tool calls and results, messages, free space; then a line saying what Compact does and that it uses AI and credits, **Compact** (decisions §107.3: the chat's model summarises the earlier messages; the card says "Summarising the earlier messages…", then that the whole chat is still there, or the refusal in the engine's words, in the bad-ink colour) and **New chat**. After a compaction "Summary of earlier messages" is a part of its own. Sizes come from what the runtime measured on the task's last model call; four characters make a token.

**Where a chat was compacted** (decisions §107.6): a thin line across the chat, faint text at 12px with the sparkles icon, above the first turn the model still reads word for word, and a small pill, **Show summary**, that opens the notes in a bordered box under it.

**Activity log** (0.4): a timeline on the sheet, not a black box. One line a step: a 22px round mark with the kind's icon (blue for model and task, green for an approval, amber for a limit, red for refused and errors), the summary, cost and who approved in `--faint`, and the time on the right only where it changes. Longer than 30 lines, the earlier ones open on a click.

**Lists** (Approvals, Automations, Memory): white rows with a hairline and 12px radius: an icon tile, a title and one muted line, tags, actions.

**Cards** (Customize, Settings): white, hairline, 12px radius, an icon tile, a title and one muted line; hover `--side`.

**Menus and Ctrl K:** white, hairline, 12–14px radius, soft shadow; the active row in `--sel`.

---

## 7. Logo and Titan's eyes

- **Logo:** Titan's angry eyes (the bloub engine, MIT, `expression: "colere"`) beside **TITAN117** in Unbounded 600. Ink at rest, looking around on their own; tomato on hover (website). The website keeps this eyes-only mark (`homepage-grid/assets/bot.js`).
- **In the app (15 Dec 2026):** the toolbar, the welcome screens and each agent's chip show the full bloub body. Titan's toolbar mark is ink at rest and tomato on hover, while working and while waiting, and stays flat. Other agents use their own colour, one of the eight reference shapes, and one finish (a shade, a highlight, a soft shadow or a glow). The eyes are the reference capsules, cut out of the body. Working, waiting, done, error and offline use the engine's thinking, notify, wink, alert and sleep states. A specialist's shape, expression and finish come from its name and stay put.
- The shapes must still be restyled as our own and trademark-checked before beta (decisions §9).
- **Avatars (0.4, decisions §98):** Settings → Avatars builds faces from the same engine: 8 shapes, 16 faces, 5 finishes and 12 colours, up to 50. A chat's face is chosen from its agent chip under the message box; the chats list and the answer show it. Stored on this laptop only, never synced.

---

## 8. Motion

| What | How |
|---|---|
| New messages, cards, opened steps | fade + 6px rise, .3–.35s |
| The right sheet (drawer) | grid column and 48px slide .4s `cubic-bezier(.2,.8,.2,1)`, fade .25s |
| Running step | gradient dot, pulse 1.2s |
| "Working" label | shimmer, 1.6s loop |
| The fold's › | turns 90°, .25s |
| Eyes | idle wander; "thinking" while working; "notify" when waiting |
| Progress and context meters | width eases .8s |

Easing `cubic-bezier(.2, .7, .2, 1)` unless said. `prefers-reduced-motion`: no animation or transition, the eyes hold still, state still shows by colour and label.

**Feel (decisions §84; mockup approved and built 16 Dec 2026).**

| What | How |
|---|---|
| Press | buttons, tabs and menu items shrink to 97% while held, 120 ms, `cubic-bezier(.23, 1, .32, 1)`; hover colour 160 ms |
| Icons on hover | the icon in a hovered control moves once (pop, nudge, wiggle, shuffle, redraw, turn, ring, lift, blink), about .5 s, with a spring settle; mouse or trackpad only; never on disabled, busy or status icons, chat text or list rows |
| Depth | 1px light line inside the top edge, the hairline, a soft wide shadow under it (about `0 10px 30px -18px`, 28% black); the fill lightens and the shadow grows a little on hover. Raised: Send, Approve and the other gradient buttons, the message box, menus, popovers, Ctrl K. Flat: secondary buttons, rows, the sheets. This amends principle 5 for the primary action |
| Sound | made in code, quiet, no files. Interaction sounds off by default; done and needs-you sounds on, only when the app isn't in front (Settings → Sound: on/off for each, Soft or Click, volume). Never on hover or on each key |

Under reduced motion: no icon movement, no press shrink and no lift; the depth stays, still.

---

## 9. Accessibility

- Text on white at least 4.5:1: `--ink` 16.5, `--soft` 10.5, `--muted` 6.1, `--faint` 4.9, `--accent-deep` 5.9; white on the gradient at least 4.6 (§2.2). `--accent` is never text. The dark theme's text tokens pass on `#1b1b1f` too.
- State is always colour **and** a label or icon.
- Focus ring: 2px `--accent`, 2px offset.
- Keyboard: `Ctrl N` new task, `Ctrl K` search, `Ctrl B` sidebar, `Ctrl .` right panel, `Alt ←/→` back and forward, Enter to send; every control is a button with a name; the right panel's tabs are a tablist.
- Targets: 28px minimum in dense rows, 32px for Send.

---

## 10. Media

No product screenshots or video yet. The mockup `titan117-desktop/mockup/layout-v2/` is the reference until the real app's screenshots replace it.
