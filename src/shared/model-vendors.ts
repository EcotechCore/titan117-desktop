/**
 * Which company a model belongs to (decisions §102.1), for the model picker in the chat.
 *
 * Each company gets a small mark of our own: a rounded tile in a colour with one or two
 * letters. They are not the companies' logos: no logo file or trademarked shape is used,
 * so there is nothing to licence. The company's name is always written beside the mark.
 */
import { CLOUD_MODEL_PREFIX, LOCAL_MODEL_PREFIX, OWN_KEY_PREFIXES } from './protocol'

export interface ModelVendor {
  id: string
  /** The company's name, as people say it. */
  name: string
  /** One or two letters for the mark. */
  letters: string
  /** The tile's colour, and the colour of the letters on it (at least 4.5:1). */
  color: string
  ink: string
}

const WHITE = '#ffffff'
const DARK = '#1f1f1f'

/** In order: the first whose pattern is found in the model's id or name wins. */
const VENDORS: (ModelVendor & { match: RegExp })[] = [
  {
    id: 'anthropic',
    name: 'Anthropic',
    letters: 'A',
    color: '#b5532f',
    ink: WHITE,
    match: /anthropic|claude/
  },
  {
    id: 'openai',
    name: 'OpenAI',
    letters: 'O',
    color: '#0d7a5f',
    ink: WHITE,
    match: /openai|\bgpt|\bo[134](-|\b)|chatgpt/
  },
  {
    id: 'google',
    name: 'Google',
    letters: 'G',
    color: '#1a66d6',
    ink: WHITE,
    match: /google|gemini|gemma/
  },
  {
    id: 'meta',
    name: 'Meta',
    letters: 'M',
    color: '#0a5fd8',
    ink: WHITE,
    match: /meta-llama|\bmeta\b|llama/
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    letters: 'Mi',
    color: '#c2410c',
    ink: WHITE,
    match: /mistral|mixtral|codestral|ministral|pixtral|devstral/
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    letters: 'D',
    color: '#3b55d9',
    ink: WHITE,
    match: /deepseek/
  },
  {
    id: 'xai',
    name: 'xAI',
    letters: 'x',
    color: '#3c4043',
    ink: WHITE,
    match: /x-ai|\bxai\b|grok/
  },
  {
    id: 'alibaba',
    name: 'Alibaba',
    letters: 'Q',
    color: '#5b45d6',
    ink: WHITE,
    match: /qwen|alibaba|\bqwq/
  },
  {
    id: 'microsoft',
    name: 'Microsoft',
    letters: 'Ms',
    color: '#0067b8',
    ink: WHITE,
    match: /microsoft|\bphi-?\d|wizardlm/
  },
  {
    id: 'amazon',
    name: 'Amazon',
    letters: 'Am',
    color: '#ffb84d',
    ink: DARK,
    match: /amazon|\bnova-/
  },
  { id: 'nvidia', name: 'NVIDIA', letters: 'N', color: '#8fd13f', ink: DARK, match: /nvidia/ },
  {
    id: 'cohere',
    name: 'Cohere',
    letters: 'C',
    color: '#39594d',
    ink: WHITE,
    match: /cohere|command-r/
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    letters: 'P',
    color: '#1b6f7a',
    ink: WHITE,
    match: /perplexity|sonar/
  },
  {
    id: 'moonshot',
    name: 'Moonshot AI',
    letters: 'K',
    color: '#3c4043',
    ink: WHITE,
    match: /moonshot|kimi/
  },
  {
    id: 'zai',
    name: 'Z.ai',
    letters: 'Z',
    color: '#3c4043',
    ink: WHITE,
    match: /z-ai|zhipu|\bglm/
  },
  { id: 'minimax', name: 'MiniMax', letters: 'Mx', color: '#b3261e', ink: WHITE, match: /minimax/ }
]

/** A model with no company we know: its own first letter, in grey. */
function unknown(slug: string): ModelVendor {
  const clean = slug.replace(/[^a-z0-9]+/gi, ' ').trim()
  const name = clean ? clean.replace(/\b\w/g, (c) => c.toUpperCase()) : 'Model'
  return {
    id: slug || 'model',
    name,
    letters: (clean[0] ?? 'M').toUpperCase(),
    color: '#5f6368',
    ink: WHITE
  }
}

/** A model that runs on this laptop and whose family we don't know. */
export const LOCAL_VENDOR: ModelVendor = {
  id: 'local',
  name: 'On this laptop',
  letters: 'L',
  color: '#5f6368',
  ink: WHITE
}

/**
 * The company behind a model id (`openrouter:anthropic/claude-…`, `anthropic:claude-…`,
 * `local:qwen…`). `name` is the model's display name, used for local models, whose ids
 * are our own.
 */
export function vendorOf(modelId: string, name = ''): ModelVendor {
  const own = (Object.entries(OWN_KEY_PREFIXES) as [string, string][]).find(([, prefix]) =>
    modelId.startsWith(prefix)
  )
  if (own) return strip(VENDORS.find((v) => v.id === own[0])!)
  const local = modelId.startsWith(LOCAL_MODEL_PREFIX)
  const rest = local
    ? modelId.slice(LOCAL_MODEL_PREFIX.length)
    : modelId.startsWith(CLOUD_MODEL_PREFIX)
      ? modelId.slice(CLOUD_MODEL_PREFIX.length)
      : modelId
  // OpenRouter's ids start with the company: `anthropic/claude-…`.
  const slug = !local && rest.includes('/') ? rest.split('/')[0]!.toLowerCase() : ''
  const text = `${slug || rest} ${name}`.toLowerCase()
  const known =
    VENDORS.find((v) => v.match.test(slug || text)) ?? VENDORS.find((v) => v.match.test(text))
  if (known) return strip(known)
  return local ? LOCAL_VENDOR : unknown(slug || rest.split(/[-_:.]/)[0] || '')
}

function strip(v: ModelVendor & { match?: RegExp }): ModelVendor {
  return { id: v.id, name: v.name, letters: v.letters, color: v.color, ink: v.ink }
}

/** A cloud model's name without the company in front: "Anthropic: Claude Sonnet" → "Claude Sonnet". */
export function shortModelName(name: string): string {
  const at = name.indexOf(': ')
  return at > 0 && at < 24 ? name.slice(at + 2) : name
}
