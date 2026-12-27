# Open-source references

17 Oct 2026. The best open-source projects to learn from or build on, per feature area and phase. Before building a phase, read the references listed for it. Feature numbers point to the [feature map](brainstorming-feature-map.md); phase numbers to the [roadmap](../01-launch-roadmap-v1.md).

## How to use this file

- **Where the code lives:** clone each project into **`D:\Officials\titan117-references\<area>\<project>`** on the desktop PC or **`C:\Users\dniss\Officials\titan117-references\<area>\<project>`** on the laptop, next to the three repos but outside them (a local folder, never pushed), so reference code never ends up in them by accident. The "Folder" column below is the path inside that root.
- **Pin it:** shallow-clone (`git clone --depth 1`), then write the commit into the project's row (the **Commit** column). Update deliberately, not by habit. **Clone per phase, just before it starts**, not everything at once. (The 53 study repos, about 7 GB, downloaded on 17 Oct 2026 are no longer on this machine; the commits and licence checks recorded below are still valid.) On Windows, clone with `-c core.longpaths=true` (n8n and Twenty need it).
- **Licence first:** open the project's `LICENSE` file and fill in the **Licence checked** column before reading code to copy. Rows marked *to check* below are what we believe, not confirmed.
- **Reuse rule (decisions §4):** MIT, Apache 2.0, BSD, ISC: copy and adapt, keep notices, add a row to the sources list. **MPL 2.0:** use as a library unchanged; changes to its own files must stay MPL. **GPL, AGPL, fair-code, source-available:** ideas only, or run unchanged as a separate program.
- **Treat it as untrusted:** read it, don't run it. No `npm install` or install scripts in the reference folder; if a project must be run to understand it, do it in a VM.
- **Notes per project:** add a `NOTES.md` next to each clone: what it does well, the key files, what we take, what we don't. That's the "better data" for when we build.

Legend for **Use:** **Code** = we may copy and adapt; **Lib** = we use it as a dependency; **Ideas** = study only.

---

## Closest products (read these first)

