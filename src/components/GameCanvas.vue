<template>
  <canvas
    ref="canvasRef"
    :style="{ cursor: gameStore.phase === 'idle' ? 'pointer' : 'default' }"
    @click="handleCanvasClick"
  />
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { useGameStore } from '@/stores/gameStore'
import type { ColorType, GravityMove, FillCell, FusionResult, Position, Particle } from '@/types/game'
import { COLOR_CONFIG } from '@/utils/colors'

const props = defineProps<{ cols: number; rows: number }>()

const gameStore = useGameStore()
const canvasRef = ref<HTMLCanvasElement | null>(null)
let ctx: CanvasRenderingContext2D | null = null
let rafId = 0

// ===========================
// Layout
// ===========================
let cellSize = 50
let offsetX = 0
let offsetY = 0
let cellRadius = 22

function rowToY(row: number): number { return offsetY + row * cellSize + cellSize / 2 }
function colToX(col: number): number { return offsetX + col * cellSize + cellSize / 2 }
function pixelToGrid(px: number, py: number): { col: number; row: number } | null {
  const col = Math.floor((px - offsetX) / cellSize)
  const row = Math.floor((py - offsetY) / cellSize)
  if (col < 0 || col >= props.cols || row < 0 || row >= props.rows) return null
  return { col, row }
}

// ===========================
// Visual cell
// ===========================
interface VisualCell {
  id: string
  col: number
  row: number
  visualY: number
  scale: number
  alpha: number
  color: ColorType
  glowColor: string     // for fusion highlight
  glowIntensity: number // 0-1 extra glow during fusion
  phase: 'idle' | 'popping' | 'falling' | 'appearing' | 'shaking' | 'fusionGlow'
  animStart: number
  animDuration: number
  fromY: number
  shakeOffset: number
}
const visualCells: VisualCell[] = []

// ===========================
// Fusion effects (rich, type-specific)
// ===========================
interface FusionBeam {
  type: 'H_BEAM' | 'V_BEAM'
  x: number
  y: number
  length: number
  color: string
  glowColor: string
  startTime: number
  duration: number
  progress: number  // 0�? sweep progress
}

interface FusionShockwave {
  x: number
  y: number
  radius: number
  maxRadius: number
  color: string
  startTime: number
  duration: number
  lineWidth: number
}

interface FusionLiquidColumn {
  col: number
  x: number
  topY: number
  bottomY: number
  color: string
  glowColor: string
  fillProgress: number // 0=top, 1=full column filled
  startTime: number
  duration: number
}

interface FusionRainbowBurst {
  x: number
  y: number
  rings: number       // ring count
  startTime: number
  duration: number
  progress: number
}

interface FlowTendril {
  x1: number; y1: number   // source bubble center
  x2: number; y2: number   // fusion center
  color1: string
  color2: string
  progress: number          // 0�?
  startTime: number
  duration: number
}

const fusionBeams: FusionBeam[] = []
const fusionShockwaves: FusionShockwave[] = []
const fusionColumns: FusionLiquidColumn[] = []
const fusionRainbows: FusionRainbowBurst[] = []
const flowTendrils: FlowTendril[] = []
const particles: Particle[] = []

// ===========================
// Animation state
// ===========================
let isAnimating = false
let animPhase: 'pop' | 'fusionEffect' | 'fall' | 'appear' | 'done' = 'done'
// track whether the fusion effect phase timer has elapsed
let fusionEffectStart = 0
let fusionEffectDuration = 0

// ===========================
// Build visual cells
// ===========================
function syncVisualsFromGrid(): void {
  visualCells.length = 0
  const g = gameStore.grid
  for (let r = 0; r < props.rows; r++) {
    for (let c = 0; c < props.cols; c++) {
      const cell = g[r]?.[c]
      if (cell) {
        visualCells.push({
          id: cell.id, col: c, row: r,
          visualY: rowToY(r), scale: 1, alpha: 1,
          color: cell.color,
          glowColor: COLOR_CONFIG[cell.color].mid,
          glowIntensity: 0,
          phase: 'idle', animStart: 0, animDuration: 0,
          fromY: rowToY(r), shakeOffset: 0,
        })
      }
    }
  }
}

