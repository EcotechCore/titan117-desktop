// A crash of the window itself (adding to decisions §45.7): reopened, and kept
// as an error the reopened window offers to report. Dumps stay on the laptop.
import { describe, expect, it } from 'vitest'

import { createReopenGate, windowCrashMessage } from '../src/main/lib/window-crash'

describe('window crashes', () => {
  it('a crash becomes a short message; a normal close does not', () => {
    expect(windowCrashMessage({ reason: 'crashed', exitCode: -1073741819 })).toBe(
      'The window stopped unexpectedly (crashed, exit code -1073741819) and was reopened.'
    )
    expect(windowCrashMessage({ reason: 'oom', exitCode: 0 })).toContain('(oom, exit code 0)')
    expect(windowCrashMessage({ reason: 'clean-exit', exitCode: 0 })).toBeNull()
  })

  it('keeps only the reason word, never anything else Electron might pass', () => {
    const message = windowCrashMessage({ reason: 'C:\\Users\\ana\\x <b>', exitCode: NaN })!
    expect(message).not.toContain('ana\\')
    expect(message).not.toContain('<')
    expect(message).toContain('exit code 0')
  })

  it('reopens at most three times in ten minutes', () => {
    let now = 0
    const may = createReopenGate(3, 600_000, () => now)
    expect([may(), may(), may(), may()]).toEqual([true, true, true, false])
    now = 600_001
    expect(may()).toBe(true)
  })
})
