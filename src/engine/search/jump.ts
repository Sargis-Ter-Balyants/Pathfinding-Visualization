import {
  colOf,
  DIAGONAL,
  distance,
  idAt,
  isStepOpen,
  openAt,
  ORTHOGONAL,
  rowOf,
  type Direction,
  type Grid,
} from '../grid.ts'
import { backtrace, EPSILON } from './core.ts'
import { MinHeap } from './heap.ts'
import type { SearchChange, Solver } from './types.ts'

// Straight arrivals may acquire forced side and forward-diagonal neighbors.
// A legal diagonal arrival already proves its two adjacent side cells are open.
function* forced(
  grid: Grid,
  row: number,
  col: number,
  dr: number,
  dc: number,
): Generator<Direction> {
  for (const sign of [-1, 1]) {
    const sr = dc * sign
    const sc = dr * sign
    if (openAt(grid, row + sr, col + sc) && !openAt(grid, row - dr + sr, col - dc + sc)) {
      yield [sr, sc]
      if (isStepOpen(grid, row, col, dr + sr, dc + sc)) yield [dr + sr, dc + sc]
    }
  }
}

function* directions(grid: Grid, node: number, parent: number): Generator<Direction> {
  if (parent === -1) {
    yield* ORTHOGONAL
    yield* DIAGONAL
    return
  }
  const row = rowOf(grid, node)
  const col = colOf(grid, node)
  const dr = Math.sign(row - rowOf(grid, parent))
  const dc = Math.sign(col - colOf(grid, parent))
  yield [dr, dc]
  if (dr && dc) {
    yield [dr, 0]
    yield [0, dc]
  } else {
    yield* forced(grid, row, col, dr, dc)
  }
}

function extend(grid: Grid, route: readonly number[]) {
  const path = [route[0]]
  for (let index = 1; index < route.length; index++) {
    let row = rowOf(grid, route[index - 1])
    let col = colOf(grid, route[index - 1])
    const endRow = rowOf(grid, route[index])
    const endCol = colOf(grid, route[index])
    const dr = Math.sign(endRow - row)
    const dc = Math.sign(endCol - col)
    while (row !== endRow || col !== endCol) {
      row += dr
      col += dc
      path.push(idAt(grid, row, col))
    }
  }
  return path
}

export function* jumpPoint(grid: Grid): ReturnType<Solver> {
  const { start, goal, cells } = grid
  const parent = new Int32Array(cells.length).fill(-1)
  const scores = new Float64Array(cells.length).fill(Infinity)
  const open = new Uint8Array(cells.length)
  const heap = new MinHeap()
  let frontier = 1
  let checked = 0
  scores[start] = 0
  open[start] = 1
  heap.push(start, distance(grid, start, goal), 0)
  yield { changes: [{ node: start, kind: 'discover' }], frontier, line: 0 }

  function jump(row: number, col: number, dr: number, dc: number): number {
    while (isStepOpen(grid, row, col, dr, dc)) {
      checked++
      row += dr
      col += dc
      const node = idAt(grid, row, col)
      if (node === goal) return node
      if (dr && dc) {
        if (jump(row, col, dr, 0) >= 0 || jump(row, col, 0, dc) >= 0) return node
      } else if (!forced(grid, row, col, dr, dc).next().done) {
        return node
      }
    }
    return -1
  }

  while (heap.size) {
    const { node, cost } = heap.pop()!
    if (cost !== scores[node]) continue
    open[node] = 0
    frontier--
    if (node === goal) {
      yield { changes: [{ node, kind: 'expand' }], frontier, line: 4 }
      const waypoints = backtrace(parent, start, goal)
      return { path: extend(grid, waypoints), waypoints }
    }
    const changes: SearchChange[] = [{ node, kind: 'expand' }]
    let jumps = 0
    checked = 0
    for (const [dr, dc] of directions(grid, node, parent[node])) {
      const next = jump(rowOf(grid, node), colOf(grid, node), dr, dc)
      if (next < 0) continue
      const candidate = cost + distance(grid, node, next)
      if (candidate >= scores[next] - EPSILON) continue
      scores[next] = candidate
      parent[next] = node
      heap.push(next, candidate + distance(grid, next, goal), candidate)
      if (!open[next]) {
        open[next] = 1
        frontier++
        jumps++
        changes.push({ node: next, kind: 'jump' })
      }
    }
    yield { changes, checked, frontier, jumps, line: 2 }
  }
  return {}
}
