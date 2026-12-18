/**
 * Words on a control that make it a final step: publish, post, send, pay and
 * the like (decisions §29, §89.3). The browser tools and computer use both
 * read a control's own name with this before they press it.
 *
 * The words are kept by kind (decisions §90.13). In computer use the plan
 * card's one yes covers sending, publishing, posting and submitting (§91);
 * paying, ordering and deleting ask every time, even when the user's message
 * named them. The browser tools ask for every kind.
 * The helper has its own copy of these lists; a test keeps the two equal.
 */
export type FinalKind = 'send' | 'publish' | 'post' | 'submit' | 'pay' | 'order' | 'delete'

export const FINAL_WORDS: Record<FinalKind, readonly string[]> = {
  send: ['send', 'share'],
  publish: ['publish', 'launch', 'go live'],
  post: ['post', 'tweet'],
  submit: ['submit', 'sign up', 'register'],
  pay: ['pay', 'subscribe', 'donate', 'transfer', 'confirm payment', 'submit payment'],
  order: ['buy', 'purchase', 'order', 'checkout', 'check out', 'place order', 'book now'],
  delete: ['delete', 'remove account']
}

export const FINAL_KINDS = Object.keys(FINAL_WORDS) as FinalKind[]

/** The kinds the plan card's yes covers in computer use (decisions §91.4). Never pay, order or delete. */
export const COVERED_KINDS: readonly FinalKind[] = ['send', 'publish', 'post', 'submit']

/** The kinds that ask every time, whatever was approved or named (decisions §91.3). */
export const ALWAYS_ASKS: readonly FinalKind[] = ['pay', 'order', 'delete']

const pattern = (words: readonly string[]): RegExp => new RegExp(`\\b(${words.join('|')})\\b`, 'i')

export const FINAL_STEP = pattern(FINAL_KINDS.flatMap((kind) => FINAL_WORDS[kind]))

const BY_KIND = FINAL_KINDS.map((kind) => ({ kind, test: pattern(FINAL_WORDS[kind]) }))

/** Every kind of final step a control's name reads as; empty when it isn't one. */
export function finalKinds(name: string): FinalKind[] {
  return BY_KIND.filter((each) => each.test.test(name)).map((each) => each.kind)
}

/**
 * Words that keep a control asking although its name also says send or submit: money,
 * an order, something removed, an account, or any number (an amount, a count). "Send
 * payment" and "Submit order" are paying and ordering, not sending.
 */
export const STILL_ASKS_WORDS =
  'payment|payments|paid|money|funds|invoice|bill|price|card|cart|basket|orders|trash|bin|erase|remove|wipe|discard|permanently|unsubscribe|cancel|account|password'

export const STILL_ASKS = new RegExp(`\\b(${STILL_ASKS_WORDS})\\b|[$€£¥₹]|\\d`, 'i')

/**
 * How a plan or the user's own message says that a step of a covered kind is wanted:
 * the kind's words as they are written in a sentence ("send", "sending", "sent").
 */
const NAMES: Record<string, RegExp> = {
  send: /\b(send(s|ing)?|sent|shar(e|es|ed|ing)|repl(y|ies|ied|ying)|forward(s|ed|ing)?)\b/i,
  publish: /\b(publish(es|ed|ing)?|launch(es|ed|ing)?|go(es|ing)? live)\b/i,
  post: /\b(post(s|ed|ing)?|tweet(s|ed|ing)?)\b/i,
  submit: /\b(submit(s|ted|ting)?|sign(s|ed|ing)? up|register(s|ed|ing)?)\b/i
}

/** Words beside a final-step word that make it about money or removing, not sending. */
const LOSS_WORDS =
  /\b(payment|payments|paid|money|funds|invoice|bill|price|card|cart|basket|orders|trash|bin|erase|remove|wipe|discard|permanently)\b|[$€£¥₹]/i

/**
 * Whether a control's name reads as paying, ordering or deleting (decisions §93.3): the
 * one protection that is on by default. "Send payment" pays; "Send" and "Post" don't.
 */
export function paysOrdersOrDeletes(name: string): boolean {
  const kinds = finalKinds(name)
  return (
    kinds.some((kind) => ALWAYS_ASKS.includes(kind)) || (kinds.length > 0 && LOSS_WORDS.test(name))
  )
}

/**
 * The covered kinds of final step that these texts name (decisions §91.4). The plan card's
 * yes covers a send only when the plan the user approved, or their own message, says to
 * send: text on the screen can't add such a step, since it is never passed in here.
 */
export function kindsNamedIn(texts: readonly string[]): FinalKind[] {
  const text = texts.join('\n')
  return COVERED_KINDS.filter((kind) => NAMES[kind].test(text))
}

/**
 * Whether the plan card's yes covers pressing a final-step control (decisions §91.4):
 * every kind its name reads as is one of the four, and nothing in the name says money,
 * an order or a deletion. When that isn't clear, it asks.
 */
export function coveredByYes(name: string): boolean {
  const kinds = finalKinds(name)
  return (
    kinds.length > 0 &&
    kinds.every((kind) => COVERED_KINDS.includes(kind)) &&
    !STILL_ASKS.test(name)
  )
}
