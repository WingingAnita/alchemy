<template>
  <div class="game-hud">
    <!-- Level info row -->
    <div class="hud-row top-row">
      <button class="icon-btn" @click="emit('pause')">⏸</button>
      <div class="level-info">
        <span class="level-tag">关卡 {{ gameStore.currentLevel?.id }}</span>
        <span class="level-name">{{ gameStore.currentLevel?.name }}</span>
      </div>
      <div class="score-block">
        <div class="score-label">分数</div>
        <div class="score-value" :key="scoreKey">{{ gameStore.score.toLocaleString() }}</div>
      </div>
    </div>

    <!-- Steps row -->
    <div class="hud-row steps-row">
      <div class="steps-info">
        <span class="steps-icon">👣</span>
        <span class="steps-text">
          剩余 <strong :class="{ warn: gameStore.remainSteps <= 5 }">{{ gameStore.remainSteps }}</strong>
          / {{ gameStore.currentLevel?.maxSteps }} 步
        </span>
      </div>
      <div class="steps-bar">
        <div
          class="steps-fill"
          :style="{ width: stepsPercent + '%' }"
          :class="{ warn: stepsPercent <= 25 }"
        />
      </div>
    </div>

    <!-- Targets row -->
    <div class="hud-row targets-row">
      <div
        v-for="(target, i) in gameStore.targets"
        :key="i"
        class="target-item"
        :class="{ completed: target.completed }"
      >
        <span class="target-icon">{{ getTargetIcon(target.goal.type, target.goal.color) }}</span>
        <div class="target-progress">
          <div class="target-desc">{{ target.goal.description }}</div>
          <div class="target-bar">
            <div
              class="target-fill"
              :style="{
                width: Math.min(100, (target.current / target.goal.count) * 100) + '%',
                backgroundColor: getTargetColor(target.goal.color),
              }"
            />
          </div>
          <div class="target-nums">{{ Math.min(target.current, target.goal.count) }} / {{ target.goal.count }}</div>
        </div>
        <span v-if="target.completed" class="check">✓</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useGameStore } from '@/stores/gameStore'
import type { GoalType, ColorType } from '@/types/game'
import { COLOR_CONFIG } from '@/utils/colors'

const emit = defineEmits<{ (e: 'pause'): void }>()
const gameStore = useGameStore()

const stepsPercent = computed(() => {
  if (!gameStore.currentLevel) return 0
  return (gameStore.remainSteps / gameStore.currentLevel.maxSteps) * 100
})

// Score bump animation key
const scoreKey = ref(0)
watch(() => gameStore.score, () => { scoreKey.value++ })

function getTargetIcon(type: GoalType, color?: ColorType): string {
  if (type === 'CLEAR_COLOR') {
    const icons: Record<ColorType, string> = {
      RED: '🔴', BLUE: '🔵', YELLOW: '🟡', PURPLE: '🟣', GREEN: '🟢', ORANGE: '🟠', PINK: '🩷', RAINBOW: '🌈',
    }
    return color ? icons[color] : '🎯'
  }
  if (type === 'ALCHEMY') return '⚗️'
  if (type === 'CHAIN_CHALLENGE') return '⚡'
  if (type === 'SCORE') return '💎'
  return '🎯'
}

function getTargetColor(color?: ColorType): string {
  if (!color) return '#A855F7'
  return COLOR_CONFIG[color]?.mid ?? '#A855F7'
}
</script>

<style scoped>
.game-hud {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 16px;
  background: rgba(13, 8, 32, 0.95);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}
.hud-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.top-row {
  justify-content: space-between;
}
.icon-btn {
  background: rgba(255,255,255,0.08);
  border: 1px solid rgba(255,255,255,0.12);
  color: white;
  width: 36px;
  height: 36px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.icon-btn:hover { background: rgba(255,255,255,0.15); }
.level-info {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.level-tag {
  font-size: 11px;
  color: rgba(255,255,255,0.4);
  letter-spacing: 1px;
}
.level-name {
  font-size: 15px;
  font-weight: 700;
  color: white;
}
.score-block {
  text-align: right;
}
.score-label {
  font-size: 11px;
  color: rgba(255,255,255,0.4);
}
.score-value {
  font-size: 20px;
  font-weight: 900;
  color: #FFD84B;
  text-shadow: 0 0 12px rgba(255, 216, 75, 0.6);
  animation: scoreJump 0.3s ease;
}
@keyframes scoreJump {
  0% { transform: scale(1); }
  50% { transform: scale(1.25); }
  100% { transform: scale(1); }
}
.steps-row {
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
}
.steps-info {
  display: flex;
  align-items: center;
  gap: 6px;
}
.steps-icon { font-size: 14px; }
.steps-text {
  font-size: 13px;
  color: rgba(255,255,255,0.6);
}
.steps-text strong { color: white; }
.steps-text strong.warn { color: #FF4B4B !important; }
.steps-bar {
  height: 4px;
  background: rgba(255,255,255,0.1);
  border-radius: 2px;
  overflow: hidden;
}
.steps-fill {
  height: 100%;
  background: #A855F7;
  border-radius: 2px;
  transition: width 0.4s ease;
}
.steps-fill.warn {
  background: #FF4B4B;
}
.targets-row {
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
}
.target-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  background: rgba(255,255,255,0.05);
  border-radius: 8px;
  border: 1px solid rgba(255,255,255,0.08);
  transition: all 0.3s;
}
.target-item.completed {
  background: rgba(34, 197, 94, 0.12);
  border-color: rgba(34, 197, 94, 0.3);
}
.target-icon { font-size: 20px; flex-shrink: 0; }
.target-progress { flex: 1; min-width: 0; }
.target-desc {
  font-size: 12px;
  color: rgba(255,255,255,0.65);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.target-bar {
  height: 4px;
  background: rgba(255,255,255,0.1);
  border-radius: 2px;
  overflow: hidden;
  margin: 3px 0;
}
.target-fill {
  height: 100%;
  border-radius: 2px;
  transition: width 0.4s ease;
}
.target-nums {
  font-size: 11px;
  color: rgba(255,255,255,0.4);
}
.check {
  color: #22C55E;
  font-size: 18px;
  font-weight: 900;
  flex-shrink: 0;
}
</style>
