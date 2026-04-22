import type { Cell, Position, ColorType, FusionResult } from '@/types/game'
import { FUSION_TABLE, getFusionKey } from '@/utils/colors'
import { findConnected, getBorderNeighbors, computeFusionAffected } from './GridEngine'

// ===========================
// 融合反应引擎
// ===========================

/**
 * 检测并返回由消除事件触发的融合反应列表
 * @param grid 当前网格（消除后但重力前）
 * @param eliminatedPositions 被消除的格子
 * @param eliminatedColor 消除的颜色
 */
export function detectFusions(
  grid: (Cell | null)[][],
  eliminatedPositions: Position[],
  eliminatedColor: ColorType,
): FusionResult[] {
  const borders = getBorderNeighbors(grid, eliminatedPositions)
  const results: FusionResult[] = []
  const processedGroupKeys = new Set<string>()

  for (const borderPos of borders) {
    const borderCell = grid[borderPos.row][borderPos.col]
    if (!borderCell) continue

    const fusionKey = getFusionKey(eliminatedColor, borderCell.color)
    const fusionEntry = FUSION_TABLE[fusionKey]
    if (!fusionEntry) continue

    // 找到这个边界格所属的连通组
    const group = findConnected(grid, borderPos.col, borderPos.row)
    const groupKey = group
      .map(p => `${p.col},${p.row}`)
      .sort()
      .join('|')

    if (processedGroupKeys.has(groupKey)) continue
    processedGroupKeys.add(groupKey)

    // 计算触发点：边界接触格中属于该组的格子的质心
    const groupSet = new Set(group.map(p => `${p.col},${p.row}`))
    const contactCells = borders.filter(p => groupSet.has(`${p.col},${p.row}`))

    if (contactCells.length === 0) continue

    const centerCol = Math.round(
      contactCells.reduce((s, p) => s + p.col, 0) / contactCells.length,
    )
    const centerRow = Math.round(
      contactCells.reduce((s, p) => s + p.row, 0) / contactCells.length,
    )

    const affected = computeFusionAffected(fusionEntry.type, centerCol, centerRow, grid)

    if (affected.length === 0) continue

    results.push({
      type: fusionEntry.type,
      center: { col: centerCol, row: centerRow },
      affectedPositions: affected,
      sourceColors: [eliminatedColor, borderCell.color],
      fusionColor: fusionEntry.resultColor,
    })
  }

  return results
}
