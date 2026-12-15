export const PERSON_HOME = { x: 0.96, z: 0.28 } as const
export const PERSON_EYE_HEIGHT = 0.165
export const WALK_SPEED = 0.95
export const SPRINT_MULT = 1.65
export const FLOOR_LIMIT = { minX: -2.4, maxX: 2.4, minZ: -1.8, maxZ: 2.2 } as const
export const PITCH_LIMIT = { min: -0.65, max: 0.85 } as const

export type MoveInput = {
  forward: boolean
  backward: boolean
  left: boolean
  right: boolean
  sprint?: boolean
}

export type FirstPersonState = {
  active: boolean
  /** 0 = orbit camera, 1 = first-person eye camera. */
  blend: number
  x: number
  z: number
  yaw: number
  pitch: number
  walkCycle: number
  moving: boolean
}

/** Yaw/pitch that looks from (x, eyeY, z) towards a target point (tx, ty, tz). */
export function lookAnglesTo(
  x: number,
  eyeY: number,
  z: number,
  tx: number,
  ty: number,
  tz: number,
): { yaw: number; pitch: number } {
  const dx = tx - x
  const dy = ty - eyeY
  const dz = tz - z
  const horiz = Math.hypot(dx, dz) || 1e-6
  // Three.js default camera looks down -Z; yaw = atan2(-dx, -dz) aligns -Z with (dx, dz).
  const yaw = Math.atan2(-dx, -dz)
  const pitch = clamp(Math.atan2(dy, horiz), PITCH_LIMIT.min, PITCH_LIMIT.max)
  return { yaw, pitch }
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

export function createFirstPersonState(): FirstPersonState {
  const aim = lookAnglesTo(PERSON_HOME.x, PERSON_EYE_HEIGHT, PERSON_HOME.z, 0, 0.34, 0)
  return {
    active: false,
    blend: 0,
    x: PERSON_HOME.x,
    z: PERSON_HOME.z,
    yaw: aim.yaw,
    pitch: aim.pitch,
    walkCycle: 0,
    moving: false,
  }
}

export function enterFirstPerson(state: FirstPersonState): void {
  const aim = lookAnglesTo(PERSON_HOME.x, PERSON_EYE_HEIGHT, PERSON_HOME.z, 0, 0.34, 0)
  state.active = true
  state.x = PERSON_HOME.x
  state.z = PERSON_HOME.z
  state.yaw = aim.yaw
  state.pitch = aim.pitch
  state.walkCycle = 0
  state.moving = false
}

export function exitFirstPerson(state: FirstPersonState): void {
  state.active = false
  state.moving = false
}

export function turnFirstPerson(state: FirstPersonState, deltaX: number, deltaY: number, sensitivity = 0.0045): void {
  state.yaw -= deltaX * sensitivity
  state.pitch = clamp(state.pitch - deltaY * sensitivity, PITCH_LIMIT.min, PITCH_LIMIT.max)
}

/**
 * Advances the first-person blend and horizontal movement on the studio floor.
 * Forward follows the camera's horizontal facing (-sin(yaw), -cos(yaw)); right is (cos(yaw), -sin(yaw)).
 */
export function stepFirstPerson(
  state: FirstPersonState,
  input: MoveInput,
  dt: number,
  reducedMotion: boolean,
): { eyeY: number; dirX: number; dirY: number; dirZ: number } {
  const targetBlend = state.active ? 1 : 0
  if (reducedMotion) {
    state.blend = targetBlend
  } else {
    const k = 1 - Math.exp(-Math.max(0, dt) * 7.5)
    state.blend += (targetBlend - state.blend) * k
    if (Math.abs(state.blend - targetBlend) < 1e-4) state.blend = targetBlend
  }

  const fwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0)
  const strafe = (input.right ? 1 : 0) - (input.left ? 1 : 0)
  const mag = Math.hypot(fwd, strafe)

  if (state.active && mag > 0) {
    const nf = fwd / mag
    const ns = strafe / mag
    const speed = WALK_SPEED * (input.sprint ? SPRINT_MULT : 1) * Math.max(0, dt)
    const fx = -Math.sin(state.yaw)
    const fz = -Math.cos(state.yaw)
    const rx = Math.cos(state.yaw)
    const rz = -Math.sin(state.yaw)
    state.x = clamp(state.x + (fx * nf + rx * ns) * speed, FLOOR_LIMIT.minX, FLOOR_LIMIT.maxX)
    state.z = clamp(state.z + (fz * nf + rz * ns) * speed, FLOOR_LIMIT.minZ, FLOOR_LIMIT.maxZ)
    state.moving = true
    state.walkCycle += Math.max(0, dt) * (input.sprint ? 12 : 8.5)
  } else {
    state.moving = false
  }

  const bob = state.active && state.moving && !reducedMotion ? Math.sin(state.walkCycle) * 0.006 : 0
  const eyeY = PERSON_EYE_HEIGHT + bob
  const cp = Math.cos(state.pitch)
  const dirX = -Math.sin(state.yaw) * cp
  const dirY = Math.sin(state.pitch)
  const dirZ = -Math.cos(state.yaw) * cp

  return { eyeY, dirX, dirY, dirZ }
}
