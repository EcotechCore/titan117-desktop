// Runs the speed test for computer use (decisions §90.7). With --save it writes this
// machine's numbers and the limits to test/bench/computer-speed.json; without, it
// compares with the saved limits and fails on a clear slowdown.
//
// With --real it reads the timing log instead (decisions §100.9): the six clocks of the
// actions real tasks took in the last 14 days, from a data folder's database, read only.
// The folder is --data <folder>, else TITAN117_DEV_DATA_DIR, else the development folder
// (~/.titan117-dev). Only times and command names are in that table.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const args = process.argv.slice(2)

if (args.includes('--real')) {
  process.exitCode = await real()
} else {
  const save = args.includes('--save')
  const done = spawnSync('pnpm', ['exec', 'vitest', 'run', '-c', 'vitest.bench.config.mts'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, ...(save ? { BENCH_SAVE: '1' } : {}) }
  })
  process.exitCode = done.status ?? 1
}

async function real() {
  const at = args.indexOf('--data')
  const folder =
    (at >= 0 ? args[at + 1] : null) ||
    process.env['TITAN117_DEV_DATA_DIR'] ||
    join(homedir(), '.titan117-dev')
  const file = join(folder, 'titan117.db')
  if (!existsSync(file)) {
    console.error(`No database at ${file}. Give the data folder with --data <folder>.`)
    return 1
  }
  // Loaded here so the ordinary bench runs on any Node.
  {
    const { DatabaseSync } = await import('node:sqlite')
    const db = new DatabaseSync(file, { readOnly: true })
    let rows
    try {
      rows = db.prepare('select * from computer_timings order by at, id').all()
    } catch {
      console.error('This database has no timing log yet: run the app once after the update.')
      return 1
    } finally {
      db.close()
    }
    if (!rows.length) {
      console.log('No computer-use actions were timed in the last 14 days.')
      return 0
    }
    const clocks = [
      ['picture_ms', 'Picture age'],
      ['sending_ms', 'Sending'],
      ['first_word_ms', 'First word'],
      ['running_ms', 'Running'],
      ['app_ms', 'App'],
      ['next_picture_ms', 'Next picture']
    ]
    const tasks = new Set(rows.map((r) => r.task_id)).size
    console.log(`${rows.length} actions in ${tasks} tasks, the last 14 days (milliseconds):\n`)
    const table = clocks.map(([column, words]) => {
      const v = rows
        .map((r) => r[column])
        .filter((x) => typeof x === 'number')
        .sort((a, b) => a - b)
      const pick = (q) =>
        v.length ? Math.round(v[Math.min(v.length - 1, Math.floor(v.length * q))]) : null
      return { clock: words, timed: v.length, middle: pick(0.5), p90: pick(0.9), longest: pick(1) }
    })
    console.table(table)
    const byCommand = {}
    for (const r of rows) byCommand[r.command] = (byCommand[r.command] ?? 0) + 1
    console.log('Actions by command:', byCommand)
    return 0
  }
}
