export const TERRAIN = [
  { name: 'Plain', cost: 1 },
  { name: 'Grass', cost: 2 },
  { name: 'Sand', cost: 3 },
  { name: 'Mud', cost: 5 },
  { name: 'Water', cost: 8 },
] as const
export const WALL = 0
export const MAX_CELLS = 2450
export const GRID_SIZES = [
  [10, 5],
  [30, 15],
  [50, 25],
  [70, 35],
] as const
export const MOVEMENTS = {
  four: '4 directions',
  eight: '8 directions · √2 diagonals',
  unit: '8 directions · equal cost',
  any: 'Any angle',
} as const

export type Movement = keyof typeof MOVEMENTS
export type Direction = readonly [row: number, col: number]
export type Grid = Readonly<{
  rows: number
  cols: number
  start: number
  goal: number
  movement: Movement
  cells: Uint8Array
  revision: number
}>

export const ORTHOGONAL: readonly Direction[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
]
export const DIAGONAL: readonly Direction[] = [
  [1, 1],
  [1, -1],
  [-1, -1],
  [-1, 1],
]
const ALL_DIRECTIONS = [...ORTHOGONAL, ...DIAGONAL]
const validDimensions = (rows: number, cols: number) =>
  Number.isSafeInteger(rows) &&
  Number.isSafeInteger(cols) &&
  rows > 0 &&
  cols > 0 &&
  rows * cols <= MAX_CELLS

export const idAt = (grid: Pick<Grid, 'cols'>, row: number, col: number) => row * grid.cols + col
export const rowOf = (grid: Grid, node: number) => Math.floor(node / grid.cols)
export const colOf = (grid: Grid, node: number) => node % grid.cols
export const contains = (grid: Grid, row: number, col: number) =>
  row >= 0 && row < grid.rows && col >= 0 && col < grid.cols
export const isNode = (grid: Grid, node: number) =>
  Number.isInteger(node) && node >= 0 && node < grid.cells.length
export const openAt = (grid: Grid, row: number, col: number) =>
  contains(grid, row, col) && grid.cells[idAt(grid, row, col)] !== WALL

export function makeGrid(rows: number, cols: number, movement: Movement = 'four'): Grid {
  if (!validDimensions(rows, cols) || !Object.hasOwn(MOVEMENTS, movement)) {
    throw new RangeError('Invalid grid dimensions or movement')
  }
  const row = Math.floor(rows / 2)
  const start = row * cols + Math.floor(cols / 5)
  let goal = row * cols + Math.floor((cols * 4) / 5)
  if (goal === start && cols * rows > 1) goal = (start + 1) % (cols * rows)
  return {
    rows,
    cols,
    start,
    goal,
    movement,
    cells: new Uint8Array(rows * cols).fill(1),
    revision: 0,
  }
}

export function assertGrid(grid: Grid) {
  if (
    !grid ||
    !validDimensions(grid.rows, grid.cols) ||
    !(grid.cells instanceof Uint8Array) ||
    grid.cells.length !== grid.rows * grid.cols ||
    !Object.hasOwn(MOVEMENTS, grid.movement) ||
    !isNode(grid, grid.start) ||
    !isNode(grid, grid.goal) ||
    grid.cells[grid.start] === WALL ||
    grid.cells[grid.goal] === WALL ||
    grid.cells.some((cost) => cost > 8)
  ) {
    throw new RangeError('Invalid grid or blocked endpoint')
  }
}

export function isStepOpen(grid: Grid, row: number, col: number, dr: number, dc: number) {
  return (
    openAt(grid, row + dr, col + dc) &&
    (!dr || !dc || (openAt(grid, row + dr, col) && openAt(grid, row, col + dc)))
  )
}

export function* neighbors(grid: Grid, node: number): Generator<number, void> {
  const row = rowOf(grid, node)
  const col = colOf(grid, node)
  for (const [dr, dc] of grid.movement === 'four' ? ORTHOGONAL : ALL_DIRECTIONS) {
    if (isStepOpen(grid, row, col, dr, dc)) yield idAt(grid, row + dr, col + dc)
  }
}

export function stepCost(grid: Grid, from: number, to: number) {
  const diagonal = rowOf(grid, from) !== rowOf(grid, to) && colOf(grid, from) !== colOf(grid, to)
  return grid.cells[to] * (diagonal && grid.movement !== 'unit' ? Math.SQRT2 : 1)
}

export function distance(grid: Grid, from: number, to: number, movement = grid.movement) {
  const dr = Math.abs(rowOf(grid, from) - rowOf(grid, to))
  const dc = Math.abs(colOf(grid, from) - colOf(grid, to))
  if (movement === 'any') return Math.hypot(dr, dc)
  if (movement === 'four') return dr + dc
  if (movement === 'unit') return Math.max(dr, dc)
  return Math.max(dr, dc) + (Math.SQRT2 - 1) * Math.min(dr, dc)
}

// Walk voxel boundaries between cell centers. At an exact corner crossing both
// orthogonal side cells must be open, just as for a diagonal grid step.
export function lineOfSight(grid: Grid, from: number, to: number): boolean {
  if (!isNode(grid, from) || !isNode(grid, to) || !grid.cells[from] || !grid.cells[to]) return false
  let row = rowOf(grid, from)
  let col = colOf(grid, from)
  const deltaRow = rowOf(grid, to) - row
  const deltaCol = colOf(grid, to) - col
  const rows = Math.abs(deltaRow)
  const cols = Math.abs(deltaCol)
  const rowStep = Math.sign(deltaRow)
  const colStep = Math.sign(deltaCol)
  let crossedRows = 0
  let crossedCols = 0
  while (crossedRows < rows || crossedCols < cols) {
    const rowBoundary = (2 * crossedRows + 1) * cols
    const colBoundary = (2 * crossedCols + 1) * rows
    const dr = rowBoundary <= colBoundary ? rowStep : 0
    const dc = colBoundary <= rowBoundary ? colStep : 0
    if (!isStepOpen(grid, row, col, dr, dc)) return false
    row += dr
    col += dc
    crossedRows += Number(dr !== 0)
    crossedCols += Number(dc !== 0)
  }
  return true
}

export function pathCost(grid: Grid, path: readonly number[]): number {
  if (path[0] !== grid.start || path.at(-1) !== grid.goal) return Infinity
  if (path.some((node) => !isNode(grid, node) || !grid.cells[node])) return Infinity
  let cost = 0
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1]
    const to = path[i]
    if (from === to) return Infinity
    if (grid.movement === 'any') {
      if (!lineOfSight(grid, from, to)) return Infinity
      cost += distance(grid, from, to)
    } else {
      const row = rowOf(grid, from)
      const col = colOf(grid, from)
      const dr = rowOf(grid, to) - row
      const dc = colOf(grid, to) - col
      if (
        Math.abs(dr) > 1 ||
        Math.abs(dc) > 1 ||
        (dr && dc && grid.movement === 'four') ||
        !isStepOpen(grid, row, col, dr, dc)
      )
        return Infinity
      cost += stepCost(grid, from, to)
    }
  }
  return cost
}
