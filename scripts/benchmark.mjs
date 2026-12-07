import { execFileSync } from 'node:child_process'
import { cpus, platform, release } from 'node:os'
import { makeGrid } from '../src/engine/grid.ts'
import { generateMap } from '../src/engine/maps.ts'
import { runSearch } from '../src/engine/search/run.ts'

const baseline = process.env.BASELINE_REF || '02589d9'
const source = execFileSync('git', ['show', baseline + ':src/algorithms/dijkstras.js'], {
  encoding: 'utf8',
})
const { default: LegacyGraph } = await import(
  'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
)

function legacy(grid) {
  const { rows, cols, start, goal, cells } = grid
  const graph = new LegacyGraph()
  for (let id = 0; id < rows * cols; id++) {
    if (!cells[id]) continue
    graph.addVertex(id)
    if ((id + 1) % cols !== 0 && cells[id + 1]) graph.addEdge(id, id + 1, cells[id + 1])
    if (id + cols < cells.length && cells[id + cols]) graph.addEdge(id, id + cols, cells[id + cols])
    if (id % cols !== 0 && cells[id - 1]) graph.addEdge(id, id - 1, cells[id - 1])
    if (id - cols >= 0 && cells[id - cols]) graph.addEdge(id, id - cols, cells[id - cols])
  }
  graph.dijkstrasAlgorithm([start, goal])
  return graph.drawShortestPath()
}

function sample(action, runs) {
  const times = []
  for (let i = 0; i < runs; i++) {
    const begin = performance.now()
    action()
    times.push(performance.now() - begin)
  }
  times.sort((a, b) => a - b)
  return [times[Math.floor(runs / 2)], times[Math.ceil(runs * 0.95) - 1]]
    .map((ms) => ms.toFixed(3))
    .join(' / ')
}

const large = makeGrid(35, 70)
const blocked = makeGrid(35, 70)
for (let row = 0; row < blocked.rows; row++) blocked.cells[row * blocked.cols + 35] = 0
const cases = [
  ['Open · 10×5', makeGrid(5, 10)],
  ['Open · 70×35', large],
  ['Backtracking maze · 70×35', generateMap(large, 'backtracking', 'bench-maze')],
  ['No route · 70×35', blocked],
  ['Weighted patches · 70×35', generateMap(large, 'terrain', 'bench-terrain')],
]
console.log(process.version, platform(), release(), cpus()[0].model, '| legacy', baseline)
console.log('30 measured searches after 6 warmups each. Median / p95 milliseconds.')
const table = []
for (const [name, model] of cases) {
  const before = () => legacy(model)
  const after = () => runSearch(model, 'dijkstra')
  for (let i = 0; i < 6; i++) {
    before()
    after()
  }
  const oldPath = before()
  const modern = after()
  table.push({
    scenario: name,
    legacy: sample(before, 30),
    modern: sample(after, 30),
    oldNodes: oldPath.length,
    newNodes: modern.path.length,
    cost: modern.cost,
  })
}
console.table(table)
