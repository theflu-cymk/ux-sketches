import { BPM } from './tokens.ts'

// 4-bar chord/bass progression (D minor -> Bb major -> F major -> C major) in Hz.
const BASS_ROOTS = [73.42, 58.27, 87.31, 65.41] as const
// Ascending pentatonic arp notes per bar, climbing as the token cascade rises.
const ARP_CHORDS: readonly (readonly number[])[] = [
  [293.66, 349.23, 440.0, 523.25], // Dm7
  [233.08, 293.66, 349.23, 440.0], // Bbmaj7
  [261.63, 349.23, 440.0, 523.25], // Fmaj7
  [261.63, 329.63, 392.0, 493.88], // Cmaj7
]

export type BeatSynth = {
  /** Advances the 16th-note groove to match `clockSec` when `enabled` is true. */
  sync(clockSec: number, enabled: boolean): number
  /** Resets the step tracker (e.g. on Restart). */
  reset(): void
}

/**
 * Procedural 118 BPM Web Audio synthesizer groove for Token Anatomy.
 * Locked directly to the animation's beat clock so visual tier pulses and audio hits stay sample-tight,
 * and returns a live 0..1 audio energy reading from an internal AnalyserNode.
 */
export function createBeatSynth(): BeatSynth {
  let ctx: AudioContext | null = null
  let master: GainNode | null = null
  let analyser: AnalyserNode | null = null
  let noiseBuf: AudioBuffer | null = null
  let bins: Uint8Array<ArrayBuffer> | null = null
  let lastStep = -1
  let failed = false

  const ensureContext = () => {
    if (failed) return false
    if (!ctx) {
      try {
        const AudioCtx = window.AudioContext
        if (!AudioCtx) {
          failed = true
          return false
        }
        ctx = new AudioCtx()
        master = ctx.createGain()
        master.gain.value = 0.42
        analyser = ctx.createAnalyser()
        analyser.fftSize = 256
        analyser.smoothingTimeConstant = 0.72
        master.connect(analyser)
        analyser.connect(ctx.destination)
        bins = new Uint8Array(analyser.frequencyBinCount)

        const len = Math.floor(ctx.sampleRate * 0.25)
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate)
        const data = noiseBuf.getChannelData(0)
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
      } catch {
        failed = true
        return false
      }
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    return ctx.state === 'running'
  }

  const triggerKick = (t: number, accent: boolean) => {
    if (!ctx || !master) return
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(accent ? 150 : 128, t)
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.13)
    g.gain.setValueAtTime(accent ? 0.65 : 0.5, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22)
    osc.connect(g).connect(master)
    osc.start(t)
    osc.stop(t + 0.24)
  }

  const triggerSnare = (t: number) => {
    if (!ctx || !master || !noiseBuf) return
    const src = ctx.createBufferSource()
    src.buffer = noiseBuf
    const hp = ctx.createBiquadFilter()
    hp.type = 'bandpass'
    hp.frequency.setValueAtTime(1900, t)
    hp.Q.value = 0.9
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.24, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13)
    src.connect(hp).connect(g).connect(master)
    src.start(t)
    src.stop(t + 0.14)

    const body = ctx.createOscillator()
    const bg = ctx.createGain()
    body.type = 'triangle'
    body.frequency.setValueAtTime(210, t)
    body.frequency.exponentialRampToValueAtTime(115, t + 0.06)
    bg.gain.setValueAtTime(0.2, t)
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.07)
    body.connect(bg).connect(master)
    body.start(t)
    body.stop(t + 0.08)
  }

  const triggerHat = (t: number, open: boolean) => {
    if (!ctx || !master || !noiseBuf) return
    const src = ctx.createBufferSource()
    src.buffer = noiseBuf
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.setValueAtTime(7500, t)
    const g = ctx.createGain()
    g.gain.setValueAtTime(open ? 0.095 : 0.045, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + (open ? 0.09 : 0.032))
    src.connect(hp).connect(g).connect(master)
    src.start(t)
    src.stop(t + (open ? 0.1 : 0.04))
  }

  const triggerBass = (t: number, freq: number, dur: number) => {
    if (!ctx || !master) return
    const osc = ctx.createOscillator()
    const lp = ctx.createBiquadFilter()
    const g = ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(freq, t)
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(480, t)
    lp.frequency.exponentialRampToValueAtTime(160, t + dur)
    g.gain.setValueAtTime(0.22, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    osc.connect(lp).connect(g).connect(master)
    osc.start(t)
    osc.stop(t + dur + 0.02)
  }

  const triggerArp = (t: number, freq: number, bright: boolean) => {
    if (!ctx || !master) return
    const osc = ctx.createOscillator()
    const lp = ctx.createBiquadFilter()
    const g = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(freq, t)
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(bright ? 3200 : 1800, t)
    lp.frequency.exponentialRampToValueAtTime(520, t + 0.24)
    g.gain.setValueAtTime(bright ? 0.14 : 0.09, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26)
    osc.connect(lp).connect(g).connect(master)
    osc.start(t)
    osc.stop(t + 0.28)
  }

  const fireStep = (step: number) => {
    if (!ctx) return
    const t = ctx.currentTime + 0.005
    const stepInBar = step % 16
    const bar = Math.floor(step / 16) % 4
    const root = BASS_ROOTS[bar]
    const chord = ARP_CHORDS[bar]

    // Four-on-the-floor kick driving the 4 token tiers
    if (stepInBar % 4 === 0) triggerKick(t, stepInBar === 0)
    // Crisp snare on beats 2 & 4
    if (stepInBar === 4 || stepInBar === 12) triggerSnare(t)
    // Crisp offbeat hi-hats + subtle 16th shimmer
    if (stepInBar % 2 === 0) triggerHat(t, stepInBar % 4 === 2)
    else if (stepInBar === 7 || stepInBar === 15) triggerHat(t, false)

    // Warm syncopated sub-bass
    if (stepInBar === 0) triggerBass(t, root, 0.36)
    else if (stepInBar === 6) triggerBass(t, root * 1.5, 0.22)
    else if (stepInBar === 10) triggerBass(t, root, 0.26)
    else if (stepInBar === 14) triggerBass(t, root * 1.189, 0.18)

    // Ascending crystalline arp climbing across the 4 tiers (0 -> 1 -> 2 -> 3)
    const arpMap: Record<number, number> = { 0: 0, 3: 1, 6: 2, 8: 1, 11: 2, 14: 3 }
    if (stepInBar in arpMap) {
      const noteIdx = arpMap[stepInBar]
      triggerArp(t, chord[noteIdx], noteIdx === 3)
    }
  }

  return {
    sync(clockSec, enabled) {
      const step = Math.floor(Math.max(0, clockSec) * (BPM / 60) * 4) // 16th notes
      if (!enabled) {
        lastStep = step
        if (ctx && ctx.state === 'running') void ctx.suspend().catch(() => {})
        return 0
      }
      const running = ensureContext()
      if (!running) {
        lastStep = step
        return 0
      }
      if (step !== lastStep) {
        // Only fire the latest step if we resumed after a long jump.
        fireStep(step)
        lastStep = step
      }
      if (!analyser || !bins) return 0
      analyser.getByteFrequencyData(bins)
      let sum = 0
      const count = Math.min(48, bins.length)
      for (let i = 1; i < count; i++) sum += bins[i]
      return Math.min(1, (sum / (count * 255)) * 1.65)
    },
    reset() {
      lastStep = -1
    },
  }
}
