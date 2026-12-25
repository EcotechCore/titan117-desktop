// The window (layout v2, decisions §67): a toolbar, a short sidebar, the chat
// as a white sheet, and the right panel as its own sheet that opens like a
// drawer. Everything it shows comes from the engine's local API.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'

import { FREE_MODEL, MAX_PICTURES } from '../../shared/protocol'
import { matchPhrase } from '../../shared/computer-phrases'
import type {
  AgentDef,
  ApprovalAnswer,
  CloudModel,
  Effort,
  EngineState,
  Estimate,
  LocalModel,
  OwnKeyModel,
  Task,
  TaskDetail
} from '../../shared/protocol'
import { connect, type EngineClient } from './engine'
import { initialState, reducer } from './state'
import { TaskView } from './TaskView'
import { SplitView } from './SplitView'
import {
  closePane,
  focus,
  MAX_PANES,
  openBeside,
  prune,
  readSplit,
  SPLIT_KEY,
  type Split
} from './split-lib'
import { folderName } from './format'
import { stateOf } from './avatar/look'
import { Eyes, Icon, type EyesState } from './ui'
import { LeaseWarning, LockScreen } from './Account'
import { useAccount } from './useAccount'
import { ApprovalsView, ModelsView } from './Views'
import { LearningView } from './Learning'
import { isLearningView, learningTab } from './learning-lib'
import { ConnectorsView } from './Connectors'
import { AddonsView, SafeModeBanner } from './Addons'
import { DataRecoveryNotice } from './DataRecovery'
import { play, record, stopPlaying, type Recording } from './voice'
import { createTalk, wireTalkKey, type Talk, type TalkState } from './talk'
import {
  barTakesEsc,
  chosenLanguage,
  readVoiceSettings,
  spokenAnswer,
  talkBarView
} from './voice-settings-lib'
import type { TalkBarView } from '../../shared/talk-bar'
import { TalkFirst } from './TalkFirst'
import type { TalkKeyView } from '../../preload/index.d'
import { shortcutLabel } from '../../shared/shortcut'
import { playSound } from './sound'
import { ALL_PROTECTIONS } from '../../shared/protections'
import { ReadAloudBar, type Reading } from './ReadAloudBar'
import { VoiceBar } from './VoiceBar'
import { ArtifactPanel, ArtifactsView } from './Artifacts'
import { SearchView } from './Search'
import { ReportDialog } from './Reports'
import { SetupView, SetupWizard, type FixHandler } from './Setup'
import { DocumentsView } from './Documents'
import { CodeView } from './Code'
import { AppsView } from './Apps'
import { SidebarAppView, type SidebarAppInfo } from './SidebarApp'
import { AgentsView } from './Agents'
import { TaskLearn } from './Learned'
import { CompareView } from './Compare'
import { AutomationsView } from './Automations'
import { MarketingView } from './Marketing'
import { VideoStudio } from './VideoStudio'
import { RemoteView } from './Remote'
import { TeamView } from './Team'
import type { ScreenPicture, TeamsView } from '../../preload/index.d'
import { MediaModelsView } from './Media'
import type { KeyProvider, ReportMode } from '../../shared/protocol'
import { OwnKeys } from './Keys'
import { contextUse, folderOf, handOverOf } from './layout-lib'
import { ContextMeter } from './ContextMeter'
import { lastCompaction } from './context-lib'
import { ComputerUsePanel } from './ComputerUsePanel'
import { canSteer } from './computer-panel-lib'
import { AvatarPickerButton, ChatAvatar } from './AvatarBuilder'
import { useAvatars } from './avatar/avatars-client'
import { AgentMenu, AskMenu, EffortMenu, EnvironmentMenu, ModelMenu } from './ChatControls'
import { RightPanel } from './RightPanel'
import { AutomationsPanel } from './AutomationsCalendar'
import { defaultSlot } from './calendar-lib'
import { RecordingsPanel, RecordingsView } from './Recordings'
import { LibraryPanel, LibraryView } from './Library'
import { MarketplaceView } from './Marketplace'
import {
  movePin,
  NO_PINS,
  pinItem,
  pinnedList,
  unpinItem,
  type RailPins
} from '../../shared/rail-pins'
import { initialCal, type CalState } from './automations-data'
import { listPanel, PLAN_NAME, settingsLabel } from './frame-lib'
import { Rail } from './Rail'
import { SettingsList, SettingsPageView } from './Settings'
import { ChatsPanel, Palette } from './Shell'
import { eventSound, listenForActionSounds } from './sound'
import type { View } from './state'

/** Titan's own colour: its dot and eyes stay tomato whatever the accent (decisions §67). */
const TITAN_COLOR = '#ff6347'

/** Typed in the talk bar, and the task couldn't start (no model, the engine away…). */
const NOT_STARTED = 'Titan couldn’t start that. Open Titan117 to see why.'

/** The Talk button's first-time card was answered (decisions §100.6): on this computer. */
const TALK_ASKED = 'titan117.talkAsked'
function talkAsked(): boolean {
  try {
    return localStorage.getItem(TALK_ASKED) === '1'
  } catch {
    return true
  }
}
function markTalkAsked(): void {
  try {
    localStorage.setItem(TALK_ASKED, '1')
  } catch {
    // Storage off: the card shows again next time, nothing else.
  }
}

/** What the toolbar's breadcrumb says when no task is open. */
const VIEW_TITLE: Partial<Record<View['kind'], string>> = {
  start: 'New task',
  approvals: 'Approvals',
  artifacts: 'Library / All artifacts',
  documents: 'Library / Folder reading',
  library: 'Library',
  code: 'Code',
  apps: 'Apps',
  agents: 'Agents',
  compare: 'Compare models',
  automations: 'Automations',
  recordings: 'Recordings',
  marketing: 'Marketing',
  team: 'Team',
  marketplace: 'Marketplace',
  addons: 'Add-ons',
  'sidebar-app': 'Apps'
}

const PROMPTS = [
  'Find every invoice in my folder and total them in a CSV.',
  'Read https://titan117.com and tell me what it offers.',
  'Research the rules for e-invoicing in Romania and make a report with sources.',
  'Rename the photos in my folder by the date they were taken.',
  'Remember that our company is called … and what we sell.'
]

