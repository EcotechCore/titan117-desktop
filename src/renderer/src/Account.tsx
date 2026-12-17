/**
 * The account in the window (decisions §17, §39): the lock screen that
 * replaces the workspace when Titan117 may not be used, the reminder before
 * the offline lease runs out, and the account box in the sidebar. The device
 * token never reaches this page; the shell keeps it.
 */
import { useState } from 'react'

import type { AccountView } from '../../preload/index.d'
import { PLAN_NAME } from './frame-lib'
import { lockText } from './signin-lib'
import { Eyes, Icon } from './ui'

function day(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })
}

/**
 * The lock screen (decisions §86.11): Titan's face on a raised tile over a
 * faint dot grid, one action, and the line that files stay on this computer.
 * Signed out, waiting for the browser, offline for 14 days and no plan all
 * use it.
 */
export function LockScreen({ view }: { view: AccountView }): React.JSX.Element {
  const [starting, setStarting] = useState(false)
  const [copied, setCopied] = useState(false)
  const waiting = view.reason === 'signedOut' && (view.waiting === true || starting)
  const text = lockText(view.reason, waiting)

  async function signIn(): Promise<void> {
    setStarting(true)
    setCopied(false)
    try {
      await window.titan117.account.signIn()
    } finally {
      setStarting(false)
    }
  }

  async function copy(): Promise<void> {
    setCopied(await window.titan117.account.copySignInLink())
  }

  return (
    <div className="lk-frame">
      <div className="lk-strip">
        <Eyes state="idle" size="small" still /> Titan117
      </div>
      <main className="lk-sheet">
        <div className="lk-dots" aria-hidden="true" />
        <div className="lk-body">
          <div className="lk-tile">
            <Eyes state={waiting ? 'working' : 'idle'} size="large" />
          </div>
          <h1 className="lk-title">{text.title}</h1>
          <p className="lk-text">{text.body}</p>
          {view.problem && !waiting && (
            <p className="lk-problem" role="alert">
              {view.problem}
            </p>
          )}

          {view.reason === 'signedOut' && !waiting && (
            <>
              <button className="lk-main" onClick={() => void signIn()} disabled={!view.configured}>
                Sign in <Icon name="external" />
              </button>
              {view.configured ? (
                <p className="lk-small">
                  No account?{' '}
                  <button
                    className="link"
                    onClick={() => void window.titan117.account.openSignUp()}
                  >
                    Create one
                  </button>
                  , it’s free to start.
                </p>
              ) : (
                <p className="lk-small">Signing in isn’t set up in this build yet.</p>
              )}
            </>
          )}

          {waiting && (
            <>
              <div className="lk-wait" role="status">
                <div className="lk-wait-row">
                  <span className="lk-spin" aria-hidden="true" />
                  <span className="lk-wait-text">
                    <span className="lk-wait-title">Waiting for your browser</span>
                    <span className="lk-wait-sub">
                      Confirm on {view.signInHost ?? 'titan117.com'}
                    </span>
                  </span>
                </div>
                <div className="lk-wait-row lk-wait-foot">
                  <span>
                    {copied ? 'Copied. Paste it in your browser.' : 'Browser didn’t open?'}
                  </span>
                  <button className="link" onClick={() => void copy()}>
                    Copy the link
                  </button>
                </div>
              </div>
              <div className="lk-pair">
                <button
                  className="lk-plain"
                  onClick={() => void window.titan117.account.cancelSignIn()}
                >
                  Cancel
                </button>
                <button
                  className="lk-plain"
                  onClick={() => void window.titan117.account.openSignInLink()}
                >
                  See the browser page
                </button>
              </div>
            </>
          )}

          {view.reason === 'expired' && (
            <>
              <span className="lk-pill">
                <span className="lk-pill-dot" aria-hidden="true" />
                Offline for 14 days
              </span>
              <button className="lk-main" onClick={() => void window.titan117.account.refresh()}>
                Try again
              </button>
            </>
          )}

          {view.reason === 'noPlan' && (
            <>
              <button className="lk-main" onClick={() => void window.titan117.account.openPage()}>
                Open my account page
              </button>
              <button
                className="lk-plain lk-wide"
                onClick={() => void window.titan117.account.refresh()}
              >
                I’ve chosen a plan
              </button>
            </>
          )}

          {view.signedIn && (
            <button className="lk-signout" onClick={() => void window.titan117.account.signOut()}>
              Sign out of this computer
            </button>
          )}
        </div>
        <p className="lk-note">
          <Icon name="lock" /> Your files, documents and folders stay on this computer, and stay
          yours while Titan117 is locked.
        </p>
      </main>
    </div>
  )
}

/** The reminder in the last days before the offline lease runs out. */
export function LeaseWarning({ view }: { view: AccountView }): React.JSX.Element | null {
  if (!view.warn || !view.expiresAt) return null
  return (
    <div className="lease-warning" role="status">
      Connect to the internet to keep using Titan117 after {day(view.expiresAt)}.
    </div>
  )
}

/** Bottom of the sidebar: who's signed in, with a way to the account page. */
export function AccountBox({ view }: { view: AccountView }): React.JSX.Element | null {
  if (!view.enforced && !view.signedIn) return null
  return (
    <div className="account-box">
      <span className="account-plan">{view.plan ? PLAN_NAME[view.plan] : 'No plan'}</span>
      <button className="text-btn" onClick={() => void window.titan117.account.openPage()}>
        Account
      </button>
      <button className="text-btn" onClick={() => void window.titan117.account.signOut()}>
        Sign out
      </button>
    </div>
  )
}
