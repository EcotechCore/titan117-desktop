/**
 * Words on a control that make it a final step: publish, post, send, pay and
 * the like (decisions §29, §89.3). The browser tools and computer use both
 * read a control's own name with this before they press it.
 *
 * The words are kept by kind (decisions §90.13): the plan card's "Don't ask
 * for final steps in this task" lets only sending, publishing, posting and
 * submitting through. Paying, ordering and deleting ask whatever was ticked.
 * The helper has its own copy of these lists; a test keeps the two equal.
 */
export type FinalKind = 'send' | 'publish' | 'post' | 'submit' | 'pay' | 'order' | 'delete'

export const FINAL_WORDS: Record<FinalKind, readonly string[]> = {
  send: ['send', 'share'],
  publish: ['publish', 'launch', 'go live'],
  post: ['post', 'tweet'],
  submit: ['sign up', 'register'],
  pay: ['pay', 'subscribe', 'donate', 'transfer', 'confirm payment', 'submit payment'],
  order: ['buy', 'purchase', 'order', 'checkout', 'check out', 'place order', 'book now'],
  delete: ['delete', 'remove account']
}

export const FINAL_KINDS = Object.keys(FINAL_WORDS) as FinalKind[]

/** The kinds the plan card's box lets through without asking. Never pay, order or delete. */
export const UNASKED_KINDS: readonly FinalKind[] = ['send', 'publish', 'post', 'submit']

const pattern = (words: readonly string[]): RegExp => new RegExp(`\\b(${words.join('|')})\\b`, 'i')

export const FINAL_STEP = pattern(FINAL_KINDS.flatMap((kind) => FINAL_WORDS[kind]))

const BY_KIND = FINAL_KINDS.map((kind) => ({ kind, test: pattern(FINAL_WORDS[kind]) }))

/** Every kind of final step a control's name reads as; empty when it isn't one. */
export function finalKinds(name: string): FinalKind[] {
  return BY_KIND.filter((each) => each.test.test(name)).map((each) => each.kind)
}

/**
 * Words that keep a control asking under the box although its name also says send or
 * submit: money, an order, something removed, an account, or any number (an amount, a
 * count). "Send payment" and "Submit order" are paying and ordering, not sending.
 */
export const STILL_ASKS_WORDS =
  'payment|payments|paid|money|funds|invoice|bill|price|card|cart|basket|orders|trash|bin|erase|remove|wipe|discard|permanently|unsubscribe|cancel|account|password'

export const STILL_ASKS = new RegExp(`\\b(${STILL_ASKS_WORDS})\\b|[$€£¥₹]|\\d`, 'i')

/**
 * Whether a final-step control may be pressed without asking once the user ticked the
 * box: every kind its name reads as is one of the four, and nothing in the name says
 * money, an order or a deletion. When that isn't clear, it asks.
 */
export function passesUnasked(name: string): boolean {
  const kinds = finalKinds(name)
  return (
    kinds.length > 0 &&
    kinds.every((kind) => UNASKED_KINDS.includes(kind)) &&
    !STILL_ASKS.test(name)
  )
}
