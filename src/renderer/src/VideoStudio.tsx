// The video studio's timeline editor (15.15; decisions §62, §63): a saved
// promo video's scenes as blocks under a live preview. Drag a block to
// reorder, an edge to trim or change its length, select one to change its
// words; every save is a new version the user can go back to. The preview is
// drawn by the same code the engine draws the MP4 with (src/shared/video.ts).
// Space plays, the arrows move, Delete removes, Ctrl Z takes back.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { EngineClient } from './engine'
import {
  MUSIC_ALONE,
  MUSIC_BEDS,
  MUSIC_BED_IDS,
  MUSIC_UNDER_VOICE,
  beatOfMusic,
  musicOf,
  type Beat
} from '../../shared/music'
import { MUSIC_MOODS, MUSIC_MOOD_IDS, shelfCredit, type ShelfTrack } from '../../shared/music-moods'
import {
  FPS_CHOICES,
  GIF_LIMITS,
  VIDEO_SIZES,
  fpsOf,
  sizeOf,
  type VideoSize,
  AUDIO_RATE,
  FPS,
  CAPTION_STYLES,
  CAPTION_STYLE_LIST,
  LAPTOP_VOICE,
  LOOK_STYLES,
  MAX_FOCUS,
  TEXT_COLOURS,
  TEXT_COLOUR_IDS,
  TYPE_PAIRS,
  TYPE_PAIR_IDS,
  textColourOf,
  typePairOf,
  pageHtmlProblem,
  MAX_SCENES,
  TRANSITIONS,
  TRANSITION_LIST,
  VIDEO_FORMATS,
  CLIP_SOUNDS,
  clipSoundOf,
  footageOf,
  scenesIn,
  uprightPicture,
  takesTwin,
  entranceIn,
  chosenEnter,
  chosenLeave,
  setSceneEnter,
  setSceneLeave,
  scenesForTransition,
  ENTRANCES,
  ENTRANCE_NAMES,
  type Entrance,
  type TransitionStyle,
  type ClipSound,
  VIDEO_STYLES,
  VOICES,
  buildJob,
  captionStyleOf,
  styleOf,
  transitionOf,
  timeScenes,
  videoPainter,
  voiceCost,
  voiceOf,
  type FocusStop,
  type Scene,
  type TextBox,
  type TimedScene,
  type VideoFix,
  type VideoFormat,
  type VideoPainter,
  type VideoProject,
  type WordTime
} from '../../shared/video'
import { Icon } from './ui'
import { FixCompare } from './VideoFix'
import { engineShot } from './video-shot'
import {
  applyFix,
  dragPart,
  editOf,
  momentLabel,
  pictureRect,
  setEdit,
  targetOf,
  textAt,
  type EditTarget,
  type Part
} from './video-fix-lib'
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
  splitClip,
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
  /** When each word is said, for captions that follow the voice. */
  words?: WordTime[] | null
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
/** The preview is drawn at full size, as pictures from the boxed browser (decisions §118). */
const PREVIEW_SCALE = 1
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

/** The paths a video shows: each scene's picture or clip, and the logo; `more` are scenes offered to it. */
const CLIP_SOUND_LABELS: Record<ClipSound, string> = {
  keep: 'Kept',
  quiet: 'Quiet, under the voice',
  off: 'Off'
}

function pathsOf(project: VideoProject, more: Scene[] = []): string[] {
  const paths = [...project.scenes, ...more].flatMap((s) =>
    s.kind === 'image'
      ? [s.image.trim(), s.upright?.image.trim() ?? '']
      : [footageOf(s)?.video.trim() ?? '']
  )
  return [...new Set([...paths, project.look.logo].filter(Boolean))]
}

