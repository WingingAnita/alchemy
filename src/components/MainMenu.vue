<template>
  <div class="main-menu">
    <!-- Background particles -->
    <canvas ref="bgCanvas" class="bg-canvas" />

    <div class="menu-content">
      <div class="logo">
        <div class="logo-icon">🧪</div>
        <h1 class="logo-title">气泡炼金术</h1>
        <p class="logo-sub">Bubble Alchemy</p>
      </div>

      <div class="menu-buttons">
        <button class="btn btn-primary" @click="emit('start')">
          <span class="btn-icon">▶</span> 开始游戏
        </button>
        <button class="btn btn-secondary" @click="emit('levelSelect')">
          <span class="btn-icon">📖</span> 选择关卡
        </button>
      </div>

      <div class="menu-footer">
        <p class="tip">💡 点击 2 个以上相邻同色气泡消除，相邻不同色触发炼金反应！</p>
        <p class="version">v0.1 prototype</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'

const emit = defineEmits<{
  (e: 'start'): void
  (e: 'levelSelect'): void
}>()

const bgCanvas = ref<HTMLCanvasElement | null>(null)
let rafId = 0

interface BgBubble {
  x: number; y: number; r: number
  vx: number; vy: number
  color: string; alpha: number
}

const bubbles: BgBubble[] = []
const COLORS = ['#FF4B4B', '#4B8FFF', '#FFD84B', '#A855F7', '#22C55E', '#F97316']

onMounted(() => {
  const canvas = bgCanvas.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')!

  function resize() {
    canvas!.width = window.innerWidth
    canvas!.height = window.innerHeight
  }
  resize()
  window.addEventListener('resize', resize)

  // Init bubbles
  for (let i = 0; i < 30; i++) {
    bubbles.push({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 8 + Math.random() * 20,
      vx: (Math.random() - 0.5) * 0.4,
      vy: -0.3 - Math.random() * 0.4,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      alpha: 0.1 + Math.random() * 0.2,
    })
  }

  function frame() {
    ctx.clearRect(0, 0, canvas!.width, canvas!.height)
    for (const b of bubbles) {
      b.x += b.vx
      b.y += b.vy
      if (b.y < -b.r * 2) {
        b.y = canvas!.height + b.r
        b.x = Math.random() * canvas!.width
      }
      ctx.save()
      ctx.globalAlpha = b.alpha
      ctx.beginPath()
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
      ctx.strokeStyle = b.color
      ctx.lineWidth = 1.5
      ctx.stroke()
      ctx.restore()
    }
    rafId = requestAnimationFrame(frame)
  }
  rafId = requestAnimationFrame(frame)

  onUnmounted(() => {
    cancelAnimationFrame(rafId)
    window.removeEventListener('resize', resize)
  })
})
</script>

<style scoped>
.main-menu {
  width: 100%;
  height: 100%;
  position: relative;
  background: radial-gradient(ellipse at center, #1e1040 0%, #0d0820 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.bg-canvas {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.menu-content {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 48px;
}
.logo {
  text-align: center;
}
.logo-icon {
  font-size: 72px;
  filter: drop-shadow(0 0 20px rgba(168, 85, 247, 0.8));
  margin-bottom: 12px;
}
.logo-title {
  font-size: 42px;
  font-weight: 900;
  background: linear-gradient(135deg, #FFD84B, #F97316, #A855F7);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  margin: 0;
  letter-spacing: 4px;
  text-shadow: none;
}
.logo-sub {
  color: rgba(255, 255, 255, 0.45);
  font-size: 16px;
  letter-spacing: 6px;
  margin: 8px 0 0;
}
.menu-buttons {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 240px;
}
.btn {
  width: 100%;
  padding: 14px 24px;
  border: none;
  border-radius: 12px;
  font-size: 18px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  letter-spacing: 1px;
}
.btn-primary {
  background: linear-gradient(135deg, #A855F7, #7C3AED);
  color: white;
  box-shadow: 0 0 24px rgba(168, 85, 247, 0.5);
}
.btn-primary:hover {
  transform: translateY(-2px);
  box-shadow: 0 0 36px rgba(168, 85, 247, 0.7);
}
.btn-secondary {
  background: rgba(255, 255, 255, 0.1);
  color: rgba(255, 255, 255, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.15);
}
.btn-secondary:hover {
  background: rgba(255, 255, 255, 0.18);
  transform: translateY(-2px);
}
.btn-icon {
  font-size: 16px;
}
.menu-footer {
  text-align: center;
}
.tip {
  color: rgba(255, 255, 255, 0.35);
  font-size: 13px;
  max-width: 320px;
  line-height: 1.6;
  margin: 0 0 8px;
}
.version {
  color: rgba(255, 255, 255, 0.2);
  font-size: 11px;
  margin: 0;
}
</style>
