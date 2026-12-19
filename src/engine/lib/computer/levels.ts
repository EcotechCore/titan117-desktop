/**
 * What a task may do in a desktop app (decisions §89.4). An app is known by
 * its program file: its name, the name its maker built it under (which
 * renaming the file doesn't change) and what it says it is. The list is part
 * of the app (core) and grows with our releases.
 *
 *   full   click, type, drag and shortcuts
 *   click  click and scroll, no typing or shortcuts (code editors)
 *   view   seen in screenshots only (browsers; banking, trading, crypto)
 *   never  not touched and never shown (terminals, admin tools, password
 *          managers, Titan117 itself)
 */
import type {
  ComputerAppChoice,
  ComputerAppLevel,
  ComputerUseSettings
} from '../../../shared/protocol'

export type AppLevel = ComputerAppLevel

/** What the helper reads from a program file. */
export interface AppFacts {
  path: string
  /** The file name the maker built it under (its version information). */
  original: string
  /** What it calls itself: "Microsoft Excel". */
  product: string
  /** Who signed it, or '' when it isn't signed. */
  signer: string
}

/** One app the user chose in Settings: the program and who signed it when they chose it. */
export type AppChoice = ComputerAppChoice

/** The user's own changes, made only in Settings on the laptop (§89.4). */
export type ComputerSettings = ComputerUseSettings

/** A computer-use task stops and asks at $1 unless the user chose another amount (§89.8). */
export const DEFAULT_TASK_LIMIT_USD = 1

export const NO_SETTINGS: ComputerSettings = {
  raised: [],
  never: [],
  taskLimitUsd: DEFAULT_TASK_LIMIT_USD,
  model: null,
  lines: 'auto',
  goOn: false,
  checks: 'auto',
  overlay: 'tasks',
  pointer: 'standard'
}

/** Settings as they were saved, whatever an older build or a damaged value left there. */
export function readSettings(raw: unknown): ComputerSettings {
  const from = (raw ?? {}) as Record<string, unknown>
  const list = (value: unknown): AppChoice[] =>
    (Array.isArray(value) ? value : [])
      .map((item): AppChoice | null => {
        if (typeof item === 'string') return item ? { path: item, signer: '', name: '' } : null
        const each = (item ?? {}) as Record<string, unknown>
        if (typeof each['path'] !== 'string' || !each['path']) return null
        return {
          path: each['path'],
          signer: typeof each['signer'] === 'string' ? each['signer'] : '',
          name: typeof each['name'] === 'string' ? each['name'] : ''
        }
      })
      .filter((item): item is AppChoice => item !== null)
  const limit = Number(from['taskLimitUsd'])
  return {
    raised: list(from['raised']),
    never: list(from['never']),
    taskLimitUsd: Number.isFinite(limit) && limit > 0 ? limit : DEFAULT_TASK_LIMIT_USD,
    model: typeof from['model'] === 'string' && from['model'] ? from['model'] : null,
    lines: from['lines'] === 'lines' || from['lines'] === 'tools' ? from['lines'] : 'auto',
    // Only an exact `true` switches it on: anything else an older build left is off.
    goOn: from['goOn'] === true,
    checks: from['checks'] === 'off' ? 'off' : 'auto',
    overlay: from['overlay'] === 'off' || from['overlay'] === 'always' ? from['overlay'] : 'tasks',
    pointer: from['pointer'] === 'assistive' ? 'assistive' : 'standard'
  }
}

const NEVER = new Set([
  // Terminals and shells.
  'cmd',
  'powershell',
  'powershell_ise',
  'pwsh',
  'windowsterminal',
  'wt',
  'openconsole',
  'conhost',
  'mintty',
  'bash',
  'git-bash',
  'wsl',
  'wslhost',
  'ubuntu',
  'alacritty',
  'wezterm-gui',
  'hyper',
  'tabby',
  'putty',
  'kitty',
  'mobaxterm',
  'securecrt',
  // Tools that change the system.
  'regedit',
  'taskmgr',
  'mmc',
  'eventvwr',
  'perfmon',
  'resmon',
  'msconfig',
  'procexp',
  'procexp64',
  'securityhealthhost',
  'sechealthui',
  'consent',
  'credentialuibroker',
  // Password managers.
  '1password',
  'keepass',
  'keepassxc',
  'bitwarden',
  'lastpass',
  'dashlane',
  'nordpass',
  'protonpass',
  'proton pass',
  'enpass',
  'roboform',
  'keeperpasswordmanager'
])

