import {
  Box3,
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Raycaster,
  Vector2,
  Vector3,
  type Object3D,
} from 'three'
import { Text } from 'troika-three-text'
import { CAP_HEIGHT, FONTS, PALETTE, cameraFor, createDrag, createStage, type SketchMeta } from '@ux-sketches/stage'
import '@ux-sketches/stage/stage.css'
import './anatomy.css'
import meta from './sketch.json' with { type: 'json' }
import { BASE_GUIDES, PARTS, moveGuide, nextPart, nudgeGuide, scalesFor, type Guides, type PartId } from './anatomy.ts'
import { C, buildSpecimen } from './glyphs.ts'

const stage = await createStage(document.getElementById('stage')!, { meta: meta as SketchMeta, sound: true })

if (stage) {
  const { scene, sound } = stage
  const ink = new MeshStandardMaterial({ color: PALETTE.ink, roughness: 0.55 })
  const hot = new MeshStandardMaterial({ color: PALETTE.accent, roughness: 0.45, emissive: PALETTE.accent, emissiveIntensity: 0.25 })
  const { word, letters, meshes, width } = buildSpecimen(ink)
  const root = new Group()
  root.add(word)
  scene.add(root)
  let guides: Guides = { ...BASE_GUIDES }

  // Guide lines across the word: baseline, x-height, cap height. Each is draggable and is a part too.
  type Guide = { key: keyof Guides; part: PartId; bar: Mesh; hits: Mesh[]; label: Text }
  const guideMat = new MeshBasicMaterial({ color: '#4a4844' })
  const guideList: Guide[] = (
    [
      ['baseline', 'baseline', 'baseline'],
      ['xHeight', 'x-height', 'x-height'],
      ['capHeight', 'cap-height', 'cap height'],
    ] as const
  ).map(([key, part, text]) => {
    const bar = new Mesh(new BoxGeometry(width + 0.3, 0.005, 0.005), guideMat.clone())
    bar.position.z = 0.04
    bar.userData.part = part
    // Grab zones only at the two ends of the line, outside the word, so pressing a letter never drags a guide.
    const hits = [-1, 1].map((side) => {
      const hit = new Mesh(new BoxGeometry(0.13, 0.06, 0.02), new MeshBasicMaterial({ visible: false }))
      hit.position.x = side * ((width + 0.3) / 2 - 0.065)
      hit.userData.guide = key
      hit.userData.part = part
      return hit
    })
    const label = new Text()
    label.text = text
    label.font = FONTS.medium
    label.fontSize = 0.022 / CAP_HEIGHT
    label.color = '#4a4844'
    label.anchorX = 'left'
    label.anchorY = 'bottom'
    label.position.set(-(width + 0.3) / 2, 0.008, 0.04)
    label.sync()
    const g = new Group()
    g.add(bar, ...hits, label)
    root.add(g)
    return { key, part, bar, hits, label }
  })

  // The callout: the part's name and concise hint above the word.
  const calloutName = new Text()
  calloutName.font = FONTS.bold
  calloutName.fontSize = 0.05 / CAP_HEIGHT
  calloutName.color = PALETTE.accent
  calloutName.anchorX = 'center'
  calloutName.anchorY = 'bottom'
  const calloutDef = new Text()
  calloutDef.font = FONTS.medium
  calloutDef.fontSize = 0.026 / CAP_HEIGHT
  calloutDef.color = PALETTE.ink
  calloutDef.anchorX = 'center'
  calloutDef.anchorY = 'top'
  calloutDef.maxWidth = width
  calloutDef.textAlign = 'center'
  root.add(calloutName, calloutDef)

  const status = document.createElement('p')
  status.className = 'sr-only'
  status.setAttribute('aria-live', 'polite')
  stage.container.append(status)

  // Full definition inspector card shown when zoomed into a part.
  const card = document.createElement('aside')
  card.className = 'ta-card'
  card.setAttribute('aria-label', 'Typography part definition')
  card.dataset.open = 'false'
  const cardMeta = document.createElement('div')
  cardMeta.className = 'ta-card-meta'
  const cardCat = document.createElement('span')
  cardCat.className = 'ta-card-cat'
  const cardIdx = document.createElement('span')
  cardMeta.append(cardCat, cardIdx)
  const cardTitle = document.createElement('h2')
  cardTitle.className = 'ta-card-title'
  const cardBody = document.createElement('p')
  cardBody.className = 'ta-card-body'
  const cardHint = document.createElement('p')
  cardHint.className = 'ta-card-hint'
  const cardActions = document.createElement('div')
  cardActions.className = 'ta-card-actions'
  const cardStep = document.createElement('div')
  cardStep.className = 'ta-card-step'
  const prevBtn = document.createElement('button')
  prevBtn.type = 'button'
  prevBtn.className = 'ta-btn'
  prevBtn.textContent = '← Prev'
  const nextBtn = document.createElement('button')
  nextBtn.type = 'button'
  nextBtn.className = 'ta-btn'
  nextBtn.textContent = 'Next →'
  const closeBtn = document.createElement('button')
  closeBtn.type = 'button'
  closeBtn.className = 'ta-btn ta-btn-close'
  closeBtn.textContent = 'Zoom out'
  cardStep.append(prevBtn, nextBtn)
  cardActions.append(cardStep, closeBtn)
  card.append(cardMeta, cardTitle, cardBody, cardHint, cardActions)
  if (!stage.thumbnail) stage.container.append(card)

  // Camera overview vs. zoomed close-up state.
  let overview = cameraFor(stage.camera.aspect)
  const overviewPos = new Vector3(...overview.position)
  const overviewTarget = new Vector3(...overview.target)
  const camPos = overviewPos.clone()
  const camTarget = overviewTarget.clone()
  const desiredPos = overviewPos.clone()
  const desiredTarget = overviewTarget.clone()
  const focusBox = new Box3()
  const focusCenter = new Vector3()
  let wheelOffset = 0

  stage.onResize(() => {
    overview = cameraFor(stage.camera.aspect)
    overviewPos.set(...overview.position)
    overviewTarget.set(...overview.target)
  })

  let selected: PartId | null = null
  let zoomedPart: PartId | null = null
  let zoomedObject: Object3D | null = null
  const lift: Record<string, number> = {}

  const findPrimaryObjectForPart = (part: PartId): Object3D | null => {
    const guide = guideList.find((g) => g.part === part)
    if (guide) return guide.bar
    return meshes.find((m) => m.userData.part === part) ?? null
  }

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
    cardHint.textContent = info.specimenHint
    card.dataset.open = 'true'
  }

  const select = (part: PartId | null, announce = true) => {
    if (part === selected) return
    selected = part
    const info = PARTS.find((p) => p.id === part)
    const isCoarse = matchMedia('(pointer: coarse)').matches
    calloutName.text = info ? info.name.toUpperCase() : isCoarse ? 'TAP A PART' : 'HOVER & CLICK A PART'
    calloutDef.text = info
      ? `${info.definition} ${zoomedPart === part ? 'Scroll to inspect closer.' : 'Click to zoom in.'}`
      : 'Every letter is built from named parts. Click any part to zoom in.'
    const guide = guideList.find((g) => g.part === part)
    if (guide && info) {
      calloutDef.text = `${info.definition} Drag ends, press ↑ ↓, or click to zoom.`
    }
    calloutName.sync()
    calloutDef.sync()
    if (info && announce) {
      status.textContent = `${info.name}: ${info.fullDefinition}`
      sound.tick({ pitch: 0.8 + PARTS.indexOf(info) * 0.06 })
    }
  }

  const zoomTo = (part: PartId | null, targetObject?: Object3D | null) => {
    zoomedPart = part
    zoomedObject = part ? (targetObject ?? findPrimaryObjectForPart(part)) : null
    wheelOffset = 0
    if (part) {
      select(part, true)
      updateCard(part)
      const info = PARTS.find((p) => p.id === part)
      if (info) {
        calloutDef.text = `${info.definition} Scroll to inspect closer.`
        calloutDef.sync()
      }
    } else {
      updateCard(null)
      if (selected) {
        const info = PARTS.find((p) => p.id === selected)
        if (info) {
          calloutDef.text = `${info.definition} Click to zoom in.`
          calloutDef.sync()
        }
      }
      sound.tick({ pitch: 0.68 })
    }
  }

  prevBtn.addEventListener('click', () => {
    const next = nextPart(zoomedPart ?? selected, -1)
    zoomTo(next)
  })
  nextBtn.addEventListener('click', () => {
    const next = nextPart(zoomedPart ?? selected, 1)
    zoomTo(next)
  })
  closeBtn.addEventListener('click', () => zoomTo(null))

  select(null)

  // Pointer: hover to highlight, click to zoom in with full definition, drag guide ends to re-proportion.
  const ray = new Raycaster()
  const ndc = new Vector2()
  const hitAt = (e: PointerEvent | MouseEvent): { part: PartId; object: Object3D } | null => {
    const r = stage.canvas.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(ndc, stage.camera)
    const hit = ray
      .intersectObjects([...meshes, ...guideList.flatMap((g) => [...g.hits, g.bar])], false)
      .find((h) => (h.object as Object3D).userData.part)
    return hit ? { part: hit.object.userData.part as PartId, object: hit.object } : null
  }

  let draggingGuide: keyof Guides | null = null
  let justDragged = false

  stage.canvas.addEventListener('pointermove', (e) => {
    if (draggingGuide || e.pointerType === 'touch') return
    const hit = hitAt(e)
    stage.canvas.style.cursor = hit ? (zoomedPart === hit.part ? 'zoom-out' : 'zoom-in') : zoomedPart ? 'zoom-out' : ''
    if (!zoomedPart && hit) {
      select(hit.part, false)
    }
  })

  stage.canvas.addEventListener('click', (e) => {
    if (justDragged) return void (justDragged = false)
    const hit = hitAt(e)
    if (!hit) {
      if (zoomedPart) zoomTo(null)
      return
    }
    if (zoomedPart === hit.part) {
      zoomTo(null)
    } else {
      zoomTo(hit.part, hit.object)
    }
  })

  // Scroll wheel lets the user nudge closer or further away from the type.
  stage.canvas.addEventListener(
    'wheel',
    (e) => {
      if (stage.thumbnail) return
      e.preventDefault()
      wheelOffset = Math.max(-0.45, Math.min(0.65, wheelOffset + Math.sign(e.deltaY) * 0.08))
    },
    { passive: false },
  )

  createDrag(stage, {
    targets: guideList.flatMap((g) => g.hits),
    plane: 'vertical',
    onStart(hit) {
      draggingGuide = hit.object.userData.guide as keyof Guides
      select(hit.object.userData.part as PartId)
    },
    onMove(point) {
      if (!draggingGuide) return
      const y = (point.y - root.position.y) / root.scale.y
      guides = moveGuide(guides, draggingGuide, y)
      justDragged = true
    },
    onEnd() {
      draggingGuide = null
      const s = scalesFor(guides, BASE_GUIDES)
      status.textContent = `Baseline ${guides.baseline.toFixed(2)} m, x-height ${(s.x * 100).toFixed(0)}%, cap height ${(s.cap * 100).toFixed(0)}%.`
    },
  })

  // Keyboard: Escape zooms out; Left/Right step parts when zoomed; Up/Down move selected guide.
  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement) return
    if (e.key === 'Escape' && zoomedPart) {
      e.preventDefault()
      zoomTo(null)
      return
    }
    if (zoomedPart && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault()
      zoomTo(nextPart(zoomedPart, e.key === 'ArrowRight' ? 1 : -1))
      return
    }
    const guide = guideList.find((g) => g.part === selected)
    if (!guide || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    guides = nudgeGuide(guides, guide.key, e.key === 'ArrowUp' ? 1 : -1)
    const s = scalesFor(guides, BASE_GUIDES)
    status.textContent = `${PARTS.find((p) => p.id === guide.part)!.name} moved. Lowercase ${(s.x * 100).toFixed(0)}%, capitals ${(s.cap * 100).toFixed(0)}%.`
    sound.tick({ pitch: 0.7 + s.x * 0.3 })
  })

  // Keyboard/toolbar buttons: step through parts (stays zoomed if already zoomed).
  const extra = document.createElement('div')
  extra.className = 'uxs-extra'
  for (const [label, dir] of [['Previous part', -1], ['Next part', 1]] as const) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'uxs-button'
    b.textContent = label
    b.addEventListener('click', () => {
      const next = nextPart(zoomedPart ?? selected, dir)
      if (zoomedPart) zoomTo(next)
      else select(next)
    })
    extra.append(b)
  }
  if (!stage.thumbnail) stage.container.append(extra)

  stage.onFrame((dt) => {
    const k = stage.reducedMotion ? 1 : Math.min(1, dt * 12)
    const camK = stage.reducedMotion ? 1 : Math.min(1, dt * 7.5)

    // Fit the word on narrow screens.
    const fit = stage.camera.aspect < 1 ? 0.82 : 1
    root.scale.setScalar(root.scale.x + (fit - root.scale.x) * k)
    root.position.y = 0
    const s = scalesFor(guides, BASE_GUIDES)
    for (const l of letters) {
      l.group.position.y = guides.baseline
      l.group.scale.y = l.kind === 'cap' ? s.cap : s.x
    }
    for (const g of guideList) {
      const y = guides[g.key]
      g.bar.parent!.position.y = y
      const on = selected === g.part
      ;(g.bar.material as MeshBasicMaterial).color.set(on ? PALETTE.accent : '#4a4844')
      g.bar.scale.y = on ? 3 : 1
    }

    // Lift the selected/zoomed part out of its letter, toward the viewer.
    for (const m of meshes) {
      const part = m.userData.part as PartId | null
      const on = part !== null && part === selected
      const key = m.uuid
      const targetLift = on ? (zoomedPart === part ? 0.095 : 0.07) : 0
      lift[key] = (lift[key] ?? 0) + (targetLift - (lift[key] ?? 0)) * k
      m.position.z = lift[key]
      if (part === 'counter') (m.material as MeshBasicMaterial).opacity = on ? 0.55 : 0
      else m.material = on ? hot : ink
    }

    // Above whatever is tallest: the cap line, or the f's ascender when the lowercase is stretched.
    const top = Math.max(guides.capHeight, guides.baseline + C * s.x)
    calloutName.position.set(0, top + 0.16, 0)
    calloutDef.position.set(0, top + 0.14, 0)

    // Smooth camera navigation: zoom right into the clicked anatomy piece or glide back to overview.
    if (zoomedPart && zoomedObject) {
      const info = PARTS.find((p) => p.id === zoomedPart)
      focusBox.setFromObject(zoomedObject)
      focusBox.getCenter(focusCenter)
      const dist = Math.max(0.42, (info?.zoomDistance ?? 0.9) + wheelOffset)
      // Slight offset on desktop so the inspected letter sits cleanly beside the definition card.
      const desktopShift = stage.camera.aspect >= 1 ? 0.14 : 0
      desiredTarget.set(focusCenter.x + desktopShift * 0.45, focusCenter.y - 0.02, focusCenter.z)
      desiredPos.set(
        focusCenter.x + desktopShift + 0.08,
        focusCenter.y + dist * 0.18,
        focusCenter.z + dist,
      )
    } else {
      desiredTarget.copy(overviewTarget)
      desiredPos.copy(overviewPos)
      if (wheelOffset !== 0) {
        const dir = desiredPos.clone().sub(desiredTarget).normalize()
        desiredPos.addScaledVector(dir, wheelOffset * 1.4)
      }
    }

    camPos.lerp(desiredPos, camK)
    camTarget.lerp(desiredTarget, camK)
    stage.camera.position.copy(camPos)
    stage.camera.lookAt(camTarget)
  })

  stage.onReset(() => {
    guides = { ...BASE_GUIDES }
    wheelOffset = 0
    zoomTo(null)
    select(null)
  })

  if (stage.thumbnail) {
    select('bowl')
    setTimeout(() => stage.ready(), 900)
  } else setTimeout(() => stage.ready(), 400)
}
