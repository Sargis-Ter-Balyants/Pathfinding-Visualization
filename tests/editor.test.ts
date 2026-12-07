import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { clearWalls, editGrid, stroke } from '../src/engine/editor.ts'
import { lineOfSight, makeGrid, pathCost } from '../src/engine/grid.ts'
import { generateMap, seededRandom } from '../src/engine/maps.ts'
import { runSearch } from '../src/engine/search/run.ts'

test('strokes fill gaps, do not wrap, and protect endpoints', () => {
  const grid = { ...makeGrid(4, 5), start: 0, goal: 4 }
  assert.deepEqual(stroke(grid, 0, 4), [0, 1, 2, 3, 4])
  assert.deepEqual(stroke(grid, 4, 19), [4, 9, 14, 19])
  assert.deepEqual(stroke(grid, 0, 18), [0, 6, 12, 18])
  const next = editGrid(grid, 'wall', stroke(grid, 0, 4))
  assert.deepEqual([...next.cells.slice(0, 5)], [1, 0, 0, 0, 1])
  assert.deepEqual([...grid.cells.slice(0, 5)], [1, 1, 1, 1, 1])
  assert.equal(editGrid(next, 'start', [4]), next)
  assert.equal(editGrid(next, 'start', [3]), next)
  assert.equal(editGrid(next, 'goal', [999]), next)
  assert.equal(editGrid(next, 'start', [10]).start, 10)
  assert.equal(editGrid(next, 'erase', [1]).cells[1], 1)
  const weighted = editGrid(next, 'weight', [7], 8)
  assert.equal(weighted.cells[7], 8)
  const cleared = clearWalls(weighted)
  assert.equal(cleared.cells[1], 1)
  assert.equal(cleared.cells[7], 8)
  assert.equal(cleared.start, grid.start)
})

test('map presets preserve size and endpoint identities', () => {
  const grid = { ...makeGrid(5, 10), start: 11, goal: 39, revision: 9 }
  for (const preset of ['empty', 'random', 'backtracking', 'division', 'terrain'] as const) {
    const generated = generateMap(grid, preset, 'example', 1)
    assert.equal(generated.cells.length, grid.cols * grid.rows)
    assert.equal(generated.revision, 10)
    assert.equal(generated.start, 11)
    assert.equal(generated.goal, 39)
    assert.equal(generated.cells[11], 1)
    assert.equal(generated.cells[39], 1)
    assert.deepEqual(generated, generateMap(grid, preset, 'example', 1))
  }
  assert.equal(runSearch(generateMap(grid, 'random', 'isolated', 1), 'bfs').status, 'no-path')
})

test('Theta* uses full segments and symmetric supercover collision checks', () => {
  const grid = { ...makeGrid(6, 8, 'any'), start: 0, goal: 29 }
  const open = runSearch(grid, 'theta')
  assert.deepEqual(open.path, [0, 29])
  assert.equal(open.cost, Math.hypot(3, 5))
  grid.cells[10] = 0
  assert.equal(lineOfSight(grid, 0, 29), false)
  assert.equal(lineOfSight(grid, 29, 0), false)
  assert.equal(pathCost(grid, [0, 29]), Infinity)
  const route = runSearch(grid, 'theta')
  assert.equal(route.status, 'found')
  assert.ok(route.path.length > 2)
  assert.equal(route.cost, pathCost(grid, route.path))
  const corner = { ...makeGrid(2, 2, 'any'), start: 0, goal: 3 }
  corner.cells[1] = 0
  assert.equal(lineOfSight(corner, 0, 3), false)
  assert.equal(lineOfSight(corner, 3, 0), false)
})

test('center-to-center visibility rejects every intersected blocked square', () => {
  const rng = seededRandom('segment geometry')
  const board = { ...makeGrid(7, 11, 'any'), start: 0, goal: 76 }
  for (let run = 0; run < 600; run++) {
    board.cells.fill(1)
    const wall = Math.floor(rng() * board.cells.length)
    const from = Math.floor(rng() * board.cells.length)
    const to = Math.floor(rng() * board.cells.length)
    board.cells[wall] = 0
    const fromCenter = [(from % board.cols) + 0.5, Math.floor(from / board.cols) + 0.5]
    const toCenter = [(to % board.cols) + 0.5, Math.floor(to / board.cols) + 0.5]
    const bounds = [wall % board.cols, Math.floor(wall / board.cols)]
    let enter = 0
    let exit = 1
    for (let axis = 0; axis < 2; axis++) {
      const delta = toCenter[axis] - fromCenter[axis]
      if (delta === 0) {
        if (fromCenter[axis] < bounds[axis] || fromCenter[axis] > bounds[axis] + 1) enter = Infinity
      } else {
        const a = (bounds[axis] - fromCenter[axis]) / delta
        const b = (bounds[axis] + 1 - fromCenter[axis]) / delta
        enter = Math.max(enter, Math.min(a, b))
        exit = Math.min(exit, Math.max(a, b))
      }
    }
    assert.equal(lineOfSight(board, from, to), enter > exit)
  }
})
