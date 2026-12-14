// Getting files from this laptop on a paired phone or browser (decisions §75):
// one choice of where, the secret-files switch, and what was sent. Switching
// on is confirmed in the system's own dialog (main/lib/remote-ipc.ts).
import type {
  RemoteFilesSettings,
  RemoteFilesView,
  RemoteScreenView
} from '../../shared/remote-views'

const WHERE = [
  ['usual', 'My usual folders: Documents, Desktop, Downloads and Pictures'],
  ['all', 'Everything in my user folder'],
  ['chosen', 'Only folders I choose']
] as const

function Folders({
  list,
  remove
}: {
  list: string[]
  remove: (left: string[]) => void
}): React.JSX.Element {
  return (
    <>
      {list.map((f) => (
        <div className="row" key={f}>
          <div className="row-main">
            <p>{f}</p>
          </div>
          <button className="btn" onClick={() => remove(list.filter((x) => x !== f))}>
            Remove
          </button>
        </div>
      ))}
    </>
  )
}

export function GetFiles({
  files,
  change,
  pick
}: {
  files: RemoteFilesView
  change: (next: Partial<RemoteFilesSettings>) => void
  pick: (list: 'folders' | 'leaveOut') => void
}): React.JSX.Element {
  return (
    <>
      <h2 className="section">Get my files from my phone or browser</h2>
      <p className="muted">
        Search for a file and open it on a paired device, after your second factor. It’s encrypted
        until it’s there. Only for you: it gives agents no new folders, and chats can’t use it.
        Windows, programs, saved logins and Titan117’s own folders are never included. Files up to
        20 MB.
      </p>
      <label className="row choice">
        <input
          type="checkbox"
          checked={files.on}
          onChange={(e) => change({ on: e.target.checked })}
        />{' '}
        Let my paired devices get files
      </label>
      {files.on && (
        <>
          {WHERE.map(([id, label]) => (
            <label className="row choice" key={id}>
              <input
                type="radio"
                name="files-where"
                checked={files.where === id}
                onChange={() => change({ where: id })}
              />{' '}
              {label}
            </label>
          ))}
          {files.where === 'all' &&
            files.drivesHere.map((d) => (
              <label className="row choice" key={d}>
                <input
                  type="checkbox"
                  checked={files.drives.includes(d)}
                  onChange={(e) =>
                    change({
                      drives: e.target.checked
                        ? [...files.drives, d]
                        : files.drives.filter((x) => x !== d)
                    })
                  }
                />{' '}
                And drive {d}
              </label>
            ))}
          {files.where === 'chosen' && (
            <>
              <Folders list={files.folders} remove={(folders) => change({ folders })} />
              <button className="btn" onClick={() => pick('folders')}>
                Choose a folder
              </button>
            </>
          )}
          <p className="muted">
            {files.places.length ? `Now: ${files.places.join(', ')}` : 'No folder yet.'}
          </p>
          {files.leaveOut.length > 0 && <p className="row-title">Left out</p>}
          <Folders list={files.leaveOut} remove={(leaveOut) => change({ leaveOut })} />
          <button className="btn" onClick={() => pick('leaveOut')}>
            Leave a folder out
          </button>
          <label className="row choice">
            <input
              type="checkbox"
              checked={files.secrets}
              onChange={(e) => change({ secrets: e.target.checked })}
            />{' '}
            Secret files too: passwords, keys and .env files
          </label>
          <p className="muted">
            Only from the places above, by their exact name, one at a time, with your second factor
            every time. Agents and AI models never see them.
          </p>
        </>
      )}
      {files.log.length > 0 && (
        <details>
          <summary>Files sent in the last 30 days</summary>
          {files.log.map((f, i) => (
            <p className="muted" key={i}>
              {new Date(f.at).toLocaleString()}: {f.name} to {f.device}
              {f.secret ? ' (secret file)' : ''}
            </p>
          ))}
        </details>
      )}
    </>
  )
}

// Seeing this laptop's screen, and its apps at chosen sizes, from a paired
// phone or browser (decisions §78). Switching on is confirmed in the system's
// own dialog (main/lib/remote-ipc.ts). Pictures are kept only here.
export function SeeScreen({
  screen,
  change,
  openFolder
}: {
  screen: RemoteScreenView
  change: (on: boolean) => void
  openFolder: () => void
}): React.JSX.Element {
  return (
    <>
      <h2 className="section">See this screen from my phone or browser</h2>
      <p className="muted">
        Take a picture of this screen from a paired device, after your second factor. You get a
        notification here every time. Pictures of the apps Titan builds, at phone, tablet or desktop
        size, come with remote control and show only the app. It’s free, and every picture is kept
        only on this laptop.
      </p>
      <label className="row choice">
        <input type="checkbox" checked={screen.on} onChange={(e) => change(e.target.checked)} /> Let
        my paired devices see this screen
      </label>
      <button className="btn" onClick={openFolder}>
        Open the pictures folder
      </button>
      {screen.log.length > 0 && (
        <details>
          <summary>Pictures sent in the last 30 days</summary>
          {screen.log.map((p, i) => (
            <p className="muted" key={i}>
              {new Date(p.at).toLocaleString()}: {p.kind === 'screen' ? 'the screen' : p.label} to{' '}
              {p.device}
            </p>
          ))}
        </details>
      )}
    </>
  )
}
