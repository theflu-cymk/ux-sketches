import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector4,
} from 'three'
import { Text } from 'troika-three-text'
import { CAP_HEIGHT, FONTS, PALETTE, createDrag, createStage, type SketchMeta } from '@ux-sketches/stage'
import '@ux-sketches/stage/stage.css'
import meta from './sketch.json' with { type: 'json' }
import { shimmerFrom, sliderValue, underlayAngle } from './op.ts'

const stage = await createStage(document.getElementById('stage')!, { meta: meta as SketchMeta, sound: true })

if (stage) {
  const { scene, sound } = stage
  const HALF = 0.95
  const TRACK_Z = -0.15
  const RADIUS = 0.6
  /** How far, in metres, the puck pushes the nearest lines away. */
  const PUSH = 0.28

  // 6 drifting gravitational bodies scattered across the canvas, warping the op-art lines inward like mass wells.
  const BODY_COUNT = 6
  type GravityBody = {
    group: Group
    baseX: number
    baseZ: number
    ampX: number
    ampZ: number
    freqX: number
    freqZ: number
    phase: number
    radius: number
    pull: number
    size: number
    x: number
    z: number
  }

  let seed = 5052026
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }

  // Spread bodies across distinct quadrants of the full canvas so they frame the slider without blocking the track.
  const ANCHORS: Array<[number, number]> = [
    [-2.05, -1.05],
    [1.95, -1.2],
    [-1.55, 0.72],
    [1.7, 0.65],
    [0.15, -1.65],
    [-2.65, -0.12],
  ]

  const darkOrbMat = new MeshStandardMaterial({ color: '#1b1a18', roughness: 0.28, metalness: 0.55 })
  const slateOrbMat = new MeshStandardMaterial({ color: '#33322f', roughness: 0.36, metalness: 0.45 })
  const accentRingMat = new MeshStandardMaterial({
    color: PALETTE.accent,
    roughness: 0.35,
    emissive: PALETTE.accent,
    emissiveIntensity: 0.45,
  })

  const bodies: GravityBody[] = ANCHORS.map(([ax, az], idx) => {
    const size = 0.075 + rand() * 0.055
    const group = new Group()
    const sphere = new Mesh(new SphereGeometry(size, 36, 24), idx % 2 === 0 ? darkOrbMat : slateOrbMat)
    sphere.castShadow = true
    sphere.position.y = size + 0.015
    group.add(sphere)

    if (idx % 2 === 0) {
      const halo = new Mesh(new TorusGeometry(size * 1.28, 0.007, 12, 40), accentRingMat)
      halo.rotation.x = Math.PI / 2
      halo.position.y = size + 0.015
      group.add(halo)
    }

    const baseX = ax + (rand() - 0.5) * 0.35
    const baseZ = az + (rand() - 0.5) * 0.28
    group.position.set(baseX, 0, baseZ)
    scene.add(group)

    return {
      group,
      baseX,
      baseZ,
      ampX: 0.38 + rand() * 0.45,
      ampZ: 0.28 + rand() * 0.35,
      freqX: 0.16 + rand() * 0.16,
      freqZ: 0.13 + rand() * 0.15,
      phase: rand() * Math.PI * 2,
      radius: 0.58 + size * 3.2,
      pull: 0.24 + size * 1.45,
      size,
      x: baseX,
      z: baseZ,
    }
  })

  const bodyUniforms = bodies.map((b) => new Vector4(b.x, b.z, b.radius, b.pull))

  // Full-canvas Op Art floor: Riley-ish wavy stripes extending to the horizon, pushed open by the slider puck
  // and bent inward by each drifting gravity body.
  const opMat = new ShaderMaterial({
    uniforms: {
      uThumb: { value: new Vector2(0, TRACK_Z) },
      uRadius: { value: RADIUS },
      uPush: { value: PUSH },
      uTime: { value: 0 },
      uShimmer: { value: 0 },
      uAngle: { value: Math.PI / 2 },
      uInk: { value: PALETTE.ink.clone() },
      uPaper: { value: PALETTE.tile.clone() },
      uBodies: { value: bodyUniforms },
      uTextBox: {
        value: new Vector4(
          stage.block.halfWidth + 0.14,
          stage.block.zNear - 0.1,
          stage.block.zFar + 0.1,
          0.16,
        ),
      },
    },
    vertexShader: /* glsl */ `
      varying vec2 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec2 uThumb;
      uniform float uRadius, uPush, uTime, uShimmer, uAngle;
      uniform vec3 uInk, uPaper;
      uniform vec4 uBodies[${BODY_COUNT}];
      uniform vec4 uTextBox;
      varying vec2 vWorld;

      void main() {
        // 1. Slider puck acts as a primary gravity well, pulling and pinching surrounding lines inward.
        vec2 d = vWorld - uThumb;
        float r = length(d);
        float thumbFalloff = exp(-r * r / (uRadius * uRadius));
        float rs = r + uPush * 1.35 * thumbFalloff;
        vec2 q = uThumb + (r > 0.0001 ? d / r * rs : vec2(0.0));

        // 2. Drifting gravity bodies also bend the surrounding stripe field inward toward each mass.
        float wellGlow = thumbFalloff * 1.15;
        for (int i = 0; i < ${BODY_COUNT}; i++) {
          vec2 bPos = uBodies[i].xy;
          float bRad = uBodies[i].z;
          float bPull = uBodies[i].w;
          vec2 bd = q - bPos;
          float br = length(bd);
          float falloff = exp(-(br * br) / (bRad * bRad));
          if (br > 0.0001) {
            q += (bd / br) * bPull * falloff;
          }
          wellGlow += falloff;
        }

        float wave = sin(q.x * 3.2 + uTime * 6.0 * uShimmer) * (0.18 + 0.5 * uShimmer);
        float v = (q.y - uThumb.y) * 16.0 + 0.5 + wave * smoothstep(0.0, uRadius, r);
        float tri = abs(fract(v) - 0.5) * 2.0;
        float w = fwidth(v) * 2.0;
        float top = smoothstep(0.5 - w, 0.5 + w, tri);

        // Under-layer stripes turned by slider position, also gently warped by gravity wells.
        vec2 dq = q - uThumb;
        float u = dot(dq, vec2(-sin(uAngle), cos(uAngle))) * 13.0;
        float tri2 = abs(fract(u) - 0.5) * 2.0;
        float w2 = fwidth(u) * 2.0;
        float under = smoothstep(0.68 - w2, 0.68 + w2, tri2);

        float ink = max(top, under);

        // Gently soften far-horizon aliasing so the lines stay crisp edge-to-edge across the canvas.
        float horizonFade = 1.0 - smoothstep(10.0, 22.0, length(vWorld));
        // Clean warm-paper plate beneath the floor colophon so the sketch title and metadata stay razor-sharp.
        float feather = uTextBox.w;
        float textBoxX = 1.0 - smoothstep(uTextBox.x - feather, uTextBox.x + feather, abs(vWorld.x));
        float textBoxZ =
          smoothstep(uTextBox.y - feather, uTextBox.y + feather, vWorld.y) *
          (1.0 - smoothstep(uTextBox.z - feather, uTextBox.z + feather, vWorld.y));
        float textPlate = textBoxX * textBoxZ;
        vec3 col = mix(uPaper, uInk, ink * horizonFade * (1.0 - textPlate * 0.98));
        col = mix(col, uInk * 0.92, clamp(wellGlow * 0.08 * (1.0 - textPlate), 0.0, 0.14));

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })

  // Large floor plane above the y=0 studio floor and below the elevated y=0.006 floor-text colophon.
  const mat = new Mesh(new PlaneGeometry(46, 46), opMat)
  mat.rotation.x = -Math.PI / 2
  mat.position.set(0, 0.002, 0)
  scene.add(mat)

  // Keep the floor-text colophon cleanly above the full-canvas op-art plane on every resize.
  const elevateFloorText = () => {
    for (const name of ['floor-print', 'floor-ink']) {
      const obj = scene.getObjectByName(name)
      if (obj) {
        obj.position.y = 0.006
        obj.renderOrder = 2
      }
    }
    opMat.uniforms.uTextBox.value.set(
      stage.block.halfWidth + 0.14,
      stage.block.zNear - 0.1,
      stage.block.zFar + 0.1,
      0.16,
    )
  }
  elevateFloorText()
  stage.onResize(() => elevateFloorText())

  // The groove and the thumb: a heavy puck you slide along it.
  const grooveMat = new MeshStandardMaterial({ color: '#2b2b2e', roughness: 0.5, metalness: 0.2 })
  const groove = new Mesh(new BoxGeometry(HALF * 2 + 0.12, 0.012, 0.05), grooveMat)
  groove.position.set(0, 0.008, TRACK_Z)
  groove.receiveShadow = true
  scene.add(groove)
  const thumb = new Group()
  const puck = new Mesh(new CylinderGeometry(0.11, 0.12, 0.07, 48), new MeshStandardMaterial({ color: '#1d1c1a', roughness: 0.35, metalness: 0.4 }))
  puck.castShadow = true
  puck.position.y = 0.045
  const ring = new Mesh(new CylinderGeometry(0.06, 0.06, 0.004, 40), new MeshStandardMaterial({ color: PALETTE.accent, emissive: PALETTE.accent, emissiveIntensity: 0.6 }))
  ring.position.y = 0.082
  thumb.add(puck, ring)
  thumb.position.set(0, 0, TRACK_Z)
  scene.add(thumb)

  // The value, on a plate in front of the groove.
  const plate = new Mesh(new BoxGeometry(0.42, 0.02, 0.12), grooveMat)
  plate.position.set(0, 0.012, 0.36)
  plate.receiveShadow = true
  scene.add(plate)
  const readout = new Text()
  readout.font = FONTS.bold
  readout.fontSize = 0.05 / CAP_HEIGHT
  readout.color = PALETTE.tile
  readout.anchorX = 'center'
  readout.anchorY = 'middle'
  readout.rotation.x = -Math.PI / 2
  readout.position.set(0, 0.023, 0.36)
  scene.add(readout)

  const status = document.createElement('p')
  status.className = 'sr-only'
  status.setAttribute('aria-live', 'polite')
  stage.container.append(status)

  let x = 0
  let target = 0
  let speed = 0
  let shown = NaN
  let lastTick = 0

  createDrag(stage, {
    targets: [puck, ring],
    plane: 'floor',
    onMove(point) {
      target = Math.max(-HALF, Math.min(HALF, point.x))
    },
    onEnd() {
      status.textContent = `Value ${sliderValue(x, HALF)}.`
    },
  })

  stage.onFrame((dt, t) => {
    const prev = x
    // The puck has a little weight: it follows the pointer closely but not instantly.
    x = stage.reducedMotion ? target : x + (target - x) * Math.min(1, dt * 18)
    speed = speed * Math.exp(-dt * 6) + (Math.abs(x - prev) / Math.max(dt, 1e-4)) * (1 - Math.exp(-dt * 6))
    thumb.position.x = x
    opMat.uniforms.uThumb.value.set(x, TRACK_Z)
    opMat.uniforms.uShimmer.value = shimmerFrom(speed, stage.reducedMotion)
    opMat.uniforms.uAngle.value = underlayAngle(x, HALF)
    opMat.uniforms.uPush.value = PUSH + (stage.reducedMotion ? 0 : Math.min(0.06, speed * 0.03))
    if (!stage.reducedMotion) opMat.uniforms.uTime.value = t

    // Update drifting gravity bodies and keep them gently clear of the slider track.
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]
      let bx = b.baseX
      let bz = b.baseZ
      if (!stage.reducedMotion) {
        bx += Math.sin(t * b.freqX + b.phase) * b.ampX
        bz += Math.cos(t * b.freqZ + b.phase * 1.37) * b.ampZ
      }

      // Gentle magnetic deflection if an orb drifts too close to the active slider puck.
      const dx = bx - x
      const dz = bz - TRACK_Z
      const dist = Math.hypot(dx, dz)
      const minClear = 0.45
      if (dist < minClear && dist > 0.001) {
        const pushOut = minClear - dist
        bx += (dx / dist) * pushOut
        bz += (dz / dist) * pushOut
      }

      b.x = bx
      b.z = bz
      b.group.position.set(bx, 0, bz)
      if (!stage.reducedMotion) {
        b.group.rotation.y = t * (0.4 + i * 0.08)
      }
      bodyUniforms[i].set(bx, bz, b.radius, b.pull)
    }

    const value = sliderValue(x, HALF)
    if (value !== shown) {
      shown = value
      readout.text = String(value).padStart(3, '0')
      readout.sync()
      if (Math.abs(value - lastTick) >= 5) {
        sound.tick({ pitch: 0.6 + value / 100 })
        lastTick = value
      }
    }
  })

  stage.onReset(() => {
    x = target = 0
    speed = 0
    status.textContent = 'Value 50.'
  })

  status.textContent = 'Value 50.'
  if (stage.thumbnail) {
    target = x = -0.32
    setTimeout(() => stage.ready(), 800)
  } else setTimeout(() => stage.ready(), 400)
}
