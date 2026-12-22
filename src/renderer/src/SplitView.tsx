/**
 * The split view (decisions §109, batch 6; design §5): one to four chats side
 * by side in the middle of the window. A chat is dragged in from the list, the
 * borders are dragged to resize, and a pane is closed with its ×. The message
 * box writes to the active pane, which carries the gradient line.
 */
import { useRef, useState } from 'react'

import {
  CHAT_DRAG,
  columnsFor,
  gridOf,
  MAX_PANES,
  resizeColumns,
  resizeRows,
  type Split
} from './split-lib'
import { Icon } from './ui'

export function SplitView({
  split,
  titleOf,
  render,
  onActivate,
  onClose,
  onDrop,
  onResize
}: {
  split: Split
  titleOf(id: string): { title: string; agent: string }
  /** One pane's chat; null while it loads. */
  render(id: string): React.JSX.Element | null
  onActivate(index: number): void
  onClose(index: number): void
  /** A chat dropped from the list, on a pane. */
  onDrop(id: string, on: number): void
  onResize(next: Split): void
}): React.JSX.Element {
  const grid = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState<number | null>(null)
  const many = split.panes.length > 1
  const full = split.panes.length >= MAX_PANES
  const columns = columnsFor(split.panes.length)
  const { columns: gridColumns, rows: gridRows } = gridOf(split)

  /** Follow the pointer while a border is held, then let go. */
  function drag(e: React.PointerEvent, move: (x: number, y: number) => Split): void {
    const box = grid.current?.getBoundingClientRect()
    if (!box) return
    e.preventDefault()
    const onMove = (ev: PointerEvent): void =>
      onResize(move((ev.clientX - box.left) / box.width, (ev.clientY - box.top) / box.height))
    const stop = (): void => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', stop)
      document.body.classList.remove('resizing')
    }
    document.body.classList.add('resizing')
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', stop)
  }

  /** The arrow keys move a border too, a twentieth at a time. */
  function nudge(e: React.KeyboardEvent, by: (step: number) => Split): void {
    const step =
      e.key === 'ArrowLeft' || e.key === 'ArrowUp'
        ? -0.05
        : e.key === 'ArrowRight' || e.key === 'ArrowDown'
          ? 0.05
          : 0
    if (!step) return
    e.preventDefault()
    onResize(by(step))
  }

  const carriesChat = (e: React.DragEvent): boolean => e.dataTransfer.types.includes(CHAT_DRAG)
  const edges = split.cols.slice(0, columns - 1).map((_, i) => ({
    index: i,
    at: split.cols.slice(0, i + 1).reduce((a, b) => a + b, 0)
  }))

  return (
    <div
      ref={grid}
      className={many ? 'split split-many' : 'split'}
      style={{ gridTemplateColumns: gridColumns, gridTemplateRows: gridRows }}
    >
      {split.panes.map((id, index) => {
        const { title, agent } = titleOf(id)
        const active = index === split.active
        return (
          <section
            key={id}
            className={[
              'pane',
              many && active ? 'pane-active' : '',
              over === index ? 'pane-over' : ''
            ]
              .filter(Boolean)
              .join(' ')}
            aria-label={many ? `Chat: ${title}` : undefined}
            onPointerDownCapture={() => !active && onActivate(index)}
            onFocusCapture={() => !active && onActivate(index)}
            onDragOver={(e) => {
              if (!carriesChat(e)) return
              e.preventDefault()
              e.dataTransfer.dropEffect = 'copy'
              if (over !== index) setOver(index)
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null)
            }}
            onDrop={(e) => {
              const chat = e.dataTransfer.getData(CHAT_DRAG)
              setOver(null)
              if (!chat) return
              e.preventDefault()
              onDrop(chat, index)
            }}
          >
            {many && (
              <header className="pane-head">
                <span className="pane-title" title={title}>
                  {title}
                </span>
                <span className="pane-agent">{agent}</span>
                <button
                  className="icon-btn pane-close"
                  aria-label={`Close the pane with ${title}`}
                  title="Close this pane"
                  onClick={(e) => {
                    e.stopPropagation()
                    onClose(index)
                  }}
                >
                  <Icon name="x" />
                </button>
              </header>
            )}
            <div className="pane-scroll">{render(id) ?? <p className="working">Opening</p>}</div>
            {over === index && (
              <div className="pane-drop" aria-hidden="true">
                {full ? 'Show it here instead' : 'Open beside this chat'}
              </div>
            )}
          </section>
        )
      })}
      {many &&
        edges.map((edge) => (
          <div
            key={`col-${edge.index}`}
            className="split-edge split-edge-col"
            style={{ left: `${edge.at * 100}%` }}
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize the panes"
            aria-valuenow={Math.round(edge.at * 100)}
            tabIndex={0}
            onPointerDown={(e) => drag(e, (x) => resizeColumns(split, edge.index, x))}
            onKeyDown={(e) => nudge(e, (step) => resizeColumns(split, edge.index, edge.at + step))}
          />
        ))}
      {full && (
        <div
          className="split-edge split-edge-row"
          style={{ top: `${split.row * 100}%` }}
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize the rows"
          aria-valuenow={Math.round(split.row * 100)}
          tabIndex={0}
          onPointerDown={(e) => drag(e, (_x, y) => resizeRows(split, y))}
          onKeyDown={(e) => nudge(e, (step) => resizeRows(split, split.row + step))}
        />
      )}
    </div>
  )
}
