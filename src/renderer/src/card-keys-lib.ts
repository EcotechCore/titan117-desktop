/**
 * Keys typed before a card opened are thrown away (decisions §100.14). A card that opens
 * while the user is typing must not be answered by the Enter or Space they meant for
 * something else: a key only reaches a card when it was pressed down after the card
 * opened. Freefall answers its prompts the same way (`_answers_prompt`, MIT; see SOURCES.md).
 */

/** How soon after opening a key press counts: quicker than anyone reads a card. */
export const CARD_KEY_GRACE_MS = 250

export interface CardKey {
  key: string
  /** The event's time, on the same clock as `performance.now()`. */
  timeStamp: number
  repeat?: boolean
}

export interface CardKeyGate {
  /** Whether a key going down may reach the card. */
  down(e: CardKey): boolean
  /** Whether a key coming up may reach the card (Space presses a button when it comes up). */
  up(e: CardKey): boolean
}

export function createCardKeyGate(openedAt: number, graceMs = CARD_KEY_GRACE_MS): CardKeyGate {
  /** Keys pressed down after the card opened, and not yet let go. */
  const fresh = new Set<string>()
  return {
    down(e) {
      if (e.timeStamp < openedAt + graceMs) return false
      // Held since before the card opened: its repeats are thrown away too.
      if (e.repeat) return fresh.has(e.key)
      fresh.add(e.key)
      return true
    },
    up(e) {
      const ok = fresh.has(e.key)
      fresh.delete(e.key)
      return ok
    }
  }
}
