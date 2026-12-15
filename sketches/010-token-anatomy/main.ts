import {
  Box3,
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  Raycaster,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Object3D,
} from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { Text } from 'troika-three-text'
import { CAP_HEIGHT, FONTS, PALETTE, cameraFor, createStage, type SketchMeta } from '@ux-sketches/stage'
import '@ux-sketches/stage/stage.css'
import './anatomy.css'
import meta from './sketch.json' with { type: 'json' }
import {
  BPM,
  PARTS,
  PRIMITIVES,
  THEME_MODES,
  beatStateAt,
  nextPart,
  resolveTokens,
  type PartId,
  type ThemeMode,
} from './tokens.ts'
import { createBeatSynth } from './synth.ts'

const stage = await createStage(document.getElementById('stage')!, { meta: meta as SketchMeta, sound: true })

if (stage) {
  const { scene, camera, renderer, sound } = stage
  const synth = createBeatSynth()

  // ---- Post-processing: crisp MSAA render target + subtle beat-driven bloom.
  const bufSize = new Vector2()
  renderer.getDrawingBufferSize(bufSize)
  let bufW = Math.max(1, bufSize.x)
  let bufH = Math.max(1, bufSize.y)
  const target = new WebGLRenderTarget(bufW, bufH, {
    type: HalfFloatType,
    samples: renderer.capabilities.isWebGL2 ? 4 : 0,
  })
  const composer = new EffectComposer(renderer, target)
  composer.setPixelRatio(1)
  composer.setSize(bufW, bufH)
  const bloomPass = new UnrealBloomPass(new Vector2(bufW, bufH), 0.12, 0.42, 0.85)
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(bloomPass)
  composer.addPass(new OutputPass())
  stage.setRender(() => {
    renderer.getDrawingBufferSize(bufSize)
    const w = Math.max(1, bufSize.x)
    const h = Math.max(1, bufSize.y)
    if (w !== bufW || h !== bufH) {
      bufW = w
      bufH = h
      composer.setSize(w, h)
      bloomPass.setSize(w, h)
    }
    composer.render()
  })

  // ---- Helpers for building tagged, shadow-casting architectural token blocks.
  const root = new Group()
  scene.add(root)

  type PartNode = {
    part: PartId
    tier: 0 | 1 | 2 | 3
    group: Group
    baseY: number
    meshes: Mesh[]
  }
  const partNodes: PartNode[] = []
  const interactiveMeshes: Mesh[] = []

  const stdMat = (color: string, rough = 0.52, metal = 0.05) =>
    new MeshStandardMaterial({ color, roughness: rough, metalness: metal })

  const tagMesh = (m: Mesh, part: PartId) => {
    m.castShadow = true
    m.receiveShadow = true
    m.userData.part = part
    interactiveMeshes.push(m)
    return m
  }

  const makeLabel = (text: string, size: number, color: string, x: number, y: number, z: number, anchorX: 'left' | 'center' | 'right' = 'center') => {
    const t = new Text()
    t.text = text
    t.font = FONTS.medium
    t.fontSize = size / CAP_HEIGHT
    t.color = color
    t.anchorX = anchorX
    t.anchorY = 'middle'
    t.position.set(x, y, z)
    t.sync()
    return t
  }

  const registerNode = (part: PartId, tier: 0 | 1 | 2 | 3, x: number, y: number, z: number, build: (g: Group, meshes: Mesh[]) => void) => {
    const g = new Group()
    g.position.set(x, y, z)
    const meshes: Mesh[] = []
    build(g, meshes)
    root.add(g)
    const node: PartNode = { part, tier, group: g, baseY: y, meshes }
    partNodes.push(node)
    return node
  }

  // Dynamic materials that re-resolve live when Light / Dark / Contrast mode changes.
  let mode: ThemeMode = 'light'
  let theme = resolveTokens(mode)
  const surfaceMat = stdMat(theme.surface, 0.55)
  const surfaceAltMat = stdMat(theme.surfaceAlt, 0.58)
  const textMat = stdMat(theme.text, 0.5)
  const mutedMat = stdMat(theme.muted, 0.6)
  const accentMat = new MeshStandardMaterial({
    color: theme.accent,
    roughness: 0.38,
    emissive: new Color(theme.accent),
    emissiveIntensity: 0.2,
  })
  const accentTextMat = stdMat(theme.accentText, 0.45)
  const borderMat = stdMat(theme.border, 0.55)
  const conduitMat = new MeshStandardMaterial({
    color: theme.conduit,
    roughness: 0.35,
    emissive: new Color(theme.conduit),
    emissiveIntensity: 0.3,
    transparent: true,
    opacity: 0.85,
  })
  const prismMat = new MeshStandardMaterial({
    color: '#2b2a2f',
    roughness: 0.25,
    metalness: 0.35,
    emissive: new Color(theme.accent),
    emissiveIntensity: 0.22,
  })

  // ---- Tier Y levels (bottom -> top)
  const TIER_Y = [0.09, 0.34, 0.58, 0.84] as const

  // Subtle horizontal tier shelf rails & left-side tier labels.
  const tierNames = ['01 PRIMITIVE', '02 SEMANTIC', '03 COMPONENT', '04 LIVE UI'] as const
  const tierRailMat = new MeshBasicMaterial({ color: '#4a4844', transparent: true, opacity: 0.28 })
  const tierLedMats: MeshStandardMaterial[] = []
  const cascadeNode = registerNode('cascade-pulse', 3, -0.82, 0, 0, (g, meshes) => {
    // Vertical spine rail
    const spine = tagMesh(new Mesh(new CylinderGeometry(0.006, 0.006, 0.82, 10), stdMat('#4a4844', 0.6)), 'cascade-pulse')
    spine.position.set(0, 0.46, 0)
    g.add(spine)
    meshes.push(spine)
    for (let i = 0; i < 4; i++) {
      const ledMat = new MeshStandardMaterial({
        color: theme.accent,
        emissive: new Color(theme.accent),
        emissiveIntensity: 0.15,
        roughness: 0.3,
      })
      tierLedMats.push(ledMat)
      const led = tagMesh(new Mesh(new SphereGeometry(0.022, 16, 16), ledMat), 'cascade-pulse')
      led.position.set(0, TIER_Y[i], 0)
      g.add(led)
      meshes.push(led)
      g.add(makeLabel(tierNames[i], 0.017, '#4a4844', -0.045, TIER_Y[i], 0, 'right'))
    }
  })
  void cascadeNode

  for (let i = 0; i < 4; i++) {
    const rail = new Mesh(new BoxGeometry(1.52, 0.003, 0.003), tierRailMat)
    rail.position.set(0.02, TIER_Y[i] - 0.045, -0.05)
    root.add(rail)
  }

  // ---- TIER 1 (y = 0.09): Primitive Palette + Spatial Scale
  const swatchColors = [PRIMITIVES.orange500, PRIMITIVES.amber400, PRIMITIVES.teal500, PRIMITIVES.paper100, PRIMITIVES.ink900]
  registerNode('primitive-color', 0, -0.34, TIER_Y[0], 0, (g, meshes) => {
    const plinth = tagMesh(new Mesh(new BoxGeometry(0.66, 0.024, 0.18), stdMat('#d5cfc5', 0.7)), 'primitive-color')
    plinth.position.y = -0.032
    g.add(plinth)
    meshes.push(plinth)
    swatchColors.forEach((hex, idx) => {
      const m = tagMesh(new Mesh(new BoxGeometry(0.105, 0.068, 0.12), stdMat(hex, 0.45)), 'primitive-color')
      m.position.set(-0.24 + idx * 0.12, 0.014, 0)
      g.add(m)
      meshes.push(m)
    })
    g.add(makeLabel('palette.*', 0.016, '#4a4844', 0, -0.032, 0.096))
  })

  registerNode('primitive-scale', 0, 0.42, TIER_Y[0], 0, (g, meshes) => {
    const plinth = tagMesh(new Mesh(new BoxGeometry(0.56, 0.024, 0.18), stdMat('#d5cfc5', 0.7)), 'primitive-scale')
    plinth.position.y = -0.032
    g.add(plinth)
    meshes.push(plinth)
    const steps = [0.026, 0.044, 0.068, 0.096]
    steps.forEach((h, idx) => {
      const m = tagMesh(new Mesh(new BoxGeometry(0.095, h, 0.11), stdMat('#2d2c29', 0.55)), 'primitive-scale')
      m.position.set(-0.18 + idx * 0.12, -0.02 + h / 2, 0)
      g.add(m)
      meshes.push(m)
    })
    g.add(makeLabel('space.1–4', 0.016, '#4a4844', 0, -0.032, 0.096))
  })

  // ---- ALIAS CONDUITS (connecting Tier 1 -> Tier 2 -> Tier 3 -> Tier 4)
  const conduitXs = [-0.46, -0.18, 0.14, 0.44]
  const pulseBeads: Array<{ mesh: Mesh; x: number; tierFrom: number }> = []
  const beadMat = new MeshStandardMaterial({
    color: '#ffffff',
    emissive: new Color(theme.accent),
    emissiveIntensity: 1.2,
    roughness: 0.2,
  })
  registerNode('alias-reference', 1, 0, 0, -0.02, (g, meshes) => {
    for (const x of conduitXs) {
      // Lower conduit (Tier 1 -> Tier 2)
      const c1 = tagMesh(new Mesh(new CylinderGeometry(0.007, 0.007, TIER_Y[1] - TIER_Y[0], 10), conduitMat), 'alias-reference')
      c1.position.set(x, (TIER_Y[0] + TIER_Y[1]) / 2, 0)
      g.add(c1)
      meshes.push(c1)
      // Mid conduit (Tier 2 -> Tier 3)
      const c2 = tagMesh(new Mesh(new CylinderGeometry(0.007, 0.007, TIER_Y[2] - TIER_Y[1], 10), conduitMat), 'alias-reference')
      c2.position.set(x * 0.82, (TIER_Y[1] + TIER_Y[2]) / 2, 0)
      g.add(c2)
      meshes.push(c2)
      // Upper conduit (Tier 3 -> Tier 4)
      const c3 = tagMesh(new Mesh(new CylinderGeometry(0.007, 0.007, TIER_Y[3] - TIER_Y[2], 10), conduitMat), 'alias-reference')
      c3.position.set(x * 0.62, (TIER_Y[2] + TIER_Y[3]) / 2, 0)
      g.add(c3)
      meshes.push(c3)

      const bead = new Mesh(new SphereGeometry(0.017, 14, 14), beadMat)
      bead.position.set(x, TIER_Y[0], 0.01)
      g.add(bead)
      pulseBeads.push({ mesh: bead, x, tierFrom: 0 })
    }
  })

  // ---- TIER 2 (y = 0.34): Semantic Surface, Mode Prism, Semantic Action
  registerNode('semantic-surface', 1, -0.38, TIER_Y[1], 0, (g, meshes) => {
    const surf = tagMesh(new Mesh(new BoxGeometry(0.28, 0.075, 0.14), surfaceMat), 'semantic-surface')
    surf.position.set(-0.11, 0, 0)
    const border = tagMesh(new Mesh(new BoxGeometry(0.3, 0.016, 0.15), borderMat), 'semantic-surface')
    border.position.set(-0.11, -0.04, 0)
    const inkBlock = tagMesh(new Mesh(new BoxGeometry(0.18, 0.075, 0.14), textMat), 'semantic-surface')
    inkBlock.position.set(0.16, 0, 0)
    g.add(surf, border, inkBlock)
    meshes.push(surf, border, inkBlock)
    g.add(makeLabel('surface / text', 0.015, '#4a4844', 0.02, -0.068, 0.075))
  })

  let modePrismMesh!: Mesh
  registerNode('mode-switch', 1, 0.08, TIER_Y[1], 0.02, (g, meshes) => {
    modePrismMesh = tagMesh(new Mesh(new OctahedronGeometry(0.075, 0), prismMat), 'mode-switch')
    g.add(modePrismMesh)
    meshes.push(modePrismMesh)
    g.add(makeLabel('MODE', 0.016, '#4a4844', 0, -0.095, 0.05))
  })

  registerNode('semantic-action', 1, 0.46, TIER_Y[1], 0, (g, meshes) => {
    const act = tagMesh(new Mesh(new BoxGeometry(0.34, 0.075, 0.14), accentMat), 'semantic-action')
    const badge = tagMesh(new Mesh(new BoxGeometry(0.16, 0.022, 0.02), accentTextMat), 'semantic-action')
    badge.position.set(0, 0, 0.072)
    g.add(act, badge)
    meshes.push(act, badge)
    g.add(makeLabel('action.primary', 0.015, '#4a4844', 0, -0.068, 0.075))
  })

  // ---- TIER 3 (y = 0.58): Token Naming Path + Component Tokens
  registerNode('token-name', 2, -0.32, TIER_Y[2], 0, (g, meshes) => {
    const segs = ['ds', 'color', 'action', 'primary']
    segs.forEach((seg, idx) => {
      const m = tagMesh(
        new Mesh(new BoxGeometry(0.13, 0.055, 0.1), idx === 3 ? accentMat : surfaceAltMat),
        'token-name',
      )
      m.position.set(-0.225 + idx * 0.15, 0, 0)
      g.add(m)
      meshes.push(m)
      g.add(makeLabel(seg, 0.014, idx === 3 ? '#ffffff' : '#1d1c1a', -0.225 + idx * 0.15, 0, 0.056))
    })
  })

  registerNode('component-token', 2, 0.34, TIER_Y[2], 0, (g, meshes) => {
    const pills = [
      { x: -0.18, mat: surfaceMat, lbl: 'card.bg' },
      { x: 0.0, mat: borderMat, lbl: 'card.bd' },
      { x: 0.18, mat: accentMat, lbl: 'btn.bg' },
    ]
    for (const p of pills) {
      const m = tagMesh(new Mesh(new BoxGeometry(0.15, 0.06, 0.11), p.mat), 'component-token')
      m.position.set(p.x, 0, 0)
      g.add(m)
      meshes.push(m)
      g.add(makeLabel(p.lbl, 0.014, '#4a4844', p.x, -0.054, 0.06))
    }
  })

  // ---- TIER 4 (y = 0.84): Live Resolved 3D UI Card + Primary Button
  let uiBtnMesh!: Mesh
  registerNode('ui-card', 3, 0.02, TIER_Y[3], 0.02, (g, meshes) => {
    // Card border backing
    const frame = tagMesh(new Mesh(new BoxGeometry(0.76, 0.24, 0.036), borderMat), 'ui-card')
    frame.position.z = -0.012
    // Card surface
    const card = tagMesh(new Mesh(new BoxGeometry(0.73, 0.214, 0.04), surfaceMat), 'ui-card')
    // Title bar + two copy bars
    const h1 = tagMesh(new Mesh(new BoxGeometry(0.32, 0.026, 0.016), textMat), 'ui-card')
    h1.position.set(-0.16, 0.055, 0.024)
    const p1 = tagMesh(new Mesh(new BoxGeometry(0.42, 0.015, 0.012), mutedMat), 'ui-card')
    p1.position.set(-0.11, 0.012, 0.024)
    const p2 = tagMesh(new Mesh(new BoxGeometry(0.28, 0.015, 0.012), mutedMat), 'ui-card')
    p2.position.set(-0.18, -0.018, 0.024)
    // Primary CTA Button consuming action.primary
    uiBtnMesh = tagMesh(new Mesh(new BoxGeometry(0.22, 0.052, 0.026), accentMat), 'ui-card')
    uiBtnMesh.position.set(0.21, -0.048, 0.028)
    const btnText = tagMesh(new Mesh(new BoxGeometry(0.11, 0.012, 0.008), accentTextMat), 'ui-card')
    btnText.position.set(0.21, -0.048, 0.043)

    g.add(frame, card, h1, p1, p2, uiBtnMesh, btnText)
    meshes.push(frame, card, h1, p1, p2, uiBtnMesh, btnText)
  })

  // ---- Callout text floating above the sculpture (matches 009-type-anatomy)
  const calloutName = new Text()
  calloutName.font = FONTS.bold
  calloutName.fontSize = 0.048 / CAP_HEIGHT
  calloutName.color = PALETTE.accent
  calloutName.anchorX = 'center'
  calloutName.anchorY = 'bottom'
  calloutName.position.set(0, 1.12, 0.05)
  const calloutDef = new Text()
  calloutDef.font = FONTS.medium
  calloutDef.fontSize = 0.024 / CAP_HEIGHT
  calloutDef.color = PALETTE.ink
  calloutDef.anchorX = 'center'
  calloutDef.anchorY = 'top'
  calloutDef.maxWidth = 1.55
  calloutDef.textAlign = 'center'
  calloutDef.position.set(0, 1.095, 0.05)
  root.add(calloutName, calloutDef)

  const status = document.createElement('p')
  status.className = 'sr-only'
  status.setAttribute('aria-live', 'polite')
  stage.container.append(status)

  // ---- Full definition inspector card (same editorial craft as 009-type-anatomy)
  const card = document.createElement('aside')
  card.className = 'tk-card'
  card.setAttribute('aria-label', 'Design token part definition')
  card.dataset.open = 'false'
  const cardMeta = document.createElement('div')
  cardMeta.className = 'tk-card-meta'
  const cardCat = document.createElement('span')
  cardCat.className = 'tk-card-cat'
  const cardIdx = document.createElement('span')
  cardMeta.append(cardCat, cardIdx)
  const cardTitle = document.createElement('h2')
  cardTitle.className = 'tk-card-title'
  const cardBody = document.createElement('p')
  cardBody.className = 'tk-card-body'
  const cardSyntax = document.createElement('p')
  cardSyntax.className = 'tk-card-syntax'
  const cardActions = document.createElement('div')
  cardActions.className = 'tk-card-actions'
  const cardStep = document.createElement('div')
  cardStep.className = 'tk-card-step'
  const prevBtn = document.createElement('button')
  prevBtn.type = 'button'
  prevBtn.className = 'tk-btn'
  prevBtn.textContent = '← Prev'
  const nextBtn = document.createElement('button')
  nextBtn.type = 'button'
  nextBtn.className = 'tk-btn'
  nextBtn.textContent = 'Next →'
  const closeBtn = document.createElement('button')
  closeBtn.type = 'button'
  closeBtn.className = 'tk-btn tk-btn-close'
  closeBtn.textContent = 'Zoom out'
  cardStep.append(prevBtn, nextBtn)
  cardActions.append(cardStep, closeBtn)
  card.append(cardMeta, cardTitle, cardBody, cardSyntax, cardActions)
  if (!stage.thumbnail) stage.container.append(card)

  // ---- Bottom-left controls: Play/Pause, Theme Mode switch, Beat indicator
  let playing = true
  let clock = 0
  const extra = document.createElement('div')
  extra.className = 'uxs-extra'
  extra.style.flexWrap = 'wrap'
  extra.style.maxWidth = 'calc(100vw - 24px)'

  const playBtn = document.createElement('button')
  playBtn.type = 'button'
  playBtn.className = 'uxs-button'
  const syncPlay = () => {
    playBtn.textContent = playing ? 'Pause' : 'Play'
  }
  syncPlay()
  playBtn.addEventListener('click', () => {
    playing = !playing
    syncPlay()
  })

  const modeButtons: HTMLButtonElement[] = []
  const applyMode = (nextMode: ThemeMode, announce = true) => {
    mode = nextMode
    theme = resolveTokens(mode)
    surfaceMat.color.set(theme.surface)
    surfaceAltMat.color.set(theme.surfaceAlt)
    textMat.color.set(theme.text)
    mutedMat.color.set(theme.muted)
    accentMat.color.set(theme.accent)
    accentMat.emissive.set(theme.accent)
    accentTextMat.color.set(theme.accentText)
    borderMat.color.set(theme.border)
    conduitMat.color.set(theme.conduit)
    conduitMat.emissive.set(theme.conduit)
    prismMat.emissive.set(theme.accent)
    beadMat.emissive.set(theme.accent)
    for (const m of tierLedMats) {
      m.color.set(theme.accent)
      m.emissive.set(theme.accent)
    }
    calloutName.color = new Color(theme.accent)
    calloutName.sync()
    modeButtons.forEach((btn, i) => btn.setAttribute('aria-pressed', String(THEME_MODES[i] === mode)))
    if (zoomedPart) updateCard(zoomedPart)
    if (announce) {
      status.textContent = `Switched token mode to ${theme.label}. Surface ${theme.surface}, accent ${theme.accent}.`
      sound.click({ pitch: mode === 'light' ? 1.0 : mode === 'dark' ? 0.8 : 1.25 })
    }
  }

  for (const m of THEME_MODES) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'uxs-button tk-mode-btn'
    btn.textContent = resolveTokens(m).label
    btn.setAttribute('aria-pressed', String(m === mode))
    btn.addEventListener('click', () => applyMode(m))
    modeButtons.push(btn)
  }

  const beatChip = document.createElement('span')
  beatChip.className = 'uxs-button'
  beatChip.style.display = 'flex'
  beatChip.style.alignItems = 'center'
  beatChip.style.cursor = 'default'
  beatChip.setAttribute('aria-hidden', 'true')
  beatChip.textContent = `♩ ${BPM} · 1/4`

  extra.append(playBtn, ...modeButtons, beatChip)
  if (!stage.thumbnail) stage.container.append(extra)

  // ---- Selection & smooth zoom camera (mirrors 009-type-anatomy)
  let overview = cameraFor(camera.aspect)
  const overviewPos = new Vector3(...overview.position)
  const overviewTarget = new Vector3(overview.target[0], Math.max(overview.target[1], 0.46), overview.target[2])
  const camPos = overviewPos.clone()
  const camTarget = overviewTarget.clone()
  const desiredPos = overviewPos.clone()
  const desiredTarget = overviewTarget.clone()
  const focusBox = new Box3()
  const focusCenter = new Vector3()
  let wheelOffset = 0

  stage.onResize(() => {
    overview = cameraFor(camera.aspect)
    overviewPos.set(...overview.position)
    overviewTarget.set(overview.target[0], Math.max(overview.target[1], 0.46), overview.target[2])
  })

  let selected: PartId | null = null
  let zoomedPart: PartId | null = null
  let zoomedObject: Object3D | null = null

  const updateCard = (part: PartId | null) => {
    if (!part || stage.thumbnail) {
      card.dataset.open = 'false'
      return
    }
    const idx = PARTS.findIndex((p) => p.id === part)
    const info = PARTS[idx]
    if (!info) return
    cardCat.textContent = info.category
    cardIdx.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(PARTS.length).padStart(2, '0')}`
    cardTitle.textContent = info.name
    cardBody.textContent = info.fullDefinition
    cardSyntax.textContent = info.syntax(theme)
    card.dataset.open = 'true'
  }

  const select = (part: PartId | null, announce = true) => {
    if (part === selected) return
    selected = part
    const info = PARTS.find((p) => p.id === part)
    const isCoarse = matchMedia('(pointer: coarse)').matches
    calloutName.text = info ? info.name.toUpperCase() : isCoarse ? 'TAP A TOKEN LAYER' : 'HOVER & CLICK A TOKEN LAYER'
    calloutDef.text = info
      ? `${info.definition} ${zoomedPart === part ? 'Scroll to inspect closer.' : 'Click to zoom in.'}`
      : 'Every beat resolves primitives into live UI. Click any part to inspect.'
    calloutName.sync()
    calloutDef.sync()
    if (info && announce) {
      status.textContent = `${info.name}: ${info.fullDefinition}`
      sound.tick({ pitch: 0.85 + PARTS.indexOf(info) * 0.05 })
    }
  }

  const zoomTo = (part: PartId | null) => {
    zoomedPart = part
    const node = part ? partNodes.find((n) => n.part === part) : null
    zoomedObject = node?.group ?? null
    wheelOffset = 0
    if (part) {
      select(part, true)
      updateCard(part)
    } else {
      updateCard(null)
      if (selected) {
        const cur = selected
        selected = null
        select(cur, false)
      }
    }
  }

  prevBtn.addEventListener('click', () => zoomTo(nextPart(zoomedPart ?? selected, -1)))
  nextBtn.addEventListener('click', () => zoomTo(nextPart(zoomedPart ?? selected, 1)))
  closeBtn.addEventListener('click', () => zoomTo(null))

  // ---- Raycasting for hover & click-to-zoom
  const raycaster = new Raycaster()
  const ndc = new Vector2()
  const pickPart = (clientX: number, clientY: number): PartId | null => {
    const rect = stage.canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return null
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    raycaster.setFromCamera(ndc, camera)
    const hits = raycaster.intersectObjects(interactiveMeshes, false)
    return (hits[0]?.object.userData.part as PartId | undefined) ?? null
  }

  let downX = 0
  let downY = 0
  stage.canvas.addEventListener('pointermove', (e) => {
    const p = pickPart(e.clientX, e.clientY)
    stage.canvas.style.cursor = p ? 'pointer' : zoomedPart ? 'zoom-out' : 'default'
    if (!zoomedPart) select(p, false)
  })
  stage.canvas.addEventListener('pointerdown', (e) => {
    downX = e.clientX
    downY = e.clientY
  })
  stage.canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return
    const p = pickPart(e.clientX, e.clientY)
    if (p) {
      if (p === 'mode-switch' && zoomedPart === 'mode-switch') {
        const nextIdx = (THEME_MODES.indexOf(mode) + 1) % THEME_MODES.length
        applyMode(THEME_MODES[nextIdx])
      } else {
        zoomTo(p)
      }
    } else if (zoomedPart) {
      zoomTo(null)
    }
  })
  stage.canvas.addEventListener(
    'wheel',
    (e) => {
      if (!zoomedPart) return
      e.preventDefault()
      wheelOffset = Math.max(-0.45, Math.min(0.65, wheelOffset + e.deltaY * 0.0008))
    },
    { passive: false },
  )

  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return
    if (e.key === 'Escape' && zoomedPart) {
      e.preventDefault()
      zoomTo(null)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      zoomTo(nextPart(zoomedPart ?? selected, 1))
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      zoomTo(nextPart(zoomedPart ?? selected, -1))
    } else if (e.key.toLowerCase() === 'm') {
      e.preventDefault()
      const nextIdx = (THEME_MODES.indexOf(mode) + 1) % THEME_MODES.length
      applyMode(THEME_MODES[nextIdx])
    } else if (e.key === ' ') {
      e.preventDefault()
      playing = !playing
      syncPlay()
    }
  })

  select(null, false)
  let lastBeatLabel = -1

  // ---- Per-frame beat cascade, audio synth sync, and smooth zoom camera.
  stage.onFrame((dt, elapsed) => {
    const reduced = stage.reducedMotion
    if (playing) clock += dt

    const liveAudio = synth.sync(clock, sound.enabled && playing)
    const beat = beatStateAt(clock, BPM)

    if (beat.beatInBar !== lastBeatLabel) {
      lastBeatLabel = beat.beatInBar
      beatChip.textContent = `♩ ${BPM} · ${beat.beatInBar + 1}/4`
    }

    // Pulse each part node on its tier's beat + lift the hovered/selected part out toward the viewer.
    const liftK = reduced ? 1 : Math.min(1, dt * 10)
    for (const node of partNodes) {
      const active = node.part === selected || node.part === zoomedPart
      const tp = reduced ? 0 : beat.tierPulse[node.tier]
      const targetScale = 1 + tp * 0.065 + (active ? 0.05 : 0)
      const targetZ = active ? 0.08 : tp * 0.02
      node.group.scale.setScalar(node.group.scale.x + (targetScale - node.group.scale.x) * liftK)
      node.group.position.z += (targetZ - node.group.position.z) * liftK
      if (node.part !== 'alias-reference' && node.part !== 'cascade-pulse') {
        const targetY = node.baseY + (reduced ? 0 : tp * 0.014)
        node.group.position.y += (targetY - node.group.position.y) * liftK
      }
    }

    // Rotate the Mode Prism smoothly and kick it on Beat 2/3.
    if (!reduced) {
      modePrismMesh.rotation.y = elapsed * 0.65 + beat.tierPulse[1] * 0.35
      modePrismMesh.rotation.x = Math.sin(elapsed * 0.5) * 0.22
    }

    // Animate luminous signal beads climbing from Tier 1 -> Tier 4 across each 4-beat bar.
    const yStart = TIER_Y[0]
    const yEnd = TIER_Y[3]
    pulseBeads.forEach((b, i) => {
      const p = (beat.cascadeY + i * 0.06) % 1
      const y = yStart + (yEnd - yStart) * p
      // Narrow x smoothly as conduits taper toward the upper UI card.
      const taper = 1 - 0.38 * p
      b.mesh.position.set(b.x * taper, y, 0.015)
      const s = reduced ? 0.8 : 0.75 + beat.pulse * 0.55
      b.mesh.scale.setScalar(s)
    })

    // Light up the 4 cascade spine LEDs and reactive accent emissive glow.
    for (let i = 0; i < 4; i++) {
      const energy = reduced ? 0.25 : beat.tierPulse[i]
      tierLedMats[i].emissiveIntensity = 0.15 + energy * (1.2 + liveAudio * 0.9)
    }
    const accentGlow = reduced ? 0.2 : 0.18 + beat.pulse * 0.45 + liveAudio * 0.55
    accentMat.emissiveIntensity = accentGlow
    conduitMat.emissiveIntensity = 0.2 + beat.tierPulse[1] * 0.65 + liveAudio * 0.45
    prismMat.emissiveIntensity = 0.2 + beat.tierPulse[1] * 0.75
    uiBtnMesh.scale.setScalar(1 + (reduced ? 0 : beat.tierPulse[3] * 0.055))

    // Audio-reactive bloom intensity.
    bloomPass.strength = reduced ? 0.06 : 0.08 + beat.pulse * 0.18 + liveAudio * 0.28
    bloomPass.threshold = reduced ? 0.9 : Math.max(0.68, 0.86 - liveAudio * 0.14)

    // Smooth camera overview vs zoomed part close-up.
    if (zoomedObject) {
      focusBox.setFromObject(zoomedObject)
      focusBox.getCenter(focusCenter)
      const sz = focusBox.getSize(new Vector3())
      const radius = Math.max(0.22, sz.length() * 0.55)
      const dist = Math.max(0.65, radius * 2.1 + wheelOffset)
      desiredTarget.copy(focusCenter)
      desiredPos.set(focusCenter.x * 0.75, focusCenter.y + 0.14, focusCenter.z + dist)
    } else {
      desiredTarget.copy(overviewTarget)
      desiredPos.copy(overviewPos)
    }
    const camK = reduced ? 1 : Math.min(1, dt * 6.5)
    camPos.lerp(desiredPos, camK)
    camTarget.lerp(desiredTarget, camK)
    camera.position.copy(camPos)
    camera.lookAt(camTarget)
  })

  stage.onReset(() => {
    clock = 0
    synth.reset()
    playing = true
    syncPlay()
    applyMode('light', false)
    zoomTo(null)
    select(null, false)
  })

  if (stage.thumbnail) {
    clock = 1.15
    setTimeout(() => {
      playing = false
      stage.ready()
    }, 1000)
  } else {
    setTimeout(() => stage.ready(), 450)
  }
}
