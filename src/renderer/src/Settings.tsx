// Layout v3: Settings as a full screen (decisions §86.10). The list panel has
// "Your settings", a search that filters as you type, the groups and Report a
// problem; the sheet shows the page. Only settings that work today are here:
// the mockup's new ones (start with Windows, interface size, the motion
// switches, the bubble colour) wait for the owner's choice.
import { useEffect, useState } from 'react'

import type { AccountView } from '../../preload/index.d'
import type { CloudModel, EngineState, OwnKeyModel, SetupState } from '../../shared/protocol'
import { shortcutLabel } from '../../shared/shortcut'
import { AvatarsPage } from './AvatarBuilder'
import { BrowserProfiles } from './BrowserProfiles'
import { ComputerUse } from './ComputerUse'
import { ProtectionsView } from './Protections'
import type { EngineClient } from './engine'
import { filterSettings, PLAN_NAME, settingsEntryFor } from './frame-lib'
import { ScreenAskRow } from './ScreenAsk'
import { SetupView, type FixHandler } from './Setup'
import { SoundRow } from './SoundRow'
import { VoiceRows } from './VoiceRows'
import type { SettingsPage, View } from './state'
import { setThemeChoice, themeChoice, THEME_CHOICES, type ThemeChoice } from './theme-lib'
import { Icon } from './ui'

const THEME_NAMES: Record<ThemeChoice, string> = { light: 'Light', dark: 'Dark', system: 'System' }

/** Light, Dark or System (decisions §98), kept on this computer. */
function ThemePicker(): React.JSX.Element {
  const [choice, setChoice] = useState<ThemeChoice>(themeChoice)
  return (
    <div className="segmented set-seg" role="radiogroup" aria-label="Theme">
      {THEME_CHOICES.map((c) => (
        <button
          key={c}
          role="radio"
          aria-checked={choice === c}
          className={choice === c ? 'seg on' : 'seg'}
          onClick={() => {
            setThemeChoice(c)
            setChoice(c)
          }}
        >
          {THEME_NAMES[c]}
        </button>
      ))}
    </div>
  )
}

/** Settings' list panel. */
export function SettingsList({
  view,
  onView,
  onReport
}: {
  view: View
  onView(view: View): void
  onReport(): void
}): React.JSX.Element {
  const [query, setQuery] = useState('')
  const groups = filterSettings(query)
  const on = settingsEntryFor(view)

  return (
    <nav className="side settings-list" aria-label="Settings pages">
      <h1 className="panel-title">Your settings</h1>
      <label className="panel-search">
        <Icon name="search" />
        <input
          type="search"
          placeholder="Search settings"
          aria-label="Search settings"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setQuery('')
            // Enter opens the first page that matches.
            if (e.key === 'Enter' && groups[0]) onView(groups[0].entries[0].view)
          }}
        />
      </label>
      <div className="side-scroll">
        {groups.map((g) => (
          <div key={g.title || 'top'} className="settings-group">
            {g.title && <p className="label">{g.title}</p>}
            {g.entries.map((e) => (
              <button
                key={e.id}
                className={on === e.id ? 'nav on' : 'nav'}
                aria-current={on === e.id ? 'page' : undefined}
                onClick={() => onView(e.view)}
              >
                <Icon name={e.icon} />
                <span className="nav-text">{e.label}</span>
                {e.link && <span className="age">Opens ›</span>}
              </button>
            ))}
          </div>
        ))}
        {groups.length === 0 && <p className="hint">No setting matches.</p>}
      </div>
      <div className="side-foot">
        <button className="nav" onClick={onReport}>
          <Icon name="flag" /> <span className="nav-text">Report a problem</span>
        </button>
      </div>
    </nav>
  )
}

/** One setting: a title, a line of help, and the control on the right. */
function SetRow({
  title,
  help,
  children
}: {
  title: React.ReactNode
  help?: React.ReactNode
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="set-row">
      <div className="set-main">
        <div className="set-title">{title}</div>
        {help && <div className="set-help">{help}</div>}
      </div>
      {children}
    </div>
  )
}

function Section({ h, children }: { h: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <section className="set-section">
      <h2 className="set-h">{h}</h2>
      <div className="set-card">{children}</div>
    </section>
  )
}

