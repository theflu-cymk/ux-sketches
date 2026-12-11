export type PartId =
  | 'baseline' | 'x-height' | 'cap-height' | 'ascender' | 'descender' | 'stem'
  | 'crossbar' | 'serif' | 'bowl' | 'counter' | 'ear' | 'terminal'

export type PartCategory = 'Guide Metric' | 'Primary Structure' | 'Stroke Detail' | 'Negative Space'

export type PartInfo = {
  id: PartId
  name: string
  category: PartCategory
  definition: string
  fullDefinition: string
  specimenHint: string
  zoomDistance: number
}

export const PARTS: PartInfo[] = [
  {
    id: 'baseline',
    name: 'Baseline',
    category: 'Guide Metric',
    definition: 'The invisible line most letters sit on.',
    fullDefinition:
      'The baseline is the foundational horizontal axis that anchors a line of type. Most uppercase and lowercase glyphs rest directly on it, while rounded bowls slightly overshoot below it so the eye perceives them as optically aligned.',
    specimenHint: 'Drag either end of the baseline (or use ↑ / ↓) to shift the entire word vertically.',
    zoomDistance: 1.55,
  },
  {
    id: 'x-height',
    name: 'X-height',
    category: 'Guide Metric',
    definition: 'The height of lowercase letters without ascenders, like x.',
    fullDefinition:
      'X-height measures the distance from the baseline to the top of flat lowercase letters such as x, v, and z. A taller x-height increases apparent size and legibility at small UI sizes, while a shorter x-height feels more classical and editorial.',
    specimenHint: 'Drag the x-height line up or down to watch lowercase bodies scale independently of capitals.',
    zoomDistance: 1.55,
  },
  {
    id: 'cap-height',
    name: 'Cap height',
    category: 'Guide Metric',
    definition: 'The height of capital letters from the baseline.',
    fullDefinition:
      'Cap height marks the vertical reach of flat-topped uppercase letters such as H, E, and T from the baseline. Its relationship to x-height and ascenders determines how strongly capitals stand out inside running text.',
    specimenHint: 'Drag the cap height line to adjust capital proportions relative to lowercase ascenders.',
    zoomDistance: 1.55,
  },
  {
    id: 'ascender',
    name: 'Ascender',
    category: 'Primary Structure',
    definition: 'The part of a lowercase letter that rises above the x-height.',
    fullDefinition:
      'An ascender is the vertical stroke of a lowercase glyph—such as b, d, f, h, or k—that extends above the x-height line. In many typefaces, ascenders actually rise slightly taller than the cap height to balance visual weight and improve word-shape recognition.',
    specimenHint: 'Notice how the upper arch of f rises past the x-height toward the cap line.',
    zoomDistance: 0.95,
  },
  {
    id: 'descender',
    name: 'Descender',
    category: 'Primary Structure',
    definition: 'The part of a letter that drops below the baseline.',
    fullDefinition:
      'A descender is the portion of a lowercase letter—such as g, j, p, q, or y—that extends downward beneath the baseline. Together with ascenders, descenders create distinctive word silhouettes and determine the minimum safe line-height before rows collide.',
    specimenHint: 'Look below the baseline where the lower stem and loop drop into the descender zone.',
    zoomDistance: 0.95,
  },
  {
    id: 'stem',
    name: 'Stem',
    category: 'Primary Structure',
    definition: 'The main vertical stroke of a letter.',
    fullDefinition:
      'The stem is the primary full-height vertical (or main diagonal) structural stroke that gives a letterform its weight and posture. Stem thickness is the core measurement typographers use to define weights from Hairline to Black.',
    specimenHint: 'Inspect the upright load-bearing trunks anchoring the letterforms.',
    zoomDistance: 1.05,
  },
  {
    id: 'crossbar',
    name: 'Crossbar',
    category: 'Stroke Detail',
    definition: 'A horizontal stroke joining or crossing other strokes.',
    fullDefinition:
      'A crossbar is an enclosed or intersecting horizontal stroke that bridges two stems (as in H or A) or cuts across a main stem (as in f or t). Its vertical placement strongly influences a typeface’s optical center of gravity.',
    specimenHint: 'Notice how the horizontal bar links strokes and anchors the letter’s middle rhythm.',
    zoomDistance: 0.88,
  },
  {
    id: 'serif',
    name: 'Serif',
    category: 'Stroke Detail',
    definition: 'The small foot or cap at the end of a stroke.',
    fullDefinition:
      'A serif is the structural projection finishing the end of a main stroke. Serifs reinforce the horizontal flow along the baseline in long-form reading and signal a typeface’s historical lineage—from bracketed Old Style to crisp Hairline or geometric Slab.',
    specimenHint: 'Zoom in on the base and crown feet finishing the vertical strokes.',
    zoomDistance: 0.78,
  },
  {
    id: 'bowl',
    name: 'Bowl',
    category: 'Primary Structure',
    definition: 'A curved stroke that encloses a space, as in a or g.',
    fullDefinition:
      'A bowl is a fully curved stroke that creates an enclosed counter—seen in letters like b, d, g, p, and B. The modulation of thick-to-thin contrast around the bowl gives a typeface much of its warmth, tension, and calligraphic character.',
    specimenHint: 'Follow the continuous curved loop wrapping around the interior counter.',
    zoomDistance: 0.85,
  },
  {
    id: 'counter',
    name: 'Counter',
    category: 'Negative Space',
    definition: 'The enclosed or partly enclosed space inside a letter.',
    fullDefinition:
      'A counter is the interior negative space—either fully enclosed (as in o, p, or d) or partially open (an aperture, as in c or e). Generous, open counters prevent letters from clogging with ink in print or blurring together on low-DPI screens.',
    specimenHint: 'The highlighted negative space inside the bowl is what keeps the glyph legible at small sizes.',
    zoomDistance: 0.82,
  },
  {
    id: 'ear',
    name: 'Ear',
    category: 'Stroke Detail',
    definition: 'The small stroke that sticks out from the top of a g.',
    fullDefinition:
      'An ear is the small decorative or structural flourish projecting from the upper-right bowl of a double-story lowercase g (and occasionally r). Though tiny, its angle and shape are one of the fastest fingerprints for identifying a typeface.',
    specimenHint: 'Spot the small projecting stroke perched at the upper-right shoulder of the g.',
    zoomDistance: 0.72,
  },
  {
    id: 'terminal',
    name: 'Terminal',
    category: 'Stroke Detail',
    definition: 'The end of a stroke that has no serif, often a curl or ball.',
    fullDefinition:
      'A terminal is any stroke ending that lacks a serif—including ball, teardrop, lachrymal, beak, or sheared flat terminals. Terminals control how crisp or expressive a typeface feels at display scale and how cleanly apertures stay open.',
    specimenHint: 'Inspect the sculpted finish curving at the tip of the upper stroke.',
    zoomDistance: 0.75,
  },
]