const BROWSERS = new Set([
  'chrome',
  'msedge',
  'firefox',
  'brave',
  'opera',
  'opera_gx',
  'vivaldi',
  'arc',
  'iexplore',
  'chromium',
  'librewolf',
  'waterfox',
  'tor',
  'duckduckgo',
  'zen',
  'thorium'
])

const MONEY_NAMES = new Set([
  'tradingview',
  'terminal',
  'terminal64',
  'metatrader',
  'thinkorswim',
  'tws',
  'ibgateway',
  'binance',
  'coinbase',
  'kraken',
  'exodus',
  'ledger live',
  'electrum',
  'etoro',
  'revolut',
  'trezor suite',
  'atomic wallet'
])
const MONEY_WORDS =
  /\b(bank|banking|trading|trader|broker|brokerage|crypto|wallet|bitcoin|ethereum|binance|coinbase|kraken|metatrader|tradingview|thinkorswim|e-?banking)\b/i

/**
 * Publishers whose programs are password managers, whatever the file is called
 * and whatever its version information says (§89.4: known by the signature too).
 */
const NEVER_SIGNERS =
  /\b(agilebits|1password|bitwarden|dashlane|lastpass|keeper security|nordpass|enpass|siber systems|dominik reichl|keepassxc)\b/i

/** Publishers of trading, crypto and wallet programs: view only. */
const MONEY_SIGNERS =
  /\b(binance|coinbase|payward|kraken|ledger|satoshilabs|trezor|exodus movement|metaquotes|interactive brokers|tradingview|etoro|revolut|electrum)\b/i

const EDITORS = new Set([
  'code',
  'code - insiders',
  'vscodium',
  'cursor',
  'windsurf',
  'antigravity',
  'devenv',
  'idea64',
  'pycharm64',
  'webstorm64',
  'phpstorm64',
  'rider64',
  'clion64',
  'goland64',
  'rubymine64',
  'datagrip64',
  'studio64',
  'fleet',
  'sublime_text',
  'notepad++',
  'atom',
  'zed',
  'eclipse',
  'netbeans64',
  'gvim',
  'nvim-qt'
])

/** A program's file name and the name its maker built it under, in small letters, without ".exe". */
export function fileNames(facts: AppFacts): string[] {
  return names(facts)
}

function names(facts: AppFacts): string[] {
  const base = (value: string): string =>
    (value.split(/[\\/]/).pop() ?? '')
      .toLowerCase()
      .replace(/\.mui$/, '')
      .replace(/\.exe$/, '')
  return [base(facts.path), base(facts.original)].filter(Boolean)
}

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

/** The level our own list gives, before the user's changes. */
export function builtInLevel(facts: AppFacts): AppLevel {
  const all = names(facts)
  if (all.length === 0) return 'never'
  if (all.some((n) => NEVER.has(n)) || NEVER_SIGNERS.test(facts.signer)) return 'never'
  if (all.some((n) => BROWSERS.has(n))) return 'view'
  // "terminal64.exe" is MetaTrader's name for itself, not a shell.
  if (
    all.some((n) => MONEY_NAMES.has(n)) ||
    MONEY_WORDS.test(facts.product) ||
    MONEY_SIGNERS.test(facts.signer)
  )
    return 'view'
  if (all.some((n) => EDITORS.has(n))) return 'click'
  return 'full'
}

/**
 * The level for a task: Titan117's own programs and our never list can't be
 * changed; the user can add to never, and raise a view-only app to full.
 */
