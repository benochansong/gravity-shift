import { PhysicsWorld } from '../src/physics/PhysicsWorld'
import { contactPair } from '../src/combat/ImpactSystem'
import { expect, test } from '@playwright/test'
import { Box, Body, ContactMaterial, Material, Quaternion, SAPBroadphase, Vec3, World } from 'cannon-es'
import { collisionBox } from '../src/physics/CollisionBox'

test('box contact classification and normal match cannon on all 15 separating axes', () => {
  let state = 1293
  const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  const angle = () => rand() * Math.PI * 2
  const rotate = () => new Quaternion().setFromEuler(angle(), angle(), angle())
  const extent = () => new Vec3(0.05 + rand() * 3, 0.08 + rand() * 1.5, 0.04 + rand() * 2)
  const normal = new Vec3(),
    reference = new Vec3()
  let overlap = 0
  for (let j = 0; j < 48; j++) {
    const sizes = j === 0 ? [new Vec3(1, 1, 1), new Vec3(1, 1, 1)] : [extent(), extent()]
    const [a, b] = sizes.map((s) => new Box(s).convexPolyhedronRepresentation)
    const [x, y] = sizes.map((s) => collisionBox(s).convexPolyhedronRepresentation)
    for (let i = 0; i < 128; i++) {
      const pa = new Vec3(10, 1, -7)
      const pb =
        j === 0
          ? new Vec3(12 + ((i % 3) - 1) * 1e-9, 1, -7)
          : pa.vadd(new Vec3(rand() * 6 - 3, rand() * 6 - 3, rand() * 6 - 3))
      const qa = j === 0 || i % 4 === 0 ? new Quaternion() : rotate()
      const qb = j === 0 ? qa : i % 3 === 0 ? new Quaternion().setFromEuler(1e-8, 0, 0) : rotate()
      const expected = a.findSeparatingAxis(b, pa, qa, pb, qb, reference)
      const actual = x.findSeparatingAxis(i === 9 ? b : y, pa, qa, pb, qb, normal)
      if (expected !== actual || (actual && !reference.almostEquals(normal, 1e-10))) {
        throw Error(JSON.stringify({ j, i, expected, actual, reference, normal }))
      }
      if (actual) overlap++
    }
  }
  expect(overlap).toBeGreaterThan(1000)
  expect(overlap).toBeLessThan(5900)
})

test('stacking, impacts and gravity changes preserve the reference rigid-body trajectory', () => {
  function simulate(factory: (s: Vec3) => Box) {
    const world = new World({ allowSleep: true })
    world.broadphase = new SAPBroadphase(world)
    world.broadphase.useBoundingBoxes = true
    world.addBody(new Body({ mass: 0, shape: factory(new Vec3(16, 1, 16)), position: new Vec3(0, -1, 0) }))
    for (let i = 0; i < 24; i++) {
      world.addBody(
        new Body({
          mass: 2 + (i % 5),
          shape: factory(new Vec3(0.55, 0.4, 0.5)),
          position: new Vec3((i % 4) - 2, 1 + Math.floor(i / 4), 0),
          quaternion: new Quaternion().setFromEuler(0.04 * i, 0.16 * i, 0.08 * i),
        }),
      )
    }
    const result: number[] = []
    for (let i = 0; i < 240; i++) {
      world.gravity.set(i >= 120 ? 6 : 0, i < 180 ? -9.81 : 0, i >= 180 ? 8 : 0)
      world.step(1 / 120)
      if (i % 20 === 19) {
        result.push(world.contacts.length)
        for (const body of world.bodies) result.push(...body.position.toArray(), ...body.quaternion.toArray())
      }
    }
    return result
  }
  const baseline = simulate((s) => new Box(s)),
    actual = simulate(collisionBox)
  expect(actual.findIndex((n, i) => Math.abs(n - baseline[i]) > 1e-9)).toBe(-1)
})

test('pooled contacts expire after two buffer swaps and custom material pairs still work', () => {
  const world = new PhysicsWorld().world
  const one = new Material(),
    two = new Material()
  const pair = new ContactMaterial(one, two, { restitution: 0.9 })
  expect(world.getContactMaterial(one, two)).toBe(world.defaultContactMaterial)
  world.addContactMaterial(pair)
  expect(world.getContactMaterial(two, one)).toBe(pair)
  world.removeContactMaterial(pair)
  expect(world.getContactMaterial(one, two)).toBe(world.defaultContactMaterial)
  const bodies = Array.from({ length: 250 }, () => new Body())
  for (const b of bodies) world.addBody(b)
  const pairs = new Set<number>()
  for (let i = 0; i < bodies.length; i++) {
    for (let j = 0; j < i; j++) {
      const a = bodies[i],
        b = bodies[j]
      pairs.add(contactPair(a.id, b.id))
      if (contactPair(a.id, b.id) !== contactPair(b.id, a.id)) throw Error('order-dependent pair')
      if ((i + j) % 5 === 0) world.collisionMatrix.set(a, b, true)
    }
  }
  expect(pairs.size).toBe(31125)
  world.collisionMatrixTick()
  for (let i = 1; i < bodies.length; i++) {
    for (let j = 0; j < i; j++) {
      const prev = world.collisionMatrixPrevious.get(bodies[j], bodies[i])
      if (!!prev !== ((i + j) % 5 === 0)) throw Error('stale or missing contact')
    }
  }
  for (const b of bodies.slice(50)) world.removeBody(b)
  world.collisionMatrixTick()
  for (const b of bodies.slice(50)) world.addBody(b)
  expect(world.collisionMatrix.matrix.some(Boolean)).toBe(false)
  expect(world.collisionMatrixPrevious.matrix.some(Boolean)).toBe(false)
})
