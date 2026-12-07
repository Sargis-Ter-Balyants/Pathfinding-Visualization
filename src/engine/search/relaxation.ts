import { neighbors, stepCost, type Grid } from '../grid.ts'
import { backtrace } from './core.ts'
import type { Outcome, SearchChange, SearchStep, Solver } from './types.ts'

export type Edge = readonly [from: number, to: number, cost: number]

export function* bellmanFordGraph(
  count: number,
  edges: readonly Edge[],
  start: number,
  goal: number,
): Generator<SearchStep, Outcome> {
  const distance = new Float64Array(count).fill(Infinity)
  const parents = new Int32Array(count).fill(-1)
  distance[start] = 0
  yield { changes: [{ node: start, kind: 'mark' }], line: 0 }
  for (let pass = 1; pass < count; pass++) {
    let improved = false
    for (let offset = 0; offset < edges.length; offset += 128) {
      const changes: SearchChange[] = []
      const limit = Math.min(offset + 128, edges.length)
      for (let i = offset; i < limit; i++) {
        const [from, to, cost] = edges[i]
        const candidate = distance[from] + cost
        if (candidate >= distance[to]) continue
        if (distance[to] === Infinity) changes.push({ node: to, kind: 'mark' })
        distance[to] = candidate
        parents[to] = from
        improved = true
      }
      yield { changes, checked: limit - offset, detail: 'Relaxation pass ' + pass, line: 2 }
    }
    if (!improved) break
  }
  for (let offset = 0; offset < edges.length; offset += 128) {
    const limit = Math.min(offset + 128, edges.length)
    for (let i = offset; i < limit; i++) {
      const [from, to, cost] = edges[i]
      if (distance[from] + cost < distance[to]) return { status: 'negative-cycle' }
    }
    yield { checked: limit - offset, detail: 'Checking for negative cycles', line: 3 }
  }
  return distance[goal] === Infinity ? {} : { path: backtrace(parents, start, goal) }
}

export function* floydWarshallGraph(
  count: number,
  edges: readonly Edge[],
  start: number,
  goal: number,
): Generator<SearchStep, Outcome> {
  const distances = new Float64Array(count * count).fill(Infinity)
  const next = new Int32Array(count * count).fill(-1)
  for (let node = 0; node < count; node++) {
    distances[node * count + node] = 0
    next[node * count + node] = node
  }
  for (const [from, to, cost] of edges) {
    const index = from * count + to
    if (cost >= distances[index]) continue
    distances[index] = cost
    next[index] = to
  }
  yield { line: 0 }
  for (let via = 0; via < count; via++) {
    const viaRow = via * count
    let checked = 0
    for (let from = 0; from < count; from++) {
      const fromRow = from * count
      const prefix = distances[fromRow + via]
      if (prefix === Infinity) continue
      for (let to = 0; to < count; to++) {
        checked++
        const index = fromRow + to
        const candidate = prefix + distances[viaRow + to]
        if (candidate >= distances[index]) continue
        distances[index] = candidate
        next[index] = next[fromRow + via]
      }
    }
    yield {
      changes: [{ node: via, kind: 'mark' }],
      checked,
      detail: `Intermediate vertex ${via + 1} / ${count}`,
      line: 2,
    }
  }
  for (let via = 0; via < count; via++) {
    if (
      distances[via * count + via] < 0 &&
      distances[start * count + via] < Infinity &&
      distances[via * count + goal] < Infinity
    )
      return { status: 'negative-cycle' }
  }
  if (next[start * count + goal] === -1) return {}
  const path = [start]
  while (path.at(-1) !== goal && path.length < count) path.push(next[path.at(-1)! * count + goal])
  if (path.at(-1) !== goal) throw new Error('All-pairs next-hop matrix contains a cycle')
  return { path }
}

export function relaxation(mode: 'bellman' | 'floyd'): Solver {
  return function* (grid: Grid) {
    const nodes: number[] = []
    const index = new Int32Array(grid.cells.length).fill(-1)
    const edges: Edge[] = []
    for (let node = 0; node < grid.cells.length; node++) {
      if (!grid.cells[node]) continue
      index[node] = nodes.length
      nodes.push(node)
    }
    for (const node of nodes) {
      for (const to of neighbors(grid, node))
        edges.push([index[node], index[to], stepCost(grid, node, to)])
    }
    const solve = mode === 'bellman' ? bellmanFordGraph : floydWarshallGraph
    const stream = solve(nodes.length, edges, index[grid.start], index[grid.goal])
    for (let next = stream.next(); ; next = stream.next()) {
      if (next.done) {
        const { path, status } = next.value
        return { path: path?.map((node) => nodes[node]), status }
      }
      const { changes, ...step } = next.value
      yield {
        ...step,
        changes: changes?.map((change) => ({ ...change, node: nodes[change.node] })),
      }
    }
  }
}
