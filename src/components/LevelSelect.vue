<template>
  <div class="level-select">
    <div class="header">
      <button class="back-btn" @click="emit('back')">← 返回</button>
      <h2 class="title">选择关卡</h2>
      <span class="total-stars">⭐ {{ totalStars }} / {{ TOTAL_LEVELS * 3 }}</span>
    </div>

    <div class="grid">
      <div
        v-for="level in LEVELS"
        :key="level.id"
        class="level-card"
        :class="{
          locked: !progressStore.isUnlocked(level.id),
          completed: !!progressStore.getLevelSave(level.id),
        }"
        @click="selectLevel(level.id)"
      >
        <div v-if="!progressStore.isUnlocked(level.id)" class="lock-overlay">
          🔒
        </div>
        <template v-else>
          <div class="level-num">{{ level.id }}</div>
          <div class="level-name">{{ level.name }}</div>
          <div class="stars">
            <span v-for="s in 3" :key="s" :class="{ filled: s <= (progressStore.getLevelSave(level.id)?.stars ?? 0) }">★</span>
          </div>
          <div class="best-score" v-if="progressStore.getLevelSave(level.id)">
            {{ progressStore.getLevelSave(level.id)!.bestScore.toLocaleString() }}
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useProgressStore } from '@/stores/progressStore'
import { LEVELS, TOTAL_LEVELS } from '@/data/levels'

const emit = defineEmits<{
  (e: 'back'): void
  (e: 'play', levelId: number): void
}>()

const progressStore = useProgressStore()
const totalStars = computed(() => progressStore.getTotalStars())

function selectLevel(id: number) {
  if (!progressStore.isUnlocked(id)) return
  emit('play', id)
}
</script>

<style scoped>
.level-select {
  width: 100%;
  height: 100%;
  background: radial-gradient(ellipse at top, #1e1040, #0d0820);
  display: flex;
  flex-direction: column;
  padding: 20px;
  box-sizing: border-box;
  overflow: hidden;
}
.header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 24px;
  flex-shrink: 0;
}
.back-btn {
  background: rgba(255,255,255,0.1);
  border: 1px solid rgba(255,255,255,0.15);
  color: rgba(255,255,255,0.8);
  padding: 8px 16px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;
}
.back-btn:hover { background: rgba(255,255,255,0.18); }
.title {
  color: white;
  font-size: 24px;
  margin: 0;
  flex: 1;
  text-align: center;
}
.total-stars {
  color: #FFD84B;
  font-size: 16px;
  font-weight: 700;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 16px;
  overflow-y: auto;
  padding: 4px;
}
.level-card {
  background: rgba(255,255,255,0.07);
  border: 1px solid rgba(255,255,255,0.12);
  border-radius: 14px;
  padding: 20px 12px 16px;
  text-align: center;
  cursor: pointer;
  transition: all 0.2s;
  position: relative;
  min-height: 110px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
.level-card:hover:not(.locked) {
  background: rgba(168, 85, 247, 0.2);
  border-color: rgba(168, 85, 247, 0.5);
  transform: translateY(-3px);
  box-shadow: 0 8px 24px rgba(168, 85, 247, 0.3);
}
.level-card.locked {
  opacity: 0.4;
  cursor: not-allowed;
}
.lock-overlay {
  font-size: 28px;
}
.level-num {
  font-size: 28px;
  font-weight: 900;
  color: white;
}
.level-name {
  font-size: 12px;
  color: rgba(255,255,255,0.6);
}
.stars {
  display: flex;
  gap: 2px;
}
.stars span {
  font-size: 16px;
  color: rgba(255,255,255,0.2);
}
.stars span.filled {
  color: #FFD84B;
  text-shadow: 0 0 8px rgba(255, 216, 75, 0.8);
}
.best-score {
  font-size: 11px;
  color: rgba(255,255,255,0.4);
}
</style>