// ===========================
// Play step result
// ===========================
function playStepResult(): void {
  const result = gameStore.stepResult
  if (!result) return

  if (!result.isValid) {
    const { col, row } = result.eliminatedCells[0]
    const vc = visualCells.find(v => v.col === col && v.row === row)
    if (vc) { vc.phase = 'shaking'; vc.animStart = performance.now(); vc.animDuration = 400 }
    isAnimating = false
    return
  }

  const now = performance.now()

  // �?Pop animation on eliminated cells (main group only �?not fusion range yet)
  for (const pos of result.eliminatedCells) {
    const vc = visualCells.find(v => v.col === pos.col && v.row === pos.row)
    if (vc) { vc.phase = 'popping'; vc.animStart = now; vc.animDuration = 200 }
  }

  // �?Pop particles for the eliminated color
  addPopParticles(result.eliminatedCells, result.eliminatedColor, now)

  // �?Build fusion effects (they play DURING pop, before fusionEliminated cells disappear)
  fusionEffectDuration = 0
  for (const fusion of result.fusions) {
    const delay = 120
    const dur = buildFusionEffect(fusion, now + delay)
    fusionEffectDuration = Math.max(fusionEffectDuration, delay + dur)
  }

  // �?After pop, highlight cells that will be fusion-eliminated (glow them)
  for (const pos of result.fusionEliminated) {
    const vc = visualCells.find(v => v.col === pos.col && v.row === pos.row)
    if (vc) {
      vc.phase = 'fusionGlow'
      vc.animStart = now + 100
      vc.animDuration = Math.max(fusionEffectDuration, 300)
      for (const f of result.fusions) {
        vc.glowColor = COLOR_CONFIG[f.fusionColor].mid
      }
    }
  }

  isAnimating = true
  animPhase = 'pop'
}

// ===========================
// Build concrete fusion effects by type
// Returns: suggested duration in ms
// ===========================
function buildFusionEffect(fusion: FusionResult, startTime: number): number {
  const cx = colToX(fusion.center.col)
  const cy = rowToY(fusion.center.row)
  const cfg = COLOR_CONFIG[fusion.fusionColor]

  // Flow tendrils from source cells toward fusion center
  const result = gameStore.stepResult!
  const srcPositions = result.eliminatedCells.slice(0, 6) // sample up to 6
  for (const pos of srcPositions) {
    flowTendrils.push({
      x1: colToX(pos.col), y1: rowToY(pos.row),
      x2: cx, y2: cy,
      color1: COLOR_CONFIG[result.eliminatedColor].mid,
      color2: cfg.mid,
      progress: 0,
      startTime,
      duration: 200,
    })
  }

  if (fusion.type === 'CROSS') {
    // Horizontal beam - extends 2 cells left and right of center
    fusionBeams.push({
      type: 'H_BEAM',
      x: cx - 2 * cellSize, y: cy,
      length: 4 * cellSize,
      color: cfg.mid,
      glowColor: cfg.glow,
      startTime: startTime + 180,
      duration: 380,
      progress: 0,
    })
    // Vertical beam - extends 2 cells above and below center
    fusionBeams.push({
      type: 'V_BEAM',
      x: cx, y: cy - 2 * cellSize,
      length: 4 * cellSize,
      color: cfg.mid,
      glowColor: cfg.glow,
      startTime: startTime + 220,
      duration: 340,
      progress: 0,
    })
    // Shockwave at center
    fusionShockwaves.push({
      x: cx, y: cy,
      radius: cellRadius,
      maxRadius: cellSize * 2,
      color: cfg.mid,
      startTime: startTime + 180,
      duration: 400,
      lineWidth: 4,
    })
    // Beam particles (reduced count for smaller cross)
    spawnBeamParticles(cx, cy, cfg.mid, cfg.light, startTime + 200, 20)
    return 620

  } else if (fusion.type === 'COLUMN') {
    fusionColumns.push({
      col: fusion.center.col,
      x: cx,
      topY: offsetY,
      bottomY: offsetY + props.rows * cellSize,
      color: cfg.mid,
      glowColor: cfg.glow,
      fillProgress: 0,
      startTime: startTime + 160,
      duration: 450,
    })
    // Splash particles at top then bottom
    spawnColumnSplashParticles(cx, offsetY, cfg.light, startTime + 160)
    spawnColumnSplashParticles(cx, offsetY + props.rows * cellSize, cfg.light, startTime + 550)
    return 650

  } else if (fusion.type === 'AREA_3x3') {
    // 2 concentric rings, tighter radius for 2×2 area
    for (let i = 0; i < 2; i++) {
      fusionShockwaves.push({
        x: cx, y: cy,
        radius: cellRadius * 0.3,
        maxRadius: cellSize * (1.0 + i * 0.5),
        color: cfg.mid,
        startTime: startTime + 100 + i * 80,
        duration: 300 + i * 40,
        lineWidth: 3 - i * 0.5,
      })
    }
    // Center flash fill
    spawnAreaParticles(cx, cy, cfg.mid, cfg.light, startTime + 100, 16)
    return 530

  } else if (fusion.type === 'RAINBOW_BLAST') {
    fusionRainbows.push({
      x: cx, y: cy,
      rings: 5,
      startTime: startTime + 80,
      duration: 700,
      progress: 0,
    })
    for (let i = 0; i < 4; i++) {
      fusionShockwaves.push({
        x: cx, y: cy,
        radius: cellRadius * 0.3,
        maxRadius: cellSize * (2 + i * 1.2),
        color: RAINBOW_COLORS[i % RAINBOW_COLORS.length],
        startTime: startTime + 80 + i * 60,
        duration: 500,
        lineWidth: 3,
      })
    }
    spawnRainbowParticles(cx, cy, startTime + 100)
    return 800
  }
  return 400
}

