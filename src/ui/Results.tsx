import {
  Activity,
  Binary,
  BookOpen,
  ChevronDown,
  Circle,
  CircleAlert,
  CircleCheck,
  Clock3,
  Code2,
  GitBranch,
  Layers3,
  Route,
  Timer,
  Waypoints,
} from 'lucide-react'
import { MOVEMENTS, type Grid } from '../engine/grid.ts'
import type { PlaybackSnapshot, Phase } from '../engine/playback.ts'
import { registry, type AlgorithmId } from '../engine/search/registry.ts'

const number = new Intl.NumberFormat('en', { maximumFractionDigits: 2 })
const format = (value: number | null | undefined) => (value == null ? '—' : number.format(value))
export const STATUS: Record<Phase, string> = {
  idle: 'Ready to visualize',
  search: 'Exploring',
  path: 'Drawing route',
  paused: 'Paused',
  completed: 'Path found',
  'no-path': 'No path found',
  exhausted: 'Search budget exhausted',
  stopped: 'Stopped',
  error: 'Search error',
}

export function SearchStatus({ state }: { state: PlaybackSnapshot }) {
  const Icon =
    state.phase === 'completed'
      ? CircleCheck
      : ['no-path', 'exhausted', 'error'].includes(state.phase)
        ? CircleAlert
        : Circle
  const detail =
    state.phase === 'no-path'
      ? 'The destination is unreachable with these movement rules.'
      : state.phase === 'exhausted'
        ? 'The ants did not find a route within the iteration limit.'
        : state.detail
  const summary =
    state.phase === 'completed' && state.result
      ? ` · ${state.result.length} segments · Cost ${format(state.result.cost)}`
      : ''
  return (
    <div className="workspace-status" data-phase={state.phase}>
      <div role="status">
        <Icon size={13} aria-hidden="true" />
        <span>
          {STATUS[state.phase]}
          {summary}
        </span>
      </div>
      {detail && <span className="status-detail">{detail}</span>}
    </div>
  )
}

export function Statistics({
  state,
  algorithm,
}: {
  state: PlaybackSnapshot
  algorithm: AlgorithmId
}) {
  const metric = registry.get(algorithm)!.metric
  const { stats, result, phase } = state
  const value = (counter: number) => (phase === 'idle' ? null : counter)
  const metrics = [
    ...(metric === 'pivot'
      ? [{ name: 'Matrix pivots', amount: value(stats.discovered), icon: Layers3 }]
      : [{ name: 'Discovered', amount: value(stats.discovered), icon: Layers3 }]),
    ...(['frontier', 'jumps'].includes(metric)
      ? [{ name: 'Expansions', amount: value(stats.expanded), icon: Activity }]
      : []),
    {
      name:
        metric === 'pivot' ? 'Matrix checks' : metric === 'jumps' ? 'Scan steps' : 'Edges examined',
      amount: value(stats.examined),
      icon: GitBranch,
    },
    ...(['frontier', 'jumps'].includes(metric)
      ? [{ name: 'Peak frontier', amount: value(stats.maxFrontier), icon: Binary }]
      : []),
    ...(metric === 'jumps'
      ? [{ name: 'Jump discoveries', amount: value(stats.jumps), icon: Waypoints }]
      : []),
    {
      name: algorithm === 'theta' ? 'Segments' : 'Path length',
      amount: result?.length,
      icon: Route,
    },
    { name: 'Path cost', amount: result?.cost, icon: Waypoints },
    { name: 'Compute time', amount: value(stats.computeMs), unit: 'ms', icon: Timer },
    { name: 'Playback time', amount: value(state.elapsed), unit: 'ms', icon: Clock3 },
  ]
  return (
    <section className="panel stats-panel" aria-labelledby="statistics-heading">
      <div className="panel-heading">
        <h2 id="statistics-heading">
          <Activity size={17} /> Search statistics
        </h2>
      </div>
      <dl className="metrics">
        {metrics.map(({ name, amount, unit, icon: Icon }) => (
          <div className="metric" key={name}>
            <dt>
              <Icon size={13} aria-hidden="true" />
              {name}
            </dt>
            <dd>
              {format(amount)} {amount != null && unit && <small>{unit}</small>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function AlgorithmPanel({
  algorithm,
  line,
  grid,
}: {
  algorithm: AlgorithmId
  line?: number
  grid: Grid
}) {
  const info = registry.get(algorithm)!
  const heuristics: Record<Grid['movement'], string> = {
    four: 'Manhattan distance',
    eight: 'Octile distance',
    unit: 'Chebyshev distance',
    any: 'Euclidean distance',
  }
  const hint =
    algorithm === 'astar' || algorithm === 'greedy' || algorithm === 'theta' || algorithm === 'jps'
      ? heuristics[algorithm === 'theta' ? 'any' : algorithm === 'jps' ? 'eight' : grid.movement]
      : undefined
  return (
    <aside className="panel algorithm-panel" aria-labelledby="algorithm-heading">
      <div className="panel-heading">
        <h2 id="algorithm-heading">
          <BookOpen size={17} /> Algorithm guide
        </h2>
      </div>
      <div className="algorithm-content">
        <div className="algorithm-category">
          {info.category}
          {info.experimental ? ' · Experimental' : ''}
        </div>
        <h3>{info.name}</h3>
        <p>{info.description}</p>
        <dl className="complexity">
          <div>
            <dt>Time</dt>
            <dd>{info.time}</dd>
          </div>
          <div>
            <dt>Space</dt>
            <dd>{info.space}</dd>
          </div>
        </dl>
        <dl className="algorithm-facts">
          <div>
            <dt>Optimal</dt>
            <dd>{info.optimal}</dd>
          </div>
          <div>
            <dt>Complete</dt>
            <dd>{info.complete}</dd>
          </div>
          <div>
            <dt>Structure</dt>
            <dd>{info.structure}</dd>
          </div>
          {hint && (
            <div>
              <dt>Heuristic</dt>
              <dd>{hint}</dd>
            </div>
          )}
        </dl>
        <div className="pseudocode">
          <h4>
            <Code2 size={15} /> Pseudocode
          </h4>
          <ol>
            {info.code.map((text, index) => (
              <li key={text} data-active={line === index || undefined}>
                <span aria-hidden="true">{index + 1}</span>
                <code>{text}</code>
              </li>
            ))}
          </ol>
        </div>
        <details className="algorithm-details">
          <summary>
            Rules & applications <ChevronDown size={15} />
          </summary>
          <dl>
            <dt>Movement</dt>
            <dd>{info.movement.map((movement) => MOVEMENTS[movement]).join(', ')}</dd>
            <dt>Terrain</dt>
            <dd>{info.weighted ? 'Weighted terrain accepted.' : 'Uniform terrain only.'}</dd>
            <dt>Strength</dt>
            <dd>{info.strength}</dd>
            <dt>Trade-off</dt>
            <dd>{info.tradeoff}</dd>
            <dt>Used for</dt>
            <dd>{info.use}</dd>
          </dl>
        </details>
      </div>
    </aside>
  )
}
