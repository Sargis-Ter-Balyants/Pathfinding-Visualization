import { assertGrid, pathCost, type Grid } from '../grid.ts'
import { compatibility, registry, type AlgorithmId } from './registry.ts'
import type { SearchResult, SearchStats, SearchStep } from './types.ts'

export function newStats(): SearchStats {
  return { discovered: 0, expanded: 0, examined: 0, maxFrontier: 0, jumps: 0, computeMs: 0 }
}

// The stream owns a grid snapshot and records processing time per advance.
// It retains only counters, the solver's working state, and the current step.
export function createSearch(
  grid: Grid,
  algorithm: AlgorithmId,
  seed = '',
  clock: () => number = () => performance.now(),
) {
  const began = clock()
  assertGrid(grid)
  const definition = registry.get(algorithm)
  if (!definition) throw new RangeError('Unknown search algorithm')
  const problem = compatibility(definition, grid)
  if (problem) throw new RangeError(problem)
  const snapshot = { ...grid, cells: grid.cells.slice() }
  const stream = definition.solve(snapshot, seed)
  const seen = new Uint8Array(snapshot.cells.length)
  const stats = newStats()
  stats.computeMs = clock() - began
  let result: SearchResult | undefined

  return {
    get stats(): Readonly<SearchStats> {
      return stats
    },
    next(): IteratorResult<SearchStep, SearchResult> {
      if (result) return { done: true, value: result }
      const started = clock()
      const step = stream.next()
      if (!step.done) {
        for (const change of step.value.changes ?? []) {
          if (change.kind === 'expand') stats.expanded++
          if (!seen[change.node]) {
            seen[change.node] = 1
            stats.discovered++
          }
        }
        stats.examined += step.value.checked ?? 0
        stats.jumps += step.value.jumps ?? 0
        stats.maxFrontier = Math.max(stats.maxFrontier, step.value.frontier ?? 0)
        stats.computeMs += clock() - started
        return step
      }
      const { path = [], status, meeting, waypoints } = step.value
      const cost = path.length ? pathCost(snapshot, path) : null
      if (cost === Infinity) throw new Error('Algorithm produced an illegal route')
      stats.computeMs += clock() - started
      result = {
        status: status ?? (path.length ? 'found' : 'no-path'),
        path,
        length: path.length ? path.length - 1 : null,
        cost,
        stats: { ...stats },
        meeting,
        waypoints,
      }
      return { done: true, value: result }
    },
  }
}

export function runSearch(grid: Grid, algorithm: AlgorithmId, seed?: string): SearchResult {
  const search = createSearch(grid, algorithm, seed)
  for (let item = search.next(); ; item = search.next()) if (item.done) return item.value
}
