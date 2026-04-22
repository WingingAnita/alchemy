import type { Cell, Position, ColorType, GravityMove, FillCell } from '@/types/game'

// ===========================
// 网格引擎 - 纯逻辑，无副作用
// ===========================

/** 生成唯一 ID */
function genId(): string {
  return Math.random().toString(36).slice(2, 10)
}

/** 创建初始化网格 */
export function createGrid(
  rows: number,
  cols: number,
  colors: ColorType[],
): (Cell | null)[][] {
  const grid: (Cell | null)[][] = []
  for (let r = 0; r < rows; r++) {
    grid[r] = []
    for (let c = 0; c < cols; c++) {
      grid[r][c] = {
        id: genId(),
        color: colors[Math.floor(Math.random() * colors.length)],
        locked: false,
        lockCount: 0,
      }
    }
  }
  return grid
}

/** 深拷贝网格 */
export function cloneGrid(grid: (Cell | null)[][]): (Cell | null)[][] {
  return grid.map(row => row.map(cell => (cell ? { ...cell } : null)))
}

/** BFS 查找连通同色格 */
export function findConnected(
  grid: (Cell | null)[][],
  col: number,
  row: number,
): Position[] {
  const targetCell = grid[row]?.[col]
  if (!targetCell) return []

  const rows = grid.length
  const cols = grid[0].length
  const targetColor = targetCell.color
  const visited = new Set<string>()
  const result: Position[] = []
  const queue: Position[] = [{ col, row }]

  while (queue.length > 0) {
    const pos = queue.shift()!
    const key = `${pos.col},${pos.row}`
    if (visited.has(key)) continue
    visited.add(key)

    const cell = grid[pos.row]?.[pos.col]
    if (!cell || cell.color !== targetColor) continue

    result.push(pos)

    const dirs: Position[] = [
      { col: pos.col - 1, row: pos.row },
      { col: pos.col + 1, row: pos.row },
      { col: pos.col, row: pos.row - 1 },
      { col: pos.col, row: pos.row + 1 },
    ]
    for (const d of dirs) {
      if (d.col >= 0 && d.col < cols && d.row >= 0 && d.row < rows) {
        queue.push(d)
      }
    }
  }

  return result
}

/** 从网格中移除指定位置的格子 */
export function removeCells(grid: (Cell | null)[][], positions: Position[]): void {
  for (const pos of positions) {
    if (grid[pos.row]?.[pos.col] !== undefined) {
      grid[pos.row][pos.col] = null
    }
  }
}

/** 获取一组格子的边界邻格（不包含自身，不为 null） */
export function getBorderNeighbors(
  grid: (Cell | null)[][],
  positions: Position[],
): Position[] {
  const rows = grid.length
  const cols = grid[0].length
  const posSet = new Set(positions.map(p => `${p.col},${p.row}`))
  const borderSet = new Set<string>()

  const dirs: Position[] = [
    { col: -1, row: 0 },
    { col: 1, row: 0 },
    { col: 0, row: -1 },
    { col: 0, row: 1 },
  ]

  for (const pos of positions) {
    for (const d of dirs) {
      const nc = pos.col + d.col
      const nr = pos.row + d.row
      const key = `${nc},${nr}`
      if (
        nc >= 0 && nc < cols &&
        nr >= 0 && nr < rows &&
        !posSet.has(key) &&
        grid[nr][nc] !== null
      ) {
        borderSet.add(key)
      }
    }
  }

  return [...borderSet].map(k => {
    const [c, r] = k.split(',').map(Number)
    return { col: c, row: r }
  })
}

/** 重力下落：让格子沉底，返回移动记录 */
export function applyGravity(grid: (Cell | null)[][]): GravityMove[] {
  const rows = grid.length
  const cols = grid[0].length
  const moves: GravityMove[] = []

  for (let c = 0; c < cols; c++) {
    let writeRow = rows - 1
    for (let r = rows - 1; r >= 0; r--) {
      if (grid[r][c] !== null) {
        if (r !== writeRow) {
          moves.push({ col: c, fromRow: r, toRow: writeRow })
          grid[writeRow][c] = grid[r][c]
          grid[r][c] = null
        }
        writeRow--
      }
    }
  }

  return moves
}

