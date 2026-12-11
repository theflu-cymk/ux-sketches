/** Centre of slot `index` in a grid `cols` wide, centred on the origin, `spacing` apart. Returns [x, z]. */
export function slotPosition(index: number, cols: number, spacing: number, count = cols * cols): [number, number] {
  const rows = Math.ceil(count / cols)
  const col = index % cols
  const row = Math.floor(index / cols)
  return [(col - (cols - 1) / 2) * spacing, (row - (rows - 1) / 2) * spacing]
}

/** The layout after moving card `id` to `index`: everything else closes up around it, in order. */
export function reflowOrder(order: number[], id: number, index: number): number[] {
  if (!order.includes(id)) return order
  const rest = order.filter((x) => x !== id)
  const at = Math.max(0, Math.min(rest.length, index))
  return [...rest.slice(0, at), id, ...rest.slice(at)]
}

/** The slot nearest to (x, z) among the first `count` slots. */
export function nearestIndex(x: number, z: number, count: number, cols: number, spacing: number, total = cols * cols): number {
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < count; i++) {
    const [sx, sz] = slotPosition(i, cols, spacing, total)
    const d = (sx - x) ** 2 + (sz - z) ** 2
    if (d < bestD) (bestD = d), (best = i)
  }
  return best
}

/** How hard a card bobs when another lands `distance` metres away: strongest close by, gone by 1.2 m. */
export function rippleKick(distance: number): number {
  const reach = 1.2
  return distance >= reach ? 0 : 0.06 * (1 - distance / reach) ** 2
}

export type CardSpan = { cols: number; rows: number }

export type PlacedCard = {
  id: number
  col: number
  row: number
  cols: number
  rows: number
  /** World-space centre relative to the grid centre. */
  x: number
  z: number
  /** Physical card width & depth after subtracting the inter-cell gap. */
  w: number
  d: number
}

export type PackedLayout = {
  placements: Map<number, PlacedCard>
  cols: number
  rows: number
}

/** Physical dimensions of a card spanning `span.cols × span.rows` grid cells. */
export function cardDimensions(span: CardSpan, cellW: number, cellD: number, gap: number): { w: number; d: number } {
  return {
    w: span.cols * cellW - gap,
    d: span.rows * cellD - gap,
  }
}

/**
 * Dense CSS-Grid-style packing for variable-size cards.
 * Each card in `order` is placed at the earliest `(row, col)` where its `cols × rows` footprint fits
 * without overlapping already-placed cards, then all centres are normalised around `(0, 0)`.
 */
export function packGrid(
  order: number[],
  spans: ReadonlyMap<number, CardSpan>,
  cols: number,
  cellW: number,
  cellD: number,
  gap: number,
): PackedLayout {
  const occupied: boolean[][] = []
  const isFree = (r: number, c: number, cs: number, rs: number): boolean => {
    if (c + cs > cols) return false
    for (let dr = 0; dr < rs; dr++) {
      const rowArr = occupied[r + dr]
      if (!rowArr) continue
      for (let dc = 0; dc < cs; dc++) {
        if (rowArr[c + dc]) return false
      }
    }
    return true
  }
  const occupy = (r: number, c: number, cs: number, rs: number) => {
    for (let dr = 0; dr < rs; dr++) {
      if (!occupied[r + dr]) occupied[r + dr] = new Array<boolean>(cols).fill(false)
      for (let dc = 0; dc < cs; dc++) occupied[r + dr][c + dc] = true
    }
  }

  const raw: Array<{ id: number; col: number; row: number; cs: number; rs: number }> = []
  let maxRow = 0

  for (const id of order) {
    const span = spans.get(id) ?? { cols: 1, rows: 1 }
    const cs = Math.max(1, Math.min(cols, span.cols))
    const rs = Math.max(1, span.rows)
    let placedRow = 0
    let placedCol = 0
    let found = false
    for (let r = 0; !found; r++) {
      for (let c = 0; c <= cols - cs; c++) {
        if (isFree(r, c, cs, rs)) {
          placedRow = r
          placedCol = c
          found = true
          break
        }
      }
    }
    occupy(placedRow, placedCol, cs, rs)
    maxRow = Math.max(maxRow, placedRow + rs)
    raw.push({ id, col: placedCol, row: placedRow, cs, rs })
  }

  const rows = Math.max(1, maxRow)
  const placements = new Map<number, PlacedCard>()
  for (const item of raw) {
    const { w, d } = cardDimensions({ cols: item.cs, rows: item.rs }, cellW, cellD, gap)
    const x = (item.col + item.cs / 2 - cols / 2) * cellW
    const z = (item.row + item.rs / 2 - rows / 2) * cellD
    placements.set(item.id, {
      id: item.id,
      col: item.col,
      row: item.row,
      cols: item.cs,
      rows: item.rs,
      x,
      z,
      w,
      d,
    })
  }

  return { placements, cols, rows }
}

/**
 * Finds the insertion index in `order` that packs `draggedId` closest to `(x, z)`
 * while accounting for every card's variable `cols × rows` span.
 */
export function bestReflowIndex(
  order: number[],
  draggedId: number,
  x: number,
  z: number,
  spans: ReadonlyMap<number, CardSpan>,
  cols: number,
  cellW: number,
  cellD: number,
  gap: number,
  currentIndex = -1,
): number {
  let best = currentIndex >= 0 ? currentIndex : Math.max(0, order.indexOf(draggedId))
  let bestDist = Infinity
  for (let i = 0; i < order.length; i++) {
    const candidate = reflowOrder(order, draggedId, i)
    const packed = packGrid(candidate, spans, cols, cellW, cellD, gap)
    const slot = packed.placements.get(draggedId)
    if (!slot) continue
    let dist = (slot.x - x) ** 2 + (slot.z - z) ** 2
    // Small hysteresis favouring the current index to prevent boundary flicker.
    if (i === currentIndex) dist *= 0.92
    if (dist < bestDist) {
      bestDist = dist
      best = i
    }
  }
  return best
}
