<template>
  <Transition name="modal-fade">
    <div v-if="show" class="modal-backdrop" @click.self="handleBackdropClick">
      <div class="modal-card" :class="type">
        <!-- Stars -->
        <div v-if="type === 'win'" class="stars-row">
          <span
            v-for="s in 3"
            :key="s"
            class="star"
            :class="{ earned: s <= stars }"
            :style="{ animationDelay: `${(s - 1) * 0.18}s` }"
          >★</span>
        </div>
        <div v-else class="fail-icon">💀</div>

        <h2 class="result-title">{{ type === 'win' ? '关卡通关！' : '步数已尽' }}</h2>

        <div class="score-display">
          <div class="score-num">{{ score.toLocaleString() }}</div>
          <div class="score-label">{{ type === 'win' ? '得分' : '最终得分' }}</div>
        </div>

        <div v-if="type === 'win' && bestScore > 0" class="best-score-row">
          <span v-if="score >= bestScore" class="new-record">🏆 新纪录！</span>
          <span v-else class="best">历史最高：{{ bestScore.toLocaleString() }}</span>
        </div>

        <div class="btn-row">
          <button class="btn btn-retry" @click="handleRetry">🔄 再来一次</button>
          <button v-if="type === 'win' && hasNext" class="btn btn-next" @click="handleNext">
            下一关 →
          </button>
          <button class="btn btn-menu" @click="handleMenu">🏠 主菜单</button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  show: boolean
  type: 'win' | 'lose'
  score: number
  bestScore: number
  stars: number
  hasNext: boolean
}>()

const emit = defineEmits<{
  (e: 'retry'): void
  (e: 'next'): void
  (e: 'menu'): void
}>()

const clicked = ref(false)

// 每次弹窗重新显示时重置防重复标记
watch(() => props.show, (v) => { if (v) clicked.value = false })

function handleNext() {
  if (clicked.value) return
  clicked.value = true
  emit('next')
}

function handleRetry() {
  if (clicked.value) return
  clicked.value = true
  emit('retry')
}

function handleMenu() {
  if (clicked.value) return
  clicked.value = true
  emit('menu')
}

function handleBackdropClick() {}
</script>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  backdrop-filter: blur(4px);
}
.modal-card {
  background: linear-gradient(145deg, #1e1040, #160d35);
  border: 1px solid rgba(255,255,255,0.15);
  border-radius: 24px;
  padding: 36px 40px;
  text-align: center;
  min-width: 300px;
  max-width: 380px;
  width: 90%;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
}
.modal-card.win {
  border-color: rgba(255, 216, 75, 0.3);
  box-shadow: 0 24px 64px rgba(168, 85, 247, 0.3);
}
.modal-card.lose {
  border-color: rgba(255, 75, 75, 0.3);
}
.stars-row {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-bottom: 16px;
}
.star {
  font-size: 44px;
  color: rgba(255, 255, 255, 0.15);
  display: inline-block;
}
.star.earned {
  color: #FFD84B;
  text-shadow: 0 0 20px rgba(255, 216, 75, 0.8);
  animation: starPop 0.5s ease both;
}
@keyframes starPop {
  0% { transform: scale(0) rotate(-20deg); opacity: 0; }
  70% { transform: scale(1.3) rotate(5deg); }
  100% { transform: scale(1) rotate(0deg); opacity: 1; }
}
.fail-icon {
  font-size: 56px;
  margin-bottom: 16px;
}
.result-title {
  color: white;
  font-size: 26px;
  font-weight: 900;
  margin: 0 0 20px;
}
.score-display {
  margin-bottom: 12px;
}
.score-num {
  font-size: 48px;
  font-weight: 900;
  color: #FFD84B;
  text-shadow: 0 0 20px rgba(255, 216, 75, 0.6);
  line-height: 1;
}
.score-label {
  font-size: 13px;
  color: rgba(255,255,255,0.45);
  margin-top: 4px;
}
.best-score-row {
  margin-bottom: 20px;
  font-size: 14px;
}
.new-record {
  color: #FFD84B;
  font-weight: 700;
}
.best {
  color: rgba(255,255,255,0.4);
}
.btn-row {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 20px;
}
.btn {
  padding: 12px 20px;
  border: none;
  border-radius: 10px;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s;
}
.btn-next {
  background: linear-gradient(135deg, #A855F7, #7C3AED);
  color: white;
  box-shadow: 0 0 16px rgba(168, 85, 247, 0.4);
}
.btn-next:hover { transform: translateY(-1px); box-shadow: 0 0 24px rgba(168, 85, 247, 0.6); }
.btn-retry {
  background: rgba(255, 255, 255, 0.1);
  color: rgba(255,255,255,0.85);
  border: 1px solid rgba(255,255,255,0.15);
}
.btn-retry:hover { background: rgba(255,255,255,0.18); }
.btn-menu {
  background: transparent;
  color: rgba(255,255,255,0.4);
  font-size: 14px;
}
.btn-menu:hover { color: rgba(255,255,255,0.7); }

/* Transition */
.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity 0.3s ease;
}
.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}
.modal-fade-enter-active .modal-card,
.modal-fade-leave-active .modal-card {
  transition: transform 0.3s ease;
}
.modal-fade-enter-from .modal-card {
  transform: scale(0.85) translateY(20px);
}
</style>
