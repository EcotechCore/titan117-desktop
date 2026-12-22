// A helper command that never answers fails its step instead of hanging the task
// (decisions §105.7).
import { describe, expect, it } from 'vitest'
import { HELPER_TIMED_OUT, HELPER_TIMEOUT_MS, startHelper } from '../src/engine/lib/computer/helper'

describe('a helper command that doesn’t answer', () => {
  it('fails after the time limit, and the next command is still sent', async () => {
    // Node with no script reads its input and answers nothing: a helper that hangs.
    const helper = startHelper(process.execPath, { timeoutMs: 150 })
    try {
      const began = Date.now()
      await expect(helper.call('controls')).rejects.toThrow(HELPER_TIMED_OUT)
      expect(Date.now() - began).toBeLessThan(5000)
      await expect(helper.call('status')).rejects.toThrow(HELPER_TIMED_OUT)
    } finally {
      helper.close()
    }
  })

  it('gives a command longer than the longest wait the helper has by itself', () => {
    expect(HELPER_TIMEOUT_MS).toBeGreaterThanOrEqual(30_000)
  })
})
