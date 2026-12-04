/** Reading what the user typed, for the free actions (decisions §73). */

/** Small letters, no accents, no polite words, one space between words. */
export function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[“”„«»]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

const BEFORE =
  /^(?:(?:hey|hi|hello|ok|salut|buna) )?(?:titan[,:]? )?(?:please |pls |can you |could you |would you |will you |te rog(?: sa)? |poti sa |imi poti |poti )*/
const AFTER = /(?:,? (?:please|pls|for me|now|thanks|thank you|te rog|acum|multumesc))*[.!?]*$/

export function request(text: string): string {
  return plain(text).replace(BEFORE, '').replace(AFTER, '').trim()
}

/** A word that says the sentence asks for more than one simple thing, or for judgement. */
const MORE =
  /(?:^| )(?:and|then|also|but|or|that|which|where|who|with|without|except|about|containing|because|if|when|after|before|apoi|si|dar|sau|care|unde|fara|despre|daca|dupa|inainte|cu|pentru|si|summari[sz]e|fix|change|delete|send|rezuma|repara|schimba|sterge|trimite)(?: |$)|[,;:\n]/

/** The name in a request, or null when it isn't plainly one name. */
export function simpleName(raw: string, maxWords: number): string | null {
  const quoted = /^"([^"]{1,80})"$/.exec(raw.trim())
  if (quoted) return quoted[1].trim() || null
  const name = raw.trim()
  if (!name || name.length > 80 || name.includes('"') || MORE.test(name)) return null
  return name.split(' ').length <= maxWords ? name : null
}

/** The one thing with this name; null when there is none, or more than one. */
export function only<T>(items: T[], names: (item: T) => string[], wanted: string): T | null {
  const want = plain(wanted)
  const found = items.filter((i) => names(i).some((n) => plain(n) === want))
  return found.length === 1 ? found[0] : null
}