The projects most like Titan117: local-first desktop apps (Electron) that run persistent AI agents on the user's machine. Grok Bot, the managed cloud service from xAI that both describe themselves as alternatives to, is closed source.

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [milind-soni/OpenMausBot](https://github.com/milind-soni/OpenMausBot) | Agents as chat contacts, each with its own model, memory, computer and apps; local harness server on 127.0.0.1; Electron app, onboarding, companion app | Apache 2.0 | Code | `closest/openmausbot` | Apache 2.0, except `enterprise/` (separate licence, see `LICENSING.md`): don't copy from enterprise | `988e15ceb090` |
| [nightly-labs/openbot](https://github.com/nightly-labs/openbot) | Persistent agents you tag like teammates; many agent back-ends; marketplace; Electron app | PolyForm Noncommercial | Ideas | `closest/openbot` | PolyForm Noncommercial 1.0.0: no commercial use, ideas only | `1f65659de93c` |
| OpenClaw (phase 3 below) | General agent with tools, skills and chat channels | MIT | Code | `titan/openclaw` | see below | see below |
| Goose (phase 1 below) | Desktop agent app with MCP | Apache 2.0 | Code | `core/goose` | see below | see below |

**Note:** OpenMausBot's main idea is running the user's installed Claude, Codex or Grok command-line agents with their existing logins. For Titan117 that conflicts with decisions §3 (no sign-in with chat subscriptions), so we take its architecture and UX, not that part.

## Phase 1 · Engine core

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [electron/electron](https://github.com/electron/electron) | The shell; security checklist, utility processes | MIT | Lib | `core/electron` | | |
| [electron-userland/electron-builder](https://github.com/electron-userland/electron-builder) | Packaging, signing, `electron-updater` auto-update | MIT | Lib | `core/electron-builder` | | |
| [block/goose](https://github.com/block/goose) | Desktop agent app with MCP built in: agent loop, tool permissions, Electron UI | Apache 2.0 | Code | `core/goose` | Apache 2.0 | `bfcc6ee6f1ee` |
| [vercel/ai](https://github.com/vercel/ai) | Model abstraction, streaming, tool calls, MCP client. Not used in phase 1 (our own small OpenRouter client, decisions §38); a candidate again for phases 2 and 3 | Apache 2.0 | Lib | `core/vercel-ai` | Apache 2.0 | `fce9210c6405` |
| [withcatai/node-llama-cpp](https://github.com/withcatai/node-llama-cpp) | Running llama.cpp from Node, model download, GPU detection. Used in phase 1 at 3.22.3; its Windows binaries need the Visual C++ runtime 14.40 or newer (decisions §38) | MIT | Lib | `core/node-llama-cpp` | MIT | `10e58c743b93` |
| [ggml-org/llama.cpp](https://github.com/ggml-org/llama.cpp) | Local inference engine | MIT | Lib | `core/llama-cpp` | | |
| [ollama/ollama](https://github.com/ollama/ollama) | Model management UX, model library ideas | MIT | Ideas | `core/ollama` | MIT | `d1ed3fd13ac7` |
| [WiseLibs/better-sqlite3](https://github.com/WiseLibs/better-sqlite3) | Local database from Node. Not used: phase 1 uses Node's built-in SQLite (decisions §38) | MIT | Lib | `core/better-sqlite3` | | |
| [OpenRouterTeam](https://github.com/OpenRouterTeam) SDKs and examples | Key management API, streaming, usage | *to check* | Lib | `core/openrouter` | | |

## Phase 2 · Accounts and money

Cloned 15 Nov 2026 (shallow) into `money/`; licences read from each repo's own LICENSE file.

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| Ninjathons (our own repo) | Convex guardrail wrappers, Stripe webhook (`convex/http.ts`, `convex/lib/stripe.ts`), entitlements and billing (`convex/billing.ts`, `convex/schemas/billing.ts`), denial tests, data-deletion table | ours | Code | `Officials
injathons` (next to the repos, not in the references folder) | ours | `f9d719e` |
| [stripe-samples/subscription-use-cases](https://github.com/stripe-samples/subscription-use-cases) | Subscriptions, plan changes, customer portal | MIT | Code | `money/subscription-use-cases` | MIT | `fb6e9d4a01bc` |
| [stripe-samples/checkout-single-subscription](https://github.com/stripe-samples/checkout-single-subscription) | Subscription through Checkout, webhook | MIT (`package.json` says ISC) | Code | `money/checkout-single-subscription` | MIT | `19f81b6717c1` |
| [stripe-samples/checkout-one-time-payments](https://github.com/stripe-samples/checkout-one-time-payments) | One-time credit top-ups through Checkout | MIT | Code | `money/checkout-one-time-payments` | MIT | `c834ba3ae155` |
| [get-convex/stripe](https://github.com/get-convex/stripe) | Convex component for Stripe: checkout, webhooks, syncing subscriptions | Apache 2.0 | Code | `money/stripe-component` | Apache 2.0 | `e77f9b4fc8c7` |
| [get-convex/rate-limiter](https://github.com/get-convex/rate-limiter) | Rate limits for checkout and the proxy | Apache 2.0 | Code | `money/rate-limiter` | Apache 2.0 | `8954959fce43` |
| [get-convex/convex-helpers](https://github.com/get-convex/convex-helpers) | Custom functions, row-level checks, crons helpers | Apache 2.0 | Code | `money/convex-helpers` | Apache 2.0 | `a7b3e01ce453` |
| [get-convex/template-nextjs-clerk](https://github.com/get-convex/template-nextjs-clerk) | Convex with Clerk in Next.js | none found | **Ideas only** (no licence file) | `money/template-nextjs-clerk` | No licence | `597c1c3b2c8a` |

## Phase 3 · Titan and memory

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [openclaw/openclaw](https://github.com/openclaw/openclaw) | General agent: tools, skills, chat channels, what to make safer | MIT *to check* | Code | `titan/openclaw` | MIT | `139b998d0b6a` |
| [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) | Persistent memory, self-written skills | MIT *to check* | Code | `titan/hermes-agent` | MIT | `7e9eb8d9a30f` |
| [mem0ai/mem0](https://github.com/mem0ai/mem0) | Memory layer: extraction, update, scopes | Apache 2.0 | Code | `titan/mem0` | Apache 2.0 | `0724291bd864` |
| [letta-ai/letta](https://github.com/letta-ai/letta) | Long-term memory design for agents | Apache 2.0 | Ideas | `titan/letta` | Apache 2.0 | `5bcdd177d70f` |
| [modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk) | MCP client | MIT | Lib | — (npm `@modelcontextprotocol/sdk` 1.32.2) | MIT | npm 1.32.2 |
| [microsoft/playwright](https://github.com/microsoft/playwright) | The browser tool, on the installed Edge or Chrome | Apache 2.0 | Lib | — (npm `playwright-core` 1.65.1) | Apache 2.0 | npm 1.65.1 |
| [huggingface/transformers.js](https://github.com/huggingface/transformers.js) | Whisper speech to text on the laptop | Apache 2.0 | Lib | — (npm `@huggingface/transformers` 4.3.2, with ONNX Runtime, MIT) | Apache 2.0 | npm 4.3.2 |
| [hexgrad/kokoro](https://github.com/hexgrad/kokoro) (`kokoro-js`) | Text to speech | Apache 2.0, but its phonemizer bundles eSpeak NG (GPL-3.0) | **Not used:** GPL inside; Titan117 ships no GPL software (decisions §43) | — | Apache 2.0 + GPL-3.0 inside | |
| [modelcontextprotocol/servers](https://github.com/modelcontextprotocol/servers) | Reference MCP servers (files, git, fetch) | MIT | Code | `titan/mcp-servers` | MIT moving to Apache 2.0 (mixed per contribution) | `bbb701e7ac1e` |
| [openai/codex](https://github.com/openai/codex) | Command sandboxing per OS, approval modes. **Taken:** the Seatbelt base rules (`codex-rs/sandboxing/src/seatbelt_base_policy.sbpl`), adapted in `src/engine/lib/shell.ts`; in the desktop repo's `SOURCES.md` | Apache 2.0 | Code | `titan/codex` | Apache 2.0 | `ce0323f2f2d3` |
| [Mintplex-Labs/anything-llm](https://github.com/Mintplex-Labs/anything-llm) | Desktop chat with local models, agents, workspaces | MIT | Code | `titan/anything-llm` | MIT | `d7d68e75c422` |
| [janhq/jan](https://github.com/janhq/jan) | Local-model desktop app UX | Apache 2.0 | Code | `titan/jan` | Apache 2.0 | `a86d87ebcfb7` |
| [danny-avila/LibreChat](https://github.com/danny-avila/LibreChat) | Multi-model chat UI, artifacts, MCP | MIT | Code | `titan/librechat` | MIT | `e081b566a42d` |

## Phase 4 · Web search and artifacts

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [deedy5/ddgs](https://github.com/deedy5/ddgs) | Free-mode metasearch | MIT | Code | `search/ddgs` | MIT | `70a5635510fb` |
| [Aas-ee/open-webSearch](https://github.com/Aas-ee/open-webSearch) | Free-mode search server | Apache 2.0 *to check* | Code | `search/open-websearch` | Apache 2.0 | `fb11fd94df73` |
| [mozilla/readability](https://github.com/mozilla/readability) | Page to clean text | Apache 2.0 | Lib | `search/readability` | Apache 2.0 (npm `@mozilla/readability` 0.6.0, used in phase 4) | |
| [adbar/trafilatura](https://github.com/adbar/trafilatura) | Main-text extraction | Apache 2.0 | Code | `search/trafilatura` | Apache 2.0 | `e2f85c965662` |
| [unclecode/crawl4ai](https://github.com/unclecode/crawl4ai) | Whole-site crawling to text | Apache 2.0 *to check* | Code | `search/crawl4ai` | Apache 2.0 | `94b67888ca8b` |
| [assafelovic/gpt-researcher](https://github.com/assafelovic/gpt-researcher) | Deep research loop and reports | Apache 2.0 *to check* | Code | `search/gpt-researcher` | Apache 2.0 | `3582a6841fe7` |
| [ItzCrazyKns/Perplexica](https://github.com/ItzCrazyKns/Perplexica) | Answer engine with sources | MIT *to check* | Code | `search/perplexica` | MIT | `348feca3e378` |
| [dolanmiu/docx](https://github.com/dolanmiu/docx) | Word export | MIT | Lib | `artifacts/docx` | MIT (9.15.4, used in phase 4) | |
| [gitbrent/PptxGenJS](https://github.com/gitbrent/PptxGenJS) | PowerPoint export | MIT | Lib | `artifacts/pptxgenjs` | MIT (4.0.1, used in phase 4; its JSZip is MIT or GPL, taken as MIT) | |
| [exceljs/exceljs](https://github.com/exceljs/exceljs) | Excel export | MIT | Lib | `artifacts/exceljs` | MIT (4.4.0, used in phase 4) | |
| [mermaid-js/mermaid](https://github.com/mermaid-js/mermaid) | Diagrams | MIT | Lib | `artifacts/mermaid` | MIT (12.3.0, used in phase 4); its optional ELK layout (elkjs, EPL-2.0 or GPL-3.0) is stubbed out at build, never shipped (decisions §44) | |
| [hakimel/reveal.js](https://github.com/hakimel/reveal.js) | Slides | MIT | Lib | `artifacts/revealjs` | | |
| [WebReflection/linkedom](https://github.com/WebReflection/linkedom) | A light DOM for Readability on Node | ISC | Lib | | ISC (0.18.15, used in phase 4) | |
| [markedjs/marked](https://github.com/markedjs/marked) | Markdown to HTML and tokens (documents, Word, slides) | MIT | Lib | | MIT (18.2.0, used in phase 4) | |

## Phase 5 · Install and setup

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| electron-builder (above) | Installers, signing, updates | MIT | Lib | — | | |
| [sebhildebrandt/systeminformation](https://github.com/sebhildebrandt/systeminformation) | Hardware check (RAM, GPU, disk) | MIT | Lib | `setup/systeminformation` | | |
| Goose, AnythingLLM, Jan (above) | First-run and model-download flows | — | Ideas | — | | |

## Phase 6 · Folder agent

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [docling-project/docling](https://github.com/docling-project/docling) | PDF, Office and scan parsing with layout | MIT | Ideas (a Python program; not shipped, decisions §51) | `docs/docling` | MIT | `e16c4b71a7b7` |
| [microsoft/markitdown](https://github.com/microsoft/markitdown) | Office and PDF to Markdown | MIT | Ideas (a Python program; not shipped, decisions §51) | `docs/markitdown` | MIT | `ed178952a667` |
| [mozilla/pdf.js](https://github.com/mozilla/pdf.js) | PDF reading in Node and the viewer | Apache 2.0 | Lib | — | Apache 2.0 (`pdfjs-dist` 6.5.438, used in phase 6) | |
| [mwilliamson/mammoth.js](https://github.com/mwilliamson/mammoth.js) | Word to text and HTML | BSD-2 | Lib | `docs/mammoth` | BSD-2 (1.13.0, used in phase 6; its helper `duck` named in the licence check) | `5171a9072f8b` |
| [naptha/tesseract.js](https://github.com/naptha/tesseract.js) | OCR | Apache 2.0 | Lib | `docs/tesseract-js` | Used (20 Nov 2026): language files shipped in the app (decisions §51.8); two bug fixes patched | |
| [asg017/sqlite-vec](https://github.com/asg017/sqlite-vec) | Vector search in SQLite | MIT or Apache 2.0 | Later, if needed (vectors are compared in memory for now, decisions §51) | `docs/sqlite-vec` | MIT or Apache 2.0 | `04d28bd21773` |
| [huggingface/transformers.js](https://github.com/huggingface/transformers.js) | Local embeddings (multilingual-e5-small, MIT) | Apache 2.0 | Lib | — | Apache 2.0 (already used for speech; embeddings in phase 6) | |
| [postalsys/postal-mime](https://github.com/postalsys/postal-mime) | Reading emails (.eml) | MIT-0 | Lib | — | MIT-0 (4.2.1, used in phase 6) | |
| AnythingLLM (above) | Document workspaces and citations | MIT | Ideas (its PDF loader joins pages before splitting; we keep pages apart) | `titan/anything-llm` | MIT | |

## Phase 7 · Coding engine and code builder

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [anomalyco/opencode](https://github.com/anomalyco/opencode) | **The coding engine** (headless server, TypeScript SDK) | MIT | Lib (the program, unchanged; its Bun runtime contains LGPL-2 JavaScriptCore, decisions §53) | `code/opencode` | MIT (checked again 20 Nov 2026 at v1.19.6) | `f4e363c` (tag `v1.19.6`) |
| [cline/cline](https://github.com/cline/cline) | Approval flow, diff review UX | Apache 2.0 | Code | `code/cline` | Apache 2.0 | `a42df8c8d5fd` |
| [Kilo-Org/kilocode](https://github.com/Kilo-Org/kilocode) | Orchestrator and sub-agent modes | Apache 2.0 | Code | `code/kilocode` | MIT | `1552877e82ce` |
| [Aider-AI/aider](https://github.com/Aider-AI/aider) | Repo map, git-first edits | Apache 2.0 | Ideas | `code/aider` | Apache 2.0 | `5dc9490bb35f` |

## Phase 8 · App builder: web

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [dyad-sh/dyad](https://github.com/dyad-sh/dyad) | **Closest to us:** local Electron app builder with Ollama and OpenRouter | Apache 2.0 (some parts may differ) *to check* | Code | `builder/dyad` | Apache 2.0, except `src/pro` (separate licence): don't copy from src/pro | `486403e0ed14` |
| [stackblitz-labs/bolt.diy](https://github.com/stackblitz-labs/bolt.diy) | Prompt-to-app loop, multi-provider | MIT | Code | `builder/bolt-diy` | MIT | `353b44c8f386` |
| [firecrawl/open-lovable](https://github.com/firecrawl/open-lovable) | Lovable-style builder | MIT *to check* | Code | `builder/open-lovable` | MIT | `806b8072f28a` |
| [get-convex/chef](https://github.com/get-convex/chef) | App builder on Convex | Apache 2.0 | Code | `builder/convex-chef` | Apache 2.0 | `d8a6cb6a6f22` |
| [onlook-dev/onlook](https://github.com/onlook-dev/onlook) | Visual edit: click an element, change it (6.9) | Apache 2.0 | Code | `builder/onlook` | Apache 2.0 | `423e2e924366` |
| [shadcn-ui/ui](https://github.com/shadcn-ui/ui) | Components for generated apps | MIT | Code | `builder/shadcn-ui` | MIT | `d2fba50ee5b9` |
| [microsoft/playwright](https://github.com/microsoft/playwright) | Browser tests in three engines | Apache 2.0 | Lib (the `playwright-core` package, already a dependency; its Firefox and WebKit builds downloaded by it, decisions §56.10) | not cloned: the npm package is the code we run | Apache 2.0 (checked again 21 Nov 2026) | `playwright-core` 1.65.1 |

**Phase 8, 21 Nov 2026:** the six builder references are in the references folder at the commits above. The first part (template, build loop, checks, preview, report, versions) is our own code, written fresh; dyad, bolt.diy and open-lovable are read next for publishing and the builder screen, and onlook for visual edit (6.9).

## Phase 9 · App builder: mobile and desktop

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [expo/expo](https://github.com/expo/expo) | Mobile apps, Expo Go, EAS | MIT | Lib | `mobile/expo` | MIT; `THIRD-PARTY-LICENSES` lists no GPL. Our template starts from `expo-template-blank-typescript` (0BSD) | `aa82194f82a8` |
| [mobile-dev-inc/maestro](https://github.com/mobile-dev-inc/maestro) | Automated taps and checks on emulators | Apache 2.0 | Lib | `mobile/maestro` | Apache 2.0 | `d9561331af38` |
| [appium/appium](https://github.com/appium/appium) | Alternative mobile automation | Apache 2.0 | Ideas | `mobile/appium` | Apache 2.0 | `8f57e0492cc8` |
| [tauri-apps/tauri](https://github.com/tauri-apps/tauri) | Desktop apps users build | MIT or Apache 2.0 | Lib | `mobile/tauri` | MIT or Apache 2.0 (`LICENSE-MIT`, `LICENSE-APACHE-2.0`); the logo is CC BY-NC-ND, not used | `c51c182d8d58` |
| [containers/podman](https://github.com/containers/podman) | Backends in containers (separate program) | Apache 2.0 | Lib | `mobile/podman` | Apache 2.0 | `06bc48f48672` |

Cloned on 21 Nov 2026 (shallow and sparse: the top folder and licences; check out more of a project when its part is built). Not used: **Tart** (Functional Source License, fair source) and **WiX** (MS-RL, with a maintenance fee for organisations); see decisions §57.

## Phase 10 · Sidebar apps

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [twentyhq/twenty](https://github.com/twentyhq/twenty) | CRM data model and UI ideas for templates | AGPL | Ideas | `apps/twenty` | AGPL v3 (mostly), some files under its commercial Enterprise licence, some packages MIT: ideas only | `cc90c95e40e0` |
| [nocodb/nocodb](https://github.com/nocodb/nocodb) | Shared tables and views | Sustainable Use (fair-code) | Ideas | `apps/nocodb` | Sustainable Use License 1.0 (fair-code, updated 29 Jan 2026): ideas only | `ca2a62b160f6` |
| [evoluhq/evolu](https://github.com/evoluhq/evolu) | **The model for sync (6.12):** SQLite on each device, changes end to end encrypted, relays that can't read them | MIT | Code | `apps/evolu` | MIT (`LICENSE`); its relay is MIT too (evolu.dev) | `4eedb2272841` |
| [electric-sql/electric](https://github.com/electric-sql/electric) (now under neondatabase) | Sync from Postgres to clients (shapes) | Apache 2.0 | Ideas | `apps/electric` | Apache 2.0 (root and `packages/sync-service`). Not used: the server reads the data (decisions §58.7) | `3f9809fb0bd8` |
| [rocicorp/mono](https://github.com/rocicorp/mono) (Zero, Replicache) | Query-driven sync, client cache | Apache 2.0 | Ideas | `apps/rocicorp-mono` | Apache 2.0 (one `LICENSE` for the monorepo). Not used: zero-cache replicates Postgres and reads it; the old `rocicorp/replicache` repo is archived | `d1bfa20cd9c1` |
| [powersync-ja/powersync-service](https://github.com/powersync-ja/powersync-service) | Sync service for SQLite clients | Apache 2.0 | Ideas | `apps/powersync-service` | Apache 2.0 (root and every module checked). Not used: it reads the backend database | `b12e7776fd84` |
| [vlcn-io/cr-sqlite](https://github.com/vlcn-io/cr-sqlite) | CRDTs inside SQLite (merging changes per column) | MIT | Ideas | `apps/cr-sqlite` | MIT | `43ab94cac537` |
| [automerge/automerge](https://github.com/automerge/automerge) | CRDT documents | MIT | Ideas | `apps/automerge` | MIT | `09b19d5080a8` |
| [yjs/yjs](https://github.com/yjs/yjs) | CRDT for shared editing | MIT | Ideas | `apps/yjs` | MIT | `ee37f0a0e23a` |
| [tinyplex/tinybase](https://github.com/tinyplex/tinybase) | Reactive local store with sync | MIT | Ideas | `apps/tinybase` | MIT | `540cd40789a2` |

Cloned on 22 Nov 2026 (shallow and sparse: the top folder and licences). Also checked and not used: **Triplit** (AGPL v3, GitHub's licence field). Phase 10's first part reuses no code from these; the data layer is our own on Node's built-in SQLite (decisions §58).

## Phase 11 · Agent builder

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [langchain-ai/langgraphjs](https://github.com/langchain-ai/langgraphjs) | Multi-agent graphs, hand-offs, a supervisor | MIT | Code | `agents/langgraphjs` | MIT (GitHub's licence field, 22 Nov 2026) | `62a57df594f1` |
| [openai/openai-agents-js](https://github.com/openai/openai-agents-js) | Agents as tools, hand-offs, guardrails | MIT | Code | `agents/openai-agents-js` | MIT (22 Nov 2026) | `d447a78e313f` |
| [crewAIInc/crewAI](https://github.com/crewAIInc/crewAI) | Role, goal and backstory per agent; a manager delegating to coworkers | MIT | Code | `agents/crewai` | MIT (22 Nov 2026) | `56c26a7fb3ec` |
| [VoltAgent/voltagent](https://github.com/VoltAgent/voltagent) | Supervisor and sub-agents in TypeScript | MIT | Code | `agents/voltagent` | MIT (22 Nov 2026) | `e9fc599f6059` |
| [mastra-ai/mastra](https://github.com/mastra-ai/mastra) | Agent networks, routing between agents | Apache 2.0 | Code | `agents/mastra` | Apache 2.0, except every `ee/` folder (its own commercial licence): don't copy from ee (22 Nov 2026) | `3b6d29c8ae20` |
| [activepieces/activepieces](https://github.com/activepieces/activepieces) | Connector catalogue and builder UI | MIT (community edition) | Code | `agents/activepieces` | MIT, except `packages/ee` and `packages/server/api/src/app/ee` (commercial): don't copy from ee (22 Nov 2026) | `860ce5b87c43` |
| [n8n-io/n8n](https://github.com/n8n-io/n8n) | Workflow builder UX | Fair-code (Sustainable Use) | Ideas | `agents/n8n` | Sustainable Use (fair-code), `.ee` files enterprise: ideas only (22 Nov 2026) | `936349a9c77c` |
| Claude Agent SDK (TypeScript) | Sub-agent files with a header and instructions | Anthropic's Commercial Terms | Ideas | not cloned | "All rights reserved", commercial terms (22 Nov 2026): ideas only | |

Cloned or updated on 22 Nov 2026 (shallow and sparse: the top folder and licences). Also checked: **microsoft/autogen** is archived (GitHub says so; its successor is Microsoft's Agent Framework). Phase 11's first part reuses no code from these; agent files, hand-offs and the message bus are our own (decisions §59).

## Phase 12 · QA and SEO agents

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [browser-use/browser-use](https://github.com/browser-use/browser-use) | AI browser exploration | MIT | Code | `qa/browser-use` | MIT | `ccd22fef47a1` |
| [browserbase/stagehand](https://github.com/browserbase/stagehand) | AI browser actions in TypeScript | MIT | Code | `qa/stagehand` | MIT | `10418f988312` |
| [microsoft/playwright-mcp](https://github.com/microsoft/playwright-mcp) | Browser control through MCP | Apache 2.0 | Lib | `qa/playwright-mcp` | Apache 2.0 | `b8b4183e099f` |
| [dequelabs/axe-core](https://github.com/dequelabs/axe-core) | Accessibility checks | MPL 2.0 | Lib | `qa/axe-core` | MPL 2.0 (22 Nov 2026); shipped unchanged from npm 4.14.1, no dependencies (decisions §60.4) | `e80f6b797b32` |
| [GoogleChrome/lighthouse](https://github.com/GoogleChrome/lighthouse) | Speed and SEO scores | Apache 2.0 | Ideas | `qa/lighthouse` | Apache 2.0 (22 Nov 2026); npm 13.6.0 is about 19 MB with `@sentry/node`, `puppeteer-core` and axe-core inside, so not shipped: Google's PageSpeed Insights runs it instead (decisions §60.5) | `f482542ae0c5` |
| [harlan-zw/unlighthouse](https://github.com/harlan-zw/unlighthouse) | Lighthouse across a whole site | MIT | Code | `seo/unlighthouse` | MIT | `c3d5c5f6357a` |
| [StJudeWasHere/seonaut](https://github.com/StJudeWasHere/seonaut) | Site audit checks | MIT | Code | `seo/seonaut` | MIT | `a67387fe63a2` |
| [janreges/siteone-crawler](https://github.com/janreges/siteone-crawler) | Site crawler and reports | MIT | Code | `seo/siteone-crawler` | MIT | `f3d967b190a7` |
| [towfiqi/serpbear](https://github.com/towfiqi/serpbear) | Rank tracking | MIT | Code | `seo/serpbear` | MIT | `a1328fb4142d` |
| Skyvern | AI browser automation | AGPL | Ideas | — | | |

Checked on 22 Nov 2026 (axe-core and Lighthouse cloned shallow and sparse). Phase 12's first part reuses no code from these: the crawler, its checks, the QA run and the reports are our own (decisions §60); axe-core is a library used unchanged. SerpBear's rank data comes from third-party scrapers of Google, so only its ideas (tracking positions over time) apply, with positions from Search Console.

## Phase 13 · Automation

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [puppeteer/replay](https://github.com/puppeteer/replay) | Replaying recorded browser steps; several selectors per element, tried in turn | Apache 2.0 | Ideas | `auto/puppeteer-replay` | Apache 2.0 (`LICENSE`, 24 Nov 2026). Its step schema (`src/Schema.ts`) read for ideas; nothing copied | `6b51dcb1df24` |
| Playwright codegen (in [microsoft/playwright](https://github.com/microsoft/playwright)) | Recording browser actions: role, text and test id first | Apache 2.0 | Ideas | — | Apache 2.0 (24 Nov 2026). No public library call to record (decisions §61.9), so our own page script; `playwright-core` itself is already a dependency | |
| [bytedance/UI-TARS-desktop](https://github.com/bytedance/UI-TARS-desktop) | Computer use: screenshots, actions | Apache 2.0 | Ideas | `auto/ui-tars-desktop` | Apache 2.0 (`LICENSE`); **archived by its owner on 9 Nov 2026**, read-only: ideas only. The model UI-TARS-1.5-7B is Apache 2.0 on its model card | `3ac2cb8d946d` |
| [nut-tree/nut.js](https://github.com/nut-tree/nut.js) | Mouse and keyboard control | No licence file found | Not used | `auto/nutjs` | No licence file; its README says the public npm packages were removed and pre-built ones are sold by subscription (24 Nov 2026): not used | `e413fa1f19a1` |
| Open Interpreter | Computer use | AGPL | Ideas | — | | |
| [microsoft/UFO](https://github.com/microsoft/UFO) | A Windows agent on UI Automation: reading controls, choosing an action, acting on a control instead of a point | MIT | Code | `auto/ufo` | MIT (`LICENSE`, Microsoft, 17 Dec 2026); Python on pywinauto and uiautomation, so ideas for our C# helper, code only if translated and credited | `eae3c0a8d168` |
| [CursorTouch/Windows-MCP](https://github.com/CursorTouch/Windows-MCP) | Reading a window's controls for a model; telling password fields apart (UI Automation's `IsPassword` and the edit control's password style) | MIT | Code | `auto/windows-mcp` | MIT (`LICENSE.md`, 17 Dec 2026) | `b4733e65edf4` |
| [trycua/cua](https://github.com/trycua/cua) | Sandboxes for computer use, Windows Sandbox among them | MIT | Ideas | `auto/cua` | MIT (`LICENSE.md`, 17 Dec 2026); its Windows Sandbox support drives Python over the sandbox's network, which our network-off VM can't use (decisions §89.13) | `2afa50dc6156` |
| [microsoft/OmniParser](https://github.com/microsoft/OmniParser) | Finding controls in a screenshot | CC BY 4.0 (repository) | Not used | — | Repository CC BY 4.0 (GitHub, 17 Dec 2026); its models carry their own licences. Not needed while UI Automation reads controls (decisions §89.15) | |
| [walidboulanouar/freefall](https://github.com/walidboulanouar/freefall) | Fast computer use: commands run as each line of the model's reply arrives, a screen frame kept only when it changed, numbered controls checked again before acting, phrases that skip the model, a small model for yes/no checks, input sent to a window without the pointer, a speed bench with no model | MIT | Code | `auto/freefall` | MIT (`LICENSE`, `pyproject.toml`, `clients/Cargo.toml`, 18 Dec 2026); Python and Rust, so mostly ideas for our C# helper and TypeScript engine; anything translated goes in `SOURCES.md` (decisions §90) | `301ada2` |

Checked on 24 Nov 2026; UFO, Windows-MCP, Cua and OmniParser on 17 Dec 2026 for computer use (decisions §89). Phase 13's first part reuses no code from these: the schedules, the web watcher, the recorder's page script and the replay are our own (decisions §61). No new dependency.

## Phase 14 · Marketing and video

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [redotvideo/revideo](https://github.com/redotvideo/revideo) | **Video from code**, rendering API | MIT | Ideas | `video/revideo` | MIT (`LICENSE`, 24 Nov 2026). Its renderer needs Puppeteer and `@revideo/ffmpeg`, which depends on `@ffmpeg-installer/ffmpeg` (LGPL-2.1 package; downloads third-party static FFmpeg builds whose licence its README doesn't state): not shipped (decisions §62) | `b5de67a009a5` |
| [motion-canvas/motion-canvas](https://github.com/motion-canvas/motion-canvas) | Code-driven animation | MIT | Ideas | `video/motion-canvas` | MIT. Its `@motion-canvas/ffmpeg` exporter needs `fluent-ffmpeg` and an FFmpeg program: not shipped (decisions §62) | `7b91435c301d` |
| [mifi/editly](https://github.com/mifi/editly) | JSON-to-video edits | MIT | Ideas | `video/editly` | MIT. Its idea, a video as a list of clips in JSON, is how our scenes work; it runs FFmpeg, so no code is used | `dc46674052ea` |
| FFmpeg (LGPL build) | Encoding and formats (separate program) | LGPL | Not used | — | Not needed: the laptop's own Edge or Chrome encodes H.264 and AAC (WebCodecs) and our own MP4 writer puts the file together (decisions §62) | |
| [hexgrad/kokoro](https://github.com/hexgrad/kokoro) and kokoro-js | Local voiceover (TTS) | Apache 2.0 | Not used | — | Dropped on 15 Nov 2026 (decisions §43.10): its pronunciation step needs eSpeak NG (GPL). The voiceover is the system's own voice | |
| Piper TTS | Local TTS | Now GPL *to check* | Ideas | — | | |
| [inovector/mixpost](https://github.com/inovector/mixpost) | Social scheduling (Lite edition) | MIT | Ideas | `marketing/mixpost` | MIT. It posts through each platform's API, which V1 doesn't (decisions §24): its calendar and per-platform previews are ideas only so far | `df57648b8663` |
| [gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app) | Social scheduling, many platforms | AGPL | Ideas | `marketing/postiz` | AGPL: ideas only | `08b1e6b46f49` |
| [umami-software/umami](https://github.com/umami-software/umami) | Privacy-friendly analytics for built sites | MIT | Ideas | `marketing/umami` | MIT. What to count and what not to keep (no cookies, nothing personal) taken as ideas; our counting runs in the site's own Worker on Cloudflare (decisions §63.8), no code used | `ec0ff50388c2` |
| Listmonk, Mautic, Plausible | Newsletters, sequences, analytics | AGPL, GPL, AGPL | Ideas | `marketing/…` | Not cloned: ideas only from their public descriptions (lists with consent, double opt-in, sequences by day). Our own code (decisions §63) | |
| [openfilm/openfilm](https://github.com/openfilm/openfilm) | **Page scenes** (`window.film.frame(t)`), the fixed clock, look-and-check, pointing at a part, overrides for hand edits, WebVTT captions (decisions §111) | MIT | Code may be copied (the fixed clock is in, 25 Dec 2026: desktop `SOURCES.md`) | `video/openfilm` | MIT (`LICENSE`, 25 Dec 2026). Its render, timeline and export need FFmpeg and its desktop app downloads a GPL FFmpeg build: not taken. The name and logo are not ours to use (`TRADEMARK.md`) | `156f93201cd1` |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | The time shim, CSS and Web Animations seek helpers, layout and contrast checks, shader transitions; its skills' motion rules as ideas (decisions §111) | Apache 2.0 | Code may be copied | `video/hyperframes` | Apache 2.0 (`LICENSE`, 25 Dec 2026; no NOTICE file). Its blocks load **GSAP, which is not open source: not used**. Its engine needs FFmpeg: not taken. Its skills' usage beacon is not copied; some 3D textures have no stated origin: not used | `7c09b1898834` |
| [Vincentwei1021/video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft) | 124 shot recipe cards for product promos (what each move is for, its arithmetic and numbers), its design rules and energy arc; the moves are to be rebuilt on our timeline (decisions §113) | Apache 2.0 | Code may be copied | `video/video-shotcraft` | Apache 2.0 (GitHub's licence field and `LICENSE`, 27 Dec 2026). Only its text folders are cloned. Its code is for **Remotion, whose licence we cannot ship under: not used**. Its attribution note says 38 cards study published promo films, written again from nothing: we take the move only, and no card whose look is one recognisable film. Its music and sound scripts need Python and FFmpeg: not taken | `ab34074` |
| [0xsline/OpenChatCut](https://github.com/0xsline/OpenChatCut) | A timeline agents drive: cutting pauses, captions | AGPL *(from its listings)* | Ideas | — | Not cloned: ideas only from its public description | |
| [ReelFactory](https://reelfactory.dev/) | The steps (idea, script, voice, build, final), one approval, scenes built at once and checked, a look per brand | Not open source | Ideas | — | Public pages only, read 25 Dec 2026. None of its files, styles, presenters, hook formulas or wording | |
| OpenCut | Timeline video editor (15.15) | MIT *to check* | Not used | — | Not cloned. The timeline editor is our own (decisions §87.2): it edits §62's scenes and draws them with our own engine, which OpenCut's clips-on-tracks model doesn't fit | |

Checked on 24 Nov 2026. Phase 14's first part reuses no code from these: the brand kit, the posts and calendar, the video engine and the MP4 writer are our own (decisions §62). No new dependency.

## Phase 15 · Remote and channels

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [grammyjs/grammY](https://github.com/grammyjs/grammY) | Telegram bots: ideas for our own Bot API client (long polling, buttons, files); not shipped (it brings node-fetch and calls outside the engine's network code) | MIT | Ideas | `remote/grammy` | MIT (KnorpelSenf, 2021–2024) | `6388c2ad2a8e` |
| [slackapi/bolt-js](https://github.com/slackapi/bolt-js) | Slack app: Socket Mode handshake and acknowledgements; not shipped (it brings Express and the web API client) | MIT | Ideas | `remote/slack-bolt` | MIT (Robots & Pencils 2016–2018, Slack Technologies 2019–) | `c000eeb8b58f` |
| [discordjs/discord.js](https://github.com/discordjs/discord.js) | Discord bot: Gateway heartbeat, identify and resume; not shipped (a dozen packages, undici) | Apache 2.0 | Ideas | `remote/discordjs` | Apache 2.0 | `32f16f4b6500` |
| Meta WhatsApp Cloud API docs | Official WhatsApp API (bring-your-own): the webhook check and send call, read on Meta's pages (external-services.md) | Docs, no code taken | Ideas | not cloned | n/a | |
| [jedisct1/libsodium.js](https://github.com/jedisct1/libsodium.js) | End-to-end encryption: the sealed-box design; not shipped, since Web Crypto and Node's crypto give X25519, HKDF and AES-256-GCM with non-extractable browser keys (decisions §64.1) | ISC | Ideas | `remote/libsodium` | ISC (Ahmad Ben Mrad, Frank Denis, Ryan Lester, 2015–2026) | `1f541855af3c` |

Checked on 25 Nov 2026 (decisions §64). Phase 15 ships none of these as a dependency: every channel is a small client of our own on the engine's network code, and encryption uses the platform's own crypto. Nothing copied yet; anything copied goes into `SOURCES.md` with its licence.

## Phase 16 · Marketplace

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [octokit/octokit.js](https://github.com/octokit/octokit.js) | GitHub API and GitHub App: ideas only; not shipped (a dozen packages, requests outside the engine's network code); the laptop calls GitHub's REST API itself (decisions §66.1) | MIT | Ideas | `market/octokit` | MIT (Octokit contributors, 2023) | `bc34deaf3574` |
| [google/osv-scanner](https://github.com/google/osv-scanner) | Dependency vulnerability scan: a Go program, not shipped; we ask OSV's public API (`querybatch`) from the laptop | Apache 2.0 | Ideas | `market/osv-scanner` | Apache 2.0 | `66586f4a200a` |
| [licensee/licensee](https://github.com/licensee/licensee) | Licence detection: GitHub's licence API uses it; our own short matcher on the licence file's words | MIT | Ideas | `market/licensee` | MIT | `e56521d7e811` |
| [gitleaks/gitleaks](https://github.com/gitleaks/gitleaks) | Secret scanning: a Go program (also our CI); ideas for our ten rules for add-ons | MIT | Ideas | `market/gitleaks` | MIT (Zachary Rice, 2019) | `5f6ec56cfa6f` |
| [justjake/quickjs-emscripten](https://github.com/justjake/quickjs-emscripten) | The add-on sandbox: QuickJS compiled to WebAssembly (`quickjs-emscripten-core`, `@jitl/quickjs-wasmfile-release-sync`, `@jitl/quickjs-ffi-types`, 0.32.0, about 650 KB); QuickJS itself is MIT (Fabrice Bellard, Charlie Gordon) | MIT | Lib | `market/quickjs-emscripten` | MIT (Jake Teton-Landis, 2019–2024; QuickJS: Bellard and Gordon) | `7b7af98e4e69` |
| [AgriciDaniel/claude-seo](https://github.com/AgriciDaniel/claude-seo) | Structure for our SEO skill pack (local SEO in six parts, content briefs with intent and information gain, keyword clusters by shared results with hub-and-spoke links, Google Business Profile): rewritten in our own words for our own tools; its Python scripts and statistics not used (decisions §86.15) | MIT | Ideas and text structure | `seo/claude-seo` | MIT (17 Dec 2026) | `f599db7b1f4d` |

Checked on 26 Nov 2026 (decisions §66). Phase 16 ships one new dependency, quickjs-emscripten (three MIT packages, no further dependencies); Octokit, osv-scanner, gitleaks and licensee are ideas only. Nothing copied.

---

## Security-testing agent (decisions §103)

Read before building §103. All tooling is MIT or Apache only (§4); the AGPL and LGPL/restricted tools listed under **Avoided** are not shipped or copied. Clone into `security/<project>` and open each `LICENSE` before use. Our own nuclei templates and ast-grep rules are the owned asset that grows with every finding (§103.4).

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [projectdiscovery/subfinder](https://github.com/projectdiscovery/subfinder) | Passive subdomain enumeration for recon; a separate program, run only on an owned target | MIT | Lib | `security/subfinder` | MIT (ProjectDiscovery, Inc. 2021), `LICENSE.md` opened 21 Dec 2026 | `a6940ec034df` |
| [projectdiscovery/httpx](https://github.com/projectdiscovery/httpx) | Fast HTTP probing (status, headers, tech) for recon and config checks | MIT | Lib | `security/httpx` | MIT (ProjectDiscovery, Inc. 2021), `LICENSE.md` opened 21 Dec 2026 | `a5b9a8979f39` |
| [projectdiscovery/tlsx](https://github.com/projectdiscovery/tlsx) | TLS data (versions, ciphers, certificates) for the TLS checks | MIT | Lib | `security/tlsx` | MIT (ProjectDiscovery 2022), `LICENSE` opened 21 Dec 2026 | `419904d146d2` |
| [projectdiscovery/nuclei](https://github.com/projectdiscovery/nuclei) | Template-driven vulnerability and config probes; **we write our own templates**, not the community set wholesale | MIT | Lib + own templates | `security/nuclei` | MIT (ProjectDiscovery, Inc. 2025), `LICENSE.md` opened 21 Dec 2026 | `67659e7b64b4` |
| [gitleaks/gitleaks](https://github.com/gitleaks/gitleaks) | Secret scanning (already shipped, §35); our own entropy and regex rules on top | MIT | Lib | `market/gitleaks` | MIT (Zachary Rice, 2019), checked §35 and §66 | `5f6ec56cfa6f` |
| [ast-grep/ast-grep](https://github.com/ast-grep/ast-grep) | Structural (tree-sitter) code search for static analysis with **our own rules**; **replaces Semgrep/Opengrep** | MIT | Lib + own rules | `security/ast-grep` | MIT (Herrington Darkholme 2022), `LICENSE` opened 21 Dec 2026 | `3f61d925f182` |
| [PyCQA/bandit](https://github.com/PyCQA/bandit) | Optional Python static security checks | Apache 2.0 | Lib | `security/bandit` | believed Apache 2.0; confirm the LICENSE | |
| [securego/gosec](https://github.com/securego/gosec) | Optional Go static security checks | Apache 2.0 | Lib | `security/gosec` | believed Apache 2.0; confirm the LICENSE | |
| [eslint-community/eslint-plugin-security](https://github.com/eslint-community/eslint-plugin-security) | Optional JS/TS static security rules | Apache 2.0 | Lib | `security/eslint-plugin-security` | believed Apache 2.0; confirm the LICENSE | |
| [google/osv-scanner](https://github.com/google/osv-scanner) | Dependency vulnerabilities: we ask OSV's public API from the laptop (already used, §66.5) | Apache 2.0 | Ideas | `market/osv-scanner` | Apache 2.0, checked §66 | `66586f4a200a` |
| [juice-shop/juice-shop](https://github.com/juice-shop/juice-shop) | A deliberately vulnerable app to point the **red team** at for the owner's live walkthrough (§104) — **run-only, a target, never copied** | MIT | Target | not cloned | MIT, from the project's listings 21 Dec 2026; confirm before the walkthrough | |
| [OWASP/crAPI](https://github.com/OWASP/crAPI) | A deliberately vulnerable API (BOLA/BFLA/IDOR) to test the **red team** against locally (§104) — **run-only, a target, never copied** | Apache 2.0 | Target | not cloned | Apache 2.0, from the project's listings 21 Dec 2026; confirm before the walkthrough | |

**Avoided (licence, §4):**

- [trufflesecurity/trufflehog](https://github.com/trufflesecurity/trufflehog) — **AGPL-3.0** since v3 (confirmed 21 Dec 2026 from the project README, Homebrew and the Debian copyright file). Ideas only, nothing copied; Gitleaks plus our own rules do secrets instead.
- [semgrep/semgrep](https://github.com/semgrep/semgrep) and [opengrep/opengrep](https://github.com/opengrep/opengrep) — an **LGPL 2.1 engine** and a **proprietary, vendor-restricted rules licence** (the Semgrep Rules License; Opengrep's shared registry inherits it), confirmed 21 Dec 2026. Ideas only; `ast-grep` plus our own rules do static analysis instead.
- **DeepHat / WhiteRabbitNeo** (the security-tuned offline model for the red team's Job 2, §103.5, §104) — **not shipped yet.** Checked 21 Dec 2026: only third-party GGUF conversions exist, tagged inconsistently (MIT, Apache-2.0, "deepseek/other", Llama 2, or a custom licence), with no authoritative first-party MIT/Apache GGUF release. Like UI-TARS (§89.7), §4 keeps it out until a clean permissive GGUF appears. The red team runs on any listed local model or the user's own key meanwhile.

Checked 21 Dec 2026 (decisions §103). The permissive tools run as separate programs or libraries, against owned targets only (§103.3). Each `LICENSE` is opened and the row's **Licence checked** column filled before the tool ships.

---

## Website and brand

| Project | What to take | Licence (believed) | Use | Folder | Licence checked | Commit |
|---|---|---|---|---|---|---|
| [pingdotgg/t3code](https://github.com/pingdotgg/t3code) | Orchestrates Claude Code, Codex, Cursor, OpenCode, Antigravity and Grok from one window with the user's own sign-ins: the model for feature 13.14 (decisions §20) | MIT | Ideas | not cloned | MIT | |
| [jeremy-prt/bloub](https://github.com/jeremy-prt/bloub) | Agent avatars: one SVG shape morphing through 15 states (thinking, notify, orbit…), 8 shapes, 16 expressions, eyes that follow the pointer. The desktop app copies its framework-free `src/bot/` engine, including the eyes cut out of the body, and adds a shade, depth, shadow or glow per agent (decisions §9). The website logo stays the eyes-only bundled build (`homepage-grid/assets/bot.js`) | MIT | Code | `avatars/bloub` | MIT (Jérémy Perret, 2026) | `b4bb3c1` |
| [lucide-icons/lucide](https://github.com/lucide-icons/lucide) | The one icon set for the desktop app (`lucide` 1.94.0, its icon data drawn by `src/renderer/src/icons.ts`) and the signed-in web pages (`lucide-react` 1.94.0) (decisions §97). Licence text in the desktop's `resources/THIRD-PARTY-NOTICES.md` and `SOURCES.md`; npm packages ship their own `LICENSE` | ISC, with Feather-derived icons MIT | Package | not cloned | ISC (Lucide Icons and Contributors, 2026); icons from Feather MIT (Cole Bemis, 2013-present), checked on lucide.dev/license and the repo's `LICENSE`, 19 Dec 2026 | `1.94.0` |
| [ayangabryl/asciify-engine](https://github.com/ayangabryl/asciify-engine) | ASCII backgrounds. The old mockup's ASCII field (`mockup/src/js/10-bg.js`, removed with the mockups on 7 Nov 2026; still in git history) ported its `caustics`, `contour` and `ripple` scenes, its value noise and its lantern hover (`src/field/field-shaders.ts`, `src/field/glyph-field.ts`): lines one cell wide via `fwidth` | MIT | Code | not cloned | MIT (ayangabryl, 2026) | `8925e5b` |

**Note:** bloub's author describes it as a recreation of the x.ai bot avatar. The code is MIT, but the look is xAI's: before launch we restyle it (our own shapes, eyes and colours) (decisions §9).

## Also worth doing

1. **A docs cache of official documentation** for our stack (Electron, Convex, Clerk, Stripe, OpenRouter, Next.js, Expo, Playwright, OpenCode), saved locally like Ninjathons' `.docs-cache`. Agents building a phase read the real, current API instead of memory.
2. **A pinned-clone script:** one script that clones every row at its recorded commit into `titan117-references`, so the folder can be rebuilt anywhere.
3. **The sources list** (decisions §4) as its own file in each product repo, filled whenever code is copied.
4. **Review this file at the start of each phase:** confirm licences, pick the final project per row, write its `NOTES.md`.
