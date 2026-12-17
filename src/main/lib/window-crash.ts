/**
 * When the window itself crashes (decision of 17 Dec 2026, adding to §45.7):
 * the shell reopens it and the engine keeps the crash as a caught error the
 * window offers to report, like an engine crash. Crash dumps stay on the laptop.
 */

/** What Electron tells us when a window's page process goes away. */
export interface GoneDetails {
  reason: string
  exitCode: number
}

/** The error message the engine keeps, or null when the page closed normally. */
export function windowCrashMessage(details: GoneDetails): string | null {
  if (details.reason === 'clean-exit') return null
  const reason = details.reason.replace(/[^a-z-]/gi, '').slice(0, 40) || 'unknown'
  const code = Number.isFinite(details.exitCode) ? details.exitCode : 0
  return `The window stopped unexpectedly (${reason}, exit code ${code}) and was reopened.`
}

/**
 * At most `limit` reopenings within `windowMs`, so a page that crashes as it
 * loads doesn't reopen forever.
 */
export function createReopenGate(
  limit = 3,
  windowMs = 10 * 60_000,
  now: () => number = Date.now
): () => boolean {
  let times: number[] = []
  return () => {
    const at = now()
    times = times.filter((t) => at - t < windowMs)
    if (times.length >= limit) return false
    times.push(at)
    return true
  }
}
