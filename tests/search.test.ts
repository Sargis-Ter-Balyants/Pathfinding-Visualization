import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { makeGrid, neighbors, pathCost, type Grid, type Movement } from '../src/engine/grid.ts'
import { generateMap, seededRandom } from '../src/engine/maps.ts'
import { ALGORITHMS, type AlgorithmId } from '../src/engine/search/registry.ts'
import { bellmanFordGraph, floydWarshallGraph, type Edge } from '../src/engine/search/relaxation.ts'
import { createSearch, runSearch } from '../src/engine/search/run.ts'
import type { Outcome, SearchStep } from '../src/engine/search/types.ts'

function edited(
  rows: number,
  cols: number,
  cells: number[],
  start: number,
  goal: number,
  movement: Movement = 'four',
) {
  return { ...makeGrid(rows, cols, movement), start, goal, cells: new Uint8Array(cells) }
}

// Independent O(V²) implementation using coordinate differences and a linear
// minimum-distance scan. It shares no neighbors, heap, or distance heuristic.
function reference(grid: Grid) {
  const { cells, cols, start, goal, movement } = grid
  const costs = Array<number>(cells.length).fill(Infinity)
  const settled = new Set<number>()
  costs[start] = 0
  while (settled.size < cells.length) {
    let current = -1
    for (let i = 0; i < cells.length; i++) {
      if (!settled.has(i) && cells[i] && (current === -1 || costs[i] < costs[current])) current = i
    }
    if (current === -1 || costs[current] === Infinity) return null
    if (current === goal) return costs[current]
    settled.add(current)
    for (let next = 0; next < cells.length; next++) {
      if (!cells[next] || next === current || settled.has(next)) continue
      const dr = Math.abs(Math.trunc(current / cols) - Math.trunc(next / cols))
      const dc = Math.abs((current % cols) - (next % cols))
      if (dr > 1 || dc > 1) continue
      if (
        dr &&
        dc &&
        (movement === 'four' ||
          !cells[current - (current % cols) + (next % cols)] ||
          !cells[next - (next % cols) + (current % cols)])
      )
        continue
      const step = dr && dc && movement === 'eight' ? Math.sqrt(2) : 1
      costs[next] = Math.min(costs[next], costs[current] + step * cells[next])
    }
  }
  return null
}

function agrees(grid: Grid, id: AlgorithmId, expected: number | null) {
  const result = runSearch(grid, id)
  if (expected === null) {
    assert.equal(result.status, 'no-path', id)
    assert.deepEqual(result.path, [])
    assert.equal(result.length, null)
    assert.equal(result.cost, null)
  } else {
    assert.equal(result.status, 'found', id)
    assert.ok(
      Math.abs(result.cost! - expected) < 1e-8,
      id + ' actual cost ' + result.cost + ', expected ' + expected,
    )
    assert.equal(result.cost, pathCost(grid, result.path))
    assert.equal(result.path.length - 1, result.length)
  }
}

test('all algorithms terminate on adjacent, coincident, and isolated endpoints', () => {
  for (const { id, movement } of ALGORITHMS) {
    const mode = movement[0]
    agrees(edited(1, 2, [1, 1], 0, 1, mode), id, 1)
    agrees(edited(1, 1, [1], 0, 0, mode), id, 0)
    const blocked = edited(1, 3, [1, 0, 1], 0, 2, mode)
    if (id === 'aco') assert.equal(runSearch(blocked, id).status, 'exhausted')
    else agrees(blocked, id, null)
  }
})

