# Owner checklist

Everything waiting on the owner, in the order to do it. Gathered from every repo's progress log; last rewritten 15 Nov 2026 after phase 4's leftovers and the first part of phase 5. Shared doc: edited in `titan117-web`, copied to the other repos. When an item is done, tick it here and add a line to `progress.md`; when the build adds a new one, it goes here in the same commit.

**Where the code is:** everything up to the rest of phase 16 (MCP servers and workflows, GitLab, add-ons from a folder, open-source projects and publishing) is merged into `main` in all three repos (26 Nov 2026); run the desktop app from `main` with `pnpm dev`. **Production waits** (decisions §52): everything is checked locally first.

## Step 1 · Push and review

- [x] ~~Push the branches and open the pull requests~~ Done and merged, 16 Nov 2026.

## Desktop look · layout v2 with Azure (27 Nov 2026)

- [ ] **Decisions §67** (to be confirmed): the new desktop layout as our own version of Antigravity's (no logo, icons or exact details of theirs), the Azure gradient replacing tomato for actions in the app (Send included), Titan staying tomato, the website and logo keeping tomato, tasks nested under the folder they first worked in, and Customize gathering the settings-like screens.
- [x] ~~**White text on the Azure gradient reads 2.4–3.5:1**~~ Kept as it is, 27 Nov 2026 (the owner's choice; decisions §67.9). **Replaced 19 Dec 2026** by the AA gradient of decisions §94, at the owner's request.
- [ ] **The faint grey:** the agreed `#80868b` reads 3.7:1 on white, so the app uses `#6c7277` (4.9:1). Say if that's fine.
- [ ] **Try it on a real task:** an approval card and a running step in the new look weren't seen (they need a real model run). Run a task that writes a file and check the card, the folded steps, the file tab and the drawer.
- [ ] **Review and merge** the three pull requests (web docs, desktop, pop docs copy).

## Credits: nobody spends more than they bought (3 Dec 2026)

- [ ] **Decisions §71** (to be confirmed): margin × 1.5, packs of 1,000, 2,500 and 5,000 credits at 0.01 each, the limits on answers, and the models refused because their price can't be known first.
- [ ] **Decisions §72** (to be confirmed): the core tools and the 30,000-character line, what the three cost limits cover, and the keep-awake wording.
- [ ] **Decisions §73** (to be confirmed): the first list of free actions, and that AI carries on by itself unless the user chooses otherwise. Try some of your own sentences, in English and Romanian, and note any that should be free but went to AI.
- [ ] **Decisions §74** (to be confirmed): the rules for learned tasks. **Run the paid learning trial** (`pnpm eval:learning`, at most about $5 of OpenRouter) or say it may be run; then decide which way is offered first. Have someone who doesn't code learn and run one task.
- [ ] **Decisions §75** (to be confirmed): getting files from the phone, and the limits (20 MB a file, 100 files and 10 secret files a day). Needs **Clerk Pro** for the second factor. Deploy Convex and the web page before the desktop app. Then, on a real phone: open a PDF and a large file, open and save a secret file (the second one within two minutes must ask to wait), and check it stops after Revoke all.
- [ ] **Say to testers** that a file they open is on that device too (terms or help page), and have the lawyer read the secret-files warning.
- [ ] **Decisions §76** (to be confirmed): events, free conditions, guided connectors. Decide on **webhooks** (they need our server to receive other companies' data).
- [ ] **Try with your own accounts:** a mailbox by app password, a calendar's private address, and Connect for the services you use. None was tried with a real account; the vendors' general terms need a lawyer's look.
- [ ] **Accounts to open for more services:** a Microsoft app (Outlook mail), Google verification (Gmail without an app password), and HubSpot, Canva, Square and Slack app registrations.
- [ ] **Decisions §74.9:** the paid learning trial is in. Confirm the order it suggests (same steps, then AI writes it, then the smaller model).
- [ ] **Decisions §77** (to be confirmed): your rules as settings. Check the wording on Setup → Your rules, and that asking when unsure (also under "never") is what you want. Say in the help that rules cover what Titan117 does, not what a person does by hand, and list what isn't covered.
- [ ] **Run `pnpm eval:titan`** (titan117-desktop; costs money on the development key) to check that Titan finds its tools and that the cost per step fell, with a Claude model, and one task with a local model.
- [ ] **Stripe, test mode:** run `node scripts/stripe-setup.mjs`; the two new packs can't be bought until then. Archive the old 2,750 and 6,000 packs in Stripe.
- [ ] **Deploy Convex and the web app together:** the proxy's calls changed on both sides. After it, run one cheap call, one image and one stopped answer, and check each charge on the account page.
- [ ] **OpenRouter:** set a spending limit on our key and a low-balance alert. Keep automatic refilling on only with a maximum.
- [ ] **VAT:** turn Stripe Tax on (registrations, origin address, `STRIPE_AUTOMATIC_TAX`) before selling; confirm with your accountant what else is owed.
- [ ] **Lawyer:** the terms' new sentence about an overrun being taken from the next credits.

## Seeing the screen and the web library (14 Dec 2026)

- [ ] **Decisions §78** (to be confirmed): pictures of the laptop's screen and of an app's preview at chosen sizes from the Remote page. Above all: free and no daily limits, kept only on the laptop (our server only relays them sealed), one second factor covers ten minutes of screen pictures, app previews need none, never through Telegram or Slack. Needs **Clerk Pro** (or the development flag) to try the screen picture.
- [ ] **Decisions §79** (to be confirmed): the web library. Above all: pages kept with why they were read, fresh for 7 days, 500 MB, nothing from a private task, only pages and not search results, a Library screen to search and clear it.
- [ ] **Try the web library (§79, built 14 Dec 2026):** from this branch, `pnpm dev`, ask Titan something that reads a page or two, then ask again in a new task: the second answer should say it used the web library (free). Look at Setup → **Web library**: why each page was read, Delete, Clear, the switch and the days.
- [ ] **Decide whether search results should be kept too** (not only the pages read). If yes, Claude first checks Exa's, Tavily's and OpenRouter's terms (Brave's forbid it).
- [ ] **Lawyer:** the web library keeps a private copy of pages on the user's laptop (§79.8); add it to the terms review.
- [ ] **Try pictures from your phone (§78, built 14 Dec 2026):** put the new Convex functions on the development deployment (`npx convex dev` in `packages/backend`), run the web app and the desktop app from this branch, and on the laptop switch on Remote control → **Let my paired devices see this screen**. On your phone's `/remote` page, under **Pictures**: **See the screen** (your second factor, or the development flag), then pick an app and Phone, Tablet and Desktop and **Take pictures**. Check the notification on the laptop and the pictures in **Open the pictures folder**.

## Ask about the screen (15 Dec 2026)

- [ ] **Decisions §80** (to be confirmed): the shortcut (Ctrl/⌘ + Shift + Space, on by default), the overlay with Mark and Hide, the crop waiting in the message box until you send, at most 3 pictures a message and the latest 3 to the model, pictures refused for local models, and pictures through credits counted at 6,000 tokens each plus the model's image price (a change to §71 for pictures only).
- [ ] **Try it with a real model:** from the desktop branch, `pnpm dev`, open a task with a cloud model that sees pictures (a Claude or GPT model), press Ctrl + Shift + Space, drag over something, mark a part, hide another, **Add to message**, ask about it and send. The answer should talk about what you marked and know nothing of what you hid. Try it once through credits too (Convex and the web app deployed with this change), and check the charge on the account page.
- [ ] **One real OpenRouter call with a picture** confirms that Chat Completions takes OpenAI's `image_url` parts (external-services.md marks it "To verify"); the try above does it.
- [ ] **On a Mac:** the first use asks for screen recording permission; check the overlay covers the menu bar and that ⌘ + Shift + Space isn't taken.
- [ ] **Review and merge** the three pull requests: **web first** (the desktop's docs check compares with the web's `main`), then desktop, then pop.

## Browser profiles (16 Dec 2026)

- [ ] **Decisions §82** (to be confirmed): Titan keeps the existing browser profile; every other agent is its own profile or a named one (for example "client sites") set on the agent file; a task does not switch profile mid-run; cookies are never copied; a recording and its saved logins stay on the profile that recorded them; Settings shows each profile's size and can wipe one. The network policy and the ask before send, pay or publish stay as they are.
- [ ] **Try it in the app:** `pnpm dev`, sign the marketing agent into a site, open the same site with the folder agent (it should be logged out), then Settings → Browser profiles → Wipe on the marketing profile and check the folder agent's profile is still there.
- [ ] **Review and merge** the three pull requests: **web first** (the desktop's and pop's docs checks compare with the web's `main`), then desktop, then pop.

## An agent from a sentence (16 Dec 2026)

- [ ] **Decisions §83** (to be confirmed): one box on the Agents screen, "Describe the agent."; only Titan drafts; you can edit the name, role, team, colour, tools, skill names and instructions; nothing is written until Save; Save shows the existing `agent_create` card; Cancel writes nothing. The draft stores skill names only and does not change a skill file.
- [ ] **Try it:** from the desktop branch, `pnpm dev`, choose a model, open Agents, describe an agent in a sentence, edit a block, press Cancel (no new agent), then draft again and press Save. The card should be the usual "Allow this?" card. Approving adds the agent. A skill file you already had should be unchanged, and a new skill name should not create a file.
- [ ] **Review and merge** the three pull requests: **web first** (the desktop's and pop's docs checks compare with the web's `main`), then desktop, then pop. Merge this before the team desk, because both eventually change `team.ts`.

## The skill library (16 Dec 2026)

- [ ] **Decisions §81** (to be confirmed): every save keeps the earlier text as a revision; an agent with no pin follows the newest, a pinned one stays until you move it; an agent's edited copy is left alone by updates; one example sentence per skill for **Try**, which fills the message box without sending; no limit yet on how many revisions are kept.
- [ ] **Try it:** from the desktop branch, `pnpm dev`, then Customize → **Skills**. Open a skill, pin the SEO agent to revision 1, save a new text from Memory → Skills, and check the SEO agent still says revision 1 while an agent following the newest says 2. Add an example and press **Try**: the sentence is in the message box and no task starts.
- [ ] **Review and merge** the three pull requests: **web first** (the desktop's and pop's docs checks compare with the web's `main`), then desktop, then pop.

## A damaged database: check, back up, recover (16 Dec 2026)

- [ ] **Decisions §85** (to be confirmed): a check at every start, 3 rolling backups next to the database (one a day when something changed, and one before an update), and on damage the file set aside and the newest good backup restored. With no usable backup, the rows still readable are read back (each page only for the table it fits); the app starts empty only when nothing can be read. A plain notice says what came back.
- [ ] **Your development data moves:** run from source, the app now keeps its data in `C:\Users\<you>\.titan117-dev`, not `%APPDATA%\Titan117`. The first `pnpm dev` after this starts fresh: you sign in again and allow your folders again. To keep your old development data, close the app and copy it over **from your own terminal**, not from a Claude session (which sees a private copy of `%APPDATA%`): `robocopy "$env:APPDATA\Titan117" "$HOME\.titan117-dev" /E`. Or set `TITAN117_DEV_DATA_DIR` to another folder.
- [ ] **Try it if you want to see it:** Claude saw it working in the built app on a throwaway data folder (restored from a backup, dismissed, and read back with no backup). To see it yourself, ask Claude to set up a damaged test folder and start the app on it with `--user-data-dir`, never on your real one. Check the notice's words, and that **Show the damaged file** opens the folder (not clicked yet).
- [ ] **Backups take disk space:** each is about the size of the database, three of them. Say if three is wrong.

## Feel: hover motion, depth and sound (16 Dec 2026)

- [ ] **Decisions §84** (to be confirmed): the press, the nine icon movements, which controls are raised and which stay flat, and the change to design.md's "shadows only on floating things".
- [ ] **Sound:** interaction sounds off by default, with "done" and "needs you" on but only when the app isn't the window in front. Choose the two styles (Soft and Click are the suggestion).
- [x] ~~**Try the mockup**~~ Approved as it is, 16 Dec 2026 ("this is perfect"). ([link](https://claude.ai/artifact/49hNiim4eDPHBUYcvrCyLq), source in `mockups/feel/`) on Windows: hover, press and click the proposed side, turn sound on, try Soft and Click. Say what to keep, tone down or drop before anything changes in the app or on the site.
- [ ] **Listen in the app:** from the desktop's `main` after the merge, run `pnpm dev`, then go to Settings → Sound. Press each Listen button, turn on "Sound on actions" and click around, and choose Soft or Click. Then start a task, switch to another window, and wait for the "done" sound. Say if any sound is too loud, too soft or wrong.
- [ ] **Later:** decide whether the website's hero should show the real app with made-up data (§84.9). That needs a check first that the desktop's screens build for the web without Electron.

## Desktop look · layout v3 (16 Dec 2026)

- [ ] **Decisions §86** (to be confirmed): the light-only frame with an icon column, list panel and white sheet; faint lines and cards without shadows; the column's order; Automations as a week calendar; Recordings; Library; Settings as a full screen; the waiting state after Sign in. Mockups: https://claude.ai/artifact/HuRPcXaEjfoL9VUCYbniuB (source in `mockups/layout-v3/`).
- [ ] **Where Agents lives:** a Chats | Agents switch in the list panel (as in the mockup), or under More.
- [ ] **Marketplace at launch:** only our own checked items (§86.9). Say whether a user may install an unverified community item at all. ~~Approve the first list~~ Approved 17 Dec 2026 (§86.15).
- [ ] **Read the first set's texts** (desktop repo, `marketplace-addons/`, §86.15): 27 agents, the monthly website check-up and 12 skills. Each folder's `titan.json` `page` is what the marketplace page will say; each agent's `agent.md` is what it will do. Say what to change before they're published.
- [ ] **Our GitHub organisation for add-ons:** name it (or use EcotechCore), and set `TITAN117_ADDON_ORGS` on the web server. Each folder becomes one public repository there with the topic `titan117-addon` and an MIT licence.
- [ ] **Have someone who knows check three texts:** the Accounting assistant against how your expert contabil works (it reads e-Factura files you download from SPV and checks deadlines on anaf.ro, never logs in); the GDPR helper and data-request skill against a lawyer's view; Hiring helper's EU AI Act line (it never scores or ranks candidates).
- [ ] **Two links a robot couldn't open:** EUR-Lex refuses automated reading, so open the GDPR (`eur-lex.europa.eu/eli/reg/2016/679/oj`, Art. 12(3): one month, extendable by two) and the VAT Directive (`eur-lex.europa.eu/eli/dir/2006/112/oj`, Art. 226) once in a browser and confirm the `data-request`, `gdpr-helper` and `invoice-check` texts match. The other official links were opened and checked on 17 Dec 2026.
- [ ] **Romanian first?** Tender finder (SEAP/SICAP) and Grant finder name Romanian sources when the user is Romanian; say if any agent should start in Romanian by default.
- [ ] **Agent pages, built (§86.15, 17 Dec 2026):** confirm the five choices made where the spec was open: an empty What it reads / What you get / Never list is allowed and simply not shown (our own set must have each); a wrong category refuses the whole `titan.json`; Comes with shows on agents only; the web `/marketplace` page shows the parts in a "What it does" fold on each card (no page per item yet); category chips show only when a shelf has two categories or more.
- [ ] **Where the Website check-up goes:** it's a `workflow` add-on, and no shelf shows workflows yet. Say whether it belongs on Agents (next to the QA tester), on its own shelf, or in Automations.
- [ ] **One name for the Romanian accounting assistant:** its agent file says "Accounting assistant RO" and its marketplace title "Accounting assistant (Romania)". The shelf shows the title; your team shows the name after installing. Pick one.
- [ ] **Try the agent pages:** they show once verified items are in the listing. Until our organisation exists, the web `/marketplace` page and Add to your team's card with a real item weren't seen.
- [ ] **The new settings in the mockup** (keep the laptop awake, start with Windows, interface size and font, motion switches, bubble colour): say which you want; each is decided when built.
- [ ] **Pinned by first launch:** built (17 Dec 2026) as §86.4 says: finishing or skipping the first-launch card pins Code for "Build apps and sites" and Marketing for "Marketing", once. Confirm, or say what else a choice should pin.
- [ ] **Try the first step in the app** (branch `layout-v3-frame` in the desktop repo, `pnpm dev`): click through the icon column, More and Help, and every Settings page; type in Settings' search. Say what to change before the Chats list is built.
- [ ] **Interim homes:** the Marketplace is built (§86.9) and Add-ons is now its own screen under the same icon (Settings › Customize and Ctrl K); Web search sits under Settings › Customize (§86.10 doesn't list it). Library is built (§86.8): the old Documents screen is now **Folder reading** and Artifacts is **All artifacts**, both opened from the Library's list panel and Ctrl K; **Skills stays in Settings › Customize** for moving pins and editing an agent's copy, and the Library's Skills tab lists the skills with Try and links there. Say if any should go elsewhere. (Approvals left the toolbar with the Chats list's Needs you tab; the Approvals screen is still found with Ctrl K.)
- [ ] **The credits icon** has no balance to show: the app knows the plan and the credits used today, not what's left. Showing the balance needs it from the web app's account API. Say whether to add it, or keep the plain card icon.
- [ ] **Help** opens a small menu: Keyboard shortcuts, the Setup checklist and Report a problem. Say if it should also link to help pages on titan117.com once they exist.
- [ ] **Try the Chats list** (branch `layout-v3-chats` in the desktop repo, `pnpm dev`): search, All and Needs you, the folder cards, folding a card, answering an approval from the list. Say what to change before Automations is built.
- [ ] **Approving from the list:** in Needs you, an approval with something to read first (a diff, a plan, a script, what will be written) shows **Review**, which opens the task, instead of Approve; Deny is always there; "Always in this task" is offered only in the task. Confirm, or say if the list should approve those too.
- [ ] **Chats list details that differ from the mockup:** Back, Forward and the collapse button stay in the toolbar row over the list (where the mockup's panel top is) and move only on Chats; the search box filters tasks as you type and has no Ctrl K hint (Ctrl K still opens search everything); the mockup's "Arrange" button is a folder button that allows a folder; folded cards aren't remembered after a restart. Say if any should change.
- [ ] **Keep the laptop awake** already exists (cost limits' neighbour, now on Settings › General), so of the mockup's new settings only start with Windows, interface size and font, the motion switches and the bubble colour are still to decide.
- [ ] **Try the Automations calendar** (branch `layout-v3-automations` in the desktop repo, `pnpm dev`): click an empty time and add a task, a web watch and a recording from the small menu; click a run for its card (Run now, Pause, Remove, and Open the run on a past one); switch Day, Week, Month and List; hide a kind under Show; pick a day in the small month. Say what to change before Recordings is built.
- [ ] **Past runs are now kept for 90 days** on the laptop (§86.6): when each schedule ran, its task and how it started, so the calendar can show them faded with ✓ or ✗. Nothing leaves the laptop, and they go when the schedule is removed. Say if 90 days is wrong. Runs from before this version aren't shown.
- [ ] **Calendar details that differ from the mockup:** all 24 hours are there (it opens at 07:00); the **List** tab is the old Automations screen (plain words, ready-made schedules, triggers, web watches, learned tasks, saved logins, and recordings until their own screen is built); the week starts on Monday; a time that passed while the laptop was off shows nothing, since the past is only what really ran; a paused schedule is drawn grey; "every N hours" is drawn from its next run, and one that runs more often than hourly shows only its next run; the month view gives each schedule one line a day ("×4"); the short form is a dialog; an event under "Runs on an event" opens the List; nothing can be dragged to another time yet. Say if any should change.
- [ ] **Remove on a run's card doesn't ask "are you sure"**, like Remove in the list today. Say if it should.
- [ ] **Try Recordings** (branch `claude/layout-v3-recordings-d12672` in the desktop repo, `pnpm dev`): Record your steps on a site you use (pick the browser profile), click and type in the window that opens, Stop and save; open the recording, Edit steps, mark a value with **Changes each run**, change a step's words, Save; Run now and watch the marks; Schedule it and check the form has it chosen; add a saved login from a recording that needs one. Say what to change before Library is built.
- [ ] **The replay keeps no pictures** (§86.7 asks for "a replay with a mark per step"): the engine now keeps each run's outcome step by step on the laptop (when each step began, where it stopped and why, where the browser ended; the last 20 runs per recording for 90 days, removed with it), and the line shows a mark per step from that. Screenshots of each step were not added: they would hold whatever the pages showed (account numbers, names) on disk. Say if you want them, and for how long.
- [ ] **Recordings details that differ from the mockup:** no coloured picture per recording in the list (a red play tile; it turns blue while one runs); the picture of the page is an address bar with the page the run ended on; marks are placed by when each step began in the last run (evenly when it never ran or its steps changed since); "Recorded in the browser profile …" names the profile, and Record your steps asks which one (Titan's first); a value is marked as a whole (part of a value takes typing `{{name}}` in it); variables are edited under the steps ("Usually" is the default); Remove asks once more. Say if any should change.
- [ ] **Saved logins moved** from Automations' List to Recordings (a page at the foot of the list panel), since only recordings use them; a recording that needs a missing one says so and links there with the site and its profile filled in. Say if they belong in Settings instead.
- [ ] **Try the Library** (branch `claude/layout-v3-library-24c5c1` in the desktop repo, `pnpm dev`): with a folder whose reading is on, open the Library icon; pick a folder in the list panel; press **Ask about it** on a file (the message box fills for Titan, nothing is sent) and ask; type a word in the search and press **Search inside the documents**; on **Made by agents** pick an agent in the panel and open a card; on **Skills** open a skill's row and press **Try** on one with an example. Say what feels wrong.
- [ ] **Library details that differ from the mockup:** a list panel beside it (folders, who made what, and the full screens it replaces), which the mockup doesn't have; files show where they are and when they changed, not "read by Titan today" or "filed automatically" (nothing records that); artifact cards are a drawing of their kind in the agent's colour, not a preview of their content; artifacts you made yourself are left in All artifacts with a count; a skill from an add-on says "From an add-on" (not "From the marketplace"); Try is off for a skill with no example sentence. Say which of these to change.
- [ ] **Library questions:** should **Ask about it** start the task straight away instead of filling the message box? When several agents use a skill, Try chooses the first by name: should it be the one pinned, or ask? Should a click on a recent file open it (in its app, or beside the chat)?
- [ ] **The recorder change:** pressing Enter in a sign-in form used to record the browser's own click on its button too, so the replay failed on the next page. That click and the field's repeat within moments of an Enter are now left out. Recordings made before this may still have the extra steps: remove them with Edit steps.
- [ ] **Try the last layout v3 pieces** (branch `claude/layout-v3-market-signin` in the desktop repo, `pnpm dev`): right-click a pinned icon (Unpin, Move up, Move down), pin Team from More with its pin button or a right-click, drag a pin to another place; open the **Marketplace** and go through the four shelves, Connect a service from Connectors, press **Use** on a template; in Settings › Connectors press **Open Connectors shelf**. To see the lock screen and first launch, run with both `TITAN117_WEB_URL` and `TITAN117_API_URL` set (any address) and a new data folder (`TITAN117_DEV_DATA_DIR`): press Sign in (your browser opens), try **Copy the link**, **See the browser page** and **Cancel**. Say what feels wrong.
- [ ] **Icon column details:** only sidebar apps and More's screens can be pinned; Chats, Automations, Recordings, Apps and Library stay fixed (your choice, 17 Dec 2026). A new sidebar app is pinned by itself; an unpinned one stays in Apps and in More under "Apps not pinned". Say if a new app should start unpinned instead.
- [ ] **Marketplace details that differ from the mockup:** no featured row until we have items to feature; **Already on your team** on the Agents shelf lists the built-in agents; Connectors groups are our own (Email and calendar, Work and projects, Payments, Customers and marketing, Websites and code). Each agent's own What it reads, What you get, Never without your yes and Comes with are built now (§86.15). Say which of these to change.
- [ ] **More connectors later (your note, 17 Dec 2026):** you'd like the Connectors shelf to grow to many services by category, as seen in OpenBot's preview (ideas only, §4): chat (Slack, Discord, Telegram, WhatsApp), password managers (1Password, Bitwarden), documents (Google Drive, Docs, Sheets and Slides, Coda, Craft), design and media (Canva, Figma, ElevenLabs and others), research (Context7, Hugging Face, Firecrawl, Brave Search, Ahrefs), data and analytics (PostHog, Airtable and others), email and social posting (Resend, Omnisend and others), coding (GitHub, Linear, Sentry, GitLab, Vercel) and payments and finance (Stripe, RevenueCat, Airwallex, Brex and others). Each one needs its row in `docs/notes/external-services.md` checked against the vendor's own docs before it's added (guardrails §11b), and finance and trading services need a separate decision. Say which come first.
- [ ] **Sign-in and first launch details:** the waiting card names the site the browser was sent to; **See the browser page** opens the same sign-in page again; Cancel no longer shows "cancelled or took too long" (a timeout still says it took too long); "No account? Create one" opens our `/sign-up` page. First launch's welcome step shows the plan when signed in, and in a build without sign-in says so. The local-model note under This laptop is the engine's own advice. Say what to change.

## UI overhaul v3 (19 Dec 2026)

Built on the branches `claude/ui-overhaul-v3` in the desktop and web repos (pop: the docs copy). Screenshots before and after, light and dark, at 1280×800 and 1000×700, are listed in the hand-over note.

- [ ] **Decisions §94–§98** (to be confirmed): the AA gradient instead of tomato; learning on and local; Ctrl+Alt+T; Lucide; the dark theme, window shape, composer row, context meter, avatars and activity timeline.
- [ ] **The dark theme's default:** System (follows the computer) was chosen. Say if Light should be the default instead.
- [ ] **Titan's tomato:** its face, dot and the overlay's notify badge stay tomato as its identity (§94.4–5). Say if the rail's Titan face should take the gradient instead.
- [ ] **Ctrl+Alt+T (§96):** on layouts where Ctrl+Alt is AltGr, the key may type a character in the app in front. Try it on your Romanian keyboard. Anyone who already saved a key keeps it (Ctrl+Alt+Space).
- [ ] **Compact now (§98.4):** with no model call allowed it starts a new chat from the request and the latest answer, for you to send. Say if a real summary (one model call, costs credits) should be offered too.
- [ ] **The context meter's numbers** are estimates (four characters a token). The system prompt, memory, tools and skills are measured on a task's next step after the app starts. Say if that's enough.
- [ ] **Learning (§95):** memories, skill names and the closest past tasks still go into the prompt of the model the task uses, as before; sync now leaves out what the learning tools read or saved. Confirm both.
- [ ] **Avatars:** confirm the palette, the face names (for example "Fierce") and the limits (50 avatars, 40-character names). Accessories and gradient bodies were left out (the engine paints one colour): say if you want them later. The shapes still need the trademark check of §9.
- [ ] **Computer use's panel and companion:** check the words ("Using your computer", "Error", the default lines) and try them on a real task on this laptop. The window panel can't show "listening" or "you took over" (the engine doesn't tell the window); the companion on the screen does.
- [ ] **The error face:** when a task fails, bloub's "alert" state turns the agent's body into a moving "!". At the size of the agent chip it reads as a lone mark. Say if errors should keep the face and add a red dot instead.
- [ ] **The web pages the app opens (§98.9):** sign-in, sign-up, desktop sign-in, remote enable and pair, join and account now have the app's look. They replace §86.11 ("the website's look"). Signed-in states were checked against local mocks only, not real Clerk and Convex: sign in once on the preview and go through desktop sign-in, remote enable (with your second factor) and the account page.
- [ ] **Clerk in dark mode:** Clerk's card stays light when the computer is dark, as before. Say if it should get Clerk's dark theme.
- [ ] **FAQ and Learn** keep the website's black selected chip (the website's design.md). Say if they should follow the app's "no black selections" rule.
- [ ] **`next dev` writes to `apps/web/AGENTS.md`** because `experimental.agentFeedback` is on in `next.config.ts`; the block asks agents to send feedback to Next.js. It was left out of the branch. Say whether to keep that setting.
- [ ] **Try it:** from the desktop branch run `pnpm dev`, switch Settings → Appearance between Light and Dark, open a chat, open the context meter, build an avatar and put it on a chat, and look at a task's Activity.

## Computer use and desktop recordings (17 Dec 2026)

Planned on Opus; built on Fable in two slices (desktop #111, then desktop #112 and web #107; decisions §89, "As built"). Nothing here blocks other work. Most of it has never run on a real desktop, so the checks below are the first time.

- [ ] **Decisions §89** (your answers in chat, 17 Dec 2026). Confirm them as written:
  - the desktop first, the VM next;
  - one card for the plan and its apps, with final steps and unreadable controls asking every time;
  - the app levels, and that only you can raise a view-only app;
  - Esc twice or your own mouse stops it;
  - started at the laptop or from the web and phone apps;
  - the three ways to pay for models, with a $1 cap per task;
  - desktop recordings replay without AI by default;
  - the VM's network is off by default.
- [x] ~~**Schedules**~~ Answered 17 Dec 2026: computer use itself never runs on a schedule, "Run now" on a schedule included; desktop recordings may, always without AI (§89.17).
- [x] ~~**The coding session's 17 readings**~~ Answered 17 Dec 2026 (§89.17): all kept as built; the Sonnet 5.5 default is still to build, with your own pick winning (GPT 6 Luna, for example). The activity log's crop and a per-app saved-passwords screen come later.
- [x] ~~**Say go** for the Fable coding session~~ Said 17 Dec 2026; built in two slices (decisions §89, "As built").
- [x] ~~**Esc twice: stop or pause?**~~ Decided 17 Dec 2026: your own mouse or keys pause it, and a box with **Continue** and **Stop** shows while paused; Esc twice stops it (decisions §89.5).
- [ ] **See the helper act.** The unsigned helper started on your laptop on 17 Dec 2026 and passed its checks, but those check only refusals: no allowed click or typing has run on a real desktop. Open Notepad and ask Titan: "Use Notepad to write a short note". Approve the plan card and watch the bar. Then move your mouse: the bar should say "Paused: you took over" with Continue and Stop. Press Continue, then try Esc twice, which should end the task.
- [ ] **Try a real task at the laptop:**
  - Ask Titan to copy a few rows from one app into Excel. Approve the plan card. Check that Edge stays view only, that a "Send" button asks, and that Esc twice and moving your mouse stop it.
  - Ask for a Ctrl+click or a Shift+click, and a triple click (held keys never ran).
  - Lock the laptop (Windows+L) mid-task: the task should say it waits, and go on when you're back.
  - Start a Store app (Calculator, for example) in a task.
  - With a second screen plugged in, ask for a screenshot of that screen.
  - While a task runs, try your Snipping Tool: Titan117's windows should be missing from the picture (your choice, §89.17).
  - Set the limit to $0.10 in **Settings → Computer use** and watch the task stop and ask.
- [ ] **Record a desktop app and replay it:** Recordings → Record your steps → **In a desktop app**, choose an app (only apps at level Full are listed), do a few steps with some typing, press **Stop and save**. Replay it. Then schedule it: the 10-second notice should show; press Cancel once, and let it run once.
- [ ] **Claude's toolset and credits for real:** with an Anthropic key of your own, run one task on a Claude 5 model (`computer_toolset_20260801`); with credits, one task on an OpenRouter model that sees images, and check the quote and the charge for its screenshots.
- [ ] **A remote start:** with remote control on, start a computer-use task from the web or phone app and approve its plan card there after the second factor. Check that the laptop and your other devices show "Titan is using your desktop apps", and that a "Send" step still asks on the laptop.
- [ ] **Windows Sandbox (the VM), never run:** switch it on first (Turn Windows features on or off → Windows Sandbox, then restart), as for phase 9. Then ask Titan for a job in the VM with one folder: the card should name the folder and say the network is off. Check that the Sandbox window opens, that the helper works inside it, and that it closes when the task ends (if the window stays, close it and tell Claude). Then **minimize the Sandbox window once** and say whether the task goes on (§89.13's open question; until then the card asks you to keep it open).
- [x] ~~**Where the model for desktop apps is picked**~~ Answered 17 Dec 2026: in Settings → Computer use, not the message box; a task already on OpenRouter, OpenAI, Google or a local model is never moved to Sonnet (§89.18).
- [ ] **Confirm the follow-ups' smaller choices** (§89.18):
  - a model picked in Settings wins over an agent's own model;
  - the switch to Sonnet 5.5 happens when the plan card is approved;
  - the click picture is 160 pixels square;
  - desktop apps' passwords sit in Recordings → Saved logins → Desktop apps;
  - Remove asks no confirmation;
  - an app can be chosen for a password only if a recording uses it or it is open.
- [ ] **See the follow-ups for real** (once the helper is signed):
  - Run a task on your Anthropic key started on Opus 5.5: after the plan card, Activity should say it switched to Sonnet 5.5.
  - Pick another model in Settings → Computer use, and check that it is used.
  - Look at a click's picture in Activity while another app's window overlaps the spot: that part should be black.
  - Add a desktop app's password, and let a recording fill it.
- [ ] **Decisions §90, faster computer use** (your answers in chat, 18 Dec 2026). Confirm as written:
  - two steps;
  - the small model only adds checks;
  - input goes straight to the app's window whenever the app allows, falling back to the real mouse;
  - instant phrases in computer use only;
  - every §89 rule stays.
- [x] ~~**Step one's choices**~~ Answered 18 Dec 2026 (§90.13): lines for every model except Claude on your Anthropic key; the Settings choice stays; one reply is one step; a yes stops the reply unless you switch on "Go on after I say yes"; and a plan-card box, "Don't ask for final steps in this task" (laptop only; paying, ordering and deleting still ask). The last two aren't built yet.
- [ ] **Try step one for real** (desktop #116), once the helper is signed:
  - Run the Excel task with a model through credits: the activity should show lines run one after another, and a "Send" should still ask.
  - Note how long it takes against before.
  - In Settings → Computer use, switch "How it acts in desktop apps" to "Tool calls only" and back.
- [x] ~~**Step two's choices**~~ Answered 18 Dec 2026 (§90.14): "Submit" asks, in desktop apps and the browser tools; the small model stays on until seen for real; Flash Lite through credits, Haiku on your Anthropic key, GPT 6 Luna on your OpenAI key; keep working in other apps is next. Not built yet.
- [ ] **Try step two for real** (desktop #118), once the helper is signed:
  - In a computer-use task, type "scroll down", "next tab" and "again": they should run at once with no model.
  - Tick "Don't ask for final steps in this task" on a plan card. A "Send" should go through and be marked in the activity; a "Pay" or "Delete" should still ask.
  - With an Anthropic key, watch for "Quick check" lines in the activity and note how much slower a step gets. Then decide whether the small model stays on by default.
- [x] ~~**Try computer use for real**~~ First run 18 Dec 2026, after you switched Smart App Control off: the Facebook task in Edge broke when Titan117's window came to the front, which led to decisions §91.
- [ ] **Decisions §91, one approval** (your answers in chat, 18 Dec 2026). Confirm as written:
  - one yes on the plan card, then only paying, ordering and deleting ask, plus an app not on the plan and not named by you, plus the money limit;
  - a browser you name is used fully for that task;
  - §90.13's box goes away.
- [ ] **Decisions §92, watch and talk to computer use** (your answers in chat, 18 Dec 2026). Confirm the recommended readings:
  - "an app you're using" means its window is in front or you used it in the last 60 seconds;
  - the talk key is Ctrl+Alt+Space and off until you turn it on;
  - the companion's look (you'll get screenshots before it's final).
- [ ] **Check the Edge tab** where the coding session's stray click landed during its test of desktop #122, 18 Dec 2026.
- [ ] **Decisions §99, computer use without extra questions** (your answers in chat, 19 Dec 2026). Try it once built:
  - Ctrl+Alt+T and "open the Edge browser" uses your own Edge, with no card;
  - moving the mouse pauses the task, and it continues 3 s after you stop.
- [ ] **Decisions §93, protections off by default except paying, ordering and deleting** (your answer in chat, 18 Dec 2026). Confirm:
  - people who already have the app get the new defaults on update, with a one-time notice (our reading);
  - "Show me first" appears only when "show the plan first" is on, since it lives on the plan card;
  - with "Only the folders you chose" off, saved logins and keys on the laptop can be read;
  - the accepted risk written in security B7.
- [ ] **Smart App Control:** you switched it off on 18 Dec 2026 to try computer use. Switch it back on once the app is signed, if your Windows allows that without a reset.
- [ ] **Look again at Claude's toolset against lines** when real timings exist (§90.13).
- [ ] **UI-TARS later:** not listed (§89.7): node-llama-cpp has no picture input yet, and its maker publishes no GGUF. When picture input ships, decide whether a community GGUF is acceptable (the model itself is Apache 2.0) or whether we convert our own.

## Phase 5 · Error reports end to end (17 Dec 2026)

- [ ] **Decisions §88** (your answers in chat, 17 Dec 2026): the portal built before Clerk Pro, alerts as a badge only, a crashed window becoming a report, and the audit log built now. Confirm them as written.
- [ ] **Connect the portal to Convex:** in the staff Clerk application switch on the Convex integration; set `CLERK_STAFF_FRONTEND_API_URL` and `CLERK_STAFF_SECRET_KEY` (or `CLERK_STAFF_JWT_KEY`) in the Convex deployment, and `NEXT_PUBLIC_CONVEX_URL` in the portal's `.env.local`.
- [ ] **Make your staff user an admin** from the Convex CLI (never from a screen, guardrails §12b).
- [ ] **For local tries until Clerk Pro:** set `PORTAL_TWO_FACTOR=off-until-clerk-pro` in both the portal and the development Convex env. Clerk Pro still removes the switch before production (§37).
- [ ] **Try the portal:** Errors, a group, Mark fixed, Alerts, Audit. It hasn't been seen against a real Convex deployment with a staff sign-in.
- [ ] **Phase 5's check:** force a crash in the desktop app, send the report, and see it grouped in the portal.

## Phase 17 · Teams and plans (started 27 Nov 2026)

- [ ] **Decisions §68** (to be confirmed): teams in our own Convex tables instead of Clerk Organizations (Clerk's free organizations stop at 20 people with only Admin and Member; custom roles cost $100 a month), four roles (owner, admin, member, viewer), invite links used once within a week, the append-only audit log, the team relay with laptops let in only from an owner's or admin's laptop after comparing a code, shared agents added only with a click, members covered by the owner's per-seat plan and spending one credit pool.
- [ ] **Decide the prices and limits of Team and Agency** (§68.6). Proposed: Team €20 a seat a month (€200 a year), 2–50 seats, 1,000 credits a seat pooled, 3 devices a person, one team; Agency €30 a seat a month (€300 a year), 3–100 seats, 1,500 credits a seat, up to 20 client teams, white-label. Then make the prices in Stripe (test mode first) with the lookup keys `titan117_team_month`, `titan117_team_year`, `titan117_agency_month` and `titan117_agency_year`, **per unit** (the quantity is the seats), and let customers change the quantity in the billing portal's settings. Until then Checkout for these two plans fails cleanly. The public pricing page still says Custom; say when to show the new plans there.
- [ ] **Sync between your own laptops (§65) didn't reach the engine** until now: its routes answered "Not found" (fixed in this phase, §68.16). If you tried it before, try it again after merging.
- [ ] **Clerk's plan:** nothing new is needed from Clerk for teams (§68.1); remote control and staff two-factor still need Clerk Pro (§37). Say if you'd rather pay for Clerk's Enhanced B2B add-on ($100 a month) and use Clerk Organizations instead.
- [ ] **White-label rules** (§68.7): what an agency may change (today: a name that isn't Titan117's, a colour white text reads on, a logo up to 200 KB), whether "Made with Titan117" may be hidden on their shared pages (off until you say; the switch is `WHITE_LABEL_HIDE_MADE_WITH=on` in Convex), and whether agencies get the app itself under their name (a separate signed build per agency, not built).
- [ ] **Try a team of three** once the plan prices exist in test mode: buy Team with 3 seats on one account, make a team on `/team`, invite two other accounts (one member, one viewer) with the links, sign the desktop app in on three laptops (or three throwaway profiles), **Customize → Team → Join on this laptop** on yours first, let the others in after comparing codes, share an agent, send a sidebar app (the others copy it into a folder and add it from Apps), share its data, and check the viewer can't change it and the audit log shows it all.
- [ ] **Review and merge** the three pull requests (web first, then desktop, then pop).

## Next · After phase 8 (put aside by the owner on 21 Nov 2026)

Nothing here blocks phase 8. Gathered here to do together once phase 8 is built.

- [ ] **§53, the coding engine (phase 7), items 3–9:** one OpenCode server per coding task with a password; its model steps through our router (a coding job's budget: 150 steps, $3); our approvals decide every command and change it makes, and it never remembers an "always" of its own; its own internet calls, plugins and repo or home settings switched off; Codex and Cursor stay experimental. (Items 1 and 2, shipping OpenCode unchanged and downloading it on first use, you decided on 20 Nov 2026.)
- [ ] **§54, git and the code builder screen (phase 7):** commits as you with a `Co-authored-by: Titan117` line; never a force-push, a push to the main branch or a commit carrying secrets; pushes and pull requests ask every time; pull requests through GitHub's CLI or GitHub's own page until the app is registered; project memory per repository; the code review changes nothing; open in VS Code or Cursor (items 9–13).
- [ ] **§55, the rest of phase 7:** Claude Code on your own plan with every action through our approvals; Codex, Cursor's agent and Grok experimental and off by default; Antigravity and Gemini CLI not offered; the kill switch; commands on your own servers over SSH; Sign in with GitHub ready for the app; OpenCode in Seatbelt on macOS; JetBrains in Open in.
- [ ] **A Windows code signing certificate: you start on Monday 23 Nov 2026** (a reminder is set for that morning). Needed sooner than planned: Windows' Smart App Control blocks our unsigned installer outright (it did on this laptop on 15 Nov 2026), and auto-update only installs updates signed by the same publisher.
- [ ] **Accept Anthropic's Commercial Terms** for running Claude Code inside Titan117 (decisions §20, §55), before the beta.
- [ ] **Ask Modal in writing** whether Titan117 users may run jobs on their own Modal accounts through our app (their terms limit use to the customer's own internal business; decisions §53.9). Needed before cloud sandboxes (3.15) are built, later in phase 7.
- [ ] **Phase 7's check, done on 20 Nov 2026:** look at the pull requests the code builder opened, [#5](https://github.com/ispasdani/titan117-sample-shop/pull/5) (phase 7's check) and [#6](https://github.com/ispasdani/titan117-sample-shop/pull/6) (your first through Sign in with GitHub), in the private sample repo `ispasdani/titan117-sample-shop`, then merge or close it as you like. Also try the Code screen yourself on a project of your own: a job with Plan first, then Build, and Review the changes.
- [ ] **Decide: send Claude Code jobs straight to Claude Code** (an improvement, not built yet). Today, when you pick Claude Code, Titan's own model still reads your request and writes the summary, which costs a little credit. With this, a job started from the Code screen with Claude Code would go to it directly, and its own answer would be the reply: no credits at all. Say yes and it gets built.

## Phase 8 · The app builder for the web (started 21 Nov 2026)

Nothing here blocks the next part of phase 8 except where it says so.

- [ ] **Try the Apps screen** (the desktop app from `main`, with `pnpm dev`): allow a folder, open **Apps**, make a site with a name, a sentence about it and what to build first. Approve the plan when its card shows it, then look at the **Preview** at phone, tablet and desktop size, the **Test report** with a screenshot per browser and size, and **Versions** (try "Go back to this"). The first build downloads Node.js (41 MB) and the test browsers (about 250 MB) once.
- [ ] **Decisions §56** (to be confirmed, with §53–§55 after phase 8): Node.js downloaded on first use; npm without install scripts or your `.npmrc`; the web template; a plan you approve covers that build's file changes and checks; up to three fixes with a stronger model after repeated failures; Firefox and WebKit downloaded by Playwright itself (it checks no hash, only HTTPS); Chromium is your own Edge or Chrome; a tested page reaches only its own preview.
- [x] **Let Titan117 make repositories for Save to GitHub** (owner, 21 Nov 2026: "Repository creation" set to Read and write, saved and accepted; GitHub's API shows `repository_creation: write`): in the GitHub App's settings (github.com/organizations/EcotechCore/settings/apps/titan117-by-ecotechcore, Permissions), set **Repository permissions → "Repository creation": Read and write** if it's offered, otherwise "Administration": Read and write, and save. GitHub then asks each user who installed the app (you too) to accept the new permission. Until then, Save to GitHub sends you to GitHub's page to make the empty repository yourself, which works too.
- [ ] **Try Save to GitHub once** with a site from the Apps screen (signed in with GitHub on the Code screen): it should end up as a private repository in your account. Tell Claude if GitHub refuses the push, so the "Only select repositories" case can be settled.
- [ ] **Publish one site for real** (the last part of phase 8's check): in Cloudflare, create an API token with the **"Edit Cloudflare Workers"** template (My Profile → API Tokens), and open Workers & Pages once so the account has a workers.dev address. In the app: Apps → Your hosting → Cloudflare → Add key, then Publish on a site. Tell Claude what happens; the upload's details the docs only show by example are confirmed by this first real publish.
- [ ] **Optional: publish from GitHub** once a site is saved there: on the Apps screen, under GitHub → Publish from GitHub, follow the steps for Cloudflare, Netlify or Vercel. Each later version is then published by the host itself. Tell Claude if Cloudflare opens its own set-up pull request.
- [ ] **Ask Convex in writing** (platforms@convex.dev) before the user's own Convex backend is built: may Titan117, a desktop app that builds websites on the user's laptop, create projects in the user's own Convex team through Convex's OAuth (as a public client without a secret, with PKCE), and does §4.4 of their terms ("application builders may embed the Software … solely on serverless instance types designated by Convex") apply when the user owns the account?
- [ ] **Try the new Apps features:** a kind of site when making one, Your brand (colours, font, tone, logo), Edit visually on the preview, Download ZIP.
- [ ] **Models for builds:** on the Apps screen, optionally set a planner, a coder and a fixer (for example a strong model to plan and fix, a cheaper one to code). Empty uses the task's model. Our own defaults come from the five sample apps, later in phase 8.
- [ ] **Before Netlify publishing is built: register our Netlify OAuth app** at app.netlify.com/applications ("Titan117 by EcotechCore"), because Netlify requires OAuth for public integrations. Claude will give the exact settings when it gets there.
- [ ] **Ask Vercel in writing** whether a desktop app may deploy to the user's own Vercel account with a token the user creates (their API Terms forbid an application receiving end users' tokens, and their Hobby plan is non-commercial). Until they answer, Vercel isn't offered; Cloudflare and Netlify are. A short message is enough: "Titan117 is a desktop app that builds websites on the user's laptop. May it deploy them to the user's own Vercel account, with an access token the user creates and keeps in their OS keychain (never on our servers), or through Sign in with Vercel with deployment permissions?"

## Phase 9 · The app builder for mobile and desktop (started 21 Nov 2026)

Nothing here blocks phase 8's last steps. What's built (mobile apps with Expo, Expo Go on your phone, the laptop check, and desktop apps with Tauri up to the installer) is merged into `main`.

- [ ] **Try a mobile app** (the desktop app from `main`, with `pnpm dev`): Apps → New app → **Mobile app (iPhone and Android)**, a name, a sentence and what to build first. Approve the plan, then look at the Preview and the Test report (phone sizes in Chromium and WebKit).
- [ ] **Try a desktop app:** Apps → New app → **Desktop app (Windows and Mac)**, then Preview (Desktop size) and Test it. Making its Windows installer needs the two installs below.
- [ ] **Try it on your phone:** install **Expo Go** (free, App Store or Google Play), put the phone on the same Wi-Fi as the laptop, press **Open on your phone** and scan the code (Android: in Expo Go; iPhone: with the Camera). If Windows asks whether Node.js may use networks, allow **private networks** only. Tell Claude whether it opened on Android and on an iPhone (that's half of phase 9's check).
- [ ] **Decisions §57** (to be confirmed): Expo for mobile apps with no Expo account and nothing sent to Expo; Expo Go on the same Wi-Fi only, asking every time, never Expo's public tunnel; the laptop check; the plan for the emulator, Tauri (NSIS installers, not WiX), Windows Sandbox, Podman before Docker, Maestro with its own Java; Expo EAS, store publishing and device farms only after written answers.
- [ ] **Turn on two Windows features on this laptop**, for the Android emulator and the clean-Windows test (Titan117 only checks them, it can't switch them on): Start → type **Turn Windows features on or off** → tick **Windows Hypervisor Platform** and **Windows Sandbox** → OK → restart. Apps → This laptop → Check again should then show both as ready.
- [ ] **Set up the Android emulator** (after Windows Hypervisor Platform is on): Apps → This laptop → **Download Google's tools** → **Read Google's licence** → accept it if you agree (your decision, for Ecotechcore) → **Install the emulator** (about 3 GB) → **Start the phone**. In the phone, sign in to Google Play and install **Expo Go**. Then on a mobile app press **Open in the emulator**. Tell Claude what happened (phase 9's check).
- [ ] **Make a desktop installer and try it in a clean Windows** (after the Build Tools and Rust below, and Windows Sandbox): on a desktop app press **Make the installer**, then **Try it in a clean Windows**. Tell Claude whether the app opened (phase 9's check).
- [ ] **Desktop apps (Tauri) need two installs on this laptop, after one licence check:** Microsoft's **Build Tools for Visual Studio** with "Desktop development with C++" (visualstudio.microsoft.com/visual-cpp-build-tools), then **Rust** (rustup.rs). First confirm Ecotechcore may use the Build Tools: Microsoft normally licenses them with Visual Studio, and Visual Studio Community is free for small companies (read the licence shown by the installer, or ask Claude to read it with you).
- [ ] **Ask Expo in writing** (before EAS cloud builds and store submission are built): may Titan117, a desktop app that helps a small company build its own mobile apps on its own laptop, run EAS Build and EAS Submit in that company's own Expo account with a token the company creates, given the acceptable use policy's "service bureau … including to build or deploy apps for third parties" and "competitive solution" lines? Our draft: the apps are the user's own, in their own account, paid on their own plan; Titan117 never builds for third parties.
- [ ] **Ask BrowserStack in writing** (before cloud devices are built): may a customer use their own BrowserStack account and access key from Titan117 to test their own apps, given §3.1 ("solely for its own benefit") and §3.3(b) (not incorporating the services into a product provided to a third party)? Firebase Test Lab's free plan is the free-first option meanwhile.
- [ ] **For phase 9's check later:** an Android phone (or the emulator once Windows Hypervisor Platform is on), and Windows Sandbox for the clean-Windows install. An iPhone simulator needs a Mac (already on the list below).
- [ ] **Store publishing later needs your own developer accounts**, only when you want to publish a mobile app: Apple Developer Program ($99 a year; as a company it needs a free D-U-N-S number), Google Play ($25 once; a new personal account must run a closed test with 12 testers for 14 days, a company account needs a D-U-N-S number). Apple's rule 4.2.6 means **you** submit the app in your account; Titan117 prepares it.
- [ ] **The licence review before launch also covers phase 9's downloads:** the Android emulator (Google's licence, which each user accepts; it contains QEMU under GPL v2, run unchanged), Eclipse Temurin for Maestro (GPL v2 with the Classpath Exception, run unchanged), and the mobile template's packages (MPL 2.0 lightningcss; node-forge used under BSD).

## Phase 10 · Sidebar apps (started 22 Nov 2026)

Nothing here blocks phases 8 and 9. Phase 10 is merged into `main` (22 Nov 2026) and done, except sync between devices, which waits for phase 15.

- [ ] **Try two sidebar apps** (the desktop app from `main`, with `pnpm dev`): Apps → New app → Website or web app → tick **An internal tool for the Titan117 sidebar**. Make an **Inventory** first (items with quantities and prices), then a **CRM** whose orders pick items from the inventory (say so in what to build first). Approve the plan and the **Add to the sidebar** card, which lists what the app may reach. Both then show under **Your apps** in the sidebar. Add a few records, then ask Titan something that needs both, for example "Which customers ordered items that are low in stock?" (phase 10's check).
- [ ] **Try the rest of phase 10:** ask Titan to give the CRM a "Draft follow-up" button that uses `titan.ai`; then on the Apps screen open the CRM, press **Review what it reaches** and **Update it** (the card says the AI costs credits). On the Inventory, press **Add a mobile app** and look at the new linked app.
- [ ] **Decisions §58** (to be confirmed): one local database per app as the shared data layer; an app reaches another app's data only as its `titan.json` asks and you agreed; the sidebar runs a checked build with no network; Titan reads the apps' data without asking and changes it with your OK; sync waits for phase 15 and will be end to end encrypted (Electric, Zero and PowerSync aren't used because their servers read the data; Evolu is the model); `titan.ai` limited to 100 questions a day per app, only with your OK; another target as a linked app sharing `src/shared/`; the sync core with AES-256-GCM, its transport after phase 15.

## Phase 11 · The agent builder (started 22 Nov 2026)

Nothing here blocks other phases. Phase 11 is merged into `main` (22 Nov 2026) and done; run the desktop app from `main` with `pnpm dev`.

- [ ] **Try the three parts of phase 11's check:** (1) **Agents** (the **Manage** link beside "Agents" in the sidebar) → **New agent**: give it a name, a team, what it does, its tools and instructions, press **Make the agent**, then **Start a task**. (2) Ask Titan for a task with two separate parts, for example "Researcher should find X and Writer should draft Y; give me both": the task's details show **Parts handed out** and **Team talk**. (3) Ask Titan "I need an agent that …, with a skill for …": approve the card, and the agent appears in the sidebar under its team.
- [ ] **Try Compare models** (sidebar): one prompt on two to four models, with each answer's time and cost.
- [ ] **Decisions §59** (to be confirmed): agents as files with a header, built-ins cloned to change, a definition only narrows what an agent may do, parts handed to other agents (at most three at once, one level deep, their cost counted in the first task), the message bus kept on the laptop, smart routing (a fast model for the steps after the plan), Compare, Titan making agents and skills after one approval every time, and media (images and video through OpenRouter) as the next part.
- [ ] **Try images (2.7):** with the local web app running and the desktop signed in (so it uses credits), ask Titan "Make a square picture of … and save it as picture.png", approve the card, and check the file and the cost in the task's details. Models → **Images and video** picks the models. This path hasn't been tried end to end through credits yet; with the development key a real image cost $0.03.
- [ ] **Decide when to try a video clip:** a short clip can cost $0.25–$2 in credits, so none was made while building. The client, the proxy's job routes and the charging are tested with a fake provider.
- [ ] **Look at the small extras:** an image Titan makes now shows in the chat; team names in the sidebar fold up (click one) so the task list keeps its room.
- [ ] **Before production (video charging):** in OpenRouter's **workspace settings**, press **Generate signing secret** under *Webhook signing secret*, then set two settings on the production web app: `OPENROUTER_WEBHOOK_SECRET` (that secret) and `PROXY_WEBHOOK_URL` = `https://titan117.com/api/v1/videos/webhook`. The code is built and tested; it needs a public address, so it can't run locally. Until then a video is charged when the app checks on it, which it does to the end.

## Phase 12 · The QA and SEO agents (started 22 Nov 2026)

Nothing here blocks other phases. Phase 12 is merged into `main` (22 Nov 2026); run the desktop app from `main` with `pnpm dev`.

- [ ] **Add your own free Google API key for speed checks** (5 minutes): in [Google Cloud Console](https://console.cloud.google.com), pick or make a project, turn on the **PageSpeed Insights API** (APIs & Services → Library), then **Credentials → Create credentials → API key** (restrict it to that API). In Titan117: **Web search → Google PageSpeed Insights → Add**. Without it, Google's shared keyless limit is usually used up (it was when we tried).
- [ ] **Try the QA tester:** in the sidebar under **Quality**, start a task: "Test https://your-site … on up to 5 pages, save a test that …, and run it." Approve the cards. Open **QA report** and **QA findings** beside the chat and download them (PDF, Word, Excel). The saved test is in the folder you allowed (`qa-tests/`).
- [ ] **Try the SEO agent:** under **Marketing**: "Do an SEO check of https://your-site …, check its speed, and see whether AI assistants mention us for: …". The AI check costs about 1–2 cents an answer and asks first. Run it again a day later: the report says what changed.
- [ ] **Decisions §60** (to be confirmed): our own polite crawler (robots.txt kept, 30 pages by default), axe-core for accessibility (MPL 2.0, unchanged), Lighthouse not shipped (PageSpeed Insights with your own free Google key instead), saved tests that run without AI, AI visibility through OpenRouter with OpenAI, Perplexity and Google models, past audits kept on the laptop.
- [ ] **For Search Console (when you want rankings and search data, 14.5–14.6):** register our own Google sign-in app: in Google Cloud Console, **Google Auth Platform → Branding** (app name Titan117, support email, the titan117.com homepage and privacy policy), **Data access → add the scope `…/auth/webmasters.readonly`** (and tell us whether the console lists it as sensitive), then **Clients → Create client → Desktop app** and send us the client ID. If the scope is sensitive, Google's verification needs titan117.com verified, the privacy policy live, a short demo video and up to 10 days; until then up to 100 users can use it after a warning screen. Not urgent: it waits for titan117.com to be live (§52).
- [ ] **Decide on keyword data (14.7):** DataForSEO on each user's own account ($50 minimum top-up, about $0.0006 a results page) is the planned default, built after Search Console. Say if you'd rather start with something else, or skip paid keyword data for V1.

## Phase 13 · Automation (started 24 Nov 2026)

Nothing here blocks other phases. Phase 13's first part is merged into `main` (24 Nov 2026); run the desktop app from `main` with `pnpm dev` and open **Automations** in the sidebar.

- [ ] **Close phase 13's check: see the law watcher report a real change** (two visits, a day or more apart). Open **Automations → Add a web watch**: a name, the page that *lists* new acts for the law you care about, and what matters to your company. Press **Check now** (the first check only sets the starting point). Then say in plain words "Every Monday at 9, check the web watch …", approve the card, and look at the run after the page has really changed. Tell Claude what it said. A change on a real law page hasn't been seen yet; only on a test page and on a fast-moving page that isn't a law source.
- [ ] **Tell Claude which law pages you want watched by default,** and whether they open for you. EUR-Lex now works through its official RSS feeds (for example "All Parliament and Council legislation": `https://eur-lex.europa.eu/EN/display-feed.rss?rssId=162`, paste it as a watch's address). `legislatie.just.ro` didn't answer from this laptop on 24 Nov 2026: if it opens for you, tell Claude whether it has a list of new acts or a feed; otherwise tick **Read these pages in the browser** on its watch. Until that's settled, no source is built in: you pick the pages.
- [ ] **Try the new parts:** under **Ready-made schedules** add the Morning briefing (and the SEO re-audit with your site, or the weekly backup with a folder); on an agent's page (**Manage** → an agent → **Add a schedule or a trigger**) choose **When a new file arrives in a folder**, pick a folder you allowed, and drop a file in it: within a minute the agent should start and name the file. Notifications now say which agent finished and how it ended.
- [ ] **Record something yourself** (it was recorded by a page script while building, not by a person): **Automations → Record new**, give the address where it starts, do your steps in the browser window that opens, come back, name it and press **Stop and save**. Look at **Steps**, press **Run**, and check that a button that sends, pays or publishes waits for your OK. If the site signs in, add its login under **Saved logins** first.
- [ ] **Try a schedule for a recording:** "Every month on the 1st at 9, replay the recording …". Close the app over a run time and open it again: it should run once and say it caught up.
- [ ] **Decisions §61** (to be confirmed, now with items 18–21): triggers on new files in an allowed folder; the three ready-made schedules; feeds and reading in the browser for watches; notifications with the outcome; schedules run only while the app is open, with one catch-up run; every new schedule and every recording saved by an agent asks on the laptop; a scheduled replay runs without asking each time, but its final steps always ask; watch checks are free and the agent is asked only when something changed; saved logins are in the keychain and filled in only on their own site; our own recorder instead of Playwright's.
- [x] ~~**Decide how computer use is built (8.7–8.9)**~~ Decided 17 Dec 2026 in chat (decisions §89): your own desktop first, then the virtual machine. See "Computer use and desktop recordings" above.
- [x] ~~**Recording other desktop apps (8.6)**~~ Stays in V1, decided 17 Dec 2026 (decisions §89.9).

## Learning first, the talk bar and the rest of freefall (19 Dec 2026)

Decision §100. Built on Fable in two sessions; these are the readings to confirm before or while they build.

- [ ] **"Learning on top" (§100.1):** read as a Learning screen pinned in the icon column, with what Titan knows, app notes, learned tasks, skills and past tasks, and Memory and Skills moved out of Settings. Say if you meant something else, such as learning shown inside every chat.
- [ ] **Preferences remembered without asking (§100.3):** Titan saves a preference you state ("I use Edge") with Undo under your message, and never from a page, file, email or the screen. Confirm it shouldn't ask first.
- [ ] **App notes (§100.2):** only you write them; Titan may offer one after a task and saves it only with a yes. Confirm.
- [ ] **The talk bar (§100.5):** a small bar at the bottom of the screen, with Send now, Stop and Type instead, that may take the keyboard only before a task starts. Look at the screenshots when they come.
- [ ] **Read answers aloud (§100.8):** off by default, with Windows' own voices. Say if it should be on.
- [ ] **The pointing model (§100.13):** a small local model (Dexter-1) only if it runs fast enough on a Windows laptop's processor; otherwise not built. Confirm.
- [ ] **Best model by default from a benchmark:** not taken until the timing log has real numbers. Confirm.
- [ ] **Try session A on your laptop (§100 items 1–8; desktop branch `claude/d100-learning-voice`):** press the **microphone at the bottom of the icon column**, say yes to the microphone, and ask for something in Romanian (e.g. "Deschide Notepad și scrie salut"). Watch the bar show your words as you speak and close before Titan acts. Then right-click the microphone, **Type instead**, type "I use Edge", and check "Remembered: I use Edge · Undo" under your message; press Undo. Open **Learning** (the brain) and add an app note for Outlook. In **Settings → Voice** turn **Read answers aloud** on and ask a short question. Claude couldn't speak into a microphone, so none of the spoken part has been seen with a real voice.
- [ ] **Readings in session A to confirm:** a spoken request is sent without waiting the 4 seconds when you stop for 2 s after a finished sentence (Send now sends at once); Learning is the one screen pinned by default; "Learned N things this week" counts memories, app notes, learned tasks and skills, not past tasks; when a preference isn't clear ("I'd go with Edge"), one short model question decides, counted in the task's cost; Titan doesn't yet offer an app note after a task (only you write them, on the Learning screen).
- [ ] **The pointing model (§100.13), checked 19 Dec 2026:** Dexter-1 is Apache 2.0 but runs on a GPU server; its card gives 700 ms or more a step on a Mac and nothing for a Windows processor, so it is **not built**. Confirm, or say if a GPU on the laptop should count.
- [ ] **Try session B (§100.9–§100.14)** on the built app, desktop branch `claude/d100-computer-use-274ebd`: give a model key, run a computer-use task in Notepad, then press **Times** in the chat's computer-use panel and send the numbers (or run `pnpm bench:computer --real --data <your data folder>`); none of it ran on a real desktop with a real model yet.
- [ ] **Instant phrases that press (§100.10):** "press enter", "click", "type \"…\"" now run with no model call, through the same checks (a pay, order or delete control still asks). Try one on a harmless app and confirm.
- [ ] **Pointer tolerance (§100.12):** Settings → Computer use → Pointer tolerance → Assistive. If you can, try it with a head pointer, an eye tracker or a gamepad: drift shouldn't pause a task, a deliberate move should.

## Every task is recorded and gets cheaper (19 Dec 2026)

Decision §101. Nothing is built yet; these are the readings to confirm before the coding session starts.

- [ ] **See a desktop recording replay in the built app first** (§89.9): record a few steps in Excel, then replay them with no AI. §101's converters depend on it.
- [ ] **30 days, then you are told (§101.2):** every finished task keeps its steps on the laptop for 30 days. After that the Learning screen offers Keep, Learn or Delete, and nothing goes until you answer. Confirm 30 days.
- [ ] **Learning on by default, every task (§101.3):** no switch. Every finished task is learned by itself as a draft when that is free, and you see one line under the task. A draft runs by itself only after you called one run right. Confirm.
- [ ] **Learning that costs credits (§101.3):** when learning needs a model call (about $0.01 to $0.05 once), Titan asks first with the price. Say if it should instead always learn, within the task's cost limit.
- [ ] **Connected services (§101.4):** only their reading tools can be learned steps; a tool that writes or sends never is. Confirm.
- [ ] **A click at a bare point isn't learned (§101.4):** such a task is refused with the reason, and can be learned "with AI" at credit prices. Confirm.
- [ ] **How the saving is counted (§101.8):** the first run's cost × the right runs, minus what those runs cost; failed and wrong runs count nothing. Confirm this is the number you want on the Learning screen and the website.
- [ ] **Local repair (§101.7):** promised to users only after the trial shows it works. Confirm.
- [ ] **No models with refusals removed (§101.9):** Heretic is not used. Confirm.
- [ ] **The game coach (§101.11):** later, as its own decision; a review after a round by default, live only in single-player games. Say if you want it sooner.

## A busy provider and long chats (22 Dec 2026)

- [ ] **Decisions §107** (your go-ahead in chat, 22 Dec 2026). Confirm the numbers, which are recommendations:
  - a busy provider is asked again after **1, 2 and 4 seconds** (four tries at most), and never when there are no credits;
  - a chat is compacted by itself at **80%** of its model's context, and the latest **24,000 characters** stay word for word;
  - the summary is written by **the chat's own model** (your choice) and paid like a step; **without credits it is refused and the task stops** with the top-up message;
  - a user on their **own key or a local model** is not stopped when they have no credits, since that costs us nothing. Say if you want that blocked too.
- [ ] **Try it** on the built app: in a chat with a few messages, open the ring beside Send and press **Compact**; read the line it leaves in the chat and **Show summary**; then ask about something from the start of the chat.
- [ ] **Try it without credits** (a test account at 0): Compact must refuse with the top-up message, and a long chat must stop, not go on.
- [ ] **Say if you want the real-model test on GPT 6 Luna too** (about $0.05; the run of 15 Nov 2026 had it). Today's is Claude Haiku 5.5 only: `test/live/results/2026-12-22-claude-haiku-5.5.md`, 18 of 18.
- [ ] **Before release, still open from the look over the agent:** signing the installer, and the production API and update addresses (both empty in `src/main/index.ts`).

## The chat: who wrote each reply, and visuals (22 Dec 2026)

- [ ] **Decisions §108** (a plan you asked for). **All three stages are built** in the desktop app (22 Dec 2026) with the recommendations below. Read it, and its "Stages B and C are built" part for what changed from the plan, and say what to change.
- [ ] **Try stages B and C with a real model:** ask for a comparison (a table and a chart), a flow (a diagram), a plan (a to-do list), and something unclear enough that it asks you a question. Seen only on a made-up chat so far: every visual drew, and the question card took a choice. A real model choosing to use `show` and `ask_user` well has not been seen.
- [ ] **Try thinking with a real OpenRouter model** (it uses credits, so it wasn't run): pick a thinking model (Claude, Gemini, GPT-5, DeepSeek), set an effort, ask something, and open "Thinking" above the answer. Tested only against a made-up stream in OpenRouter's documented shape.
- [ ] **Choose:** send a model's thinking back to it between steps (OpenRouter recommends it for tool work; it costs input tokens on every later step), or leave it off (recommended until a task shows the need). Decisions §108.
- [ ] **Say if a question should be answerable from the phone, the web app and the channels.** Today only the laptop can answer one; elsewhere the chat only shows that it needs you.
- [ ] **Try stage A on a real chat:** ask Titan something it hands to another agent, or switch the agent yourself, and check the faces, the line where the chat changed agent, a step opened to its answer, a code block's colours and Copy. Seen only on a made-up chat so far, with no real model.
- [ ] **Choose:**
  - a chat's own avatar: its face in the Chats list only, with each reply showing its agent's face (recommended), or it keeps winning inside the chat;
  - thinking: shown folded (recommended) or not at all;
  - code colours with Shiki (MIT), loaded only when needed (recommended), or none;
  - which stage first: A (who wrote it), then `ask_user`, then the parts (recommended).
- [ ] **Say if you want channels** (several agents answering in one thread by themselves). It isn't in §108 and needs its own decision: who is asked, who pays for each answer, how agents take turns.
- [ ] **Send the second example again**, as a screenshot: what arrived was the same page twice, then an empty loading box.
- [ ] **The chat decisions of 19 Dec 2026** (model and effort in the chat, hand-over, agent faces, usage) still have no row in the decisions file; the code calls them "§102", which is now another decision. Say if they should be written as they were built.

## The coding agent, and agents working together (22 Dec 2026)

- [ ] **Decisions §109** (the plan you accepted with "Record and start"). Read it and say what to change. All seven batches are built in the desktop app; the benchmark has not been run.
- [ ] **Choose:**
  - language servers: **built as "ask once per project"** (Always is kept for the server in that folder), because on Windows nothing fences a language server in; say if it should start unasked on macOS, where Seatbelt holds it;
  - the web while coding: on for every project (recommended, and how batch 2 is built: for agents that have the web tools, and a site new to the task asks first once the job has read files), or a switch per project;
  - how many agents at once: 5 (recommended), with one budget for the group;
  - panes in the split view: at most 4 (recommended);
  - the benchmark's first run: before batches 2 to 6 are merged, so each one's gain is measured (recommended), or only at the end. It spends credits.
- [ ] **Try batch 1 on a real project** (it uses credits, so it wasn't run with a real model): put a rule in the project's `AGENTS.md` (say, "name test files `*.spec.js`"), ask for a small change with a test, and check the rule was followed; then check that the changed files were formatted after you allowed the formatter's command.

- [ ] **Try batch 2 on a real project** (it uses credits, so it wasn't run with a real model): ask for a change that needs a library's current documentation and check that it searched and read a page (a new site asks you first); ask for something with two reasonable ways and check that it asks you with options; with a service connected, ask it to read an issue from it.

- [ ] **Choose:** download `typescript-language-server` ourselves, pinned and checked, the first time it's needed (recommended). Without it a TypeScript project gets problems after each change only where you installed that server yourself; Go and Rust usually have theirs. Decisions §109, batch 3.
- [ ] **Try batch 3 on a real project** that has a language server (a Go project with gopls, a Rust project with rust-analyzer, or a TypeScript project after `npm i -D typescript-language-server`): start a coding job, allow the server when asked, and ask for a change that breaks a type; the job should notice and fix it by itself.

- [ ] **Try batch 4 (Undo) in the app:** give the coding engine a small build job in a test project; when it's done, the chat and the Code screen show "The last coding job changed N files" with **Undo**. Press it and check the files are as before; press **Put back** and check the job's work returns. Decisions §109, batch 4.
- [ ] **Confirm:** the copies for Undo are kept in the app's data folder (last 20 jobs per project, 30 days), not in the project's own git. They are on the laptop only and are not synced or backed up.

- [ ] **Try batch 5 (agents together) in the app**, in a test git project: ask Titan for something with two coding parts (for example "have the Builder add a function in one file and the QA tester write a test for it in another"). You should get one card for the group with its budget, then one card per agent to merge its files. It spends credits for each part. Decisions §109, batch 5.
- [ ] **Confirm:** 5 agents at once, and the group's budget as one task's cost limit times the number of parts. Say if the group should get less (for example a fixed amount you set in Settings).
- [ ] **Choose:** should a part's folder get the project's dependencies installed (slow, and it runs the project's install scripts), so parts can run tests there? Today it doesn't, and a part says so.

- [ ] **Try batch 6 (the split view):** drag a chat from the list into the middle, or Ctrl-click it; drag the borders; close a pane with its ×. Say what you think of one message box for the active pane (rather than one per pane), and of four standing two by two. Decisions §109, batch 6; design §5.
- [ ] **Decisions §110** (the coding engine's own prompt, 25 Dec 2026). Read it and confirm its four choices: our base prompt in place of OpenCode's; job rules from 32,000 tokens of context and no longer prompt for a larger one; the look at a page as built (your choice "checks plus a look": the job's own model describes the pictures, pages on this laptop only, every agent that codes gets it); whether to add benchmark tasks from real repositories.
- [ ] **Try the look at a page in the built app:** ask the Builder to fix or restyle a page in one of your projects and check that the chat shows "Looked at the page" and that the result is better for it. Seen working once in a test with Claude Haiku 5.5; not yet with a dev server running, nor with a model that can't read pictures.
- [ ] **The coding benchmark was run three times on four cheap models (24 and 25 Dec 2026, $1.05 in all from the development key).** Results: `test/live/results/code-bench-*.md` in the desktop repo. The tasks are too easy to tell models apart, even the six harder ones; the new prompt and hand-over rule cut the cost by 31% with the same passes. Nothing here is a reason to change the default model yet.
- [ ] **Run the coding benchmark (it spends credits):** say yes, with which model or models and how much it may spend (it stops at $3 unless told otherwise). The command is `TITAN_BENCH_CODE=1 pnpm bench:code:live`; add `TITAN_BENCH_MODELS=…` and `TITAN_BENCH_MAX_USD=…`. For a "before" number, run it once on `main` as it is now and once on the branch with batches 3 to 6. Decisions §109, batch 7.
- [ ] **Confirm:** the benchmark's 24 tasks are small projects we wrote (JavaScript and Python), not issues from real repositories as first planned. Say if a second set from real repositories should be added after the first run.

## Automations from the chat (22 Dec 2026)

- [ ] **Decisions §106** (your go-ahead in chat, 22 Dec 2026). Confirm:
  - every new schedule's card says what a run costs ("It uses AI, and credits, on every run", or "Free, no AI");
  - Titan offers a learned task or a recording instead of a paid prompt when one already does it, and **never swaps a schedule by itself**: the free one is a new schedule you approve.
- [ ] **Try it** on the built app: write "automate …" to Titan and read the card; then schedule a learned task you called right ("run … every Monday at 9") and check its run uses no credits.
- [ ] **Say if you want the button** on the Automations screen that offers the switch to the learned task once a scheduled run was learned and called right (not built).

## Computer use, faster and easier to follow (22 Dec 2026)

- [ ] **Decisions §105** (your go-ahead in chat, 22 Dec 2026). Confirm the recommended readings:
  - a task goes on **1.5 s** after you let go of the mouse and keyboard (was 3 s);
  - a reply may end the task with `done` without looking at the screen once more, when every step before it worked;
  - the open apps' names and window titles go to the model at the start of a desktop task (talk key or the computer-use start), before it asks.
  - a message you type while a computer-use task works **counts as any message of yours**: an app it names is used without a card, and a send, post, publish or submit it names is covered by your plan's yes (paying, ordering and deleting still ask);
  - the model is told to do every step it can already see in one reply (fewer requests; a step that fails still stops the rest).
- [ ] **Try it** on the built app: a desktop task in an app you use, watch the live steps, type a message while it runs, and choose something from a drop-down.
- [ ] **The benchmark on cheaper models** (`pnpm bench:computer:live` with `TITAN_BENCH_MODELS`): say whether to spend a few dollars on Haiku 5.5 and GPT 6 Luna, to decide the default model.

## We don't judge, scan or lock user content (21 Dec 2026)

Decision §102. A policy decision; the draft acceptable-use wording is in the decision section.

- [ ] **Legal review of the acceptable-use wording** (§102.4) for the legal pages: the Romanian lawyer reads the draft alongside the terms and privacy policy (added to the §41 legal review).
- [ ] **Re-check OpenRouter's current terms** (§102.5) for exactly what they require us to pass to the end user, including each model provider's Model Terms, before the wording is finalized (external-services.md, to verify).
- [ ] **Confirm the stance:** we add no content filter of our own and never scan or lock chats; the only account suspensions are for a provider or legal report, or for non-content abuse (reselling or sharing credits, attacking our service, breaking the law). Say if you want anything narrower or wider.

## A security-testing agent (21 Dec 2026)

Decisions §103 and §104. **Both agents are built** (21 Dec 2026): **Security (blue team)** — scan, fix, report — and **Red team** — active testing (IDOR/BOLA/BFLA, privilege escalation, business logic) with ownership verification and a free retest loop, all behind the permission layer and the network policy, with tests; see the desktop progress.md and PR. The red team is **locked to a local model or your own key — never our credits** — until you decide on OpenRouter below. The items left for you:

- [x] ~~**Licence-clean tooling, Step 1 (§103.4):**~~ subfinder/httpx/tlsx/nuclei and ast-grep cloned and their `LICENSE` opened 21 Dec 2026 — all MIT; rows filled in open-source-references.md. Static analysis uses ast-grep plus our own rules (no Semgrep/Opengrep); secrets use Gitleaks-style rules plus our own entropy (no TruffleHog). The optional per-language tools (bandit, gosec, eslint-plugin-security) are not shipped yet — their licence rows stay "to confirm" until they are.
- [ ] **Decide on OpenRouter red-teaming (§103.10, §104) — the one thing still open.** The red team already works on a **local model or your own key**. If you also want the red team to run on **our credits**, OpenRouter's terms (31 Aug 2026) require **written red-teaming approval** first (their model/stealth terms forbid generating malicious code). Decide whether to ask them in writing. Nothing else blocks the red team.
- [x] ~~**Ownership verification (§103.3):**~~ built — localhost/loopback always; any other host by a DNS TXT record or a file served at `/.well-known/titan117-verify.txt`, a proof kept on the laptop with a **90-day expiry**, one host at a time, no bulk. Confirm the 90-day expiry suits you (change it if not).
- [ ] **Models (§103.5), verify on OpenRouter's live catalogue:** blue-team Job 1 (triage, fix, report) on the strongest reasoning model, the user's chosen model (§40, credits fine); red-team Job 2 on a local or own-key model. **DeepHat** (the security-tuned offline model) is **not shipped** — only third-party GGUFs with unclear licences exist, so §4 keeps it out until a clean MIT/Apache GGUF appears; the red team runs on any listed local model or your own key meanwhile. Say if that's fine, and whether the recommended cloud model names are still live.
- [ ] **See both agents working and confirm the framing:** in `pnpm dev`, run the **blue team** (scan + recon + report) on your own repo and a local site, and the **red team** against a local deliberately-vulnerable app (e.g. OWASP Juice Shop or crAPI) with a local model — verify ownership first, see a finding and the free retest, and confirm the report is the customer's own self-assessment, generic, no outside firm's name, with the honest limit (§103.8): it does not replace a signed named-firm pen test — it lowers how often you need one and catches regressions. Public positioning stays "you choose the model, including private and offline ones", never "uncensored AI".

## Phase 14 · Marketing and video (started 24 Nov 2026)

Nothing here blocks other phases. Merged into `main` (24 Nov 2026); run the desktop app from `main` with `pnpm dev` and open **Marketing** in the sidebar.

- [ ] **Your development profile's brand kit was overwritten on 24 Nov 2026.** A check of the Marketing screen meant for a throwaway profile ran in yours (Electron took its data folder from Windows, not from the setting the script changed). Its 12 test posts and one test memory were removed the same evening; the brand kit now holds the test bakery ("Brutăria Ana", `#b45309`), and whatever kit you had before (on the Apps screen) couldn't be recovered. Open **Marketing → Brand kit** and put yours back, or clear it. The welcome dialog's **Skip setup** may also have been pressed there. The script now uses its own profile, checked.
- [ ] **Close phase 14's check: publish a real post from its reminder on two platforms.** Ask the Marketing agent for a few posts, mark two **Ready** for a few minutes from now (one for LinkedIn, one for X), wait for the "Time to post" notification, press **Copy and open**, post it on the platform, then **I posted it**. Tell Claude whether X and LinkedIn opened with the text filled in (neither address is in their public docs). The phone's share sheet half waits for the phone app (phase 15).
- [ ] **Decisions §111** (to be confirmed, 25 Dec 2026): designed scenes written as pages beside the six free layouts, fixing one scene by pointing at it, the five steps with one approval, word-timed captions, four looks of our own. Say yes or change: no GSAP; screenshots first for capture; whether we ever post for the user; which voice and whether it may be paid; the model and limit for the benchmark's real runs. Batches 1 to 3 (page scenes in the engine, the fixed clock, the check; fix this scene and hand edits in the editor; the five steps with one approval and the four looks) are built. Batch 4 (captions timed to each word, four caption styles) is built too. Then say "proceed with batch 5" (capturing a part of a page, pictures that fill the frame and move, transitions).
- [ ] **Watch the captions (25 Dec 2026):** open a promo video in the editor with the voiceover and captions on, press play, and try the four caption styles (with no scene selected: **Caption style**). Pictures of each are in the desktop repo, `test/bench/video/batch-4-2026-12-25/`. Say which style Titan117's own videos keep.
- [ ] **Confirm no Whisper for caption timing (decisions §111, batch 4):** Windows' voice tells us when each word starts. Where a voice doesn't (the Mac), the words are placed by the sound's pauses instead of running Whisper (a model download, seconds a line). Say yes, or that the Mac should use Whisper.
- [ ] **Try batch 5 of decisions §111 with a real model:** ask the Video maker for a video that shows your pricing. It should ask once to capture the pricing part of the page (`page_capture`), show it filling the frame, and move to each plan as it is named. Then, in the editor, try "Full frame", "The camera moves to" and "Between scenes" on a picture scene.
- [ ] **Confirm our own transitions (decisions §111, batch 5):** Fade, Cut, Slide, Zoom and Wipe are drawn by us, one scene leaving before the next arrives. HyperFrames' shader transitions (Apache 2.0, two scenes on screen at once) were not copied; say if you want them.
- [x] **The paid video benchmark was run on your yes (26 Dec 2026):** Haiku 5.5 and GPT-6 Luna, $0.06 spent. Results in decisions §111, "Batch 6, the first paid run".
- [ ] **Watch the benchmark's videos with sound** (desktop `test/live/results/video/bench-live/`): the voice and the feel can't be scored from still frames.
- [ ] **Confirm the plan to go past HyperFrames (decisions §112, 26 Dec 2026):** nine batches; seven are built (the method, the length, the natural voice, ready parts, our own timeline, the review, matched cuts). Music waits for your choice of a source; the measured comparison waits for your yes to a paid run.
- [ ] **Listen to the four music beds and confirm where music comes from (decisions §114, built 27 Dec 2026):** on the laptop, `titan117-desktop/test/live/results/video/music-steady.wav`, `music-drive.wav`, `music-soft.wav`, `music-bright.wav`, and the 8-second `with-music.mp4`. They are made by our own code, so there is no licence to worry about; nobody has heard them yet. Say (1) whether they are good enough to be on by default, and (2) whether you also want bundled licensed tracks or a paid music model, each a decision of its own.
- [ ] **Look at the fifty new video parts, and say whether to pay for a test video (decisions §113, built 27 Dec 2026):** the parts are built and pass the check, but no model has made a video with them. (1) Look at the frame sheets on the laptop in `titan117-desktop/test/live/results/video/` (`app-b.jpg`, `app-c.jpg`, `w1.jpg`, `w2.jpg`, `p1.jpg`, `p2.jpg`, `b1.jpg`, `b2.jpg`) and say which parts look weak. (2) Say yes or no to one paid run in the app (a 15-second video with real screenshots; about $0.05 with GPT-6 Luna, about $2.50 with Claude Fable 5.2; the OpenRouter key had about $2.70 left on 26 Dec).
- [ ] **Allow a paid run of the new Video maker (decisions §112.9):** nothing built on 26 Dec has been tried with a real model: whether it reaches for the parts, reviews the video and makes a better one is not known. The benchmark's four jobs on Haiku cost about $0.03 the first time; with a natural voice a few cents more.
- [ ] **Raise the development OpenRouter key's limit, or say which model to use (26 Dec 2026):** the key has $2.95 left of $40. One 15-second video costs about $2.50 on Claude Fable 5.2 or GPT-6.3 Astra at High effort. The Fable video is made (`titan117-desktop/test/bench/video/demo-fable-2026-12-26/`); the Astra run stopped unfinished at $2.29 because of a fault in the script that drove the app, so the two models are not compared yet.
- [ ] **Look at the thirteen ready parts and say what is missing (decisions §112.4):** desktop repo, run `pnpm eval:video-scenes`, then open `test/live/results/video/part-*.jpg` (five frames of each part in each shape) and `review-*.jpg`.
- [ ] **Confirm the Bold look changes scenes with Push (decisions §112.7):** it was Wipe; a video keeps whatever it chose itself.
- [x] **Say yes to a paid voice test (decisions §112.3):** done 26 Dec 2026, $0.025.
- [ ] **Listen to the fourteen voices and pick one (decisions §112.3):** desktop repo, `test/bench/video/voices-2026-12-26/` (fourteen MP3 files, the same lines; $0.088 in all). Inworld's and Microsoft's give no word times, so captions would be timed by estimate with them. Say which, or name another voice to try.
- [ ] **Confirm the voice rules (decisions §112.3, built 26 Dec 2026):** the natural voice is the default whenever credits or your own key can pay for it (about a cent a short video, named in the script's approval), with the laptop's voice otherwise; each look has its own voice; the brand kit can keep one.
- [ ] **Allow one real video with the natural voice (decisions §112.3):** the first real call from the engine, about $0.03 with Haiku. It also shows whether the sound's speed is right.
- [ ] **Decide on GSAP (decisions §112.5):** it is kept out, because its licence isn't open source, and scenes have a timeline of our own with the same names (built 26 Dec 2026). Say if you'd rather have a lawyer read its licence.
- [ ] **Decide where music comes from (decisions §112.8):** tracks with a licence we can ship, the user's own file, or a paid generator.
- [ ] **Decide the Video maker's default model (decisions §112.9):** a stronger model is about twenty times Haiku's price; the benchmark can compare them once you allow the run.
- [ ] **Decide how many questions one video may ask (decisions §111.4):** today reading the site and every page capture ask, beside the script's approval. One way: the script's approval also covers the captures it names.
- [ ] **Decide whether the script's approval should ask when the questions are off (decisions §111.4 and §93):** the app ships with the questions off, so today a new user's Video maker shows the script and goes on without waiting.
- [ ] **Confirm one approval for a video (decisions §111, batch 3):** once you approve a script, the Video maker builds and saves that video without asking again, as long as it says exactly the lines you read, in the shapes and folder shown. Before, saving the file asked too. Say yes, or that the file write should still ask.
- [ ] **Look at the four looks (25 Dec 2026):** Clear, Bold, Calm, Lively. In the video editor, with no scene selected, choose a look and watch the preview; `pnpm eval:video-scenes` also writes `test/live/results/video/look-*.jpg`. Say which the Titan117 brand keeps, and what a look should change more (today: grounds, heading weight, and how designed scenes move).
- [ ] **Decide whether scenes are built by several agents at once (decisions §111.4):** today one Video maker writes every scene and checks them together. Separate agents would be faster on long videos and cost more; their shared budget would have to be part of the script's approval.
- [ ] **Try "Fix this scene" (25 Dec 2026):** open a promo video in the editor (**Marketing → Promo videos → Open the editor**), select a scene, drag on the preview to mark what is wrong, write what should change and press **Ask the Video maker**. This is the first time the agent's part runs with a real model, so it spends credits: pick the model first. Check that old and new show side by side and that nothing changes until you choose. On a designed scene, click a piece of text and retype, resize or drag it.
- [ ] **Confirm the rule (decisions §111, batch 2):** an agent never changes a saved video's scene on its own; it hands back a proposal and your choice in the editor is the approval.
- [ ] **Watch a designed scene (25 Dec 2026):** in titan117-desktop run `pnpm eval:video-scenes` (free: no model, no network), then open `test/live/results/video/designed-scenes.mp4` (a title, a designed scene, an outro) and the `scene-sheet-*.jpg` pictures the check gives an agent. Say whether the check should be stricter or looser about anything.
- [ ] **Watch the video baseline and pick what to improve first (24 Dec 2026):** the first benchmark video of Titan117 is in the desktop repo, `test/bench/video/baseline-2026-12-24/` (open `index.html`). Listen to the voice, which wasn't judged. Say which improvements come first, and whether the Video maker may make the same video with a real model (it spends credits; name the model and a limit).
- [ ] **Make a promo video from your own site:** **Marketing → Make a promo video from the site**, or ask the Video maker. Watch the files in `videos/`, and say what to change in the look (the scenes are ours and easy to change).
- [ ] **Decide the video engine (decisions §62.6–7, changes §15):** our own engine in the laptop's browser instead of Revideo or Motion Canvas with FFmpeg, so nothing is shipped or downloaded. Say yes, or that you'd rather ship an LGPL FFmpeg of our own (more formats and effects later, a build to keep per system).
- [ ] **Decisions §62** (to be confirmed): the two agents and the new tool group; the brand kit's new fields, read from your site and kept in shared memory; posts as packages with Copy and open and I posted it, never posted for you; drafts first, reminders only for ready posts, once each, not after three days late; .ics and .csv exports; the platform limits we checked and the ones still to verify (LinkedIn 3,000; Facebook 5,000 is ours).
- [ ] **Try the ad drafts with your own Google Ads account:** on **Marketing**, press **Draft ads** and describe one campaign. Open the `.tsv` file in Google Ads Editor (**Account > Import > From file**) and tell Claude whether every column was recognised and whether the campaign, ad and keywords arrived **paused** (Google's pages don't say it in so many words). Don't post the changes unless you want to.
- [ ] **Try the rest of the second part:** mark a post **I posted it**, type in its likes and clicks, then **Report for this month**; **Find leads** with a kind of business near you (it makes a spreadsheet, sends nothing); **Watch reviews and mentions** with your Google reviews page; **Make a landing page** for one offer.
- [ ] **Decisions §62.15–§62.19** (to be confirmed): results typed in by you, never read from the platforms; tracked links on posts; ad drafts as a paused Google Ads Editor file and a Meta sheet, with no ad account touched; lead finding only from what businesses publish themselves; review watching and landing pages through the Web watcher and the Builder.
- [ ] **Set up newsletters with your own email provider (decisions §63), then send a real one:**
  1. Make a **Brevo** account (it has a free plan) or a **Postmark** account (ask Postmark to approve a **broadcast stream**; its free plan is 100 emails a month).
  2. In the provider, add your sender address **on your own domain** (not Gmail or Yahoo) and authenticate the domain: add the DKIM (and Brevo's or Postmark's) DNS records it shows you, plus an SPF record and a DMARC record (`v=DMARC1; p=none` is enough to start) at your domain's DNS.
  3. In Titan117: **Marketing → Newsletters → Sending set-up**: choose the provider, paste its API key, fill in the From name and address, the reply-to (your own address: tests go there) and your company's postal address; for Postmark, the broadcast stream's ID. Press **Check the set-up**: every line should be ✓.
  4. Make a list with only yourself (and a colleague) on it, ask the Marketing agent for a newsletter, press **Send a test**, look at it in your inbox and on your phone, then **Send**. Click **Unsubscribe** in the email, then **Read unsubscribes back**: you should show as unsubscribed.
  5. Tell Claude what you saw: did Brevo add a footer of its own, and did your mail app show a one-click "Unsubscribe" next to the sender (the List-Unsubscribe header)? Neither is stated on the providers' developer pages.
- [ ] **Try a welcome sequence:** ask the Marketing agent for one, approve it, then add yourself to the list (a new address): the first email should arrive within an hour while Titan117 is open, and the next on its day.
- [ ] **Let Titan117 read your sites' visits:** in Cloudflare, **My Profile → API Tokens**, edit the token you gave Titan117 and add the permission **Account → Account Analytics → Read**. Publish a site again from the Apps screen (counting starts with that publish; it's on unless `site.config.json` says `"analytics": false`), visit it from your phone, and a few minutes later ask the Marketing agent "how many visits did my site get?".
- [ ] **Try the video studio:** ask the Video maker for a promo with one or two AI clips (each asks first and costs credits; say "push-in" or "drone" for the camera), or give it your own MP4 footage from an allowed folder.
- [ ] **Decisions §63** (to be confirmed): Brevo and Postmark only for now (SES and Mailgun later); lists on the laptop with consent words; a test before every send; a From address on your own domain; sequences only for new subscribers; visits counted in your own Cloudflare without cookies, on by default for published sites; clips and camera moves in the video studio (the drag-and-drop editor built 17 Dec, §87).
- [ ] **Try the timeline editor (decisions §87):** desktop branch `claude/video-timeline-480b41` (not merged yet), `pnpm dev`. Ask the Video maker for a promo, or press **New video**, then **Marketing → Promo videos → Open the editor**. Drag a scene to move it and its right edge to change its length; on a clip, drag its left edge; select one and change its words; Delete, then Ctrl Z; Space to play (listen for the voiceover: not heard yet); Save, then **Versions** and open an older one; **Make the video** and watch the file. Tell Claude what feels off, and whether a clip in the made video looks a frame late (§87.11).
- [ ] **Decisions §87** (to be confirmed): our own editor instead of OpenCut, drawn by the video's own engine; scenes and the voiceover on the timeline, **no music track yet** (say if you want one: it needs music we may use); every save a version, the last 40 kept on the laptop; leaving the editor saves; **Make the video** from the editor asks only where to save, with no approval card, since it is your own click.

## Step 2 · Confirm the decisions (about an hour of reading)

All confirmed by the owner on 18 Nov 2026 (decisions §44–§51), with one addition: Titan searches in the browser when asked to search on Google or another engine (§44.12).

- [x] **§44, web search and artifacts:** credits search through OpenRouter's search tool on Exa (about 1 credit a search); own keys for Exa, Tavily and Brave; **Serper dropped** (scraped Google results); Brave results never cached (their terms); **robots.txt respected for single pages too**; a 15-minute cache in memory; deep research with 60 steps, 30 minutes and $2; artifacts change without asking (every version kept); PDF through Electron's print; share links for anyone with the link (5 MB each, 100 in all, 30 a day); Mermaid's ELK layout left out (EPL or GPL).
- [x] **§45, error reports:** sent through our web app (not the phase 15 bridge); any signed-in device, 20 a day; the home folder shown as `~`; "send automatically" at most once a minute; native crash dumps never sent.
- [x] **§46, setup and health:** the three-step first-launch wizard; your chosen uses decide what the checklist asks for; the health check doesn't try search keys (that costs a search); disk warning under 10 GB, problem under 2 GB.
- [x] **§47, offline:** noticed from failed requests plus a check every 20 seconds; cloud tasks stop and offer a local model; dropped connections aren't error reports; reports and the licence lease catch up when back online.
- [x] **§48, keep awake, checkpoints and notifications:** tasks resume by themselves at most twice within an hour; an unfinished step is answered "not run to the end", never repeated silently; notifications only when the window is in the background.
- [x] **§49, the Windows installer:** no CUDA back end (Vulkan covers NVIDIA, AMD and Intel); trimmed to 693 MB installed, 211 MB to download (235 MB with Microsoft's runtime); Microsoft's runtime installer run only when needed.
- [x] **§50, phase 4 leftovers and auto-update:** ZIP downloads; the browser tool never downloads programs or scripts, 200 MB at most; comments on shared pages open to anyone with the link (100 a day per page; you can hide them); auto-update off until signing and an update address exist.
- [x] **§51, the folder agent (phase 6):** document folders read-only for agents by default; reading in Node only (no Python: Docling and MarkItDown not used); citations by page, or by section heading for Word; search with word stems plus meaning (multilingual-e5-small, MIT, about 120 MB downloaded once); a task that touched a local-models-only folder never goes back to a cloud model.
- [x] **OCR for scanned documents:** decided 20 Nov 2026: the language files ship inside the app (decisions §51.8). Built the same day.
- [x] **Phase 5 started before phase 4's check passed**, at your request on 15 Nov 2026: confirm that stands.
- [ ] **The repos go private** (decided 20 Nov 2026; no rush). Your contribution graph keeps counting the commits if "Private contributions" is on in your GitHub profile settings; others see only the counts, not the repos.

## Step 3 · Try it yourself (an afternoon)

All of it runs on this laptop: the web app from the "web" preview (port 3100) against the development Convex deployment, the desktop app from source (`pnpm dev`), Stripe in test mode. Done by the owner on 19 Nov 2026: everything below worked, except two things fixed the same day (the full-screen artifact panel showed only its toolbar; read aloud had no controls, now Pause, Resume, speed and Stop). Signed in to the desktop app with your plan:

- [x] **Phase 4's check (closes phase 4):** turn on Deep research, ask for a real report (for example "Research e-invoicing rules in Romania"), download it as PDF, Word and Excel, press Share, open the link in a browser, leave a comment and send a test report with the Report button. Then, in the app, see the comment, reply, and try "Apply with Titan".
- [x] **Report a problem:** send one and check a `T117-…` reference appears.
- [x] **Turn off Wi-Fi** with the app open: the Offline banner, a cloud task stopping with "Continue with … (local)" (download a local model first), and both clearing when Wi-Fi is back.
- [x] **A notification:** start a task, switch to another window, wait for "Titan finished".
- [x] **Phase 6's check (the folder agent):** turn on a folder of your own real documents (contracts, invoices, offers) in Documents, ask questions whose answers you know, and see that the answers cite the right file and page. Also mark a folder "Local models only" and check that a cloud model task stops and offers a local model.
- [ ] **Sign in with GitHub in the app** (Code screen → GitHub → Sign in with GitHub, enter the code on GitHub's page), then **Choose repositories** for the ones Titan may open pull requests in. Ask Titan for a small change in one of them and a pull request.
- [ ] **Try your own coding tools, if you use them:** install Claude Code (and sign in with `claude auth login`), then on the Code screen choose it as the engine for a job. Codex, Cursor's agent and Grok work the same once turned on there (experimental). Also add one of your servers under Your servers and ask Titan to run `uptime` on it.
- [ ] Search with your own Exa, Tavily or Brave key, if you have one (optional).
- [x] The microphone button with your own microphone (phase 3).

## Step 4 · Accounts and services

- [ ] **Phase 5's check needs** (noted 20 Nov 2026), besides the certificate below: a Mac to build and test on; a clean Windows machine (a virtual machine is fine) to run the install from download to first task; and the 14-day offline test (the app works offline, then locks on day 15). Local first: none of it is urgent.

- [ ] **Clerk Pro, two-factor required for staff, then remove `PORTAL_TWO_FACTOR`** (decisions §37). Unblocks the portal's error-report screens (phase 5) and later remote control (phase 15). **Waits** (owner, 20 Nov 2026): nothing is paid for until the app runs locally without issues.
- [ ] **Where updates are published** (an HTTPS address for signed releases, for example a GitHub release or our own storage); then set `PRODUCTION.updateUrl` in `src/main/index.ts` of the desktop app.
- [ ] Once signed: **install on a clean Windows** (a virtual machine without the Visual C++ runtime) to see Microsoft's runtime step run.
- [x] ~~Register our GitHub App~~ Done 21 Nov 2026: "Titan117 by EcotechCore", device flow on, client ID in the app.
- [ ] Mailboxes `support@`, `privacy@` and **`abuse@titan117.com`** (the Digital Services Act contact point for shared pages), or change the addresses in `apps/web/content/legal.ts`.
- [ ] Stripe: the terms address in public details and "Successful payments" customer emails on, then switch on `STRIPE_REQUIRE_TERMS`.
- [ ] Hard spending caps on our OpenRouter account and every paid provider, alerts at 50% and 80% (guardrails §3).
- [ ] A separate domain for shared pages, so shared content never runs under titan117.com (decisions §44).
- [ ] Read access to `@ecotechcore/titan117-shared` for the desktop and portal repos (when they first install it).

- [ ] **Phase 15, remote control and chat channels (decisions §64)** (added 25 Nov 2026):
  - [ ] **Confirm or change §64**, above all: encryption without libsodium (item 3), the second factor read from Clerk's session token in a Convex action (item 4, which also fixes the portal's staff check), the phone app as an installable web app first (item 10), and **WhatsApp through a Worker in your own Cloudflare account** (item 12; Meta only delivers to a public address).
  - [ ] **Clerk Pro** with two-factor (above): remote control can't be switched on without it. For a passkey to count as the second factor, Clerk's API version 2026-08-20 or later.
  - [ ] **A Telegram bot of your own** for the live check: in Telegram, message @BotFather, `/newbot`, pick a name; paste the token into the app's Telegram card when it's built (never into a chat with us or a file).
  - [ ] **Phase 15's check, once Clerk Pro and the bot are ready** (the build is ready for it): run the web app and the desktop app against the development Convex (`npx convex dev` in `packages/backend` puts the new functions there), sign in on the laptop, Remote control → **Switch on** and confirm with your second factor, **Pair a phone or browser** and scan the QR with your phone, check the codes match and click **Allow**; connect your bot on the same screen and **Link my chat**; then start a task from the phone's `/remote` page that writes a file, and tap **Approve** in Telegram. Also try a laptop-only one (for example "make a new agent"): the phone and Telegram say it must be approved on the laptop.
  - [ ] **Until Clerk Pro, to try it in development only:** `REMOTE_TWO_FACTOR=off-until-clerk-pro` in the development Convex's environment skips the second factor. **Never in production; remove it once Clerk Pro is on** (decisions §64.17).
  - [ ] **Your phone** for the check: open the web app's Remote page, pair it with the laptop, add it to the Home Screen and allow notifications; then start a task from it and approve it in Telegram.
  - [ ] **Confirm or change §70** (added 2 Dec 2026), above all: a reply from the Remote page makes the task ask again, whatever was always allowed in it on the laptop. In the phone check above, also choose an agent and a model, and reply in a finished task.
  - [ ] **Web Push keys:** run `node scripts/vapid-keys.mjs` in `titan117-web`, then in `packages/backend` `npx convex env set VAPID_PRIVATE_KEY <value>` and `npx convex env set VAPID_PUBLIC_KEY <value>` (development now, production later). Without them the Remote page offers no notifications.
  - [ ] **On your phone:** open `/remote`, add it to the Home Screen (on iPhone: Share, then Add to Home Screen), open it from there and tap **Turn on notifications**; check a push arrives when a task needs you, and a "Time to post" card opens the share sheet with the picture.
  - [ ] **Slack (optional):** on api.slack.com/apps make an app From a manifest (the Remote control screen gives it), an app-level token with `connections:write`, install it, paste both tokens, **Link my messages**. Check Slack's free plan allows it.
  - [ ] **Discord:** read Discord's Developer Policy and Developer Terms in your browser (our reader is refused) and say whether a bot of your own for your own laptop is fine; then Discord gets built like Slack.
  - [ ] **For WhatsApp later:** a Meta Business account, a phone number that isn't on the WhatsApp app, and your Cloudflare account. Meta charges service messages after 1,000 free a month per number (since 1 Oct 2026).
  - [ ] **Decide the alert email:** a "Revoke all" link by email needs a sending service of our own (we send no email today). Leaning: skip it in V1; Revoke all stays on the laptop, web and phone.
  - [ ] **For the native phone app later:** Apple Developer Program and Google Play developer accounts.
- [ ] **Phase 15, the rest: sync between laptops, conversations and the second factor (decisions §65)** (added 26 Nov 2026):
  - [ ] **Confirm or change §65**, above all: **conversations carried between laptops** (finished ones travel; writing in one on another laptop carries it on there; files and settings stay put), sync as its own switch apart from remote control, a new laptop let in only after the code is checked on both, and the two categories of laptop-only approvals your phone may answer after a second factor (**Sending, publishing and deleting**, and **Commands that always ask**). Agents, schedules and standing instructions stay laptop-only always.
  - [ ] **Try sync on your two laptops** (the build is ready for it): both signed in to the same account against the development Convex (`npx convex dev` in `packages/backend`), Remote control → **Sync between my laptops** → **Switch on** on the first, then on the second; on the first, check the code and **Allow**; on the second, check the same code and **It matches**. Then add a record in a sidebar app both laptops have, and finish a short task: both should appear on the other laptop within a minute, the task marked "from <laptop>". Write in that task on the second laptop and check it carries on there.
  - [ ] **Once Clerk Pro is on, the second factor for a remote answer:** on the laptop switch on **Sending, publishing and deleting**, ask for something that deletes a file, and on your phone's Remote page tap **Approve with your second factor**.
  - [ ] **Staff:** the portal's staff check now works through Convex (decisions §65.8); with Clerk Pro, signing in to the portal with your second factor admits you for 8 hours. `PORTAL_TWO_FACTOR=off-until-clerk-pro` in the **development** Convex's environment skips it until then; never in production, and remove it with Clerk Pro (it goes away together with the portal's own switch).
  - [ ] **Slack, if you made the app before 26 Nov 2026:** add the `files:read` scope under OAuth & Permissions and reinstall, so files you send the bot are saved.

- [ ] **Phase 16, the marketplace and add-ons (decisions §66)** (added 26 Nov 2026):
  - [ ] **Confirm or change §66**, above all: tool add-ons in **QuickJS** (WebAssembly) rather than a Node program, since Node 24's permission model can't block the network (item 1); the index from the GitHub topic **`titan117-addon`** read by Convex without a token, so at most 20 new or changed repositories an hour (item 3); OSV's public API for the dependency scan, which sends package names and versions (item 5); installing asks on the laptop every time, never remotely (item 5); the text check on commands and scripts that name Titan117's own folders, which a determined script can get around on Windows (item 15).
  - [ ] **Make an example add-on repository** (needs your OK to create it under EcotechCore or your account): a public repository with the topic `titan117-addon`, a `titan.json` and an `agent.md`, so the marketplace lists something real and phase 16's check can install a community agent and an app template from GitHub rather than from the harness. Claude can prepare the files; creating the repository is yours.
  - [ ] **Try it in the app** (from `main`, `pnpm dev`): Add-ons → paste a repository → Check it → read the card → Install. Then ask Titan "I need a tool that …" and approve the card. Try `--safe-mode` once. Once something is listed and the app is signed in: rate it on Add-ons and see the stars and install count on `/marketplace`; push a new commit to it and use **Check for update**.
  - [ ] **Later, if the marketplace grows: a GitHub token for the index** (a fine-grained token with public read only, kept in Convex's environment; the index doesn't read one yet). Without it the index reads at most 20 new or changed repositories an hour, within GitHub's limits for anonymous calls.
  - [ ] **The portal's marketplace screen** (verify at a commit, take down, reports) waits for the portal's staff screens (decisions §66.25): Convex must first trust the **staff** Clerk application (switch on the Convex integration in the staff Clerk dashboard and give Claude its Frontend API URL for Convex's environment). The Convex functions are ready. Say when the portal's screens should be built.
  - [ ] **Decide on GitHub's "Administration" permission** (decisions §66.23): without it, publishing can't set the `titan117-addon` topic and forking goes through GitHub's own page; with it, the app could also delete repositories. The recommendation is to leave it off.
  - [ ] **Try publishing once** (signed in with GitHub on the Code screen): ask Titan for a small tool, then "publish it to my GitHub as …"; add the topic on the repository's page and see it on `/marketplace` within the hour.

## Step 5 · Legal and business (before launch)

- [ ] Company details on the legal pages: registered name, registration number, VAT number, address (`apps/web/content/legal.ts`).
- [ ] The Romanian lawyer's review of the legal pages, now including the content rules, takedown process and **comments** for shared pages.
- [ ] **Stripe's written OK** that our credits are allowed (before live mode).
- [ ] The trademark lawyer's short opinion, then file the EU trademark "TITAN117" in classes 9 and 42 (decisions §33.7).
- [ ] One resale rule for every paid service other than OpenRouter (open decision 5; the default today is the user's own account, §31).
- [ ] **Videos for the website's home page and Learn lessons** (placeholders since phase 2), or say who makes them.
- [ ] **The licence review before launch includes OpenCode's program:** OpenCode is MIT, and its Bun runtime contains JavaScriptCore (LGPL-2), shipped unchanged with its notices (decisions §53.1).
- [ ] **The licence review also covers the app builder's downloads** (decisions §56): Node.js (MIT) and npm (Artistic 2.0 with permissive packages), and the test browsers Playwright downloads itself: Firefox (MPL 2.0), WebKit (LGPL 2 and BSD) and its ffmpeg (LGPL 2.1). All are downloaded to the user's laptop unchanged and run as separate programs; we ship none of them.
- [ ] Visual C++ redistributable: shipping it is allowed under a Visual Studio licence (Community is free for small companies); confirm one is in place. Already fetched with your OK: 14.44.35211, signed by Microsoft.

## Step 6 · Waiting on vendors

- [ ] **Not needed now; only when the one inbox (3.6) and Google Docs downloads (17.25) are built.** Google's app verification for Gmail, Calendar, Drive and Docs, and Microsoft's publisher verification for Outlook. Both are free; what decisions §27 avoids is Google's *paid* yearly security assessment, not this verification. It's needed only because Titan signs in to Gmail through our own Google app for every user (unverified: a warning screen and at most 100 test users). Until then Gmail works through IMAP with an app password, and testers use Google's testing mode.

## Step 7 · Before external testers and the public beta

- [ ] **Production, postponed (decisions §52):** a Clerk production instance on titan117.com with its webhook to Convex production's `/clerk`; Convex production's environment (`CLERK_FRONTEND_API_URL`, `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SIGNING_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PROXY_SECRET`, `LEASE_PRIVATE_KEY`, `SITE_URL`); Stripe live mode after their written OK (`node scripts/stripe-setup.mjs --webhook <production site>/stripe`); a Vercel project from `titan117-web` (root `apps/web`) with its keys and titan117.com. Then Claude runs the Convex production deploy and checks the live routes.

- [ ] macOS: a Mac to build and test every phase so far, including OpenCode inside Seatbelt (decisions §55.10).
- [ ] **Our own redraw of the eyes logo** before the beta (open decision 3, decisions §9), so the mark is ours before the trademark is filed.
- [ ] Clerk production instances on our own domain; production web and Convex addresses and the production lease key in the desktop build (phase 18).
- [ ] An OS sandbox for commands on Windows, revisited (decisions §43.1).
- [ ] The external penetration test; critical and high findings fixed (phase 18).
- [ ] Node's built-in SQLite against better-sqlite3, revisited (§38).

## Done

- [x] OK to download Microsoft's Visual C++ redistributable (15 Nov 2026).