const RAINBOW_COLORS = ['#FF4B4B', '#FFD84B', '#22C55E', '#4B8FFF', '#A855F7', '#F97316', '#FF5599']

function spawnBeamParticles(cx: number, cy: number, mid: string, light: string, startTime: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const isH = Math.random() > 0.5
    const t = startTime + Math.random() * 200
    const angle = isH ? (Math.random() > 0.5 ? 0 : Math.PI) : (Math.random() > 0.5 ? Math.PI / 2 : -Math.PI / 2)
    const spread = (Math.random() - 0.5) * 0.6
    const speed = 3 + Math.random() * 5
    particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle + spread) * speed,
      vy: Math.sin(angle + spread) * speed,
      radius: 2 + Math.random() * 3,
      color: Math.random() > 0.5 ? mid : light,
      alpha: 0.9,
      life: -t / 1000 * 30, // delay via negative life (will be negative, skip until 0)
      maxLife: 1.2,
    })
  }
}

function spawnColumnSplashParticles(cx: number, y: number, color: string, startTime: number): void {
  for (let i = 0; i < 14; i++) {
    const angle = Math.PI * (0.2 + Math.random() * 0.6) * (y < rowToY(3) ? 1 : -1)
    const speed = 2 + Math.random() * 4
    particles.push({
      x: cx, y,
      vx: (Math.random() - 0.5) * speed,
      vy: Math.cos(angle) * speed * (y < rowToY(3) ? -1 : 1),
      radius: 2 + Math.random() * 3,
      color,
      alpha: 0.9,
      life: -startTime / 600,
      maxLife: 1.0,
    })
  }
}

function spawnAreaParticles(cx: number, cy: number, mid: string, light: string, startTime: number, count = 28): void {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.3
    const speed = 2 + Math.random() * 5
    particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 2 + Math.random() * 4,
      color: Math.random() > 0.5 ? mid : light,
      alpha: 0.9,
      life: -startTime / 500,
      maxLife: 1.3,
    })
  }
}

function spawnRainbowParticles(cx: number, cy: number, startTime: number): void {
  for (let i = 0; i < 60; i++) {
    const angle = Math.random() * Math.PI * 2
    const speed = 2 + Math.random() * 7
    particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 2 + Math.random() * 4,
      color: RAINBOW_COLORS[Math.floor(Math.random() * RAINBOW_COLORS.length)],
      alpha: 0.95,
      life: -startTime / 400,
      maxLife: 1.5 + Math.random() * 0.5,
    })
  }
}

function addPopParticles(positions: Position[], color: ColorType, _now: number): void {
  const cfg = COLOR_CONFIG[color]
  for (const pos of positions) {
    const x = colToX(pos.col)
    const y = rowToY(pos.row)
    for (let i = 0; i < 5; i++) {
      const angle = (Math.PI * 2 * i) / 5 + Math.random() * 0.4
      const speed = 1.5 + Math.random() * 2.5
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2 + Math.random() * 2.5,
        color: cfg.light,
        alpha: 0.85, life: 0, maxLife: 0.7 + Math.random() * 0.3,
      })
    }
  }
}