const PAGES: Record<SettingsPage, { title: string; desc: string }> = {
  general: { title: 'General', desc: 'How tasks run, what they may cost, and your rules.' },
  appearance: { title: 'Appearance', desc: 'Colours and motion on this computer.' },
  avatars: { title: 'Avatars', desc: 'Faces for your chats. Kept on this laptop only.' },
  sound: {
    title: 'Notifications and sound',
    desc: 'When Titan117 tells you something, and how it sounds.'
  },
  voice: {
    title: 'Voice',
    desc: 'Talking to Titan: the language you speak, and answers read aloud. All on this laptop.'
  },
  keyboard: { title: 'Keyboard', desc: 'Shortcuts that work anywhere in Titan117.' },
  profile: {
    title: 'Profile',
    desc: 'Your Titan117 account. Everything on this laptop works without it.'
  },
  plan: { title: 'Plan and credits', desc: 'Your plan, and the credits used on this laptop.' },
  screen: {
    title: 'Ask about the screen',
    desc: 'Show an agent part of your screen and ask about it.'
  },
  profiles: {
    title: 'Browser profiles',
    desc: 'Each agent signs in to sites in its own profile.'
  },
  computer: {
    title: 'Computer use',
    desc: 'What Titan may do in your desktop apps. Only you can change this, on this computer.'
  },
  protections: {
    title: 'Protections',
    desc: 'What Titan asks you about and holds back from. All are off until you switch them on. Only you can change this, on this computer.'
  },
  updates: { title: 'Updates', desc: 'Titan117 downloads updates and installs them on restart.' }
}

/** A Settings page that is new in layout v3 (the others are existing screens). */
export function SettingsPageView({
  page = 'general',
  client,
  engine,
  account,
  cloud,
  own,
  changed,
  onFix,
  onProblem
}: {
  page?: SettingsPage
  client: EngineClient | null
  engine: EngineState
  cloud: CloudModel[]
  own: OwnKeyModel[]
  account: AccountView | null
  changed: number
  onFix: FixHandler
  onProblem(error: unknown): void
}): React.JSX.Element {
  const p = PAGES[page]
  return (
    <div className="list-view settings-page">
      <header className="set-head">
        <h1 className="set-title-big">{p.title}</h1>
        <p className="set-desc">{p.desc}</p>
      </header>
      {page === 'general' && (
        <SetupView
          client={client}
          changed={changed}
          part="general"
          onFix={onFix}
          onProblem={onProblem}
        />
      )}
      {page === 'appearance' && (
        <Section h="Look">
          <SetRow title="Theme" help="System follows your computer's light or dark setting.">
            <ThemePicker />
          </SetRow>
          <SetRow
            title="Motion"
            help="Icons move once when you point at a control. Turn on reduced motion in your system's settings and nothing moves."
          >
            <span className="set-value">Follows your system</span>
          </SetRow>
        </Section>
      )}
      {page === 'avatars' && <AvatarsPage api={client} />}
      {page === 'sound' && (
        <>
          <SetupView
            client={client}
            changed={changed}
            part="notifications"
            onFix={onFix}
            onProblem={onProblem}
          />
          <SoundRow />
        </>
      )}
      {page === 'voice' && <VoiceRows />}
      {page === 'keyboard' && <Keyboard />}
      {page === 'profile' && <Profile account={account} />}
      {page === 'plan' && <Plan account={account} client={client} changed={changed} />}
      {page === 'screen' && <ScreenAskRow />}
      {page === 'profiles' && <BrowserProfiles />}
      {page === 'computer' && (
        <ComputerUse
          client={client}
          engine={engine}
          cloud={cloud}
          own={own}
          onProblem={onProblem}
        />
      )}
      {page === 'protections' && <ProtectionsView client={client} onProblem={onProblem} />}
      {page === 'updates' && <Updates version={engine.appVersion} />}
    </div>
  )
}

const mac = (): boolean => window.titan117.platform === 'darwin'

