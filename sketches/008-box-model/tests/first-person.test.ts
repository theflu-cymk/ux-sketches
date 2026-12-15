import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FLOOR_LIMIT,
  PERSON_EYE_HEIGHT,
  PERSON_HOME,
  PITCH_LIMIT,
  createFirstPersonState,
  enterFirstPerson,
  exitFirstPerson,
  stepFirstPerson,
  turnFirstPerson,
} from '../first-person.ts'

const IDLE = { forward: false, backward: false, left: false, right: false }

test('entering first person places the viewer at the silhouette facing the animation', () => {
  const fp = createFirstPersonState()
  assert.equal(fp.active, false)
  enterFirstPerson(fp)
  assert.equal(fp.active, true)
  assert.equal(fp.x, PERSON_HOME.x)
  assert.equal(fp.z, PERSON_HOME.z)
  const pose = stepFirstPerson(fp, IDLE, 0.5, false)
  // Facing inward from (+x, +z) toward (0, 0.34, 0) means dirX < 0, dirZ < 0, dirY > 0.
  assert.ok(pose.dirX < -0.5, `expected dirX < -0.5, got ${pose.dirX}`)
  assert.ok(pose.dirZ < 0, `expected dirZ < 0, got ${pose.dirZ}`)
  assert.ok(pose.dirY > 0, `expected dirY > 0, got ${pose.dirY}`)
  assert.ok(fp.blend > 0.9)
})

test('walking moves along the facing direction and stays within floor bounds', () => {
  const fp = createFirstPersonState()
  enterFirstPerson(fp)
  fp.yaw = 0 // facing -Z
  const startZ = fp.z
  stepFirstPerson(fp, { ...IDLE, forward: true }, 0.25, false)
  assert.ok(fp.z < startZ, 'forward should move along -Z when yaw=0')
  assert.equal(fp.moving, true)

  // Sprint far enough to hit the back floor limit.
  for (let i = 0; i < 40; i++) stepFirstPerson(fp, { ...IDLE, forward: true, sprint: true }, 0.2, false)
  assert.equal(fp.z, FLOOR_LIMIT.minZ)
})

test('turnFirstPerson clamps pitch and exitFirstPerson blends back to orbit', () => {
  const fp = createFirstPersonState()
  enterFirstPerson(fp)
  turnFirstPerson(fp, 0, -5000)
  assert.equal(fp.pitch, PITCH_LIMIT.max)
  turnFirstPerson(fp, 0, 5000)
  assert.equal(fp.pitch, PITCH_LIMIT.min)

  // Reduced motion snaps blend immediately and disables head-bob.
  const pose = stepFirstPerson(fp, { ...IDLE, forward: true }, 0.1, true)
  assert.equal(fp.blend, 1)
  assert.equal(pose.eyeY, PERSON_EYE_HEIGHT)

  exitFirstPerson(fp)
  stepFirstPerson(fp, IDLE, 0.1, true)
  assert.equal(fp.blend, 0)
})
