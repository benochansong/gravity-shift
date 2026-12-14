import { expect, test } from '@playwright/test'
import { World, Body, Sphere, Vec3 } from 'cannon-es'
import { Vector3 } from 'three'
import { GravityResolver } from '../src/fields/GravityResolver'
import { GravityField } from '../src/fields/GravityField'

test('sub-threshold drift continues in zero gravity, then sleep and damping are restored', () => {
  const world = new World({ gravity: new Vec3(0, -9.81, 0), allowSleep: true })
  const b = new Body({
    mass: 5, shape: new Sphere(0.3), linearDamping: 0.055,
    allowSleep: true, sleepSpeedLimit: 0.15, velocity: new Vec3(0.02, 0, 0),
  })
  world.addBody(b)
  const resolver = new GravityResolver()
  const f = new GravityField(1, 'zero', new Vector3(), new Vector3(), -1)
  for (let i = 0; i < 480; i++) {
    resolver.solve([b], [f], world.gravity, () => 0)
    world.step(1 / 120)
  }
  expect(b.position.x).toBeCloseTo(0.08, 6)
  expect(b.velocity.x).toBeCloseTo(0.02, 6)
  resolver.solve([b], [], world.gravity, () => 0)
  expect(b.allowSleep).toBe(true)
  expect(b.linearDamping).toBe(0.055)
  world.step(1 / 120)
  expect(b.velocity.y).toBeLessThan(0)
})