function Keyboard(): React.JSX.Element {
  const [screen, setScreen] = useState<string | null>(null)
  useEffect(() => {
    void window.titan117.screenAsk
      .status()
      .then((v) => setScreen(v.on ? shortcutLabel(v.shortcut, mac()) : null))
      .catch(() => setScreen(null))
  }, [])
  const mod = mac() ? '⌘' : 'Ctrl'
  const keys: [string, string, string][] = [
    ['Search', 'Tasks, screens, agents and folders.', `${mod} K`],
    ['New task', 'Start a task with Titan.', `${mod} N`],
    ['Show or hide the list', 'The list beside the page: tasks, or Settings’ pages.', `${mod} B`],
    ['What the task made', 'Open or close the right panel.', `${mod} .`],
    ['Back and forward', 'Between the screens you opened.', mac() ? '⌥ ← / →' : 'Alt ← / →']
  ]
  return (
    <Section h="Shortcuts">
      {keys.map(([t, d, k]) => (
        <SetRow key={t} title={t} help={d}>
          <kbd className="set-kbd">{k}</kbd>
        </SetRow>
      ))}
      {screen && (
        <SetRow title="Ask about the screen" help="Change it on Ask about the screen.">
          <kbd className="set-kbd">{screen}</kbd>
        </SetRow>
      )}
    </Section>
  )
}

function Profile({ account }: { account: AccountView | null }): React.JSX.Element {
  const signedIn = !!account?.signedIn
  return (
    <Section h="Account">
      <SetRow
        title={signedIn ? 'Signed in' : 'Not signed in'}
        help={
          signedIn
            ? 'Your account page has your name, email and two-factor sign-in.'
            : 'Sign in to use credits, remote control and the web library.'
        }
      >
        {signedIn ? (
          <span className="set-btns">
            <button className="btn" onClick={() => void window.titan117.account.openPage()}>
              Account page
            </button>
            <button className="btn" onClick={() => void window.titan117.account.signOut()}>
              Sign out
            </button>
          </span>
        ) : (
          <button
            className="btn btn-primary"
            disabled={!account?.configured}
            title={account?.configured ? undefined : 'No account is set up in this build'}
            onClick={() => void window.titan117.account.signIn().catch(() => undefined)}
          >
            Sign in
          </button>
        )}
      </SetRow>
    </Section>
  )
}

function Plan({
  account,
  client,
  changed
}: {
  account: AccountView | null
  client: EngineClient | null
  changed: number
}): React.JSX.Element {
  const [today, setToday] = useState<number | null>(null)
  useEffect(() => {
    client
      ?.get<SetupState>('/v1/setup')
      .then((s) => setToday(s.creditsToday ?? 0))
      .catch(() => setToday(null))
  }, [client, changed])
  const plan = account?.plan ? PLAN_NAME[account.plan] : null
  return (
    <Section h="Plan">
      <SetRow
        title="Plan"
        help={
          account?.signedIn
            ? 'Change it on your account page. Your own keys always work.'
            : 'Sign in to see your plan. Your own keys always work.'
        }
      >
        {account?.signedIn ? (
          <span className="set-btns">
            <span className="set-value">{plan ?? 'No plan'}</span>
            <button className="btn" onClick={() => void window.titan117.account.openPage()}>
              See plans
            </button>
          </span>
        ) : (
          <span className="set-value">Not signed in</span>
        )}
      </SetRow>
      <SetRow
        title="Credits used today"
        help="On this laptop, by models you don’t bring your own key for. Limits are on General."
      >
        <span className="set-value">{today === null ? '—' : today.toLocaleString()}</span>
      </SetRow>
    </Section>
  )
}

function Updates({ version }: { version: string }): React.JSX.Element {
  const [state, setState] = useState<{ state: string; version?: string } | null>(null)
  useEffect(() => {
    void window.titan117.updates
      .state()
      .then(setState)
      .catch(() => setState(null))
  }, [])
  const ready = state?.state === 'ready'
  return (
    <Section h="Updates">
      <SetRow
        title="Version"
        help={
          ready
            ? `Titan117 ${state?.version ?? ''} is downloaded. Restart to update, at the top of the window, installs it.`
            : 'Titan117 looks for updates by itself and downloads them in the background.'
        }
      >
        <span className="set-value mono">{version}</span>
      </SetRow>
    </Section>
  )
}
