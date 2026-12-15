export const BPM = 118
export const BEAT_SECONDS = 60 / BPM
export const BEATS_PER_BAR = 4

export type ThemeMode = 'light' | 'dark' | 'contrast'

export const THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'contrast']

export type ResolvedTheme = {
  mode: ThemeMode
  label: string
  surface: string
  surfaceAlt: string
  text: string
  muted: string
  accent: string
  accentText: string
  border: string
  conduit: string
  buttonRadius: number
  surfaceAlias: string
  textAlias: string
  accentAlias: string
}

export const PRIMITIVES = {
  orange500: '#ff5a1f',
  amber400: '#ffb02e',
  teal500: '#1fa89b',
  violet500: '#6c4fd8',
  paper100: '#f5f2eb',
  stone200: '#e2dcd2',
  ink900: '#1d1c1a',
  ink950: '#0f0f12',
  slate700: '#2d2d34',
  white: '#ffffff',
  lime400: '#c8ff2e',
} as const

export function resolveTokens(mode: ThemeMode): ResolvedTheme {
  if (mode === 'dark') {
    return {
      mode,
      label: 'Dark',
      surface: PRIMITIVES.ink950,
      surfaceAlt: PRIMITIVES.slate700,
      text: PRIMITIVES.paper100,
      muted: '#9b968e',
      accent: PRIMITIVES.amber400,
      accentText: PRIMITIVES.ink950,
      border: '#44444e',
      conduit: PRIMITIVES.amber400,
      buttonRadius: 0.028,
      surfaceAlias: '{neutral.950}',
      textAlias: '{neutral.100}',
      accentAlias: '{amber.400}',
    }
  }
  if (mode === 'contrast') {
    return {
      mode,
      label: 'Contrast',
      surface: '#000000',
      surfaceAlt: '#141414',
      text: PRIMITIVES.white,
      muted: '#d8d8d8',
      accent: PRIMITIVES.lime400,
      accentText: '#000000',
      border: PRIMITIVES.white,
      conduit: PRIMITIVES.lime400,
      buttonRadius: 0.008,
      surfaceAlias: '{neutral.black}',
      textAlias: '{neutral.white}',
      accentAlias: '{lime.400}',
    }
  }
  return {
    mode: 'light',
    label: 'Light',
    surface: PRIMITIVES.paper100,
    surfaceAlt: PRIMITIVES.stone200,
    text: PRIMITIVES.ink900,
    muted: '#6e6a63',
    accent: PRIMITIVES.orange500,
    accentText: PRIMITIVES.white,
    border: '#bfb8ac',
    conduit: PRIMITIVES.orange500,
    buttonRadius: 0.022,
    surfaceAlias: '{neutral.100}',
    textAlias: '{neutral.900}',
    accentAlias: '{orange.500}',
  }
}

export type PartId =
  | 'primitive-color'
  | 'primitive-scale'
  | 'alias-reference'
  | 'semantic-surface'
  | 'semantic-action'
  | 'mode-switch'
  | 'component-token'
  | 'token-name'
  | 'ui-card'
  | 'cascade-pulse'

export type PartInfo = {
  id: PartId
  name: string
  category: string
  /** 0 = Primitive, 1 = Semantic, 2 = Component, 3 = Live UI */
  tier: 0 | 1 | 2 | 3
  definition: string
  fullDefinition: string
  syntax: (t: ResolvedTheme) => string
}

