<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ a: number; b: number; mode: 'addition' | 'subtraction' }>()

// Subtraction: show `a` blocks, the last `b` of them get taken away.
const subtractionBlocks = computed(() =>
  Array.from({ length: props.a }, (_, i) => ({ id: i, gone: i >= props.a - props.b }))
)
</script>

<template>
  <div class="hint" role="img" :aria-label="`${a} ${mode === 'addition' ? 'plus' : 'minus'} ${b} shown as blocks`">
    <template v-if="mode === 'addition'">
      <div class="group">
        <span v-for="i in a" :key="'a' + i" class="sq green" :style="{ animationDelay: `${i * 40}ms` }"></span>
      </div>
      <span class="op">+</span>
      <div class="group">
        <span v-for="i in b" :key="'b' + i" class="sq pink" :style="{ animationDelay: `${(a + i) * 40}ms` }"></span>
      </div>
    </template>
    <div v-else class="group">
      <span
        v-for="blk in subtractionBlocks"
        :key="blk.id"
        class="sq"
        :class="blk.gone ? 'red gone' : 'green'"
        :style="{ animationDelay: `${blk.id * 40}ms` }"
      ></span>
    </div>
  </div>
</template>

<style scoped>
.hint {
  --sq: clamp(12px, min(4.6vw, 3.4dvh), 22px);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  width: 100%;
  height: 100%;
}

/* Ten-frame style: rows of five make counting easier */
.group {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  max-width: calc(var(--sq) * 5 + 16px);
}

.op {
  font-size: calc(var(--sq) * 1.6);
  font-weight: 800;
  color: #ff79c6;
  text-shadow: 0 2px 0 #fff;
}

.sq {
  width: var(--sq);
  height: var(--sq);
  border-radius: 5px;
  position: relative;
  animation: pop-in 0.3s ease-out both;
}

.green { background: #42b883; box-shadow: 0 2px 0 #2d7d5a; }
.pink { background: #ff79c6; box-shadow: 0 2px 0 #c4528f; }
.red { background: #ff5555; box-shadow: 0 2px 0 #b33; }

.gone {
  animation: pop-in 0.3s ease-out both, take-away 1.6s ease-in-out 0.6s infinite;
}
.gone::after {
  content: '✕';
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-weight: 900;
  font-size: calc(var(--sq) * 0.8);
  line-height: 1;
}

@keyframes pop-in {
  from { transform: scale(0); }
  to { transform: scale(1); }
}

@keyframes take-away {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.25; transform: scale(0.7) rotate(12deg); }
}

@media (prefers-reduced-motion: reduce) {
  .sq, .gone { animation: none; }
  .gone { opacity: 0.4; }
}
</style>
