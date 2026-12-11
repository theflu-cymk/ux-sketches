import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RingGeometry,
  SRGBColorSpace,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { PALETTE, createDrag, createStage, type SketchMeta } from '@ux-sketches/stage'
import '@ux-sketches/stage/stage.css'
import meta from './sketch.json' with { type: 'json' }
import {
  bestReflowIndex,
  cardDimensions,
  packGrid,
  reflowOrder,
  rippleKick,
  type CardSpan,
  type PackedLayout,
} from './grid.ts'

const stage = await createStage(document.getElementById('stage')!, { meta: meta as SketchMeta, sound: true })

type ModuleDef = {
  id: number
  code: string
  title: string
  span: CardSpan
  kind: 'analytics' | 'feed' | 'article' | 'featured' | 'pricing' | 'team' | 'table' | 'media' | 'status'
}

// 9 varied-size web modules summing to 16 cells (exact 4×4 bento composition on load).
const MODULES: ModuleDef[] = [
  { id: 0, code: 'A', title: 'REVENUE & VELOCITY', span: { cols: 2, rows: 1 }, kind: 'analytics' },
  { id: 1, code: 'B', title: 'RELEASE STREAM', span: { cols: 1, rows: 2 }, kind: 'feed' },
  { id: 2, code: 'C', title: 'EDITORIAL FEATURE', span: { cols: 1, rows: 2 }, kind: 'article' },
  { id: 3, code: 'D', title: 'SYSTEM TELEMETRY', span: { cols: 2, rows: 2 }, kind: 'featured' },
  { id: 4, code: 'E', title: 'WORKSPACE PLAN', span: { cols: 1, rows: 1 }, kind: 'pricing' },
  { id: 5, code: 'F', title: 'TEAM ACCESS', span: { cols: 1, rows: 1 }, kind: 'team' },
  { id: 6, code: 'G', title: 'OPERATIONS LEDGER', span: { cols: 2, rows: 1 }, kind: 'table' },
  { id: 7, code: 'H', title: 'MEDIA PIPELINE', span: { cols: 1, rows: 1 }, kind: 'media' },
  { id: 8, code: 'I', title: 'CLUSTER HEALTH', span: { cols: 1, rows: 1 }, kind: 'status' },
]

