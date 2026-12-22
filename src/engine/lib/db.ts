/**
 * The local data store (feature 1.7): one SQLite file in the app's data
 * folder, through Node's built-in driver, so there is no native module to
 * rebuild for Electron. Secrets never go in here (guardrails §8).
 */
import { DatabaseSync } from 'node:sqlite'
import {
  closeSync,
  copyFileSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync
} from 'node:fs'
import { join } from 'node:path'

import { salvageInto, type SalvageReport } from './db-salvage'

export type Db = DatabaseSync

const MIGRATIONS: string[] = [
  `
  create table meta (key text primary key, value text not null);

  create table tasks (
    id text primary key,
    title text not null,
    agent text not null,
    model text not null,
    status text not null,
    note text,
    steps integer not null default 0,
    cost_usd real not null default 0,
    created_at integer not null,
    updated_at integer not null
  );

  create table messages (
    id text primary key,
    task_id text not null references tasks(id) on delete cascade,
    seq integer not null,
    message text not null,
    created_at integer not null
  );
  create index messages_task on messages(task_id, seq);

  create table approvals (
    id text primary key,
    task_id text not null references tasks(id) on delete cascade,
    call_id text not null,
    tool text not null,
    risk text not null,
    summary text not null,
    input text not null,
    status text not null,
    can_always integer not null,
    answered_by text,
    created_at integer not null,
    answered_at integer
  );
  create index approvals_status on approvals(status);

  -- The activity timeline (feature 1.8): append-only.
  create table activity (
    id text primary key,
    task_id text not null,
    at integer not null,
    kind text not null,
    agent text not null,
    model text,
    tool text,
    summary text not null,
    cost_usd real not null default 0,
    approved_by text
  );
  create index activity_task on activity(task_id, at);

  -- Tools the user chose to always allow inside one task.
  create table task_allows (
    task_id text not null references tasks(id) on delete cascade,
    tool text not null,
    primary key (task_id, tool)
  );

  -- Caught errors, redacted, kept for an error report (feature 19.1).
  create table errors (
    id text primary key,
    at integer not null,
    source text not null,
    message text not null,
    stack text,
    context text
  );
  `,
  // Phase 3: Titan and memory.
  `
  -- What "always" means on an approval card, when it isn't "always in this task".
  alter table approvals add column always_label text;

  -- Sites a task may reach (security.md A3).
  create table task_sites (
    task_id text not null references tasks(id) on delete cascade,
    host text not null,
    primary key (task_id, host)
  );

  -- Shell commands the user always allows in one folder (feature 3.8).
  create table shell_allows (
    folder text not null,
    command text not null,
    created_at integer not null,
    primary key (folder, command)
  );

  -- Memory the user can see, edit and delete (features 3.2-3.4).
  -- scope: 'shared' (every agent) or 'agent:<name>' (that agent only).
  create table memories (
    id text primary key,
    scope text not null,
    kind text not null,
    text text not null,
    source text not null,
    task_id text,
    created_at integer not null,
    updated_at integer not null
  );
  create index memories_scope on memories(scope);
  create virtual table memories_fts using fts5(text, content='memories', content_rowid='rowid');
  create trigger memories_ai after insert on memories begin
    insert into memories_fts(rowid, text) values (new.rowid, new.text);
  end;
  create trigger memories_ad after delete on memories begin
    insert into memories_fts(memories_fts, rowid, text) values ('delete', old.rowid, old.text);
  end;
  create trigger memories_au after update on memories begin
    insert into memories_fts(memories_fts, rowid, text) values ('delete', old.rowid, old.text);
    insert into memories_fts(rowid, text) values (new.rowid, new.text);
  end;

  -- How past tasks were solved (feature 3.13). Local only.
  create table task_records (
    id text primary key,
    task_id text not null unique,
    agent text not null,
    goal text not null,
    outcome text not null,
    steps text not null,
    failed text not null,
    worked text not null,
    places text not null,
    created_at integer not null
  );
  create virtual table task_records_fts using fts5(
    goal, steps, failed, worked, places, content='task_records', content_rowid='rowid'
  );
  create trigger task_records_ai after insert on task_records begin
    insert into task_records_fts(rowid, goal, steps, failed, worked, places)
      values (new.rowid, new.goal, new.steps, new.failed, new.worked, new.places);
  end;
  create trigger task_records_ad after delete on task_records begin
    insert into task_records_fts(task_records_fts, rowid, goal, steps, failed, worked, places)
      values ('delete', old.rowid, old.goal, old.steps, old.failed, old.worked, old.places);
  end;

  -- MCP connectors the user added (feature 3.6). Their secrets are in the keychain.
  create table connectors (
    id text primary key,
    name text not null,
    kind text not null,
    command text,
    args text not null default '[]',
    url text,
    enabled integer not null default 1,
    created_at integer not null
  );
  `,
  // Phase 4: artifacts (§17, decisions §44). Every change is a version.
  `
  -- Deep research (feature 16.8) is a mode a task runs in.
  alter table tasks add column mode text not null default 'normal';

  create table artifacts (
    id text primary key,
    task_id text references tasks(id) on delete set null,
    kind text not null,
    title text not null,
    version integer not null,
    -- The share link's public id and address (feature 17.13), when shared.
    share_id text,
    share_url text,
    created_at integer not null,
    updated_at integer not null
  );
  create index artifacts_task on artifacts(task_id);
  create index artifacts_updated on artifacts(updated_at);

  create table artifact_versions (
    artifact_id text not null references artifacts(id) on delete cascade,
    version integer not null,
    content text not null,
    author text not null,
    note text not null,
    created_at integer not null,
    primary key (artifact_id, version)
  );
  `,
  // Phase 5: error reports the user chose to send, and the offline queue (19.8, decisions §45).
  `
  create table report_queue (
    id text primary key,
    -- draft: built and shown, not yet sent; queued: waiting to go; sent: has a reference.
    status text not null,
    report text not null,
    ref text,
    fixed_in text,
    problem text,
    created_at integer not null,
    sent_at integer
  );
  create index report_queue_status on report_queue(status, created_at);
  `,
  // Phase 6: the folder agent's index (features 7.1-7.5, decisions §51).
  `
  create table doc_files (
    id integer primary key,
    folder text not null,
    path text not null unique,
    size integer not null,
    mtime integer not null,
    indexed_at integer not null,
    title text not null default '',
    pages integer not null default 0,
    empty_pages integer not null default 0,
    -- ok, error (couldn't be read) or skipped (too large)
    status text not null,
    error text
  );
  create index doc_files_folder on doc_files(folder);

  -- Passages, each within one page, so a citation knows its page.
  create table doc_chunks (
    id integer primary key,
    file_id integer not null references doc_files(id) on delete cascade,
    page integer not null,
    label text not null,
    text text not null,
    -- The passage's embedding (float32), once the model is on the laptop.
    vec blob
  );
  create index doc_chunks_file on doc_chunks(file_id, page);
  create virtual table doc_chunks_fts using fts5(text, content='doc_chunks', content_rowid='id', tokenize='porter unicode61 remove_diacritics 2');
  create trigger doc_chunks_ai after insert on doc_chunks begin
    insert into doc_chunks_fts(rowid, text) values (new.id, new.text);
  end;
  create trigger doc_chunks_ad after delete on doc_chunks begin
    insert into doc_chunks_fts(doc_chunks_fts, rowid, text) values ('delete', old.id, old.text);
  end;
  `,
  // Phase 6, OCR (7.3): files read before OCR that had scanned pages are read again.
  `
  update doc_files set mtime = -1 where empty_pages > 0;
  `,
  // Phase 11: parts of a task handed to other agents (4.6), and the messages between them (4.7).
  `
  alter table tasks add column parent_id text references tasks(id) on delete cascade;
  create index tasks_parent on tasks(parent_id);
  create table agent_messages (
    id text primary key,
    root_task_id text not null references tasks(id) on delete cascade,
    task_id text not null references tasks(id) on delete cascade,
    from_agent text not null,
    to_agent text not null,
    kind text not null,
    text text not null,
    at integer not null
  );
  create index agent_messages_root on agent_messages(root_task_id, at);
  `,
  // Phase 13: schedules (8.1, 8.10) and web watches (5.5); decisions §61. Local only.
  `
  create table schedules (
    id text primary key,
    name text not null,
    -- JSON: when it runs and what it runs (lib/automation/schedule.ts).
    when_json text not null,
    action_json text not null,
    enabled integer not null default 1,
    next_at integer,
    last_at integer,
    last_task_id text,
    last_note text,
    source text not null,
    created_at integer not null
  );
  create index schedules_next on schedules(enabled, next_at);

  create table watches (
    id text primary key,
    name text not null unique,
    urls text not null,
    about text not null default '',
    source text not null,
    created_at integer not null,
    last_checked_at integer,
    last_changed_at integer
  );
  -- Each watched page's text as last read, to compare with the next time.
  create table watch_pages (
    watch_id text not null references watches(id) on delete cascade,
    url text not null,
    text text not null,
    hash text not null,
    checked_at integer not null,
    primary key (watch_id, url)
  );
  create table watch_changes (
    id text primary key,
    watch_id text not null references watches(id) on delete cascade,
    url text not null,
    at integer not null,
    added text not null,
    removed text not null
  );
  create index watch_changes_watch on watch_changes(watch_id, at);
  `,
  // Phase 13, triggers (4.1): what a folder trigger has already seen; watches read in the browser.
  `
  alter table schedules add column state_json text;
  alter table watches add column via text not null default 'reader';
  `,
  // Phase 14: the content calendar (15.2-15.4); decisions §62. Local only; nothing here is posted by us.
  `
  create table posts (
    id text primary key,
    platform text not null,
    -- The day and time it is meant for, in the laptop's local time.
    date text not null,
    time text not null,
    text text not null,
    -- JSON lists: hashtags without "#", and media paths inside the allowed folders.
    hashtags text not null default '[]',
    media text not null default '[]',
    link text not null default '',
    campaign text not null default '',
    status text not null default 'draft',
    reminded_at integer,
    posted_at integer,
    source text not null,
    created_at integer not null,
    updated_at integer not null
  );
  create index posts_day on posts(date, time);
  create index posts_status on posts(status, date);
  `,
  // Phase 14, campaign reports (15.11): what a post brought, typed in by the user (JSON).
  `
  alter table posts add column results text not null default '{}';
  `,
  // Phase 14, newsletters and sequences (15.5, 15.6); decisions §63. Local only: lists never reach our cloud.
  `
  create table mail_lists (
    id text primary key,
    name text not null unique,
    about text not null default '',
    created_at integer not null
  );
  create table subscribers (
    id text primary key,
    list_id text not null references mail_lists(id) on delete cascade,
    email text not null,
    name text not null default '',
    -- subscribed, unsubscribed or bounced; an unsubscribe is kept so the person isn't added back.
    status text not null default 'subscribed',
    -- How and when this person agreed to get this list's mail (GDPR).
    consent text not null,
    consent_at integer not null,
    added_at integer not null,
    changed_at integer not null,
    unique (list_id, email)
  );
  create index subscribers_email on subscribers(email);
  create table newsletters (
    id text primary key,
    list_id text not null references mail_lists(id) on delete cascade,
    subject text not null,
    preheader text not null default '',
    body text not null,
    status text not null default 'draft',
    sent_at integer,
    sent_to integer not null default 0,
    provider_ref text not null default '',
    note text not null default '',
    tested_at integer,
    source text not null,
    created_at integer not null,
    updated_at integer not null
  );
  create table mail_sequences (
    id text primary key,
    list_id text not null references mail_lists(id) on delete cascade,
    name text not null unique,
    enabled integer not null default 1,
    steps text not null,
    source text not null,
    created_at integer not null,
    last_run_at integer,
    last_note text not null default ''
  );
  create table mail_sequence_sent (
    sequence_id text not null references mail_sequences(id) on delete cascade,
    subscriber_id text not null references subscribers(id) on delete cascade,
    step integer not null,
    sent_at integer not null,
    primary key (sequence_id, subscriber_id, step)
  );
  `,
  `
  -- Sync between laptops (decisions §65.3): a conversation carried here from another laptop names it.
  alter table tasks add column synced_from text;
  create index tasks_updated on tasks(updated_at);
  `,
  `
  -- Layout v2 (decisions §67): the allowed folder a task works in, so the sidebar can nest it there.
  alter table tasks add column folder text;
  `,
  `
  -- Learned tasks (decisions §74): recipes that run without AI, and their runs.
  create table recipes (
    id text primary key,
    name text not null,
    phrase text not null,
    way text not null,
    state text not null,
    takeover text not null,
    body_json text not null,
    from_task text,
    ai_cost real not null,
    learn_cost real not null,
    created_at integer not null
  );
  create table recipe_runs (
    recipe_id text not null,
    task_id text primary key,
    result text not null,
    verdict text,
    at integer not null
  );
  `,
  `
  -- The web library (decisions §79): pages Titan read, kept on this laptop with why.
  create table web_pages (
    id text primary key,
    url text not null unique,
    title text not null,
    byline text not null,
    published text not null,
    why text not null,
    text text not null,
    links text not null,
    size integer not null,
    read_at integer not null,
    used_at integer not null
  );
  create virtual table web_pages_fts using fts5(
    title, why, text, content='web_pages', content_rowid='rowid',
    tokenize='unicode61 remove_diacritics 2'
  );
  create trigger web_pages_ai after insert on web_pages begin
    insert into web_pages_fts(rowid, title, why, text) values (new.rowid, new.title, new.why, new.text);
  end;
  create trigger web_pages_ad after delete on web_pages begin
    insert into web_pages_fts(web_pages_fts, rowid, title, why, text)
      values ('delete', old.rowid, old.title, old.why, old.text);
  end;
  `,
  // Pictures in the user's messages (decisions §80): crops of the screen, kept with their task.
  `
  create table chat_pictures (
    id text primary key,
    task_id text not null references tasks(id) on delete cascade,
    mime text not null,
    width integer not null,
    height integer not null,
    data blob not null,
    created_at integer not null
  );
  create index chat_pictures_task on chat_pictures(task_id);
  `,
  // The calendar's past runs (decisions §86.6): when each schedule ran and how it started.
  // Local only; kept 90 days (lib/automation/service.ts) and removed with the schedule.
  `
  create table schedule_runs (
    id integer primary key,
    schedule_id text not null references schedules(id) on delete cascade,
    at integer not null,
    task_id text,
    note text not null,
    started integer not null
  );
  create index schedule_runs_at on schedule_runs(at);
  `,
  // Each replay of a recording, step by step (decisions §86.7): which step it reached, when each
  // began, and how it ended. Local only; the last 20 per recording, 90 days, removed with it.
  `
  create table recording_runs (
    id integer primary key,
    recording text not null,
    task_id text,
    started_at integer not null,
    ended_at integer,
    status text not null,
    step integer not null default 0,
    done integer not null default 0,
    total integer not null,
    marks text not null default '[]',
    error text,
    url text
  );
  create index recording_runs_name on recording_runs(recording, started_at);
  `,
  // Saved promo videos for the timeline editor (15.15; decisions §63): each save is a version.
  // Local only; the last 40 versions per video, removed with it.
  `
  create table videos (
    id text primary key,
    title text not null,
    created_at integer not null,
    updated_at integer not null
  );
  create table video_versions (
    video_id text not null references videos(id) on delete cascade,
    n integer not null,
    -- "you" for the editor, or the agent that made it.
    by text not null,
    at integer not null,
    -- The whole video as JSON: its scenes, shapes, look, voiceover and captions.
    project text not null,
    primary key (video_id, n)
  );
  `,
  `
  -- Where a task was started when not at the laptop (decisions §89.6): 'device', 'chat' or
  -- 'automation'. Desktop apps are used only in a task started on the laptop or a paired device.
  alter table tasks add column started_from text;
  `,
  `
  -- A click in a desktop app keeps a small picture of the spot (decisions §89.10): the id of
  -- a row in chat_pictures, which is on this laptop only and goes with its task.
  alter table activity add column picture text;
  `,
  `
  -- A desktop task (decisions §99): spoken with the talk key at the laptop, so it is done in
  -- the user's own apps through computer use.
  alter table tasks add column desktop integer not null default 0;
  `,
  `
  -- The timing log (decisions §100.9): six times per action of a computer-use task, in
  -- milliseconds, and the command's name. Never a picture, typed text or a window's title.
  -- Kept 14 days; it goes with its task.
  create table computer_timings (
    id integer primary key autoincrement,
    task_id text not null references tasks(id) on delete cascade,
    at integer not null,
    turn integer not null,
    n integer not null,
    command text not null,
    picture_ms real,
    sending_ms real,
    first_word_ms real,
    running_ms real,
    app_ms real,
    next_picture_ms real
  );
  create index computer_timings_at on computer_timings(at);
  create index computer_timings_task on computer_timings(task_id, at);
  `,
  `
  -- App notes (decisions §100.2): short instructions for one app or site, written only by the
  -- user. 'app' is the compared name ("outlook", or a site's host). Local only, never synced.
  create table app_notes (
    id text primary key,
    app text not null,
    label text not null,
    text text not null,
    created_at integer not null,
    updated_at integer not null
  );
  create index app_notes_app on app_notes(app);
  -- A newer stated preference about the same thing replaces the older one (decisions §100.3):
  -- the older one stays, marked, until the user clears it.
  alter table memories add column replaced_by text;
  `,
  `
  -- Step records (decisions §101.2): every finished task keeps its steps on this laptop: the
  -- request, each step's tool and input, a desktop step's app and control (id, name, kind),
  -- how long it took and what it cost. Never a picture, a password field's content or anything
  -- that looks like a key. Nothing here is deleted by itself: after 30 days the user is asked.
  -- Local only, never synced; it goes with its task.
  create table step_records (
    task_id text primary key references tasks(id) on delete cascade,
    request text not null,
    steps_json text not null,
    end_json text,
    ms integer not null,
    cost_usd real not null,
    created_at integer not null,
    kept_at integer,
    reason text
  );
  create index step_records_at on step_records(created_at);
  -- The control a desktop step used, noted as the step ran, until the task ends.
  create table step_notes (
    task_id text not null references tasks(id) on delete cascade,
    call_id text not null,
    control_json text not null,
    primary key (task_id, call_id)
  );
  -- A task learned by itself (decisions §101.3): its request (to tell an alike one), how long
  -- the run with AI took, and the recording it replays; and how long each run took (§101.8).
  alter table recipes add column request text;
  alter table recipes add column ai_ms integer;
  alter table recipes add column recording text;
  alter table recipes add column auto integer not null default 0;
  alter table recipe_runs add column ms integer;
  `,
  `
  -- Chosen in the chat (decisions §102): how hard the model thinks in this task (null: the
  -- model's own default) and the environment, a named set of allowed folders, it works in
  -- (null: every allowed folder). An environment only ever narrows where a task may work.
  alter table tasks add column effort text;
  alter table tasks add column environment text;
  `,
  `
  -- Compacting a long chat (decisions §107.2): from a compaction on, a model is given its
  -- summary in place of every message up to up_to_seq. Messages are never changed or removed.
  create table compactions (
    id text primary key,
    task_id text not null references tasks(id) on delete cascade,
    up_to_seq integer not null,
    summary text not null,
    model text not null,
    auto integer not null default 0,
    cost_usd real not null default 0,
    created_at integer not null
  );
  create index compactions_task on compactions(task_id, up_to_seq);
  `,
  `
  -- Who wrote each message (decisions §108.1): the chat's agent when the message was saved.
  -- A chat can change agent, so a reply keeps its own. Null for messages from before this.
  alter table messages add column agent text;
  `
]