function App(): React.JSX.Element {
  const [state, dispatch] = useReducer(reducer, initialState)
  const client = useRef<EngineClient | null>(null)
  // The same client, as state, for the views that load their own lists.
  const [api, setApi] = useState<EngineClient | null>(null)
  const [text, setText] = useState('')
  // Crops of the screen waiting in the message box (decisions §80).
  const [pictures, setPictures] = useState<ScreenPicture[]>([])
  const [estimate, setEstimate] = useState<Estimate | null>(null)
  // What the text would do without AI (decisions §73), and whether the user wants AI anyway.
  const [free, setFree] = useState<{ text: string; title: string; ai?: boolean } | null>(null)
  const [withAi, setWithAi] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const input = useRef<HTMLTextAreaElement>(null)
  const account = useAccount()
  const recording = useRef<Recording | null>(null)
  const [voice, setVoice] = useState<'off' | 'recording' | 'transcribing'>('off')
  // Deep research (16.8): the next new task runs as research.
  const [research, setResearch] = useState(false)
  // Show me how (decisions §92.6): the next new task only looks at the screen and draws on it.
  const [guide, setGuide] = useState(false)
  // Error reports (19.7): "never" means no card after an error; Report a problem still works.
  const [reportMode, setReportMode] = useState<ReportMode>('ask')
  // The first-launch wizard (1.12), until it's finished or skipped.
  const [wizard, setWizard] = useState(false)
  // A downloaded update waiting for a restart (1.10).
  const [update, setUpdate] = useState<string | null>(null)
  // Ctrl K search, and the message box's + menu.
  const [palette, setPalette] = useState(false)
  const [plus, setPlus] = useState(false)
  // The + menu closes on Escape and on a press anywhere outside it, like every other menu.
  const plusMenu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!plus) return
    const away = (e: PointerEvent): void => {
      if (!plusMenu.current?.contains(e.target as Node)) setPlus(false)
    }
    const esc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setPlus(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [plus])
  // Sidebar apps (6.2): read again whenever the engine says they changed.
  const [sidebarApps, setSidebarApps] = useState<SidebarAppInfo[]>([])
  const sidebarChanged = state.changed.sidebar ?? 0
  // The team (4.2): agents in the sidebar under their teams; the one a new task goes to.
  const [agents, setAgents] = useState<AgentDef[]>([])
  const [agentName, setAgentName] = useState('Titan')
  // The next chat's effort and set of folders (decisions §102.1, §102.2); a chat keeps its own.
  const [effort, setEffort] = useState<Effort | null>(null)
  const [envId, setEnvId] = useState<string | null>(null)
  // The icon each agent wears (decisions §102.6), for the agent menu.
  const { agentAvatar } = useAvatars(api)
  /** The agent whose page sent the user to Automations (a schedule or trigger for it, 4.1). */
  const [automateAgent, setAutomateAgent] = useState<string | null>(null)
  // Automations' calendar (decisions §86.6): shared by its list panel and its sheet.
  const [cal, setCal] = useState<CalState>(initialCal)
  const [teamBrand, setTeamBrand] = useState<TeamsView['brand']>(null)
  // Sound on actions (decisions §84): one listener for the window, off until turned on.
  useEffect(() => listenForActionSounds(), [])
  useEffect(() => {
    const offTeams = window.titan117.teams.onChange((v) => setTeamBrand(v.brand))
    void window.titan117.teams
      .status()
      .then((v) => setTeamBrand(v.brand))
      .catch(() => undefined)
    return offTeams
  }, [])
  const agentsChanged = state.changed.agents ?? 0
  // The Library reads documents, artifacts, skills and agents (decisions §86.8).
  const libraryChanged =
    (state.changed.documents ?? 0) +
    (state.changed.artifacts ?? 0) +
    (state.changed.skills ?? 0) +
    agentsChanged
  useEffect(() => {
    if (!api) return
    api
      .get<{ agents: AgentDef[] }>('/v1/agents')
      .then((r) => setAgents(r.agents))
      .catch(() => undefined)
  }, [api, agentsChanged])
  const draftAgent = agents.find((a) => a.name === agentName) ?? null
  useEffect(() => {
    if (!api) return
    api
      .get<{ apps: SidebarAppInfo[] }>('/v1/sidebar')
      .then((r) => setSidebarApps(r.apps))
      .catch(() => undefined)
  }, [api, sidebarChanged])
  // The icon column's pins (decisions §86.4), read again when first launch closes (it may pin some).
  const [railPins, setRailPins] = useState<RailPins>(NO_PINS)
  useEffect(() => {
    if (!api || wizard) return
    api
      .get<{ pins: RailPins }>('/v1/rail')
      .then((r) => setRailPins(r.pins))
      .catch(() => undefined)
  }, [api, wizard])
  const appIds = sidebarApps.map((a) => a.id)
  const pinned = pinnedList(railPins, appIds)
  const savePins = (next: RailPins): void => {
    setRailPins(next)
    void api
      ?.send<{ pins: RailPins }>('PUT', '/v1/rail', { pins: next })
      .then((r) => setRailPins(r.pins))
      .catch(fail)
  }

  const { engine, view, model } = state
  const viewKind = useRef(view.kind)
  // The talk key (decisions §92.7): what the window shows while Titan listens.
  const [talk, setTalk] = useState<{ state: TalkState; note?: string }>({ state: 'off' })
  /**
   * The talk bar and the Talk button (decisions §100.5–6): set by the mount effect, which
   * owns the microphone. `open` listens, `type` opens Type instead, `speak` reads a talk-key
   * task's answer aloud with the bar's Stop, `quiet` closes the bar after reading.
   */
  const talkApi = useRef<{
    open(): void
    type(): void
    speaking(note: string): void
    quiet(): void
  } | null>(null)
  /** The talk key's settings, for the Talk button's tooltip and the first-time card. */
  const [talkKeyView, setTalkKeyView] = useState<TalkKeyView | null>(null)
  /** The first-time card of the Talk button (decisions §100.6). */
  const [talkFirst, setTalkFirst] = useState<'listen' | 'type' | null>(null)
  /** The last task started from the talk bar: its short answer may be read aloud (§100.8). */
  const [spokenId, setSpokenId] = useState<string | null>(null)
  const spokenRead = useRef<string | null>(null)
  /** Stops the voice reading an answer: set below, where reading aloud lives. */
  const stopReadingRef = useRef<() => void>(() => undefined)
  const modelNow = useRef(model)
  useEffect(() => {
    modelNow.current = model
  }, [model])
  useEffect(() => {
    viewKind.current = view.kind
  }, [view.kind])
  const taskId = view.kind === 'task' ? view.id : null
  // The split view (decisions §109, batch 6): the chats shown side by side, kept between launches.
  const [splitKept, setSplitKept] = useState<Split>(() => {
    try {
      return readSplit(window.localStorage.getItem(SPLIT_KEY))
    } catch {
      return readSplit(null)
    }
  })
  // The open chat is always one of the panes: the one the message box writes to.
  const split = taskId ? focus(splitKept, taskId) : splitKept
  const splitNow = useRef(split)
  const splitText = JSON.stringify(split)
  useEffect(() => {
    splitNow.current = split
    try {
      window.localStorage.setItem(SPLIT_KEY, splitText)
    } catch {
      // Not kept this time; the layout still works.
    }
    // `split` changes exactly when its text does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splitText])
  /** Change the layout, starting from what is on screen now. */
  const setSplit = useCallback(
    (change: (was: Split) => Split): void => setSplitKept(change(splitNow.current)),
    []
  )
  const detail: TaskDetail | null = taskId ? (state.details[taskId] ?? null) : null
  const task: Task | null = detail?.task ?? null
  const busy = task?.status === 'running' || task?.status === 'waiting'
  // A running computer-use task takes a typed message without being stopped (decisions §105.12).
  const steerable = !!detail && detail.task.id === task?.id && canSteer(detail)

  const fail = useCallback((error: unknown) => {
    dispatch({
      type: 'problem',
      message: error instanceof Error ? error.message : 'Something went wrong.'
    })
  }, [])

  // Connect, load the state, then follow events. Reconnects if the engine restarts.
  useEffect(() => {
    const abort = new AbortController()
    let retry: ReturnType<typeof setTimeout> | undefined
    void (async () => {
      try {
        const api = await connect()
        client.current = api
        setApi(api)
        dispatch({ type: 'loaded', engine: await api.get<EngineState>('/v1/state') })
        void api
          .get<{ mode: ReportMode }>('/v1/reports')
          .then((r) => setReportMode(r.mode))
          .catch(() => undefined)
        // A crash this window missed (it was reopened, or the engine restarted): offer it (19.1).
        void api
          .send<{ crash: { errorId: string; source: string } | null }>(
            'POST',
            '/v1/report-crash',
            {}
          )
          .then((r) => {
            if (r.crash) dispatch({ type: 'event', event: { type: 'error', ...r.crash } })
          })
          .catch(() => undefined)
        void api
          .get<{ done: boolean }>('/v1/setup')
          .then((s) => setWizard(!s.done))
          .catch(() => undefined)
        void api
          .get<{ cloud: CloudModel[]; own: OwnKeyModel[] }>('/v1/models')
          .then((m) => dispatch({ type: 'cloud', models: m.cloud, own: m.own }))
          .catch(() => undefined)
        await api.events((event) => {
          eventSound(event)
          dispatch({ type: 'event', event })
        }, abort.signal)
      } catch {
        if (abort.signal.aborted) return
        dispatch({ type: 'lost' })
        retry = setTimeout(() => setAttempt((n) => n + 1), 1500)
      }
    })()
    return () => {
      abort.abort()
      clearTimeout(retry)
    }
  }, [attempt])

  useEffect(() => {
    // Each listener is taken off again when this effect is undone: in development React
    // runs it twice, and a listener left behind would hear every message twice.
    const offRestart = window.titan117.onEngineRestart(() => setAttempt((n) => n + 1))
    // A notification was clicked: its task, or the Marketing screen for a post that is due (15.4).
    const offOpenTask = window.titan117.onOpenTask((id) =>
      dispatch({
        type: 'view',
        view:
          id === 'view:marketing'
            ? { kind: 'marketing' }
            : id === 'view:automations'
              ? { kind: 'automations' }
              : { kind: 'task', id }
      })
    )
    // The talk key (decisions §92.7) and the talk bar (§100.5): pressed in any app, or the
    // Talk button. The microphone opens only here, only then; the words start a task as if
    // they were typed. The bar shows the live level and what was heard, and closes before
    // the task's first action; the main process keeps it closed while a task acts.
    let noteTimer: ReturnType<typeof setTimeout> | null = null
    let bar: TalkBarView | null = null
    let escOn = false
    let shortcut = ''
    let reading = false
    const offKeyView = window.titan117.talkKey.onChange((view) => {
      shortcut = view.on ? shortcutLabel(view.shortcut, window.titan117.platform === 'darwin') : ''
      setTalkKeyView(view)
    })
    void window.titan117.talkKey
      .status()
      .then((view) => {
        shortcut = view.on
          ? shortcutLabel(view.shortcut, window.titan117.platform === 'darwin')
          : ''
        setTalkKeyView(view)
      })
      .catch(() => undefined)
    const showBar = (next: TalkBarView | null): void => {
      bar = next
      if (noteTimer) clearTimeout(noteTimer)
      noteTimer = null
      void window.titan117.talkBar?.show(next).catch(() => undefined)
      const esc = barTakesEsc(next)
      if (esc !== escOn) {
        escOn = esc
        void window.titan117.talkBar?.escape(esc).catch(() => undefined)
      }
    }
    /** A spoken or typed request from the bar: starts the task as if typed at the laptop. */
    const startSpoken = async (words: string): Promise<void> => {
      // The bar is gone before the task can act (§100.5).
      showBar(null)
      const using = modelNow.current
      if (!using) {
        dispatch({ type: 'view', view: { kind: 'models' } })
        throw new Error('No model chosen.')
      }
      const language = chosenLanguage(readVoiceSettings())
      const { task: created } = await client.current!.send<{ task: Task }>('POST', '/v1/tasks', {
        text: words,
        model: using,
        heard: true,
        // Spoken at the laptop: a task for the user's own desktop apps (decisions §99).
        computer: true,
        ...(language ? { language } : {})
      })
      setSpokenId(created.id)
      dispatch({
        type: 'detail',
        detail: { task: created, messages: [], approvals: [], activity: [] }
      })
      dispatch({ type: 'view', view: { kind: 'task', id: created.id } })
    }
    const talking = createTalk({
      record,
      transcribe: async (pcm16) => {
        const language = chosenLanguage(readVoiceSettings())
        return (
          await client.current!.send<{ text: string }>('POST', '/v1/speech/transcribe', {
            pcm16,
            ...(language ? { language } : {})
          })
        ).text
      },
      start: startSpoken,
      sound: (name) => playSound(name),
      heard: (heard, draft) => {
        if (bar && (bar.state === 'listening' || bar.state === 'transcribing'))
          showBar({ ...bar, heard, draft })
      },
      level: (level) => {
        if (bar?.state === 'listening') showBar({ ...bar, level })
      },
      show: (next, note) => {
        setTalk({ state: next, ...(note ? { note } : {}) })
        if (next === 'listening') showBar(talkBarView({ state: 'listening', shortcut }))
        else if (next === 'transcribing')
          showBar(talkBarView({ ...(bar ?? {}), state: 'transcribing', shortcut }))
        else if (note) {
          showBar(talkBarView({ state: 'note', note, shortcut }))
          noteTimer = setTimeout(() => {
            setTalk({ state: 'off' })
            if (bar?.state === 'note') showBar(null)
          }, 6000)
        } else if (bar && bar.state !== 'typing' && bar.state !== 'speaking') showBar(null)
        void client.current
          ?.send('POST', '/v1/computer-talk', { listening: next === 'listening' })
          .catch(() => undefined)
      }
    })
    const stopSpeech = (): void => {
      reading = false
      stopReadingRef.current()
      showBar(null)
    }
    // The talk key also stops a voice reading an answer (§100.8), at once.
    const keyTalk: Talk = {
      ...talking,
      press: async () => {
        if (reading) return stopSpeech()
        return talking.press()
      }
    }
    talkApi.current = {
      open: () => {
        if (reading) stopSpeech()
        if (talking.state() === 'off') void talking.press()
      },
      type: () => {
        if (reading) stopSpeech()
        talking.cancel()
        showBar(talkBarView({ state: 'typing', shortcut }))
      },
      speaking: (note) => {
        reading = true
        showBar(talkBarView({ state: 'speaking', note, shortcut }))
      },
      quiet: () => {
        reading = false
        if (bar?.state === 'speaking') showBar(null)
      }
    }
    const offBar =
      window.titan117.talkBar?.onAction((action) => {
        if (action.kind === 'send') void talking.sendNow()
        else if (action.kind === 'stop') {
          if (reading) stopSpeech()
          else {
            talking.cancel()
            showBar(null)
          }
        } else if (action.kind === 'type') talkApi.current?.type()
        else if (action.kind === 'close') {
          if (talking.state() !== 'off') talking.cancel()
          showBar(null)
        } else if (action.kind === 'typed' && bar?.state === 'typing') {
          // Typed in the bar: sent the same way as speech (§100.5).
          playSound('heard')
          startSpoken(action.text).catch(() => {
            playSound('error')
            showBar(talkBarView({ state: 'note', note: NOT_STARTED, shortcut }))
            noteTimer = setTimeout(() => showBar(null), 6000)
          })
        }
      }) ?? (() => undefined)
    const offTalk = wireTalkKey(window.titan117.talkKey, keyTalk, () => !!client.current)
    // Ask about the screen (decisions §80): a crop lands in the message box, never sent by itself.
    const offPicture = window.titan117.screenAsk.onPicture((picture) => {
      setPictures((list) => [...list, picture].slice(-MAX_PICTURES))
      if (viewKind.current !== 'task' && viewKind.current !== 'start')
        dispatch({ type: 'view', view: { kind: 'start' } })
      setTimeout(() => input.current?.focus(), 0)
    })
    const onUpdate = (s: { state: string; version?: string }): void =>
      setUpdate(s.state === 'ready' ? (s.version ?? '') : null)
    const offUpdate = window.titan117.updates.onChange(onUpdate)
    void window.titan117.updates
      .state()
      .then(onUpdate)
      .catch(() => undefined)
    return () => {
      offRestart()
      offOpenTask()
      offTalk()
      offBar()
      offKeyView()
      showBar(null)
      talkApi.current = null
      offPicture()
      offUpdate()
      if (noteTimer) clearTimeout(noteTimer)
    }
  }, [])

  // Protections became switches (decisions §93.5): someone who had the app before is told
  // once what changed.
  const [protectionsNotice, setProtectionsNotice] = useState(false)
  useEffect(() => {
    if (state.status !== 'ready') return
    client.current
      ?.get<{ notice: boolean }>('/v1/protections')
      .then((r) => setProtectionsNotice(r.notice === true))
      .catch(() => undefined)
  }, [state.status])
  const closeProtectionsNotice = (then?: 'open' | 'all'): void => {
    setProtectionsNotice(false)
    const api = client.current
    if (!api) return
    void api.send('POST', '/v1/protections-notice', {}).catch(() => undefined)
    if (then === 'all') void api.send('PUT', '/v1/protections', ALL_PROTECTIONS).catch(fail)
    if (then) dispatch({ type: 'view', view: { kind: 'settings', page: 'protections' } })
  }

  // Open a task: load its messages, approvals and activity once.
  useEffect(() => {
    if (!taskId || state.status !== 'ready') return
    client.current
      ?.get<TaskDetail>(`/v1/tasks/${taskId}`)
      .then((d) => dispatch({ type: 'detail', detail: d }))
      .catch(fail)
  }, [taskId, state.status, fail])

  // The other panes of the split view: each chat is loaded once, then follows its events.
  const paneIds = split.panes.join('|')
  useEffect(() => {
    if (state.status !== 'ready') return
    for (const id of paneIds.split('|').filter(Boolean)) {
      if (id === taskId || state.details[id]) continue
      client.current
        ?.get<TaskDetail>(`/v1/tasks/${id}`)
        .then((d) => dispatch({ type: 'detail', detail: d }))
        // A chat that is gone leaves the layout.
        .catch(() => setSplit((was) => prune(was, (pane) => pane !== id)))
    }
    // `state.details` is read, not followed: a pane is loaded when it appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paneIds, taskId, state.status, setSplit])

  // Parts handed to other agents (4.6) come and go as task events; the team talk (4.7)
  // is read again whenever one of them, or the task itself, changes state.
  const parts = taskId ? state.tasks.filter((t) => t.parentId === taskId) : []
  const partsKey = parts.map((p) => `${p.id}:${p.status}`).join('|')
  const openStatus = taskId ? state.tasks.find((t) => t.id === taskId)?.status : undefined
  useEffect(() => {
    if (!taskId || state.status !== 'ready' || (!partsKey && openStatus === 'running')) return
    const timer = setTimeout(() => {
      client.current
        ?.get<TaskDetail>(`/v1/tasks/${taskId}`)
        .then((d) => dispatch({ type: 'detail', detail: d }))
        .catch(() => undefined)
    }, 300)
    return () => clearTimeout(timer)
  }, [taskId, partsKey, openStatus, state.status])

  // Cost shown before a task runs (feature 2.5).
  useEffect(() => {
    if (!model || state.status !== 'ready') return
    const timer = setTimeout(() => {
      client.current
        ?.send<Estimate>('POST', '/v1/estimate', { model, text, taskId })
        .then(setEstimate)
        .catch(() => setEstimate(null))
    }, 300)
    return () => clearTimeout(timer)
  }, [model, text, taskId, state.status])

  const mayBeFree = !taskId && agentName === 'Titan' && !research && !guide
  useEffect(() => {
    if (!mayBeFree || !text.trim() || state.status !== 'ready') return
    const timer = setTimeout(() => {
      client.current
        ?.send<{ action: { title: string; ai?: boolean } | null }>('POST', '/v1/actions', { text })
        .then(({ action }) => setFree(action ? { text, title: action.title, ai: action.ai } : null))
        .catch(() => setFree(null))
    }, 200)
    return () => clearTimeout(timer)
  }, [mayBeFree, text, state.status])
  const freeNow = mayBeFree && free?.text === text ? free : null

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      const mod = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      if (mod && key === 'n') {
        event.preventDefault()
        dispatch({ type: 'view', view: { kind: 'start' } })
        input.current?.focus()
      } else if (mod && key === 'k') {
        event.preventDefault()
        setPalette((open) => !open)
      } else if (mod && key === 'b') {
        event.preventDefault()
        dispatch({ type: 'toggleSidebar' })
      } else if (mod && key === '.') {
        event.preventDefault()
        dispatch({ type: 'toggleDetails' })
      } else if (event.altKey && event.key === 'ArrowLeft') {
        event.preventDefault()
        dispatch({ type: 'back' })
      } else if (event.altKey && event.key === 'ArrowRight') {
        event.preventDefault()
        dispatch({ type: 'forward' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const chooseModel = useCallback(
    (next: string) => {
      dispatch({ type: 'model', model: next })
      client.current?.send('PUT', '/v1/settings', { defaultModel: next }).catch(fail)
    },
    [fail]
  )

  async function send(message = text): Promise<void> {
    const api = client.current
    // Pictures go with what is typed; a click on a suggested prompt sends only its words.
    const shots = message === text ? pictures.map((p) => p.dataUrl) : []
    if (!api || (!message.trim() && !shots.length)) return
    if (busy) {
      // A working task takes an instant phrase (decisions §90.8): "scroll down", "stop"; and,
      // while it uses desktop apps, words that change what it does next (decisions §105.12).
      // The engine decides either way, and says so when it takes neither.
      if (!task || shots.length || !(matchPhrase(message) || steerable)) return
      try {
        await api.send('POST', `/v1/tasks/${task.id}/messages`, { text: message })
        if (message === text) setText('')
      } catch (error) {
        fail(error)
      }
      return
    }
    if (!model && shots.length) return dispatch({ type: 'view', view: { kind: 'models' } })
    if (!model) {
      // Without a model, only a free action can run.
      const isFree =
        mayBeFree &&
        !withAi &&
        (await api
          .send<{ action: unknown }>('POST', '/v1/actions', { text: message })
          .then((r) => !!r.action)
          .catch(() => false))
      if (!isFree) return dispatch({ type: 'view', view: { kind: 'models' } })
    }
    try {
      if (task) {
        await api.send('POST', `/v1/tasks/${task.id}/messages`, {
          text: message,
          model,
          ...(shots.length ? { pictures: shots } : {})
        })
      } else {
        const { task: created } = await api.send<{ task: Task }>('POST', '/v1/tasks', {
          text: message,
          ...(model ? { model } : {}),
          ...(shots.length ? { pictures: shots } : {}),
          ...(withAi ? { free: false } : {}),
          mode: guide ? 'guide' : research || /^research\b/i.test(message) ? 'research' : 'normal',
          agent: agentName,
          ...(effort ? { effort } : {}),
          ...(envId && state.engine?.environments?.some((e) => e.id === envId)
            ? { environment: envId }
            : {})
        })
        setResearch(false)
        setGuide(false)
        setWithAi(false)
        dispatch({
          type: 'detail',
          detail: { task: created, messages: [], approvals: [], activity: [] }
        })
        dispatch({ type: 'view', view: { kind: 'task', id: created.id } })
      }
      setText('')
      if (shots.length) setPictures([])
    } catch (error) {
      fail(error)
    }
  }

  /** A new task the user stays out of for now (the video editor's "fix this scene"): its id, or null. */
  async function startQuiet(agent: string, words: string): Promise<string | null> {
    const api = client.current
    if (!api) return null
    if (!model) {
      dispatch({ type: 'view', view: { kind: 'models' } })
      return null
    }
    try {
      const { task: created } = await api.send<{ task: Task }>('POST', '/v1/tasks', {
        text: words,
        model,
        agent
      })
      return created.id
    } catch (error) {
      fail(error)
      return null
    }
  }

  /** A new task from another screen (the code builder), whatever task is open. */
  async function startNew(message: string, agent?: string): Promise<void> {
    const api = client.current
    if (!api) return
    if (!model) return dispatch({ type: 'view', view: { kind: 'models' } })
    try {
      const { task: created } = await api.send<{ task: Task }>('POST', '/v1/tasks', {
        text: message,
        model,
        ...(agent ? { agent } : {})
      })
      dispatch({
        type: 'detail',
        detail: { task: created, messages: [], approvals: [], activity: [] }
      })
      dispatch({ type: 'view', view: { kind: 'task', id: created.id } })
    } catch (error) {
      fail(error)
    }
  }

  /** A checklist item's fix button (1.17, 1.20). */
  const fix: FixHandler = useCallback((f) => {
    if (f.kind === 'view' && f.target) dispatch({ type: 'view', view: { kind: f.target } as never })
    else if (f.kind === 'folder') void window.titan117.addFolder()
    else if (f.kind === 'account') void window.titan117.account.signIn().catch(() => undefined)
    else if (f.kind === 'link' && f.target) window.open(f.target)
    else if (f.kind === 'report')
      dispatch({ type: 'report', report: { feature: 'report a problem' } })
  }, [])

  /** After a key is saved or removed: what cloud calls can reach has changed. */
  const reloadModels = useCallback(async () => {
    const api = client.current
    if (!api) return
    dispatch({ type: 'loaded', engine: await api.get<EngineState>('/v1/state') })
    const m = await api.get<{ cloud: CloudModel[]; own: OwnKeyModel[] }>('/v1/models')
    dispatch({ type: 'cloud', models: m.cloud, own: m.own })
  }, [])

  /** Voice input: press to record; Done turns it into text on this laptop, Cancel drops it. */
  async function startVoice(): Promise<void> {
    if (voice !== 'off') return
    try {
      recording.current = await record()
      setVoice('recording')
    } catch {
      fail(new Error('The microphone could not be used. Check that Titan117 may use it.'))
    }
  }

  const finishVoice = useCallback(async () => {
    const current = recording.current
    if (!current) return
    setVoice('transcribing')
    try {
      const pcm16 = await current.stop()
      const { text: heard } = await client.current!.send<{ text: string }>(
        'POST',
        '/v1/speech/transcribe',
        { pcm16 }
      )
      if (heard) setText((existing) => (existing ? `${existing} ${heard}` : heard))
      else fail(new Error('No speech was heard. Try again a little closer to the microphone.'))
    } catch (error) {
      fail(error)
    } finally {
      recording.current = null
      setVoice('off')
      input.current?.focus()
    }
  }, [fail])

  const cancelVoice = useCallback(() => {
    recording.current?.cancel()
    recording.current = null
    setVoice('off')
    input.current?.focus()
  }, [])

  const micLevel = useCallback(() => recording.current?.level() ?? 0, [])

  // Read aloud (3.14), with pause, resume, speed and stop in a bar while it plays.
  const [reading, setReading] = useState<Reading | null>(null)
  const readingId = useRef(0)
  function stopReading(): void {
    readingId.current++
    stopPlaying()
    setReading(null)
  }
  function readAloud(spoken: string): void {
    const id = ++readingId.current
    stopPlaying()
    setReading({ state: 'preparing' })
    client.current
      ?.send<{ wav: string }>('POST', '/v1/speech/speak', { text: spoken })
      .then((r) => {
        // Stopped, or another reply asked for, while the voice was being made.
        if (id !== readingId.current) return
        const audio = play(r.wav, () => {
          if (id === readingId.current) setReading(null)
        })
        setReading({ state: 'playing', audio })
      })
      .catch((error) => {
        if (id === readingId.current) setReading(null)
        fail(error)
      })
  }

  // Read answers aloud (decisions §100.8): off by default. A talk-bar task's short answer or
  // question is read with the system's own voices, on this laptop; Esc, Stop on the bar or
  // the talk key stops it at once.
  const readAloudRef = useRef(readAloud)
  useEffect(() => {
    readAloudRef.current = readAloud
    stopReadingRef.current = stopReading
  })
  const spokenStatus = spokenId ? state.tasks.find((t) => t.id === spokenId)?.status : undefined
  useEffect(() => {
    if (!spokenId || spokenStatus !== 'done' || spokenRead.current === spokenId) return
    spokenRead.current = spokenId
    if (!readVoiceSettings().readAloud) return
    client.current
      ?.get<TaskDetail>(`/v1/tasks/${spokenId}`)
      .then((d) => {
        const last = [...d.messages].reverse().find((m) => m.message.role === 'assistant')
        const said = last?.message.role === 'assistant' ? spokenAnswer(last.message.text) : null
        if (!said) return
        talkApi.current?.speaking('Reading the answer aloud')
        readAloudRef.current(said)
      })
      .catch(() => undefined)
  }, [spokenId, spokenStatus])
  // The voice ended or was stopped: the bar's "reading" goes.
  useEffect(() => {
    if (!reading) talkApi.current?.quiet()
  }, [reading])

  const answer = useCallback(
    (id: string, reply: ApprovalAnswer) => {
      client.current?.send('POST', `/v1/approvals/${id}`, { answer: reply }).catch(fail)
    },
    [fail]
  )

  if (!engine) {
    return (
      <main className="boot">
        <Eyes state="working" size="large" />
        <p>{state.status === 'lost' ? 'Starting the engine again…' : 'Starting the engine…'}</p>
      </main>
    )
  }

  // Locked (decisions §17): the lock screen replaces the workspace; no agent runs.
  if (account?.locked) return <LockScreen view={account} />

  const waiting = state.approvals.length
  const working = state.tasks.some((t) => t.status === 'running')
  const titan: EyesState = waiting ? 'needs-you' : working ? 'working' : 'idle'
  const ready: LocalModel[] = engine.localModels.filter((m) => m.state === 'ready')
  const canSend = !!text.trim() && (!busy || !!matchPhrase(text) || steerable)
  const colorOf = (name: string): string =>
    agents.find((a) => a.name === name)?.color ?? (name === 'Titan' ? TITAN_COLOR : '#80868b')
  const openFolder = task ? folderOf(task, engine.folders) : null
  // The right panel is there for an open task or artifact; the toolbar's toggle opens and closes it.
  const hasRight = !!(detail || (state.artifact && api))
  const rightOpen = hasRight && state.showDetails
  const full = rightOpen && state.rightTab === 'artifact' && !!state.artifact && state.artifactFull
  // Layout v3 (decisions §86.2): a list panel only where the screen has one; Ctrl B hides it.
  const panel = listPanel(view)
  const settingsTitle = settingsLabel(view)
  const shellClass = [
    'shell',
    panel && state.showSidebar ? '' : 'no-side',
    rightOpen ? '' : 'no-right',
    full ? 'right-full' : ''
  ]
    .filter(Boolean)
    .join(' ')
  const openTask = (id: string): void => dispatch({ type: 'view', view: { kind: 'task', id } })
  // Opened for an agent's trigger: the list, where those are made.
  const calListOnly = view.kind === 'automations' && !!automateAgent
  const calShown: CalState = calListOnly ? { ...cal, view: 'list' } : cal
  const changeCal = (patch: Partial<CalState>): void => {
    setCal((was) => ({ ...was, ...patch }))
    // Picking a day or a calendar view leaves that list.
    if (calListOnly && (patch.cursor !== undefined || (patch.view && patch.view !== 'list'))) {
      setAutomateAgent(null)
      dispatch({ type: 'view', view: { kind: 'automations' } })
    }
  }
  const chatsOpen = panel === 'chats' && state.showSidebar
  const listToggle = (
    <button
      className="bar-btn"
      aria-label={state.showSidebar ? 'Hide the list (Ctrl B)' : 'Show the list (Ctrl B)'}
      title="List (Ctrl B)"
      aria-pressed={state.showSidebar && !!panel}
      disabled={!panel}
      onClick={() => dispatch({ type: 'toggleSidebar' })}
    >
      <Icon name="sidebar" />
    </button>
  )
  const backForward = (
    <>
      <button
        className="bar-btn"
        aria-label="Back"
        title="Back (Alt ←)"
        disabled={state.back.length === 0}
        onClick={() => dispatch({ type: 'back' })}
      >
        <Icon name="back" />
      </button>
      <button
        className="bar-btn"
        aria-label="Forward"
        title="Forward (Alt →)"
        disabled={state.forward.length === 0}
        onClick={() => dispatch({ type: 'forward' })}
      >
        <Icon name="forward" />
      </button>
    </>
  )
  // Titan handed this chat to another agent (decisions §102.3): said above the message box
  // for as long as that agent has it, with the way back.
  const handedOverByAgent = task ? handOverOf(task, detail?.activity ?? []) : null
  /** Give the chat back to Titan; a working task is stopped first (the engine switches only a still one). */
  const switchBack = async (id: string): Promise<void> => {
    const c = client.current
    if (!c) return
    try {
      if (busy) await c.send('POST', `/v1/tasks/${id}/cancel`)
      for (let tries = 0; ; tries++) {
        try {
          await c.send('PUT', `/v1/tasks/${id}/agent`, { agent: 'Titan' })
          return
        } catch (error) {
          if (tries >= 20) throw error
          await new Promise((r) => setTimeout(r, 200))
        }
      }
    } catch (error) {
      fail(error)
    }
  }
  const startWith = (name: string): void => {
    setAgentName(name)
    dispatch({ type: 'view', view: { kind: 'start' } })
    setTimeout(() => input.current?.focus(), 0)
  }

  return (
    <div className={panel && state.showSidebar ? 'win' : 'win no-panel'}>
      {protectionsNotice && (
        <div className="protections-notice" role="alertdialog" aria-label="Protections changed">
          <p>
            <strong>Titan now asks less.</strong> It asks only before paying, ordering and deleting.
            Everything else it does at once: changing files, running commands, sending, posting,
            using your apps, and reading files anywhere on this laptop. You can switch each
            protection back on.
          </p>
          <span className="set-btns">
            <button className="btn btn-primary" onClick={() => closeProtectionsNotice('open')}>
              Open Protections
            </button>
            <button className="btn" onClick={() => closeProtectionsNotice('all')}>
              Turn all on
            </button>
            <button className="btn" onClick={() => closeProtectionsNotice()}>
              Got it
            </button>
          </span>
        </div>
      )}
      {talkFirst && (
        <TalkFirst
          type={talkFirst === 'type'}
          keyView={talkKeyView}
          onTurnKeyOn={() =>
            void window.titan117.talkKey.set({ on: true }).then(setTalkKeyView).catch(fail)
          }
          onMicrophoneSettings={() => void window.titan117.talkKey.microphoneSettings()}
          onStart={() => {
            markTalkAsked()
            setTalkFirst(null)
            if (talkFirst === 'type') talkApi.current?.type()
            else talkApi.current?.open()
          }}
          onClose={() => setTalkFirst(null)}
        />
      )}
      <Rail
        view={view}
        titan={titan}
        waiting={waiting}
        apps={sidebarApps}
        pins={pinned}
        onPin={(id) => savePins(pinItem(railPins, id, appIds))}
        onUnpin={(id) => savePins(unpinItem(railPins, id, appIds))}
        onMove={(id, to) => savePins(movePin(railPins, id, to, appIds))}
        plan={account?.signedIn && account.plan ? PLAN_NAME[account.plan] : null}
        onView={(next) => {
          if (next.kind === 'automations') setAutomateAgent(null)
          dispatch({ type: 'view', view: next })
        }}
        onReport={() => dispatch({ type: 'report', report: { feature: 'report a problem' } })}
        talking={talk.state !== 'off'}
        talkKey={
          talkKeyView?.on
            ? shortcutLabel(talkKeyView.shortcut, window.titan117.platform === 'darwin')
            : null
        }
        onTalk={(typeInstead) => {
          // The first time, a card says what happens and offers the talk key (§100.6).
          if (!talkAsked()) setTalkFirst(typeInstead ? 'type' : 'listen')
          else if (typeInstead) talkApi.current?.type()
          else talkApi.current?.open()
        }}
      />
      <header className="toolbar">
        <div className="toolbar-left">
          {teamBrand && (
            // An agency's brand (white-label, decisions §68.7): its name, with ours beside it.
            <span className="team-brand" title={`${teamBrand.name} · with Titan117`}>
              <span className="team-brand-dot" style={{ background: teamBrand.accent }} />
              {teamBrand.name}
            </span>
          )}
          {chatsOpen ? (
            // Chats' list panel is open (§86.5): Back, Forward and the list's own
            // collapse button sit at its top; its search box replaces Ctrl K's button.
            <>
              {backForward}
              <span className="toolbar-fill" />
              {listToggle}
            </>
          ) : (
            <>
              {listToggle}
              {backForward}
              <button
                className="bar-btn"
                aria-label="Search everything (Ctrl K)"
                title="Search everything (Ctrl K)"
                onClick={() => setPalette(true)}
              >
                <Icon name="search" />
              </button>
            </>
          )}
        </div>
        <div className="crumb">
          {task ? (
            <>
              {openFolder && <span className="crumb-folder">{folderName(openFolder)} / </span>}
              <b>{task.title}</b>
            </>
          ) : settingsTitle ? (
            <>
              <span className="crumb-folder">Settings / </span>
              <b>{settingsTitle}</b>
            </>
          ) : (
            <b>{VIEW_TITLE[view.kind] ?? ''}</b>
          )}
        </div>
        <div className="toolbar-right">
          {update !== null && (
            <button
              className="pill-accent"
              title={`Titan117 ${update} is ready`}
              onClick={() => {
                const running = state.tasks.some(
                  (t) => t.status === 'running' || t.status === 'waiting'
                )
                if (
                  running &&
                  !window.confirm(
                    'A task is still working. Restart now? It carries on after the update.'
                  )
                )
                  return
                void window.titan117.updates.install()
              }}
            >
              Restart to update →
            </button>
          )}
          <button
            className="bar-btn"
            aria-label="What the task made (Ctrl .)"
            title="What the task made (Ctrl .)"
            aria-pressed={rightOpen}
            disabled={!hasRight}
            onClick={() => dispatch({ type: 'toggleDetails' })}
          >
            <Icon name="panel" />
          </button>
        </div>
      </header>

      <div className={shellClass}>
        {panel === 'settings' ? (
          <SettingsList
            view={view}
            onView={(next) => dispatch({ type: 'view', view: next })}
            onReport={() => dispatch({ type: 'report', report: { feature: 'report a problem' } })}
          />
        ) : panel === 'chats' ? (
          <ChatsPanel
            onBeside={(id) => {
              // From another screen there is nothing to stand beside: the chat just opens.
              if (view.kind === 'task') setSplit(() => openBeside(split, id, { activate: true }))
              dispatch({ type: 'view', view: { kind: 'task', id } })
            }}
            view={view}
            tasks={state.tasks}
            approvals={state.approvals}
            lastTexts={state.lastTexts}
            usage={state.usage}
            cloud={state.cloud}
            engine={engine}
            folders={engine.folders}
            colorOf={colorOf}
            client={api}
            onAnswer={answer}
            onView={(next) => dispatch({ type: 'view', view: next })}
            onNew={() => {
              dispatch({ type: 'view', view: { kind: 'start' } })
              setTimeout(() => input.current?.focus(), 0)
            }}
          />
        ) : panel === 'automations' ? (
          <AutomationsPanel
            client={api}
            changed={state.changed.automations ?? 0}
            onProblem={fail}
            cal={calShown}
            onCal={changeCal}
          />
        ) : panel === 'recordings' && view.kind === 'recordings' ? (
          <RecordingsPanel
            client={api}
            changed={state.changed.automations ?? 0}
            onProblem={fail}
            view={view}
            onView={(next) => dispatch({ type: 'view', view: next })}
          />
        ) : panel === 'library' &&
          (view.kind === 'library' || view.kind === 'documents' || view.kind === 'artifacts') ? (
          <LibraryPanel
            client={api}
            changed={libraryChanged}
            allowed={engine.folders}
            view={view}
            colorOf={colorOf}
            onView={(next) => dispatch({ type: 'view', view: next })}
            onProblem={fail}
          />
        ) : (
          <nav className="side" aria-hidden="true" />
        )}

        <main className="work">
          {account && <LeaseWarning view={account} />}
          <DataRecoveryNotice client={api} />
          {view.kind !== 'addons' && (
            <SafeModeBanner
              client={api}
              changed={state.changed.addons ?? 0}
              onOpen={() => dispatch({ type: 'view', view: { kind: 'addons' } })}
            />
          )}
          {!engine.online && (
            <div className="note offline-bar" role="status">
              <strong>Offline.</strong> Local models, your files and tools keep working. Cloud
              models, web search and sharing wait for the internet; error reports wait and go by
              themselves.
            </div>
          )}
          {state.lastError && reportMode === 'ask' && (
            <div className="note note-error error-card" role="alert">
              <span>
                Something went wrong ({state.lastError.source}). It was saved to the local log. Send
                us a report? You&apos;ll see all of it first.
              </span>
              <button
                className="btn"
                onClick={() =>
                  dispatch({ type: 'report', report: { errorRef: state.lastError!.errorId } })
                }
              >
                Review the report
              </button>
              <button
                className="icon-btn"
                aria-label="Dismiss"
                onClick={() => dispatch({ type: 'dismissError' })}
              >
                <Icon name="x" />
              </button>
            </div>
          )}
          <div
            className={
              view.kind === 'task'
                ? 'work-scroll work-chat work-split'
                : view.kind === 'start'
                  ? 'work-scroll work-chat'
                  : view.kind === 'automations' || (view.kind === 'marketing' && view.video)
                    ? 'work-scroll work-flush'
                    : 'work-scroll'
            }
          >
            {view.kind === 'approvals' && (
              <ApprovalsView
                approvals={state.approvals}
                tasks={state.tasks}
                onAnswer={answer}
                onOpen={openTask}
              />
            )}
            {view.kind === 'settings' && (
              <SettingsPageView
                page={view.page}
                client={api}
                engine={engine}
                account={account}
                cloud={state.cloud}
                own={state.own}
                changed={(state.changed.connectors ?? 0) + (state.changed.reports ?? 0)}
                onFix={fix}
                onProblem={fail}
              />
            )}
            {view.kind === 'keys' && (
              <div className="list-view">
                <h1 className="view-title">Keys</h1>
                <p className="muted">
                  Your own API keys, kept in this laptop&apos;s keychain. Calls with them are billed
                  to you by the provider, not through credits.
                </p>
                <OwnKeys
                  saved={engine.ownKeys as Record<KeyProvider, boolean>}
                  models={state.own}
                  model={model}
                  onUse={chooseModel}
                  onChanged={() => void reloadModels().catch(fail)}
                />
                <OwnKeys
                  kind="search"
                  saved={engine.ownKeys as Record<KeyProvider, boolean>}
                  models={[]}
                  model={null}
                  onUse={() => undefined}
                  onChanged={() => void reloadModels().catch(fail)}
                />
              </div>
            )}
            {isLearningView(view) && (
              <LearningView
                client={api}
                changed={{ ...state.changed, agents: (state.changed.agents ?? 0) + agentsChanged }}
                tab={learningTab(view)}
                onTab={(tab) => dispatch({ type: 'view', view: { kind: 'learning', tab } })}
                onOpenTask={(id) => dispatch({ type: 'view', view: { kind: 'task', id } })}
                onTry={(agent, sentence) => {
                  // Try fills the message box; it never sends or starts a task.
                  setAgentName(agent)
                  setText(sentence)
                  dispatch({ type: 'view', view: { kind: 'start' } })
                  setTimeout(() => input.current?.focus(), 0)
                }}
                onProblem={fail}
              />
            )}
            {view.kind === 'artifacts' && (
              <ArtifactsView
                client={api}
                changed={state.changed.artifacts ?? 0}
                onOpen={(id) => dispatch({ type: 'artifact', id })}
                onProblem={fail}
              />
            )}
            {view.kind === 'code' && (
              <CodeView
                client={api}
                engine={engine}
                changed={
                  state.tasks.filter((t) => t.status === 'running').length * 1000 +
                  state.approvals.length
                }
                onStart={(message) => void startNew(message)}
                onProblem={fail}
              />
            )}
            {view.kind === 'sidebar-app' &&
              (() => {
                const shown = sidebarApps.find((a) => a.id === view.id)
                return shown && api ? (
                  <SidebarAppView
                    client={api}
                    app={shown}
                    onAsk={(request) => {
                      setText(request)
                      dispatch({ type: 'view', view: { kind: 'start' } })
                      setTimeout(() => input.current?.focus(), 0)
                    }}
                    onFix={(request) => void startNew(request)}
                    onProblem={fail}
                  />
                ) : (
                  <p className="hint">This app isn&apos;t in the sidebar any more.</p>
                )
              })()}
            {view.kind === 'apps' && (
              <AppsView
                key={view.starter ?? ''}
                starter={view.starter}
                client={api}
                engine={engine}
                cloud={state.cloud}
                onKeysChanged={() => void reloadModels().catch(fail)}
                changed={
                  (state.changed.apps ?? 0) +
                  state.tasks.filter((t) => t.status === 'running').length * 1000 +
                  state.approvals.length
                }
                onStart={(message) => void startNew(message)}
                onProblem={fail}
              />
            )}
            {view.kind === 'library' && (
              <LibraryView
                client={api}
                changed={libraryChanged}
                allowed={engine.folders}
                view={view}
                colorOf={colorOf}
                onView={(next) => dispatch({ type: 'view', view: next })}
                onAsk={(words) => {
                  // Ask about it fills the message box for Titan; it never sends or starts a task.
                  setAgentName('Titan')
                  setText(words)
                  dispatch({ type: 'view', view: { kind: 'start' } })
                  setTimeout(() => input.current?.focus(), 0)
                }}
                onTry={(agent, sentence) => {
                  // Try fills the message box; it never sends or starts a task.
                  setAgentName(agent)
                  setText(sentence)
                  dispatch({ type: 'view', view: { kind: 'start' } })
                  setTimeout(() => input.current?.focus(), 0)
                }}
                onOpenArtifact={(id) => dispatch({ type: 'artifact', id })}
                onProblem={fail}
              />
            )}
            {view.kind === 'documents' && (
              <DocumentsView
                client={api}
                engine={engine}
                changed={state.changed.documents ?? 0}
                onProblem={fail}
              />
            )}
            {view.kind === 'setup' && (
              <SetupView
                client={api}
                changed={(state.changed.connectors ?? 0) + (state.changed.reports ?? 0)}
                engineRow={
                  <div className="row">
                    <span className="row-icon">
                      <Icon name="chip" />
                    </span>
                    <div className="row-main">
                      <p className="row-title">
                        <span
                          className={state.status === 'ready' ? 'dot dot-done' : 'dot dot-error'}
                        />
                        {state.status === 'ready' ? 'Engine running' : 'Engine restarting'}
                      </p>
                      <p className="muted mono">Titan117 v{engine.appVersion}</p>
                    </div>
                  </div>
                }
                onFix={fix}
                onProblem={fail}
              />
            )}
            {view.kind === 'search' && (
              <SearchView
                client={api}
                engine={engine}
                onKeysChanged={() => void reloadModels().catch(fail)}
                onProblem={fail}
              />
            )}
            {view.kind === 'connectors' && (
              <ConnectorsView
                client={api}
                changed={state.changed.connectors ?? 0}
                onShelf={() =>
                  dispatch({ type: 'view', view: { kind: 'marketplace', shelf: 'connectors' } })
                }
                onProblem={fail}
              />
            )}
            {view.kind === 'marketplace' && (
              <MarketplaceView
                client={api}
                shelf={view.shelf}
                signedIn={!!account?.signedIn}
                changed={(state.changed.addons ?? 0) + (state.changed.connectors ?? 0)}
                onView={(next) => dispatch({ type: 'view', view: next })}
                onProblem={fail}
              />
            )}
            {view.kind === 'addons' && (
              <AddonsView client={api} changed={state.changed.addons ?? 0} onProblem={fail} />
            )}
            {view.kind === 'agents' && (
              <AgentsView
                client={api}
                engine={engine}
                cloud={state.cloud}
                changed={agentsChanged + (state.changed.skills ?? 0)}
                onStart={startWith}
                onAutomate={(name) => {
                  setAutomateAgent(name)
                  dispatch({ type: 'view', view: { kind: 'automations' } })
                }}
                onProblem={fail}
              />
            )}
            {view.kind === 'marketing' && view.video && (
              <VideoStudio
                key={view.video}
                client={api}
                id={view.video}
                changed={state.changed.marketing ?? 0}
                onBack={() => dispatch({ type: 'view', view: { kind: 'marketing' } })}
                onAsk={startQuiet}
                onOpenTask={(task) => dispatch({ type: 'view', view: { kind: 'task', id: task } })}
                onProblem={fail}
              />
            )}
            {view.kind === 'marketing' && !view.video && (
              <MarketingView
                client={api}
                changed={state.changed.marketing ?? 0}
                onProblem={fail}
                onAsk={(agent, words) => void startNew(words, agent)}
                onOpenVideo={(video) =>
                  dispatch({ type: 'view', view: { kind: 'marketing', video } })
                }
                savedKeys={(engine?.ownKeys ?? {}) as Record<KeyProvider, boolean>}
                onKeysChanged={() => void reloadModels().catch(fail)}
              />
            )}
            {view.kind === 'team' && (
              <TeamView
                agents={agents}
                apps={sidebarApps}
                folders={engine?.folders ?? []}
                onProblem={fail}
              />
            )}
            {view.kind === 'remote' && (
              <RemoteView folders={engine?.folders ?? []} onProblem={fail} />
            )}
            {view.kind === 'automations' && (
              <AutomationsView
                key={automateAgent ?? 'all'}
                client={api}
                agent={automateAgent}
                cal={calShown}
                onCal={changeCal}
                onRecordings={() => dispatch({ type: 'view', view: { kind: 'recordings' } })}
                changed={state.changed.automations ?? 0}
                onProblem={fail}
                onOpenTask={openTask}
                onAskTitan={(words) =>
                  void startNew(
                    `${words}

(Make this a schedule with schedule_create; add a web watch or use a recording if it needs one.)`
                  )
                }
              />
            )}
            {view.kind === 'recordings' && (
              <RecordingsView
                client={api}
                changed={state.changed.automations ?? 0}
                onProblem={fail}
                view={view}
                onView={(next) => dispatch({ type: 'view', view: next })}
                onOpenTask={openTask}
                onSchedule={(name) => {
                  // Automations times recordings (decisions §86.7): its short form, this one chosen.
                  setAutomateAgent(null)
                  setCal((was) => ({
                    ...was,
                    view: was.view === 'list' ? 'week' : was.view,
                    draft: {
                      at: defaultSlot(was.cursor, Date.now()),
                      kind: 'recording',
                      recording: name
                    }
                  }))
                  dispatch({ type: 'view', view: { kind: 'automations' } })
                }}
              />
            )}
            {view.kind === 'compare' && (
              <CompareView
                client={api}
                engine={engine}
                cloud={state.cloud}
                model={model}
                onProblem={fail}
              />
            )}
            {view.kind === 'models' && (
              <ModelsView
                engine={engine}
                cloud={state.cloud}
                own={state.own}
                onKeysChanged={() => void reloadModels().catch(fail)}
                model={model}
                onUse={chooseModel}
                onDownload={(id) =>
                  client.current?.send('POST', `/v1/models/${id}/download`).catch(fail)
                }
                onCancel={(id) =>
                  client.current?.send('POST', `/v1/models/${id}/cancel`).catch(fail)
                }
                onRemove={(id) => client.current?.send('DELETE', `/v1/models/${id}`).catch(fail)}
              />
            )}
            {view.kind === 'models' && <MediaModelsView client={api} onProblem={fail} />}
            {view.kind === 'start' && (
              <div className="start">
                <Eyes state="awake" size="large" />
                <h1>What should {agentName} do?</h1>
                <p className="muted">
                  {draftAgent && agentName !== 'Titan'
                    ? `${draftAgent.role} It asks before it changes anything.`
                    : 'Titan works on this laptop with files, the shell, the browser and your connectors. It reads only the folders you allow, and asks before it changes anything.'}
                </p>
                <div className="prompts">
                  {(agentName === 'Titan' ? PROMPTS : []).map((prompt) => (
                    <button key={prompt} className="prompt" onClick={() => void send(prompt)}>
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {view.kind === 'task' && (
              <SplitView
                split={split}
                titleOf={(id) => {
                  const shown = state.details[id]?.task ?? state.tasks.find((t) => t.id === id)
                  return { title: shown?.title ?? 'Chat', agent: shown?.agent ?? '' }
                }}
                render={(id) => {
                  const shown = state.details[id]
                  return shown ? (
                    <TaskView
                      detail={shown}
                      streaming={state.streaming[id] ?? ''}
                      colorOf={colorOf}
                      onAnswer={answer}
                      onReadAloud={readAloud}
                      onOpenFile={(path) => dispatch({ type: 'tab', tab: `file:${path}` })}
                      onOpenArtifact={(artifact) => dispatch({ type: 'artifact', id: artifact })}
                      // A part handed to another agent opens beside its manager while there is room.
                      onOpenTask={(part) =>
                        split.panes.length < MAX_PANES && !split.panes.includes(part)
                          ? setSplit((was) =>
                              openBeside(focus(was, id), part, { on: was.panes.indexOf(id) })
                            )
                          : dispatch({ type: 'view', view: { kind: 'task', id: part } })
                      }
                      client={api}
                    />
                  ) : null
                }}
                onActivate={(index) =>
                  dispatch({ type: 'view', view: { kind: 'task', id: split.panes[index] } })
                }
                onClose={(index) => {
                  const next = closePane(split, index)
                  setSplit(() => next)
                  if (next.panes[next.active] !== taskId)
                    dispatch({ type: 'view', view: { kind: 'task', id: next.panes[next.active] } })
                }}
                onDrop={(id, on) => {
                  setSplit(() => openBeside(split, id, { on, activate: true }))
                  dispatch({ type: 'view', view: { kind: 'task', id } })
                }}
                onResize={(next) => setSplit(() => next)}
              />
            )}
          </div>

          {(view.kind === 'start' || view.kind === 'task') && (
            <div className="composer">
              {reading && (
                <ReadAloudBar
                  reading={reading}
                  onPause={() => {
                    if (reading.state === 'preparing') return
                    reading.audio.pause()
                    setReading({ state: 'paused', audio: reading.audio })
                  }}
                  onResume={() => {
                    if (reading.state === 'preparing') return
                    void reading.audio.play()
                    setReading({ state: 'playing', audio: reading.audio })
                  }}
                  onStop={stopReading}
                />
              )}
              {task && handedOverByAgent && (
                <div className="handover" role="status">
                  <ChatAvatar
                    avatar={agentAvatar(task.agent)}
                    agent={task.agent}
                    agentColor={colorOf(task.agent)}
                  />
                  <p className="handover-text">
                    <strong>{task.agent} has this chat now.</strong> {handedOverByAgent.summary}
                  </p>
                  <button
                    className="btn"
                    title={
                      busy
                        ? `Stops ${task.agent} and gives the chat back to Titan`
                        : 'Titan takes the chat back; it asks again before changes'
                    }
                    onClick={() => void switchBack(task.id)}
                  >
                    {busy ? 'Stop and switch back to Titan' : 'Switch back to Titan'}
                  </button>
                </div>
              )}
              {task && !busy && task.status === 'done' && api && (
                <TaskLearn
                  key={task.id}
                  client={api}
                  taskId={task.id}
                  changed={`${task.updatedAt} ${state.changed.automations ?? 0}`}
                  model={model}
                  cloud={state.cloud}
                  onProblem={fail}
                  onOpenTask={openTask}
                />
              )}
              {task?.model === FREE_MODEL && !busy && (
                <div className="note offline-switch">
                  <span>{task.note ?? 'This ran without AI and used no credits.'}</span>
                  <button
                    className="btn"
                    title="Uses your chosen model"
                    onClick={() => {
                      if (!model) return dispatch({ type: 'view', view: { kind: 'models' } })
                      client.current
                        ?.send('POST', `/v1/tasks/${task.id}/messages`, {
                          text:
                            task.status === 'done'
                              ? 'That wasn’t quite what I meant. Please do what I asked, using what the steps above found.'
                              : 'Please carry on from here. Do not repeat what finished, and do not try another way around anything I refused.',
                          model
                        })
                        .catch(fail)
                    }}
                  >
                    {task.status === 'done' ? 'Use AI instead' : 'Let AI carry on'}
                  </button>
                </div>
              )}
              {task?.status === 'stopped' &&
                task.model !== FREE_MODEL &&
                !task.note?.startsWith('No internet') &&
                task.note !== 'You stopped this task.' && (
                  <div className="note offline-switch">
                    <span>{task.note ?? 'This task stopped.'}</span>
                    <button
                      className="btn btn-primary"
                      onClick={() =>
                        client.current?.send('POST', `/v1/tasks/${task.id}/resume`).catch(fail)
                      }
                    >
                      Resume
                    </button>
                  </div>
                )}
              {task?.status === 'stopped' &&
                (task.note?.startsWith('No internet') ||
                  task.note?.startsWith(
                    'This task read files from a folder kept for local models'
                  )) && (
                  <div className="note offline-switch">
                    <span>{task.note}</span>
                    {ready[0] ? (
                      <button
                        className="btn btn-primary"
                        onClick={() => {
                          const local = `local:${ready[0].id}`
                          chooseModel(local)
                          client.current
                            ?.send('POST', `/v1/tasks/${task.id}/messages`, {
                              text: 'Continue with the local model.',
                              model: local
                            })
                            .catch(fail)
                        }}
                      >
                        Continue with {ready[0].name} (local)
                      </button>
                    ) : (
                      <span className="muted">
                        Download a local model in Models to keep working offline.
                      </span>
                    )}
                  </div>
                )}
              {state.problem && (
                <p className="note note-error" role="alert">
                  {state.problem}
                </p>
              )}
              {view.kind === 'task' && detail && (
                <ComputerUsePanel detail={detail} client={api} onError={fail} />
              )}
              <div className="box">
                {voice !== 'off' && (
                  <VoiceBar
                    state={voice}
                    level={micLevel}
                    onDone={() => void finishVoice()}
                    onCancel={cancelVoice}
                  />
                )}
                {pictures.length > 0 && (
                  <div className="box-pictures" aria-label="Pictures to send">
                    {pictures.map((p, i) => (
                      <figure key={`${i}-${p.dataUrl.length}`} className="box-picture">
                        <img src={p.dataUrl} alt={`Part of your screen, ${p.width}×${p.height}`} />
                        <button
                          className="box-picture-remove"
                          aria-label="Remove this picture"
                          title="Remove"
                          onClick={() => setPictures((list) => list.filter((_, j) => j !== i))}
                        >
                          <Icon name="x" />
                        </button>
                      </figure>
                    ))}
                  </div>
                )}
                <textarea
                  style={voice !== 'off' ? { display: 'none' } : undefined}
                  ref={input}
                  rows={2}
                  placeholder={
                    steerable
                      ? 'Tell Titan what to change. It reads this before its next step.'
                      : task
                        ? `Reply to ${task.agent}`
                        : `Ask ${agentName} anything. It reads only the folders you allow.`
                  }
                  aria-label="Message"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      void send()
                    }
                  }}
                />
                <div className="box-row">
                  <div className="menu-wrap" ref={plusMenu}>
                    <button
                      className="chip chip-icon"
                      aria-label="Add files, or switch on deep research or Show me how"
                      title="Add files"
                      aria-expanded={plus}
                      onClick={() => setPlus(!plus)}
                    >
                      <Icon name="plus" />
                    </button>
                    {plus && (
                      <div className="menu menu-up" role="menu">
                        <button
                          role="menuitem"
                          onClick={() => {
                            setPlus(false)
                            void window.titan117.addFolder()
                          }}
                        >
                          <Icon name="folder" /> Allow a folder…
                        </button>
                        <button
                          role="menuitem"
                          title="Drag over part of the screen; only that part is added to your message"
                          onClick={() => {
                            setPlus(false)
                            void window.titan117.screenAsk.start()
                          }}
                        >
                          <Icon name="screen" /> Ask about the screen…
                        </button>
                        {!task && (
                          <button
                            role="menuitemcheckbox"
                            aria-checked={research}
                            title="Many searches, reading and cross-checking, then a report with sources"
                            onClick={() => {
                              setPlus(false)
                              setResearch(!research)
                              setGuide(false)
                            }}
                          >
                            <Icon name="globe" /> Deep research {research ? '· on' : ''}
                          </button>
                        )}
                        {!task && (
                          <button
                            role="menuitemcheckbox"
                            aria-checked={guide}
                            title="Titan looks at your screen and points at what to press. It never clicks or types: you do."
                            onClick={() => {
                              setPlus(false)
                              setGuide(!guide)
                              setResearch(false)
                            }}
                          >
                            <Icon name="screen" /> Show me how {guide ? '· on' : ''}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {research && !task && (
                    <button
                      className="chip chip-on"
                      aria-pressed
                      title="Deep research is on for the next task. Click to switch it off."
                      onClick={() => setResearch(false)}
                    >
                      <Icon name="globe" /> Deep research
                    </button>
                  )}
                  {guide && !task && (
                    <button
                      className="chip chip-on"
                      aria-pressed
                      title="Show me how is on for the next task: Titan looks at your screen and points, and never clicks or types. Click to switch it off."
                      onClick={() => setGuide(false)}
                    >
                      <Icon name="screen" /> Show me how
                    </button>
                  )}
                  <span className="spacer" />
                  <ContextMeter
                    client={api}
                    taskId={task?.id ?? null}
                    changed={task?.updatedAt ?? 0}
                    messages={detail?.messages ?? []}
                    compaction={lastCompaction(detail?.compactions)}
                    busy={busy}
                    limit={contextUse([], task?.model ?? model ?? '', state.cloud).limit}
                    onCompact={async () => {
                      if (!task || !api) return
                      // The engine's own event adds it to the chat; this only waits for it.
                      await api.send('POST', `/v1/tasks/${task.id}/compact`)
                    }}
                    onNewChat={() => startWith(task?.agent ?? agentName)}
                  />
                  {voice === 'off' && (
                    <button
                      className="chip chip-icon"
                      aria-label="Speak instead of typing"
                      title="Speak instead of typing"
                      onClick={() => void startVoice()}
                    >
                      <Icon name="mic" />
                    </button>
                  )}
                  {busy ? (
                    <button
                      className="send"
                      aria-label="Stop"
                      title="Stop"
                      onClick={() =>
                        client.current?.send('POST', `/v1/tasks/${task!.id}/cancel`).catch(fail)
                      }
                    >
                      <Icon name="stop" />
                    </button>
                  ) : (
                    <button
                      className="send"
                      data-sound="send"
                      aria-label="Send"
                      title="Send (Enter)"
                      disabled={!canSend}
                      onClick={() => void send()}
                    >
                      <Icon name="up" />
                    </button>
                  )}
                </div>
              </div>
              <div className="composer-bar" aria-label="Chat settings">
                {!task && (
                  <AgentMenu
                    agents={agents}
                    value={agentName}
                    colorOf={colorOf}
                    faceOf={agentAvatar}
                    onChoose={setAgentName}
                  />
                )}
                {task && (
                  <span className="chip chip-static chip-agent">
                    <AvatarPickerButton
                      api={api}
                      taskId={task.id}
                      agent={task.agent}
                      agentColor={colorOf(task.agent)}
                      state={stateOf(task.status)}
                    />
                    {task.parentId || task.mode === 'guide' ? (
                      task.agent
                    ) : (
                      <AgentMenu
                        agents={agents}
                        value={task.agent}
                        colorOf={colorOf}
                        faceOf={agentAvatar}
                        note={busy ? 'Stop the task to change its agent' : undefined}
                        onChoose={(name) =>
                          void api
                            ?.send('PUT', `/v1/tasks/${task.id}/agent`, { agent: name })
                            .catch(fail)
                        }
                      />
                    )}
                  </span>
                )}
                <ModelMenu
                  model={model}
                  engine={engine}
                  cloud={state.cloud}
                  own={state.own}
                  onChoose={chooseModel}
                  onMore={() => dispatch({ type: 'view', view: { kind: 'models' } })}
                />
                <EffortMenu
                  value={task ? (task.effort ?? null) : effort}
                  note={busy ? 'Stop the task to change this' : undefined}
                  onChoose={(next) => {
                    if (!task) return setEffort(next)
                    void api
                      ?.send('PUT', `/v1/tasks/${task.id}/choices`, { effort: next })
                      .catch(fail)
                  }}
                />
                {!(task && task.parentId) && (
                  <EnvironmentMenu
                    client={api}
                    folders={engine.folders}
                    environments={engine.environments ?? []}
                    value={task ? (task.environment ?? null) : envId}
                    note={busy ? 'Stop the task to change its folders' : undefined}
                    onChoose={(next) => {
                      if (!task) return setEnvId(next)
                      void api
                        ?.send('PUT', `/v1/tasks/${task.id}/choices`, { environment: next })
                        .catch(fail)
                    }}
                    onProblem={fail}
                  />
                )}
                {freeNow ? (
                  <button
                    className={withAi ? 'chip' : 'chip chip-on'}
                    aria-pressed={!withAi}
                    title={
                      withAi
                        ? `"${freeNow.title}" can run without AI. Click to run it free.`
                        : freeNow.ai
                          ? `${freeNow.title}: a learned task. Its last step uses AI and credits.`
                          : `${freeNow.title}: runs without AI and uses no credits. Click to use AI instead.`
                    }
                    onClick={() => setWithAi(!withAi)}
                  >
                    {withAi ? 'With AI' : freeNow.ai ? 'Learned, ends with AI' : 'Free, no AI'}
                  </button>
                ) : null}
                <span className="spacer" />
                {model && estimate && (!freeNow || withAi) && (
                  <span className="cost">{estimate.label}</span>
                )}
                <AskMenu
                  client={api}
                  changed={view.kind === 'task' ? view.id : view.kind}
                  onSettings={() =>
                    dispatch({ type: 'view', view: { kind: 'settings', page: 'protections' } })
                  }
                  onProblem={fail}
                />
              </div>
            </div>
          )}
        </main>

        {hasRight ? (
          <RightPanel
            client={api}
            engine={engine}
            cloud={state.cloud}
            detail={detail}
            parts={parts}
            agents={agents}
            colorOf={colorOf}
            agentsUsed={detail ? (state.usage[detail.task.id]?.agents ?? []) : []}
            artifactId={state.artifact}
            artifactsChanged={state.changed.artifacts ?? 0}
            tab={state.rightTab}
            artifactPanel={
              state.artifact && api ? (
                <ArtifactPanel
                  key={state.artifact}
                  client={api}
                  id={state.artifact}
                  changed={state.changed.artifacts ?? 0}
                  full={state.artifactFull}
                  onFull={() => dispatch({ type: 'artifactFull' })}
                  onClose={() => dispatch({ type: 'artifact', id: null })}
                  onProblem={fail}
                  onAsk={(words) => {
                    if (!model) return dispatch({ type: 'view', view: { kind: 'models' } })
                    client.current
                      ?.send<{ task: Task }>('POST', '/v1/tasks', { text: words, model })
                      .then(({ task: created }) => {
                        dispatch({
                          type: 'detail',
                          detail: { task: created, messages: [], approvals: [], activity: [] }
                        })
                        openTask(created.id)
                      })
                      .catch(fail)
                  }}
                />
              ) : null
            }
            onTab={(tab) => dispatch({ type: 'tab', tab })}
            onArtifact={(id) => dispatch({ type: 'artifact', id })}
            onClose={() => dispatch({ type: 'toggleDetails' })}
            onOpenTask={openTask}
            onReport={(errorRef) => dispatch({ type: 'report', report: { errorRef } })}
          />
        ) : (
          <section className="right" aria-hidden="true" />
        )}
      </div>

      {palette && (
        <Palette
          tasks={state.tasks}
          agents={agents}
          folders={engine.folders}
          onView={(next) => dispatch({ type: 'view', view: next })}
          onAgent={startWith}
          onClose={() => setPalette(false)}
        />
      )}

      {wizard && api && (
        <SetupWizard
          client={api}
          account={account}
          onFix={fix}
          onDone={() => setWizard(false)}
          onProblem={fail}
        />
      )}

      {state.report && api && (
        <ReportDialog
          client={api}
          errorRef={state.report.errorRef}
          feature={state.report.feature}
          onClose={() => {
            dispatch({ type: 'report', report: null })
            void api
              .get<{ mode: ReportMode }>('/v1/reports')
              .then((r) => setReportMode(r.mode))
              .catch(() => undefined)
          }}
          onProblem={fail}
        />
      )}
    </div>
  )
}

export default App