// ===========================
// Animation tick
// ===========================
function updateAnimations(now: number): boolean {
  let still = false

  // --- PHASE: pop ---
  if (animPhase === 'pop') {
    let allDone = true
    for (const vc of visualCells) {
      if (vc.phase === 'popping') {
        const t = Math.min((now - vc.animStart) / vc.animDuration, 1)
        vc.scale = 1 - easeInQuad(t)
        vc.alpha = 1 - t
        if (t < 1) allDone = false
      }
    }
    if (allDone) {
      visualCells.filter(v => v.phase === 'popping').forEach(v => visualCells.splice(visualCells.indexOf(v), 1))

      // Check if we have fusion effects to play
      if (fusionEffectDuration > 0) {
        fusionEffectStart = now
        animPhase = 'fusionEffect'
      } else {
        startFallPhase(now)
      }
    } else {
      still = true
    }
  }

  // --- PHASE: fusionEffect ---
  if (animPhase === 'fusionEffect') {
    // Update fusionGlow cells
    for (const vc of visualCells) {
      if (vc.phase === 'fusionGlow') {
        const t = Math.min((now - vc.animStart) / vc.animDuration, 1)
        vc.glowIntensity = Math.sin(t * Math.PI) * 1.4  // pulse up then down
        if (t >= 1) { vc.phase = 'popping'; vc.animStart = now; vc.animDuration = 180 }
      }
    }

    const elapsed = now - fusionEffectStart
    if (elapsed >= fusionEffectDuration) {
      // Pop the fusionGlow cells that haven't started popping yet
      for (const vc of visualCells) {
        if (vc.phase === 'fusionGlow') {
          vc.phase = 'popping'; vc.animStart = now; vc.animDuration = 180
        }
      }
      animPhase = 'pop' // re-enter pop to clear the fusionEliminated cells
      fusionEffectDuration = 0
    } else {
      still = true
    }
  }

  // --- Second pop pass (fusion cells) �?re-used 'pop' phase after fusionEffect ---
  // This is handled by the pop block above, but after the fusionEffect block flips us back to pop,
  // on the next tick the pop block will run again and clear fusionGlow→popping cells

  // --- PHASE: fall ---
  if (animPhase === 'fall') {
    let allDone = true
    for (const vc of visualCells) {
      if (vc.phase === 'falling') {
        const t = Math.min((now - vc.animStart) / vc.animDuration, 1)
        vc.visualY = vc.fromY + (rowToY(vc.row) - vc.fromY) * easeOutBounce(t)
        if (t < 1) allDone = false
        else { vc.phase = 'idle'; vc.visualY = rowToY(vc.row) }
      }
    }
    if (allDone) {
      const result = gameStore.stepResult!
      for (const fc of result.newCells) {
        visualCells.push({
          id: `new-${fc.col}-${fc.row}-${now}`,
          col: fc.col, row: fc.row,
          visualY: rowToY(fc.row), scale: 0, alpha: 0,
          color: fc.color,
          glowColor: COLOR_CONFIG[fc.color].mid,
          glowIntensity: 0,
          phase: 'appearing', animStart: now, animDuration: 200,
          fromY: rowToY(fc.row), shakeOffset: 0,
        })
      }
      animPhase = 'appear'
    } else { still = true }
  }

  // --- PHASE: appear ---
  if (animPhase === 'appear') {
    let allDone = true
    for (const vc of visualCells) {
      if (vc.phase === 'appearing') {
        const t = Math.min((now - vc.animStart) / vc.animDuration, 1)
        vc.scale = easeOutBack(t); vc.alpha = t
        if (t < 1) allDone = false
        else { vc.phase = 'idle'; vc.scale = 1; vc.alpha = 1 }
      }
    }
    if (allDone) animPhase = 'done'
    else still = true
  }

  // --- Shaking ---
  for (const vc of visualCells) {
    if (vc.phase === 'shaking') {
      const t = (now - vc.animStart) / vc.animDuration
      if (t >= 1) { vc.phase = 'idle'; vc.shakeOffset = 0 }
      else { vc.shakeOffset = Math.sin(t * Math.PI * 7) * 5 * (1 - t); still = true }
    }
  }

  // --- Flow tendrils ---
  for (let i = flowTendrils.length - 1; i >= 0; i--) {
    const ft = flowTendrils[i]
    const elapsed = now - ft.startTime
    if (elapsed < 0) { still = true; continue }
    ft.progress = Math.min(elapsed / ft.duration, 1)
    if (ft.progress >= 1) flowTendrils.splice(i, 1)
    else still = true
  }

  // --- Beams ---
  for (let i = fusionBeams.length - 1; i >= 0; i--) {
    const b = fusionBeams[i]
    const elapsed = now - b.startTime
    if (elapsed < 0) { still = true; continue }
    b.progress = Math.min(elapsed / b.duration, 1)
    if (b.progress >= 1) fusionBeams.splice(i, 1)
    else still = true
  }

  // --- Shockwaves ---
  for (let i = fusionShockwaves.length - 1; i >= 0; i--) {
    const s = fusionShockwaves[i]
    const elapsed = now - s.startTime
    if (elapsed < 0) { still = true; continue }
    const t = Math.min(elapsed / s.duration, 1)
    s.radius = s.maxRadius * easeOutQuad(t)
    if (t >= 1) fusionShockwaves.splice(i, 1)
    else still = true
  }

  // --- Liquid columns ---
  for (let i = fusionColumns.length - 1; i >= 0; i--) {
    const col = fusionColumns[i]
    const elapsed = now - col.startTime
    if (elapsed < 0) { still = true; continue }
    col.fillProgress = Math.min(elapsed / col.duration, 1)
    if (col.fillProgress >= 1) fusionColumns.splice(i, 1)
    else still = true
  }

  // --- Rainbow bursts ---
  for (let i = fusionRainbows.length - 1; i >= 0; i--) {
    const rb = fusionRainbows[i]
    const elapsed = now - rb.startTime
    if (elapsed < 0) { still = true; continue }
    rb.progress = Math.min(elapsed / rb.duration, 1)
    if (rb.progress >= 1) fusionRainbows.splice(i, 1)
    else still = true
  }

  // --- Particles ---
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]
    if (p.life < 0) { p.life += 0.016; still = true; continue }
    p.x += p.vx; p.y += p.vy; p.vy += 0.12
    p.life += 0.025
    p.alpha = (1 - p.life / p.maxLife) * 0.9
    if (p.life >= p.maxLife) particles.splice(i, 1)
    else still = true
  }

  return still
}