export const PARTS: PartInfo[] = [
  {
    id: 'primitive-color',
    name: 'Primitive Palette',
    category: 'Tier 1 · Primitive',
    tier: 0,
    definition: 'Raw, context-free color values at the foundation of the system.',
    fullDefinition:
      'Primitives store raw design values—hex swatches, neutral ramps, and brand hues—without any opinion about where they belong. Components should almost never reference primitives directly; they exist as the finite palette that higher tiers point to.',
    syntax: () => 'orange.500 = #ff5a1f  ·  neutral.100 = #f5f2eb  ·  neutral.900 = #1d1c1a',
  },
  {
    id: 'primitive-scale',
    name: 'Spatial & Type Scale',
    category: 'Tier 1 · Primitive',
    tier: 0,
    definition: 'Base numeric steps for spacing, radii, and type rhythm.',
    fullDefinition:
      'A disciplined modular scale (4px, 8px, 16px, 24px…) keeps layout density, corner radii, and typography proportional across every screen. Like color primitives, scale tokens define raw measurements rather than UI roles.',
    syntax: () => 'space.2 = 8px  ·  space.4 = 16px  ·  radius.md = 8px',
  },
  {
    id: 'alias-reference',
    name: 'Alias Reference',
    category: 'Resolution · Pointer',
    tier: 1,
    definition: 'A pointer linking a semantic name back to a primitive value.',
    fullDefinition:
      'Aliasing is what turns static variables into a living token system. Instead of copying #ff5a1f into fifty stylesheets, a semantic token points to {orange.500}. Changing one alias updates every downstream component in lockstep.',
    syntax: (t) => `color.action.primary  →  ${t.accentAlias}  →  ${t.accent}`,
  },
  {
    id: 'semantic-surface',
    name: 'Surface & Text Roles',
    category: 'Tier 2 · Semantic',
    tier: 1,
    definition: 'Meaning-driven roles describing intent rather than appearance.',
    fullDefinition:
      'Semantic tokens translate raw values into design decisions: surface.canvas, text.primary, border.subtle. They encode contrast contracts and visual hierarchy so a designer can pick “primary text on canvas” without memorizing hex codes.',
    syntax: (t) => `surface.canvas: ${t.surfaceAlias} (${t.surface})  ·  text.primary: ${t.textAlias}`,
  },
  {
    id: 'semantic-action',
    name: 'Action & Accent Role',
    category: 'Tier 2 · Semantic',
    tier: 1,
    definition: 'Interactive emphasis token routing brand energy to controls.',
    fullDefinition:
      'Action roles isolate interactive affordances—primary buttons, active states, focus rings, and live indicators. Separating action from decorative brand colors lets themes swap accent contrast cleanly in dark or high-contrast modes.',
    syntax: (t) => `action.primary: ${t.accentAlias} (${t.accent})  ·  on-action: ${t.accentText}`,
  },
  {
    id: 'mode-switch',
    name: 'Mode / Theme Prism',
    category: 'Context · Theming',
    tier: 1,
    definition: 'The swap layer that re-maps semantic roles for Light, Dark, or Contrast.',
    fullDefinition:
      'Modes live at the semantic boundary. Switching from Light to Dark or High-Contrast re-binds the exact same semantic names to different primitives—zero component code changes required. Click the mode buttons below to watch the stack re-resolve.',
    syntax: (t) => `mode="${t.mode}"  ⇒  surface=${t.surface}  ·  accent=${t.accent}`,
  },
  {
    id: 'component-token',
    name: 'Component Token',
    category: 'Tier 3 · Component',
    tier: 2,
    definition: 'Scoped bindings tying semantic roles to a specific UI part.',
    fullDefinition:
      'Component tokens (button.bg, card.padding, button.radius) create a narrow, explicit API for individual components. They default to semantic aliases, while giving teams a safe escape hatch when one component needs bespoke tuning.',
    syntax: (t) => `button.bg = {action.primary}  ·  card.bg = {surface.canvas}  ·  mode=${t.label}`,
  },
  {
    id: 'token-name',
    name: 'Token Naming Path',
    category: 'Grammar · Taxonomy',
    tier: 2,
    definition: 'Structured dot-notation grammar shared across Figma and code.',
    fullDefinition:
      'A predictable taxonomy—namespace.category.property.variant.state—lets tokens compile cleanly from W3C JSON into CSS custom properties, Swift, and Android XML while remaining self-documenting in autocomplete.',
    syntax: () => 'ds . color . action . primary . default  →  --ds-color-action-primary',
  },
  {
    id: 'ui-card',
    name: 'Resolved Component',
    category: 'Tier 4 · Live UI',
    tier: 3,
    definition: 'The rendered interface consuming the full token cascade.',
    fullDefinition:
      'At the top of the architecture sits real UI: a card, heading, copy bars, and primary button. Every surface, border, spacing gap, and interactive fill you see is resolved dynamically from the tiers pulsing underneath it.',
    syntax: (t) => `<Card bg="${t.surface}" border="${t.border}"><Button bg="${t.accent}" /></Card>`,
  },
  {
    id: 'cascade-pulse',
    name: 'Resolution Cascade',
    category: 'Runtime · Signal',
    tier: 3,
    definition: 'The live dependency wave traveling from primitive to pixel on every beat.',
    fullDefinition:
      'On each four-beat bar, energy climbs one tier per beat: Beat 1 fires Primitives, Beat 2 drives Alias conduits, Beat 3 lights Semantic roles & Modes, and Beat 4 lands on Component tokens and the rendered UI—making dependency flow tangible.',
    syntax: () => 'Beat 1 Primitive  →  Beat 2 Alias  →  Beat 3 Semantic  →  Beat 4 Component & UI',
  },
]

export function nextPart(current: PartId | null, dir: 1 | -1): PartId {
  if (!current) return dir === 1 ? PARTS[0].id : PARTS[PARTS.length - 1].id
  const idx = PARTS.findIndex((p) => p.id === current)
  return PARTS[(idx + dir + PARTS.length) % PARTS.length].id
}

export type BeatState = {
  /** Monotonic integer beat count since t = 0. */
  beatIndex: number
  /** Beat within the 4-beat bar (0, 1, 2, 3). */
  beatInBar: 0 | 1 | 2 | 3
  /** 0 → 1 progress within the current beat. */
  beatPhase: number
  /** 0 → 1 progress across the full 4-beat bar. */
  barPhase: number
  /** Fast-decaying 0..1 pulse on every beat hit. */
  pulse: number
  /** Per-tier 0..1 glow energy: [primitive, semantic, component, ui]. */
  tierPulse: [number, number, number, number]
  /** 0..1 vertical position of the upward cascade wave through the 4 tiers. */
  cascadeY: number
}

/** Pure beat-clock state at `clockSec`, mapping a 4-beat bar onto the 4 token tiers. */
export function beatStateAt(clockSec: number, bpm = BPM): BeatState {
  const safeT = Math.max(0, clockSec)
  const beatFloat = safeT * (bpm / 60)
  const beatIndex = Math.floor(beatFloat)
  const beatPhase = beatFloat - beatIndex
  const beatInBar = (beatIndex % BEATS_PER_BAR) as 0 | 1 | 2 | 3
  const barPhase = (beatInBar + beatPhase) / BEATS_PER_BAR
  const pulse = Math.exp(-beatPhase * 6.5)

  // Each tier spikes on its corresponding beat in the 4-beat bar, plus a gentle sympathy glow on every kick.
  const tierPulse: [number, number, number, number] = [0, 0, 0, 0]
  for (let tier = 0; tier < 4; tier++) {
    const beatsSince = ((beatInBar - tier + BEATS_PER_BAR) % BEATS_PER_BAR) + beatPhase
    const own = Math.exp(-beatsSince * 2.8)
    const sympathy = 0.18 * pulse
    tierPulse[tier] = Math.min(1, own + sympathy)
  }

  return {
    beatIndex,
    beatInBar,
    beatPhase,
    barPhase,
    pulse,
    tierPulse,
    cascadeY: barPhase,
  }
}
