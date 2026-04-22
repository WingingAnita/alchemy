import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { LevelSave } from '@/types/game'
import { TOTAL_LEVELS } from '@/data/levels'

const STORAGE_KEY = 'bubble_alchemy_progress'

export const useProgressStore = defineStore('progress', () => {
  const saves = ref<LevelSave[]>([])

  function load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        saves.value = JSON.parse(raw) as LevelSave[]
      } else {
        saves.value = []
      }
    } catch {
      saves.value = []
    }
  }

  function save(levelId: number, stars: number, newScore: number): void {
    const existing = saves.value.find(s => s.levelId === levelId)
    if (existing) {
      if (stars > existing.stars) existing.stars = stars
      if (newScore > existing.bestScore) existing.bestScore = newScore
    } else {
      saves.value.push({ levelId, stars, bestScore: newScore })
    }
    persist()
  }

  function persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saves.value))
    } catch {
      // storage not available
    }
  }

  function getLevelSave(levelId: number): LevelSave | undefined {
    return saves.value.find(s => s.levelId === levelId)
  }

  function isUnlocked(levelId: number): boolean {
    if (levelId === 1) return true
    return saves.value.some(s => s.levelId === levelId - 1 && s.stars > 0)
  }

  function getTotalStars(): number {
    return saves.value.reduce((sum, s) => sum + s.stars, 0)
  }

  function getMaxUnlockedLevel(): number {
    let max = 1
    for (let i = 1; i <= TOTAL_LEVELS; i++) {
      if (isUnlocked(i)) max = i
    }
    return max
  }

  // init
  load()

  return {
    saves,
    save,
    getLevelSave,
    isUnlocked,
    getTotalStars,
    getMaxUnlockedLevel,
  }
})