export function VideoStudio({
  client,
  id,
  changed,
  onBack,
  onAsk,
  onOpenTask,
  onProblem
}: {
  client: EngineClient | null
  /** The saved video's id. */
  id: string
  /** Counts up when the engine says marketing changed (an agent handed a scene back). */
  changed: number
  onBack(): void
  /** Start a chat with an agent without leaving the editor; gives the chat's id, or null. */
  onAsk(agent: string, words: string): Promise<string | null>
  onOpenTask(task: string): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [saved, setSaved] = useState<Saved | null>(null)
  const [history, setHistory] = useState<History<VideoProject> | null>(null)
  const [format, setFormat] = useState<VideoFormat>('landscape')
  const [selected, setSelectedRaw] = useState<number | null>(null)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [zoom, setZoom] = useState<number | null>(null)
  const [width, setWidth] = useState(600)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [draft, setDraft] = useState<Scene[] | null>(null)
  const [voices, setVoices] = useState<Record<string, Voice>>({})
  const [assets, setAssets] = useState<Assets>({})
  const [busy, setBusy] = useState<string | null>(null)
  // Who will read the video when it is made (decisions §112.3), and the voice being heard.
  const [reader, setReader] = useState<{ voice: string; natural: boolean } | null>(null)
  const [hearing, setHearing] = useState<string | null>(null)
  /** The video's music as the engine made or read it: its sound, its beat and what it is. */
  const [music, setMusic] = useState<{
    key: string
    buffer: AudioBuffer | null
    beat: Beat | null
    label: string
    failed?: string
  } | null>(null)
  /** What music this laptop has beyond the four beds (decisions §117.9): instruments for the moods, and the shelf. */
  const [shelf, setShelf] = useState<{
    font: boolean
    tracks: (ShelfTrack & { here: boolean })[]
  } | null>(null)
  const [voiceSaid, setVoiceSaid] = useState('')
  const [note, setNote] = useState<{ text: string; undo?: boolean } | null>(null)
  const [menu, setMenu] = useState<'versions' | 'add' | 'files' | null>(null)
  // Fix this scene (decisions §111.6): what the user points at, and what comes back.
  const [fixes, setFixes] = useState<VideoFix[]>([])
  const [fixWords, setFixWords] = useState('')
  const [part, setPart] = useState<Part | null>(null)
  const [range, setRange] = useState<[number, number] | null>(null)
  const [asking, setAsking] = useState(false)
  const [marking, setMarking] = useState<{
    mode: 'part' | 'move'
    from: { x: number; y: number }
    to: { x: number; y: number }
  } | null>(null)
  /** The text a designed scene shows at the moment on screen, and the piece picked for a hand edit. */
  const [seen, setSeen] = useState<{ index: number; boxes: TextBox[] } | null>(null)
  const [picked, setPicked] = useState<EditTarget | null>(null)
  const [pageProblem, setPageProblem] = useState<string | null>(null)
  /** Picture or Code of a designed scene (decisions §118). */
  const [sceneView, setSceneView] = useState<'picture' | 'code'>('picture')
  const [codeDraft, setCodeDraft] = useState('')
  const [codeProblem, setCodeProblem] = useState<string | null>(null)
  const [codeChecking, setCodeChecking] = useState(false)
  const [codeSel, setCodeSel] = useState<{ start: number; end: number } | null>(null)
  const [boxSize, setBoxSize] = useState({ width: 0, height: 0 })
  const boxRef = useRef<HTMLDivElement | null>(null)
  /** Select a scene. What was pointed at belongs to the scene it was pointed at in. */
  const setSelected = useCallback((index: number | null): void => {
    setSelectedRaw((was) => {
      if (was !== index) {
        setPart(null)
        setRange(null)
        setPicked(null)
        setSceneView('picture')
        setCodeDraft('')
        setCodeProblem(null)
      }
      return index
    })
  }, [])
  const playingRef = useRef(false)
  const selectedRef = useRef<number | null>(null)
  useEffect(() => {
    playingRef.current = playing
    selectedRef.current = selected
  }, [playing, selected])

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
  // The music's beat (decisions §114): a bed's is known at once, a file's when the engine has heard it.
  const musicChoice = project?.look.music
  const musicStyle = project?.look.style
  const musicKey = `${musicChoice ?? ''}|${musicStyle ?? ''}`
  const beat = useMemo<Beat | null>(
    () =>
      beatOfMusic(musicChoice, musicStyle) ?? (music && music.key === musicKey ? music.beat : null),
    [musicChoice, musicStyle, music, musicKey]
  )
  const timed = useMemo(
    () =>
      shown
        ? timeScenes(
            shown.scenes,
            texts.map((text) => (text ? (voices[text]?.seconds ?? null) : null)),
            texts.map((text) => (text ? (voices[text]?.words ?? null) : null)),
            beat,
            shown.look.fit
          )
        : [],
    [shown, texts, voices, beat]
  )
  const total = totalSeconds(timed)
  useEffect(() => {
    if (!client) return
    let stale = false
    client
      .send<{ font: boolean; tracks: (ShelfTrack & { here: boolean })[] }>(
        'POST',
        '/v1/marketing/video-music-shelf',
        {}
      )
      .then((got) => !stale && setShelf(got))
      .catch(() => !stale && setShelf(null))
    return () => {
      stale = true
    }
  }, [client])
  // Asked for in steps of twenty seconds, so a scene made longer doesn't fetch it again.
  const musicSeconds = Math.ceil((total + 8) / 20) * 20
  useEffect(() => {
    // With no music asked for, what was fetched before is simply not used: its key no longer matches.
    if (!client || musicOf(musicChoice, musicStyle).kind === 'none') return
    let stale = false
    client
      .send<{
        music: { pcm: string; beat: Beat | null; label: string } | null
      }>('POST', '/v1/marketing/video-music', {
        look: { music: musicChoice, style: musicStyle },
        seconds: musicSeconds
      })
      .then(({ music: got }) => {
        if (stale) return
        setMusic({
          key: musicKey,
          buffer: got ? voiceBuffer(got.pcm) : null,
          beat: got?.beat ?? null,
          label: got?.label ?? ''
        })
      })
      .catch((error: Error) => {
        if (!stale)
          setMusic({ key: musicKey, buffer: null, beat: null, label: '', failed: error.message })
      })
    return () => {
      stale = true
    }
  }, [client, musicChoice, musicStyle, musicKey, musicSeconds])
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

  // ------------------------------------------------------------ who reads it
  const lookVoice = project?.look.voice
  const lookStyle = project?.look.style
  useEffect(() => {
    if (!client || !project?.voiceover) return
    let stale = false
    client
      .send<{ voice: string; natural: boolean }>('POST', '/v1/marketing/video-voice-now', {
        look: { voice: lookVoice, style: lookStyle }
      })
      .then((now) => !stale && setReader(now))
      .catch(() => !stale && setReader(null))
    return () => {
      stale = true
    }
  }, [client, project?.voiceover, lookVoice, lookStyle])

  /** One short line in the voice that will read the video: the user's own click. */
  const hear = useCallback(
    (voice: string): void => {
      if (!client || hearing) return
      setHearing(voice)
      setVoiceSaid('')
      client
        .send<{ pcm: string; voice: string; note: string }>(
          'POST',
          '/v1/marketing/video-voice-sample',
          { voice }
        )
        .then((sample) => {
          const buffer = voiceBuffer(sample.pcm)
          if (buffer) {
            const source = audio().createBufferSource()
            source.buffer = buffer
            source.connect(audio().destination)
            source.start()
          }
          setVoiceSaid(sample.note)
        })
        .catch((error: Error) => setVoiceSaid(error.message))
        .finally(() => setHearing(null))
    },
    [client, hearing]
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
        .send<{ voices: ({ seconds: number; pcm: string; words?: WordTime[] } | null)[] }>(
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
                ? {
                    seconds: voice.seconds,
                    buffer: voiceBuffer(voice.pcm),
                    words: voice.words?.length ? voice.words : null
                  }
                : { seconds: null, buffer: null }
            })
            return next
          })
        )
        .catch(() => missing.forEach((text) => asked.current.voices.delete(text)))
    }, 600)
    return () => clearTimeout(timer)
  }, [client, texts])

  const offered = useMemo(
    () => fixes.flatMap((f) => (f.proposal ? [f.before, f.proposal] : [])),
    [fixes]
  )
  const paths = useMemo(() => (shown ? pathsOf(shown, offered) : []), [shown, offered])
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
    for (const scene of scenesIn(shown.scenes, format)) {
      if (scene.kind === 'image') images.set(scene.image, assets[scene.image.trim()] ?? '')
      const footage = footageOf(scene)
      if (footage) clips.set(footage.video, assets[footage.video.trim()] ?? '')
    }
    return {
      timed,
      scenes: shown.scenes,
      look: shown.look,
      format,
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
      const moving = current.timed[at.index]?.scene
      if (moving && footageOf(moving)) settle.current = setTimeout(draw, 220)
    })
  }, [])

  useEffect(() => {
    if (!job) return
    let live = true
    // Drawn off screen and copied over, so the preview never blinks while pictures load.
    const from = document.createElement('canvas')
    const timer = setTimeout(
      () =>
        void videoPainter(
          job.job,
          from,
          // A designed scene's frames come from the engine's boxed browser, as pictures.
          client
            ? engineShot({
                client,
                format: job.format,
                look: job.look,
                scenes: job.scenes,
                seconds: job.timed.map((s) => s.seconds),
                scale: PREVIEW_SCALE,
                wantText: () => !playingRef.current && selectedRef.current !== null,
                onText: (index, _t, boxes) => live && setSeen({ index, boxes }),
                onProblem: (problem) => live && setPageProblem(problem),
                repaint: () => live && paint(timeRef.current)
              })
            : undefined
        )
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
  }, [job, paint, client])

  // Selecting a scene, or pausing, asks for the scene's text with its picture.
  useEffect(() => {
    if (!playing) paint(timeRef.current)
  }, [selected, playing, paint])

  // The preview's room, for laying marks over the picture.
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const observer = new ResizeObserver(() =>
      setBoxSize({ width: el.clientWidth, height: el.clientHeight })
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [ready])

  // What is being fixed, and what has come back: asked again whenever marketing changes.
  useEffect(() => {
    let live = true
    client
      ?.send<{ fixes: VideoFix[] }>('POST', '/v1/marketing/video-fixes', { id })
      .then((result) => live && setFixes(result.fixes))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [client, id, changed])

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
    // The music under it, as loud as the video will have it.
    if (music?.buffer && music.key === musicKey && from < music.buffer.duration) {
      const source = context.createBufferSource()
      const gain = context.createGain()
      const spoken = timed.some((scene, i) => scene.voice && texts[i] && voices[texts[i]!]?.buffer)
      gain.gain.value = spoken ? MUSIC_UNDER_VOICE : MUSIC_ALONE
      source.buffer = music.buffer
      source.connect(gain)
      gain.connect(context.destination)
      source.start(context.currentTime, from)
      sources.current.push(source)
    }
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

  /** Make the video, or another file of it: a GIF, or its designed scenes with no ground. */
  async function make(kind: 'mp4' | 'gif' | 'overlay' = 'mp4'): Promise<void> {
    setMenu(null)
    if (!client || !project) return
    setPlaying(false)
    const current = dirty ? await save() : saved
    if (!current) return
    const what = kind === 'gif' ? 'GIF' : kind === 'overlay' ? 'pictures with no ground' : 'video'
    try {
      const said: string[] = []
      let captions = false
      for (const shape of current.project.formats) {
        setBusy(`Drawing the ${FORMAT_LABEL[shape].toLowerCase()} ${what} on this laptop…`)
        const file = await client.send<{
          name: string
          base64: string
          note: string
          more: { name: string; base64: string }[]
        }>('POST', '/v1/marketing/video-make', { project: current.project, format: shape, kind })
        // The caption files go beside the MP4, under the name chosen in the dialog.
        const beside = file.more.flatMap((m) => {
          const ext = /\.(vtt|srt)$/.exec(m.name)?.[1] as 'vtt' | 'srt' | undefined
          return ext ? [{ ext, base64: m.base64 }] : []
        })
        const path = await window.titan117.artifacts.save(file.name, file.base64, beside)
        if (path && beside.length) captions = true
        if (file.note && !said.includes(file.note)) said.push(file.note)
      }
      setNote({
        text: [
          kind === 'gif'
            ? 'The GIF is made.'
            : kind === 'overlay'
              ? 'The pictures are made, in one ZIP file.'
              : 'The video is made.',
          captions ? 'Its captions were saved beside it as .vtt and .srt files.' : '',
          ...said
        ]
          .filter(Boolean)
          .join(' ')
      })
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

  async function setFix(fix: VideoFix, patch: { status?: string; task?: string }): Promise<void> {
    if (!client) return
    await client
      .send('POST', '/v1/marketing/video-fix-set', { fix: fix.id, ...patch })
      .catch(onProblem)
    setFixes((known) => (patch.status ? known.filter((f) => f.id !== fix.id) : known))
  }

  /** Hand the scene, the moment, the marked part and the user's words to the Video maker. */
  async function askFix(): Promise<void> {
    if (!client || !project || selected === null || !timed[selected]) return
    const said =
      fixWords.trim() ||
      (sceneView === 'code' && codeSel
        ? 'Rewrite only the selected code.'
        : picked
          ? 'Rewrite only the element I picked.'
          : part
            ? 'Rewrite only the part of the frame I marked.'
            : '')
    if (!said) return
    if (sceneView === 'code' && scene?.kind === 'page' && codeDraft !== scene.html) {
      setCodeProblem('Apply your code first, then rewrite a selection.')
      return
    }
    setAsking(true)
    setPlaying(false)
    try {
      const length = timed[selected].seconds
      const at = Math.min(length, Math.max(0, timeRef.current - timed[selected].start))
      const { fix, request } = await client.send<{ fix: VideoFix; request: string }>(
        'POST',
        '/v1/marketing/video-fix-open',
        {
          id,
          project,
          scene: selected,
          at,
          range,
          box: part,
          words: said,
          format,
          code:
            sceneView === 'code' && codeSel && codeSel.end > codeSel.start
              ? { start: codeSel.start, end: codeSel.end }
              : null,
          element: picked ? { tag: picked.tag, words: picked.was } : null
        }
      )
      const task = await onAsk('Video maker', request)
      if (!task) {
        await client.send('POST', '/v1/marketing/video-fix-set', { fix: fix.id, status: 'dropped' })
        return
      }
      await client.send('POST', '/v1/marketing/video-fix-set', { fix: fix.id, task })
      setFixes((known) => [{ ...fix, task }, ...known])
      setFixWords('')
      setPart(null)
      setRange(null)
      setNote({
        text: 'The Video maker is on it. You can keep working; its version will show here.'
      })
    } catch (error) {
      onProblem(error)
    } finally {
      setAsking(false)
    }
  }

  function keepFix(fix: VideoFix): void {
    if (!project) return
    const applied = applyFix(project.scenes, fix)
    if (!applied) return
    lastTag.current = null
    setScenes(applied.scenes)
    setSelected(applied.index)
    void setFix(fix, { status: 'kept' })
    setNote({ text: `Scene ${applied.index + 1} is the changed one now.`, undo: true })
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
  /** Apply the Code view: sandbox checks, then the scene check (decisions §118). */
  async function applyCode(): Promise<void> {
    if (!scene || scene.kind !== 'page' || selected === null) return
    const problem = pageHtmlProblem(codeDraft)
    if (problem) {
      setCodeProblem(problem)
      return
    }
    setCodeProblem(null)
    if (!client || !project) {
      edit({ html: codeDraft }, 'html')
      return
    }
    setCodeChecking(true)
    try {
      const check = await client.send<{ ok: boolean; findings: { message: string }[] }>(
        'POST',
        '/v1/marketing/video-page-check',
        {
          html: codeDraft,
          images: scene.images,
          seconds: scene.seconds,
          format,
          look: project.look
        }
      )
      if (!check.ok) {
        setCodeProblem(
          check.findings.map((f) => f.message).join(' ') || 'This scene did not pass the check.'
        )
        return
      }
      edit({ html: codeDraft }, 'html')
      setSceneView('picture')
    } catch (error) {
      onProblem(error)
    } finally {
      setCodeChecking(false)
    }
  }
  const stretched =
    selected !== null && scene && timed[selected] && timed[selected].seconds > scene.seconds + 0.05
      ? timed[selected].seconds
      : null
  const assetOf = (path: string): string | undefined => assets[path.trim()]
  /**
   * A file of the user's own (decisions §117.5): chosen in the system's dialog, which the app
   * itself opens; a file outside the folders Titan117 may use is copied into them first.
   */
  const pick = (kind: 'music' | 'clip' | 'picture', use: (path: string) => void): void => {
    window.titan117.videos
      .pick(kind)
      .then((answer) => {
        if (!answer) return
        if ('problem' in answer) return onProblem(new Error(answer.problem))
        use(answer.path)
        // A file from outside the folders Titan117 may use was copied into them: say where.
        if (answer.copied)
          setNote({ text: `Copied to ${answer.path} in your folder.`, undo: false })
      })
      .catch(onProblem)
  }

  // ---- pointing at the preview: a part of the frame, or a piece of a designed scene's text
  const frameSize = VIDEO_FORMATS[format]
  const picture = pictureRect(boxSize, frameSize)
  const playheadScene = sceneAt(timed, time).index
  const pointable = selected !== null && playheadScene === selected
  const pageBoxes =
    scene?.kind === 'page' && pointable && !playing && seen?.index === selected ? seen.boxes : []
  const pickedBox = picked
    ? (pageBoxes.find((b) => {
        const target = targetOf(b)
        return target.tag === picked.tag && target.was === picked.was && target.nth === picked.nth
      }) ?? null)
    : null
  const pickedEdit = picked && scene?.kind === 'page' ? editOf(scene.edits, picked) : null
  const place = (box: Part): React.CSSProperties => ({
    left: picture.left + box[0] * picture.width,
    top: picture.top + box[1] * picture.height,
    width: box[2] * picture.width,
    height: box[3] * picture.height
  })
  const fractions = (b: TextBox): Part => [
    b.box[0] / frameSize.width,
    b.box[1] / frameSize.height,
    b.box[2] / frameSize.width,
    b.box[3] / frameSize.height
  ]
  const pointOf = (event: React.PointerEvent): { x: number; y: number } => {
    const bounds = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }
  const editText = (patch: Parameters<typeof setEdit>[2], tag: string): void => {
    if (picked && scene?.kind === 'page')
      edit({ edits: setEdit(scene.edits, picked, patch) } as Partial<Scene>, `edit:${tag}`)
  }
  function pointerDown(event: React.PointerEvent): void {
    if (event.button !== 0) return
    const at = pointOf(event)
    const inPicked =
      pickedBox &&
      (() => {
        const p = place(fractions(pickedBox))
        const l = Number(p.left)
        const tp = Number(p.top)
        return (
          at.x >= l && at.x <= l + Number(p.width) && at.y >= tp && at.y <= tp + Number(p.height)
        )
      })()
    event.currentTarget.setPointerCapture(event.pointerId)
    setMarking({ mode: inPicked ? 'move' : 'part', from: at, to: at })
  }
  function pointerUp(event: React.PointerEvent): void {
    const mark = marking
    setMarking(null)
    if (!mark) return
    const to = pointOf(event)
    const moved = Math.hypot(to.x - mark.from.x, to.y - mark.from.y) >= 4
    if (mark.mode === 'move' && moved && picture.width > 0) {
      editText(
        {
          dx: (pickedEdit?.dx ?? 0) + ((to.x - mark.from.x) / picture.width) * 100,
          dy: (pickedEdit?.dy ?? 0) + ((to.y - mark.from.y) / picture.height) * 100
        },
        'move'
      )
      lastTag.current = null
      return
    }
    const marked = pointable ? dragPart(mark.from, to, picture) : null
    if (marked) return setPart(marked)
    if (moved) return
    // A click: on a designed scene's text it picks that text; anywhere else it plays or pauses.
    const hit =
      pageBoxes.length && picture.width > 0
        ? textAt(
            pageBoxes,
            (to.x - picture.left) / picture.width,
            (to.y - picture.top) / picture.height,
            frameSize
          )
        : null
    if (hit) setPicked(targetOf(hit))
    else if (picked) setPicked(null)
    else toggle()
  }
  const liveMark =
    marking?.mode === 'part' && pointable ? dragPart(marking.from, marking.to, picture) : null
  const working = fixes.filter((f) => f.status === 'working')
  const proposed = fixes.find((f) => f.status === 'proposed' && f.proposal) ?? null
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
        <div className="vt-menu-wrap">
          <button
            className="btn"
            disabled={!!busy || !!problems.length}
            aria-expanded={menu === 'files'}
            onClick={() => setMenu(menu === 'files' ? null : 'files')}
          >
            Other files
            <Icon name="chevron" />
          </button>
          {menu === 'files' && (
            <div className="vt-menu vt-versions" role="menu">
              <p className="vt-menu-note">
                The MP4 comes with its captions as .vtt and .srt files. These are extra.
              </p>
              <button role="menuitem" onClick={() => void make('gif')}>
                <strong>A GIF</strong>
                <span>
                  No sound, {GIF_LIMITS.fps} pictures a second, {GIF_LIMITS.width} pixels wide, the
                  first {GIF_LIMITS.seconds} seconds
                </span>
              </button>
              <button
                role="menuitem"
                disabled={!project.scenes.some((s) => s.kind === 'page')}
                onClick={() => void make('overlay')}
              >
                <strong>Pictures with no ground</strong>
                <span>
                  {project.scenes.some((s) => s.kind === 'page')
                    ? 'The designed scenes as PNG pictures in a ZIP, to lay over footage in another editor'
                    : 'Only designed scenes can be saved without their ground; this video has none'}
                </span>
              </button>
            </div>
          )}
        </div>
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

      {working.map((fix) => (
        <p key={fix.id} className="vt-working" role="status">
          <span>
            The Video maker is working on scene {fix.scene + 1}: “{fix.words.slice(0, 80)}”
          </span>
          <span className="vt-grow" />
          {fix.task && (
            <button className="btn" onClick={() => onOpenTask(fix.task)}>
              Open the chat
            </button>
          )}
          <button className="btn" onClick={() => void setFix(fix, { status: 'dropped' })}>
            Stop waiting
          </button>
        </p>
      ))}
      {proposed && client && (
        <FixCompare
          client={client}
          fix={proposed}
          project={project}
          format={format}
          assets={assets}
          canKeep={!!applyFix(project.scenes, proposed)}
          onKeep={() => keepFix(proposed)}
          onDrop={() => void setFix(proposed, { status: 'dropped' })}
          onOpenChat={() => proposed.task && onOpenTask(proposed.task)}
        />
      )}

      <div className="vt-stage">
        <section className="vt-preview" aria-label="Preview">
          {scene?.kind === 'page' && (
            <div className="vt-seg" role="group" aria-label="Picture or Code">
              <button
                className={`seg${sceneView === 'picture' ? ' on' : ''}`}
                aria-pressed={sceneView === 'picture'}
                onClick={() => setSceneView('picture')}
              >
                Picture
              </button>
              <button
                className={`seg${sceneView === 'code' ? ' on' : ''}`}
                aria-pressed={sceneView === 'code'}
                onClick={() => {
                  setPlaying(false)
                  setCodeDraft(scene.html)
                  setCodeProblem(null)
                  setSceneView('code')
                }}
              >
                Code
              </button>
            </div>
          )}
          {scene?.kind === 'page' && sceneView === 'code' ? (
            <div className="vt-code">
              <textarea
                className="vt-code-edit"
                spellCheck={false}
                value={codeDraft}
                aria-label="This scene's HTML"
                onChange={(e) => {
                  setCodeDraft(e.target.value)
                  setCodeProblem(null)
                }}
                onSelect={(e) => {
                  const field = e.currentTarget
                  setCodeSel(
                    field.selectionEnd > field.selectionStart
                      ? { start: field.selectionStart, end: field.selectionEnd }
                      : null
                  )
                }}
              />
              {codeProblem && <p className="vt-warn">{codeProblem}</p>}
              <div className="vt-code-row">
                <button
                  className="btn btn-primary"
                  disabled={codeChecking || codeDraft === scene.html}
                  onClick={() => void applyCode()}
                >
                  {codeChecking ? 'Checking…' : 'Apply'}
                </button>
                <button
                  className="btn"
                  disabled={codeDraft === scene.html}
                  onClick={() => {
                    setCodeDraft(scene.html)
                    setCodeProblem(null)
                  }}
                >
                  Revert
                </button>
                <button
                  className="btn"
                  disabled={!codeSel || asking || !!problems.length}
                  onClick={() => void askFix()}
                >
                  Rewrite only this
                </button>
                <p className="vt-hint">
                  Apply keeps your HTML. The preview stays pictures from a boxed browser; this
                  scene’s code never runs in this window.
                </p>
              </div>
            </div>
          ) : (
            <div
              className="vt-canvas-box"
              ref={boxRef}
              onPointerDown={pointerDown}
              onPointerMove={(event) => marking && setMarking({ ...marking, to: pointOf(event) })}
              onPointerUp={pointerUp}
              onPointerCancel={() => setMarking(null)}
            >
              <canvas
                ref={canvasRef}
                className={`vt-canvas vt-${format}`}
                width={VIDEO_FORMATS[format].width * PREVIEW_SCALE}
                height={VIDEO_FORMATS[format].height * PREVIEW_SCALE}
              />
              {pickedBox && (
                <div
                  className="vt-mark vt-mark-text"
                  style={{
                    ...place(fractions(pickedBox)),
                    ...(marking?.mode === 'move'
                      ? {
                          transform: `translate(${marking.to.x - marking.from.x}px, ${marking.to.y - marking.from.y}px)`
                        }
                      : {})
                  }}
                />
              )}
              {(liveMark ?? (pointable ? part : null)) && (
                <div className="vt-mark vt-mark-part" style={place((liveMark ?? part)!)} />
              )}
            </div>
          )}
          {pageProblem && scene?.kind === 'page' && sceneView === 'picture' && (
            <p className="vt-warn">This designed scene can’t be drawn: {pageProblem}</p>
          )}
          {selected !== null && timed[selected] && (
            <div className="vt-inner" role="group" aria-label="This scene’s timeline">
              {(
                [
                  ['Start', 0.08],
                  ['Middle', 0.5],
                  ['End', 0.92]
                ] as const
              ).map(([label, share]) => (
                <button
                  key={label}
                  className="btn"
                  onClick={() => {
                    setPlaying(false)
                    seek(timed[selected].start + timed[selected].seconds * share)
                  }}
                >
                  {label}
                </button>
              ))}
              <input
                className="vt-inner-scrub"
                type="range"
                min={0}
                max={Math.max(0.1, timed[selected].seconds)}
                step={1 / 30}
                value={Math.min(timed[selected].seconds, Math.max(0, time - timed[selected].start))}
                aria-label="Moment in this scene"
                onChange={(event) => {
                  setPlaying(false)
                  seek(timed[selected].start + Number(event.target.value))
                }}
              />
            </div>
          )}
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
              {uprightPicture(scene) && (
                <p className="vt-shape-note">
                  {takesTwin(format)
                    ? `This shape shows the phone capture: ${uprightPicture(scene)}`
                    : `Upright and square show the phone capture (${uprightPicture(scene)!.split('/').pop()}); this shape shows the picture named here.`}
                </p>
              )}
              {((scene.kind === 'page' && entranceIn(scene.html)) ||
                selected < project.scenes.length - 1) && (
                <div className="vt-motion">
                  {scene.kind === 'page' && entranceIn(scene.html) && (
                    <label className="vt-field">
                      <span>Arrives</span>
                      <select
                        aria-label="How this scene arrives"
                        value={chosenEnter(scene)}
                        onChange={(e) =>
                          setScenes(
                            project.scenes.map((one, i) =>
                              i === selected
                                ? setSceneEnter(one, e.target.value as Entrance | '')
                                : one
                            )
                          )
                        }
                      >
                        <option value="">Chosen for you</option>
                        {ENTRANCES.map((enter) => (
                          <option key={enter} value={enter}>
                            {ENTRANCE_NAMES[enter]}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {selected < project.scenes.length - 1 && (
                    <label className="vt-field">
                      <span>Leaves</span>
                      <select
                        aria-label="How this scene gives way to the next"
                        value={chosenLeave(scene)}
                        onChange={(e) =>
                          setScenes(
                            project.scenes.map((one, i) =>
                              i === selected
                                ? setSceneLeave(one, e.target.value as TransitionStyle | '')
                                : one
                            )
                          )
                        }
                      >
                        <option value="">Chosen for you</option>
                        {TRANSITION_LIST.map((style) => (
                          <option key={style} value={style}>
                            {TRANSITIONS[style].label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              )}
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
                  <button
                    className="btn vt-pick"
                    onClick={() => pick('picture', (path) => edit({ image: path }, 'image:pick'))}
                  >
                    Choose a picture…
                  </button>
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
                          className={`seg${!scene.fill && scene.frame === f ? ' on' : ''}`}
                          aria-pressed={!scene.fill && scene.frame === f}
                          onClick={() => edit({ frame: f, fill: false }, 'frame')}
                        >
                          {f === 'browser' ? 'Browser' : f === 'phone' ? 'Phone' : 'None'}
                        </button>
                      ))}
                      <button
                        className={`seg${scene.fill ? ' on' : ''}`}
                        aria-pressed={!!scene.fill}
                        title="The picture fills the whole frame, with the heading over it"
                        onClick={() => edit({ frame: 'none', fill: true }, 'frame')}
                      >
                        Full frame
                      </button>
                    </div>
                  </div>
                  <div className="vt-field">
                    <span>The camera moves to</span>
                    {(scene.focus ?? []).map((stop, n) => {
                      const setStop = (patch: Partial<FocusStop>): void =>
                        edit(
                          {
                            focus: (scene.focus ?? []).map((s, k) =>
                              k === n ? { ...s, ...patch } : s
                            )
                          },
                          `focus:${n}`
                        )
                      return (
                        <div key={n} className="vt-stop">
                          <strong>{n + 1}</strong>
                          {(
                            [
                              ['x', 'Across', 0, 1],
                              ['y', 'Down', 0, 1],
                              ['zoom', 'Close', 1, 4]
                            ] as const
                          ).map(([key, label, min, max]) => (
                            <label key={key}>
                              <span>{label}</span>
                              <input
                                type="range"
                                min={min}
                                max={max}
                                step={0.01}
                                value={stop[key]}
                                onChange={(e) => setStop({ [key]: Number(e.target.value) })}
                              />
                            </label>
                          ))}
                          <input
                            aria-label={`Stop ${n + 1}: arrives when this word is said`}
                            placeholder="when this word is said"
                            value={stop.when ?? ''}
                            maxLength={40}
                            onChange={(e) => setStop({ when: e.target.value })}
                          />
                          <button
                            className="icon-btn"
                            aria-label={`Remove stop ${n + 1}`}
                            onClick={() => {
                              lastTag.current = null
                              edit(
                                { focus: (scene.focus ?? []).filter((_, k) => k !== n) },
                                'focus:remove'
                              )
                            }}
                          >
                            <Icon name="x" />
                          </button>
                        </div>
                      )
                    })}
                    <div className="vt-fix-row">
                      <button
                        className="btn"
                        disabled={(scene.focus?.length ?? 0) >= MAX_FOCUS}
                        onClick={() => {
                          lastTag.current = null
                          edit(
                            {
                              focus: [
                                ...(scene.focus ?? []),
                                // Where the user marked on the preview, when the whole picture is shown there.
                                part && scene.fill && !scene.focus?.length
                                  ? {
                                      x: part[0] + part[2] / 2,
                                      y: part[1] + part[3] / 2,
                                      zoom: Math.min(4, Math.max(1, 0.8 / Math.max(part[2], 0.2)))
                                    }
                                  : { x: 0.5, y: 0.5, zoom: 1.6 }
                              ]
                            },
                            'focus:add'
                          )
                        }}
                      >
                        Add a stop
                      </button>
                    </div>
                    <span className="vt-hint">
                      The picture starts at its top and travels to each stop in turn: the part being
                      talked about. Without stops it pushes in slowly.
                    </span>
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
                  <button
                    className="btn vt-pick"
                    onClick={() => pick('clip', (path) => edit({ video: path }, 'video:pick'))}
                  >
                    Choose a clip…
                  </button>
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
                  <div className="vt-field">
                    <button
                      className="btn vt-pick"
                      disabled={
                        splitClip(
                          project.scenes,
                          selected,
                          time - (timed[selected]?.start ?? 0)
                        ) === project.scenes
                      }
                      title="Move the playhead to where the cut should be, at least 2 seconds from each end of this scene"
                      onClick={() => {
                        setScenes(
                          splitClip(project.scenes, selected, time - (timed[selected]?.start ?? 0))
                        )
                        setSelected(selected + 1)
                      }}
                    >
                      Cut in two at the playhead
                    </button>
                    <span className="vt-hint">
                      The second half goes on in the clip where the first ends, so the picture and
                      its sound carry on over the cut. For a name or a note over one half, ask the
                      Video maker to lay a part over this clip.
                    </span>
                  </div>
                  <div className="vt-field">
                    <span>The clip’s own sound</span>
                    <div className="vt-seg" role="group" aria-label="The clip’s own sound">
                      {CLIP_SOUNDS.map((id) => (
                        <button
                          key={id}
                          className={`seg${clipSoundOf(scene.sound) === id ? ' on' : ''}`}
                          aria-pressed={clipSoundOf(scene.sound) === id}
                          onClick={() => edit({ sound: id === 'off' ? undefined : id }, 'sound')}
                        >
                          {CLIP_SOUND_LABELS[id]}
                        </button>
                      ))}
                    </div>
                    <span className="vt-hint">
                      Kept, the music dips under it as it does under a voice; give the scene nothing
                      to say. Quiet, it stays under the voiceover. You hear it in the finished
                      video, not in this preview.
                    </span>
                  </div>
                </>
              )}
              {scene.kind === 'page' && (
                <p className="vt-hint">
                  The Video maker wrote this scene for its own content. Change its text by hand
                  below, or point at what is wrong and ask the Video maker to fix it.
                </p>
              )}
              {scene.kind === 'page' && (
                <div className="vt-field">
                  <span>Plays over a clip of yours</span>
                  <div className="vt-pick-row">
                    <button
                      className="btn vt-pick"
                      onClick={() =>
                        pick('clip', (path) =>
                          edit(
                            { under: { ...(scene.under ?? { from: 0 }), video: path } },
                            'under:pick'
                          )
                        )
                      }
                    >
                      {scene.under ? 'Choose another clip…' : 'Choose a clip…'}
                    </button>
                    {scene.under && (
                      <button className="btn" onClick={() => edit({ under: undefined }, 'under')}>
                        No clip
                      </button>
                    )}
                  </div>
                  <span className="vt-hint">
                    {scene.under
                      ? `Over ${scene.under.video}: the scene is drawn with no ground of its own, and the clip shows through.`
                      : 'With a clip, the scene is drawn with no ground of its own and the clip shows through: a name, a note or a box over your recording.'}
                  </span>
                  {scene.under && assetOf(scene.under.video) === '' && (
                    <p className="vt-warn">
                      This clip can’t be read from the folders Titan117 may use.
                    </p>
                  )}
                </div>
              )}
              {scene.kind === 'page' && scene.under && (
                <>
                  <label className="vt-field vt-short">
                    <span>Starts in the clip at (seconds)</span>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={scene.under.from}
                      onChange={(e) =>
                        edit(
                          {
                            under: {
                              ...scene.under!,
                              from: Math.max(0, Number(e.target.value) || 0)
                            }
                          },
                          'under:from'
                        )
                      }
                    />
                  </label>
                  <div className="vt-field">
                    <span>The clip’s own sound</span>
                    <div className="vt-seg" role="group" aria-label="The clip’s own sound">
                      {CLIP_SOUNDS.map((id) => (
                        <button
                          key={id}
                          className={`seg${clipSoundOf(scene.under?.sound) === id ? ' on' : ''}`}
                          aria-pressed={clipSoundOf(scene.under?.sound) === id}
                          onClick={() =>
                            edit(
                              {
                                under: {
                                  video: scene.under!.video,
                                  from: scene.under!.from,
                                  ...(id === 'off' ? {} : { sound: id })
                                }
                              },
                              'under:sound'
                            )
                          }
                        >
                          {CLIP_SOUND_LABELS[id]}
                        </button>
                      ))}
                    </div>
                    <span className="vt-hint">
                      Kept, the music dips under it as it does under a voice; give the scene nothing
                      to say. Quiet, it stays under the voiceover. You hear it in the finished
                      video, not in this preview.
                    </span>
                  </div>
                </>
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
              {scene.kind === 'page' && (
                <div className="vt-section">
                  <strong>Its text</strong>
                  {picked ? (
                    <>
                      <label className="vt-field">
                        <span>Words</span>
                        <input
                          value={pickedEdit?.text ?? picked.was}
                          maxLength={300}
                          onChange={(e) => editText({ text: e.target.value }, 'text')}
                        />
                      </label>
                      <div className="vt-fix-row">
                        <button
                          className="btn"
                          onClick={() =>
                            editText({ scale: (pickedEdit?.scale ?? 1) * 0.9 }, 'size')
                          }
                        >
                          Smaller
                        </button>
                        <button
                          className="btn"
                          onClick={() =>
                            editText({ scale: (pickedEdit?.scale ?? 1) * 1.1 }, 'size')
                          }
                        >
                          Larger
                        </button>
                        <button
                          className="btn"
                          disabled={!pickedEdit}
                          onClick={() => editText(null, 'reset')}
                        >
                          Reset
                        </button>
                      </div>
                      <p className="vt-hint">Drag it on the preview to move it.</p>
                    </>
                  ) : (
                    <p className="vt-hint">
                      Pause on this scene and click a piece of text on the preview to retype, move
                      or resize it. Your changes stay when the Video maker rewrites the scene.
                    </p>
                  )}
                  {(scene.edits?.length ?? 0) > 0 && (
                    <p className="vt-hint">
                      {scene.edits!.length} changed by hand.{' '}
                      <button
                        className="vt-link"
                        onClick={() => {
                          edit({ edits: [] } as Partial<Scene>, 'edit:clear')
                          setPicked(null)
                        }}
                      >
                        Take them all off
                      </button>
                    </p>
                  )}
                </div>
              )}
              <div className="vt-section">
                <strong>Fix this scene</strong>
                {working.some((f) => f.scene === selected) && (
                  <p className="vt-hint">The Video maker is already working on this scene.</p>
                )}
                <label className="vt-field">
                  <span>What should change?</span>
                  <textarea
                    rows={3}
                    value={fixWords}
                    maxLength={1000}
                    placeholder="The heading is too small and the picture hides it"
                    onChange={(e) => setFixWords(e.target.value)}
                  />
                </label>
                <p className="vt-hint">
                  {pointable
                    ? `Points at ${momentLabel(Math.max(0, time - timed[selected].start))} into the scene${part ? ' and the part you marked' : ''}. Drag on the preview to mark a part.`
                    : 'Move the playhead into this scene to point at a moment and a part of it.'}{' '}
                  {part && (
                    <button className="vt-link" onClick={() => setPart(null)}>
                      Clear the mark
                    </button>
                  )}
                </p>
                {pointable && (
                  <div className="vt-fix-row">
                    <button
                      className="btn"
                      onClick={() => {
                        const at = Math.max(0, time - timed[selected].start)
                        setRange([at, Math.max(at, range?.[1] ?? timed[selected].seconds)])
                      }}
                    >
                      From here
                    </button>
                    <button
                      className="btn"
                      onClick={() => {
                        const at = Math.max(0, time - timed[selected].start)
                        setRange([Math.min(at, range?.[0] ?? 0), at])
                      }}
                    >
                      To here
                    </button>
                    {range && (
                      <span className="vt-hint">
                        {momentLabel(range[0])} to {momentLabel(range[1])}{' '}
                        <button className="vt-link" onClick={() => setRange(null)}>
                          Clear
                        </button>
                      </span>
                    )}
                  </div>
                )}
                <button
                  className="btn btn-primary"
                  disabled={
                    asking ||
                    !!problems.length ||
                    (!fixWords.trim() && !picked && !part && !(sceneView === 'code' && codeSel))
                  }
                  onClick={() => void askFix()}
                >
                  {asking ? 'Asking…' : 'Ask the Video maker'}
                </button>
                <p className="vt-hint">
                  It changes only this scene, or only the code, element or part you selected. You
                  see the old and the new side by side and choose. It uses a model, so it costs
                  credits like any chat.
                </p>
              </div>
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
              <div className="vt-field">
                <span>Look</span>
                <div className="vt-seg vt-looks" role="group" aria-label="The video’s look">
                  {LOOK_STYLES.map((style) => (
                    <button
                      key={style}
                      className={`seg${styleOf(project.look.style) === style ? ' on' : ''}`}
                      aria-pressed={styleOf(project.look.style) === style}
                      title={VIDEO_STYLES[style].about}
                      onClick={() => change({ ...project, look: { ...project.look, style } })}
                    >
                      {VIDEO_STYLES[style].label}
                    </button>
                  ))}
                </div>
                <span className="vt-hint">{VIDEO_STYLES[styleOf(project.look.style)].about}</span>
              </div>
              <label className="vt-check">
                <input
                  type="checkbox"
                  checked={project.voiceover}
                  onChange={(e) => change({ ...project, voiceover: e.target.checked })}
                />
                <span>
                  Voiceover <span className="faint">each scene’s words, read aloud</span>
                </span>
              </label>
              {project.voiceover && (
                <div className="vt-field">
                  <span>Read by</span>
                  <div className="vt-voice-pick">
                    <select
                      aria-label="Who reads the voiceover"
                      value={project.look.voice ?? ''}
                      onChange={(e) => {
                        const { voice: _was, ...look } = project.look
                        void _was
                        change({
                          ...project,
                          look: e.target.value ? { ...look, voice: e.target.value } : look
                        })
                      }}
                    >
                      <option value="">The look’s own voice</option>
                      {VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} · {v.about}
                        </option>
                      ))}
                      <option value={LAPTOP_VOICE}>This laptop’s voice · free</option>
                    </select>
                    <button
                      className="btn"
                      disabled={!reader || hearing !== null}
                      onClick={() => reader && hear(reader.voice)}
                    >
                      {hearing ? 'Reading…' : 'Hear it'}
                    </button>
                  </div>
                  <span className="vt-hint">
                    {!reader
                      ? ''
                      : reader.voice === LAPTOP_VOICE
                        ? project.look.voice === LAPTOP_VOICE || reader.natural
                          ? 'This laptop’s voice reads it: free, and less natural.'
                          : 'This laptop’s voice reads it. A natural voice needs credits or your own OpenRouter key.'
                        : `${voiceOf(reader.voice)?.name ?? 'A natural voice'} reads it when the video is made: about $${Math.max(0.01, voiceCost(texts.join(' ').length)).toFixed(2)} from your credits or your own key. The preview here uses this laptop’s voice, so lengths can differ a little.`}
                  </span>
                  {voiceSaid && <p className="vt-warn">{voiceSaid}</p>}
                </div>
              )}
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
              <label className="vt-check">
                <input
                  type="checkbox"
                  checked={project.look.effects === true}
                  onChange={(e) => {
                    const look = { ...project.look }
                    if (e.target.checked) look.effects = true
                    else delete look.effects
                    change({ ...project, look })
                  }}
                />
                <span>
                  Sound effects{' '}
                  <span className="faint">
                    a soft whoosh when the scene changes, a click when a cursor clicks; in the made
                    video
                  </span>
                </span>
              </label>
              <div className="vt-field">
                <span>Size and smoothness</span>
                <div
                  className="vt-seg vt-looks"
                  role="group"
                  aria-label="The size of the made video"
                >
                  {(Object.keys(VIDEO_SIZES) as VideoSize[]).map((size) => (
                    <button
                      key={size}
                      className={`seg${sizeOf(project.look) === size ? ' on' : ''}`}
                      aria-pressed={sizeOf(project.look) === size}
                      onClick={() => {
                        const look = { ...project.look }
                        delete look.size
                        change({ ...project, look: size === '4k' ? { ...look, size } : look })
                      }}
                    >
                      {VIDEO_SIZES[size].label}
                    </button>
                  ))}
                  {FPS_CHOICES.map((fps) => (
                    <button
                      key={fps}
                      className={`seg${fpsOf(project.look) === fps ? ' on' : ''}`}
                      aria-pressed={fpsOf(project.look) === fps}
                      onClick={() => {
                        const look = { ...project.look }
                        delete look.fps
                        change({ ...project, look: fps === 60 ? { ...look, fps } : look })
                      }}
                    >
                      {fps} a second
                    </button>
                  ))}
                </div>
                <span className="vt-hint">
                  {sizeOf(project.look) === '4k' || fpsOf(project.look) === 60
                    ? `${sizeOf(project.look) === '4k' ? '4K takes several times longer to make, and is made at 1080p where this laptop can’t encode it. ' : ''}${fpsOf(project.look) === 60 ? '60 pictures a second takes about twice as long to make. ' : ''}The preview here stays the same.`
                    : '1080p at 30 pictures a second fits every platform and is the quickest to make.'}
                </span>
              </div>
              <div className="vt-field">
                <span>Between scenes</span>
                <div className="vt-seg vt-looks" role="group" aria-label="How scenes change">
                  {TRANSITION_LIST.map((style) => (
                    <button
                      key={style}
                      className={`seg${transitionOf(project.look) === style ? ' on' : ''}`}
                      aria-pressed={transitionOf(project.look) === style}
                      title={TRANSITIONS[style].about}
                      onClick={() =>
                        change({
                          ...project,
                          // The change of scene chosen here holds for every scene but one whose
                          // exit the user set by hand.
                          scenes: scenesForTransition(project.scenes),
                          look: { ...project.look, transition: style }
                        })
                      }
                    >
                      {TRANSITIONS[style].label}
                    </button>
                  ))}
                </div>
                <span className="vt-hint">{TRANSITIONS[transitionOf(project.look)].about}</span>
              </div>
              {project.captions && project.voiceover && (
                <div className="vt-field">
                  <span>Caption style</span>
                  <div className="vt-seg vt-looks" role="group" aria-label="How captions look">
                    {CAPTION_STYLE_LIST.map((style) => (
                      <button
                        key={style}
                        className={`seg${captionStyleOf(project.look) === style ? ' on' : ''}`}
                        aria-pressed={captionStyleOf(project.look) === style}
                        title={CAPTION_STYLES[style].about}
                        onClick={() =>
                          change({ ...project, look: { ...project.look, captions: style } })
                        }
                      >
                        {CAPTION_STYLES[style].label}
                      </button>
                    ))}
                  </div>
                  <span className="vt-hint">
                    {CAPTION_STYLES[captionStyleOf(project.look)].about} A few words at a time,
                    following the voice.
                  </span>
                </div>
              )}
              <div className="vt-field">
                <span>Type</span>
                <div className="vt-seg vt-looks" role="group" aria-label="The pair of type">
                  {TYPE_PAIR_IDS.map((id) => (
                    <button
                      key={id}
                      className={`seg${typePairOf(project.look.type) === id ? ' on' : ''}`}
                      aria-pressed={typePairOf(project.look.type) === id}
                      title={TYPE_PAIRS[id].about}
                      onClick={() => {
                        const look = { ...project.look }
                        if (id === 'plain') delete look.type
                        else look.type = id
                        change({ ...project, look })
                      }}
                    >
                      {TYPE_PAIRS[id].label}
                    </button>
                  ))}
                </div>
                <span className="vt-hint">
                  {TYPE_PAIRS[typePairOf(project.look.type)].about} Fonts shipped with the app, then
                  this laptop’s.
                </span>
              </div>
              <div className="vt-field">
                <span>Text colour</span>
                <div className="vt-seg vt-looks" role="group" aria-label="The colour of the words">
                  {TEXT_COLOUR_IDS.map((id) => (
                    <button
                      key={id}
                      className={`seg${textColourOf(project.look.ink) === id ? ' on' : ''}`}
                      aria-pressed={textColourOf(project.look.ink) === id}
                      title={TEXT_COLOURS[id].about}
                      onClick={() => {
                        const look = { ...project.look }
                        if (id === 'white') delete look.ink
                        else look.ink = id
                        change({ ...project, look })
                      }}
                    >
                      {TEXT_COLOURS[id].label}
                    </button>
                  ))}
                </div>
                <span className="vt-hint">
                  {TEXT_COLOURS[textColourOf(project.look.ink)].about}
                </span>
              </div>
              <div className="vt-field">
                <span>Music</span>
                <div className="vt-seg vt-looks" role="group" aria-label="Music under the video">
                  {['', ...MUSIC_BED_IDS].map((id) => {
                    const on =
                      id === ''
                        ? musicOf(project.look.music).kind === 'none'
                        : project.look.music === id
                    return (
                      <button
                        key={id || 'none'}
                        className={`seg${on ? ' on' : ''}`}
                        aria-pressed={on}
                        title={id ? MUSIC_BEDS[id].about : 'No music'}
                        onClick={() => {
                          const look = { ...project.look }
                          if (id) look.music = id
                          else delete look.music
                          change({ ...project, look })
                        }}
                      >
                        {id ? MUSIC_BEDS[id].label : 'None'}
                      </button>
                    )
                  })}
                  {musicOf(project.look.music).kind === 'file' && (
                    <button className="seg on" aria-pressed title={project.look.music}>
                      Your file
                    </button>
                  )}
                </div>
                <label className="vt-field vt-more-music">
                  <span>More music</span>
                  <select
                    aria-label="A mood or a public-domain track"
                    value={
                      ['mood', 'shelf'].includes(musicOf(project.look.music).kind)
                        ? (project.look.music ?? '')
                        : ''
                    }
                    onChange={(e) => {
                      const look = { ...project.look }
                      if (e.target.value) look.music = e.target.value
                      else delete look.music
                      change({ ...project, look })
                    }}
                  >
                    <option value="">Choose a mood or a track…</option>
                    <optgroup label="Moods, made by the app">
                      {MUSIC_MOOD_IDS.map((id) => (
                        <option key={id} value={id}>
                          {MUSIC_MOODS[id].label}
                        </option>
                      ))}
                    </optgroup>
                    {!!shelf?.tracks.some((t) => t.here) && (
                      <optgroup label="Public-domain tracks">
                        {shelf.tracks
                          .filter((t) => t.here)
                          .map((t) => (
                            <option key={t.id} value={`shelf:${t.id}`}>
                              {t.title} · {t.author}
                            </option>
                          ))}
                      </optgroup>
                    )}
                  </select>
                </label>
                <button
                  className="btn vt-pick"
                  onClick={() =>
                    pick('music', (path) =>
                      change({ ...project, look: { ...project.look, music: path } })
                    )
                  }
                >
                  {musicOf(project.look.music).kind === 'file'
                    ? 'Choose another file…'
                    : 'Choose your own music…'}
                </button>
                <span className="vt-hint">
                  {musicOf(project.look.music).kind === 'bed'
                    ? `${MUSIC_BEDS[project.look.music!].about} Made by the app; scenes change on its beat.`
                    : musicOf(project.look.music).kind === 'mood'
                      ? `${MUSIC_MOODS[musicOf(project.look.music).kind === 'mood' ? (musicOf(project.look.music) as { id: string }).id : 'calm'].about} Made by the app: it lifts where the video turns and ends with it.${shelf && !shelf.font ? ' This laptop has no instrument file yet, so it plays with the app’s simple sound.' : ''}`
                      : musicOf(project.look.music).kind === 'shelf'
                        ? (() => {
                            const chosen = musicOf(project.look.music) as { id: string | null }
                            const track = shelf?.tracks.find((t) => t.id === chosen.id)
                            return track?.here
                              ? `${shelfCredit(track)}.`
                              : music && music.key === musicKey
                                ? `${music.label}.`
                                : 'That track isn’t on this laptop; a mood made by the app plays in its place.'
                          })()
                        : musicOf(project.look.music).kind === 'file'
                          ? music?.failed
                            ? music.failed
                            : music && music.key === musicKey
                              ? `${music.label}. ${music.beat ? `Scenes change on its beat (${Math.round(music.beat.bpm)} a minute).` : 'No steady beat was heard in it, so scenes change where you put them.'}`
                              : 'Reading your file…'
                          : 'No music. Choose a sound file of yours (WAV, MP3, M4A or Ogg), or pick one made by the app.'}
                </span>
              </div>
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
