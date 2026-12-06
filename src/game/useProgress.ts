import { reactive, watch } from 'vue'
import { HEROES, HATS, ALL_MONSTERS, xpToNext } from './gameData'

export type QuizMode = 'addition' | 'subtraction'

export interface Progress {
  level: number
  xp: number
  coins: number
  streak: number
  bestStreak: number
  totalCorrect: number
  mode: QuizMode
  heroId: string
  hatId: string
  ownedHats: string[]
  stickers: Record<string, number> // monster emoji -> times befriended
  monsterCount: number // monsters met so far (drives which monster appears)
  monsterHappy: number // progress on the current monster
  monster: string // emoji of the monster currently on screen ('' = pick a new one)
}

const STORAGE_KEY = 'mathAdventure.v1'

function defaults(): Progress {
  return {
    level: 1,
    xp: 0,
    coins: 0,
    streak: 0,
    bestStreak: 0,
    totalCorrect: 0,
    mode: 'addition',
    heroId: HEROES[0].id,
    hatId: 'none',
    ownedHats: ['none'],
    stickers: {},
    monsterCount: 0,
    monsterHappy: 0,
    monster: '',
  }
}

const num = (v: unknown, fallback: number, min = 0) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min ? Math.floor(v) : fallback

function load(): Progress {
  const base = defaults()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return base
    const s = JSON.parse(raw) as Partial<Progress>
    const ownedHats = Array.isArray(s.ownedHats)
      ? s.ownedHats.filter(id => HATS.some(h => h.id === id))
      : base.ownedHats
    if (!ownedHats.includes('none')) ownedHats.unshift('none')
    const stickers: Record<string, number> = {}
    if (s.stickers && typeof s.stickers === 'object') {
      for (const [k, v] of Object.entries(s.stickers)) {
        if (ALL_MONSTERS.includes(k) && typeof v === 'number' && v > 0) stickers[k] = Math.floor(v)
      }
    }
    const level = num(s.level, base.level, 1)
    const hero = HEROES.find(h => h.id === s.heroId && h.unlockLevel <= level)
    return {
      level,
      xp: Math.min(num(s.xp, 0), xpToNext(level) - 1),
      coins: num(s.coins, 0),
      streak: num(s.streak, 0),
      bestStreak: num(s.bestStreak, 0),
      totalCorrect: num(s.totalCorrect, 0),
      mode: s.mode === 'subtraction' ? 'subtraction' : 'addition',
      heroId: hero ? hero.id : base.heroId,
      hatId: typeof s.hatId === 'string' && ownedHats.includes(s.hatId) ? s.hatId : 'none',
      ownedHats,
      stickers,
      monsterCount: num(s.monsterCount, 0),
      monsterHappy: num(s.monsterHappy, 0),
      monster: typeof s.monster === 'string' && ALL_MONSTERS.includes(s.monster) ? s.monster : '',
    }
  } catch {
    return base
  }
}

// Single shared store so every component sees the same progress.
const progress = reactive<Progress>(load())

watch(
  progress,
  value => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    } catch {
      // Storage full or blocked (private mode): keep playing without saving.
    }
  },
  { deep: true }
)

export function useProgress() {
  function resetProgress() {
    Object.assign(progress, defaults())
  }
  return { progress, resetProgress }
}
