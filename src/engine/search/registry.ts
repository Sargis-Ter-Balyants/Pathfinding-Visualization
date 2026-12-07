import { MOVEMENTS, type Grid, type Movement } from '../grid.ts'
import { antColony } from './colony.ts'
import { bestFirst, bidirectional, orderedSearch } from './core.ts'
import { jumpPoint } from './jump.ts'
import { relaxation } from './relaxation.ts'
import type { Solver } from './types.ts'

type Algorithm = {
  id: string
  name: string
  category: string
  description: string
  structure: string
  time: string
  space: string
  complete: string
  optimal: string
  strength: string
  tradeoff: string
  use: string
  code: readonly string[]
  movement: readonly Movement[]
  weighted: boolean
  maxCells?: number
  experimental?: boolean
  metric: 'frontier' | 'jumps' | 'relaxation' | 'pivot' | 'colony'
  solve: Solver
}

const adjacent = ['four', 'eight', 'unit'] as const
const equal = ['four', 'unit'] as const

export const ALGORITHMS = [
  {
    id: 'astar',
    name: 'A* Search',
    category: 'Informed search',
    description:
      'A* balances the cost already paid with an estimate of the distance left. It searches toward the goal while still checking cheaper alternatives.',
    structure: 'Min-heap by g + h',
    time: 'O((V + E) log V)',
    space: 'O(V + E)',
    complete: 'Yes, on finite grids',
    optimal: 'Yes, with a consistent heuristic',
    strength:
      'Admissible Manhattan, octile, or Chebyshev distance guides the search for the chosen movement.',
    tradeoff: 'A weak heuristic can make it explore nearly as much as Dijkstra.',
    use: 'Game navigation and point-to-point route planning.',
    code: [
      'push(start, g = 0, h)',
      'take lowest g + h',
      'relax neighbors and update heap',
      'at goal, trace parents',
    ],
    movement: adjacent,
    weighted: true,
    metric: 'frontier',
    solve: bestFirst('astar'),
  },
  {
    id: 'dijkstra',
    name: 'Dijkstra’s Algorithm',
    category: 'Cost-based search',
    description:
      'Dijkstra expands the least expensive frontier node first. Costs grow outward from the start until the destination is settled.',
    structure: 'Min-heap by cost',
    time: 'O((V + E) log V)',
    space: 'O(V + E)',
    complete: 'Yes, on finite grids',
    optimal: 'Yes, with non-negative edges',
    strength: 'Handles unequal traversal costs without a heuristic.',
    tradeoff: 'Searches in every direction and can expand many irrelevant cells.',
    use: 'Network routing and minimum-cost reachability.',
    code: [
      'push(start, cost = 0)',
      'take lowest known cost',
      'relax outgoing edges',
      'at goal, trace parents',
    ],
    movement: adjacent,
    weighted: true,
    metric: 'frontier',
    solve: bestFirst('dijkstra'),
  },
  {
    id: 'bfs',
    name: 'Breadth-First Search',
    category: 'Uninformed search',
    description:
      'Breadth-first search explores every node at the current distance in moves before moving to the next layer.',
    structure: 'FIFO queue',
    time: 'O(V + E)',
    space: 'O(V)',
    complete: 'Yes, on finite grids',
    optimal: 'Yes, with equal-cost moves',
    strength: 'Finds the fewest moves with a predictable, expanding wave.',
    tradeoff: 'A broad wave can use substantial memory and cannot optimize unequal edge costs.',
    use: 'Minimum moves in puzzles and unweighted graphs.',
    code: [
      'enqueue(start)',
      'take oldest frontier node',
      'enqueue undiscovered neighbors',
      'at goal, trace parents',
    ],
    movement: equal,
    weighted: false,
    metric: 'frontier',
    solve: orderedSearch(false),
  },
  {
    id: 'dfs',
    name: 'Depth-First Search',
    category: 'Uninformed search',
    description:
      'Depth-first search follows the most recently discovered branch as far as it can, then backtracks.',
    structure: 'LIFO stack',
    time: 'O(V + E)',
    space: 'O(V)',
    complete: 'Yes, on finite grids',
    optimal: 'No shortest-route guarantee',
    strength: 'A simple way to discover connected regions and deep branches.',
    tradeoff: 'Neighbor order can send it down a long detour.',
    use: 'Reachability, cycle detection and puzzle exploration.',
    code: [
      'push(start)',
      'take newest frontier node',
      'push undiscovered neighbors',
      'at goal, trace parents',
    ],
    movement: adjacent,
    weighted: true,
    metric: 'frontier',
    solve: orderedSearch(true),
  },
  {
    id: 'greedy',
    name: 'Greedy Best-First',
    category: 'Informed search',
    description:
      'Greedy search chooses the frontier node that looks closest to the goal. It uses the heuristic alone to decide what to explore.',
    structure: 'Min-heap by heuristic',
    time: 'O((V + E) log V)',
    space: 'O(V)',
    complete: 'Yes, on finite grids',
    optimal: 'No shortest-route guarantee',
    strength: 'Often explores very quickly on open maps.',
    tradeoff: 'Can chase a misleading estimate around obstacles or choose expensive terrain.',
    use: 'Fast approximate traversal when a heuristic is available.',
    code: [
      'push(start, h)',
      'take smallest h',
      'queue new neighbors by h',
      'at goal, trace parents',
    ],
    movement: adjacent,
    weighted: true,
    metric: 'frontier',
    solve: bestFirst('greedy'),
  },
  {
    id: 'bidirectional',
    name: 'Bidirectional BFS',
    category: 'Two-ended search',
    description:
      'Two breadth-first waves spread from the start and the goal. The search records the best overlap and stops once the remaining layers cannot improve it.',
    structure: 'Two FIFO queues',
    time: 'O(V + E)',
    space: 'O(V)',
    complete: 'Yes, on finite grids',
    optimal: 'Yes, with equal-cost moves',
    strength: 'Two smaller search regions can replace one large region.',
    tradeoff: 'Requires reversible equal-cost movement in this implementation.',
    use: 'Shortest connections in unweighted networks.',
    code: [
      'seed both queues',
      'expand the shallower layer',
      'stop when depth sum ≥ best',
      'join at the best overlap',
    ],
    movement: equal,
    weighted: false,
    metric: 'frontier',
    solve: bidirectional,
  },
  {
    id: 'jps',
    name: 'Jump Point Search',
    category: 'Symmetry pruning',
    description:
      'JPS skips interchangeable steps in uniform terrain. It scans in straight and diagonal directions until it finds a forced turn, an important turning point, or the goal.',
    structure: 'Min-heap + jump scans',
    time: 'O(V log V + scan work)',
    space: 'O(V)',
    complete: 'Yes, on supported grids',
    optimal: 'Yes, on uniform 8-way grids',
    strength: 'Searches fewer explicit nodes on open uniform maps.',
    tradeoff: 'Scanning still does work between jump points and can revisit the same cells.',
    use: 'Navigation on uniform-cost tile maps.',
    code: [
      'push(start)',
      'prune by incoming direction',
      'jump to forced turns or goal',
      'enqueue improved jump points',
      'expand segments into cells',
    ],
    movement: ['eight'],
    weighted: false,
    metric: 'jumps',
    solve: jumpPoint,
  },
  {
    id: 'bellman',
    name: 'Bellman–Ford',
    category: 'Edge relaxation',
    description:
      'Repeated passes propagate better distances through the graph. A pass with no improvements can end the search early.',
    structure: 'Edge list + distances',
    time: 'O(VE)',
    space: 'O(V + E)',
    complete: 'Yes, on finite graphs',
    optimal: 'Yes, absent reachable negative cycles',
    strength: 'Can detect negative cycles reachable from the source on directed graphs.',
    tradeoff: 'Repeated edge scans are expensive. The playground terrain uses positive costs.',
    use: 'Distance-vector routing and detecting invalid negative cycles.',
    code: [
      'set start distance to 0',
      'repeat up to V − 1 times',
      'relax every edge; stop if stable',
      'check for reachable cycles',
    ],
    movement: adjacent,
    weighted: true,
    metric: 'relaxation',
    solve: relaxation('bellman'),
  },
  {
    id: 'floyd',
    name: 'Floyd–Warshall',
    category: 'All-pairs search',
    description:
      'The distance matrix considers each node as an intermediate waypoint. The next-hop matrix preserves routes between every pair.',
    structure: 'Distance + next-hop matrices',
    time: 'O(V³)',
    space: 'O(V²)',
    complete: 'Yes, on finite graphs',
    optimal: 'Yes, for pairs clear of negative cycles',
    strength: 'Answers any pair query after one pass through the intermediate vertices.',
    tradeoff: 'Cubic work and quadratic memory. Use a grid with at most 100 cells.',
    use: 'Many shortest-path queries on a small graph.',
    code: [
      'initialize distances and next hops',
      'for each intermediate vertex k',
      'improve d[i,j] via k',
      'check cycles; follow next hops',
    ],
    movement: adjacent,
    weighted: true,
    maxCells: 100,
    metric: 'pivot',
    solve: relaxation('floyd'),
  },
  {
    id: 'theta',
    name: 'Theta*',
    category: 'Any-angle search',
    description:
      'Theta* looks past the current cell to its parent. When the parent can see a neighbor, the route can cross the grid at a free angle.',
    structure: 'Min-heap + visibility checks',
    time: 'O(E (log V + L))',
    space: 'O(V + E)',
    complete: 'Yes, on supported grids',
    optimal: 'No global any-angle guarantee',
    strength: 'Produces short, natural-looking segments with a conservative corner rule.',
    tradeoff: 'Line-of-sight checks add work. This cell-center model uses uniform terrain.',
    use: 'Robotics and smooth navigation on obstacle maps.',
    code: [
      'push(start, Euclidean h)',
      'take lowest g + h',
      'relax via visible parent or node',
      'at goal, trace waypoints',
    ],
    movement: ['any'],
    weighted: false,
    metric: 'frontier',
    solve: bestFirst('theta'),
  },
  {
    id: 'aco',
    name: 'Ant Colony Optimization',
    category: 'Stochastic search',
    description:
      'Seeded ants sample routes. Successful ants deposit more pheromone on lower-cost walks, while previous trails gradually evaporate.',
    structure: 'Pheromone map + walk history',
    time: 'O(I × A × E)',
    space: 'O(A × V + E)',
    complete: 'No, bounded sampling',
    optimal: 'No shortest-route guarantee',
    strength: 'Repeating a seed gives a reproducible exploration of candidate routes.',
    tradeoff: 'A dead end ends an ant’s walk. The fixed budget can miss a reachable goal.',
    use: 'An introduction to optimization by collective sampling.',
    code: [
      'seed random generator',
      'sample bounded ant walks',
      'evaporate and deposit trails',
      'return best successful walk',
    ],
    movement: adjacent,
    weighted: true,
    maxCells: 450,
    experimental: true,
    metric: 'colony',
    solve: antColony,
  },
] as const satisfies readonly Algorithm[]

export type AlgorithmId = (typeof ALGORITHMS)[number]['id']
export const registry = new Map<AlgorithmId, Algorithm>(
  ALGORITHMS.map((algorithm) => [algorithm.id, algorithm]),
)

export const hasWeights = (grid: Grid) => grid.cells.some((cell) => cell > 1)

export function compatibility(
  algorithm: Algorithm,
  grid: Grid,
  weighted = hasWeights(grid),
): string | null {
  if (!algorithm.movement.includes(grid.movement)) {
    return `Requires ${algorithm.movement.map((mode) => MOVEMENTS[mode]).join(' or ')}.`
  }
  if (!algorithm.weighted && weighted)
    return 'Requires uniform terrain. Remove weights or choose another algorithm.'
  if (algorithm.maxCells && grid.cells.length > algorithm.maxCells) {
    return `Requires a grid of ${algorithm.maxCells} cells or fewer.`
  }
  return null
}
