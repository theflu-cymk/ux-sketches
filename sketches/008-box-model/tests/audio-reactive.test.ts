import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EMPTY_BANDS, analyzeBands, computePostParams, createPostState } from '../audio-reactive.ts'

test('analyzeBands separates bass, mid, and high bins and normalizes to 0..1', () => {
  const fftSize = 1024
  const sampleRate = 48000
  const binHz = sampleRate / fftSize
  const bins = new Uint8Array(fftSize / 2)

  // Fill only bass bins (40–160 Hz)
  for (let i = Math.max(1, Math.floor(40 / binHz)); i <= Math.floor(160 / binHz); i++) bins[i] = 240
  const bassOnly = analyzeBands(bins, sampleRate, fftSize)
  assert.ok(bassOnly.bass > 0.3, `expected bass > 0.3, got ${bassOnly.bass}`)
  assert.equal(bassOnly.mid, 0)
  assert.equal(bassOnly.high, 0)
  assert.ok(bassOnly.energy > 0 && bassOnly.energy <= 1)

  // Fill only high bins (4000–8000 Hz)
  bins.fill(0)
  for (let i = Math.ceil(4000 / binHz); i <= Math.floor(8000 / binHz); i++) bins[i] = 220
  const highOnly = analyzeBands(bins, sampleRate, fftSize)
  assert.equal(highOnly.bass, 0)
  assert.equal(highOnly.mid, 0)
  assert.ok(highOnly.high > 0.3, `expected high > 0.3, got ${highOnly.high}`)
})

test('computePostParams scales effect intensity strongly with live sound vs muted', () => {
  const loud = { bass: 0.9, mid: 0.75, high: 0.65, energy: 0.82 }
  const liveState = createPostState()
  const mutedState = createPostState()

  let liveParams = computePostParams(loud, 1, liveState, 1 / 60, { reducedMotion: false, audioActive: true })
  let mutedParams = computePostParams(EMPTY_BANDS, 1, mutedState, 1 / 60, { reducedMotion: false, audioActive: false })
  for (let i = 0; i < 6; i++) {
    liveParams = computePostParams(loud, 0.8, liveState, 1 / 60, { reducedMotion: false, audioActive: true })
    mutedParams = computePostParams(EMPTY_BANDS, 0.8, mutedState, 1 / 60, { reducedMotion: false, audioActive: false })
  }

  assert.ok(liveParams.intensity > mutedParams.intensity * 3, 'live audio should drive much higher intensity than muted fallback')
  assert.ok(liveParams.bloomStrength > mutedParams.bloomStrength)
  assert.ok(liveParams.bloomThreshold < mutedParams.bloomThreshold)
  assert.ok(liveParams.chroma > mutedParams.chroma)
  assert.ok(liveParams.warp > mutedParams.warp)
  assert.ok(liveParams.grain > mutedParams.grain)
  assert.ok(liveParams.vignette > mutedParams.vignette)
})

test('computePostParams disables dynamic effects under reduced motion', () => {
  const state = createPostState()
  const params = computePostParams(
    { bass: 1, mid: 1, high: 1, energy: 1 },
    1,
    state,
    1 / 60,
    { reducedMotion: true, audioActive: true },
  )
  assert.equal(params.chroma, 0)
  assert.equal(params.warp, 0)
  assert.equal(params.grain, 0)
  assert.equal(params.intensity, 0)
  assert.equal(params.saturation, 1)
  assert.equal(params.contrast, 1)
})
