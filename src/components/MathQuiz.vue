<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import HintBlocks from './HintBlocks.vue'
import { useProgress, type QuizMode } from '../game/useProgress'
import { sfx } from '../game/sounds'
import {
  HEROES, HATS, MAGIC, WORLDS, ALL_MONSTERS,
  worldForLevel, magicForLevel, xpToNext, maxNumberForLevel,
  monsterFor, monsterMaxHappy,
} from '../game/gameData'

const { progress, resetProgress } = useProgress()

// ---------- Question state ----------
const num1 = ref(0)
const num2 = ref(0)
const answer = ref('')
const wrongTries = ref(0)
const hintOpen = ref(false)
const hintPulse = ref(false)
const busy = ref(false)

// ---------- Battle scene state ----------
const heroAnim = ref('')
const monsterAnim = ref('')
const magicKey = ref(0)
const monsterKey = ref(0)
const toast = ref('')
const toastKey = ref(0)
const floaters = ref<{ id: number; text: string; cls: string }[]>([])
const monsterEl = ref<HTMLElement | null>(null)

// ---------- Overlays ----------
type Unlock = { icon: string; label: string }
type Modal =
  | { type: 'friend'; emoji: string }
  | { type: 'level'; level: number; unlocks: Unlock[] }
const modalQueue = ref<Modal[]>([])
let pendingModals: Modal[] = [] // shown once the current animation finishes
const modal = computed(() => modalQueue.value[0] ?? null)
const bagOpen = ref(false)
const bagTab = ref<'heroes' | 'hats' | 'stickers'>('heroes')

// ---------- Derived ----------
const hero = computed(() => HEROES.find(h => h.id === progress.heroId) ?? HEROES[0])
const hat = computed(() => HATS.find(h => h.id === progress.hatId) ?? HATS[0])
const magic = computed(() => magicForLevel(progress.level))
const world = computed(() => worldForLevel(progress.level))
const isBoss = computed(() => WORLDS.some(w => w.boss === progress.monster))
const maxHappy = computed(() => monsterMaxHappy(progress.level, isBoss.value))
const xpNeeded = computed(() => xpToNext(progress.level))
const xpPct = computed(() => Math.min(100, (progress.xp / xpNeeded.value) * 100))
const operator = computed(() => (progress.mode === 'subtraction' ? '−' : '+'))
const correctAnswer = computed(() =>
  progress.mode === 'subtraction' ? num1.value - num2.value : num1.value + num2.value
)
const inputLocked = computed(() => busy.value || modal.value !== null || bagOpen.value)
const stickerCount = computed(() => Object.keys(progress.stickers).length)

// ---------- Timers ----------
let timers: number[] = []
function later(fn: () => void, ms: number) {
  const id = window.setTimeout(() => {
    timers = timers.filter(t => t !== id)
    fn()
  }, ms)
  timers.push(id)
}

const rand = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min

// ---------- Questions ----------
function generateQuestion() {
  const max = maxNumberForLevel(progress.level)
  const minOperand = progress.level <= 2 ? 1 : 0
  let a = 0
  let b = 0
  for (let tries = 0; tries < 20; tries++) {
    if (progress.mode === 'subtraction') {
      a = rand(Math.max(1, minOperand), max)
      b = rand(minOperand, Math.min(a, 9))
    } else {
      a = rand(minOperand, Math.min(9, max - minOperand))
      b = rand(minOperand, Math.min(9, max - a))
    }
    if (a !== num1.value || b !== num2.value) break // avoid repeating the same question
  }
  num1.value = a
  num2.value = b
  answer.value = ''
  wrongTries.value = 0
  hintOpen.value = false
  hintPulse.value = false
}

function switchMode(mode: QuizMode) {
  if (inputLocked.value || progress.mode === mode) return
  progress.mode = mode
  sfx.tap()
  generateQuestion()
}

function skipQuestion() {
  if (inputLocked.value) return
  generateQuestion()
}

function toggleHint() {
  if (inputLocked.value) return
  hintOpen.value = !hintOpen.value
  hintPulse.value = false
  sfx.tap()
}

