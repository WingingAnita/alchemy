// ===========================
// 颜色类型
// ===========================
export type ColorType =
  | 'RED'
  | 'BLUE'
  | 'YELLOW'
  | 'PURPLE'
  | 'GREEN'
  | 'ORANGE'
  | 'PINK'
  | 'RAINBOW'

// 融合反应类型
export type FusionType = 'CROSS' | 'COLUMN' | 'AREA_3x3' | 'RAINBOW_BLAST'

// 游戏阶段
export type GamePhase = 'idle' | 'animating' | 'win' | 'lose'

// 关卡目标类型
export type GoalType = 'CLEAR_COLOR' | 'ALCHEMY' | 'CHAIN_CHALLENGE' | 'SCORE'

// ===========================
// 基础数据结构
// ===========================
export interface Cell {
  id: string
  color: ColorType
  locked: boolean
  lockCount: number
}

export interface Position {
  col: number
  row: number
}

// ===========================
// 融合反应结果
// ===========================
export interface FusionResult {
  type: FusionType
  center: Position
  affectedPositions: Position[]
  sourceColors: [ColorType, ColorType]
  fusionColor: ColorType
}

// ===========================
// 重力移动记录
// ===========================
export interface GravityMove {
  col: number
  fromRow: number
  toRow: number
}

// ===========================
// 新填充格子记录
// ===========================
export interface FillCell {
  col: number
  row: number
  color: ColorType
}

// ===========================
// 单步执行结果（供Canvas动画使用）
// ===========================
export interface StepResult {
  eliminatedCells: Position[]      // 被消除的格子（初次点击）
  eliminatedColor: ColorType       // 消除颜色
  fusions: FusionResult[]          // 触发的融合反应
  fusionEliminated: Position[]     // 融合消除的格子
  gravityMoves: GravityMove[]      // 重力下落移动
  newCells: FillCell[]             // 新填充格子
  chainGroups: Position[][]        // 连锁触发的消除组
  chainDepth: number               // 连锁深度
  scoreGained: number
  isValid: boolean                 // 是否有效点击
}

// ===========================
// 关卡目标配置
// ===========================
export interface GoalConfig {
  type: GoalType
  color?: ColorType
  count: number
  description: string
}

// ===========================
// 关卡配置
// ===========================
export interface LevelConfig {
  id: number
  name: string
  description: string
  cols: number
  rows: number
  maxSteps: number
  colors: ColorType[]
  goals: GoalConfig[]
  chainTriggerMin: number
  starThresholds: [number, number]  // [二星最低剩余步数比, 三星最低剩余步数比]
}

// ===========================
// 目标进度
// ===========================
export interface TargetProgress {
  goal: GoalConfig
  current: number
  completed: boolean
}

// ===========================
// 关卡存档
// ===========================
export interface LevelSave {
  levelId: number
  stars: number          // 0-3
  bestScore: number
}

// ===========================
// 动画粒子
// ===========================
export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  color: string
  alpha: number
  life: number     // 0→1 表示消亡进度
  maxLife: number
}

// ===========================
// 场景视图枚举
// ===========================
export type SceneView = 'menu' | 'levelSelect' | 'game' | 'result'
