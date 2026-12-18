import { defineConfig } from 'vitest/config'

// The speed test for computer use (decisions §90.7): a faked model and a faked helper,
// no key and no internet. Run with `pnpm bench:computer`; CI runs it too.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/bench/**/*.bench.ts'],
    testTimeout: 120_000,
    fileParallelism: false,
    maxConcurrency: 1
  }
})
