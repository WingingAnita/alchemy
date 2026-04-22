<template>
  <div class="game-view">
    <!-- HUD -->
    <GameHUD @pause="showPause = true" />

    <!-- Canvas area -->
    <div class="canvas-wrapper">
      <GameCanvas
        ref="canvasRef"
        :cols="gameStore.currentLevel?.cols ?? 8"
        :rows="gameStore.currentLevel?.rows ?? 9"
      />
    </div>

    <!-- Fusion tip flash -->
    <Transition name="tip-fade">
      <div v-if="fusionTip" class="fusion-tip">{{ fusionTip }}</div>
    </Transition>

    <!-- Pause overlay -->
    <Transition name="modal-fade">
      <div v-if="showPause" class="pause-overlay" @click.self="showPause = false">
        <div class="pause-card">
          <h2>⏸ 暂停</h2>
          <button class="btn btn-resume" @click="showPause = false">▶ 继续游戏</button>
          <button class="btn btn-restart" @click="restartLevel">🔄 重试关卡</button>
          <button class="btn btn-quit" @click="emit('quit')">🏠 返回菜单</button>
        </div>
      </div>
    </Transition>

    <!-- Result modal -->
    <ResultModal
      :show="gameStore.phase === 'win' || gameStore.phase === 'lose'"
      :type="gameStore.phase === 'win' ? 'win' : 'lose'"
      :score="gameStore.score"
      :best-score="bestScore"
      :stars="stars"
      :has-next="hasNextLevel"
      @retry="restartLevel"
      @next="goNextLevel"
      @menu="emit('quit')"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { useGameStore } from '@/stores/gameStore'
import { useProgressStore } from '@/stores/progressStore'
import { LEVELS, TOTAL_LEVELS } from '@/data/levels'
import GameHUD from './GameHUD.vue'
import GameCanvas from './GameCanvas.vue'
import ResultModal from './ResultModal.vue'

const props = defineProps<{ levelId: number }>()
const emit = defineEmits<{
  (e: 'quit'): void
  (e: 'nextLevel', id: number): void
}>()

const gameStore = useGameStore()
const progressStore = useProgressStore()
const canvasRef = ref<InstanceType<typeof GameCanvas> | null>(null)
const showPause = ref(false)

const stars = computed(() => gameStore.calcStars())
const bestScore = computed(() => progressStore.getLevelSave(props.levelId)?.bestScore ?? 0)
const hasNextLevel = computed(() => props.levelId < TOTAL_LEVELS)

// Fusion tip
const fusionTip = ref('')
let tipTimer = 0
watch(() => gameStore.stepResult, (result) => {
  if (result?.isValid && result.fusions.length > 0) {
    const desc = result.fusions.map(f => {
      const names: Record<string, string> = {
        CROSS: '⚡ 紫焰十字爆炸！',
        COLUMN: '💚 绿毒整列穿透！',
        AREA_3x3: '🔥 橙火3×3扩散！',
        RAINBOW_BLAST: '🌈 彩虹大爆炸！',
      }
      return names[f.type] ?? '✨ 融合反应！'
    })
    fusionTip.value = desc.join(' ')
    clearTimeout(tipTimer)
    tipTimer = window.setTimeout(() => { fusionTip.value = '' }, 1800)
  }
})

// Save progress on win
watch(() => gameStore.phase, async (phase) => {
  if (phase === 'win') {
    const s = stars.value
    progressStore.save(props.levelId, s, gameStore.score)
  }
})

// Init level
gameStore.initLevel(props.levelId)
nextTick(() => {
  canvasRef.value?.syncVisualsFromGrid()
})

function restartLevel() {
  showPause.value = false
  gameStore.initLevel(props.levelId)
  nextTick(() => canvasRef.value?.syncVisualsFromGrid())
}

function goNextLevel() {
  if (hasNextLevel.value) {
    emit('nextLevel', props.levelId + 1)
  }
}
</script>

<style scoped>
.game-view {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #0d0820;
  overflow: hidden;
  position: relative;
}
.canvas-wrapper {
  flex: 1;
  min-height: 0;
  position: relative;
}
.fusion-tip {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background: rgba(168, 85, 247, 0.9);
  color: white;
  padding: 10px 20px;
  border-radius: 20px;
  font-size: 18px;
  font-weight: 700;
  pointer-events: none;
  white-space: nowrap;
  box-shadow: 0 0 24px rgba(168, 85, 247, 0.6);
  z-index: 50;
}
.tip-fade-enter-active, .tip-fade-leave-active {
  transition: all 0.3s ease;
}
.tip-fade-enter-from, .tip-fade-leave-to {
  opacity: 0;
  transform: translate(-50%, -60%);
}

/* Pause overlay */
.pause-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0,0,0,0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 80;
  backdrop-filter: blur(4px);
}
.pause-card {
  background: linear-gradient(145deg, #1e1040, #160d35);
  border: 1px solid rgba(255,255,255,0.15);
  border-radius: 20px;
  padding: 32px 36px;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 240px;
}
.pause-card h2 {
  color: white;
  margin: 0 0 8px;
  font-size: 22px;
}
.btn {
  padding: 12px 20px;
  border: none;
  border-radius: 10px;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s;
}
.btn-resume {
  background: linear-gradient(135deg, #A855F7, #7C3AED);
  color: white;
}
.btn-restart {
  background: rgba(255,255,255,0.1);
  color: rgba(255,255,255,0.85);
  border: 1px solid rgba(255,255,255,0.15);
}
.btn-quit {
  background: transparent;
  color: rgba(255,255,255,0.4);
  font-size: 13px;
}
.btn:hover { filter: brightness(1.15); }

/* modal-fade for pause overlay */
.modal-fade-enter-active, .modal-fade-leave-active { transition: opacity 0.25s; }
.modal-fade-enter-from, .modal-fade-leave-to { opacity: 0; }
</style>