export function levelFor(
  facts: AppFacts,
  settings: ComputerSettings,
  own: string[] = [],
  /**
   * Whether our own view-only and click-only limits apply (the "app limits" protection).
   * Off, a browser, a money app or an editor is used in full. Our never list (terminals,
   * admin tools, password managers) and the user's own stay either way.
   */
  limits = true
): AppLevel {
  if (own.some((path) => same(path, facts.path))) return 'never'
  const built = builtInLevel(facts)
  if (built === 'never') return 'never'
  // Never goes by the place alone: stricter is always safe.
  if (settings.never.some((choice) => same(choice.path, facts.path))) return 'never'
  if (!limits) return 'full'
  if (built === 'view' && settings.raised.some((choice) => stillThe(choice, facts))) return 'full'
  return built
}

/**
 * A raise holds only while the program at that place is signed by whoever
 * signed it when the user raised it: another program put there doesn't inherit it.
 */
export function stillThe(choice: AppChoice, facts: AppFacts): boolean {
  return same(choice.path, facts.path) && choice.signer.trim() === facts.signer.trim()
}

/** Whether the user may raise this app in Settings: only a view-only one. */
export function canRaise(facts: AppFacts): boolean {
  return builtInLevel(facts) === 'view'
}

export function isBrowser(facts: AppFacts): boolean {
  return names(facts).some((n) => BROWSERS.has(n))
}

/** Words in a program's name that say nothing about which program it is. */
const PLAIN_WORDS = new Set([
  'microsoft',
  'google',
  'mozilla',
  'adobe',
  'apple',
  'the',
  'app',
  'application',
  'browser',
  'desktop',
  'windows',
  'for',
  'and',
  'inc',
  'corporation',
  'client',
  'web'
])

const words = (text: string): string =>
  ` ${text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim()} `

/**
 * Whether the user's own words name this app (decisions §91.4): its whole name ("Microsoft
 * Edge"), its file's name ("msedge"), or the words of its name that tell it apart ("Edge",
 * "Excel"; for "Visual Studio Code", all three). Whole words only. The caller passes only
 * what the user typed to the task: never text from the screen, a file, a page or an agent.
 */
export function namedIn(said: readonly string[], facts: AppFacts): boolean {
  const text = said.map(words).join('\n')
  if (!text.trim()) return false
  const has = (phrase: string): boolean => phrase.length >= 3 && text.includes(` ${phrase} `)
  const name = words(appName(facts)).trim()
  if (has(name)) return true
  if (names(facts).some((file) => has(words(file).trim()))) return true
  const telling = name.split(' ').filter((word) => word.length >= 3 && !PLAIN_WORDS.has(word))
  return telling.length > 0 && telling.every(has)
}

/** Apps with broad reach say so on the plan card (§89.3). */
export function reachWarning(facts: AppFacts): string | null {
  const all = names(facts)
  if (all.includes('explorer')) return 'can open, change or delete any file, and start programs'
  if (all.includes('systemsettings') || all.includes('control')) return 'can change system settings'
  return null
}

/** What Settings says before a view-only app is raised (§89.4). */
export function raiseWarning(facts: AppFacts): string {
  const unsigned = facts.signer.trim()
    ? ''
    : " It isn't signed, so Titan117 knows it only by where it is on this computer."
  return (
    (isBrowser(facts)
      ? "Clicks in this browser won't pass Titan117's site checks; the browser tool does."
      : 'Titan will be able to click and type in this app, which may move money or change an account.') +
    unsigned
  )
}

export function levelWords(level: AppLevel): string {
  return level === 'full'
    ? 'full: click, type and shortcuts'
    : level === 'click'
      ? 'click only: no typing'
      : level === 'view'
        ? 'view only: seen, never clicked'
        : 'never used'
}

/** A name a person recognises: what the program calls itself, or its file name. */
export function appName(facts: AppFacts): string {
  const file = (facts.path.split(/[\\/]/).pop() ?? facts.path).replace(/\.exe$/i, '')
  return facts.product.trim() || file
}
