import type { ColorType } from '@/types/game'

// ===========================
// 每种颜色的视觉配置
// ===========================
export interface ColorConfig {
  light: string    // 高光色
  mid: string      // 中间色
  dark: string     // 暗色/边缘
  glow: string     // 外发光颜色
  label: string    // 中文名称
}

export const COLOR_CONFIG: Record<ColorType, ColorConfig> = {
  RED: {
    light: '#FF9999',
    mid: '#FF4B4B',
    dark: '#CC0000',
    glow: 'rgba(255, 75, 75, 0.6)',
    label: '红焰',
  },
  BLUE: {
    light: '#99CCFF',
    mid: '#4B8FFF',
    dark: '#0044CC',
    glow: 'rgba(75, 143, 255, 0.6)',
    label: '蓝冰',
  },
  YELLOW: {
    light: '#FFEE99',
    mid: '#FFD84B',
    dark: '#CC9900',
    glow: 'rgba(255, 216, 75, 0.6)',
    label: '黄光',
  },
  PURPLE: {
    light: '#E0AAFF',
    mid: '#A855F7',
    dark: '#6B00CC',
    glow: 'rgba(168, 85, 247, 0.7)',
    label: '紫魔',
  },
  GREEN: {
    light: '#AAFFC0',
    mid: '#22C55E',
    dark: '#008844',
    glow: 'rgba(34, 197, 94, 0.6)',
    label: '绿毒',
  },
  ORANGE: {
    light: '#FFCC88',
    mid: '#F97316',
    dark: '#CC5500',
    glow: 'rgba(249, 115, 22, 0.6)',
    label: '橙火',
  },
  PINK: {
    light: '#FFBBDD',
    mid: '#FF5599',
    dark: '#CC0055',
    glow: 'rgba(255, 85, 153, 0.65)',
    label: '粉晶',
  },
  RAINBOW: {
    light: '#FFFFFF',
    mid: '#FF88FF',
    dark: '#8800FF',
    glow: 'rgba(255, 255, 255, 0.8)',
    label: '彩虹',
  },
}

// 融合反应表：key = "COLOR_A+COLOR_B"
export interface FusionEntry {
  resultColor: ColorType
  type: 'CROSS' | 'COLUMN' | 'AREA_3x3' | 'RAINBOW_BLAST'
  description: string
}

export const FUSION_TABLE: Record<string, FusionEntry> = {
  // 三原色反应（基础）
  'RED+BLUE':    { resultColor: 'PURPLE', type: 'CROSS',       description: '紫色十字爆炸' },
  'BLUE+RED':    { resultColor: 'PURPLE', type: 'CROSS',       description: '紫色十字爆炸' },
  'BLUE+YELLOW': { resultColor: 'GREEN',  type: 'COLUMN',      description: '绿色整列穿透' },
  'YELLOW+BLUE': { resultColor: 'GREEN',  type: 'COLUMN',      description: '绿色整列穿透' },
  'RED+YELLOW':  { resultColor: 'ORANGE', type: 'AREA_3x3',   description: '橙色3×3扩散' },
  'YELLOW+RED':  { resultColor: 'ORANGE', type: 'AREA_3x3',   description: '橙色3×3扩散' },
  // 粉晶反应（PINK 参与）
  'PINK+BLUE':   { resultColor: 'PURPLE', type: 'AREA_3x3',   description: '粉蓝3×3扩散' },
  'BLUE+PINK':   { resultColor: 'PURPLE', type: 'AREA_3x3',   description: '粉蓝3×3扩散' },
  'PINK+YELLOW': { resultColor: 'ORANGE', type: 'CROSS',      description: '粉黄十字爆炸' },
  'YELLOW+PINK': { resultColor: 'ORANGE', type: 'CROSS',      description: '粉黄十字爆炸' },
  'PINK+GREEN':  { resultColor: 'RAINBOW', type: 'RAINBOW_BLAST', description: '粉绿彩虹爆炸' },
  'GREEN+PINK':  { resultColor: 'RAINBOW', type: 'RAINBOW_BLAST', description: '粉绿彩虹爆炸' },
  // 互补色反应
  'GREEN+ORANGE':  { resultColor: 'RAINBOW', type: 'RAINBOW_BLAST', description: '绿橙彩虹爆炸' },
  'ORANGE+GREEN':  { resultColor: 'RAINBOW', type: 'RAINBOW_BLAST', description: '绿橙彩虹爆炸' },
  'PURPLE+YELLOW': { resultColor: 'GREEN',  type: 'COLUMN',      description: '紫黄整列穿透' },
  'YELLOW+PURPLE': { resultColor: 'GREEN',  type: 'COLUMN',      description: '紫黄整列穿透' },
  'PURPLE+ORANGE': { resultColor: 'PINK',   type: 'CROSS',       description: '紫橙十字爆炸' },
  'ORANGE+PURPLE': { resultColor: 'PINK',   type: 'CROSS',       description: '紫橙十字爆炸' },
}

export function getFusionKey(colorA: ColorType, colorB: ColorType): string {
  return `${colorA}+${colorB}`
}