function pressDigit(d: number) {
  if (inputLocked.value || answer.value.length >= 2) return
  answer.value += d.toString()
  sfx.tap()
}

function backspace() {
  if (inputLocked.value) return
  answer.value = answer.value.slice(0, -1)
}

// ---------- Effects ----------
function playAnim(target: typeof heroAnim, name: string, ms: number) {
  target.value = ''
  requestAnimationFrame(() => {
    target.value = name
    later(() => { if (target.value === name) target.value = '' }, ms)
  })
}

let floaterId = 0
function floatText(text: string, cls = '') {
  const id = ++floaterId
  floaters.value.push({ id, text, cls })
  later(() => { floaters.value = floaters.value.filter(f => f.id !== id) }, 1200)
}

function showToast(text: string) {
  toast.value = text
  toastKey.value++
  const key = toastKey.value
  later(() => { if (toastKey.value === key) toast.value = '' }, 1600)
}

async function confettiAtMonster(particleCount: number, spread = 60) {
  try {
    const confetti = (await import('canvas-confetti')).default
    const r = monsterEl.value?.getBoundingClientRect()
    const origin = r
      ? { x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height / 2) / window.innerHeight }
      : { y: 0.3 }
    confetti({ particleCount, spread, origin, startVelocity: 30, scalar: 0.9, disableForReducedMotion: true })
  } catch {
    // Confetti is a bonus; ignore failures.
  }
}

async function fireworks() {
  try {
    const confetti = (await import('canvas-confetti')).default
    const burst = (x: number) =>
      confetti({ particleCount: 90, spread: 80, origin: { x, y: 0.6 }, zIndex: 3000, disableForReducedMotion: true })
    burst(0.5)
    later(() => burst(0.15), 250)
    later(() => burst(0.85), 500)
  } catch {
    // ignore
  }
}

let errorAudio: HTMLAudioElement | null = null
function playErrorSound() {
  try {
    if (errorAudio) {
      errorAudio.currentTime = 0
      errorAudio.play().catch(() => {})
      return
    }
    import('../assets/voice.mp3').then(m => {
      errorAudio = new Audio(m.default)
      errorAudio.play().catch(() => {})
    }).catch(() => {})
  } catch {
    // ignore audio errors
  }
}

// ---------- Progress ----------
function gainXp(amount: number) {
  const startLevel = progress.level
  progress.xp += amount
  while (progress.xp >= xpToNext(progress.level)) {
    progress.xp -= xpToNext(progress.level)
    progress.level++
  }
  if (progress.level > startLevel) {
    const unlocks: Unlock[] = []
    for (let lv = startLevel + 1; lv <= progress.level; lv++) {
      HEROES.filter(h => h.unlockLevel === lv).forEach(h => unlocks.push({ icon: h.emoji, label: `New hero: ${h.name}` }))
      WORLDS.filter(w => w.unlockLevel === lv).forEach(w => unlocks.push({ icon: w.icon, label: `New world: ${w.name}` }))
      MAGIC.filter(m => m.unlockLevel === lv).forEach(m => unlocks.push({ icon: m.emoji, label: 'New magic!' }))
      if (maxNumberForLevel(lv) > maxNumberForLevel(lv - 1)) unlocks.push({ icon: '🔢', label: `Numbers up to ${maxNumberForLevel(lv)}` })
    }
    pendingModals.push({ type: 'level', level: progress.level, unlocks })
  }
}

function spawnMonster() {
  progress.monster = monsterFor(progress.level, progress.monsterCount).emoji
  progress.monsterHappy = 0
  monsterKey.value++
  playAnim(monsterAnim, 'appear', 600)
}

function befriendMonster() {
  const emoji = progress.monster
  const boss = isBoss.value
  const isNew = !progress.stickers[emoji]
  progress.stickers[emoji] = (progress.stickers[emoji] ?? 0) + 1
  const coins = boss ? 10 : 3
  progress.coins += coins
  playAnim(monsterAnim, 'befriend', 1100)
  playAnim(heroAnim, 'dance', 1100)
  sfx.friend()
  confettiAtMonster(boss ? 160 : 90, 100)
  floatText(`+${coins}🪙`, 'coin')
  showToast(boss ? '👑 Boss is your friend!' : '💕 New friend!')
  if (isNew) pendingModals.unshift({ type: 'friend', emoji })
  gainXp(boss ? 50 : 20)

  later(() => {
    progress.monsterCount++
    spawnMonster()
    generateQuestion()
    finishTurn()
  }, 1300)
}