function startFallPhase(now: number): void {
  const result = gameStore.stepResult!
  for (const move of result.gravityMoves) {
    const vc = visualCells.find(v => v.col === move.col && v.row === move.fromRow)
    if (vc) {
      vc.row = move.toRow; vc.fromY = vc.visualY
      vc.phase = 'falling'; vc.animStart = now
      vc.animDuration = 280 + (move.toRow - move.fromRow) * 25
    }
  }
  animPhase = 'fall'
}

// ===========================
// Easing
// ===========================
function easeInQuad(t: number) { return t * t }
function easeOutQuad(t: number) { return 1 - (1 - t) * (1 - t) }
function easeOutBounce(t: number): number {
  if (t < 1 / 2.75) return 7.5625 * t * t
  if (t < 2 / 2.75) return 7.5625 * (t -= 1.5 / 2.75) * t + 0.75
  if (t < 2.5 / 2.75) return 7.5625 * (t -= 2.25 / 2.75) * t + 0.9375
  return 7.5625 * (t -= 2.625 / 2.75) * t + 0.984375
}
function easeOutBack(t: number): number {
  const c1 = 1.70158, c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

// ===========================
// Draw
// ===========================
function draw(now: number): void {
  if (!ctx || !canvasRef.value) return
  const dpr = window.devicePixelRatio || 1
  const W = canvasRef.value.clientWidth
  const H = canvasRef.value.clientHeight
  ctx.clearRect(0, 0, W * dpr, H * dpr)

  drawBackground(W * dpr, H * dpr)
  drawGridLines()
  drawFusionColumns(now)
  drawFlowTendrils()
  drawFusionBeams(now)
  drawFusionShockwaves()
  drawFusionRainbows(now)
  drawCells()
  drawParticles()
}

function drawBackground(w: number, h: number): void {
  if (!ctx) return
  const grad = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.7)
  grad.addColorStop(0, '#1e1040')
  grad.addColorStop(1, '#0d0820')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
}

