import { distance, neighbors, stepCost, type Grid } from '../grid.ts'
import { seededRandom } from '../maps.ts'
import type { SearchChange, Solver } from './types.ts'

const ITERATIONS = 14
const ANTS = 16

export function* antColony(grid: Grid, seed: string): ReturnType<Solver> {
  const { cells, start, goal } = grid
  if (start === goal) return { path: [start] }
  const random = seededRandom(seed)
  const pheromones = new Map<number, number>()
  const discovered = new Uint8Array(cells.length)
  const edgeKey = (from: number, to: number) => from * cells.length + to
  let defaultScent = 1
  let best: number[] | undefined
  let bestCost = Infinity
  discovered[start] = 1
  yield { changes: [{ node: start, kind: 'mark' }], line: 0 }
  for (let round = 1; round <= ITERATIONS; round++) {
    const successful: { path: number[]; cost: number }[] = []
    for (let ant = 1; ant <= ANTS; ant++) {
      const seen = new Uint8Array(cells.length)
      const changes: SearchChange[] = []
      const path = [start]
      let node = start
      let cost = 0
      let checked = 0
      seen[node] = 1
      // Each ant takes at most V−1 moves. The walk ends immediately at a dead end.
      while (node !== goal && path.length < cells.length) {
        const choices: { to: number; weight: number; cost: number }[] = []
        let total = 0
        for (const to of neighbors(grid, node)) {
          checked++
          if (seen[to]) continue
          const step = stepCost(grid, node, to)
          const scent = pheromones.get(edgeKey(node, to)) ?? defaultScent
          const weight = scent / (step ** 2 * (1 + distance(grid, to, goal)) ** 2)
          total += weight
          choices.push({ to, weight, cost: step })
        }
        if (!choices.length) break
        let ticket = random() * total
        let choice = choices.at(-1)!
        for (const option of choices) {
          ticket -= option.weight
          if (ticket <= 0) {
            choice = option
            break
          }
        }
        node = choice.to
        cost += choice.cost
        path.push(node)
        seen[node] = 1
        if (!discovered[node]) {
          discovered[node] = 1
          changes.push({ node, kind: 'mark' })
        }
      }
      if (node === goal) {
        successful.push({ path, cost })
        if (cost < bestCost) {
          best = path
          bestCost = cost
        }
      }
      yield {
        changes,
        checked,
        detail: `Iteration ${round}/${ITERATIONS} · Ant ${ant}/${ANTS}`,
        line: 1,
      }
    }
    defaultScent = Math.max(0.04, defaultScent * 0.78)
    for (const [edge, value] of pheromones) pheromones.set(edge, Math.max(0.04, value * 0.78))
    for (const { path, cost } of successful) {
      for (let i = 1; i < path.length; i++) {
        const edge = edgeKey(path[i - 1], path[i])
        pheromones.set(edge, (pheromones.get(edge) ?? defaultScent) + 20 / cost)
      }
    }
    yield { detail: `Updating pheromones · iteration ${round}/${ITERATIONS}`, line: 2 }
  }
  return best ? { path: best } : { status: 'exhausted' }
}