/** Guide heights in metres above the floor. */
export type Guides = { baseline: number; xHeight: number; capHeight: number }

export const BASE_GUIDES: Guides = { baseline: 0.22, xHeight: 0.5, capHeight: 0.76 }
export const MIN_GAP = 0.12
/** Lowest baseline: leaves room for the descenders above the floor. */
const FLOOR = 0.18
/** Highest cap height: keeps the cap line and the callout above it in frame. */
const CEILING = 0.98

/**
 * Keeps baseline < x-height < cap height with at least MIN_GAP between each, the baseline high enough for
 * descenders and the cap height inside the frame.
 */
export function clampGuides(g: Guides): Guides {
  const baseline = Math.max(FLOOR, Math.min(g.baseline, CEILING - 2 * MIN_GAP))
  // Lowercase can grow to 1.5× its natural x-height: beyond that the ascenders leave the frame.
  const maxX = baseline + (BASE_GUIDES.xHeight - BASE_GUIDES.baseline) * 1.5
  const xHeight = Math.max(baseline + MIN_GAP, Math.min(g.xHeight, maxX, CEILING - MIN_GAP))
  const capHeight = Math.max(xHeight + MIN_GAP, Math.min(g.capHeight, CEILING))
  return { baseline, xHeight, capHeight }
}

/** Vertical scales for lowercase bodies (from x-height) and capitals (from cap height), relative to `base`. */
export function scalesFor(g: Guides, base: Guides): { x: number; cap: number } {
  return {
    x: (g.xHeight - g.baseline) / (base.xHeight - base.baseline),
    cap: (g.capHeight - g.baseline) / (base.capHeight - base.baseline),
  }
}

/** The next part in PARTS order, wrapping; from nothing, the first (or last, going back). */
export function nextPart(current: PartId | null, dir: 1 | -1): PartId {
  const i = current === null ? (dir === 1 ? -1 : 0) : PARTS.findIndex((p) => p.id === current)
  return PARTS[(i + dir + PARTS.length) % PARTS.length].id
}

/** Keyboard step for a guide, in metres. */
export const GUIDE_STEP = 0.02

/**
 * Moves one guide to `value`. Moving the baseline moves the whole set (the letters sit on it), so the
 * x-height and cap height keep their sizes; the move stops where the floor or the frame would cut them.
 */
export function moveGuide(g: Guides, key: keyof Guides, value: number): Guides {
  if (key !== 'baseline') return clampGuides({ ...g, [key]: value })
  const delta = Math.max(FLOOR - g.baseline, Math.min(value - g.baseline, CEILING - g.capHeight))
  return clampGuides({ baseline: g.baseline + delta, xHeight: g.xHeight + delta, capHeight: g.capHeight + delta })
}

/** Moves one guide a keyboard step up (1) or down (-1), keeping the guide rules. */
export function nudgeGuide(g: Guides, key: keyof Guides, dir: 1 | -1): Guides {
  return moveGuide(g, key, g[key] + dir * GUIDE_STEP)
}
