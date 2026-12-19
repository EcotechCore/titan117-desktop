// The words of the notice after a damaged database was set aside (decisions §85),
// apart from the component so they can be tested without a window.

export interface DataRecovery {
  at: number
  problem: string
  damagedFile: string
  restoredFrom: { file: string; takenAt: number } | null
  /** Rows read back from the damaged file when no backup could be used. */
  salvaged?: {
    tables: { name: string; rows: number; damaged: boolean }[]
    unplaced: number
    failed: number
    orphaned: number
  } | null
}

/** Each table in the words of the app. A table not named here isn't listed. */
const PLAIN: Record<string, [one: string, many: string]> = {
  tasks: ['task', 'tasks'],
  messages: ['message', 'messages'],
  activity: ['activity entry', 'activity entries'],
  approvals: ['approval', 'approvals'],
  memories: ['memory', 'memories'],
  task_records: ['note on a past task', 'notes on past tasks'],
  artifacts: ['artifact', 'artifacts'],
  artifact_versions: ['artifact version', 'artifact versions'],
  connectors: ['connector', 'connectors'],
  shell_allows: ['allowed command', 'allowed commands'],
  doc_files: ['indexed document', 'indexed documents'],
  schedules: ['schedule', 'schedules'],
  watches: ['web watch', 'web watches'],
  posts: ['planned post', 'planned posts'],
  mail_lists: ['mailing list', 'mailing lists'],
  subscribers: ['subscriber', 'subscribers'],
  newsletters: ['newsletter', 'newsletters'],
  recipes: ['learned task', 'learned tasks'],
  web_pages: ['saved web page', 'saved web pages'],
  chat_pictures: ['picture', 'pictures'],
  recording_runs: ['replay of a recording', 'replays of recordings'],
  computer_timings: ['timing of a desktop action', 'timings of desktop actions'],
  app_notes: ['app note', 'app notes'],
  step_records: ['record of a task’s steps', 'records of tasks’ steps']
}

function list(items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

const DAMAGED =
  'Titan117’s data file was damaged. This can happen when the laptop loses power or shuts down while the app is open.'

function when(at: number): string {
  return new Date(at).toLocaleString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function recoveryText(r: DataRecovery): { title: string; body: string } {
  const kept = `The damaged file is kept, untouched, at ${r.damagedFile}.`
  if (r.restoredFrom)
    return {
      title: 'Your data was restored from a backup.',
      body:
        `${DAMAGED} It was set aside and your tasks, memory and settings came back from the backup of ${when(r.restoredFrom.takenAt)}. ` +
        `Anything done after that is not in the backup. ${kept}`
    }
  const back = (r.salvaged?.tables ?? []).filter((t) => t.rows > 0 && PLAIN[t.name])
  if (back.length) {
    const came = back.map((t) => `${t.rows} ${PLAIN[t.name][t.rows === 1 ? 0 : 1]}`)
    const missing = (r.salvaged?.tables ?? [])
      .filter((t) => t.damaged && PLAIN[t.name])
      .map((t) => PLAIN[t.name][1])
    return {
      title: 'Titan117 read back what it could.',
      body:
        `${DAMAGED} There was no backup yet, so Titan117 read what was still readable from it: ${list(came)}. ` +
        (missing.length
          ? `Some ${list(missing)} were on the damaged part and could not be read. `
          : '') +
        `Your agents’ files and your keys are kept elsewhere and were not touched. ${kept} From now on a backup is taken every day.`
    }
  }
  return {
    title: 'Titan117 started with empty data.',
    body:
      `${DAMAGED} There was no backup yet to bring it back from, and nothing in it could be read. ` +
      `Your tasks, memory, allowed folders and app settings start empty; ` +
      `your agents’ files and your keys are kept elsewhere and were not touched. ` +
      `${kept} From now on a backup is taken every day.`
  }
}