test('boundaries, empty and invalid inputs, corridors, and immutable snapshots', () => {
  assert.throws(() => makeGrid(0, 3), RangeError)
  assert.throws(() => makeGrid(50, 50), RangeError)
  assert.throws(
    () => runSearch({ ...makeGrid(1, 4), cells: new Uint8Array() }, 'astar'),
    RangeError,
  )
  assert.throws(() => runSearch(edited(1, 2, [0, 1], 0, 1), 'astar'), RangeError)
  assert.throws(() => runSearch({ ...makeGrid(1, 4), start: -1 }, 'astar'), RangeError)
  assert.deepEqual([...neighbors(makeGrid(2, 3), 2)], [5, 1])
  for (const dims of [
    [1, 9],
    [9, 1],
  ] as const) {
    const grid = makeGrid(dims[0], dims[1])
    agrees(grid, 'astar', reference(grid))
  }
  const grid = makeGrid(1, 10)
  const stream = createSearch(grid, 'astar')
  grid.cells.fill(0)
  for (let item = stream.next(); ; item = stream.next()) {
    if (item.done) {
      assert.equal(item.value.status, 'found')
      break
    }
  }
})

test('mode, weighted terrain, and size limits are enforced by the engine', () => {
  assert.throws(() => runSearch(makeGrid(15, 30), 'floyd'), /100 cells/)
  assert.throws(() => runSearch(makeGrid(25, 50), 'aco'), /450 cells/)
  assert.throws(() => runSearch(makeGrid(5, 10), 'jps'), /Requires/)
  assert.throws(() => runSearch(makeGrid(5, 10), 'theta'), /Requires/)
  assert.throws(() => runSearch(makeGrid(5, 10, 'eight'), 'bidirectional'), /Requires/)
  const weights = edited(2, 3, [1, 8, 1, 1, 1, 1], 0, 2)
  for (const id of ['astar', 'dijkstra', 'floyd', 'bellman'] as const) agrees(weights, id, 4)
  for (const id of ['bfs', 'bidirectional'] as const)
    assert.throws(() => runSearch(weights, id), /uniform/)
  const diagonal = edited(2, 2, [1, 1, 1, 1], 0, 3, 'eight')
  agrees(diagonal, 'astar', Math.SQRT2)
  agrees(diagonal, 'jps', Math.SQRT2)
  agrees({ ...diagonal, movement: 'unit' }, 'bfs', 1)
  const corner = edited(2, 2, [1, 0, 0, 1], 0, 3, 'eight')
  agrees(corner, 'jps', null)
  agrees({ ...corner, movement: 'any' }, 'theta', null)
  assert.equal(pathCost(corner, [0, 3]), Infinity)
  assert.equal(pathCost(diagonal, [0, 0, 3]), Infinity)
  assert.equal(pathCost(diagonal, [1, 3]), Infinity)
})

test('optimal searches match an independent reference on seeded maps', () => {
  const random = seededRandom('independent oracle')
  for (let i = 0; i < 900; i++) {
    const grid = makeGrid(2 + Math.floor(random() * 7), 2 + Math.floor(random() * 8))
    const start = Math.floor(random() * grid.cells.length)
    const goal = Math.floor(random() * grid.cells.length)
    for (let node = 0; node < grid.cells.length; node++) {
      grid.cells[node] = random() < (i % 5) * 0.12 ? 0 : 1
    }
    grid.cells[start] = grid.cells[goal] = 1
    const unweighted = {
      ...grid,
      start,
      goal,
      movement: i % 2 ? ('four' as const) : ('unit' as const),
    }
    const equal = reference(unweighted)
    agrees(unweighted, 'bfs', equal)
    agrees(unweighted, 'bidirectional', equal)
    const geometric = { ...unweighted, movement: 'eight' as const }
    if (i < 400) {
      const theta = runSearch({ ...unweighted, movement: 'any' }, 'theta')
      assert.equal(theta.status === 'found', equal !== null)
    }
    agrees(geometric, 'jps', reference(geometric))
    for (let node = 0; node < grid.cells.length; node++) {
      if (grid.cells[node] && node !== start && random() < 0.45)
        grid.cells[node] = 2 + Math.floor(random() * 7)
    }
    const expected = reference(geometric)
    agrees(geometric, 'astar', expected)
    agrees(geometric, 'dijkstra', expected)
    if (i < 180) {
      agrees(geometric, 'bellman', expected)
      agrees(geometric, 'floyd', expected)
    }
    for (const id of ['dfs', 'greedy'] as const) {
      const results = runSearch(geometric, id)
      assert.equal(results.status === 'found', expected !== null)
      if (results.status === 'found') assert.equal(results.cost, pathCost(geometric, results.path))
    }
  }
})