/** The database's file in the data folder. */
export const DB_FILE = 'titan117.db'
/** How many rolling backups are kept next to it (decisions §85). */
export const BACKUPS_KEPT = 3
/** A new backup is taken at most this often, and only when something changed. */
export const BACKUP_EVERY_MS = 24 * 60 * 60 * 1000

const BACKUP_NAME = /^titan117\.backup-(\d{8})-(\d{6})-(\d{3})\.db$/

/**
 * What happened when the database was found damaged at start (decisions §85).
 * Kept in `meta` until the user dismisses the notice.
 */
export interface DataRecovery {
  at: number
  /** SQLite's own words for the damage. */
  problem: string
  /** Where the damaged file was set aside (never deleted). */
  damagedFile: string
  /** The backup the data came back from, or null when no backup passed its check. */
  restoredFrom: { file: string; takenAt: number } | null
  /** With no usable backup: the rows read back from the damaged file, per table; null when none could be. */
  salvaged?: SalvageReport | null
}

export interface OpenedDb {
  db: Db
  /** Set when the file was damaged and was replaced at this start. */
  recovery: DataRecovery | null
}

export function openDb(dataDir: string | ':memory:'): Db {
  if (dataDir === ':memory:') {
    const db = new DatabaseSync(':memory:')
    db.exec('pragma foreign_keys = on')
    migrate(db)
    return db
  }
  return openDataDb(dataDir).db
}

