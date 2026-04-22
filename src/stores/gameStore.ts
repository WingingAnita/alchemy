import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type {
  Cell,
  Position,
  ColorType,
  GamePhase,
  StepResult,
  TargetProgress,
  FusionResult,
  GravityMove,
  FillCell,
} from '@/types/game'
import type { LevelConfig } from '@/types/game'
import { LEVELS } from '@/data/levels'
import {
  createGrid,
  cloneGrid,
  findConnected,
  removeCells,
  applyGravity,
  fillGrid,
  detectChainGroups,
} from '@/engine/GridEngine'
import { detectFusions } from '@/engine/FusionEngine'

// ===========================
// 计分倍增表
// ===========================
const CHAIN_MULTIPLIERS = [1, 1.5, 2, 3, 4, 5]
function getChainMultiplier(depth: number): number {
  return CHAIN_MULTIPLIERS[Math.min(depth, CHAIN_MULTIPLIERS.length - 1)]
}

export const useGameStore = defineStore('game', () => {
  // ---- 状态 ----
  const grid = ref<(Cell | null)[][]>([])
  const currentLevel = ref<LevelConfig | null>(null)
  const phase = ref<GamePhase>('idle')
  const steps = ref(0)
  const score = ref(0)
  const targets = ref<TargetProgress[]>([])

  // 最新步骤结果（供 Canvas 播放动画）
  const stepResult = ref<StepResult | null>(null)

  // 连锁待处理队列（动画播完后逐个处理）
  const pendingChainGroups = ref<Position[][]>([])
  const currentChainDepth = ref(0)

  // 融合统计（用于 ALCHEMY 型目标）
  const fusionCount = ref(0)
  // 最大连锁深度（用于 CHAIN_CHALLENGE 型目标）
  const maxChainDepth = ref(0)

  // ---- 计算属性 ----
  const levelConfig = computed(() => currentLevel.value)
  const remainSteps = computed(() => (currentLevel.value ? currentLevel.value.maxSteps - steps.value : 0))
  const allTargetsComplete = computed(() => targets.value.every(t => t.completed))

  // ---- 初始化关卡 ----
  function initLevel(levelId: number): void {
    const config = LEVELS.find(l => l.id === levelId)
    if (!config) return

    currentLevel.value = config
    grid.value = createGrid(config.rows, config.cols, config.colors)
    phase.value = 'idle'
    steps.value = 0
    score.value = 0
    fusionCount.value = 0
    maxChainDepth.value = 0
    pendingChainGroups.value = []
    currentChainDepth.value = 0
    stepResult.value = null

    targets.value = config.goals.map(g => ({
      goal: g,
      current: 0,
      completed: false,
    }))
  }

  // ---- 点击格子（主要游戏动作）----
  function clickCell(col: number, row: number): void {
    if (phase.value !== 'idle') return
    if (!currentLevel.value) return

    const connected = findConnected(grid.value, col, row)
    if (connected.length < 2) {
      // 无效点击：返回一个 isValid=false 的结果让 Canvas 做抖动
      stepResult.value = {
        eliminatedCells: [{ col, row }],
        eliminatedColor: grid.value[row]?.[col]?.color ?? 'RED',
        fusions: [],
        fusionEliminated: [],
        gravityMoves: [],
        newCells: [],
        chainGroups: [],
        chainDepth: 0,
        scoreGained: 0,
        isValid: false,
      }
      return
    }

    // 进入动画阶段
    phase.value = 'animating'
    steps.value++
    currentChainDepth.value = 0
    pendingChainGroups.value = []

    _processElimination(connected, 'click')
  }

  // ---- 处理一组消除（点击或连锁触发）----
  function _processElimination(
    cells: Position[],
    source: 'click' | 'chain',
  ): void {
    const g = grid.value
    const levelCfg = currentLevel.value!
    const eliminatedColor = g[cells[0].row][cells[0].col]!.color

    // 1. 检测融合反应（消除前网格）
    const fusions = detectFusions(g, cells, eliminatedColor)

    // 2. 在移除前记录主消除格的颜色
    const colorCounts: Partial<Record<ColorType, number>> = {}
    for (const pos of cells) {
      const c = g[pos.row]?.[pos.col]?.color
      if (c) colorCounts[c] = (colorCounts[c] ?? 0) + 1
    }

    // 3. 移除主消除格
    removeCells(g, cells)

    // 4. 执行融合消除，同时记录融合消除格颜色
    const fusionEliminated: Position[] = []
    for (const fusion of fusions) {
      const toRemove = fusion.affectedPositions.filter(p => g[p.row]?.[p.col] !== null)
      for (const pos of toRemove) {
        const c = g[pos.row]?.[pos.col]?.color
        if (c) colorCounts[c] = (colorCounts[c] ?? 0) + 1
      }
      fusionEliminated.push(...toRemove)
      removeCells(g, toRemove)
    }

    // 4. 重力下落
    const gravityMoves = applyGravity(g)

    // 5. 连锁检测必须在填充新格子『之前』执行
    //    否则随机新格子会触发假连锁，导致无限循环
    const allEliminated = [...cells, ...fusionEliminated]
    const chainGroups = detectChainGroups(g, allEliminated, levelCfg.chainTriggerMin)

    // 6. 填充新格子（连锁已确定，再填充不影响本轮结果）
    const newCells = fillGrid(g, levelCfg.colors)

    // 7. 计算得分
    const multiplier = getChainMultiplier(currentChainDepth.value)
    const fusionBonus = fusions.length > 0 ? 1.5 : 1
    const baseScore = (cells.length + fusionEliminated.length) * 10
    const scoreGained = Math.round(baseScore * multiplier * fusionBonus)
    score.value += scoreGained

    // 8. 更新目标进度
    _updateTargets(colorCounts, fusions)

    // 9. 保存步骤结果（Canvas 读取后播动画）
    stepResult.value = {
      eliminatedCells: cells,
      eliminatedColor,
      fusions,
      fusionEliminated,
      gravityMoves,
      newCells,
      chainGroups,
      chainDepth: currentChainDepth.value,
      scoreGained,
      isValid: true,
    }

    // 10. 保存待处理连锁组
    pendingChainGroups.value = chainGroups
  }

  // 连锁最大深度安全上限（防止极端情况死循环）
  const MAX_CHAIN_DEPTH = 12

  // ---- 动画播完后的回调（由 GameCanvas 调用）----
  function onAnimationComplete(): void {
    if (!currentLevel.value) return

    // 检查是否有待处理连锁（且未超安全上限）
    if (pendingChainGroups.value.length > 0 && currentChainDepth.value < MAX_CHAIN_DEPTH) {
      const chainGroup = pendingChainGroups.value.shift()!
      currentChainDepth.value++

      if (currentChainDepth.value > maxChainDepth.value) {
        maxChainDepth.value = currentChainDepth.value
      }

      _processElimination(chainGroup, 'chain')
      return
    }

    // 超出安全上限时清空剩余连锁队列
    pendingChainGroups.value = []

    // 所有连锁处理完毕，检查胜负
    const levelCfg = currentLevel.value
    const stepsDone = steps.value
    const maxStepsDone = levelCfg.maxSteps

    if (allTargetsComplete.value) {
      phase.value = 'win'
    } else if (stepsDone >= maxStepsDone) {
      phase.value = 'lose'
    } else {
      phase.value = 'idle'
    }
  }

  // ---- 更新目标进度 ----
  function _updateTargets(
    colorCounts: Partial<Record<ColorType, number>>,
    fusions: FusionResult[],
  ): void {
    // CLEAR_COLOR目标：直接用传入的颜色计数更新
    for (const target of targets.value) {
      if (target.completed) continue
      if (target.goal.type === 'CLEAR_COLOR' && target.goal.color) {
        const count = colorCounts[target.goal.color] ?? 0
        if (count > 0) {
          target.current = Math.min(target.current + count, target.goal.count)
          target.completed = target.current >= target.goal.count
        }
      }
    }

    // ALCHEMY
    if (fusions.length > 0) {
      fusionCount.value += fusions.length
    }

    // CHAIN_CHALLENGE
    if (currentChainDepth.value > maxChainDepth.value) {
      maxChainDepth.value = currentChainDepth.value
    }

    // 更新各目标
    for (const target of targets.value) {
      if (target.completed) continue
      const goal = target.goal

      if (goal.type === 'ALCHEMY') {
        target.current = fusionCount.value
        target.completed = target.current >= goal.count
      } else if (goal.type === 'CHAIN_CHALLENGE') {
        target.current = maxChainDepth.value
        target.completed = target.current >= goal.count
      } else if (goal.type === 'SCORE') {
        target.current = score.value
        target.completed = score.value >= goal.count
      }
      // CLEAR_COLOR 在 notifyElimination 中处理
    }
  }

  // ---- 重试当前关卡 ----
  function restartLevel(): void {
    if (currentLevel.value) {
      initLevel(currentLevel.value.id)
    }
  }

  // ---- 计算星级 ----
  function calcStars(): number {
    if (!currentLevel.value) return 0
    const cfg = currentLevel.value
    const ratio = remainSteps.value / cfg.maxSteps
    if (ratio >= cfg.starThresholds[1]) return 3
    if (ratio >= cfg.starThresholds[0]) return 2
    return 1
  }

  return {
    grid,
    currentLevel,
    phase,
    steps,
    score,
    targets,
    stepResult,
    remainSteps,
    allTargetsComplete,
    initLevel,
    clickCell,
    onAnimationComplete,
    restartLevel,
    calcStars,
  }
})