function makeModuleTexture(mod: ModuleDef, cardW: number, cardD: number): CanvasTexture {
  const pxPerMeter = 1100
  const w = Math.round(cardW * pxPerMeter)
  const h = Math.round(cardD * pxPerMeter)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  const paper = '#f6f4ef'
  const ink = '#191816'
  const muted = '#6e6a62'
  const line = 'rgba(25, 24, 22, 0.14)'
  const accent = `#${PALETTE.accent.getHexString()}`
  const emerald = '#1b7a5a'
  const slate = '#151b23'

  const isFeatured = mod.kind === 'featured'
  ctx.fillStyle = isFeatured ? slate : paper
  ctx.fillRect(0, 0, w, h)

  // Outer hairline inset frame
  ctx.strokeStyle = isFeatured ? 'rgba(246, 244, 239, 0.16)' : line
  ctx.lineWidth = 2
  ctx.strokeRect(10, 10, w - 20, h - 20)

  // Top module header bar
  const headerH = 48
  ctx.fillStyle = isFeatured ? 'rgba(255,255,255,0.06)' : 'rgba(25, 24, 22, 0.045)'
  ctx.fillRect(10, 10, w - 20, headerH)
  ctx.strokeStyle = isFeatured ? 'rgba(246,244,239,0.14)' : line
  ctx.beginPath()
  ctx.moveTo(10, 10 + headerH)
  ctx.lineTo(w - 10, 10 + headerH)
  ctx.stroke()

  // Accent dot + module title + span tag
  ctx.fillStyle = isFeatured ? accent : ink
  ctx.beginPath()
  ctx.arc(30, 34, 5.5, 0, Math.PI * 2)
  ctx.fill()

  ctx.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillStyle = isFeatured ? '#f6f4ef' : ink
  ctx.fillText(mod.title, 46, 39)

  const spanBadge = `${mod.span.cols}×${mod.span.rows}`
  ctx.fillStyle = isFeatured ? accent : 'rgba(25, 24, 22, 0.09)'
  ctx.fillRect(w - 76, 20, 52, 26)
  ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillStyle = isFeatured ? '#151b23' : ink
  ctx.fillText(spanBadge, w - 62, 38)

  if (mod.kind === 'analytics') {
    // Wide 2×1 analytics dashboard: left KPI column + right bar-chart grid
    ctx.font = '700 48px ui-sans-serif, system-ui, sans-serif'
    ctx.fillStyle = ink
    ctx.fillText('$142.8K', 26, 128)

    ctx.fillStyle = 'rgba(27, 122, 90, 0.14)'
    ctx.fillRect(26, 144, 96, 30)
    ctx.font = '700 15px ui-monospace, monospace'
    ctx.fillStyle = emerald
    ctx.fillText('+14.2% QoQ', 34, 164)

    ctx.font = '500 15px ui-sans-serif, system-ui, sans-serif'
    ctx.fillStyle = muted
    ctx.fillText('18 active stations · 99.4% SLA', 26, 204)
    ctx.fillText('Peak load: Thu 14:00 UTC', 26, 228)

    // Divider
    ctx.strokeStyle = line
    ctx.beginPath()
    ctx.moveTo(290, 74)
    ctx.lineTo(290, h - 24)
    ctx.stroke()

    // Right chart zone (3D bars sit over this)
    for (let i = 0; i < 4; i++) {
      const y = 94 + i * 48
      ctx.beginPath()
      ctx.moveTo(318, y)
      ctx.lineTo(w - 28, y)
      ctx.stroke()
    }
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG']
    ctx.font = '600 13px ui-monospace, monospace'
    ctx.fillStyle = muted
    months.forEach((m, i) => ctx.fillText(m, 336 + i * 72, h - 28))
  } else if (mod.kind === 'feed') {
    // Tall 1×2 release stream
    const rows = [
      ['Design tokens v4.2', 'SHIPPED', emerald, '2m ago'],
      ['Gate turn latency fix', 'REVIEW', accent, '14m ago'],
      ['Offline wallet fallback', 'LIVE', ink, '1h ago'],
      ['Telemetry contrast pass', 'MERGED', emerald, '3h ago'],
      ['Audio impulse cache', 'QUEUED', muted, '5h ago'],
      ['Grid reflow physics v2', 'SHIPPED', emerald, '8h ago'],
    ] as const
    rows.forEach(([title, tag, tagCol, ago], i) => {
      const y = 74 + i * 94
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(20, y, w - 40, 80)
      ctx.strokeStyle = line
      ctx.strokeRect(20, y, w - 40, 80)

      ctx.fillStyle = i === 1 ? accent : '#34322f'
      ctx.beginPath()
      ctx.arc(46, y + 40, 13, 0, Math.PI * 2)
      ctx.fill()

      ctx.font = '600 16px ui-sans-serif, system-ui, sans-serif'
      ctx.fillStyle = ink
      ctx.fillText(title, 70, y + 34)
      ctx.font = '500 13px ui-monospace, monospace'
      ctx.fillStyle = muted
      ctx.fillText(ago, 70, y + 58)

      ctx.fillStyle = tagCol
      ctx.fillRect(w - 118, y + 26, 84, 26)
      ctx.fillStyle = '#ffffff'
      ctx.font = '700 11px ui-monospace, monospace'
      ctx.fillText(tag, w - 107, y + 43)
    })
  } else if (mod.kind === 'article') {
    // Tall 1×2 editorial feature card
    ctx.fillStyle = '#1c232c'
    ctx.fillRect(20, 74, w - 40, 224)
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'
    for (let i = 0; i < 6; i++) {
      ctx.beginPath()
      ctx.arc(96 + i * 44, 186, 62 - i * 6, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.fillStyle = accent
    ctx.fillRect(36, 92, 114, 26)
    ctx.fillStyle = '#ffffff'
    ctx.font = '700 12px ui-monospace, monospace'
    ctx.fillText('CASE STUDY', 48, 110)

    ctx.font = '700 26px ui-sans-serif, system-ui, sans-serif'
    ctx.fillStyle = ink
    ctx.fillText('Designing dense tools', 22, 342)
    ctx.fillText('that stay calm under', 22, 374)
    ctx.fillText('real-time load.', 22, 406)

    // Body copy blocks
    ctx.fillStyle = '#c4bfb6'
    const widths = [380, 355, 370, 310, 360, 240]
    widths.forEach((bw, i) => ctx.fillRect(22, 434 + i * 24, bw, 11))

    // Bottom CTA button
    ctx.fillStyle = ink
    ctx.fillRect(22, h - 66, 170, 38)
    ctx.fillStyle = '#ffffff'
    ctx.font = '700 14px ui-monospace, monospace'
    ctx.fillText('READ BRIEF →', 44, h - 42)
  } else if (mod.kind === 'featured') {
    // Massive 2×2 dark telemetry hero module
    ctx.font = '700 14px ui-monospace, monospace'
    ctx.fillStyle = accent
    ctx.fillText('LIVE DISPATCH · 24 ACTIVE GATES · REGION US-CENTRAL', 28, 92)

    const stats = [
      ['98.4%', 'ON-TIME RATE', emerald],
      ['41m', 'AVG TURN TIME', '#f6f4ef'],
      ['03', 'ACTIVE ALERTS', accent],
      ['1.2ms', 'MESH LATENCY', '#f6f4ef'],
    ] as const
    stats.forEach(([val, lbl, col], i) => {
      const bw = 204
      const x = 28 + i * (bw + 16)
      ctx.fillStyle = 'rgba(255,255,255,0.06)'
      ctx.fillRect(x, 112, bw, 116)
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'
      ctx.strokeRect(x, 112, bw, 116)
      ctx.font = '700 42px ui-monospace, monospace'
      ctx.fillStyle = col
      ctx.fillText(val, x + 16, 172)
      ctx.font = '600 12px ui-monospace, monospace'
      ctx.fillStyle = '#9aa7b5'
      ctx.fillText(lbl, x + 16, 206)
    })

    // Telemetry waveform graph box
    ctx.fillStyle = 'rgba(255,255,255,0.035)'
    ctx.fillRect(28, 252, w - 56, 248)
    ctx.strokeStyle = 'rgba(255,255,255,0.1)'
    ctx.strokeRect(28, 252, w - 56, 248)
    for (let i = 1; i < 4; i++) {
      ctx.beginPath()
      ctx.moveTo(28, 252 + i * 62)
      ctx.lineTo(w - 28, 252 + i * 62)
      ctx.stroke()
    }

    // Secondary emerald waveform
    ctx.strokeStyle = 'rgba(27, 122, 90, 0.85)'
    ctx.lineWidth = 3
    ctx.beginPath()
    for (let i = 0; i < 36; i++) {
      const px = 42 + i * 24
      const py = 398 + Math.cos(i * 0.45) * 32 + Math.sin(i * 0.9) * 14
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()

    // Primary accent waveform
    ctx.strokeStyle = accent
    ctx.lineWidth = 4.5
    ctx.beginPath()
    for (let i = 0; i < 36; i++) {
      const px = 42 + i * 24
      const py = 348 + Math.sin(i * 0.55) * 44 + Math.cos(i * 1.25) * 18
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()

    // Bottom status bar
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    ctx.fillRect(28, 526, w - 56, 48)
    ctx.font = '600 15px ui-monospace, monospace'
    ctx.fillStyle = '#d3dde6'
    ctx.fillText('ALL SENSORS NOMINAL · SYNC 12ms · 144 NODES ONLINE', 46, 556)
    ctx.fillStyle = emerald
    ctx.fillRect(w - 146, 538, 102, 24)
    ctx.fillStyle = '#ffffff'
    ctx.font = '700 12px ui-monospace, monospace'
    ctx.fillText('STREAMING', w - 132, 554)

    // Micro log lines below
    ctx.font = '500 13px ui-monospace, monospace'
    ctx.fillStyle = '#8b99a8'
    ctx.fillText('14:22:08  GATE D14  TURNAROUND COMPLETE (-3m)', 30, 606)
    ctx.fillText('14:22:19  GATE B07  FUELING HANDOFF VERIFIED', 30, 630)
  } else if (mod.kind === 'pricing') {
    // Compact 1×1 pricing card
    ctx.font = '700 12px ui-monospace, monospace'
    ctx.fillStyle = accent
    ctx.fillText('ENTERPRISE TIER', 22, 86)
    ctx.font = '700 42px ui-sans-serif, system-ui, sans-serif'
    ctx.fillStyle = ink
    ctx.fillText('$490', 22, 134)
    ctx.font = '500 14px ui-sans-serif, system-ui, sans-serif'
    ctx.fillStyle = muted
    ctx.fillText('/ workspace / mo', 124, 132)

    const feats = ['Real-time telemetry', 'SSO & audit logs', '99.98% uptime SLA']
    feats.forEach((f, i) => {
      const y = 166 + i * 28
      ctx.fillStyle = emerald
      ctx.fillRect(22, y - 10, 12, 12)
      ctx.font = '500 14px ui-sans-serif, system-ui, sans-serif'
      ctx.fillStyle = ink
      ctx.fillText(f, 44, y + 1)
    })
    ctx.fillStyle = accent
    ctx.fillRect(22, h - 54, w - 44, 34)
    ctx.fillStyle = '#ffffff'
    ctx.font = '700 14px ui-monospace, monospace'
    ctx.fillText('DEPLOY WORKSPACE', 136, h - 32)
  } else if (mod.kind === 'team') {
    // Compact 1×1 team access card
    const people = [
      ['Maya Lin', 'STAFF UX', true],
      ['Devon Park', 'FRONTEND', true],
      ['Elena Ruiz', 'SYSTEMS', true],
    ] as const
    people.forEach(([name, role, on], i) => {
      const y = 76 + i * 70
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(20, y, w - 40, 58)
      ctx.strokeStyle = line
      ctx.strokeRect(20, y, w - 40, 58)
      ctx.fillStyle = i === 0 ? accent : '#34322f'
      ctx.beginPath()
      ctx.arc(46, y + 29, 14, 0, Math.PI * 2)
      ctx.fill()
      ctx.font = '600 16px ui-sans-serif, system-ui, sans-serif'
      ctx.fillStyle = ink
      ctx.fillText(name, 72, y + 26)
      ctx.font = '600 11px ui-monospace, monospace'
      ctx.fillStyle = muted
      ctx.fillText(role, 72, y + 44)
      ctx.fillStyle = on ? emerald : '#b8b3aa'
      ctx.fillRect(w - 84, y + 18, 48, 22)
    })
  } else if (mod.kind === 'table') {
    // Wide 2×1 operations ledger
    const cols = ['STATION', 'FLIGHTS', 'TURN AVG', 'CREW UTIL', 'GATE LOAD', 'STATE']
    const colX = [26, 170, 300, 445, 595, 755]
    ctx.font = '700 13px ui-monospace, monospace'
    ctx.fillStyle = muted
    cols.forEach((c, i) => ctx.fillText(c, colX[i], 88))
    ctx.strokeStyle = ink
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(24, 100)
    ctx.lineTo(w - 24, 100)
    ctx.stroke()

    const data = [
      ['DFW-A', '142', '42 min', '94%', '88%', 'NOMINAL'],
      ['ORD-B', '118', '45 min', '89%', '92%', 'WATCH'],
      ['CLT-C', '96', '39 min', '91%', '79%', 'NOMINAL'],
      ['MIA-D', '84', '47 min', '82%', '95%', 'DE-ICE'],
    ] as const
    data.forEach((row, r) => {
      const y = 108 + r * 46
      if (r % 2 === 1) {
        ctx.fillStyle = 'rgba(25,24,22,0.04)'
        ctx.fillRect(22, y, w - 44, 42)
      }
      ctx.font = '600 15px ui-monospace, monospace'
      ctx.fillStyle = ink
      row.slice(0, 5).forEach((val, ci) => ctx.fillText(val, colX[ci], y + 27))
      ctx.fillStyle = row[5] === 'NOMINAL' ? emerald : accent
      ctx.fillText(row[5], colX[5], y + 27)
    })
  } else if (mod.kind === 'media') {
    // Compact 1×1 media pipeline
    ctx.fillStyle = '#141920'
    ctx.fillRect(20, 74, w - 40, 140)
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.arc(w / 2, 144, 28, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.moveTo(w / 2 - 7, 130)
    ctx.lineTo(w / 2 - 7, 158)
    ctx.lineTo(w / 2 + 15, 144)
    ctx.closePath()
    ctx.fill()

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(20, 228, w - 40, 58)
    ctx.strokeStyle = line
    ctx.strokeRect(20, 228, w - 40, 58)
    ctx.fillStyle = 'rgba(25,24,22,0.14)'
    ctx.fillRect(36, 254, w - 72, 10)
    ctx.fillStyle = accent
    ctx.fillRect(36, 254, (w - 72) * 0.56, 10)
  } else {
    // Compact 1×1 cluster health
    const alerts = [
      ['API GATEWAY', '99.9%', emerald, 0.96],
      ['WORKER QUEUE', '84%', accent, 0.84],
      ['SEARCH INDEX', '62%', ink, 0.62],
    ] as const
    alerts.forEach(([name, stat, col, pct], i) => {
      const y = 74 + i * 72
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(20, y, w - 40, 60)
      ctx.strokeStyle = line
      ctx.strokeRect(20, y, w - 40, 60)
      ctx.fillStyle = col
      ctx.beginPath()
      ctx.arc(40, y + 22, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.font = '700 14px ui-monospace, monospace'
      ctx.fillStyle = ink
      ctx.fillText(name, 54, y + 27)
      ctx.fillStyle = col
      ctx.fillText(stat, w - 88, y + 27)
      ctx.fillStyle = 'rgba(25,24,22,0.1)'
      ctx.fillRect(36, y + 40, w - 72, 10)
      ctx.fillStyle = col
      ctx.fillRect(36, y + 40, (w - 72) * pct, 10)
    })
  }

  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

if (stage) {
  const { scene, sound } = stage
  const COLS = 4
  const COUNT = MODULES.length
  const CELL_W = 0.44
  const CELL_D = 0.32
  const GAP = 0.04
  const CARD_H = 0.036
  const WATER_Y = 0.14
  const CENTER_Z = -0.26
  const TANK = { w: 2.0, d: 1.72 }
  const shadow = <T extends Mesh>(m: T) => ((m.castShadow = true), (m.receiveShadow = true), m)

  const spans = new Map<number, CardSpan>(MODULES.map((m) => [m.id, m.span]))

  // The tank: a crisp dark rim around a generous pool of still water.
  const rimMat = new MeshStandardMaterial({ color: '#242529', roughness: 0.46, metalness: 0.25 })
  const rim = (w: number, d: number, x: number, z: number) => {
    const m = shadow(new Mesh(new BoxGeometry(w, WATER_Y + 0.045, d), rimMat))
    m.position.set(x, (WATER_Y + 0.045) / 2, CENTER_Z + z)
    scene.add(m)
  }
  rim(TANK.w + 0.09, 0.045, 0, -TANK.d / 2 - 0.0225)
  rim(TANK.w + 0.09, 0.045, 0, TANK.d / 2 + 0.0225)
  rim(0.045, TANK.d, -TANK.w / 2 - 0.0225, 0)
  rim(0.045, TANK.d, TANK.w / 2 + 0.0225, 0)

  const water = new Mesh(
    new PlaneGeometry(TANK.w, TANK.d),
    new MeshStandardMaterial({ color: '#212b34', roughness: 0.07, metalness: 0.34, transparent: true, opacity: 0.94 }),
  )
  water.rotation.x = -Math.PI / 2
  water.position.set(0, WATER_Y, CENTER_Z)
  water.receiveShadow = true
  scene.add(water)

  const lightBodyMat = new MeshStandardMaterial({ color: '#e9e5dc', roughness: 0.48 })
  const darkBodyMat = new MeshStandardMaterial({ color: '#151b23', roughness: 0.42, metalness: 0.2 })
  const accentMat = new MeshStandardMaterial({ color: PALETTE.accent, roughness: 0.45, emissive: PALETTE.accent, emissiveIntensity: 0.18 })
  const emeraldMat = new MeshStandardMaterial({ color: '#1b7a5a', roughness: 0.5 })
  const darkReliefMat = new MeshStandardMaterial({ color: '#2a2b30', roughness: 0.45 })

  let order = MODULES.map((m) => m.id)
  let preview = order
  let packed: PackedLayout = packGrid(order, spans, COLS, CELL_W, CELL_D, GAP)

  type Card = {
    id: number
    group: Group
    w: number
    d: number
    area: number
    x: number
    z: number
    vx: number
    vz: number
    phase: number
    kick: number
    lift: number
  }

  const cards: Card[] = MODULES.map((mod) => {
    const { w, d } = cardDimensions(mod.span, CELL_W, CELL_D, GAP)
    const group = new Group()
    const isFeatured = mod.kind === 'featured'
    const slab = shadow(new Mesh(new RoundedBoxGeometry(w, CARD_H, d, 3, 0.014), isFeatured ? darkBodyMat : lightBodyMat))
    group.add(slab)

    // Span-matched high-DPI UI faceplate on the top surface of the card
    const tex = makeModuleTexture(mod, w, d)
    const face = new Mesh(
      new PlaneGeometry(w - 0.014, d - 0.014),
      new MeshStandardMaterial({ map: tex, roughness: 0.58, metalness: 0.04 }),
    )
    face.rotation.x = -Math.PI / 2
    face.position.y = CARD_H / 2 + 0.0008
    face.receiveShadow = true
    group.add(face)

    // Physical 3D sub-components scaled to each card's span
    const topY = CARD_H / 2 + 0.001
    if (mod.kind === 'analytics') {
      // 8 raised 3D bar-chart columns on the right half of the wide 2×1 card
      const heights = [0.018, 0.032, 0.024, 0.044, 0.031, 0.052, 0.038, 0.046]
      heights.forEach((bh, i) => {
        const bar = shadow(new Mesh(new BoxGeometry(0.032, bh, 0.032), i === 5 ? accentMat : darkReliefMat))
        bar.position.set(-0.08 + i * 0.065, topY + bh / 2, 0.028)
        group.add(bar)
      })
    } else if (mod.kind === 'featured') {
      // Massive 2×2 dark telemetry hero: accent top bar + 4 glowing KPI bars
      const bezel = new Mesh(new BoxGeometry(w - 0.03, 0.005, 0.012), accentMat)
      bezel.position.set(0, topY + 0.0025, -d / 2 + 0.016)
      group.add(bezel)
      for (let i = 0; i < 4; i++) {
        const chip = shadow(new Mesh(new BoxGeometry(0.145, 0.012, 0.016), i === 2 ? accentMat : emeraldMat))
        chip.position.set(-0.295 + i * 0.197, topY + 0.006, -0.105)
        group.add(chip)
      }
    } else if (mod.kind === 'pricing') {
      const cta = shadow(new Mesh(new RoundedBoxGeometry(w - 0.05, 0.012, 0.03, 2, 0.004), accentMat))
      cta.position.set(0, topY + 0.006, d / 2 - 0.034)
      group.add(cta)
    } else if (mod.kind === 'media') {
      const playKnob = shadow(new Mesh(new CylinderGeometry(0.024, 0.026, 0.013, 24), accentMat))
      playKnob.position.set(0, topY + 0.0065, -0.006)
      group.add(playKnob)
      const scrubKnob = shadow(new Mesh(new CylinderGeometry(0.011, 0.011, 0.011, 18), accentMat))
      scrubKnob.position.set(0.02, topY + 0.0055, d / 2 - 0.044)
      group.add(scrubKnob)
    } else if (mod.kind === 'team') {
      for (let i = 0; i < 3; i++) {
        const knob = shadow(new Mesh(new CylinderGeometry(0.01, 0.01, 0.01, 18), emeraldMat))
        knob.position.set(w / 2 - 0.054, topY + 0.005, -0.04 + i * 0.064)
        group.add(knob)
      }
    } else if (mod.kind === 'status') {
      const mats = [emeraldMat, accentMat, darkReliefMat]
      mats.forEach((m, i) => {
        const pill = shadow(new Mesh(new BoxGeometry(0.018, 0.009, 0.018), m))
        pill.position.set(-w / 2 + 0.038, topY + 0.0045, -0.054 + i * 0.065)
        group.add(pill)
      })
    }

    group.userData.card = mod.id
    scene.add(group)
    const slot = packed.placements.get(mod.id)!
    return {
      id: mod.id,
      group,
      w,
      d,
      area: mod.span.cols * mod.span.rows,
      x: slot.x,
      z: slot.z + CENTER_Z,
      vx: 0,
      vz: 0,
      phase: mod.id * 1.37,
      kick: 0,
      lift: 0,
    }
  })

  // Subtle ripple rings contained inside the water tank when a module lands.
  const rings: Array<{ mesh: Mesh; age: number; maxScale: number }> = []
  const ripple = (x: number, z: number, area: number) => {
    if (stage.reducedMotion) return
    const mesh = new Mesh(new RingGeometry(0.055, 0.066, 48), new MeshBasicMaterial({ color: '#c9d3da', transparent: true, opacity: 0.58 }))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, WATER_Y + 0.001, z)
    scene.add(mesh)
    const maxScale = 3.8 + area * 0.65
    rings.push({ mesh, age: 0, maxScale })
  }

  const status = document.createElement('p')
  status.className = 'sr-only'
  status.setAttribute('aria-live', 'polite')
  stage.container.append(status)

  let dragged: Card | null = null
  let pointer = { x: 0, z: 0 }
  let grabOffset = { x: 0, z: 0 }
  let lastPreviewIndex = -1

  const clampToTank = (x: number, z: number, cw: number, cd: number) => ({
    x: Math.max(-TANK.w / 2 + cw / 2 + 0.02, Math.min(TANK.w / 2 - cw / 2 - 0.02, x)),
    z: Math.max(CENTER_Z - TANK.d / 2 + cd / 2 + 0.02, Math.min(CENTER_Z + TANK.d / 2 - cd / 2 - 0.02, z)),
  })

  createDrag(stage, {
    targets: cards.map((c) => c.group),
    plane: 'floor',
    onStart(hit) {
      let o: typeof hit.object | null = hit.object
      while (o && o.userData.card === undefined) o = o.parent
      if (!o) return
      dragged = cards[o.userData.card as number]
      grabOffset = { x: dragged.x - hit.point.x, z: dragged.z - hit.point.z }
      pointer = { x: dragged.x, z: dragged.z }
      lastPreviewIndex = order.indexOf(dragged.id)
      sound.click({ pitch: 1.35 - dragged.area * 0.08 })
    },
    onMove(point) {
      if (!dragged) return
      pointer = clampToTank(point.x + grabOffset.x, point.z + grabOffset.z, dragged.w, dragged.d)
      // Live variable-span reflow: find the insertion index that places the dragged card's
      // actual cols×rows footprint closest to the pointer, repacking all other modules around it.
      const index = bestReflowIndex(
        order,
        dragged.id,
        pointer.x,
        pointer.z - CENTER_Z,
        spans,
        COLS,
        CELL_W,
        CELL_D,
        GAP,
        lastPreviewIndex,
      )
      if (index !== lastPreviewIndex) {
        lastPreviewIndex = index
        preview = reflowOrder(order, dragged.id, index)
        packed = packGrid(preview, spans, COLS, CELL_W, CELL_D, GAP)
        sound.tick({ pitch: 0.78 })
      }
    },
    onEnd() {
      if (!dragged) return
      order = preview
      const card = dragged
      dragged = null
      const mod = MODULES[card.id]
      const position = order.indexOf(card.id) + 1
      status.textContent = `Module ${mod.code} (${mod.title}, ${mod.span.cols}×${mod.span.rows}) moved to slot ${position} of ${COUNT}.`
      setTimeout(() => land(card), stage.reducedMotion ? 0 : 160)
    },
  })

  function land(card: Card) {
    // Larger cards land with a deeper thunk and stronger splash wave.
    const weight = 0.75 + card.area * 0.22
    sound.thunk({ gain: Math.min(0.6, 0.32 * weight), pitch: Math.max(0.95, 1.55 - card.area * 0.14) })
    ripple(card.x, card.z, card.area)
    for (const other of cards) {
      if (other === card) continue
      other.kick += rippleKick(Math.hypot(other.x - card.x, other.z - card.z) * 0.72) * weight
    }
  }

  stage.onFrame((dt, t) => {
    const reduced = stage.reducedMotion
    const k = reduced ? 160 : 16
    const c = reduced ? 2 * Math.sqrt(160) : 4.2
    for (const card of cards) {
      const isDragged = card === dragged
      card.lift += ((isDragged ? 0.24 : 0) - card.lift) * Math.min(1, dt * (reduced ? 30 : 10))
      if (isDragged) {
        card.vx = (pointer.x - card.x) / Math.max(dt, 1e-4)
        card.vz = (pointer.z - card.z) / Math.max(dt, 1e-4)
        card.x = pointer.x
        card.z = pointer.z
      } else {
        const slot = packed.placements.get(card.id)!
        const tx = slot.x
        const tz = slot.z + CENTER_Z
        // Heavier (larger-span) modules drift with slightly more inertia on the water.
        const mass = 0.85 + card.area * 0.14
        card.vx += ((k * (tx - card.x) - c * card.vx) / mass) * dt
        card.vz += ((k * (tz - card.z) - c * card.vz) / mass) * dt
        card.x += card.vx * dt
        card.z += card.vz * dt
      }
      card.kick *= Math.exp(-dt * 2.2)
      const bob = reduced ? 0 : Math.sin(t * 1.45 + card.phase) * 0.0055 + Math.sin(t * 8.2 + card.phase) * card.kick
      card.group.position.set(card.x, WATER_Y + CARD_H * 0.25 + bob + card.lift, card.z)
      const tilt = reduced ? 0 : 0.022
      card.group.rotation.set(
        Math.max(-0.24, Math.min(0.24, card.vz * tilt)) + (reduced ? 0 : Math.sin(t * 1.15 + card.phase) * 0.015),
        0,
        Math.max(-0.24, Math.min(0.24, -card.vx * tilt)),
      )
    }
    for (const r of [...rings]) {
      r.age += dt
      const s = 1 + r.age * r.maxScale
      r.mesh.scale.set(s, s, s)
      ;(r.mesh.material as MeshBasicMaterial).opacity = Math.max(0, 0.58 - r.age * 0.58)
      if (r.age > 1) {
        r.mesh.removeFromParent()
        r.mesh.geometry.dispose()
        rings.splice(rings.indexOf(r), 1)
      }
    }
  })

  stage.onReset(() => {
    order = MODULES.map((m) => m.id)
    preview = order
    packed = packGrid(order, spans, COLS, CELL_W, CELL_D, GAP)
    dragged = null
    for (const card of cards) {
      const slot = packed.placements.get(card.id)!
      Object.assign(card, { x: slot.x, z: slot.z + CENTER_Z, vx: 0, vz: 0, kick: 0, lift: 0 })
    }
    status.textContent = 'Modules back in their original bento layout.'
  })

  if (stage.thumbnail) {
    // Mid-reflow: 2×2 dark telemetry hero lifted toward the top-right, smaller modules parting around it.
    const hero = cards[3]
    dragged = hero
    pointer = { x: 0.42, z: CENTER_Z - 0.36 }
    preview = reflowOrder(order, hero.id, 1)
    packed = packGrid(preview, spans, COLS, CELL_W, CELL_D, GAP)
    setTimeout(() => stage.ready(), 900)
  } else setTimeout(() => stage.ready(), 400)
}