function drawGridLines(): void {
  if (!ctx) return
  ctx.strokeStyle = 'rgba(255,255,255,0.04)'
  ctx.lineWidth = 1
  for (let c = 0; c <= props.cols; c++) {
    const x = offsetX + c * cellSize
    ctx.beginPath(); ctx.moveTo(x, offsetY); ctx.lineTo(x, offsetY + props.rows * cellSize); ctx.stroke()
  }
  for (let r = 0; r <= props.rows; r++) {
    const y = offsetY + r * cellSize
    ctx.beginPath(); ctx.moveTo(offsetX, y); ctx.lineTo(offsetX + props.cols * cellSize, y); ctx.stroke()
  }
}

function drawFlowTendrils(): void {
  if (!ctx) return
  for (const ft of flowTendrils) {
    const tx = ft.x1 + (ft.x2 - ft.x1) * ft.progress
    const ty = ft.y1 + (ft.y2 - ft.y1) * ft.progress
    const alpha = (1 - ft.progress) * 0.7

    ctx.save()
    const grad = ctx.createLinearGradient(ft.x1, ft.y1, tx, ty)
    grad.addColorStop(0, ft.color1 + '00')
    grad.addColorStop(0.4, ft.color1)
    grad.addColorStop(1, ft.color2)
    ctx.strokeStyle = grad
    ctx.lineWidth = 3 * (1 - ft.progress * 0.5)
    ctx.globalAlpha = alpha
    ctx.shadowColor = ft.color2
    ctx.shadowBlur = 8
    ctx.beginPath()
    ctx.moveTo(ft.x1, ft.y1)
    // slight quadratic curve toward center
    const mx = (ft.x1 + ft.x2) / 2 + (ft.y2 - ft.y1) * 0.12
    const my = (ft.y1 + ft.y2) / 2 - (ft.x2 - ft.x1) * 0.12
    ctx.quadraticCurveTo(mx, my, tx, ty)
    ctx.stroke()
    ctx.restore()
  }
}

function drawFusionBeams(now: number): void {
  if (!ctx) return
  for (const b of fusionBeams) {
    ctx.save()
    const t = b.progress
    // beam sweeps from center outward in both directions
    const alpha = t < 0.15 ? t / 0.15 : t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1
    ctx.globalAlpha = alpha * 0.9

    if (b.type === 'H_BEAM') {
      const halfLen = (b.length * t * 0.5)
      const cx = b.x + b.length / 2
      // core beam
      const grad = ctx.createLinearGradient(cx - halfLen, b.y, cx + halfLen, b.y)
      grad.addColorStop(0, 'transparent')
      grad.addColorStop(0.1, b.color)
      grad.addColorStop(0.5, '#ffffff')
      grad.addColorStop(0.9, b.color)
      grad.addColorStop(1, 'transparent')
      ctx.shadowColor = b.glowColor
      ctx.shadowBlur = 24
      ctx.strokeStyle = grad
      ctx.lineWidth = 8
      ctx.beginPath(); ctx.moveTo(cx - halfLen, b.y); ctx.lineTo(cx + halfLen, b.y); ctx.stroke()
      // thin bright core
      ctx.lineWidth = 2
      ctx.strokeStyle = '#ffffff'
      ctx.shadowBlur = 8
      ctx.beginPath(); ctx.moveTo(cx - halfLen, b.y); ctx.lineTo(cx + halfLen, b.y); ctx.stroke()
    } else {
      const halfLen = (b.length * t * 0.5)
      const cy = b.y + b.length / 2
      const grad = ctx.createLinearGradient(b.x, cy - halfLen, b.x, cy + halfLen)
      grad.addColorStop(0, 'transparent')
      grad.addColorStop(0.1, b.color)
      grad.addColorStop(0.5, '#ffffff')
      grad.addColorStop(0.9, b.color)
      grad.addColorStop(1, 'transparent')
      ctx.shadowColor = b.glowColor
      ctx.shadowBlur = 24
      ctx.strokeStyle = grad
      ctx.lineWidth = 8
      ctx.beginPath(); ctx.moveTo(b.x, cy - halfLen); ctx.lineTo(b.x, cy + halfLen); ctx.stroke()
      ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff'; ctx.shadowBlur = 8
      ctx.beginPath(); ctx.moveTo(b.x, cy - halfLen); ctx.lineTo(b.x, cy + halfLen); ctx.stroke()
    }
    ctx.restore()
  }
}

