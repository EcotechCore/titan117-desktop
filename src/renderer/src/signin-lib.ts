// Layout v3 (decisions §86.11): sign-in and first launch, worked out without
// React so the tests can run it in Node. The lock screen's words, and what the
// first-launch card shows about this laptop.
import type { AccountView } from '../../preload/index.d'
import type { SetupState } from '../../shared/protocol'

/** The lock screen's words, by why it is locked (decisions §86.11). */
export function lockText(
  reason: AccountView['reason'],
  waiting: boolean
): {
  title: string
  body: string
} {
  if (reason === 'noPlan')
    return {
      title: 'Choose a plan to keep using Titan117',
      body: 'Your account has no active plan. Choose one on your account page; this window unlocks as soon as it’s active.'
    }
  if (reason === 'expired')
    return {
      title: 'Connect to the internet',
      body: 'Titan117 works offline for 14 days at a time. Connect once so it can check your plan, and you can carry on.'
    }
  if (waiting)
    return {
      title: 'Finish in your browser',
      body: 'We opened the sign-in page in your browser. Confirm there, and this window carries on by itself.'
    }
  return {
    title: 'Sign in to Titan117',
    body: 'Your browser opens. Confirm there and come back.'
  }
}

const GB = 1024 ** 3

function gb(bytes: number): string {
  return bytes >= GB
    ? `${Math.round(bytes / GB)} GB`
    : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`
}

/** One of first launch's three tiles about this laptop: memory, graphics, disk. */
export interface LaptopTile {
  label: string
  value: string
  note: string
}

/** What this laptop has, in three tiles, from the engine's own reading (no guesses). */
export function laptopTiles(h: SetupState['hardware']): LaptopTile[] {
  return [
    { label: 'Memory', value: gb(h.ramBytes), note: `${h.cores} processor cores` },
    {
      label: 'Graphics',
      value: h.gpu ?? 'None found',
      note: h.gpu
        ? h.vramBytes
          ? `${gb(h.vramBytes)}, used for local models`
          : 'Used for local models'
        : 'Local models run on the processor'
    },
    {
      label: 'Disk',
      value: h.diskFreeBytes === null ? 'Unknown' : `${gb(h.diskFreeBytes)} free`,
      note: h.diskTotalBytes === null ? '' : `of ${gb(h.diskTotalBytes)}`
    }
  ]
}

/** The faces on the welcome step: Titan in the middle, up to two agents each side. */
export function welcomeTeam<T extends { name: string }>(agents: T[]): T[] {
  const titan = agents.find((a) => a.name === 'Titan')
  const others = agents.filter((a) => a.name !== 'Titan').slice(0, 4)
  if (!titan) return others
  return [...others.slice(0, 2), titan, ...others.slice(2)]
}
