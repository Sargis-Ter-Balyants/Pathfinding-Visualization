import type { Grid } from '../grid.ts'

export type Side = 'forward' | 'backward'
export type SearchChange = {
  node: number
  kind: 'discover' | 'expand' | 'mark' | 'jump' | 'meet'
  side?: Side
}
export type SearchStep = {
  changes?: readonly SearchChange[]
  checked?: number
  frontier?: number
  jumps?: number
  detail?: string
  line?: number
}
export type Outcome = {
  path?: number[]
  status?: 'negative-cycle' | 'exhausted'
  meeting?: number
  waypoints?: readonly number[]
}
export type Solver = (grid: Grid, seed: string) => Generator<SearchStep, Outcome>

export type SearchStats = {
  discovered: number
  expanded: number
  examined: number
  maxFrontier: number
  jumps: number
  computeMs: number
}
export type SearchResult = {
  status: 'found' | 'no-path' | 'negative-cycle' | 'exhausted'
  path: readonly number[]
  length: number | null
  cost: number | null
  stats: Readonly<SearchStats>
  meeting?: number
  waypoints?: readonly number[]
}
