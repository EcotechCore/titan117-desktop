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
export type AppLevel = 'full' | 'click' | 'view' | 'never'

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

/** The user's own changes, made only in Settings on the laptop (§89.4). */
export interface ComputerSettings {
  /** View-only apps the user raised to full, by program path. */
  raised: string[]
  /** Apps the user never wants used, by program path. */
  never: string[]
}

export const NO_SETTINGS: ComputerSettings = { raised: [], never: [] }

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
  if (all.some((n) => NEVER.has(n))) return 'never'
  if (all.some((n) => BROWSERS.has(n))) return 'view'
  // "terminal64.exe" is MetaTrader's name for itself, not a shell.
  if (all.some((n) => MONEY_NAMES.has(n)) || MONEY_WORDS.test(facts.product)) return 'view'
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
  own: string[] = []
): AppLevel {
  if (own.some((path) => same(path, facts.path))) return 'never'
  const built = builtInLevel(facts)
  if (built === 'never') return 'never'
  if (settings.never.some((path) => same(path, facts.path))) return 'never'
  if (built === 'view' && settings.raised.some((path) => same(path, facts.path))) return 'full'
  return built
}

/** Whether the user may raise this app in Settings: only a view-only one. */
export function canRaise(facts: AppFacts): boolean {
  return builtInLevel(facts) === 'view'
}

export function isBrowser(facts: AppFacts): boolean {
  return names(facts).some((n) => BROWSERS.has(n))
}

/** Apps with broad reach say so on the plan card (§89.3). */
export function reachWarning(facts: AppFacts): string | null {
  const all = names(facts)
  if (all.includes('explorer')) return 'can open, change or delete any file, and start programs'
  if (all.includes('systemsettings') || all.includes('control')) return 'can change system settings'
  return null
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
