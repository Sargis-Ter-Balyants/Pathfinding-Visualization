import { idAt, makeGrid, ORTHOGONAL, WALL, type Grid } from './grid.ts'

export const MAP_PRESETS = {
  empty: 'Empty grid',
  random: 'Random obstacles',
  backtracking: 'Backtracking maze',
  division: 'Recursive division',
  terrain: 'Mixed terrain',
} as const

export type MapPreset = keyof typeof MAP_PRESETS
export const DEFAULT_SEED = 'field-01'

export function seededRandom(seed: string) {
  let state = 2166136261
  for (const char of seed) state = Math.imul(state ^ char.codePointAt(0)!, 16777619)
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

export function demoGrid(): Grid {
  const grid = makeGrid(15, 30)
  const rows = [
    '..............................',
    '..............................',
    '.......#.............#........',
    '.......#.....#####...#........',
    '.......#.....#.......#........',
    '...##..#.....#.......#...##...',
    '.......#.....#...........#....',
    '..........#..#..#####.........',
    '..........#.........#.........',
    '......#####.........#..##.....',
    '....................#.........',
    '............####....#.........',
    '...............#..............',
    '..............................',
    '..............................',
  ]
  rows.forEach((row, r) =>
    Array.from(row).forEach((cell, c) => {
      if (cell === '#') grid.cells[idAt(grid, r, c)] = WALL
    }),
  )
  return { ...grid, start: idAt(grid, 7, 3), goal: idAt(grid, 7, 26) }
}

function backtracking(grid: Grid, pick: (count: number) => number) {
  const { rows, cols, cells } = grid
  cells.fill(WALL)
  cells[0] = 1
  const stack: [number, number][] = [[0, 0]]
  while (stack.length) {
    const [row, col] = stack.at(-1)!
    const options = ORTHOGONAL.filter(([dr, dc]) => {
      const r = row + 2 * dr
      const c = col + 2 * dc
      return r >= 0 && r < rows && c >= 0 && c < cols && !cells[idAt(grid, r, c)]
    })
    if (!options.length) {
      stack.pop()
      continue
    }
    const [dr, dc] = options[pick(options.length)]
    cells[idAt(grid, row + dr, col + dc)] = 1
    cells[idAt(grid, row + 2 * dr, col + 2 * dc)] = 1
    stack.push([row + 2 * dr, col + 2 * dc])
  }
  for (const node of [grid.start, grid.goal]) {
    const row = Math.floor(node / cols)
    const col = node % cols
    cells[node] = 1
    cells[idAt(grid, row - (row % 2), col)] = 1
  }
}

function recursiveDivision(grid: Grid, pick: (count: number) => number) {
  const { cells, rows, cols, start, goal } = grid
  // Room coordinates are even. Walls use odd coordinates and doors use even
  // coordinates, so subsequent divisions cannot close an existing door.
  function divide(top: number, left: number, bottom: number, right: number) {
    const height = (bottom - top) / 2
    const width = (right - left) / 2
    if (height < 1 || width < 1) return
    const horizontal = height === width ? pick(2) === 0 : height > width
    if (horizontal) {
      const row = top + pick(height) * 2 + 1
      const door = left + pick(width + 1) * 2
      for (let col = left; col <= right + (right === cols - 2 ? 1 : 0); col++) {
        const node = idAt(grid, row, col)
        if (col !== door && node !== start && node !== goal) cells[node] = WALL
      }
      divide(top, left, row - 1, right)
      divide(row + 1, left, bottom, right)
    } else {
      const col = left + pick(width) * 2 + 1
      const door = top + pick(height + 1) * 2
      for (let row = top; row <= bottom + (bottom === rows - 2 ? 1 : 0); row++) {
        const node = idAt(grid, row, col)
        if (row !== door && node !== start && node !== goal) cells[node] = WALL
      }
      divide(top, left, bottom, col - 1)
      divide(top, col + 1, bottom, right)
    }
  }
  divide(0, 0, rows - 1 - ((rows - 1) % 2), cols - 1 - ((cols - 1) % 2))
  // Odd/odd endpoints are intersections. Attach each endpoint to an even/even room.
  for (const node of [start, goal]) {
    const row = Math.floor(node / cols)
    const col = node % cols
    cells[idAt(grid, row - (row % 2), col)] = 1
  }
}

export function generateMap(grid: Grid, preset: MapPreset, seed: string, density = 0.24): Grid {
  const generated = {
    ...grid,
    cells: new Uint8Array(grid.cells.length).fill(1),
    revision: grid.revision + 1,
  }
  const { cells, start, goal, rows, cols } = generated
  const random = seededRandom(seed)
  const pick = (count: number) => Math.floor(random() * count)
  if (preset === 'random') {
    for (let node = 0; node < cells.length; node++) if (random() < density) cells[node] = WALL
  } else if (preset === 'backtracking') {
    backtracking(generated, pick)
  } else if (preset === 'division') {
    recursiveDivision(generated, pick)
  } else if (preset === 'terrain') {
    const costs = [2, 3, 5, 8]
    for (const cost of costs) {
      for (let patch = 0; patch < 2; patch++) {
        const row = pick(rows)
        const col = pick(cols)
        const ry = Math.max(1, Math.floor(rows / 6))
        const rx = Math.max(1, Math.floor(cols / 7))
        for (let r = Math.max(0, row - ry); r <= Math.min(rows - 1, row + ry); r++) {
          for (let c = Math.max(0, col - rx); c <= Math.min(cols - 1, col + rx); c++) {
            if (((r - row) / ry) ** 2 + ((c - col) / rx) ** 2 <= 1) cells[idAt(grid, r, c)] = cost
          }
        }
      }
    }
  }
  cells[start] = cells[goal] = 1
  return generated
}
