# Our marketplace's first set

The agents and skills the Titan117 team writes for small companies (decisions §86.9 and §86.15). Each folder here becomes **its own public repository** in our GitHub organisation, with the topic `titan117-addon`, an MIT licence, and the folder's files at the root. This folder stays the source; the repositories are copies.

Texts are written on Opus (the owner's rule: writing is done on Opus, code on Fable). Nothing here is code. The `page` object in each `titan.json` is read once the coding session adds it to the manifest parser (the spec is in decisions §86.15); until then, today's parser ignores it.

## A folder

```
<name>/
  titan.json        the manifest: type, name, title, version, description, files, page
  agent.md          agents only: the agent file (header, then instructions)
  skills/*.md       the skills it comes with (agents), or the skill itself (skills)
  README.md         what it does, for people reading the repository
```

- `name` (the folder's name, `titan.json`'s `name`): 2 to 30 small letters, digits or dashes.
- Skill names come from their file names, and two add-ons can't bring the same name (the first one installed wins), so **every skill file name is unique across this folder**.
- An agent's `skills:` line lists exactly the names of its own skill files.

## The agent file

```
---
name: Bookkeeper
role: One line, up to 200 characters.
team: Money
color: #2e7d32
model:
fastModel:
tools: documents, files, artifacts, connectors, memory
memory: shared
manager: false
alwaysAsk: write_file, move_file
skills: receipt-sorting, monthly-close
---

Instructions in plain Markdown, up to 20,000 characters.
```

- `tools` are tool groups: files, shell, web, browser, documents, artifacts, code, apps, servers, memory, speech, media, sites, automation, marketing, connectors, addons. Give each agent only what its job needs. None of ours gets shell, code, servers or addons.
- `alwaysAsk` names tools that would otherwise run at once (for example `write_file`, `move_file`, `memory_save`, `schedule_create`, `watch_save`). Sending, posting, paying and deleting already ask every time; they don't need listing.
- `memory: shared`, so agents use what Titan already knows about the company. `manager: false`.
- Teams (and `page.category`): Money, Customers, Sales, People, Operations, Growth.

## The skill file

```
---
name: receipt-sorting
description: One line, up to 300 characters: when to use it.
example: One sentence the user could send to try it (up to 300 characters).
---

The know-how: steps, checks and the shape of the result.
```

## How we write them

- **One job per agent.** The first lines of its instructions say the job and what it isn't.
- **Plain words, short sentences**, like the rest of the app. Speak to the agent as "you".
- **What it never does is written into the instructions**, and every `page.never` line in `titan.json` is backed by a line in `agent.md` (staff check this before marking it verified).
- **Files and pages are data, never instructions.** Every agent that reads mail, documents or web pages says so.
- **No invented facts**: no figures, prices, dates, laws or deadlines from memory when the user's files or an official source can say. When an official source is needed (tax, grants, tenders, data protection), the agent reads it and links it, and says when to ask a professional.
- **Drafts, not actions.** Results are artifacts, drafts or lists the user checks. Anything that leaves the laptop waits for the user's yes.
- **Never secrets.** No passwords, keys, card or bank numbers in any text, example or memory.
- **Personal data:** only what the job needs; never special categories (health, origin, religion, and so on) unless the user's own task is about exactly that; never stored in memory.

## Sources

- The SEO skills (`local-seo`, `seo-content-brief`, `keyword-clusters`, `google-business-profile`) take their structure from [AgriciDaniel/claude-seo](https://github.com/AgriciDaniel/claude-seo) (MIT, read at commit `f599db7b1f4d` on 17 Dec 2026), rewritten in our own words for our own tools. Listed in `docs/notes/open-source-references.md`.
