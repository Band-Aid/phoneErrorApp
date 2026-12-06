// Static content for the math adventure: heroes, hats, magic, worlds and monsters.

export interface Hero {
  id: string
  emoji: string
  name: string
  unlockLevel: number
}

export interface Hat {
  id: string
  emoji: string
  name: string
  cost: number
}

export interface Magic {
  emoji: string
  unlockLevel: number
}

export interface World {
  id: string
  name: string
  icon: string
  unlockLevel: number
  sky: string // CSS background for the battle scene
  ground: string
  monsters: string[] // four regular friends-to-be
  boss: string
}

export const HEROES: Hero[] = [
  { id: 'cat', emoji: '🐱', name: 'Kitty', unlockLevel: 1 },
  { id: 'dog', emoji: '🐶', name: 'Puppy', unlockLevel: 2 },
  { id: 'bunny', emoji: '🐰', name: 'Bunny', unlockLevel: 3 },
  { id: 'koala', emoji: '🐨', name: 'Koala', unlockLevel: 5 },
  { id: 'fox', emoji: '🦊', name: 'Fox', unlockLevel: 7 },
  { id: 'panda', emoji: '🐼', name: 'Panda', unlockLevel: 9 },
  { id: 'lion', emoji: '🦁', name: 'Lion', unlockLevel: 11 },
  { id: 'tiger', emoji: '🐯', name: 'Tiger', unlockLevel: 13 },
  { id: 'unicorn', emoji: '🦄', name: 'Unicorn', unlockLevel: 15 },
  { id: 'dragon', emoji: '🐲', name: 'Dragon', unlockLevel: 18 },
  { id: 'robot', emoji: '🤖', name: 'Robot', unlockLevel: 20 },
]

export const HATS: Hat[] = [
  { id: 'none', emoji: '', name: 'No hat', cost: 0 },
  { id: 'bow', emoji: '🎀', name: 'Bow', cost: 10 },
  { id: 'cap', emoji: '🧢', name: 'Cap', cost: 20 },
  { id: 'tophat', emoji: '🎩', name: 'Top hat', cost: 40 },
  { id: 'sunhat', emoji: '👒', name: 'Sun hat', cost: 60 },
  { id: 'grad', emoji: '🎓', name: 'Smart hat', cost: 90 },
  { id: 'crown', emoji: '👑', name: 'Crown', cost: 150 },
]

// The magic the hero throws gets fancier with level.
export const MAGIC: Magic[] = [
  { emoji: '⭐', unlockLevel: 1 },
  { emoji: '💖', unlockLevel: 3 },
  { emoji: '🌈', unlockLevel: 6 },
  { emoji: '⚡', unlockLevel: 9 },
  { emoji: '🔥', unlockLevel: 12 },
  { emoji: '🌟', unlockLevel: 16 },
  { emoji: '💫', unlockLevel: 20 },
]

export const WORLDS: World[] = [
  {
    id: 'meadow', name: 'Flower Meadow', icon: '🌼', unlockLevel: 1,
    sky: 'linear-gradient(180deg, #8fd3ff 0%, #c9ecff 100%)', ground: '#6cc76a',
    monsters: ['🐛', '🐌', '🐸', '🐝'], boss: '🦖',
  },
  {
    id: 'beach', name: 'Sunny Beach', icon: '🏖️', unlockLevel: 4,
    sky: 'linear-gradient(180deg, #4fc3f7 0%, #b3e5fc 100%)', ground: '#f4d58d',
    monsters: ['🦀', '🐙', '🐡', '🦞'], boss: '🦈',
  },
  {
    id: 'forest', name: 'Mushroom Forest', icon: '🍄', unlockLevel: 7,
    sky: 'linear-gradient(180deg, #2e7d32 0%, #81c784 100%)', ground: '#5d4037',
    monsters: ['🦇', '🕷️', '🦉', '🐺'], boss: '🦍',
  },
  {
    id: 'snow', name: 'Snowy Hills', icon: '❄️', unlockLevel: 10,
    sky: 'linear-gradient(180deg, #90a4ae 0%, #eceff1 100%)', ground: '#ffffff',
    monsters: ['⛄', '🐧', '🦭', '🦬'], boss: '🦣',
  },
  {
    id: 'castle', name: 'Spooky Castle', icon: '🏰', unlockLevel: 13,
    sky: 'linear-gradient(180deg, #4a148c 0%, #9575cd 100%)', ground: '#616161',
    monsters: ['👻', '🎃', '🧌', '🧛'], boss: '🐉',
  },
  {
    id: 'space', name: 'Outer Space', icon: '🚀', unlockLevel: 16,
    sky: 'linear-gradient(180deg, #0d0d2b 0%, #283593 100%)', ground: '#9e9e9e',
    monsters: ['👾', '👽', '🛸', '☄️'], boss: '🪐',
  },
]

/** Every monster that can be befriended, in world order (for the sticker book). */
export const ALL_MONSTERS: string[] = WORLDS.flatMap(w => [...w.monsters, w.boss])

export function worldForLevel(level: number): World {
  let current = WORLDS[0]
  for (const w of WORLDS) if (level >= w.unlockLevel) current = w
  return current
}

export function magicForLevel(level: number): string {
  let current = MAGIC[0].emoji
  for (const m of MAGIC) if (level >= m.unlockLevel) current = m.emoji
  return current
}

/** XP needed to go from `level` to `level + 1`. Early levels come fast. */
export function xpToNext(level: number): number {
  return 30 + (level - 1) * 15
}

/** Biggest number used in questions: gentle for the littlest players. */
export function maxNumberForLevel(level: number): number {
  if (level <= 2) return 5
  if (level <= 5) return 10
  return 18
}

/** Every 5th monster is a boss. */
export function isBossSlot(monsterCount: number): boolean {
  return monsterCount % 5 === 4
}

export function monsterFor(level: number, monsterCount: number): { emoji: string; boss: boolean } {
  const world = worldForLevel(level)
  if (isBossSlot(monsterCount)) return { emoji: world.boss, boss: true }
  return { emoji: world.monsters[monsterCount % 5], boss: false }
}

export function monsterMaxHappy(level: number, boss: boolean): number {
  const base = level < 5 ? 3 : 4
  return boss ? base + 2 : base
}
