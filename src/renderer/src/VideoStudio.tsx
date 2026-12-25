// The video studio's timeline editor (15.15; decisions §62, §63): a saved
// promo video's scenes as blocks under a live preview. Drag a block to
// reorder, an edge to trim or change its length, select one to change its
// words; every save is a new version the user can go back to. The preview is
// drawn by the same code the engine draws the MP4 with (src/shared/video.ts).
// Space plays, the arrows move, Delete removes, Ctrl Z takes back.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { EngineClient } from './engine'
import {
  AUDIO_RATE,
  FPS,
  MAX_SCENES,
  VIDEO_FORMATS,
  buildJob,
  timeScenes,
  videoPainter,
  type Scene,
  type TimedScene,
  type VideoFormat,
  type VideoPainter,
  type VideoProject
} from '../../shared/video'
import { Icon } from './ui'
import {
  HAND_KINDS,
  KIND_LABEL,
  MAX_ZOOM,
  MIN_ZOOM,
  amend,
  blocksOf,
  clampSeconds,
  clampTime,
  clock,
  commit,
  dropIndex,
  dropMark,
  duplicateScene,
  fitZoom,
  insertScene,
  moveScene,
  newScene,
  patchScene,
  projectProblems,
  redo,
  removeScene,
  resizeScene,
  rulerTicks,
  sceneAt,
  sceneLabel,
  seconds as secondsLabel,
  specOf,
  startHistory,
  totalSeconds,
  trimClipStart,
  undo,
  voiceTexts,
  type History
} from './video-timeline-lib'

interface Version {
  n: number
  by: string
  at: number
  scenes: number
  seconds: number
}

interface Saved {
  id: string
  title: string
  version: number
  project: VideoProject
  versions: Version[]
}

interface Voice {
  /** How long the line takes to say; null where the laptop has no voice. */
  seconds: number | null
  buffer: AudioBuffer | null
}

/** A picture as a data: address or a clip as a blob: address; empty when it can't be read. */
type Assets = Record<string, string>

type Drag =
  | { kind: 'move'; index: number; from: number; dx: number }
  | { kind: 'right' | 'left'; index: number; from: number; base: Scene[]; length: number }

const FORMAT_LABEL: Record<VideoFormat, string> = {
  landscape: 'Landscape',
  portrait: 'Portrait',
  square: 'Square'
}
/** The preview is drawn at half size: the same picture, a quarter of the work. */
const PREVIEW_SCALE = 0.5
const TRACK_PAD = 12

function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

let audioContext: AudioContext | null = null
function audio(): AudioContext {
  audioContext ??= new AudioContext({ sampleRate: AUDIO_RATE })
  return audioContext
}

/** 16-bit mono samples from the engine as a buffer the window can play. */
function voiceBuffer(pcm: string): AudioBuffer | null {
  const bytes = bytesOf(pcm)
  const samples = new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2))
  if (!samples.length) return null
  const buffer = audio().createBuffer(1, samples.length, AUDIO_RATE)
  const channel = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768
  return buffer
}

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)
}

function when(at: number): string {
  return new Date(at).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  })
}

/** The paths a video shows: each scene's picture or clip, and the logo. */
function pathsOf(project: VideoProject): string[] {
  const paths = project.scenes.map((s) =>
    s.kind === 'image' ? s.image.trim() : s.kind === 'clip' ? s.video.trim() : ''
  )
  return [...new Set([...paths, project.look.logo].filter(Boolean))]
}

