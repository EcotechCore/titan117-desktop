// Closing the virtual machine's exchange while a request is still being written must
// reach the caller as "is closed", and nowhere else: no unhandled rejection. It showed
// up on a slow CI disk, so the write is held here until after the close.
import { rmSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'

const gate = vi.hoisted(() => ({
  hold: null as Promise<void> | null,
  writing: null as (() => void) | null
}))

vi.mock('fs/promises', async (original) => {
  const real = await original<typeof import('fs/promises')>()
  return {
    ...real,
    writeFile: async (...args: Parameters<typeof real.writeFile>) => {
      if (gate.hold) {
        gate.writing?.()
        await gate.hold
      }
      return real.writeFile(...args)
    }
  }
})

import { createExchangeHelper } from '../src/engine/lib/computer/vm'
import { tempFolder } from './helpers'

describe('closing while a request is being written', () => {
  const dirs: string[] = []
  afterEach(() => {
    gate.hold = null
    gate.writing = null
    dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true }))
  })

  it('tells the caller it is closed and leaves no unhandled rejection', async () => {
    const dir = tempFolder()
    dirs.push(dir)
    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown): void => void unhandled.push(reason)
    process.on('unhandledRejection', onUnhandled)
    try {
      let release!: () => void
      gate.hold = new Promise<void>((r) => (release = r))
      const writing = new Promise<void>((r) => (gate.writing = r))
      const helper = createExchangeHelper(dir, { pollMs: 10 })
      const call = helper.call('hello').then(
        () => 'answered',
        (error: Error) => error.message
      )
      await writing
      // The request's write is in flight and nothing awaits the answer yet.
      helper.close()
      // Long enough for Node to report a rejection nobody handled.
      await new Promise((r) => setTimeout(r, 50))
      release()
      expect(await call).toMatch(/is closed/)
      await new Promise((r) => setTimeout(r, 20))
      expect(unhandled).toEqual([])
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }
  })
})