test('stable ties, bidirectional meet events, and JPS actually prune open grids', () => {
  const grid = { ...makeGrid(10, 16, 'eight'), start: 0, goal: 137 }
  const jps = runSearch(grid, 'jps')
  const astar = runSearch(grid, 'astar')
  assert.ok(jps.stats.expanded < astar.stats.expanded)
  assert.ok(jps.stats.jumps > 0)
  assert.ok(jps.waypoints!.length < jps.path.length)
  const ties = { ...makeGrid(5, 5), start: 0, goal: 24 }
  for (const id of ['astar', 'dijkstra', 'bfs', 'bidirectional'] as const) {
    assert.deepEqual(runSearch(ties, id).path, runSearch(ties, id).path)
  }
  const bi = createSearch(ties, 'bidirectional')
  const sides = new Set<string>()
  let meeting = -1
  for (let item = bi.next(); ; item = bi.next()) {
    if (item.done) {
      assert.equal(item.value.meeting, meeting)
      assert.ok(item.value.path.includes(meeting))
      break
    }
    for (const change of item.value.changes ?? []) {
      if (change.kind === 'expand') sides.add(change.side!)
      if (change.kind === 'meet') meeting = change.node
    }
  }
  assert.deepEqual(sides, new Set(['forward', 'backward']))
})

test('negative cycles are scoped to reachability and relevant pairs', () => {
  function finish(stream: Generator<SearchStep, Outcome>) {
    for (let item = stream.next(); ; item = stream.next()) if (item.done) return item.value
  }
  const edges: Edge[] = [
    [0, 1, 3],
    [1, 2, -2],
    [2, 1, 1],
    [0, 3, 4],
    [4, 5, -2],
    [5, 4, -2],
  ]
  assert.equal(finish(bellmanFordGraph(6, edges, 0, 3)).status, 'negative-cycle')
  assert.deepEqual(finish(bellmanFordGraph(6, edges, 3, 3)).path, [3])
  assert.equal(finish(floydWarshallGraph(6, edges, 0, 2)).status, 'negative-cycle')
  assert.deepEqual(finish(floydWarshallGraph(6, edges, 0, 3)).path, [0, 3])
  const acyclic: Edge[] = [
    [0, 1, 3],
    [1, 2, -2],
    [0, 2, 4],
  ]
  assert.deepEqual(finish(bellmanFordGraph(3, acyclic, 0, 2)).path, [0, 1, 2])
  assert.deepEqual(finish(floydWarshallGraph(3, acyclic, 0, 2)).path, [0, 1, 2])
})

test('seeded maps and ant routes are reproducible and bounded', () => {
  for (const mode of ['backtracking', 'division'] as const) {
    for (let variant = 0; variant < 35; variant++) {
      const grid = { ...makeGrid(5 + (variant % 11), 6 + (variant % 15)), start: 0, goal: 15 }
      const generated = generateMap(grid, mode, String(variant))
      assert.deepEqual(generated, generateMap(grid, mode, String(variant)))
      agrees(generated, 'astar', reference(generated))
      assert.equal(runSearch(generated, 'bfs').status, 'found')
    }
  }
  const grid = generateMap(makeGrid(5, 10), 'terrain', 'patches')
  const first = runSearch(grid, 'aco', 'ants')
  const second = runSearch(grid, 'aco', 'ants')
  assert.equal(first.status, 'found')
  assert.equal(first.cost, pathCost(grid, first.path))
  assert.deepEqual(first.path, second.path)
  assert.equal(first.stats.examined, second.stats.examined)
  assert.ok(first.stats.examined <= 14 * 16 * grid.cells.length * 4)
})
