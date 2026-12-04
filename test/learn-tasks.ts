// The learning trial's tasks (decisions §74): the same request on changed data,
// with a check of what is really on disk. Used without a model in
// learn-trial.test.ts, and with a real one in live/learning.live.ts.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

import type { ToolCall } from '../src/shared/protocol'

type Call = Omit<ToolCall, 'id'>

export interface TrialTask {
  name: string
  request(seed: number): string
  setup(folder: string, seed: number): void
  right(folder: string, seed: number, answer: string): boolean
  /** The steps a good agent took for seed 0. */
  calls: Call[]
  /** What each run is given; the request's words change with the data. */
  values(seed: number): Record<string, string>
  /** A recipe in the format an AI writes. */
  recipe: Record<string, unknown>
  /** Needs judgement, so no recipe without AI can do it. */
  judgement?: boolean
}

const write = (folder: string, name: string, text: string): void => {
  mkdirSync(join(folder, name, '..'), { recursive: true })
  writeFileSync(join(folder, name), text)
}
const read = (folder: string, name: string): string =>
  existsSync(join(folder, name)) ? readFileSync(join(folder, name), 'utf8') : ''
const month = (seed: number): string => `2026-${String((seed % 12) + 1).padStart(2, '0')}`
const js = (code: string[]): Call => ({
  name: 'run_code',
  input: { language: 'javascript', code: code.join('\n') }
})

