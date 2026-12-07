import {
  ArrowRight,
  ChevronDown,
  CircleDot,
  Eraser,
  Flag,
  Layers3,
  MousePointer2,
  Palette,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Square,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { GRID_SIZES, MOVEMENTS, TERRAIN, type Grid, type Movement } from '../engine/grid.ts'
import { MAP_PRESETS, type MapPreset } from '../engine/maps.ts'
import type { Tool } from '../engine/editor.ts'
import { ALGORITHMS, type AlgorithmId } from '../engine/search/registry.ts'

export const SPEEDS = [
  [8, 'Slow'],
  [60, 'Normal'],
  [160, 'Fast'],
  [420, 'Turbo'],
] as const

const tools = [
  { id: 'wall', name: 'Wall', icon: Square },
  { id: 'erase', name: 'Erase', icon: Eraser },
  { id: 'weight', name: 'Terrain', icon: Layers3 },
  { id: 'start', name: 'Start', icon: CircleDot },
  { id: 'goal', name: 'Goal', icon: Flag },
] satisfies { id: Tool; name: string; icon: typeof Eraser }[]

type Props = {
  grid: Grid
  algorithm: AlgorithmId
  speed: number
  preset: MapPreset
  seed: string
  density: number
  tool: Tool
  weight: number
  locked: boolean
  onAlgorithm: (id: AlgorithmId) => void
  onMovement: (mode: Movement) => void
  onSize: (cols: number, rows: number) => void
  onSpeed: (speed: number) => void
  onPreset: (preset: MapPreset) => void
  onSeed: (seed: string) => void
  onDensity: (density: number) => void
  onGenerate: () => void
  onTool: (tool: Tool) => void
  onWeight: (cost: number) => void
  onClearWalls: () => void
  onReset: () => void
}

function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{name}</span>
      {children}
    </label>
  )
}

function ConfigGroup({
  name,
  icon: Icon,
  children,
}: {
  name: string
  icon: typeof Eraser
  children: ReactNode
}) {
  const [initiallyOpen] = useState(() => !matchMedia('(max-width: 650px)').matches)
  return (
    <details className="config-group" open={initiallyOpen}>
      <summary>
        <Icon size={14} />
        {name}
        <ChevronDown size={14} />
      </summary>
      <div className="config-section">{children}</div>
    </details>
  )
}

export function Controls(props: Props) {
  const { grid, locked } = props
  return (
    <aside className="control-panel panel" aria-labelledby="controls-heading">
      <div className="panel-heading">
        <h2 id="controls-heading">
          <SlidersHorizontal size={17} /> Configuration
        </h2>
      </div>
      <div className="config-section">
        <Field name="Algorithm">
          <select
            value={props.algorithm}
            onChange={(e) => props.onAlgorithm(e.target.value as AlgorithmId)}
          >
            {ALGORITHMS.map((algorithm) => (
              <option key={algorithm.id} value={algorithm.id}>
                {algorithm.name}
                {algorithm.id === 'aco' ? ' · Experimental' : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field name="Grid size">
          <select
            value={grid.cols + ',' + grid.rows}
            onChange={(e) => {
              const [cols, rows] = e.target.value.split(',').map(Number)
              props.onSize(cols, rows)
            }}
          >
            {GRID_SIZES.map(([cols, rows]) => (
              <option key={cols} value={cols + ',' + rows}>
                {cols} × {rows}
              </option>
            ))}
          </select>
        </Field>
        <Field name="Movement">
          <select
            value={grid.movement}
            onChange={(e) => props.onMovement(e.target.value as Movement)}
          >
            {Object.entries(MOVEMENTS).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </Field>
        <Field name="Playback speed">
          <select value={props.speed} onChange={(e) => props.onSpeed(Number(e.target.value))}>
            {SPEEDS.map(([steps, name]) => (
              <option key={steps} value={steps}>
                {name}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <ConfigGroup name="Map generator" icon={Shuffle}>
        <Field name="Preset">
          <select
            value={props.preset}
            onChange={(e) => props.onPreset(e.target.value as MapPreset)}
          >
            {Object.entries(MAP_PRESETS).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </Field>
        {props.preset !== 'empty' && (
          <Field name="Seed">
            <input
              type="text"
              value={props.seed}
              onChange={(e) => props.onSeed(e.target.value)}
              maxLength={48}
            />
          </Field>
        )}
        {props.preset === 'random' && (
          <label className="field range-field">
            <span>
              Obstacle density <output>{Math.round(props.density * 100)}%</output>
            </span>
            <input
              type="range"
              min={5}
              max={65}
              value={Math.round(props.density * 100)}
              onChange={(e) => props.onDensity(Number(e.target.value) / 100)}
            />
          </label>
        )}
        <button className="button generate-button" type="button" onClick={props.onGenerate}>
          Generate map <ArrowRight size={15} />
        </button>
      </ConfigGroup>

      <ConfigGroup name="Edit tools" icon={MousePointer2}>
        <div className="edit-tools" role="group" aria-label="Editing tools">
          {tools.map(({ id, name, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className="tool-btn"
              disabled={locked}
              aria-pressed={id === props.tool}
              onClick={() => props.onTool(id)}
            >
              <Icon size={15} />
              {name}
            </button>
          ))}
        </div>
        {props.tool === 'weight' && (
          <Field name="Terrain brush">
            <select
              value={props.weight}
              disabled={locked}
              onChange={(e) => props.onWeight(Number(e.target.value))}
            >
              {TERRAIN.filter(({ cost }) => cost > 1).map(({ name, cost }) => (
                <option key={cost} value={cost}>
                  {name} · {cost}×
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="map-buttons">
          <button className="subtle-btn" type="button" onClick={props.onClearWalls}>
            <Eraser size={14} /> Clear walls
          </button>
          <button className="subtle-btn" type="button" onClick={props.onReset}>
            <RotateCcw size={14} /> Reset map
          </button>
        </div>
      </ConfigGroup>
    </aside>
  )
}

export function MarkerToggle({ checked, toggle }: { checked: boolean; toggle: () => void }) {
  return (
    <button type="button" className="button" aria-pressed={checked} onClick={toggle}>
      <Palette size={16} /> Panda & bamboo markers
    </button>
  )
}
