/**
 * The skill library with revisions (decisions §81): what the Skills screen
 * reads. A skill is still `skills/<name>.md`, found by its name; this adds
 * its earlier texts, which revision each agent is on, and agents' own
 * edited copies.
 */

/** One saved text of a skill. Revision 1 is the first save. */
export interface SkillRevision {
  revision: number
  description: string
  source: string
  savedAt: number
  body: string
}

/** Where one agent stands on one skill. */
export interface AgentSkillPin {
  /** The agent's name (unique, never changes). */
  agent: string
  /** The revision it is pinned to, or null when it follows the newest. */
  pinned: number | null
  /** The revision its text comes from (the pin, or the newest). */
  revision: number
  /** The user edited this agent's copy: updates leave it alone. */
  edited: boolean
  editedAt: number | null
  /** A newer revision exists than the one it is on. */
  behind: boolean
}

/** A skill as the Skills screen shows it. */
export interface SkillLibraryEntry {
  name: string
  description: string
  source: string
  /** A sentence to try the skill with; empty when there is none. */
  example: string
  updatedAt: number
  /** The newest revision's number (0 for an add-on's skill, which has no revisions). */
  latest: number
  /** Brought by an installed add-on: read-only here. */
  addon: boolean
  /** Newest first, without their text. */
  revisions: Omit<SkillRevision, 'body'>[]
  /** Agents that have a pin or an edited copy of this skill. */
  pins: AgentSkillPin[]
}

/** The text an agent uses for a skill: its edited copy, its pinned revision, or the newest. */
export interface AgentSkillText {
  name: string
  description: string
  body: string
  revision: number
  edited: boolean
}
