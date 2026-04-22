<template>
  <div class="app">
    <MainMenu
      v-if="scene === 'menu'"
      @start="startFromLevel1"
      @level-select="scene = 'levelSelect'"
    />
    <LevelSelect
      v-else-if="scene === 'levelSelect'"
      @back="scene = 'menu'"
      @play="startGame"
    />
    <GameView
      v-else-if="scene === 'game' && currentLevelId > 0"
      :key="currentLevelId"
      :level-id="currentLevelId"
      @quit="scene = 'menu'"
      @next-level="startGame"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { SceneView } from '@/types/game'
import MainMenu from '@/components/MainMenu.vue'
import LevelSelect from '@/components/LevelSelect.vue'
import GameView from '@/components/GameView.vue'
import { useProgressStore } from '@/stores/progressStore'

const scene = ref<SceneView>('menu')
const currentLevelId = ref(0)
const progressStore = useProgressStore()

function startFromLevel1() {
  startGame(progressStore.getMaxUnlockedLevel())
}

function startGame(levelId: number) {
  currentLevelId.value = levelId
  scene.value = 'game'
}
</script>

<style scoped>
.app {
  width: 100%;
  height: 100%;
}
</style>
