/**
 * Wires remote control and the chat channels into the shell (decisions §64):
 * the engine client they use, and what the window may ask. Bot tokens go in
 * from the window and never come back out.
 */
import { BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron'
import { mkdirSync } from 'node:fs'
import { hostname } from 'node:os'

import { realFolder } from '../../engine/lib/folders'
import type { RemoteFilesSettings } from '../../shared/remote-views'
import { verifyFilesProof, verifyScreenProof, verifySecondFactorProof } from '../lease'
import { LaptopSync } from './laptop-sync'
import { TeamSync } from './team-sync'
import { Remote } from './remote'
import { RemoteFiles } from './remote-files'
import { RemoteScreen, type LaptopApp } from './remote-screen'
import { captureScreen, laptopLocked, laptopScreens } from './screen-capture'
import { RemoteCommands, type EngineCall } from './remote-commands'
import { Slack } from './slack'
import { Telegram } from './telegram'

export interface RemoteWiring {
  dataDir: string
  keychain: { encrypt(text: string): Buffer; decrypt(data: Buffer): string } | null
  engine(): Promise<{ url: string; token: string }>
  apiUrl(): string | null
  webUrl(): string | null
  deviceToken(): string | null
  deviceId(): string | null
  /** The signed-in account (the lease's `sub`), for second-factor proofs (decisions §65.7). */
  accountId(): string | null
  /** The keys our server signs with (tests pass their own). */
  serverKeys?: string[]
  openExternal(url: string): Promise<void>
  /** A quiet notification on the laptop, even with the window in front. */
  notify(title: string, body: string): void
  fromOurPage(event: IpcMainInvokeEvent): boolean
  /** The user folder, the usual folders in it, and Titan117's own folders (decisions §75). */
  places: { home: string; usual(): string[]; own: string[] }
}

export interface RemoteHooks {
  remote: Remote
  telegram: Telegram
  slack: Slack
  sync: LaptopSync
  teams: TeamSync
  /** An engine notification (1.9): a schedule's result also goes to the phone and the chat (decisions §61.5). */
  notice(note: { title: string; body: string; taskId: string }): void
  /** A task started from the web or phone now uses desktop apps (decisions §89.6): every paired device hears. */
  desktopStarted(note: { title: string; body: string }): void
}

export function startRemote(w: RemoteWiring): RemoteHooks {
  const engine: EngineCall = async <T>(
    method: 'GET' | 'POST' | 'PUT',
    path: string,
    body?: unknown
  ) => {
    const { url, token } = await w.engine()
    const res = await fetch(`${url}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
    const data = (await res.json().catch(() => null)) as { message?: string } | null
    if (!res.ok) throw new Error(data?.message ?? 'The laptop couldn’t do that.')
    return data as T
  }

  const send = (channel: string, value: unknown): void => {
    for (const window of BrowserWindow.getAllWindows()) window.webContents.send(channel, value)
  }

  let remote: Remote | null = null
  let telegram: Telegram | null = null
  let slack: Slack | null = null
  const commands = new RemoteCommands({
    engine,
    inboxFolder: () => remote?.inboxFolder() ?? null,
    notify: w.notify,
    alertOthers: (text, except) => {
      remote?.broadcast({ type: 'alert', text }, except)
    }
  })
  const files = new RemoteFiles({
    dataDir: w.dataDir,
    ...w.places,
    checkProof: (proof, deviceKey) => {
      const account = w.accountId()
      return account
        ? verifyFilesProof(proof, { account, deviceKey, now: Date.now() }, w.serverKeys)
        : null
    },
    notify: w.notify,
    alertOthers: (text, except) => remote?.broadcast({ type: 'alert', text }, except),
    onChange: (settings) => remote?.filesChanged(settings)
  })
  // Pictures of the screen and of apps (decisions §78): kept only on this laptop.
  const screen = new RemoteScreen({
    dataDir: w.dataDir,
    screens: laptopScreens,
    capture: captureScreen,
    locked: laptopLocked,
    apps: async () =>
      (await engine<{ apps: LaptopApp[] }>('GET', '/v1/apps')).apps.map(
        ({ folder, title, kind }) => ({
          folder,
          title,
          kind
        })
      ),
    appPicture: async (folder, width, height) =>
      Buffer.from(
        (await engine<{ jpeg: string }>('POST', '/v1/apps/picture', { folder, width, height }))
          .jpeg,
        'base64'
      ),
    checkProof: (proof, deviceKey) => {
      const account = w.accountId()
      return account
        ? verifyScreenProof(proof, { account, deviceKey, now: Date.now() }, w.serverKeys)
        : null
    },
    notify: w.notify,
    onChange: (settings) => remote?.screenChanged(settings)
  })
  remote = new Remote({
    files,
    screen,
    dataDir: w.dataDir,
    laptopName: hostname().slice(0, 60) || 'Laptop',
    keychain: w.keychain,
    apiUrl: w.apiUrl,
    webUrl: w.webUrl,
    deviceToken: w.deviceToken,
    deviceId: w.deviceId,
    openExternal: w.openExternal,
    commands,
    notify: w.notify,
    checkProof: (proof, deviceKey, approvalId) => {
      const account = w.accountId()
      return (
        !!account &&
        verifySecondFactorProof(
          proof,
          { account, deviceKey, approvalId, now: Date.now() },
          w.serverKeys
        ) !== null
      )
    },
    onRevokedAll: () => {
      telegram?.unlink()
      slack?.unlink()
    },
    onChange: (view) => send('remote:changed', view)
  })
  telegram = new Telegram({
    dataDir: w.dataDir,
    keychain: w.keychain,
    commands,
    remoteOn: () => remote?.view().confirmed === true,
    onChange: (view) => send('telegram:changed', view)
  })
  slack = new Slack({
    dataDir: w.dataDir,
    keychain: w.keychain,
    commands,
    remoteOn: () => remote?.view().confirmed === true,
    onChange: (view) => send('slack:changed', view)
  })
  // Sync between laptops (decisions §65): its own switch, apart from remote control.
  const sync = new LaptopSync({
    dataDir: w.dataDir,
    laptopName: hostname().slice(0, 60) || 'Laptop',
    keychain: w.keychain,
    apiUrl: w.apiUrl,
    deviceToken: w.deviceToken,
    engine,
    notify: w.notify,
    onChange: (view) => send('sync:changed', view)
  })
  // Teams (decisions §68): agents and apps' data shared with team members, sealed under each team's key.
  const teams = new TeamSync({
    dataDir: w.dataDir,
    laptopName: hostname().slice(0, 60) || 'Laptop',
    keychain: w.keychain,
    apiUrl: w.apiUrl,
    deviceToken: w.deviceToken,
    engine,
    notify: w.notify,
    onChange: (view) => send('teams:changed', view)
  })
  void remote.start()
  void sync.start()
  void teams.start()
  slack.start()
  telegram.start()

  const guard = (event: IpcMainInvokeEvent): void => {
    if (!w.fromOurPage(event)) throw new Error('Refused.')
  }
  const r = remote
  const t = telegram
  const sl = slack
  ipcMain.handle('remote:status', (e) => (guard(e), r.view()))
  ipcMain.handle('remote:switchOn', async (e) => (guard(e), await r.switchOn(), r.view()))
  // Seeing the screen goes off with remote control (decisions §78.2).
  ipcMain.handle('remote:switchOff', (e) => (guard(e), screen.set(false), r.switchOff(), r.view()))
  ipcMain.handle('remote:pair', (e) => (guard(e), r.startPairing(), r.view()))
  ipcMain.handle('remote:answerPairing', (e, id: unknown, accept: unknown) => {
    guard(e)
    if (typeof id === 'string') r.answerPairing(id, accept === true)
    return r.view()
  })
  ipcMain.handle('remote:remove', (e, key: unknown) => {
    guard(e)
    if (typeof key === 'string') r.removeDevice(key)
    return r.view()
  })
  ipcMain.handle('remote:revokeAll', (e) => (guard(e), r.revokeAllDevices(), r.view()))
  ipcMain.handle('remote:setInbox', (e, folder: unknown) => {
    guard(e)
    r.setInboxFolder(typeof folder === 'string' && folder ? folder : null)
    return r.view()
  })
  // Getting files (decisions §75): only from our window, and each switch on asked in the system's own dialog.
  const ask = async (
    e: IpcMainInvokeEvent,
    message: string,
    detail: string,
    yes: string
  ): Promise<boolean> => {
    const window = BrowserWindow.fromWebContents(e.sender)
    if (!window) return false
    const { response } = await dialog.showMessageBox(window, {
      type: 'warning',
      message,
      detail,
      buttons: ['Cancel', yes],
      defaultId: 0,
      cancelId: 0
    })
    return response === 1
  }
  ipcMain.handle('remote:files', async (e, next: unknown) => {
    guard(e)
    const n = (next && typeof next === 'object' ? next : {}) as Record<string, unknown>
    const was = files.view()
    const change: Partial<RemoteFilesSettings> = {}
    const strings = (x: unknown): string[] | null =>
      Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : null
    if (n['where'] === 'usual' || n['where'] === 'all' || n['where'] === 'chosen')
      change.where = n['where']
    const drives = strings(n['drives'])
    if (drives) change.drives = drives
    // Folders are added only through the dialog below; here they can only be taken away.
    const keep = strings(n['folders'])
    if (keep) change.folders = was.folders.filter((f) => keep.includes(f))
    const out = strings(n['leaveOut'])
    if (out) change.leaveOut = was.leaveOut.filter((f) => out.includes(f))
    if (n['on'] === false) change.on = false
    if (n['on'] === true && !was.on) {
      const yes = await ask(
        e,
        'Let your paired devices get files from this laptop?',
        'You can search these places and open files from your phone or browser, after your second factor. Files are encrypted on the way; what you open is then on that device too.',
        'Switch on'
      )
      if (yes) change.on = true
    }
    if (n['secrets'] === false) change.secrets = false
    if (n['secrets'] === true && was.on && !was.secrets) {
      const yes = await ask(
        e,
        'Let your paired devices get passwords, keys and .env files too?',
        'Anyone who sees such a file may get into your accounts, spend your money or act as you. Someone with your unlocked phone and your second factor could take them. Each asks for your second factor again, one file at a time. Agents and AI models still never see them.',
        'Allow secret files'
      )
      if (yes) change.secrets = true
    }
    if (Object.keys(change).length) files.set(change)
    return r.view()
  })
  // Seeing the screen (decisions §78): switched on only here, after the system's own dialog.
  ipcMain.handle('remote:screen', async (e, on: unknown) => {
    guard(e)
    if (on === false) screen.set(false)
    if (on === true && !screen.view().on) {
      const yes = await ask(
        e,
        'Let your paired devices see this screen?',
        'From your phone or browser, after your second factor, you can see a picture of whatever this screen shows, passwords and messages included. Each picture is kept only on this laptop, and you get a notification every time.',
        'Switch on'
      )
      if (yes) screen.set(true)
    }
    return r.view()
  })
  ipcMain.handle('remote:screenFolder', async (e) => {
    guard(e)
    mkdirSync(screen.folder(), { recursive: true })
    await shell.openPath(screen.folder())
    return r.view()
  })
  ipcMain.handle('remote:filesPick', async (e, list: unknown) => {
    guard(e)
    const window = BrowserWindow.fromWebContents(e.sender)
    if (!window || (list !== 'folders' && list !== 'leaveOut')) return r.view()
    const picked = await dialog.showOpenDialog(window, {
      title:
        list === 'folders' ? 'Choose a folder to get files from' : 'Choose a folder to leave out',
      properties: ['openDirectory']
    })
    const path = picked.canceled ? null : picked.filePaths[0]
    if (path) files.set({ [list]: [...files.view()[list], realFolder(path)] })
    return r.view()
  })
  ipcMain.handle('remote:secondFactor', async (e, next: unknown) => {
    guard(e)
    if (Array.isArray(next)) await engine('PUT', '/v1/remote-settings', { secondFactor: next })
    return (await engine<{ secondFactor: string[] }>('GET', '/v1/remote-settings')).secondFactor
  })
  ipcMain.handle('sync:status', (e) => (guard(e), sync.view()))
  ipcMain.handle('sync:switchOn', async (e) => (guard(e), await sync.switchOn(), sync.view()))
  ipcMain.handle('sync:switchOff', (e) => (guard(e), sync.switchOff(), sync.view()))
  ipcMain.handle('sync:allow', async (e, id: unknown) => {
    guard(e)
    if (typeof id === 'string') await sync.allow(id)
    return sync.view()
  })
  ipcMain.handle('sync:refuse', (e, id: unknown) => {
    guard(e)
    if (typeof id === 'string') sync.refuse(id)
    return sync.view()
  })
  ipcMain.handle('sync:remove', (e, id: unknown) => {
    guard(e)
    if (typeof id === 'string') sync.remove(id)
    return sync.view()
  })
  ipcMain.handle(
    'sync:confirm',
    (e, accept: unknown) => (guard(e), sync.confirmKey(accept === true), sync.view())
  )
  const str = (v: unknown): string => (typeof v === 'string' ? v.slice(0, 100) : '')
  ipcMain.handle('teams:status', async (e) => (guard(e), await teams.tick(), teams.view()))
  ipcMain.handle(
    'teams:join',
    async (e, id: unknown) => (guard(e), await teams.join(str(id)), teams.view())
  )
  ipcMain.handle('teams:leave', (e, id: unknown) => (guard(e), teams.leave(str(id)), teams.view()))
  ipcMain.handle('teams:allow', async (e, id: unknown, laptop: unknown) => {
    guard(e)
    await teams.allow(str(id), str(laptop))
    return teams.view()
  })
  ipcMain.handle(
    'teams:refuse',
    (e, id: unknown, laptop: unknown) => (
      guard(e),
      teams.refuse(str(id), str(laptop)),
      teams.view()
    )
  )
  ipcMain.handle(
    'teams:remove',
    (e, id: unknown, laptop: unknown) => (
      guard(e),
      teams.remove(str(id), str(laptop)),
      teams.view()
    )
  )
  ipcMain.handle(
    'teams:confirm',
    (e, id: unknown, accept: unknown) => (
      guard(e),
      teams.confirmKey(str(id), accept === true),
      teams.view()
    )
  )
  ipcMain.handle('teams:shareAgent', async (e, id: unknown, name: unknown, on: unknown) => {
    guard(e)
    await teams.shareAgent(str(id), str(name), on === true)
    return teams.view()
  })
  ipcMain.handle(
    'teams:shareApp',
    (e, id: unknown, app: unknown, on: unknown) => (
      guard(e),
      teams.shareApp(str(id), str(app), on === true),
      teams.view()
    )
  )
  // Adding a shared agent: only from our own window, on the user's click (a standing instruction, decisions §68.8).
  ipcMain.handle('teams:add', async (e, id: unknown, entry: unknown) => {
    guard(e)
    return { error: await teams.addFromInbox(str(id), str(entry)), view: teams.view() }
  })
  ipcMain.handle(
    'teams:dismiss',
    (e, id: unknown, entry: unknown) => (guard(e), teams.dismiss(str(id), str(entry)), teams.view())
  )
  ipcMain.handle('teams:shareAppCode', async (e, id: unknown, app: unknown) => {
    guard(e)
    return { error: await teams.shareAppCode(str(id), str(app)), view: teams.view() }
  })
  // Copying a shared app: only from our own window, on the user's click; the engine writes only into an allowed folder.
  ipcMain.handle('teams:addApp', async (e, id: unknown, entry: unknown, parent: unknown) => {
    guard(e)
    const folder = typeof parent === 'string' ? parent.slice(0, 1000) : ''
    return {
      error: folder ? await teams.addAppFromInbox(str(id), str(entry), folder) : 'Pick a folder.',
      view: teams.view()
    }
  })
  ipcMain.handle('slack:status', (e) => (guard(e), sl.view()))
  ipcMain.handle(
    'slack:connect',
    async (e, app: unknown, bot: unknown) => (guard(e), await sl.connect(app, bot))
  )
  ipcMain.handle('slack:disconnect', (e) => (guard(e), sl.disconnect(), sl.view()))
  ipcMain.handle('slack:link', (e) => (guard(e), sl.startLink(), sl.view()))
  ipcMain.handle('slack:unlink', (e) => (guard(e), sl.unlink(), sl.view()))
  ipcMain.handle('telegram:status', (e) => (guard(e), t.view()))
  ipcMain.handle(
    'telegram:connect',
    async (e, token: unknown) => (guard(e), await t.connect(token))
  )
  ipcMain.handle('telegram:disconnect', (e) => (guard(e), t.disconnect(), t.view()))
  ipcMain.handle('telegram:link', (e) => (guard(e), t.startLink(), t.view()))
  ipcMain.handle('telegram:unlink', (e) => (guard(e), t.unlink(), t.view()))
  const notice = (note: { title: string; body: string; taskId: string }): void => {
    if (!r.view().confirmed) return
    // "Time to post" (15.4): the phone gets the post for its share sheet; the chat, a reminder.
    if (note.taskId === 'view:marketing' && note.title.startsWith('Time to post')) {
      void commands
        .shareable()
        .then((posts) => {
          for (const p of posts)
            r.broadcast(
              {
                type: 'share',
                postId: p.id,
                platform: p.platform,
                text: p.text,
                files: p.files,
                left: p.left
              },
              undefined,
              true
            )
          if (posts.length) {
            t.announce(`${note.title}. Open Titan117 on your phone to share it.`)
            sl.announce(`${note.title}. Open Titan117 on your phone to share it.`)
          }
        })
        .catch(() => undefined)
      return
    }
    if (!r.view().scheduleResults) return
    if (!/ finished$|^A task failed$/.test(note.title) || note.taskId.startsWith('view:')) return
    void commands
      .scheduleOf(note.taskId)
      .then((schedule) => {
        if (!schedule) return
        const text = `${schedule}: ${note.title}
${note.body}`.slice(0, 1000)
        r.broadcast({ type: 'alert', text })
        t.announce(text)
        sl.announce(text)
      })
      .catch(() => undefined)
  }
  ipcMain.handle('remote:setScheduleResults', (e, on: unknown) => {
    guard(e)
    r.setScheduleResults(on === true)
    return r.view()
  })
  const desktopStarted = (note: { title: string; body: string }): void => {
    if (!r.view().confirmed) return
    r.broadcast({ type: 'alert', text: `${note.title}: ${note.body}`.slice(0, 1000) })
  }
  return { remote, telegram, slack, sync, teams, notice, desktopStarted }
}
