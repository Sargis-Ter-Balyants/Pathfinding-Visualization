import {
  CircleAlert,
  CircleHelp,
  Command,
  Github,
  Moon,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Square,
  Sun,
  X,
  Zap,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { clearWalls, editGrid, type Tool } from '../engine/editor.ts'
import { makeGrid, TERRAIN, type Grid, type Movement } from '../engine/grid.ts'
import { DEFAULT_SEED, demoGrid, generateMap, type MapPreset } from '../engine/maps.ts'
import { browserScheduler, idleSnapshot, Playback } from '../engine/playback.ts'
import { compatibility, registry, type AlgorithmId } from '../engine/search/registry.ts'
import { Board, type BoardHandle } from './Board.tsx'
import { Controls, MarkerToggle } from './Controls.tsx'
import { AlgorithmPanel, SearchStatus, Statistics } from './Results.tsx'

const REPO = 'https://github.com/Sargis-Ter-Balyants/Pathfinding-Visualization'
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function savedTheme() {
  try {
    return localStorage.getItem('pathfinding-theme') === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function App() {
  const [grid, setGrid] = useState(demoGrid)
  const gridRef = useRef(grid)
  const board = useRef<BoardHandle>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [algorithm, setAlgorithm] = useState<AlgorithmId>('astar')
  const [state, setState] = useState(idleSnapshot)
  const [theme, setTheme] = useState(savedTheme)
  const [speed, setSpeed] = useState(60)
  const [preset, setPreset] = useState<MapPreset>('backtracking')
  const [seed, setSeed] = useState(DEFAULT_SEED)
  const [density, setDensity] = useState(0.24)
  const [tool, setTool] = useState<Tool>('wall')
  const [weight, setWeight] = useState(3)
  const [playful, setPlayful] = useState(false)
  const playback = useMemo(
    () =>
      new Playback(browserScheduler, (snapshot, frame) => {
        board.current?.draw(frame)
        setState(snapshot)
      }),
    [],
  )
  const restricted = useMemo(() => compatibility(registry.get(algorithm)!, grid), [algorithm, grid])
  const running = state.phase === 'search' || state.phase === 'path'
  const paused = state.phase === 'paused'
  const locked = running || paused

  useEffect(() => () => playback.dispose(), [playback])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document
      .querySelector('meta[name=theme-color]')
      ?.setAttribute('content', theme === 'dark' ? '#0e1220' : '#f4f5fb')
    try {
      localStorage.setItem('pathfinding-theme', theme)
    } catch {
      /* Theme still applies for this session. */
    }
  }, [theme])

  const applyGrid = useCallback(
    (next: Grid, fromEditor = false) => {
      if (!fromEditor) board.current?.releasePointer()
      playback.reset()
      gridRef.current = next
      setGrid(next)
    },
    [playback],
  )

  const edit = useCallback(
    (action: Tool, points: readonly number[]) => {
      if (playback.active) return
      const next = editGrid(gridRef.current, action, points, weight)
      if (next !== gridRef.current) applyGrid(next, true)
    },
    [applyGrid, playback, weight],
  )

  function resize(cols: number, rows: number) {
    const next = makeGrid(rows, cols, grid.movement)
    applyGrid({ ...next, revision: grid.revision + 1 })
  }

  function changeMovement(movement: Movement) {
    applyGrid({ ...grid, movement, revision: grid.revision + 1 })
  }

  const run = useCallback(
    (mode: 'play' | 'step' | 'instant') => {
      if (restricted) return
      if (mode === 'instant' && playback.active) playback.finishInstantly()
      else if (mode === 'step' && paused) playback.step()
      else if (!playback.active)
        playback.start(grid, algorithm, seed, mode === 'play' && reducedMotion() ? 'instant' : mode)
    },
    [restricted, playback, paused, grid, algorithm, seed],
  )

  const playPause = useCallback(() => {
    if (running) playback.pause()
    else if (paused) playback.resume()
    else run('play')
  }, [running, paused, playback, run])

  useEffect(() => {
    function globalKey(event: KeyboardEvent) {
      const target = event.target
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.repeat ||
        dialog.current?.open ||
        (target instanceof HTMLElement &&
          target.closest('input,select,button,a,[role=grid],summary,[contenteditable]'))
      )
        return
      if (event.key === '?') dialog.current?.showModal()
      if (event.key.toLowerCase() === 'v') playPause()
      if (event.key.toLowerCase() === 'n' && !running) run('step')
    }
    window.addEventListener('keydown', globalKey)
    return () => window.removeEventListener('keydown', globalKey)
  }, [playPause, run, running])

  function confirmBack(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (
      (gridRef.current.revision !== 0 || playback.active) &&
      !window.confirm('Your current pathfinding work will be lost. Return to AllMighties?')
    ) {
      event.preventDefault()
    }
  }

  return (
    <div className="application">
      <a className="skip-link" href="#visualization">
        Skip to visualization
      </a>
      <header className="site-header">
        <div className="site-header-inner">
          <a className="brand" href="./">
            <img src={import.meta.env.BASE_URL + 'route-mark.svg'} alt="" width={35} height={35} />
            <span>
              Pathfinding <strong>Playground</strong>
            </span>
          </a>
          <nav aria-label="App links">
            <a
              className="allmighties-back"
              href="https://www.allmighties.com/"
              aria-label="Back to AllMighties"
              title="Back to AllMighties"
              onClick={confirmBack}
            ></a>
            <a
              className="nav-link"
              href={REPO}
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub repository"
            >
              <Github size={17} />
              <span>GitHub</span>
            </a>
            <button
              className="icon-btn nav-icon"
              type="button"
              title="Keyboard shortcuts and help"
              aria-label="Keyboard shortcuts and help"
              onClick={() => dialog.current?.showModal()}
            >
              <CircleHelp size={19} />
            </button>
            <button
              className="icon-btn nav-icon"
              type="button"
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </nav>
        </div>
      </header>

      <main className="page-shell">
        <div className="page-intro">
          <h1>Pathfinding Playground</h1>
          <p>Build a map, choose an algorithm, and see how it finds a route.</p>
        </div>
        <div className="workspace">
          <Controls
            grid={grid}
            algorithm={algorithm}
            speed={speed}
            preset={preset}
            seed={seed}
            density={density}
            tool={tool}
            weight={weight}
            locked={locked}
            onAlgorithm={(id) => {
              playback.reset()
              setAlgorithm(id)
            }}
            onMovement={changeMovement}
            onSize={resize}
            onSpeed={(steps) => {
              playback.setSpeed(steps)
              setSpeed(steps)
            }}
            onPreset={setPreset}
            onSeed={setSeed}
            onDensity={setDensity}
            onGenerate={() => applyGrid(generateMap(grid, preset, seed, density))}
            onTool={setTool}
            onWeight={setWeight}
            onClearWalls={() => applyGrid(clearWalls(grid))}
            onReset={() => resize(grid.cols, grid.rows)}
          />

          <div className="main-column">
            <section
              className="panel visualizer"
              aria-label="Visualization"
              tabIndex={-1}
              id="visualization"
            >
              <div className="playback-bar" role="group" aria-label="Playback controls">
                <button
                  type="button"
                  className="button primary"
                  disabled={!!restricted}
                  onClick={playPause}
                  aria-describedby={restricted ? 'incompatible' : undefined}
                >
                  {running ? (
                    <Pause size={16} fill="currentColor" />
                  ) : (
                    <Play size={16} fill="currentColor" />
                  )}
                  {running ? 'Pause' : paused ? 'Resume' : 'Visualize'}
                </button>
                <button
                  type="button"
                  className="button"
                  disabled={running || !!restricted}
                  onClick={() => run('step')}
                >
                  <SkipForward size={16} /> Step
                </button>
                <button
                  type="button"
                  className="button secondary-playback"
                  disabled={!locked}
                  onClick={() => playback.stop()}
                >
                  <Square size={14} /> <span>Stop</span>
                </button>
                <button
                  type="button"
                  className="button secondary-playback"
                  disabled={locked || !state.replayable}
                  onClick={() => playback.replay(reducedMotion() ? 'instant' : 'play')}
                >
                  <RotateCcw size={15} /> <span>Replay</span>
                </button>
                <button
                  type="button"
                  className="button instant-button"
                  disabled={!!restricted}
                  onClick={() => run('instant')}
                >
                  <Zap size={16} /> Instant
                </button>
              </div>
              {restricted && (
                <p className="incompatible" id="incompatible">
                  <CircleAlert size={16} />
                  {restricted}
                </p>
              )}
              <Board
                ref={board}
                grid={grid}
                tool={tool}
                locked={locked}
                algorithm={algorithm}
                playful={playful}
                onEdit={edit}
              />
              <div className="visualizer-footer">
                <SearchStatus state={state} />
                <button
                  type="button"
                  className="subtle-btn clear-trace"
                  onClick={() => playback.reset()}
                  disabled={state.phase === 'idle'}
                >
                  <X size={15} /> Clear search
                </button>
              </div>
            </section>
            <Statistics state={state} algorithm={algorithm} />
          </div>

          <AlgorithmPanel algorithm={algorithm} line={state.line} grid={grid} />
        </div>
      </main>
      <dialog ref={dialog} className="help-dialog" aria-labelledby="help-heading">
        <div className="dialog-heading">
          <h2 id="help-heading">
            <Command size={21} /> Help & shortcuts
          </h2>
          <button
            className="icon-btn"
            type="button"
            aria-label="Close help"
            onClick={() => dialog.current?.close()}
          >
            <X size={19} />
          </button>
        </div>
        <p>
          Draw on the grid with the active tool. Drag the start or destination marker to an open
          cell.
        </p>
        <dl className="shortcuts">
          <div>
            <dt>Move grid focus</dt>
            <dd>
              <kbd>Arrow keys</kbd>
            </dd>
          </div>
          <div>
            <dt>Apply selected tool</dt>
            <dd>
              <kbd>Enter</kbd> or <kbd>Space</kbd>
            </dd>
          </div>
          <div>
            <dt>Play, pause or resume</dt>
            <dd>
              <kbd>V</kbd>
            </dd>
          </div>
          <div>
            <dt>Advance one step</dt>
            <dd>
              <kbd>N</kbd>
            </dd>
          </div>
          <div>
            <dt>Open help</dt>
            <dd>
              <kbd>?</kbd>
            </dd>
          </div>
        </dl>
        <p>
          Each step charges the terrain cost of the cell you enter. In geometric 8-direction mode,
          diagonal steps multiply that cost by √2. Blocked corners prevent diagonals. Theta* charges
          straight-line distance between visible cell centers.
        </p>
        <p className="terrain-costs">
          {TERRAIN.map(({ name, cost }) => name + ' ' + cost + '×').join(' · ')}
        </p>
        <MarkerToggle checked={playful} toggle={() => setPlayful(!playful)} />
      </dialog>
    </div>
  )
}