function finishTurn() {
  busy.value = false
  if (pendingModals.length) {
    modalQueue.value.push(...pendingModals)
    pendingModals = []
  }
}

async function submit() {
  if (inputLocked.value || answer.value === '') return
  const userAnswer = parseInt(answer.value, 10)

  if (userAnswer === correctAnswer.value) {
    busy.value = true
    hintOpen.value = false
    progress.totalCorrect++
    progress.streak++
    progress.bestStreak = Math.max(progress.bestStreak, progress.streak)

    // Hero throws magic, monster gets a bit happier
    playAnim(heroAnim, 'attack', 500)
    magicKey.value++
    sfx.hit()
    later(() => {
      playAnim(monsterAnim, 'hit', 500)
      progress.monsterHappy++
      progress.coins++
      sfx.coin()
      floatText('+1🪙', 'coin')
      confettiAtMonster(30, 50)

      if (progress.streak % 5 === 0) {
        progress.coins += 5
        showToast(`🔥 ${progress.streak} in a row! +5🪙`)
      } else {
        showToast(['Great!', 'Awesome!', 'Super!', 'You did it!', 'Wow!', 'Yay!'][rand(0, 5)])
      }

      const full = progress.monsterHappy >= maxHappy.value
      gainXp(10)
      if (full) {
        later(befriendMonster, 450)
      } else {
        later(() => {
          generateQuestion()
          finishTurn()
        }, 650)
      }
    }, 380)
  } else {
    wrongTries.value++
    progress.streak = 0
    answer.value = ''
    playAnim(monsterAnim, 'giggle', 700)
    showToast('Oops! Try again 💪')
    playErrorSound()
    if (wrongTries.value >= 2) {
      hintOpen.value = true
    } else if (!hintOpen.value) {
      hintPulse.value = true
    }
  }
}

function closeModal() {
  modalQueue.value.shift()
}

// Celebrate whenever a new card comes to the front
watch(modal, (m, old) => {
  if (!m || m === old) return
  if (m.type === 'level') {
    later(() => { sfx.levelUp(); fireworks() }, 150)
  } else {
    later(() => { if (modal.value === m) closeModal() }, 2400)
  }
})

// ---------- Bag (heroes, hats, stickers) ----------
function pickHero(id: string) {
  const h = HEROES.find(x => x.id === id)
  if (!h || h.unlockLevel > progress.level) return
  progress.heroId = id
  sfx.tap()
}

function pickHat(id: string) {
  const h = HATS.find(x => x.id === id)
  if (!h) return
  if (!progress.ownedHats.includes(id)) {
    if (progress.coins < h.cost) return
    progress.coins -= h.cost
    progress.ownedHats.push(id)
    sfx.buy()
  } else {
    sfx.tap()
  }
  progress.hatId = id
}

function resetAll() {
  if (!confirm('Start over? All levels, coins and friends will be lost.')) return
  timers.forEach(t => clearTimeout(t))
  timers = []
  busy.value = false
  resetProgress()
  bagOpen.value = false
  modalQueue.value = []
  pendingModals = []
  spawnMonster()
  generateQuestion()
}

onMounted(() => {
  if (!progress.monster) spawnMonster()
  generateQuestion()
})

onUnmounted(() => {
  timers.forEach(t => clearTimeout(t))
  timers = []
})

</script>

