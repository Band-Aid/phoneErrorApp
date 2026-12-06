// Tiny synthesized sound effects (no audio files needed).

let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  try {
    if (!ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return null
      ctx = new Ctor()
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  } catch {
    return null
  }
}

function tones(notes: number[], step = 0.09, type: OscillatorType = 'triangle', volume = 0.18) {
  const ac = audio()
  if (!ac) return
  const start = ac.currentTime
  notes.forEach((freq, i) => {
    const osc = ac.createOscillator()
    const gain = ac.createGain()
    const t = start + i * step
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + step * 1.8)
    osc.connect(gain).connect(ac.destination)
    osc.start(t)
    osc.stop(t + step * 2)
  })
}

export const sfx = {
  tap: () => tones([660], 0.05, 'sine', 0.08),
  hit: () => tones([523, 784], 0.08),
  coin: () => tones([988, 1319], 0.07, 'square', 0.06),
  friend: () => tones([523, 659, 784, 1047], 0.1),
  levelUp: () => tones([523, 659, 784, 1047, 784, 1047, 1319], 0.11, 'square', 0.08),
  buy: () => tones([784, 988, 1175], 0.08, 'sine'),
}