/**
 * Open the data folder's database (decisions §85): check it first with
 * `pragma quick_check`; when it is damaged, set the file aside, bring back the
 * newest backup that passes the same check (or start empty), and say so.
 */
export function openDataDb(dataDir: string, now: () => number = Date.now): OpenedDb {
  mkdirSync(dataDir, { recursive: true })
  const file = join(dataDir, DB_FILE)
  let db: Db | null = null
  let recovery: DataRecovery | null = null
  if (existsSync(file)) {
    const opened = openChecked(file)
    if ('db' in opened) db = opened.db
    else recovery = recover(dataDir, opened.problem, now())
  }
  if (!db) {
    db = new DatabaseSync(file)
    db.exec('pragma journal_mode = wal')
  }
  // The disk is told to keep each commit before it returns (WAL's default, said out loud).
  db.exec('pragma synchronous = full')
  db.exec('pragma foreign_keys = on')
  const ready = db
  migrate(ready, () => {
    // A copy before an update changes the tables. Not right after a recovery: that backup is there already.
    if (!recovery) backupDb(ready, dataDir, now())
  })
  if (recovery) setMeta(ready, RECOVERY_KEY, recovery)
  return { db: ready, recovery }
}

const RECOVERY_KEY = 'dataRecovery'

/** The notice the window shows after a recovery, until the user dismisses it. */
export function recoveryNotice(db: Db): DataRecovery | null {
  return getMeta<DataRecovery | null>(db, RECOVERY_KEY, null)
}