export function VideoStudio({
  client,
  id,
  onBack,
  onProblem
}: {
  client: EngineClient | null
  /** The saved video's id. */
  id: string
  onBack(): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [saved, setSaved] = useState<Saved | null>(null)
  const [history, setHistory] = useState<History<VideoProject> | null>(null)
  const [format, setFormat] = useState<VideoFormat>('landscape')
  const [selected, setSelected] = useState<number | null>(null)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [zoom, setZoom] = useState<number | null>(null)
  const [width, setWidth] = useState(600)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [draft, setDraft] = useState<Scene[] | null>(null)
  const [voices, setVoices] = useState<Record<string, Voice>>({})
  const [assets, setAssets] = useState<Assets>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<{ text: string; undo?: boolean } | null>(null)
  const [menu, setMenu] = useState<'versions' | 'add' | null>(null)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  /** What draws the preview now, with the timing it was built for. */
  const painterRef = useRef<{
    painter: VideoPainter
    timed: TimedScene[]
    from: HTMLCanvasElement
  }>(null)
  const timeRef = useRef(0)
  const paintSeq = useRef(0)
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** The last change's tag: the same tag again carries the change on (one undo step). */
  const lastTag = useRef<string | null>(null)
  const asked = useRef({ voices: new Set<string>(), assets: new Set<string>() })
  const sources = useRef<AudioBufferSourceNode[]>([])

  // ------------------------------------------------------------ the video
  useEffect(() => {
    let live = true
    client
      ?.send<Saved>('POST', '/v1/marketing/video-get', { id })
      .then((video) => {
        if (!live) return
        setSaved(video)
        setHistory(startHistory(video.project))
        setFormat(video.project.formats[0] ?? 'landscape')
      })
      .catch(onProblem)
    return () => {
      live = false
    }
  }, [client, id, onProblem])

  const project = history?.present ?? null
  const ready = history !== null
  const scenes = draft ?? project?.scenes ?? null
  const shown = useMemo(
    () => (project && scenes ? { ...project, scenes } : null),
    [project, scenes]
  )
  const texts = useMemo(() => (shown ? voiceTexts(shown) : []), [shown])
  const timed = useMemo(
    () =>
      shown
        ? timeScenes(
            shown.scenes,
            texts.map((text) => (text ? (voices[text]?.seconds ?? null) : null))
          )
        : [],
    [shown, texts, voices]
  )
  const total = totalSeconds(timed)
  const problems = useMemo(() => (shown ? projectProblems(shown, timed) : []), [shown, timed])
  const dirty = !!project && !!saved && JSON.stringify(project) !== JSON.stringify(saved.project)
  const scale = zoom ?? fitZoom(total, width - TRACK_PAD * 2)

  /** A change the user can take back. With a tag, a run of the same change is one step. */
  const change = useCallback((next: VideoProject, tag: string | null = null): void => {
    setHistory((h) => {
      if (!h) return h
      const carried = tag !== null && tag === lastTag.current
      lastTag.current = tag
      return carried ? amend(h, next) : commit(h, next)
    })
  }, [])
  const setScenes = useCallback(
    (next: Scene[], tag: string | null = null): void => {
      if (project && next !== project.scenes) change({ ...project, scenes: next }, tag)
    },
    [project, change]
  )

  // ------------------------------------------------------------ voices and pictures
  useEffect(() => {
    const missing = [...new Set(texts.filter((t): t is string => !!t))].filter(
      (t) => !asked.current.voices.has(t)
    )
    if (!missing.length || !client) return
    // Not on every key: the system voice reads the line once the typing stops.
    const timer = setTimeout(() => {
      for (const text of missing) asked.current.voices.add(text)
      client
        .send<{ voices: ({ seconds: number; pcm: string } | null)[] }>(
          'POST',
          '/v1/marketing/video-voices',
          { texts: missing.slice(0, 24) }
        )
        .then((result) =>
          setVoices((known) => {
            const next = { ...known }
            missing.forEach((text, i) => {
              const voice = result.voices[i]
              next[text] = voice
                ? { seconds: voice.seconds, buffer: voiceBuffer(voice.pcm) }
                : { seconds: null, buffer: null }
            })
            return next
          })
        )
        .catch(() => missing.forEach((text) => asked.current.voices.delete(text)))
    }, 600)
    return () => clearTimeout(timer)
  }, [client, texts])

  const paths = useMemo(() => (shown ? pathsOf(shown) : []), [shown])
  useEffect(() => {
    const missing = paths.filter((p) => !asked.current.assets.has(p))
    if (!missing.length || !client) return
    const timer = setTimeout(() => {
      for (const path of missing) {
        asked.current.assets.add(path)
        client
          .send<{ mediaType: string; base64: string }>('POST', '/v1/marketing/video-asset', {
            path
          })
          .then((file) =>
            file.mediaType.startsWith('video/')
              ? URL.createObjectURL(new Blob([bytesOf(file.base64)], { type: file.mediaType }))
              : `data:${file.mediaType};base64,${file.base64}`
          )
          .catch(() => '')
          .then((url) => setAssets((known) => ({ ...known, [path]: url })))
      }
    }, 400)
    return () => clearTimeout(timer)
  }, [client, paths])

  // ------------------------------------------------------------ the preview
  const job = useMemo(() => {
    if (!shown || !shown.scenes.length) return null
    const images = new Map<string, string>()
    const clips = new Map<string, string>()
    for (const scene of shown.scenes) {
      if (scene.kind === 'image') images.set(scene.image, assets[scene.image.trim()] ?? '')
      if (scene.kind === 'clip') clips.set(scene.video, assets[scene.video.trim()] ?? '')
    }
    return {
      timed,
      job: buildJob(
        specOf(shown, format),
        timed,
        { images, clips, logo: assets[shown.look.logo] ?? '', audio: '' },
        PREVIEW_SCALE
      )
    }
  }, [shown, format, timed, assets])

  const paint = useCallback((t: number): void => {
    const current = painterRef.current
    const canvas = canvasRef.current
    if (!current || !canvas) return
    const at = sceneAt(current.timed, t)
    if (at.index < 0) return
    const seq = ++paintSeq.current
    const draw = (): void => {
      if (seq !== paintSeq.current) return
      current.painter.draw(at.index, at.t)
      if (canvas.width !== current.from.width || canvas.height !== current.from.height) {
        canvas.width = current.from.width
        canvas.height = current.from.height
      }
      canvas.getContext('2d')?.drawImage(current.from, 0, 0)
    }
    if (settle.current) clearTimeout(settle.current)
    void current.painter.seek(at.index, at.t).then(() => {
      draw()
      // A clip's frame arrives a moment after it is asked for: draw it again once it has.
      if (current.timed[at.index]?.scene.kind === 'clip') settle.current = setTimeout(draw, 220)
    })
  }, [])

  useEffect(() => {
    if (!job) return
    let live = true
    // Drawn off screen and copied over, so the preview never blinks while pictures load.
    const from = document.createElement('canvas')
    const timer = setTimeout(
      () =>
        void videoPainter(job.job, from)
          .then((painter) => {
            if (!live) return
            painterRef.current = { painter, timed: job.timed, from }
            paint(timeRef.current)
          })
          .catch(() => undefined),
      painterRef.current ? 90 : 0
    )
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [job, paint])

  /** Move the playhead (and the preview with it). */
  const seek = useCallback(
    (t: number): void => {
      const next = clampTime(t, total)
      timeRef.current = next
      setTime(next)
      paint(next)
    },
    [total, paint]
  )

  const stopSound = useCallback((): void => {
    for (const source of sources.current) {
      try {
        source.stop()
      } catch {
        // Already ended.
      }
    }
    sources.current = []
  }, [])

  useEffect(() => {
    if (!playing) return
    const context = audio()
    void context.resume()
    const from = timeRef.current
    const started = performance.now()
    // Each scene's voice where its scene puts it; one that has begun starts partway in.
    timed.forEach((scene, i) => {
      const text = texts[i]
      const buffer = text ? voices[text]?.buffer : null
      if (!scene.voice || !buffer) return
      const offset = from - scene.voice.at
      if (offset >= buffer.duration) return
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(context.destination)
      source.start(context.currentTime + Math.max(0, -offset), Math.max(0, offset))
      sources.current.push(source)
    })
    let frame = 0
    const tick = (): void => {
      const t = from + (performance.now() - started) / 1000
      if (t >= total) {
        timeRef.current = total
        setTime(total)
        paint(total)
        setPlaying(false)
        return
      }
      timeRef.current = t
      setTime(t)
      paint(t)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      stopSound()
    }
    // Playing goes on from where it is; a change to the scenes restarts it from there.
  }, [playing, timed, texts, voices, total, paint, stopSound])

  const toggle = useCallback((): void => {
    if (!playing && timeRef.current >= total - 1 / FPS) seek(0)
    setPlaying((p) => !p)
  }, [playing, total, seek])

  // The timeline's width, for "fit the whole video".
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const observer = new ResizeObserver(() => setWidth(el.clientWidth))
    observer.observe(el)
    return () => observer.disconnect()
  }, [ready])

  // ------------------------------------------------------------ actions
  const select = useCallback(
    (index: number | null): void => {
      setSelected(index)
      const scene = index === null ? null : timed[index]
      if (!scene) return
      // Show the scene with its words in place, unless the playhead is already in it.
      if (timeRef.current < scene.start || timeRef.current >= scene.start + scene.seconds) {
        setPlaying(false)
        seek(scene.start + Math.min(1.5, Math.max(0, scene.seconds - 0.4)))
      }
    },
    [timed, seek]
  )

  const remove = useCallback(
    (index: number): void => {
      if (!project || !project.scenes[index]) return
      const label = sceneLabel(project.scenes[index]) || KIND_LABEL[project.scenes[index].kind]
      setScenes(removeScene(project.scenes, index))
      setSelected(null)
      setNote({ text: `Removed “${label.slice(0, 40)}”.`, undo: true })
    },
    [project, setScenes]
  )

  const goBack = useCallback((): void => {
    lastTag.current = null
    setHistory((h) => (h ? undo(h) : h))
    setSelected(null)
    setNote(null)
  }, [])
  const goForward = useCallback((): void => {
    lastTag.current = null
    setHistory((h) => (h ? redo(h) : h))
    setSelected(null)
  }, [])

  const save = useCallback(async (): Promise<Saved | null> => {
    if (!project || !client) return null
    setBusy('Saving…')
    try {
      const next = await client.send<Saved>('POST', '/v1/marketing/video-save', { id, project })
      setSaved(next)
      // What the engine cleaned (trimmed words, kept lengths) is what is shown.
      setHistory((h) => (h ? amend(h, next.project) : h))
      lastTag.current = null
      setNote({ text: `Saved as version ${next.version}.` })
      return next
    } catch (error) {
      onProblem(error)
      return null
    } finally {
      setBusy(null)
    }
  }, [client, id, project, onProblem])

  async function make(): Promise<void> {
    if (!client || !project) return
    setPlaying(false)
    const current = dirty ? await save() : saved
    if (!current) return
    try {
      for (const shape of current.project.formats) {
        setBusy(`Drawing the ${FORMAT_LABEL[shape].toLowerCase()} video on this laptop…`)
        const file = await client.send<{ name: string; base64: string }>(
          'POST',
          '/v1/marketing/video-make',
          { project: current.project, format: shape }
        )
        await window.titan117.artifacts.save(file.name, file.base64)
      }
      setNote({ text: 'The video is made.' })
    } catch (error) {
      onProblem(error)
    } finally {
      setBusy(null)
    }
  }

  async function openVersion(n: number): Promise<void> {
    setMenu(null)
    if (!client || !project) return
    try {
      const old = await client.send<{ project: VideoProject }>(
        'POST',
        '/v1/marketing/video-version',
        { id, n }
      )
      change(old.project)
      setSelected(null)
      setNote({ text: `This is version ${n}. Save to keep it as the newest.`, undo: true })
    } catch (error) {
      onProblem(error)
    }
  }

  async function leave(): Promise<void> {
    // Nothing is lost by leaving: what changed is kept as a new version.
    if (dirty && !problems.length) await save()
    onBack()
  }

  // ------------------------------------------------------------ the keyboard
  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if (!project) return
      const mod = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      if (mod && key === 's') {
        event.preventDefault()
        if (!problems.length) void save()
        return
      }
      if (isTyping(event.target)) {
        if (event.key === 'Escape') (event.target as HTMLElement).blur()
        return
      }
      if (mod && key === 'z') {
        event.preventDefault()
        if (event.shiftKey) goForward()
        else goBack()
      } else if (mod && key === 'y') {
        event.preventDefault()
        goForward()
      } else if (mod && key === 'd' && selected !== null) {
        event.preventDefault()
        setScenes(duplicateScene(project.scenes, selected))
        setSelected(selected + 1)
      } else if (event.key === ' ') {
        event.preventDefault()
        toggle()
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        const way = event.key === 'ArrowLeft' ? -1 : 1
        if (event.altKey && selected !== null) {
          // Alt and an arrow moves the selected scene earlier or later.
          const to = Math.max(0, Math.min(project.scenes.length - 1, selected + way))
          setScenes(moveScene(project.scenes, selected, to))
          setSelected(to)
        } else {
          setPlaying(false)
          seek(timeRef.current + way * (event.shiftKey ? 1 / FPS : 1))
        }
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault()
        const way = event.key === 'ArrowUp' ? -1 : 1
        const from = selected ?? sceneAt(timed, timeRef.current).index - (way > 0 ? 1 : 0)
        select(Math.max(0, Math.min(project.scenes.length - 1, from + way)))
      } else if (event.key === 'Home') {
        seek(0)
      } else if (event.key === 'End') {
        seek(total)
      } else if ((event.key === 'Delete' || event.key === 'Backspace') && selected !== null) {
        event.preventDefault()
        remove(selected)
      } else if (event.key === 'Escape') {
        setSelected(null)
        setMenu(null)
        // A block that was clicked keeps the keyboard's ring otherwise, and looks selected.
        ;(document.activeElement as HTMLElement | null)?.blur()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [
    project,
    problems,
    selected,
    timed,
    total,
    save,
    goBack,
    goForward,
    toggle,
    seek,
    select,
    remove,
    setScenes
  ])

  // ------------------------------------------------------------ dragging
  function startDrag(event: React.PointerEvent, index: number, kind: Drag['kind']): void {
    if (event.button !== 0 || !project) return
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    lastTag.current = null
    if (kind === 'move') setDrag({ kind, index, from: event.clientX, dx: 0 })
    else
      setDrag({
        kind,
        index,
        from: event.clientX,
        base: project.scenes,
        length: timed[index].seconds
      })
  }

  function moveDrag(event: React.PointerEvent): void {
    if (!drag) return
    const dx = event.clientX - drag.from
    if (drag.kind === 'move') setDrag({ ...drag, dx })
    else if (drag.kind === 'right')
      setDraft(resizeScene(drag.base, drag.index, clampSeconds(drag.length + dx / scale)))
    else setDraft(trimClipStart(drag.base, drag.index, dx / scale))
  }

  function endDrag(): void {
    if (!drag || !project) return
    setDrag(null)
    if (drag.kind !== 'move') {
      if (draft) setScenes(draft)
      setDraft(null)
      setSelected(drag.index)
      return
    }
    if (Math.abs(drag.dx) < 4) {
      select(drag.index)
      return
    }
    const scene = timed[drag.index]
    const to = dropIndex(timed, drag.index, scene.start + scene.seconds / 2 + drag.dx / scale)
    setScenes(moveScene(project.scenes, drag.index, to))
    setSelected(to)
  }

  function scrub(event: React.PointerEvent<HTMLDivElement>): void {
    if (event.button !== 0 && event.type === 'pointerdown') return
    if (event.type === 'pointerdown') event.currentTarget.setPointerCapture(event.pointerId)
    else if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const box = event.currentTarget.getBoundingClientRect()
    setPlaying(false)
    seek((event.clientX - box.left - TRACK_PAD) / scale)
  }

  if (!project || !history || !saved || !scenes || !shown)
    return <div className="vt-screen" aria-busy="true" />

  const scene = selected === null ? null : (scenes[selected] ?? null)
  const blocks = blocksOf(timed, scale)
  const moving = drag?.kind === 'move' && Math.abs(drag.dx) >= 4 ? drag : null
  const movingScene = moving ? timed[moving.index] : null
  const dropAt =
    moving && movingScene
      ? dropMark(
          timed,
          moving.index,
          dropIndex(
            timed,
            moving.index,
            movingScene.start + movingScene.seconds / 2 + moving.dx / scale
          )
        )
      : null
  const edit = (patch: Partial<Scene>, field: string): void => {
    if (selected !== null)
      setScenes(patchScene(project.scenes, selected, patch), `${selected}:${field}`)
  }
  const stretched =
    selected !== null && scene && timed[selected] && timed[selected].seconds > scene.seconds + 0.05
      ? timed[selected].seconds
      : null
  const assetOf = (path: string): string | undefined => assets[path.trim()]
  const noVoice =
    project.voiceover && texts.some((text) => text && voices[text] && voices[text].seconds === null)

  return (
    <div className="vt-screen">
      <header className="vt-head">
        <button className="btn vt-back" onClick={() => void leave()}>
          <Icon name="back" />
          Marketing
        </button>
        <input
          className="vt-title"
          aria-label="The video’s name"
          value={project.title}
          maxLength={80}
          onChange={(e) => change({ ...project, title: e.target.value }, 'title')}
        />
        <span className="vt-state" role="status">
          {busy ?? (dirty ? 'Changes not saved yet' : `Version ${saved.version}`)}
        </span>
        <span className="vt-grow" />
        <button
          className="btn"
          title="Undo (Ctrl Z)"
          disabled={!history.past.length}
          onClick={goBack}
        >
          Undo
        </button>
        <button
          className="btn"
          title="Redo (Ctrl Shift Z)"
          disabled={!history.future.length}
          onClick={goForward}
        >
          Redo
        </button>
        <div className="vt-menu-wrap">
          <button
            className="btn"
            aria-expanded={menu === 'versions'}
            onClick={() => setMenu(menu === 'versions' ? null : 'versions')}
          >
            Versions
            <Icon name="chevron" />
          </button>
          {menu === 'versions' && (
            <div className="vt-menu vt-versions" role="menu">
              <p className="vt-menu-note">Every save is kept. Open one to go back to it.</p>
              {saved.versions.map((v) => (
                <button key={v.n} role="menuitem" onClick={() => void openVersion(v.n)}>
                  <strong>
                    Version {v.n}
                    {v.n === saved.version ? ' · newest' : ''}
                  </strong>
                  <span>
                    {when(v.at)} · {v.by === 'you' ? 'you' : v.by.split(',')[0]} · {v.scenes}{' '}
                    {v.scenes === 1 ? 'scene' : 'scenes'}, {secondsLabel(v.seconds)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          className="btn"
          disabled={!dirty || !!busy || !!problems.length}
          onClick={() => void save()}
        >
          Save
        </button>
        <button
          className="btn btn-primary"
          disabled={!!busy || !!problems.length}
          onClick={() => void make()}
        >
          Make the video
        </button>
      </header>

      {problems.length > 0 && (
        <p className="vt-problem" role="alert">
          {problems[0]}
          {problems.length > 1 ? ` (and ${problems.length - 1} more)` : ''}
        </p>
      )}

      <div className="vt-stage">
        <section className="vt-preview" aria-label="Preview">
          <div className="vt-canvas-box">
            <canvas
              ref={canvasRef}
              className={`vt-canvas vt-${format}`}
              width={VIDEO_FORMATS[format].width * PREVIEW_SCALE}
              height={VIDEO_FORMATS[format].height * PREVIEW_SCALE}
              onClick={toggle}
            />
          </div>
          <div className="vt-transport">
            <button
              className="vt-play"
              aria-label={playing ? 'Pause (Space)' : 'Play (Space)'}
              title={playing ? 'Pause (Space)' : 'Play (Space)'}
              onClick={toggle}
            >
              <Icon name={playing ? 'pause' : 'play'} />
            </button>
            <span className="vt-clock">
              {clock(time)} <span className="faint">/ {clock(total)}</span>
            </span>
            <span className="vt-grow" />
            <div className="vt-seg" role="group" aria-label="The shape shown">
              {(Object.keys(VIDEO_FORMATS) as VideoFormat[]).map((f) => (
                <button
                  key={f}
                  className={`seg${f === format ? ' on' : ''}`}
                  aria-pressed={f === format}
                  onClick={() => setFormat(f)}
                >
                  {FORMAT_LABEL[f]}
                </button>
              ))}
            </div>
          </div>
        </section>

        <aside className="vt-inspect" aria-label={scene ? 'The selected scene' : 'The video'}>
          {scene && selected !== null ? (
            <>
              <div className="vt-inspect-head">
                <span className={`vt-dot vt-kind-${scene.kind}`} />
                <strong>
                  {KIND_LABEL[scene.kind]} · scene {selected + 1}
                </strong>
                <span className="vt-grow" />
                <button
                  className="icon-btn"
                  aria-label="Copy this scene (Ctrl D)"
                  title="Copy this scene (Ctrl D)"
                  disabled={scenes.length >= MAX_SCENES}
                  onClick={() => {
                    setScenes(duplicateScene(project.scenes, selected))
                    setSelected(selected + 1)
                  }}
                >
                  <Icon name="copy" />
                </button>
                <button
                  className="icon-btn"
                  aria-label="Remove this scene (Delete)"
                  title="Remove this scene (Delete)"
                  onClick={() => remove(selected)}
                >
                  <Icon name="x" />
                </button>
              </div>
              {scene.kind === 'image' && (
                <>
                  <label className="vt-field">
                    <span>Picture (a PNG, JPEG or WebP in your folders)</span>
                    <input
                      className="mono"
                      value={scene.image}
                      maxLength={500}
                      placeholder="marketing/site/home.png"
                      onChange={(e) => edit({ image: e.target.value }, 'image')}
                    />
                  </label>
                  {assetOf(scene.image) === '' && (
                    <p className="vt-warn">
                      This picture can’t be read from the folders Titan117 may use.
                    </p>
                  )}
                  <div className="vt-field">
                    <span>Shown in</span>
                    <div className="vt-seg" role="group" aria-label="The picture’s frame">
                      {(['browser', 'phone', 'none'] as const).map((f) => (
                        <button
                          key={f}
                          className={`seg${scene.frame === f ? ' on' : ''}`}
                          aria-pressed={scene.frame === f}
                          onClick={() => edit({ frame: f }, 'frame')}
                        >
                          {f === 'browser' ? 'Browser' : f === 'phone' ? 'Phone' : 'None'}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
              {scene.kind === 'clip' && (
                <>
                  <label className="vt-field">
                    <span>Clip (an MP4 or WebM in your folders)</span>
                    <input
                      className="mono"
                      value={scene.video}
                      maxLength={500}
                      placeholder="videos/clips/intro.mp4"
                      onChange={(e) => edit({ video: e.target.value }, 'video')}
                    />
                  </label>
                  {assetOf(scene.video) === '' && (
                    <p className="vt-warn">
                      This clip can’t be read from the folders Titan117 may use.
                    </p>
                  )}
                  <label className="vt-field vt-short">
                    <span>Starts in the clip at (seconds)</span>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={scene.from}
                      onChange={(e) =>
                        edit({ from: Math.max(0, Number(e.target.value) || 0) }, 'from')
                      }
                    />
                  </label>
                </>
              )}
              {scene.kind === 'page' && (
                <p className="vt-hint">
                  The Video maker wrote this scene for its own content. It is drawn when the video
                  is made; ask the Video maker in a chat to change how it looks.
                </p>
              )}
              {scene.kind !== 'quote' && (
                <label className="vt-field">
                  <span>{scene.kind === 'page' ? 'Name' : 'Heading'}</span>
                  <input
                    value={scene.heading}
                    maxLength={scene.kind === 'title' || scene.kind === 'outro' ? 90 : 80}
                    onChange={(e) => edit({ heading: e.target.value }, 'heading')}
                  />
                </label>
              )}
              {scene.kind === 'page' ? null : scene.kind === 'points' ? (
                <label className="vt-field">
                  <span>Points, one per line (up to five)</span>
                  <textarea
                    rows={5}
                    value={scene.points.join('\n')}
                    onChange={(e) =>
                      edit(
                        {
                          points: e.target.value
                            .split('\n')
                            .slice(0, 5)
                            .map((p) => p.slice(0, 110))
                        },
                        'points'
                      )
                    }
                  />
                </label>
              ) : (
                <label className="vt-field">
                  <span>{scene.kind === 'quote' ? 'The quote' : 'Text'}</span>
                  <textarea
                    rows={3}
                    value={scene.text}
                    maxLength={scene.kind === 'quote' ? 260 : scene.kind === 'title' ? 200 : 160}
                    onChange={(e) => edit({ text: e.target.value }, 'text')}
                  />
                </label>
              )}
              {scene.kind === 'quote' && (
                <label className="vt-field">
                  <span>Who said it</span>
                  <input
                    value={scene.by}
                    maxLength={80}
                    onChange={(e) => edit({ by: e.target.value }, 'by')}
                  />
                </label>
              )}
              {scene.kind === 'outro' && (
                <label className="vt-field">
                  <span>The address shown on the button</span>
                  <input
                    value={scene.url}
                    maxLength={120}
                    placeholder="your-site.com"
                    onChange={(e) => edit({ url: e.target.value }, 'url')}
                  />
                </label>
              )}
              <label className="vt-field">
                <span>Said aloud (and shown as captions)</span>
                <textarea
                  rows={3}
                  value={scene.say}
                  maxLength={600}
                  placeholder={project.voiceover ? '' : 'Turn the voiceover on to hear this'}
                  onChange={(e) => edit({ say: e.target.value }, 'say')}
                />
              </label>
              <label className="vt-field vt-short">
                <span>Length (seconds)</span>
                <input
                  type="number"
                  min={2}
                  max={30}
                  step={0.5}
                  value={scene.seconds}
                  onChange={(e) =>
                    edit({ seconds: clampSeconds(Number(e.target.value)) }, 'seconds')
                  }
                />
              </label>
              {stretched !== null && (
                <p className="vt-hint">
                  It lasts {secondsLabel(stretched)}: its voice needs that long. Shorten what is
                  said to make it shorter.
                </p>
              )}
            </>
          ) : (
            <>
              <div className="vt-inspect-head">
                <strong>The video</strong>
              </div>
              <div className="vt-field">
                <span>Made in these shapes</span>
                {(Object.keys(VIDEO_FORMATS) as VideoFormat[]).map((f) => (
                  <label key={f} className="vt-check">
                    <input
                      type="checkbox"
                      checked={project.formats.includes(f)}
                      disabled={project.formats.length === 1 && project.formats.includes(f)}
                      onChange={(e) =>
                        change({
                          ...project,
                          formats: (Object.keys(VIDEO_FORMATS) as VideoFormat[]).filter((x) =>
                            x === f ? e.target.checked : project.formats.includes(x)
                          )
                        })
                      }
                    />
                    <span>
                      {FORMAT_LABEL[f]} <span className="faint">{VIDEO_FORMATS[f].label}</span>
                    </span>
                  </label>
                ))}
              </div>
              <label className="vt-check">
                <input
                  type="checkbox"
                  checked={project.voiceover}
                  onChange={(e) => change({ ...project, voiceover: e.target.checked })}
                />
                <span>
                  Voiceover <span className="faint">read by this laptop’s own voice</span>
                </span>
              </label>
              <label className="vt-check">
                <input
                  type="checkbox"
                  checked={project.captions}
                  onChange={(e) => change({ ...project, captions: e.target.checked })}
                />
                <span>
                  Captions <span className="faint">what is said, for watching without sound</span>
                </span>
              </label>
              {noVoice && <p className="vt-warn">This laptop has no voice for a voiceover.</p>}
              <p className="vt-hint">
                Select a scene to change its words. Drag a scene to move it, or its right edge to
                make it longer or shorter. Space plays; the arrows move; Delete removes; Ctrl Z
                takes it back.
              </p>
            </>
          )}
        </aside>
      </div>

      <section className="vt-timeline" aria-label="Timeline">
        <div className="vt-tools">
          <div className="vt-menu-wrap">
            <button
              className="btn"
              disabled={scenes.length >= MAX_SCENES}
              aria-expanded={menu === 'add'}
              onClick={() => setMenu(menu === 'add' ? null : 'add')}
            >
              <Icon name="plus" />
              Add a scene
            </button>
            {menu === 'add' && (
              <div className="vt-menu vt-menu-up" role="menu">
                {HAND_KINDS.map((kind) => (
                  <button
                    key={kind}
                    role="menuitem"
                    onClick={() => {
                      const at = selected === null ? scenes.length : selected + 1
                      setScenes(insertScene(project.scenes, at, newScene(kind)))
                      setSelected(at)
                      setMenu(null)
                    }}
                  >
                    <span className={`vt-dot vt-kind-${kind}`} />
                    {KIND_LABEL[kind]}
                  </button>
                ))}
              </div>
            )}
          </div>
          <span className="vt-count">
            {scenes.length} {scenes.length === 1 ? 'scene' : 'scenes'} · {clock(total)}
          </span>
          <span className="vt-grow" />
          {note && (
            <span className="vt-note" role="status">
              {note.text}
              {note.undo && (
                <button className="link" onClick={goBack}>
                  Undo
                </button>
              )}
            </span>
          )}
          <button
            className="icon-btn"
            aria-label="Zoom out"
            title="Zoom out"
            onClick={() => setZoom(Math.max(MIN_ZOOM, scale / 1.4))}
          >
            −
          </button>
          <button className="btn vt-fit" disabled={zoom === null} onClick={() => setZoom(null)}>
            Fit
          </button>
          <button
            className="icon-btn"
            aria-label="Zoom in"
            title="Zoom in"
            onClick={() => setZoom(Math.min(MAX_ZOOM, scale * 1.4))}
          >
            +
          </button>
        </div>
        <div className="vt-scroll" ref={scrollRef}>
          <div className="vt-lanes" style={{ width: total * scale + TRACK_PAD * 2 }}>
            <div
              className="vt-ruler"
              onPointerDown={scrub}
              onPointerMove={scrub}
              role="slider"
              aria-label="Playhead"
              aria-valuemin={0}
              aria-valuemax={Math.round(total)}
              aria-valuenow={Math.round(time)}
              aria-valuetext={clock(time)}
              tabIndex={-1}
            >
              {rulerTicks(total, scale).map((tick) => (
                <span key={tick.t} className="vt-tick" style={{ left: TRACK_PAD + tick.t * scale }}>
                  {tick.label}
                </span>
              ))}
            </div>
            <div className="vt-lane vt-lane-scenes" onPointerDown={() => setSelected(null)}>
              {blocks.map((block) => {
                const s = scenes[block.index]
                const isMoving = moving?.index === block.index
                const picture = s.kind === 'image' ? assetOf(s.image) : undefined
                return (
                  <div
                    key={block.index}
                    className={`vt-block vt-kind-${s.kind}${block.index === selected ? ' sel' : ''}${isMoving ? ' moving' : ''}`}
                    style={{
                      left: TRACK_PAD + block.x,
                      width: Math.max(8, block.width - 2),
                      transform: isMoving ? `translateX(${moving.dx}px)` : undefined
                    }}
                    role="button"
                    tabIndex={0}
                    aria-pressed={block.index === selected}
                    aria-label={`Scene ${block.index + 1}, ${KIND_LABEL[s.kind]}: ${sceneLabel(s)}, ${secondsLabel(timed[block.index].seconds)}`}
                    onPointerDown={(e) => startDrag(e, block.index, 'move')}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') select(block.index)
                    }}
                  >
                    {s.kind === 'clip' && (
                      <span
                        className="vt-edge vt-edge-left"
                        title="Drag to trim the clip’s start"
                        onPointerDown={(e) => startDrag(e, block.index, 'left')}
                        onPointerMove={moveDrag}
                        onPointerUp={endDrag}
                        onPointerCancel={endDrag}
                      />
                    )}
                    {picture && <img className="vt-thumb" src={picture} alt="" draggable={false} />}
                    <span className="vt-block-text">
                      <span className="vt-block-kind">
                        <span className={`vt-dot vt-kind-${s.kind}`} />
                        {KIND_LABEL[s.kind]} · {secondsLabel(timed[block.index].seconds)}
                      </span>
                      <span className="vt-block-label">{sceneLabel(s) || 'No words yet'}</span>
                    </span>
                    <span
                      className="vt-edge vt-edge-right"
                      title="Drag to make it longer or shorter"
                      onPointerDown={(e) => startDrag(e, block.index, 'right')}
                      onPointerMove={moveDrag}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                    />
                  </div>
                )
              })}
              {dropAt !== null && (
                <span className="vt-drop" style={{ left: TRACK_PAD + dropAt * scale - 1 }} />
              )}
            </div>
            <div className="vt-lane vt-lane-voice" aria-label="Voiceover">
              {timed.map((t, i) =>
                scenes[i].say.trim() ? (
                  <button
                    key={i}
                    className={`vt-voice${project.voiceover ? '' : ' off'}${i === selected ? ' sel' : ''}`}
                    style={{
                      left: TRACK_PAD + (t.voice ? t.voice.at : t.start) * scale,
                      width: Math.max(8, (t.voice ? t.voice.seconds : t.seconds) * scale - 2)
                    }}
                    title={scenes[i].say}
                    onClick={() => select(i)}
                  >
                    <Icon name="speaker" />
                    <span>{scenes[i].say}</span>
                  </button>
                ) : null
              )}
              {!scenes.some((s) => s.say.trim()) && (
                <span className="vt-lane-empty">
                  Voiceover: select a scene and write what is said aloud.
                </span>
              )}
            </div>
            <span className="vt-playhead" style={{ left: TRACK_PAD + time * scale }} />
          </div>
        </div>
      </section>
    </div>
  )
}
