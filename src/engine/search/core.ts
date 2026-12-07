import { distance, lineOfSight, neighbors, stepCost, type Grid } from '../grid.ts'
import { MinHeap } from './heap.ts'
import type { SearchChange, Solver } from './types.ts'

export const EPSILON = 1e-10

export function backtrace(parents: Int32Array, start: number, goal: number): number[] {
  const path: number[] = []
  for (let node = goal; node >= 0 && path.length < parents.length; node = parents[node]) {
    path.push(node)
    if (node === start) return path.reverse()
  }
  throw new Error('Search parent chain does not connect to the source')
}

export function orderedSearch(depthFirst: boolean): Solver {
  return function* (grid) {
    const { start, goal, cells } = grid
    const parents = new Int32Array(cells.length).fill(-1)
    parents[start] = start
    const frontier = [start]
    let head = 0
    yield { changes: [{ node: start, kind: 'discover' }], frontier: 1, line: 0 }
    while (head < frontier.length) {
      const node = depthFirst ? frontier.pop()! : frontier[head++]
      const changes: SearchChange[] = [{ node, kind: 'expand' }]
      let checked = 0
      if (node !== goal) {
        const adjacent = [...neighbors(grid, node)]
        if (depthFirst) adjacent.reverse()
        for (const next of adjacent) {
          checked++
          if (parents[next] !== -1) continue
          parents[next] = node
          frontier.push(next)
          changes.push({ node: next, kind: 'discover' })
        }
      }
      yield { changes, checked, frontier: frontier.length - head, line: node === goal ? 3 : 2 }
      if (node === goal) return { path: backtrace(parents, start, goal) }
    }
    return {}
  }
}

export function bestFirst(mode: 'dijkstra' | 'astar' | 'greedy' | 'theta'): Solver {
  const theta = mode === 'theta'
  const greedy = mode === 'greedy'
  return function* (grid) {
    const { cells, start, goal } = grid
    const cost = new Float64Array(cells.length).fill(Infinity)
    const parents = new Int32Array(cells.length).fill(-1)
    const pending = new Uint8Array(cells.length)
    const closed = new Uint8Array(cells.length)
    const queue = new MinHeap()
    let frontier = 1
    const priority = (node: number, g: number) => {
      if (mode === 'dijkstra') return g
      const h = distance(grid, node, goal)
      return greedy ? h : g + h
    }
    cost[start] = 0
    parents[start] = start
    pending[start] = 1
    queue.push(start, priority(start, 0), 0)
    yield { changes: [{ node: start, kind: 'discover' }], frontier, line: 0 }
    while (queue.size) {
      const { node, cost: entryCost } = queue.pop()!
      if (entryCost !== cost[node]) continue
      pending[node] = 0
      closed[node] = 1
      frontier--
      const changes: SearchChange[] = [{ node, kind: 'expand' }]
      let checked = 0
      if (node !== goal) {
        for (const next of neighbors(grid, node)) {
          checked++
          if ((greedy && parents[next] !== -1) || (theta && closed[next])) continue
          let parent = node
          let tentative = cost[node] + stepCost(grid, node, next)
          if (theta && lineOfSight(grid, parents[node], next)) {
            const shortcut = cost[parents[node]] + distance(grid, parents[node], next)
            if (shortcut <= tentative + EPSILON) {
              parent = parents[node]
              tentative = shortcut
            }
          }
          if (tentative >= cost[next] - EPSILON) continue
          cost[next] = tentative
          parents[next] = parent
          queue.push(next, priority(next, tentative), tentative)
          if (!pending[next]) {
            pending[next] = 1
            frontier++
            changes.push({ node: next, kind: 'discover' })
          }
        }
      }
      yield { changes, checked, frontier, line: node === goal ? 3 : 2 }
      if (node === goal) return { path: backtrace(parents, start, goal) }
    }
    return {}
  }
}

function wave(size: number, origin: number, side: 'forward' | 'backward') {
  const depths = new Int32Array(size).fill(-1)
  const parents = new Int32Array(size).fill(-1)
  depths[origin] = 0
  parents[origin] = origin
  return { queue: [origin], head: 0, depths, parents, side }
}

export function* bidirectional(grid: Grid): ReturnType<Solver> {
  const { start, goal, cells } = grid
  if (start === goal) return { path: [start], meeting: start }
  const from = wave(cells.length, start, 'forward')
  const to = wave(cells.length, goal, 'backward')
  let meeting = -1
  let best = Infinity
  yield {
    changes: [
      { node: start, kind: 'discover', side: 'forward' },
      { node: goal, kind: 'discover', side: 'backward' },
    ],
    frontier: 2,
    line: 0,
  }
  while (from.head < from.queue.length && to.head < to.queue.length) {
    const depthFrom = from.depths[from.queue[from.head]]
    const depthTo = to.depths[to.queue[to.head]]
    if (depthFrom + depthTo >= best) break
    const current = depthFrom <= depthTo ? from : to
    const other = current === from ? to : from
    const node = current.queue[current.head++]
    const changes: SearchChange[] = [{ node, kind: 'expand', side: current.side }]
    let checked = 0
    for (const next of neighbors(grid, node)) {
      checked++
      if (current.depths[next] !== -1) continue
      current.depths[next] = current.depths[node] + 1
      current.parents[next] = node
      current.queue.push(next)
      changes.push({ node: next, kind: 'discover', side: current.side })
      const overlap = current.depths[next] + other.depths[next]
      if (other.depths[next] !== -1 && overlap < best) {
        best = overlap
        meeting = next
      }
    }
    yield {
      changes,
      checked,
      frontier: from.queue.length - from.head + to.queue.length - to.head,
      line: 1,
    }
  }
  if (meeting < 0) return {}
  yield { changes: [{ node: meeting, kind: 'meet' }], line: 3 }
  return {
    path: [
      ...backtrace(from.parents, start, meeting),
      ...backtrace(to.parents, goal, meeting).reverse().slice(1),
    ],
    meeting,
  }
}