export function dismissRecoveryNotice(db: Db): void {
  db.prepare('delete from meta where key = ?').run(RECOVERY_KEY)
}

/** SQLite's codes for a damaged file: SQLITE_CORRUPT and SQLITE_NOTADB. A busy or locked file is not damage. */
function isDamage(error: unknown): boolean {
  const code = (error as { errcode?: unknown })?.errcode
  if (typeof code === 'number') return (code & 0xff) === 11 || (code & 0xff) === 26
  return /malformed|not a database|corrupt/i.test(String((error as Error)?.message ?? error))
}

function damageText(error: unknown): string {
  return String((error as { errstr?: unknown })?.errstr ?? (error as Error)?.message ?? error)
}

/** `pragma quick_check` on an open database: null when it passes, else what it found. */
export function checkDb(db: Db): string | null {
  try {
    const rows = db.prepare('pragma quick_check').all() as { quick_check: string }[]
    if (rows.length === 1 && rows[0].quick_check === 'ok') return null
    return rows
      .slice(0, 3)
      .map((r) => r.quick_check)
      .join('; ')
  } catch (error) {
    if (isDamage(error)) return damageText(error)
    throw error
  }
}

function openChecked(file: string): { db: Db } | { problem: string } {
  let db: Db | null = null
  try {
    db = new DatabaseSync(file)
    db.exec('pragma journal_mode = wal')
    const problem = checkDb(db)
    if (problem === null) return { db }
    db.close()
    return { problem }
  } catch (error) {
    try {
      db?.close()
    } catch {
      // Already unusable.
    }
    if (isDamage(error)) return { problem: damageText(error) }
    throw error
  }
}

