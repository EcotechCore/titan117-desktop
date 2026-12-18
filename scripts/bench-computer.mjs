// Runs the speed test for computer use (decisions §90.7). With --save it writes this
// machine's numbers and the limits to test/bench/computer-speed.json; without, it
// compares with the saved limits and fails on a clear slowdown.
import { spawnSync } from 'node:child_process'

const save = process.argv.includes('--save')
const done = spawnSync('pnpm', ['exec', 'vitest', 'run', '-c', 'vitest.bench.config.mts'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, ...(save ? { BENCH_SAVE: '1' } : {}) }
})
process.exit(done.status ?? 1)