function drawFusionShockwaves(): void {
  if (!ctx) return
  for (const s of fusionShockwaves) {
    const t = s.radius / s.maxRadius
    const alpha = (1 - t) * 0.85
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.strokeStyle = s.color
    ctx.lineWidth = s.lineWidth * (1 - t * 0.5)
    ctx.shadowColor = s.color
    ctx.shadowBlur = 18
    ctx.beginPath()
    ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }
}

function drawFusionColumns(_now: number): void {
  if (!ctx) return
  for (const col of fusionColumns) {
    const t = easeOutQuad(col.fillProgress)
    const currentY = col.topY + (col.bottomY - col.topY) * t

    ctx.save()
    // Column fill (translucent)
    const grad = ctx.createLinearGradient(col.x, col.topY, col.x, currentY)
    grad.addColorStop(0, col.color + '18')
    grad.addColorStop(0.6, col.color + '55')
    grad.addColorStop(1, col.color + 'BB')
    ctx.fillStyle = grad
    const colW = cellSize * 0.85
    ctx.fillRect(col.x - colW / 2, col.topY, colW, currentY - col.topY)

    // Leading edge bright line
    ctx.shadowColor = col.glowColor
    ctx.shadowBlur = 20
    ctx.strokeStyle = col.color
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(col.x - colW / 2, currentY)
    ctx.lineTo(col.x + colW / 2, currentY)
    ctx.stroke()

    // Center highlight line
    ctx.globalAlpha = 0.5
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 1.5
    ctx.shadowBlur = 0
    ctx.beginPath()
    ctx.moveTo(col.x, col.topY)
    ctx.lineTo(col.x, currentY)
    ctx.stroke()

    ctx.restore()
  }
}

function drawFusionRainbows(now: number): void {
  if (!ctx) return
  for (const rb of fusionRainbows) {
    const t = rb.progress
    ctx.save()

    // Multiple colored rings
    for (let i = 0; i < rb.rings; i++) {
      const ringT = Math.max(0, Math.min(1, (t - i * 0.08) * 1.4))
      if (ringT <= 0) continue
      const r = cellSize * (0.5 + ringT * (2 + i * 0.7))
      const alpha = (1 - ringT) * (0.8 - i * 0.1)
      ctx.globalAlpha = alpha
      ctx.strokeStyle = RAINBOW_COLORS[i % RAINBOW_COLORS.length]
      ctx.lineWidth = 4 - i * 0.4
      ctx.shadowColor = RAINBOW_COLORS[i % RAINBOW_COLORS.length]
      ctx.shadowBlur = 16
      ctx.beginPath()
      ctx.arc(rb.x, rb.y, r, 0, Math.PI * 2)
      ctx.stroke()
    }

    // Rainbow center flash at peak
    if (t < 0.35) {
      const flashAlpha = Math.sin(t / 0.35 * Math.PI) * 0.5
      ctx.globalAlpha = flashAlpha
      const flashR = cellSize * 2 * (t / 0.35)
      const grad = ctx.createRadialGradient(rb.x, rb.y, 0, rb.x, rb.y, flashR)
      grad.addColorStop(0, '#ffffff')
      RAINBOW_COLORS.forEach((c, i) => grad.addColorStop(0.15 + i * 0.1, c))
      grad.addColorStop(1, 'transparent')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(rb.x, rb.y, flashR, 0, Math.PI * 2)
      ctx.fill()
    }

    ctx.restore()
  }
}

