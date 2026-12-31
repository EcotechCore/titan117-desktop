// "Fix this scene" in the timeline editor (decisions §111.6): the frames of a
// designed scene, drawn by the engine in its boxed browser and shown here as
// pictures (a scene's own code never runs in this window), and the old and
// the new scene side by side when the Video maker hands one back.
import { useEffect, useMemo, useRef, useState } from 'react'

import type { EngineClient } from './engine'
import {
  FPS,
  VIDEO_FORMATS,
  buildJob,
  footageOf,
  timeScenes,
  videoPainter,
  type Scene,
  type VideoFix,
  type VideoFormat,
  type VideoPainter,
  type VideoProject
} from '../../shared/video'
import { Icon } from './ui'
import { momentLabel } from './video-fix-lib'
import { engineShot } from './video-shot'
import { KIND_LABEL, sceneLabel, specOf } from './video-timeline-lib'

const COMPARE_SCALE = 0.25

/** One scene on its own, drawn at any moment of it. */
function SceneView({
  client,
  scene,
  project,
  format,
  assets,
  t,
  label
}: {
  client: EngineClient
  scene: Scene
  project: VideoProject
  format: VideoFormat
  assets: Record<string, string>
  t: number
  label: string
}): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const painterRef = useRef<VideoPainter | null>(null)
  const timeRef = useRef(t)
  const [problem, setProblem] = useState<string | null>(null)
  useEffect(() => {
    timeRef.current = t
  }, [t])

  const draw = useMemo(
    () => (): void => {
      const painter = painterRef.current
      const canvas = canvasRef.current
      if (!painter || !canvas) return
      const at = Math.min(timeRef.current, Math.max(0, scene.seconds - 1 / FPS))
      void painter.seek(0, at).then(() => painter.draw(0, at))
    },
    [scene]
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let live = true
    const one: VideoProject = { ...project, scenes: [scene], captions: false }
    const timed = timeScenes([scene], [null])
    const images = new Map<string, string>()
    const clips = new Map<string, string>()
    if (scene.kind === 'image') images.set(scene.image, assets[scene.image.trim()] ?? '')
    const footage = footageOf(scene)
    if (footage) clips.set(footage.video, assets[footage.video.trim()] ?? '')
    const job = buildJob(
      specOf(one, format),
      timed,
      { images, clips, logo: assets[project.look.logo] ?? '', audio: '' },
      COMPARE_SCALE
    )
    void videoPainter(
      job,
      canvas,
      engineShot({
        client,
        format,
        look: project.look,
        scenes: [scene],
        seconds: [scene.seconds],
        scale: COMPARE_SCALE,
        onProblem: (p) => live && setProblem(p),
        repaint: () => live && draw()
      })
    )
      .then((painter) => {
        if (!live) return
        painterRef.current = painter
        draw()
      })
      .catch(() => undefined)
    return () => {
      live = false
      painterRef.current = null
    }
  }, [client, scene, project, format, assets, draw])

  useEffect(draw, [t, draw])

  return (
    <figure className="vt-compare-side">
      <figcaption>
        <strong>{label}</strong>
        <span className="faint">
          {KIND_LABEL[scene.kind]} · {momentLabel(scene.seconds)}
        </span>
      </figcaption>
      <canvas
        ref={canvasRef}
        className={`vt-compare-canvas vt-${format}`}
        width={VIDEO_FORMATS[format].width * COMPARE_SCALE}
        height={VIDEO_FORMATS[format].height * COMPARE_SCALE}
      />
      {problem && <p className="vt-warn">This scene can’t be drawn: {problem}</p>}
    </figure>
  )
}

/** The scene as it is and as the Video maker changed it, side by side; the user keeps one. */
export function FixCompare({
  client,
  fix,
  project,
  format,
  assets,
  canKeep,
  onKeep,
  onDrop,
  onOpenChat
}: {
  client: EngineClient
  fix: VideoFix
  project: VideoProject
  format: VideoFormat
  assets: Record<string, string>
  /** False when the scene it was made for is no longer in the video. */
  canKeep: boolean
  onKeep(): void
  onDrop(): void
  onOpenChat(): void
}): React.JSX.Element | null {
  const proposal = fix.proposal
  const length = Math.max(fix.before.seconds, proposal?.seconds ?? 0)
  const [t, setT] = useState(Math.min(fix.at, Math.max(0, length - 0.1)))
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) return
    const from = t >= length - 0.05 ? 0 : t
    const started = performance.now()
    let frame = 0
    const tick = (): void => {
      const now = from + (performance.now() - started) / 1000
      if (now >= length) {
        setT(length)
        setPlaying(false)
        return
      }
      setT(now)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // Playing goes on from where it was started.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, length])

  if (!proposal) return null
  const name = sceneLabel(fix.before) || KIND_LABEL[fix.before.kind]
  return (
    <div className="vt-compare" role="dialog" aria-label="The scene before and after">
      <div className="vt-compare-card">
        <div className="vt-compare-head">
          <strong>
            Scene {fix.scene + 1} · {name.slice(0, 50)}
          </strong>
          <span className="vt-grow" />
          <button className="btn" onClick={onOpenChat}>
            Open the chat
          </button>
        </div>
        <p className="vt-compare-ask">
          <span className="faint">You asked:</span> {fix.words}
        </p>
        {fix.note && (
          <p className="vt-compare-ask">
            <span className="faint">The Video maker:</span> {fix.note}
          </p>
        )}
        <div className="vt-compare-sides">
          <SceneView
            client={client}
            scene={fix.before}
            project={project}
            format={format}
            assets={assets}
            t={t}
            label="As it is"
          />
          <SceneView
            client={client}
            scene={proposal}
            project={project}
            format={format}
            assets={assets}
            t={t}
            label="Changed"
          />
        </div>
        <div className="vt-compare-bar">
          <button
            className="vt-play"
            aria-label={playing ? 'Pause' : 'Play both'}
            title={playing ? 'Pause' : 'Play both'}
            onClick={() => setPlaying((p) => !p)}
          >
            <Icon name={playing ? 'pause' : 'play'} />
          </button>
          <input
            type="range"
            aria-label="The moment shown"
            min={0}
            max={length}
            step={1 / FPS}
            value={t}
            onChange={(e) => {
              setPlaying(false)
              setT(Number(e.target.value))
            }}
          />
          <span className="vt-clock">{momentLabel(t)}</span>
        </div>
        {!canKeep && (
          <p className="vt-warn">
            The scene this was made for is no longer in the video, so it can’t be put in its place.
          </p>
        )}
        <div className="vt-compare-actions">
          <button className="btn" onClick={onDrop}>
            Keep it as it is
          </button>
          <button className="btn btn-primary" disabled={!canKeep} onClick={onKeep}>
            Use the changed scene
          </button>
        </div>
      </div>
    </div>
  )
}
