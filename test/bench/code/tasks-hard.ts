// The coding benchmark's harder tasks. The first 24 turned out too easy to tell
// models apart (every cheap model passed all the fair ones, 24 Dec 2026), so
// these ask for more: a cause in another file than the symptom, several rules
// in one request, behaviour that has to stay as it was. Each is a real project
// on disk in `hard/<name>/`: `project` (as the agent finds it), `tests` (what
// it can see), `hidden` (added only when judged) and `solution` (a fix that
// passes). A hidden test only checks what the request says, or what worked before.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import type { BenchTask } from './types'

function filesIn(dir: string, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {}
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name)
    const key = prefix ? `${prefix}/${name}` : name
    if (statSync(path).isDirectory()) Object.assign(out, filesIn(path, key))
    else out[key] = readFileSync(path, 'utf8').replace(/\r\n/g, '\n')
  }
  return out
}

const REQUESTS: Record<string, Pick<BenchTask, 'kind' | 'request'>> = {
  'hard-js-time-slots': {
    kind: 'bug',
    request:
      'The free slots of this booking project come out wrong: there are none at all, and once that is fixed the last slot of the day, the one that ends exactly at closing time, is still never offered. Find the causes and fix them.'
  },
  'hard-js-stock-events': {
    kind: 'feature',
    request:
      'Finish applyEvents in src/ledger.js. The rules: (1) events are applied in the order of their "at" time, whatever order they arrive in, and events with the same time keep their order of arrival; (2) an event whose id was applied before (in this call, or earlier: see state.seen) is skipped, and the id of every event that is looked at is added to state.seen in the order it was applied, a rejected one too; (3) "returned" adds stock like "received", and "adjusted" sets the level to qty; (4) a sale of more than there is changes nothing and goes to state.rejected as { id, reason: "not enough stock" }; (5) a type that isn’t one of these goes to state.rejected with the reason "unknown type"; (6) the state passed in is never changed.'
  },
  'hard-js-rename-price': {
    kind: 'refactor',
    request:
      'Rename calcPrice to priceFor everywhere in src, the handler’s name in src/handlers.js too. Other programs still use the old name, so keep it working in two places only: src/index.js still exports calcPrice (the same function as priceFor), and the handler name "calcPrice" still works. No other file in src may still say calcPrice.'
  },
  'hard-js-loader-cache': {
    kind: 'bug',
    request:
      'Two problems with the cache in src/cache.js. A load that failed keeps failing forever, even after the service is back: a failure must not be remembered. And an entry that is read often never expires: it has to be loaded again ttlSeconds after it was loaded, however often it was read in between. Callers that ask for the same key at the same moment must still share one load.'
  },
  'hard-js-csv-import': {
    kind: 'multi-file',
    request:
      'Make the payments import (summarize in src/summary.js, with src/parse.js and src/validate.js) read real files: (1) a field may be in double quotes, and may then hold commas, and a doubled quote ("") inside it is one quote; (2) Windows line ends are fine, and blank lines are skipped, but line numbers still count them (the header is line 1); (3) the header names are matched whatever their case and the spaces around them, and the columns may be in any order; (4) spaces around a value are dropped, and an amount may use a comma as its decimal sign; (5) a row with an empty name goes to errors as { line, reason: "no name" }, and one whose amount is empty or not a number as { line, reason: "bad amount" }; neither is counted.'
  },
  'hard-js-access': {
    kind: 'bug',
    request:
      'Fix can in src/access.js. A deny must win over an allow wherever it is: in the role itself or in any role it inherits from, at any depth. And two roles that inherit from each other crash it: a role is looked at once. A role that inherits from a name that doesn’t exist simply gets nothing from it.'
  }
}

const ROOT = join(__dirname, 'hard')

export const HARD_TASKS: BenchTask[] = Object.entries(REQUESTS).map(([id, about]) => ({
  id,
  language: 'javascript',
  hard: true,
  ...about,
  files: filesIn(join(ROOT, id, 'project')),
  tests: filesIn(join(ROOT, id, 'tests')),
  hidden: filesIn(join(ROOT, id, 'hidden')),
  solution: filesIn(join(ROOT, id, 'solution'))
}))