function drawCells(): void {
  if (!ctx) return
  for (const vc of visualCells) {
    if (vc.scale <= 0 || vc.alpha <= 0) continue
    const cfg = COLOR_CONFIG[vc.color]
    const x = colToX(vc.col) + vc.shakeOffset
    const y = vc.visualY
    const r = cellRadius * vc.scale

    ctx.save()
    ctx.globalAlpha = vc.alpha
    ctx.translate(x, y)

    // Extra fusion glow ring
    if (vc.glowIntensity > 0) {
      ctx.save()
      ctx.globalAlpha = vc.alpha * vc.glowIntensity * 0.8
      ctx.strokeStyle = vc.glowColor
      ctx.lineWidth = 3 + vc.glowIntensity * 4
      ctx.shadowColor = vc.glowColor
      ctx.shadowBlur = 20 + vc.glowIntensity * 20
      ctx.beginPath()
      ctx.arc(0, 0, r * (1.1 + vc.glowIntensity * 0.3), 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    // Outer glow
    ctx.shadowColor = cfg.glow
    ctx.shadowBlur = vc.glowIntensity > 0 ? 22 : 12

    // Bubble gradient
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.05, 0, 0, r)
    grad.addColorStop(0, cfg.light)
    grad.addColorStop(0.55, cfg.mid)
    grad.addColorStop(1, cfg.dark)
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.fillStyle = grad
    ctx.fill()

    // Rim
    ctx.shadowBlur = 0
    ctx.strokeStyle = 'rgba(0,0,0,0.2)'
    ctx.lineWidth = 1
    ctx.stroke()

    // Specular highlight
    ctx.beginPath()
    ctx.arc(-r * 0.28, -r * 0.32, r * 0.22, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255,255,255,0.38)'
    ctx.fill()

    ctx.restore()
  }
}

function drawParticles(): void {
  if (!ctx) return
  for (const p of particles) {
    if (p.life < 0) continue
    ctx.save()
    ctx.globalAlpha = p.alpha
    ctx.fillStyle = p.color
    ctx.shadowColor = p.color
    ctx.shadowBlur = 6
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
}

// ===========================
// Resize
// ===========================
function resizeCanvas(): void {
  if (!canvasRef.value) return
  const dpr = window.devicePixelRatio || 1
  const container = canvasRef.value.parentElement
  if (!container) return
  const W = container.clientWidth
  const H = container.clientHeight
  canvasRef.value.width = W * dpr
  canvasRef.value.height = H * dpr
  canvasRef.value.style.width = `${W}px`
  canvasRef.value.style.height = `${H}px`
  if (ctx) ctx.scale(dpr, dpr)
  const padX = 20, padY = 20
  const maxCellW = (W - padX * 2) / props.cols
  const maxCellH = (H - padY * 2) / props.rows
  cellSize = Math.floor(Math.min(maxCellW, maxCellH, 58))
  cellRadius = cellSize * 0.42
  offsetX = Math.floor((W - props.cols * cellSize) / 2)
  offsetY = Math.floor((H - props.rows * cellSize) / 2)
  syncVisualsFromGrid()
}

// ===========================
// RAF loop
// ===========================
function loop(now: number): void {
  updateAnimations(now)
  draw(now)

  if (isAnimating && animPhase === 'done') {
    isAnimating = false
    gameStore.onAnimationComplete()
  }

  rafId = requestAnimationFrame(loop)
}

// ===========================
// Click handler
// ===========================
function handleCanvasClick(e: MouseEvent): void {
  if (!canvasRef.value) return
  const rect = canvasRef.value.getBoundingClientRect()
  const pos = pixelToGrid(e.clientX - rect.left, e.clientY - rect.top)
  if (!pos) return
  gameStore.clickCell(pos.col, pos.row)
}

watch(() => gameStore.stepResult, (result) => { if (result) playStepResult() })

onMounted(() => {
  if (!canvasRef.value) return
  ctx = canvasRef.value.getContext('2d')!
  resizeCanvas()
  syncVisualsFromGrid()
  rafId = requestAnimationFrame(loop)
  window.addEventListener('resize', handleResize)
})
onUnmounted(() => {
  cancelAnimationFrame(rafId)
  window.removeEventListener('resize', handleResize)
})

let resizeTimer = 0
function handleResize(): void {
  clearTimeout(resizeTimer)
  resizeTimer = window.setTimeout(() => {
    if (ctx) ctx.setTransform(1, 0, 0, 1, 0, 0)
    resizeCanvas()
  }, 100)
}

defineExpose({ syncVisualsFromGrid })
</script>

<style scoped>
canvas { display: block; width: 100%; height: 100%; }
</style>

