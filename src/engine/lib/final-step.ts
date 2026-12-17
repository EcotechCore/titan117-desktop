/**
 * Words on a control that make it a final step: publish, post, send, pay and
 * the like (decisions §29, §89.3). The browser tools and computer use both
 * read a control's own name with this before they press it.
 */
export const FINAL_STEP =
  /\b(publish|post|tweet|send|pay|buy|purchase|order|checkout|check out|place order|subscribe|donate|transfer|delete|remove account|confirm payment|submit payment|book now|sign up|register|launch|go live|share)\b/i