/** 填充顶部空缺，返回填充记录 */
export function fillGrid(
  grid: (Cell | null)[][],
  colors: ColorType[],
): FillCell[] {
  const rows = grid.length
  const cols = grid[0].length
  const filled: FillCell[] = []

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === null) {
        const color = colors[Math.floor(Math.random() * colors.length)]
        grid[r][c] = {
          id: genId(),
          color,
          locked: false,
          lockCount: 0,
        }
        filled.push({ col: c, row: r, color })
      }
    }
  }

  return filled
}

/** 能量余震检测：查找被消除区域外扩1格范围内，连通数 >= min 的色块组 */
export function detectChainGroups(
  grid: (Cell | null)[][],
  eliminatedPositions: Position[],
  minGroupSize: number,
): Position[][] {
  const rows = grid.length
  const cols = grid[0].length
  const elimSet = new Set(eliminatedPositions.map(p => `${p.col},${p.row}`))

  // 能量波扩散1格
  const waveSet = new Set<string>()
  const dirs: Position[] = [
    { col: -1, row: 0 }, { col: 1, row: 0 },
    { col: 0, row: -1 }, { col: 0, row: 1 },
  ]
  for (const pos of eliminatedPositions) {
    for (const d of dirs) {
      const nc = pos.col + d.col
      const nr = pos.row + d.row
      const key = `${nc},${nr}`
      if (
        nc >= 0 && nc < cols && nr >= 0 && nr < rows &&
        !elimSet.has(key) && grid[nr][nc] !== null
      ) {
        waveSet.add(key)
      }
    }
  }

  // 已找过的组
  const visitedGroups = new Set<string>()
  const chainGroups: Position[][] = []

  for (const key of waveSet) {
    const [c, r] = key.split(',').map(Number)
    if (grid[r][c] === null) continue

    const group = findConnected(grid, c, r)
    if (group.length < minGroupSize) continue

    const groupKey = group
      .map(p => `${p.col},${p.row}`)
      .sort()
      .join('|')
    if (visitedGroups.has(groupKey)) continue
    visitedGroups.add(groupKey)

    // 该组中必须有至少一格在波及范围内
    const hasWaveContact = group.some(p => waveSet.has(`${p.col},${p.row}`))
    if (hasWaveContact) {
      chainGroups.push(group)
    }
  }

  return chainGroups
}

/** 计算融合反应影响区域 */
export function computeFusionAffected(
  type: string,
  col: number,
  row: number,
  grid: (Cell | null)[][],
): Position[] {
  const rows = grid.length
  const cols = grid[0].length
  const affected: Position[] = []

  if (type === 'CROSS') {
    // Cross extends 2 cells in each direction from the trigger center
    for (let c = Math.max(0, col - 2); c <= Math.min(cols - 1, col + 2); c++) {
      if (grid[row][c]) affected.push({ col: c, row })
    }
    for (let r = Math.max(0, row - 2); r <= Math.min(rows - 1, row + 2); r++) {
      if (grid[r][col] && !affected.some(p => p.col === col && p.row === r)) {
        affected.push({ col, row: r })
      }
    }
  } else if (type === 'COLUMN') {
    for (let r = 0; r < rows; r++) {
      if (grid[r][col]) affected.push({ col, row: r })
    }
  } else if (type === 'AREA_3x3') {
    // 2×2 area: the trigger cell and 3 adjacent cells (upper-left block)
    for (let r = row - 1; r <= row; r++) {
      for (let c = col - 1; c <= col; c++) {
        if (r >= 0 && r < rows && c >= 0 && c < cols && grid[r][c]) {
          affected.push({ col: c, row: r })
        }
      }
    }
  } else if (type === 'RAINBOW_BLAST') {
    for (let c = 0; c < cols; c++) {
      if (grid[row][c]) affected.push({ col: c, row })
    }
    for (let r = 0; r < rows; r++) {
      if (grid[r][col] && !affected.some(p => p.col === col && p.row === r)) {
        affected.push({ col, row: r })
      }
    }
    // 额外随机2列
    const extraCols = new Set<number>()
    while (extraCols.size < 2) {
      const rc = Math.floor(Math.random() * cols)
      if (rc !== col) extraCols.add(rc)
    }
    for (const ec of extraCols) {
      for (let r = 0; r < rows; r++) {
        if (grid[r][ec] && !affected.some(p => p.col === ec && p.row === r)) {
          affected.push({ col: ec, row: r })
        }
      }
    }
  }

  return affected
}