/** A backup file, checked read-only: null when it passes. */
function checkFile(file: string): string | null {
  let db: Db | null = null
  try {
    db = new DatabaseSync(file, { readOnly: true })
    return checkDb(db)
  } catch (error) {
    return damageText(error)
  } finally {
    try {
      db?.close()
    } catch {
      // Nothing to close.
    }
  }
}

function stamp(at: number): string {
  return new Date(at)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace('T', '-')
    .replace('.', '-')
    .replace('Z', '')
}

/** The backups next to the database, newest first. */
export function listBackups(dataDir: string): { file: string; takenAt: number }[] {
  let names: string[]
  try {
    names = readdirSync(dataDir)
  } catch {
    return []
  }
  return names
    .map((name) => {
      const m = BACKUP_NAME.exec(name)
      if (!m) return null
      const [, d, t, ms] = m
      const takenAt = Date.UTC(
        Number(d.slice(0, 4)),
        Number(d.slice(4, 6)) - 1,
        Number(d.slice(6, 8)),
        Number(t.slice(0, 2)),
        Number(t.slice(2, 4)),
        Number(t.slice(4, 6)),
        Number(ms)
      )
      return { file: join(dataDir, name), takenAt }
    })
    .filter((b): b is { file: string; takenAt: number } => b !== null)
    .sort((a, b) => b.takenAt - a.takenAt)
}