<template>
  <div class="math-quiz">
    <!-- Top bar: mode, level/xp, coins, bag -->
    <div class="topbar">
      <div class="modes">
        <button
          class="icon-btn mode"
          :class="{ active: progress.mode === 'addition' }"
          aria-label="Addition"
          @click="switchMode('addition')"
        >➕</button>
        <button
          class="icon-btn mode"
          :class="{ active: progress.mode === 'subtraction' }"
          aria-label="Subtraction"
          @click="switchMode('subtraction')"
        >➖</button>
      </div>
      <div class="level" :aria-label="`Level ${progress.level}`">
        <span class="lv">Lv {{ progress.level }}</span>
        <div class="xp"><div class="xp-fill" :style="{ width: xpPct + '%' }"></div></div>
      </div>
      <div class="coins" aria-label="Coins">🪙 {{ progress.coins }}</div>
      <button class="icon-btn bag" aria-label="Open bag" @click="bagOpen = true">🎒</button>
    </div>

    <!-- Battle scene -->
    <div class="scene" :style="{ background: world.sky }">
      <div class="ground" :style="{ background: world.ground }"></div>
      <div class="world-tag">{{ world.icon }} {{ world.name }}</div>
      <div v-if="progress.streak >= 2" class="streak">🔥{{ progress.streak }}</div>

      <div class="hero" :class="heroAnim">
        <span v-if="hat.emoji" class="hat">{{ hat.emoji }}</span>
        <span class="hero-emoji">{{ hero.emoji }}</span>
      </div>

      <span v-if="magicKey" :key="magicKey" class="magic">{{ magic }}</span>

      <div class="monster-wrap">
        <div class="happy-meter" :aria-label="`${progress.monsterHappy} of ${maxHappy}`">
          <span v-for="i in maxHappy" :key="i" class="pip" :class="{ on: i <= progress.monsterHappy }">★</span>
        </div>
        <div :key="monsterKey" ref="monsterEl" class="monster" :class="[monsterAnim, { boss: isBoss }]">
          <span class="monster-emoji">{{ progress.monster }}</span>
          <span class="mood">{{ monsterAnim === 'befriend' ? '😍' : progress.monsterHappy === 0 ? '😠' : '🙂' }}</span>
        </div>
      </div>

      <span v-for="f in floaters" :key="f.id" class="floater" :class="f.cls">{{ f.text }}</span>
      <div v-if="toast" :key="toastKey" class="toast">{{ toast }}</div>

      <div v-if="hintOpen" class="hint-layer" @click="hintOpen = false">
        <HintBlocks :a="num1" :b="num2" :mode="progress.mode" />
      </div>
    </div>

    <!-- Question -->
    <div class="question">
      <div class="q-text">
        <span>{{ num1 }}</span>
        <span class="op">{{ operator }}</span>
        <span>{{ num2 }}</span>
        <span class="eq">=</span>
        <span class="ans" :class="{ empty: !answer }">{{ answer || '?' }}</span>
      </div>
      <button
        class="icon-btn hint-btn"
        :class="{ pulse: hintPulse, active: hintOpen }"
        :aria-label="hintOpen ? 'Hide hint' : 'Show hint'"
        :aria-pressed="hintOpen"
        @click="toggleHint"
      >💡</button>
      <button class="icon-btn skip-btn" aria-label="New question" @click="skipQuestion">🔄</button>
    </div>

    <!-- Number pad -->
    <div class="grid">
      <button v-for="d in [1, 2, 3, 4, 5, 6, 7, 8, 9]" :key="d" class="digit" :disabled="inputLocked" @click="pressDigit(d)">
        {{ d }}
      </button>
      <button class="digit back" aria-label="Delete" :disabled="inputLocked || !answer" @click="backspace">⌫</button>
      <button class="digit" :disabled="inputLocked" @click="pressDigit(0)">0</button>
      <button class="digit go" aria-label="Check answer" :disabled="inputLocked || !answer" @click="submit">✔</button>
    </div>

    <!-- New friend card -->
    <div v-if="modal && modal.type === 'friend'" class="overlay" @click="closeModal">
      <div class="card friend-card">
        <div class="card-title">New friend!</div>
        <div class="big-emoji spin-in">{{ modal.emoji }}</div>
        <div class="card-sub">📖 {{ stickerCount }} / {{ ALL_MONSTERS.length }}</div>
        <button class="icon-btn continue" aria-label="Continue" @click.stop="closeModal">▶️</button>
      </div>
    </div>

    <!-- Level up card -->
    <div v-if="modal && modal.type === 'level'" class="overlay" @click="closeModal">
      <div class="card level-card">
        <div class="card-title rainbow">LEVEL UP!</div>
        <div class="big-emoji bounce">{{ hero.emoji }}</div>
        <div class="lv-big">Lv {{ modal.level }}</div>
        <ul v-if="modal.unlocks.length" class="unlocks">
          <li v-for="(u, i) in modal.unlocks" :key="i"><span class="u-icon">{{ u.icon }}</span>{{ u.label }}</li>
        </ul>
        <button class="icon-btn continue" aria-label="Continue" @click.stop="closeModal">▶️</button>
      </div>
    </div>

    <!-- Bag -->
    <div v-if="bagOpen" class="overlay" @click.self="bagOpen = false">
      <div class="card bag-card">
        <div class="bag-head">
          <div class="tabs">
            <button class="icon-btn tab" :class="{ active: bagTab === 'heroes' }" aria-label="Heroes" @click="bagTab = 'heroes'">🦸</button>
            <button class="icon-btn tab" :class="{ active: bagTab === 'hats' }" aria-label="Hats" @click="bagTab = 'hats'">🎩</button>
            <button class="icon-btn tab" :class="{ active: bagTab === 'stickers' }" aria-label="Friends book" @click="bagTab = 'stickers'">📖</button>
          </div>
          <button class="icon-btn close" aria-label="Close" @click="bagOpen = false">✖️</button>
        </div>

        <div class="bag-body">
          <div v-if="bagTab === 'heroes'" class="tiles">
            <button
              v-for="h in HEROES"
              :key="h.id"
              class="tile"
              :class="{ selected: progress.heroId === h.id, locked: h.unlockLevel > progress.level }"
              :disabled="h.unlockLevel > progress.level"
              :aria-label="h.unlockLevel > progress.level ? `Locked until level ${h.unlockLevel}` : h.name"
              @click="pickHero(h.id)"
            >
              <span class="tile-emoji">{{ h.emoji }}</span>
              <span class="tile-sub">{{ h.unlockLevel > progress.level ? `🔒 Lv ${h.unlockLevel}` : h.name }}</span>
            </button>
          </div>

          <div v-else-if="bagTab === 'hats'" class="tiles">
            <button
              v-for="h in HATS"
              :key="h.id"
              class="tile"
              :class="{
                selected: progress.hatId === h.id,
                locked: !progress.ownedHats.includes(h.id) && progress.coins < h.cost,
              }"
              :disabled="!progress.ownedHats.includes(h.id) && progress.coins < h.cost"
              :aria-label="h.name"
              @click="pickHat(h.id)"
            >
              <span class="tile-emoji">{{ h.emoji || '🚫' }}</span>
              <span class="tile-sub">{{ progress.ownedHats.includes(h.id) ? h.name : `🪙 ${h.cost}` }}</span>
            </button>
          </div>

          <div v-else class="tiles stickers">
            <div
              v-for="m in ALL_MONSTERS"
              :key="m"
              class="tile sticker"
              :class="{ missing: !progress.stickers[m], boss: WORLDS.some(w => w.boss === m) }"
            >
              <span class="tile-emoji">{{ m }}</span>
              <span v-if="progress.stickers[m]" class="count">×{{ progress.stickers[m] }}</span>
            </div>
          </div>
        </div>

        <div class="bag-foot">
          <span>⭐ {{ progress.totalCorrect }}</span>
          <span>🔥 {{ progress.bestStreak }}</span>
          <span>📖 {{ stickerCount }}/{{ ALL_MONSTERS.length }}</span>
          <button class="icon-btn reset" aria-label="Start over" @click="resetAll">🗑️</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.math-quiz {
  width: 100%;
  max-width: 520px;
  font-family: system-ui, sans-serif;
  text-align: center;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: clamp(6px, 1.2dvh, 12px);
}

