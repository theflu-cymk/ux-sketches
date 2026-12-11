import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  bestReflowIndex,
  cardDimensions,
  nearestIndex,
  packGrid,
  reflowOrder,
  rippleKick,
  slotPosition,
  type CardSpan,
} from '../grid.ts'

const close = (a: number, b: number) => Math.abs(a - b) < 1e-9

test('slotPosition centres a 3×3 grid on the origin', () => {
  const [x0, z0] = slotPosition(0, 3, 0.4)
  const [x4, z4] = slotPosition(4, 3, 0.4)
  const [x8, z8] = slotPosition(8, 3, 0.4)
  assert.ok(close(x0, -0.4) && close(z0, -0.4))
  assert.ok(close(x4, 0) && close(z4, 0))
  assert.ok(close(x8, 0.4) && close(z8, 0.4))
})

test('reflowOrder moves a card to a new index and the rest close up around it', () => {
  assert.deepEqual(reflowOrder([1, 2, 3, 4, 5], 2, 4), [1, 3, 4, 5, 2])
  assert.deepEqual(reflowOrder([1, 2, 3, 4, 5], 5, 0), [5, 1, 2, 3, 4])
  assert.deepEqual(reflowOrder([1, 2, 3], 2, 1), [1, 2, 3])
})

test('reflowOrder clamps the index and ignores unknown cards', () => {
  assert.deepEqual(reflowOrder([1, 2, 3], 1, 99), [2, 3, 1])
  assert.deepEqual(reflowOrder([1, 2, 3], 1, -4), [1, 2, 3])
  assert.deepEqual(reflowOrder([1, 2, 3], 9, 0), [1, 2, 3])
})

test('nearestIndex picks the closest slot among the first count slots', () => {
  assert.equal(nearestIndex(0.39, -0.41, 9, 3, 0.4), 2)
  assert.equal(nearestIndex(0, 0, 9, 3, 0.4), 4)
  assert.equal(nearestIndex(0.1, 5, 8, 3, 0.4), 7)
})

test('rippleKick fades with distance and is zero past the reach', () => {
  assert.ok(rippleKick(0) > rippleKick(0.4))
  assert.ok(rippleKick(0.4) > rippleKick(0.8))
  assert.equal(rippleKick(5), 0)
})

test('packGrid packs variable-span cards without overlap and varies dimensions by span', () => {
  const spans = new Map<number, CardSpan>([
    [0, { cols: 2, rows: 1 }],
    [1, { cols: 1, rows: 2 }],
    [2, { cols: 1, rows: 1 }],
    [3, { cols: 2, rows: 2 }],
    [4, { cols: 1, rows: 1 }],
  ])
  const packed = packGrid([0, 1, 2, 3, 4], spans, 4, 0.44, 0.32, 0.04)
  assert.equal(packed.placements.size, 5)

  // Verify no two cards overlap any cell
  const cells = new Set<string>()
  for (const p of packed.placements.values()) {
    for (let r = p.row; r < p.row + p.rows; r++) {
      for (let c = p.col; c < p.col + p.cols; c++) {
        const key = `${r},${c}`
        assert.ok(!cells.has(key), `overlap at ${key}`)
        cells.add(key)
      }
    }
  }

  // Verify span-scaled dimensions
  const big = cardDimensions({ cols: 2, rows: 2 }, 0.44, 0.32, 0.04)
  const small = cardDimensions({ cols: 1, rows: 1 }, 0.44, 0.32, 0.04)
  assert.ok(big.w > small.w * 2)
  assert.ok(big.d > small.d * 2)
})

test('bestReflowIndex moves a large 2×2 card toward the pointer and reflows neighbours', () => {
  const spans = new Map<number, CardSpan>([
    [0, { cols: 2, rows: 1 }],
    [1, { cols: 1, rows: 2 }],
    [2, { cols: 1, rows: 1 }],
    [3, { cols: 2, rows: 2 }],
    [4, { cols: 1, rows: 1 }],
  ])
  const order = [0, 1, 2, 3, 4]
  // Drag the 2×2 card (id 3) toward top-left
  const idxTopLeft = bestReflowIndex(order, 3, -0.5, -0.5, spans, 4, 0.44, 0.32, 0.04)
  assert.equal(idxTopLeft, 0)
  const reflowed = reflowOrder(order, 3, idxTopLeft)
  const packed = packGrid(reflowed, spans, 4, 0.44, 0.32, 0.04)
  assert.equal(packed.placements.get(3)?.col, 0)
  assert.equal(packed.placements.get(3)?.row, 0)
})