/**
 * A rolling backup (decisions §85): `VACUUM INTO` a new file next to the
 * database, flushed to disk, then the oldest beyond `BACKUPS_KEPT` removed.
 */
export function backupDb(db: Db, dataDir: string, at: number): string {
  const target = join(dataDir, `titan117.backup-${stamp(at)}.db`)
  const partial = `${target}.partial`
  rmSync(partial, { force: true })
  db.prepare('vacuum into ?').run(partial)
  const fd = openSync(partial, 'r+')
  try {
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
  renameSync(partial, target)
  changesAtBackup.set(db, totalChanges(db))
  for (const old of listBackups(dataDir).slice(BACKUPS_KEPT)) rmSync(old.file, { force: true })
  return target
}

/** Rows this connection had changed when it last made a backup (the engine is the only writer). */
const changesAtBackup = new WeakMap<Db, number>()

function totalChanges(db: Db): number {
  return (db.prepare('select total_changes() as n').get() as { n: number }).n
}

/** Whether the database file changed after `at` (its write-ahead log counts when it has content). */
function fileChangedSince(dataDir: string, at: number): boolean {
  const main = statSync(join(dataDir, DB_FILE), { throwIfNoEntry: false })
  const wal = statSync(join(dataDir, `${DB_FILE}-wal`), { throwIfNoEntry: false })
  return (main?.mtimeMs ?? 0) > at || (!!wal && wal.size > 0 && wal.mtimeMs > at)
}

export type BackupOutcome = 'taken' | 'recent' | 'unchanged' | 'damaged'

/**
 * The daily backup: taken when the newest one is a day old and the database
 * changed since. A database that fails its check is never backed up, so a
 * damaged copy can't push the good ones out.
 */
export function maybeBackup(
  db: Db,
  dataDir: string,
  at: number
): { outcome: BackupOutcome; problem?: string } {
  const newest = listBackups(dataDir)[0]
  if (newest && at - newest.takenAt < BACKUP_EVERY_MS) return { outcome: 'recent' }
  // Since this run's last backup, the connection's own count says; else the files' times
  // (a write-back of older changes can count as a change: one backup too many, never one too few).
  const baseline = changesAtBackup.get(db)
  const changed =
    baseline !== undefined
      ? totalChanges(db) > baseline
      : !newest || fileChangedSince(dataDir, newest.takenAt)
  if (!changed) return { outcome: 'unchanged' }
  const problem = checkDb(db)
  if (problem !== null) return { outcome: 'damaged', problem }
  backupDb(db, dataDir, at)
  return { outcome: 'taken' }
}

/** Set the damaged file aside and bring back the newest good backup, if there is one. */
function recover(dataDir: string, problem: string, at: number): DataRecovery {
  const file = join(dataDir, DB_FILE)
  const damagedFile = join(dataDir, `titan117.damaged-${stamp(at)}.db`)
  renameSync(file, damagedFile)
  // Its write-ahead log goes with it: replayed onto a restored copy it would damage that too.
  for (const suffix of ['-wal', '-shm'])
    if (existsSync(file + suffix)) renameSync(file + suffix, damagedFile + suffix)
  let restoredFrom: DataRecovery['restoredFrom'] = null
  for (const backup of listBackups(dataDir)) {
    if (checkFile(backup.file) !== null) continue
    const partial = `${file}.restoring`
    copyFileSync(backup.file, partial)
    renameSync(partial, file)
    restoredFrom = backup
    break
  }
  const salvaged = restoredFrom ? null : salvage(damagedFile, file)
  return { at, problem, damagedFile, restoredFrom, salvaged }
}

/**
 * No backup to bring back (decisions §85.4): read what is still readable
 * from the damaged file into a new database with the same tables. The
 * damaged file is only read. Null when nothing came back.
 */
function salvage(damagedFile: string, file: string): SalvageReport | null {
  const target = `${file}.salvaging`
  let out: Db | null = null
  try {
    const data = withWal(damagedFile)
    const version = data.length >= 64 ? new DataView(data.buffer, data.byteOffset).getUint32(60) : 0
    for (const suffix of ['', '-wal', '-shm']) rmSync(target + suffix, { force: true })
    out = new DatabaseSync(target)
    migrate(
      out,
      undefined,
      version >= 1 && version <= MIGRATIONS.length ? version : MIGRATIONS.length
    )
    const report = salvageInto(data, out)
    out.close()
    out = null
    if (!report.tables.some((t) => t.rows > 0) || checkFile(target) !== null) {
      rmSync(target, { force: true })
      return null
    }
    renameSync(target, file)
    return report
  } catch {
    try {
      out?.close()
    } catch {
      // Already closed.
    }
    rmSync(target, { force: true })
    return null
  }
}

/**
 * The damaged file's bytes with its write-ahead log written into them, when
 * that still works on a scratch copy (the log holds the newest pages); else
 * the file as it is.
 */
function withWal(damagedFile: string): Uint8Array {
  const raw = readFileSync(damagedFile)
  if (!existsSync(`${damagedFile}-wal`)) return raw
  const scratch = `${damagedFile}.reading`
  try {
    copyFileSync(damagedFile, scratch)
    copyFileSync(`${damagedFile}-wal`, `${scratch}-wal`)
    const db = new DatabaseSync(scratch)
    try {
      db.exec('pragma wal_checkpoint(truncate)')
    } finally {
      db.close()
    }
    return readFileSync(scratch)
  } catch {
    return raw
  } finally {
    for (const suffix of ['', '-wal', '-shm']) rmSync(scratch + suffix, { force: true })
  }
}

export function migrate(db: Db, beforeChange?: () => void, upTo = MIGRATIONS.length): void {
  const current = (db.prepare('pragma user_version').get() as { user_version: number }).user_version
  if (current > 0 && current < upTo) beforeChange?.()
  for (let v = current; v < upTo; v++) {
    db.exec('begin')
    try {
      db.exec(MIGRATIONS[v])
      db.exec(`pragma user_version = ${v + 1}`)
      db.exec('commit')
    } catch (error) {
      db.exec('rollback')
      throw error
    }
  }
}

export function getMeta<T>(db: Db, key: string, fallback: T): T {
  const row = db.prepare('select value from meta where key = ?').get(key) as
    { value: string } | undefined
  if (!row) return fallback
  try {
    return JSON.parse(row.value) as T
  } catch {
    return fallback
  }
}

export function setMeta(db: Db, key: string, value: unknown): void {
  db.prepare(
    'insert into meta (key, value) values (?, ?) on conflict(key) do update set value = excluded.value'
  ).run(key, JSON.stringify(value))
}
