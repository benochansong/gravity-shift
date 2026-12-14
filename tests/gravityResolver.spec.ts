import { test, expect } from '@playwright/test'
import { World, Body, Sphere, Vec3 } from 'cannon-es'
import { Vector3 } from 'three'
import { GravityResolver } from '../src/fields/GravityResolver'
import { GravityField } from '../src/fields/GravityField'
import { directions } from '../src/config/GameConfig'

test('six independent accelerations, mass, resistance and exact force difference', () => {
  const resolver = new GravityResolver()
  const world = new World({ gravity: new Vec3(0, -9.81, 0) })
  const bodies = [1, 98, 13, 53, 220, 0].map((mass, i) => {
    const body = new Body({ mass, linearDamping: 0, shape: new Sphere(0.1), position: new Vec3(i, 0, 0) })
    world.addBody(body)
    return body
  })
  const resistance = (b: Body) => [0, 0, 0.05, 0.15, 0.4, 1][bodies.indexOf(b)]
  for (const { vector } of directions) {
    const f = new GravityField(1, 'local', new Vector3(), new Vector3(...vector), -1)
    const before = bodies.map((b) => b.velocity.clone())
    resolver.solve(bodies, [f], world.gravity, resistance)
    world.step(1 / 120)
    bodies.forEach((b, i) => {
      const delta = b.velocity.vsub(before[i]).scale(120)
      const expected = new Vector3(...vector).multiplyScalar(19.62).lerp(world.gravity, resistance(b))
      if (!b.mass) expected.setScalar(0)
      expect(expected.distanceTo(delta)).toBeLessThan(1e-6)
    })
    expect(f.targets.size).toBe(5)
  }
})

test('zero preserves momentum, priority, hysteresis, target cap, removal and singularity', () => {
  const r = new GravityResolver()
  const w = new World({ gravity: new Vec3(0, -9.81, 0) })
  const b = new Body({ mass: 3, velocity: new Vec3(1, 2, 3), linearDamping: 0.1 })
  w.addBody(b)
  const center = new Vector3()
  const local = new GravityField(8, 'local', center, new Vector3(0, 1, 0), b.id)
  const newer = new GravityField(9, 'local', center, new Vector3(1, 0, 0), b.id)
  const zero = new GravityField(2, 'zero', center, new Vector3(), b.id)
  const crush = new GravityField(1, 'crush', center, new Vector3(), b.id)
  const solve = (...fields: GravityField[]) => {
    b.force.setZero()
    r.solve([b], fields, w.gravity, () => 0)
    return r.field(b)?.id
  }
  expect(solve(local, newer, zero, crush)).toBe(1)
  expect(r.effective(b, w.gravity).length()).toBe(0)
  expect(solve(local, zero, newer)).toBe(2)
  for (let i = 0; i < 120; i++) {
    solve(zero)
    w.step(1 / 120)
  }
  expect(b.velocity.almostEquals(new Vec3(1, 2, 3))).toBe(true)
  expect(b.position.almostEquals(new Vec3(1, 2, 3))).toBe(true)
  b.position.set(8.06, 0, 0)
  expect(solve(zero, local)).toBe(2)
  b.position.set(8.2, 0, 0)
  expect(solve(zero, newer, local)).toBe(9)
  expect(solve(local)).toBe(8)
  expect(solve()).toBeUndefined()
  expect(b.linearDamping).toBe(0.1)
  expect(b.force.length()).toBe(0)
  const crowd = Array.from({ length: 80 }, () => new Body({ mass: 1 }))
  r.solve(crowd, [zero], w.gravity, () => 0)
  expect(zero.targets.size).toBe(50)
  r.solve(crowd, [crush], w.gravity, () => 0)
  expect(crush.targets.size).toBe(35)
  r.solve([], [], w.gravity, () => 0)
  expect(r.field(crowd[0])).toBeUndefined()
})
