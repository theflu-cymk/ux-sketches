export type AudioBands = {
  /** Low-end energy (20–180 Hz): kick & sub bass, 0–1. */
  bass: number
  /** Mid-range energy (180–2000 Hz): snare, synths, body, 0–1. */
  mid: number
  /** High-end energy (2000–12000 Hz): hats, air, transients, 0–1. */
  high: number
  /** Weighted overall loudness, 0–1. */
  energy: number
}

export type PostState = {
  bass: number
  mid: number
  high: number
  energy: number
  onset: number
}

export type PostParams = {
  bloomStrength: number
  bloomThreshold: number
  chroma: number
  warp: number
  grain: number
  vignette: number
  saturation: number
  contrast: number
  /** Normalized overall visual intensity (0–1) driven by sound. */
  intensity: number
}

export const EMPTY_BANDS: AudioBands = { bass: 0, mid: 0, high: 0, energy: 0 }

export function createPostState(): PostState {
  return { bass: 0, mid: 0, high: 0, energy: 0, onset: 0 }
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

/** Average normalized energy in a frequency range [minHz, maxHz] from FFT byte frequency bins. */
function bandAverage(bins: Uint8Array, sampleRate: number, fftSize: number, minHz: number, maxHz: number): number {
  if (!bins.length || sampleRate <= 0 || fftSize <= 0) return 0
  const binHz = sampleRate / fftSize
  const lo = Math.max(1, Math.round(minHz / binHz))
  const hi = Math.min(bins.length - 1, Math.max(lo, Math.round(maxHz / binHz) - 1))
  if (hi < lo) return 0
  let sum = 0
  for (let i = lo; i <= hi; i++) sum += bins[i]
  return sum / ((hi - lo + 1) * 255)
}

/** Extract normalized bass, mid, high, and overall energy (0–1) from an AnalyserNode frequency buffer. */
export function analyzeBands(bins: Uint8Array, sampleRate: number, fftSize: number): AudioBands {
  const rawBass = bandAverage(bins, sampleRate, fftSize, 20, 180)
  const rawMid = bandAverage(bins, sampleRate, fftSize, 180, 2000)
  const rawHigh = bandAverage(bins, sampleRate, fftSize, 2000, 12000)
  // Shape curves so musical peaks breathe naturally and quiet passages stay calm.
  const bass = clamp01(Math.pow(rawBass, 1.25) * 1.25)
  const mid = clamp01(Math.pow(rawMid, 1.2) * 1.35)
  const high = clamp01(Math.pow(rawHigh, 1.15) * 1.55)
  const energy = clamp01(bass * 0.5 + mid * 0.35 + high * 0.15)
  return { bass, mid, high, energy }
}

function follow(current: number, target: number, dt: number, attack: number, release: number): number {
  const rate = target > current ? attack : release
  const alpha = 1 - Math.exp(-Math.max(0, dt) * rate)
  return current + (target - current) * alpha
}

/**
 * Map live audio bands (or a gentle muted fallback from the beat map) into post-processing intensities.
 * Mutates `state` in place for smooth attack/release envelopes across frames.
 */
export function computePostParams(
  bands: AudioBands,
  beatPulse: number,
  state: PostState,
  dt: number,
  opts: { reducedMotion: boolean; audioActive: boolean },
): PostParams {
  if (opts.reducedMotion) {
    state.bass = state.mid = state.high = state.energy = state.onset = 0
    return {
      bloomStrength: 0.08,
      bloomThreshold: 0.88,
      chroma: 0,
      warp: 0,
      grain: 0,
      vignette: 0.18,
      saturation: 1,
      contrast: 1,
      intensity: 0,
    }
  }

  // When live audio is playing, FFT bands drive the full dynamic range.
  // When muted, keep a restrained beat-map breath (~16%) so toggling Sound ON clearly unleashes the visuals.
  const pulse = clamp01(beatPulse)
  const targetBass = opts.audioActive ? clamp01(bands.bass * 0.85 + pulse * 0.25) : pulse * 0.16
  const targetMid = opts.audioActive ? bands.mid : pulse * 0.12
  const targetHigh = opts.audioActive ? bands.high : pulse * 0.08
  const targetEnergy = opts.audioActive ? clamp01(bands.energy * 0.9 + pulse * 0.15) : pulse * 0.14

  // Detect sudden bass/energy hits before updating the smoothed envelope.
  const rawOnset = opts.audioActive
    ? clamp01((targetBass - state.bass) * 3.2 + Math.max(0, targetMid - state.mid) * 1.4)
    : pulse * 0.12

  state.bass = follow(state.bass, targetBass, dt, 24, 6.5)
  state.mid = follow(state.mid, targetMid, dt, 20, 7.5)
  state.high = follow(state.high, targetHigh, dt, 26, 9.5)
  state.energy = follow(state.energy, targetEnergy, dt, 16, 5.0)
  state.onset = follow(state.onset, rawOnset, dt, 34, 11.0)

  const intensity = clamp01(state.energy * 0.65 + state.bass * 0.35 + state.onset * 0.25)

  return {
    bloomStrength: 0.06 + state.bass * 0.34 + state.onset * 0.22 + state.high * 0.08,
    bloomThreshold: Math.max(0.58, 0.88 - state.bass * 0.2 - state.onset * 0.1),
    chroma: state.mid * 0.0045 + state.onset * 0.0075,
    warp: state.bass * 0.028 + state.onset * 0.022,
    grain: 0.01 + state.high * 0.038 + state.energy * 0.018,
    vignette: 0.18 + state.bass * 0.22 + state.onset * 0.12,
    saturation: 1 + state.energy * 0.22 + state.onset * 0.1,
    contrast: 1 + state.bass * 0.08 + state.onset * 0.05,
    intensity,
  }
}

export type AudioMeter = {
  /** Lazily connects the HTMLAudioElement to a Web Audio AnalyserNode (call on user-enabled playback). */
  connect(): void
  /** Returns live frequency bands when playing, or null when disconnected / paused. */
  sample(): AudioBands | null
}

/**
 * Wraps an HTMLAudioElement with a Web Audio AnalyserNode for real-time FFT band analysis.
 * Audio stays routed to `ctx.destination` so playback is uninterrupted.
 */
export function createAudioMeter(audio: HTMLAudioElement): AudioMeter {
  let ctx: AudioContext | null = null
  let analyser: AnalyserNode | null = null
  let bins: Uint8Array<ArrayBuffer> | null = null
  let failed = false

  return {
    connect() {
      if (failed) return
      if (!ctx) {
        try {
          const AudioCtx = window.AudioContext
          if (!AudioCtx) {
            failed = true
            return
          }
          ctx = new AudioCtx()
          const source = ctx.createMediaElementSource(audio)
          analyser = ctx.createAnalyser()
          analyser.fftSize = 1024
          analyser.smoothingTimeConstant = 0.72
          source.connect(analyser)
          analyser.connect(ctx.destination)
          bins = new Uint8Array(analyser.frequencyBinCount)
        } catch {
          failed = true
          return
        }
      }
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {})
      }
    },
    sample() {
      if (!ctx || !analyser || !bins || audio.paused || ctx.state !== 'running') return null
      analyser.getByteFrequencyData(bins)
      return analyzeBands(bins, ctx.sampleRate, analyser.fftSize)
    },
  }
}
