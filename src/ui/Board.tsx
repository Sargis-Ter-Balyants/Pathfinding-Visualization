import { Crosshair, Grid3X3, Hand, Maximize, Minus, Plus } from 'lucide-react'
import {
  forwardRef,
  memo,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { stroke, type Tool } from '../engine/editor.ts'
import { colOf, idAt, rowOf, TERRAIN, type Grid } from '../engine/grid.ts'
import type { PlaybackFrame } from '../engine/playback.ts'
import type { AlgorithmId } from '../engine/search/registry.ts'
import bamboo from '../assets/bamboo.png'
import panda from '../assets/panda.png'

const TRACE_ATTRIBUTES = ['trace', 'side', 'expanding', 'jump', 'meeting', 'route'] as const
export type BoardHandle = { draw: (frame: PlaybackFrame) => void; releasePointer: () => void }

type Props = {
  grid: Grid
  tool: Tool
  locked: boolean
  algorithm: AlgorithmId
  playful: boolean
  onEdit: (tool: Tool, points: readonly number[]) => void
}

function paintTrace(
  frame: PlaybackFrame,
  cells: Map<number, HTMLDivElement>,
  layer: SVGPolylineElement | null,
  trace: { dirty: Set<number>; focus?: number; route: string[] },
  grid: Grid,
) {
  if (frame.reset) {
    for (const id of trace.dirty) {
      const target = cells.get(id)
      if (!target) continue
      for (const attribute of TRACE_ATTRIBUTES) delete target.dataset[attribute]
      target.removeAttribute('aria-description')
    }
    trace.dirty.clear()
    trace.focus = undefined
    trace.route.length = 0
    layer?.removeAttribute('points')
  }
  let expanded: number | undefined
  for (const { node, kind, side } of frame.changes) {
    const cell = cells.get(node)
    if (!cell) continue
    trace.dirty.add(node)
    if (side) {
      const previous = cell.dataset.side
      cell.dataset.side = previous && previous !== side ? 'both' : side
    }
    if (kind === 'expand') {
      cell.dataset.trace = 'visited'
      expanded = node
    } else if (kind === 'meet') {
      cell.dataset.meeting = ''
    } else {
      if (kind === 'jump') cell.dataset.jump = ''
      cell.dataset.trace = kind === 'mark' ? 'visited' : 'frontier'
    }
    cell.setAttribute(
      'aria-description',
      kind === 'meet'
        ? 'Frontiers meet here'
        : kind === 'jump'
          ? 'Jump point'
          : (side ? side + ' ' : '') + cell.dataset.trace,
    )
  }
  if (frame.clearFocus || expanded !== undefined) {
    if (trace.focus !== undefined) delete cells.get(trace.focus)?.dataset.expanding
    trace.focus = frame.clearFocus ? undefined : expanded
    const active = trace.focus === undefined ? undefined : cells.get(trace.focus)
    if (active) active.dataset.expanding = ''
  }
  if (frame.path.length) {
    for (const node of frame.path) {
      const cell = cells.get(node)
      if (cell) {
        trace.dirty.add(node)
        cell.dataset.route = ''
        cell.setAttribute(
          'aria-description',
          cell.hasAttribute('data-meeting') ? 'Final path, meeting point' : 'Final path',
        )
      }
      trace.route.push(colOf(grid, node) + 0.5 + ',' + (rowOf(grid, node) + 0.5))
    }
    layer?.setAttribute('points', trace.route.join(' '))
  }
}

const Cell = memo(function Cell({
  id,
  row,
  col,
  terrain,
  marker,
  focused,
  register,
  playful,
}: {
  id: number
  row: number
  col: number
  terrain: number
  marker?: 'start' | 'goal'
  focused: boolean
  playful: boolean
  register: Map<number, HTMLDivElement>
}) {
  const name =
    marker === 'goal'
      ? 'Destination'
      : marker === 'start'
        ? 'Start'
        : terrain === 0
          ? 'Wall'
          : (TERRAIN.find(({ cost }) => cost === terrain)?.name ?? 'Terrain')
  return (
    <div
      ref={(node) => {
        if (node) register.set(id, node)
        else register.delete(id)
      }}
      role="gridcell"
      className="cell"
      data-cell={id}
      data-terrain={terrain}
      data-marker={marker}
      aria-colindex={col + 1}
      aria-label={`Row ${row + 1}, column ${col + 1}, ${name}${terrain > 1 ? ', cost ' + terrain : ''}`}
      tabIndex={focused ? 0 : -1}
    >
      {marker &&
        (playful ? (
          <img src={marker === 'start' ? panda : bamboo} alt="" draggable={false} />
        ) : (
          <span className="marker" />
        ))}
    </div>
  )
})

const GridCells = memo(function GridCells({
  grid,
  focused,
  register,
  playful,
}: {
  grid: Grid
  focused: number
  register: Map<number, HTMLDivElement>
  playful: boolean
}) {
  return Array.from({ length: grid.rows }, (_, row) => (
    <div className="grid-row" role="row" aria-rowindex={row + 1} key={row}>
      {Array.from({ length: grid.cols }, (_, col) => {
        const id = idAt(grid, row, col)
        const marker = id === grid.start ? 'start' : id === grid.goal ? 'goal' : undefined
        return (
          <Cell
            key={id}
            id={id}
            row={row}
            col={col}
            marker={marker}
            terrain={grid.cells[id]}
            focused={id === focused}
            register={register}
            playful={playful && !!marker}
          />
        )
      })}
    </div>
  ))
})

type Drag = { pointer: number; tool: Tool; last: number | null }

export const Board = memo(
  forwardRef<BoardHandle, Props>(function Board(
    { grid, tool, onEdit, locked, algorithm, playful },
    ref,
  ) {
    const elements = useRef(new Map<number, HTMLDivElement>())
    const overlay = useRef<SVGPolylineElement>(null)
    const trace = useRef<{ dirty: Set<number>; focus?: number; route: string[] }>({
      dirty: new Set(),
      route: [],
    })
    const drag = useRef<Drag | null>(null)
    const gridSurface = useRef<HTMLDivElement>(null)
    const focusRequest = useRef<number | null>(null)
    const [focus, setFocus] = useState(grid.start)
    const [zoom, setZoom] = useState(0)
    const [pan, setPan] = useState(false)
    const currentFocus = Math.min(focus, grid.cells.length - 1)

    const releasePointer = useCallback(() => {
      const pointer = drag.current?.pointer
      if (pointer === undefined) return
      drag.current = null
      if (gridSurface.current?.hasPointerCapture(pointer))
        gridSurface.current.releasePointerCapture(pointer)
    }, [])

    useImperativeHandle(
      ref,
      () => ({
        draw: (frame) => paintTrace(frame, elements.current, overlay.current, trace.current, grid),
        releasePointer,
      }),
      [grid, releasePointer],
    )

    useLayoutEffect(() => {
      if (focusRequest.current !== null) elements.current.get(focusRequest.current)?.focus()
      focusRequest.current = null
    }, [currentFocus])

    useLayoutEffect(() => {
      if (locked) releasePointer()
    }, [locked, releasePointer])

    function hit(event: PointerEvent<HTMLDivElement>) {
      const box = event.currentTarget.getBoundingClientRect()
      const row = Math.floor(((event.clientY - box.top) / box.height) * grid.rows)
      const col = Math.floor(((event.clientX - box.left) / box.width) * grid.cols)
      return row >= 0 && row < grid.rows && col >= 0 && col < grid.cols
        ? idAt(grid, row, col)
        : null
    }

    function lift(event: PointerEvent<HTMLDivElement>, commit: boolean) {
      const current = drag.current
      if (!current || current.pointer !== event.pointerId) return
      const id = hit(event)
      if (commit && id !== null && !locked) {
        const endpoint = current.tool === 'start' || current.tool === 'goal'
        const from = current.last ?? id
        if (endpoint || from !== id) onEdit(current.tool, endpoint ? [id] : stroke(grid, from, id))
      }
      drag.current = null
      if (event.currentTarget.hasPointerCapture(event.pointerId))
        event.currentTarget.releasePointerCapture(event.pointerId)
    }

    function key(event: KeyboardEvent<HTMLDivElement>) {
      const cell = event.target as HTMLElement
      if (cell.dataset.cell === undefined) return
      const id = Number(cell.dataset.cell)
      const row = rowOf(grid, id)
      const col = colOf(grid, id)
      const keys: Record<string, number> = {
        ArrowLeft: col > 0 ? id - 1 : id,
        ArrowRight: col < grid.cols - 1 ? id + 1 : id,
        ArrowUp: row > 0 ? id - grid.cols : id,
        ArrowDown: row < grid.rows - 1 ? id + grid.cols : id,
        Home: event.ctrlKey ? 0 : id - col,
        End: event.ctrlKey ? grid.cells.length - 1 : id - col + grid.cols - 1,
      }
      if (Object.hasOwn(keys, event.key)) {
        event.preventDefault()
        const next = keys[event.key]
        if (next !== id) {
          focusRequest.current = next
          setFocus(next)
        }
      } else if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault()
        if (!locked) onEdit(tool, [id])
      }
    }

    return (
      <>
        <div className="map-heading">
          <h2>
            <Grid3X3 size={17} aria-hidden="true" /> Visualization grid
          </h2>
          <div className="map-actions" aria-label="Grid view">
            <span className="map-dimensions">
              {grid.cols} × {grid.rows}
            </span>
            {zoom > 0 && (
              <button
                type="button"
                className="icon-btn"
                aria-label="Pan grid"
                aria-pressed={pan}
                title="Pan grid"
                onClick={() => setPan(!pan)}
              >
                <Hand size={15} />
              </button>
            )}
            {zoom > 0 && (
              <button
                type="button"
                className="icon-btn"
                aria-label="Fit grid"
                title="Fit grid"
                onClick={() => {
                  setZoom(0)
                  setPan(false)
                }}
              >
                <Maximize size={14} />
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              aria-label="Zoom out"
              title="Zoom out"
              disabled={zoom === 0}
              onClick={() => {
                setZoom(zoom - 1)
                if (zoom === 1) setPan(false)
              }}
            >
              <Minus size={15} />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Zoom in"
              title="Zoom in"
              disabled={zoom === 3}
              onClick={() => setZoom(zoom + 1)}
            >
              <Plus size={15} />
            </button>
          </div>
        </div>
        <p id="grid-help" className="sr-only">
          Use arrow keys to move. Press Enter or Space to apply the selected tool. Drag markers to
          move them with a pointer.
        </p>
        <div className="map-stage">
          <div className="board-scroll">
            <div
              className="board"
              ref={gridSurface}
              role="grid"
              aria-label="Pathfinding map"
              aria-rowcount={grid.rows}
              aria-colcount={grid.cols}
              aria-describedby="grid-help"
              aria-readonly={locked}
              data-pan={pan || undefined}
              style={
                {
                  '--cols': grid.cols,
                  '--rows': grid.rows,
                  '--min-cell': zoom ? 14 + zoom * 6 + 'px' : '0px',
                } as CSSProperties
              }
              onKeyDown={key}
              onFocus={(event) => {
                const id = (event.target as HTMLElement).dataset.cell
                if (id !== undefined) setFocus(Number(id))
              }}
              onPointerDown={(event) => {
                if (locked || pan || drag.current || event.button !== 0) return
                const id = hit(event)
                if (id === null) return
                event.preventDefault()
                const action = id === grid.start ? 'start' : id === grid.goal ? 'goal' : tool
                drag.current = { pointer: event.pointerId, tool: action, last: id }
                event.currentTarget.setPointerCapture(event.pointerId)
                if (event.pointerType === 'mouse')
                  elements.current.get(id)?.focus({ preventScroll: true })
                if (action !== 'start' && action !== 'goal') onEdit(action, [id])
              }}
              onPointerMove={(event) => {
                const current = drag.current
                if (locked || !current || current.pointer !== event.pointerId) return
                const id = hit(event)
                if (id === current.last) return
                const from = current.last ?? id
                current.last = id
                if (
                  id !== null &&
                  from !== null &&
                  current.tool !== 'start' &&
                  current.tool !== 'goal'
                ) {
                  onEdit(current.tool, stroke(grid, from, id))
                }
              }}
              onPointerUp={(event) => lift(event, true)}
              onPointerCancel={(event) => lift(event, false)}
              onLostPointerCapture={(event) => lift(event, false)}
            >
              <GridCells
                grid={grid}
                focused={currentFocus}
                register={elements.current}
                playful={playful}
              />
              <svg
                aria-hidden="true"
                className="route-overlay"
                viewBox={`0 0 ${grid.cols} ${grid.rows}`}
                preserveAspectRatio="none"
              >
                <polyline ref={overlay} />
              </svg>
            </div>
          </div>
        </div>
        <div className="legend" aria-label="Map legend">
          <span>
            <i className="key key-start" />
            Start
          </span>
          <span>
            <i className="key key-goal" />
            Destination
          </span>
          <span>
            <i className="key key-wall" />
            Wall
          </span>
          <span>
            <i className="key key-weight" />
            Weighted
          </span>
          <span>
            <i className="key key-frontier" />
            Frontier
          </span>
          <span>
            <i className="key key-visited" />
            Explored
          </span>
          <span>
            <i className="key key-path" />
            Path
          </span>
          {algorithm === 'jps' && (
            <span>
              <i className="key key-jump" />
              Jump point
            </span>
          )}
          {algorithm === 'bidirectional' && (
            <>
              <span>
                <i className="key key-backward" />
                Backward
              </span>
              <span>
                <Crosshair size={12} />
                Meeting point
              </span>
            </>
          )}
        </div>
      </>
    )
  }),
)
