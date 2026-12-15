import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BEAT_SECONDS, BPM, PARTS, THEME_MODES, beatStateAt, nextPart, resolveTokens } from '../tokens.ts'

test('every token anatomy part has name, category, definition, and live syntax per mode', () => {
  assert.equal(PARTS.length, 10)
  for (const mode of THEME_MODES) {
    const resolved = resolveTokens(mode)
    for (const part of PARTS) {
      assert.ok(part.name && part.category && part.definition && part.fullDefinition, part.id)
      assert.ok(part.syntax(resolved).length > 0, `${part.id} syntax in ${mode}`)
    }
  }
})

test('resolveTokens remaps semantic surfaces and accents across Light, Dark, and Contrast modes', () => {
  const light = resolveTokens('light')
  const dark = resolveTokens('dark')
  const contrast = resolveTokens('contrast')
  assert.notEqual(light.surface, dark.surface)
  assert.notEqual(dark.accent, contrast.accent)
  assert.notEqual(light.accent, contrast.accent)
})

test('nextPart cycles cleanly forward and backward through all parts', () => {
  assert.equal(nextPart(null, 1), PARTS[0].id)
  assert.equal(nextPart(null, -1), PARTS[PARTS.length - 1].id)
  assert.equal(nextPart(PARTS[PARTS.length - 1].id, 1), PARTS[0].id)
  assert.equal(nextPart(PARTS[0].id, -1), PARTS[PARTS.length - 1].id)
})

test('beatStateAt fires each tier sequentially on beats 1 through 4', () => {
  for (let beat = 0; beat < 4; beat++) {
    const state = beatStateAt(beat * BEAT_SECONDS + 0.01, BPM)
    assert.equal(state.beatInBar, beat)
    assert.ok(state.pulse > 0.8, `expected strong pulse on beat ${beat}`)
    // The active beat's tier should be the strongest tier on that beat.
    for (let other = 0; other < 4; other++) {
      if (other !== beat) {
        assert.ok(
          state.tierPulse[beat] > state.tierPulse[other],
          `tier ${beat} (${state.tierPulse[beat]}) should lead tier ${other} (${state.tierPulse[other]}) on beat ${beat}`,
        )
      }
    }
  }
})