/* Shared icon-only button */
.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border-radius: 14px;
  border: 2px solid #444;
  background: #222;
  font-size: 1.35rem;
  line-height: 1;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  flex: none;
}
.icon-btn.active {
  background: #42b883;
  border-color: #42b883;
}

/* ---------- Top bar ---------- */
.topbar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}
.modes { display: flex; gap: 6px; }
.level {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.lv {
  font-weight: 800;
  color: #f1fa8c;
  white-space: nowrap;
}
.xp {
  flex: 1;
  height: 14px;
  background: #333;
  border-radius: 8px;
  overflow: hidden;
  border: 2px solid #444;
}
.xp-fill {
  height: 100%;
  background: linear-gradient(90deg, #8be9fd, #bd93f9);
  border-radius: 8px;
  transition: width 0.5s ease-out;
}
.coins {
  font-weight: 800;
  color: #ffd54f;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

/* ---------- Battle scene ---------- */
.scene {
  flex: none;
  position: relative;
  height: clamp(120px, 22dvh, 190px);
  border-radius: 18px;
  overflow: hidden;
  box-shadow: inset 0 0 0 3px rgba(0, 0, 0, 0.15);
  transition: background 0.6s;
}
.ground {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 22%;
  border-top: 3px solid rgba(0, 0, 0, 0.12);
}
.world-tag {
  position: absolute;
  top: 6px;
  left: 10px;
  font-size: 0.75rem;
  font-weight: 700;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
}
.streak {
  position: absolute;
  top: 4px;
  right: 10px;
  font-weight: 900;
  font-size: 1.1rem;
  color: #ff9800;
  text-shadow: 0 1px 0 #fff, 0 0 6px rgba(255, 152, 0, 0.7);
  animation: throb 0.9s ease-in-out infinite;
}

.hero, .monster-wrap {
  position: absolute;
  bottom: 12%;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.hero { left: 10%; }
.monster-wrap { right: 10%; }

.hero-emoji, .monster-emoji {
  font-size: clamp(2.6rem, 9dvh, 4.4rem);
  line-height: 1;
  display: block;
}
.hero-emoji { transform: scaleX(-1); } /* face the monster */
.hat {
  font-size: clamp(1.3rem, 4.5dvh, 2.2rem);
  line-height: 1;
  margin-bottom: -0.45em;
  position: relative;
  z-index: 1;
}
.monster { position: relative; }
.monster.boss .monster-emoji { font-size: clamp(3.2rem, 11dvh, 5.4rem); }
.mood {
  position: absolute;
  top: -4px;
  right: -12px;
  font-size: clamp(1rem, 3.2dvh, 1.5rem);
}
.happy-meter {
  display: flex;
  gap: 2px;
  margin-bottom: 2px;
  font-size: clamp(0.9rem, 2.6dvh, 1.2rem);
  line-height: 1;
}
.pip { color: rgba(255, 255, 255, 0.55); text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5); transition: color 0.3s, transform 0.3s; }
.pip.on { color: #ffd54f; transform: scale(1.2); }

.magic {
  position: absolute;
  bottom: 30%;
  left: 22%;
  font-size: clamp(1.6rem, 5dvh, 2.4rem);
  pointer-events: none;
  animation: fly 0.45s ease-in forwards;
}
@keyframes fly {
  0% { left: 22%; transform: scale(0.4) rotate(0); opacity: 1; }
  85% { opacity: 1; }
  100% { left: 72%; transform: scale(1.3) rotate(540deg); opacity: 0; }
}

.floater {
  position: absolute;
  right: 22%;
  top: 38%;
  z-index: 4;
  font-weight: 900;
  font-size: 1.2rem;
  color: #fff;
  text-shadow: 0 2px 3px rgba(0, 0, 0, 0.5);
  pointer-events: none;
  animation: float-up 1.1s ease-out forwards;
}
.floater.coin { color: #ffd54f; }
@keyframes float-up {
  from { transform: translateY(0) scale(0.8); opacity: 1; }
  to { transform: translateY(-50px) scale(1.2); opacity: 0; }
}

.toast {
  position: absolute;
  left: 50%;
  top: 10px;
  transform: translateX(-50%);
  background: rgba(255, 255, 255, 0.92);
  color: #333;
  font-weight: 800;
  padding: 4px 14px;
  border-radius: 999px;
  white-space: nowrap;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.25);
  animation: toast-in 0.25s ease-out;
  z-index: 6;
}
@keyframes toast-in {
  from { transform: translate(-50%, -10px) scale(0.8); opacity: 0; }
  to { transform: translate(-50%, 0) scale(1); opacity: 1; }
}

.hint-layer {
  position: absolute;
  inset: 0;
  background: #fffdf2;
  padding: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  animation: fade 0.2s ease-out;
  z-index: 5;
}

/* Hero & monster animations */
.hero.attack { animation: lunge 0.45s ease-out; }
.hero.dance { animation: dance 1s ease-in-out; }
.monster.hit { animation: hit 0.45s ease-out; }
.monster.giggle { animation: giggle 0.65s ease-in-out; }
.monster.befriend { animation: befriend 1.1s ease-in-out forwards; }
.monster.appear { animation: appear 0.55s cubic-bezier(.2, 1.6, .4, 1); }

@keyframes lunge {
  0%, 100% { transform: translateX(0); }
  40% { transform: translateX(22px) rotate(8deg); }
}
@keyframes dance {
  0%, 100% { transform: translateY(0) rotate(0); }
  20% { transform: translateY(-22px) rotate(-12deg); }
  40% { transform: translateY(0) rotate(0); }
  60% { transform: translateY(-22px) rotate(12deg); }
  80% { transform: translateY(0) rotate(0); }
}
@keyframes hit {
  0%, 100% { transform: translateX(0); filter: none; }
  20% { transform: translateX(10px) rotate(8deg); filter: brightness(1.8); }
  50% { transform: translateX(-6px) rotate(-5deg); }
}
@keyframes giggle {
  0%, 100% { transform: rotate(0); }
  20% { transform: rotate(-12deg) translateY(-6px); }
  40% { transform: rotate(12deg); }
  60% { transform: rotate(-12deg) translateY(-6px); }
  80% { transform: rotate(12deg); }
}
@keyframes befriend {
  0% { transform: scale(1) rotate(0); opacity: 1; }
  40% { transform: scale(1.35) rotate(-10deg); opacity: 1; }
  100% { transform: translate(-40px, -60px) scale(0.2) rotate(360deg); opacity: 0; }
}
@keyframes appear {
  from { transform: translateX(60px) scale(0.3); opacity: 0; }
  to { transform: translateX(0) scale(1); opacity: 1; }
}
@keyframes throb {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.15); }
}

/* ---------- Question ---------- */
.question {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  background: #111;
  border-radius: 18px;
  padding: 6px 8px 6px 14px;
}
.q-text {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.3em;
  font-size: clamp(1.7rem, min(8.5vw, 7dvh), 3.2rem);
  font-weight: 800;
  color: #fff;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
}
.op { color: #ff79c6; }
.eq { color: #f1fa8c; }
.ans {
  color: #8be9fd;
  min-width: 1.6em;
  border-bottom: 4px solid #8be9fd;
  border-radius: 2px;
}
.ans.empty { color: #555; }

.hint-btn { background: #3a3417; border-color: #f1fa8c; }
.hint-btn.active { background: #f1fa8c; }
.hint-btn.pulse { animation: hint-pulse 0.9s ease-in-out infinite; }
@keyframes hint-pulse {
  0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(241, 250, 140, 0.7); }
  50% { transform: scale(1.15); box-shadow: 0 0 0 8px rgba(241, 250, 140, 0); }
}

/* ---------- Number pad ---------- */
.grid {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 520px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-template-rows: repeat(4, minmax(0, 1fr));
  gap: clamp(6px, 1.4dvh, 14px);
}
.digit {
  min-height: 0;
  height: 100%;
  padding: 0;
  background: #222;
  color: #fff;
  border: 1px solid #333;
  border-radius: 20px;
  font-size: clamp(1.5rem, 4.5dvh, 2.2rem);
  font-weight: 700;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
  transition: background 0.15s, transform 0.08s;
}
.digit:active:not(:disabled) { transform: scale(0.95); }
.digit:disabled { opacity: 0.55; cursor: default; }
.digit.back { background: #444; }
.digit.go { background: #42b883; border-color: #42b883; font-size: clamp(1.8rem, 5.5dvh, 2.6rem); }
.digit.go:disabled { background: #2b4b3d; border-color: #2b4b3d; }

/* ---------- Overlays ---------- */
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  padding: 1rem;
  animation: fade 0.2s ease-out;
}
@keyframes fade { from { opacity: 0; } to { opacity: 1; } }

.card {
  background: #fff;
  color: #333;
  border-radius: 24px;
  padding: 1.2rem 1.4rem;
  width: min(92vw, 380px);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.4);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  animation: card-in 0.35s cubic-bezier(.2, 1.5, .4, 1);
}
@keyframes card-in {
  from { transform: scale(0.5); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}
.card-title { font-size: 1.8rem; font-weight: 900; }
.card-sub { font-weight: 700; color: #666; }
.rainbow {
  background: linear-gradient(90deg, #ff5555, #ffb86c, #f1fa8c, #50fa7b, #8be9fd, #bd93f9);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.big-emoji { font-size: 5rem; line-height: 1.1; }
.spin-in { animation: spin-in 0.7s ease-out; }
.bounce { animation: dance 1s ease-in-out infinite; }
@keyframes spin-in {
  from { transform: scale(0) rotate(-360deg); }
  to { transform: scale(1) rotate(0); }
}
.lv-big { font-size: 1.6rem; font-weight: 900; color: #6a4fd8; }
.unlocks {
  list-style: none;
  margin: 0;
  padding: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.unlocks li {
  background: #f3efff;
  border-radius: 12px;
  padding: 6px 10px;
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
}
.u-icon { font-size: 1.6rem; }
.continue {
  width: 72px;
  height: 56px;
  font-size: 1.8rem;
  background: #42b883;
  border-color: #42b883;
  margin-top: 0.3rem;
}

/* Bag */
.bag-card {
  width: min(94vw, 440px);
  max-height: 88dvh;
  padding: 0.9rem;
  gap: 0.6rem;
}
.bag-head, .bag-foot {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.tabs { display: flex; gap: 6px; }
.tab, .close, .reset { background: #eee; border-color: #ddd; }
.tab.active { background: #ffd54f; border-color: #ffb300; }
.bag-body {
  width: 100%;
  overflow-y: auto;
  min-height: 0;
  flex: 1;
}
.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 8px;
}
.tiles.stickers { grid-template-columns: repeat(auto-fill, minmax(58px, 1fr)); }
.tile {
  background: #f6f6f6;
  border: 3px solid #e6e6e6;
  border-radius: 16px;
  padding: 6px 4px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  color: #333;
  position: relative;
}
button.tile { cursor: pointer; }
.tile.selected { border-color: #42b883; background: #e8f8f0; }
.tile.locked { opacity: 0.55; }
.tile.locked .tile-emoji { filter: grayscale(1); }
.tile-emoji { font-size: 2.2rem; line-height: 1.1; }
.tile-sub { font-size: 0.75rem; font-weight: 700; white-space: nowrap; }
.sticker.boss { border-color: #ffd54f; }
.sticker.missing .tile-emoji { filter: brightness(0); opacity: 0.18; }
.count {
  position: absolute;
  bottom: 2px;
  right: 6px;
  font-size: 0.7rem;
  font-weight: 800;
  color: #6a4fd8;
}
.bag-foot { font-weight: 800; color: #555; font-size: 0.95rem; }

@media (max-width: 360px) {
  .icon-btn { width: 38px; height: 38px; font-size: 1.15rem; border-radius: 12px; }
  .topbar { gap: 5px; }
  .question { padding-left: 8px; gap: 5px; }
}

@media (prefers-reduced-motion: reduce) {
  .hero, .monster, .magic, .floater, .toast, .streak, .bounce, .spin-in, .card, .hint-btn.pulse {
    animation: none !important;
  }
  .magic { display: none; }
}
</style>
