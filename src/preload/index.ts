// The preload is kept small (guardrails §6): with the sandbox on it can only
// use `electron`'s contextBridge and ipcRenderer. It gives the page where the
// engine's local API is, and the folder dialog; everything else the page does
// goes through that API.
import { contextBridge, ipcRenderer } from 'electron'

/**
 * Listen to a message from the main process. The answer stops listening: a page that
 * listens twice (React runs a mount effect twice in development) would otherwise hear
 * every message twice.
 */
function on(channel: string, handler: (value: unknown) => void): () => void {
  const heard = (_event: unknown, value: unknown): void => handler(value)
  ipcRenderer.on(channel, heard)
  return () => {
    ipcRenderer.removeListener(channel, heard)
  }
}

contextBridge.exposeInMainWorld('titan117', {
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  },
  engine: () => ipcRenderer.invoke('engine:connection'),
  addFolder: () => ipcRenderer.invoke('folders:add'),
  removeFolder: (path: string) => ipcRenderer.invoke('folders:remove', path),
  github: {
    status: () => ipcRenderer.invoke('github:status'),
    signIn: () => ipcRenderer.invoke('github:signIn'),
    cancel: () => ipcRenderer.invoke('github:cancel'),
    signOut: () => ipcRenderer.invoke('github:signOut'),
    install: () => ipcRenderer.invoke('github:install'),
    onChange: (listener: () => void) => on('github:changed', () => listener())
  },
  code: {
    editors: () => ipcRenderer.invoke('code:editors'),
    open: (folder: string, editor: string) => ipcRenderer.invoke('code:open', folder, editor)
  },
  /** Show a file in the system's file manager: only one inside the allowed folders. */
  files: {
    reveal: (path: string) => ipcRenderer.invoke('files:reveal', path)
  },
  /** Show the database file set aside after damage (decisions §85). */
  data: {
    revealDamaged: () => ipcRenderer.invoke('data:revealDamaged')
  },
  onEngineRestart: (listener: () => void) => on('engine:restarted', () => listener()),
  updates: {
    state: () => ipcRenderer.invoke('update:state'),
    install: () => ipcRenderer.invoke('update:install'),
    onChange: (listener: (state: unknown) => void) => on('update:state', listener)
  },
  /** Ask about the screen (decisions §80): the shortcut's settings, and the crops it sends. */
  screenAsk: {
    status: () => ipcRenderer.invoke('screenAsk:status'),
    set: (next: { on?: boolean; shortcut?: string }) => ipcRenderer.invoke('screenAsk:set', next),
    start: () => ipcRenderer.invoke('screenAsk:start'),
    onPicture: (listener: (picture: unknown) => void) => on('screenAsk:picture', listener),
    onChange: (listener: (view: unknown) => void) => on('screenAsk:changed', listener)
  },
  /** The talk key (decisions §92.7): its settings, and the key being pressed. */
  talkKey: {
    status: () => ipcRenderer.invoke('talkKey:status'),
    set: (next: { on?: boolean; shortcut?: string }) => ipcRenderer.invoke('talkKey:set', next),
    onPressed: (listener: () => void) => on('talkKey:pressed', () => listener()),
    onChange: (listener: (view: unknown) => void) => on('talkKey:changed', listener),
    /** Windows' own microphone settings page (decisions §100.6). */
    microphoneSettings: () => ipcRenderer.invoke('talkKey:microphoneSettings')
  },
  /** The talk bar (decisions §100.5): what it shows, its buttons, and Esc while reading aloud. */
  talkBar: {
    show: (view: unknown) => ipcRenderer.invoke('talkBar:show', view),
    escape: (on: boolean) => ipcRenderer.invoke('talkBar:escape', on),
    onAction: (listener: (action: unknown) => void) => on('talkBar:action', listener)
  },
  /** Light, Dark or System (decisions §98): the window buttons and overlays follow. */
  appearance: {
    setTheme: (choice: 'light' | 'dark' | 'system') =>
      ipcRenderer.invoke('appearance:theme', choice)
  },
  platform: process.platform,
  /** A notification was clicked (1.9): open that task. */
  onOpenTask: (listener: (taskId: string) => void) =>
    on('task:open', (taskId) => listener(String(taskId))),
  keys: {
    saved: () => ipcRenderer.invoke('keys:saved'),
    save: (provider: string, key: string) => ipcRenderer.invoke('keys:save', provider, key),
    remove: (provider: string) => ipcRenderer.invoke('keys:remove', provider)
  },
  connectors: {
    setSecrets: (id: string, secrets: Record<string, string>) =>
      ipcRenderer.invoke('connectors:setSecrets', id, secrets),
    removeSecrets: (id: string) => ipcRenderer.invoke('connectors:removeSecrets', id)
  },
  /** Saved site logins for recordings (8.5): a password goes in and never comes back. */
  logins: {
    saved: () => ipcRenderer.invoke('logins:saved'),
    save: (site: string, username: string, password: string, profile?: string) =>
      ipcRenderer.invoke('logins:save', site, username, password, profile),
    remove: (site: string, profile?: string) => ipcRenderer.invoke('logins:remove', site, profile)
  },
  /** Browser profiles (decisions §82): size on disk, and wipe one. No cookies cross this bridge. */
  browserProfiles: {
    list: () => ipcRenderer.invoke('browserProfiles:list'),
    wipe: (id: string) => ipcRenderer.invoke('browserProfiles:wipe', id)
  },
  /** A file for a video, chosen in the system's dialog (decisions §117.5); the window names no path. */
  videos: {
    pick: (kind: 'music' | 'clip' | 'picture') => ipcRenderer.invoke('videos:pick', kind)
  },
  artifacts: {
    stage: (html: string) => ipcRenderer.invoke('artifacts:stage', html),
    pdf: (html: string, name: string, pageSize: 'A4' | 'Letter') =>
      ipcRenderer.invoke('artifacts:pdf', html, name, pageSize),
    png: (html: string, name: string) => ipcRenderer.invoke('artifacts:png', html, name),
    save: (name: string, base64: string, beside?: { ext: 'vtt' | 'srt'; base64: string }[]) =>
      ipcRenderer.invoke('artifacts:save', name, base64, beside)
  },
  remote: {
    status: () => ipcRenderer.invoke('remote:status'),
    switchOn: () => ipcRenderer.invoke('remote:switchOn'),
    switchOff: () => ipcRenderer.invoke('remote:switchOff'),
    pair: () => ipcRenderer.invoke('remote:pair'),
    answerPairing: (pairingId: string, accept: boolean) =>
      ipcRenderer.invoke('remote:answerPairing', pairingId, accept),
    remove: (publicKey: string) => ipcRenderer.invoke('remote:remove', publicKey),
    revokeAll: () => ipcRenderer.invoke('remote:revokeAll'),
    setInbox: (folder: string | null) => ipcRenderer.invoke('remote:setInbox', folder),
    setScheduleResults: (on: boolean) => ipcRenderer.invoke('remote:setScheduleResults', on),
    files: (next: unknown) => ipcRenderer.invoke('remote:files', next),
    filesPick: (list: 'folders' | 'leaveOut') => ipcRenderer.invoke('remote:filesPick', list),
    screen: (on: boolean) => ipcRenderer.invoke('remote:screen', on),
    screenFolder: () => ipcRenderer.invoke('remote:screenFolder'),
    secondFactor: (next?: string[]) => ipcRenderer.invoke('remote:secondFactor', next),
    onChange: (listener: (view: unknown) => void) => on('remote:changed', listener)
  },
  sync: {
    status: () => ipcRenderer.invoke('sync:status'),
    switchOn: () => ipcRenderer.invoke('sync:switchOn'),
    switchOff: () => ipcRenderer.invoke('sync:switchOff'),
    allow: (id: string) => ipcRenderer.invoke('sync:allow', id),
    refuse: (id: string) => ipcRenderer.invoke('sync:refuse', id),
    remove: (id: string) => ipcRenderer.invoke('sync:remove', id),
    confirm: (accept: boolean) => ipcRenderer.invoke('sync:confirm', accept),
    onChange: (listener: (view: unknown) => void) => on('sync:changed', listener)
  },
  teams: {
    status: () => ipcRenderer.invoke('teams:status'),
    join: (id: string) => ipcRenderer.invoke('teams:join', id),
    leave: (id: string) => ipcRenderer.invoke('teams:leave', id),
    allow: (id: string, laptop: string) => ipcRenderer.invoke('teams:allow', id, laptop),
    refuse: (id: string, laptop: string) => ipcRenderer.invoke('teams:refuse', id, laptop),
    remove: (id: string, laptop: string) => ipcRenderer.invoke('teams:remove', id, laptop),
    confirm: (id: string, accept: boolean) => ipcRenderer.invoke('teams:confirm', id, accept),
    shareAgent: (id: string, name: string, on: boolean) =>
      ipcRenderer.invoke('teams:shareAgent', id, name, on),
    shareApp: (id: string, app: string, on: boolean) =>
      ipcRenderer.invoke('teams:shareApp', id, app, on),
    add: (id: string, entry: string) => ipcRenderer.invoke('teams:add', id, entry),
    dismiss: (id: string, entry: string) => ipcRenderer.invoke('teams:dismiss', id, entry),
    shareAppCode: (id: string, app: string) => ipcRenderer.invoke('teams:shareAppCode', id, app),
    addApp: (id: string, entry: string, parent: string) =>
      ipcRenderer.invoke('teams:addApp', id, entry, parent),
    onChange: (listener: (view: unknown) => void) => on('teams:changed', listener)
  },
  slack: {
    status: () => ipcRenderer.invoke('slack:status'),
    connect: (app: string, bot: string) => ipcRenderer.invoke('slack:connect', app, bot),
    disconnect: () => ipcRenderer.invoke('slack:disconnect'),
    link: () => ipcRenderer.invoke('slack:link'),
    unlink: () => ipcRenderer.invoke('slack:unlink'),
    onChange: (listener: (view: unknown) => void) => on('slack:changed', listener)
  },
  telegram: {
    status: () => ipcRenderer.invoke('telegram:status'),
    connect: (token: string) => ipcRenderer.invoke('telegram:connect', token),
    disconnect: () => ipcRenderer.invoke('telegram:disconnect'),
    link: () => ipcRenderer.invoke('telegram:link'),
    unlink: () => ipcRenderer.invoke('telegram:unlink'),
    onChange: (listener: (view: unknown) => void) => on('telegram:changed', listener)
  },
  account: {
    status: () => ipcRenderer.invoke('account:status'),
    signIn: () => ipcRenderer.invoke('account:signIn'),
    cancelSignIn: () => ipcRenderer.invoke('account:cancelSignIn'),
    copySignInLink: () => ipcRenderer.invoke('account:copySignInLink'),
    openSignInLink: () => ipcRenderer.invoke('account:openSignInLink'),
    openSignUp: () => ipcRenderer.invoke('account:openSignUp'),
    refresh: () => ipcRenderer.invoke('account:refresh'),
    signOut: () => ipcRenderer.invoke('account:signOut'),
    openPage: () => ipcRenderer.invoke('account:openPage'),
    onChange: (listener: (view: unknown) => void) => on('account:changed', listener)
  }
})