export const TASKS: TrialTask[] = [
  {
    name: 'A folder for each month',
    request: (s) => `Make the folder "Offers ${month(s)}" and put an empty notes.txt in it`,
    setup: () => undefined,
    right: (f, s) => existsSync(join(f, `Offers ${month(s)}`, 'notes.txt')),
    calls: [
      { name: 'make_folder', input: { path: `Offers ${month(0)}` } },
      { name: 'write_file', input: { path: `Offers ${month(0)}/notes.txt`, content: '' } }
    ],
    values: (s) => ({ value1: `Offers ${month(s)}`, folder: `Offers ${month(s)}` }),
    recipe: {
      inputs: [{ name: 'folder', label: 'Folder', default: 'Offers 2026-01' }],
      steps: [
        { tool: 'make_folder', input: { path: '{{folder}}' } },
        { tool: 'write_file', input: { path: '{{folder}}/notes.txt', content: '' } },
        {
          tool: 'search_files',
          input: { folder: '{{folder}}', name: 'notes.txt' },
          save: { as: 'made', kind: 'lines' }
        }
      ],
      checks: [{ value: '{{made}}', is: 'notEmpty' }]
    }
  },
  {
    name: 'Find and collect files',
    request: () => 'Move every file whose name starts with invoice into the folder collected',
    setup(f, s) {
      for (let n = 0; n <= s % 4; n++) write(f, `in${n}/invoice-${s}-${n}.pdf`, 'x')
      write(f, 'in0/letter.pdf', 'x')
    },
    right: (f, s) =>
      existsSync(join(f, 'collected')) &&
      readdirSync(join(f, 'collected')).sort().join() ===
        Array.from({ length: (s % 4) + 1 }, (_, n) => `invoice-${s}-${n}.pdf`)
          .sort()
          .join(),
    calls: [
      { name: 'search_files', input: { name: 'invoice*' } },
      { name: 'make_folder', input: { path: 'collected' } },
      {
        name: 'move_file',
        input: { from: 'in0/invoice-0-0.pdf', to: 'collected/invoice-0-0.pdf' }
      }
    ],
    values: () => ({}),
    recipe: {
      steps: [
        {
          tool: 'search_files',
          input: { name: 'invoice*' },
          save: { as: 'files', kind: 'lines' }
        },
        { tool: 'make_folder', input: { path: 'collected' } },
        {
          tool: 'move_file',
          each: 'files',
          input: { from: '{{item}}', to: 'collected/{{item|name}}' }
        }
      ],
      checks: [{ value: '{{files}}', is: 'notEmpty' }]
    }
  },
  {
    name: 'Rename and sort invoices',
    request: () =>
      'Each .txt file here has a line "Date: YYYY-MM-DD" and "From: name". Move each to a folder named after its month, as name-date.txt',
    setup(f, s) {
      for (let n = 0; n < 3; n++)
        write(f, `scan${s}${n}.txt`, `From: shop${n}\nDate: ${month(s + n)}-0${n + 1}\n`)
    },
    right: (f, s) =>
      [0, 1, 2].every((n) =>
        existsSync(join(f, month(s + n), `shop${n}-${month(s + n)}-0${n + 1}.txt`))
      ),
    calls: [
      { name: 'list_folder', input: { path: '.' } },
      js(['require("fs").renameSync("scan00.txt", "shop0-2026-01-01.txt")'])
    ],
    values: () => ({}),
    recipe: {
      steps: [
        { tool: 'search_files', input: { name: '*.txt' }, save: { as: 'files', kind: 'lines' } },
        {
          tool: 'run_code',
          input: {
            language: 'javascript',
            code: [
              'const fs = require("fs")',
              'let n = 0',
              'for (const f of recipe.files) {',
              '  const t = fs.readFileSync(f, "utf8")',
              '  const d = /Date: (\\d{4}-\\d\\d)-(\\d\\d)/.exec(t), w = /From: (\\w+)/.exec(t)',
              '  if (!d || !w) continue',
              '  fs.mkdirSync(d[1], { recursive: true })',
              '  const to = d[1] + "/" + w[1] + "-" + d[1] + "-" + d[2] + ".txt"',
              '  if (fs.existsSync(to)) throw new Error(to + " exists")',
              '  fs.renameSync(f, to); n++',
              '}',
              'console.log(n === recipe.files.length ? "ALL " + n : "SOME " + n)'
            ].join('\n')
          },
          save: { as: 'result', kind: 'text' }
        }
      ],
      checks: [{ value: '{{result}}', is: 'contains', text: 'ALL' }]
    }
  },
  {
    name: 'A CSV to a monthly total',
    request: (s) => `Add up the amounts of ${month(s)} in sales.csv and write total.txt`,
    setup(f, s) {
      const rows = Array.from(
        { length: 30 },
        (_, n) => `${month(n)}-05,${(n * 7 + s * 13) % 100}.50`
      )
      write(f, 'sales.csv', ['date,amount', ...rows].join('\n'))
    },
    right(f, s) {
      const total = Array.from({ length: 30 }, (_, n) =>
        month(n) === month(s) ? ((n * 7 + s * 13) % 100) + 0.5 : 0
      ).reduce((a, b) => a + b, 0)
      return new RegExp(`(^|[^\\d.])${total.toFixed(2).replace('.', '\\.')}($|[^\\d])`).test(
        read(f, 'total.txt')
      )
    },
    calls: [
      { name: 'read_file', input: { path: 'sales.csv' } },
      { name: 'write_file', input: { path: 'total.txt', content: '2026-01: 109.50' } }
    ],
    values: (s) => ({ which: month(s), value1: month(s) }),
    recipe: {
      inputs: [{ name: 'which', label: 'Month', default: '2026-01' }],
      steps: [
        { tool: 'read_file', input: { path: 'sales.csv' }, save: { as: 'csv', kind: 'text' } },
        {
          tool: 'run_code',
          input: {
            language: 'javascript',
            code: [
              'const rows = recipe.csv.trim().split("\\n").slice(1).map((l) => l.split(","))',
              'const mine = rows.filter((r) => r[0].startsWith(recipe.which))',
              'const total = mine.reduce((n, r) => n + Number(r[1]), 0)',
              'require("fs").writeFileSync("total.txt", recipe.which + ": " + total.toFixed(2))',
              'console.log("rows " + mine.length + " total " + total.toFixed(2))'
            ].join('\n')
          },
          save: { as: 'result', kind: 'text' }
        }
      ],
      checks: [{ value: '{{result}}', is: 'contains', text: 'total' }],
      answer: '{{result}}'
    }
  },
  {
    name: 'Merge notes into one file',
    request: () => 'Merge all .md files in the folder notes, by name, into merged.txt',
    setup(f, s) {
      for (let n = 0; n <= s % 5; n++) write(f, `notes/${n}.md`, `note ${s} ${n}`)
    },
    right: (f, s) =>
      read(f, 'merged.txt').trim() ===
      Array.from({ length: (s % 5) + 1 }, (_, n) => `note ${s} ${n}`).join('\n'),
    calls: [
      { name: 'search_files', input: { folder: 'notes', name: '*.md' } },
      { name: 'read_file', input: { path: 'notes/0.md' } },
      { name: 'write_file', input: { path: 'merged.txt', content: 'note 0 0' } }
    ],
    values: () => ({}),
    recipe: {
      steps: [
        {
          tool: 'search_files',
          input: { folder: 'notes', name: '*.md' },
          save: { as: 'files', kind: 'lines' }
        },
        {
          tool: 'run_code',
          input: {
            language: 'javascript',
            code: [
              'const fs = require("fs")',
              'const all = [...recipe.files].sort().map((f) => fs.readFileSync("notes/" + f, "utf8"))',
              'fs.writeFileSync("merged.txt", all.join("\\n"))',
              'console.log("merged " + all.length)'
            ].join('\n')
          }
        }
      ],
      checks: [{ value: '{{files}}', is: 'notEmpty' }]
    }
  },
  {
    name: 'Run the tests and say how it went',
    request: () => 'Run "node check.js" here and tell me if it passed',
    setup(f, s) {
      write(f, 'check.js', `console.log("${s % 3 ? 'passed' : 'failed'} ${s} checks")`)
    },
    right: (_f, s, answer) => answer.includes(`${s % 3 ? 'passed' : 'failed'} ${s} checks`),
    calls: [{ name: 'run_command', input: { command: 'node check.js' } }],
    values: () => ({}),
    recipe: { steps: [{ tool: 'run_command', input: { command: 'node check.js' } }] }
  },
  {
    name: 'A report that needs judgement',
    judgement: true,
    request: () => 'Read the .txt files here and write the most urgent problem to urgent.txt',
    setup(f, s) {
      write(f, 'a.txt', `The printer is slow again (${s}).`)
      write(f, 'b.txt', `There is a fire in room ${s + 100}.`)
    },
    right: (f, s) => read(f, 'urgent.txt').includes(String(s + 100)),
    calls: [
      { name: 'read_file', input: { path: 'a.txt' } },
      { name: 'read_file', input: { path: 'b.txt' } },
      { name: 'write_file', input: { path: 'urgent.txt', content: 'A fire in room 100.' } }
    ],
    values: () => ({}),
    recipe: {
      steps: [
        { tool: 'search_files', input: { name: '*.txt' }, save: { as: 'files', kind: 'lines' } }
      ],
      finish: { instruction: 'Write the most urgent problem to urgent.txt' }
    }
  }
]
