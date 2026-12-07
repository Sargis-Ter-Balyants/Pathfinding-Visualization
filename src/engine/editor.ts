import { colOf, idAt, isNode, rowOf, WALL, type Grid } from './grid.ts'

export type Tool = 'wall' | 'erase' | 'weight' | 'start' | 'goal'

export function stroke(grid: Grid, from: number, to: number): number[] {
  let col = colOf(grid, from)
  let row = rowOf(grid, from)
  const endCol = colOf(grid, to)
  const endRow = rowOf(grid, to)
  const dx = Math.abs(endCol - col)
  const dy = -Math.abs(endRow - row)
  const sx = Math.sign(endCol - col)
  const sy = Math.sign(endRow - row)
  let error = dx + dy
  const points: number[] = []
  while (true) {
    points.push(idAt(grid, row, col))
    if (row === endRow && col === endCol) return points
    const doubled = 2 * error
    if (doubled >= dy) {
      error += dy
      col += sx
    }
    if (doubled <= dx) {
      error += dx
      row += sy
    }
  }
}

export function editGrid(grid: Grid, tool: Tool, points: readonly number[], weight = 3): Grid {
  if (tool === 'start' || tool === 'goal') {
    const node = points.at(-1)
    if (
      node === undefined ||
      !isNode(grid, node) ||
      node === grid.start ||
      node === grid.goal ||
      grid.cells[node] === WALL
    )
      return grid
    return { ...grid, [tool]: node, revision: grid.revision + 1 }
  }
  const cost = tool === 'wall' ? WALL : tool === 'weight' ? weight : 1
  let cells = grid.cells
  for (const node of points) {
    if (!isNode(grid, node) || node === grid.start || node === grid.goal || cells[node] === cost)
      continue
    if (cells === grid.cells) cells = grid.cells.slice()
    cells[node] = cost
  }
  return cells === grid.cells ? grid : { ...grid, cells, revision: grid.revision + 1 }
}

export function clearWalls(grid: Grid): Grid {
  const cells = grid.cells.map((cell) => (cell === WALL ? 1 : cell))
  return { ...grid, cells, revision: grid.revision + 1 }
}
