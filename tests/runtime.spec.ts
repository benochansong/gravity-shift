import { test, expect } from '@playwright/test'
import { Body, Box, Vec3 } from 'cannon-es'
import { PhysicsWorld } from '../src/physics/PhysicsWorld'
import { GameLoop } from '../src/core/GameLoop'
import { config } from '../src/config/GameConfig'

test('sweep is identical to exhaustive AABB pairs for walls, debris, sleeping and removed bodies', () => {
  const world = new PhysicsWorld().world
  const bp = world.broadphase
  bp.useBoundingBoxes = true
  let state = 37
  const rnd = () => ((state = Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 310; i++) {
    const floor = i % 15 === 0
    const body = new Body({
      mass: floor ? 0 : 1,
      position: new Vec3(rnd() * 18, rnd() * 10, rnd() * 11),
      shape: new Box(new Vec3(floor ? 25 : rnd() + 0.04, 0.15 + rnd(), rnd() + 0.2)),
    })
    body.quaternion.setFromEuler(rnd(), rnd() * 3, rnd())
    if (i % 9 === 1) body.sleep()
    if (i % 11 === 1) body.collisionFilterMask = 0
    world.addBody(body)
  }
  for (let trial = 0; trial < 4; trial++) {
    if (trial === 1) for (const b of world.bodies.slice(0, 32)) world.removeBody(b)
    if (trial === 2)
      for (const b of world.bodies) {
        b.position.x = rnd() * 20
        b.aabbNeedsUpdate = true
      }
    bp.dirty = true
    const a: Body[] = [],
      b: Body[] = []
    bp.collisionPairs(world, a, b)
    const actual = a.map((x, i) => [x.id, b[i].id].sort().join('/')).sort(),
      expected: string[] = []
    world.bodies.forEach((x, i) => {
      for (const y of world.bodies.slice(i + 1))
        if (bp.needBroadphaseCollision(x, y) && x.aabb.overlaps(y.aabb))
          expected.push([x.id, y.id].sort().join('/'))
    })
    expect(actual).toEqual(expected.sort())
    expect(actual.length).toBeGreaterThan(150)
  }
})

test('fixed step bounds catch-up and preserves real time through ordinary 30, 60 and 120 Hz frames', () => {
  let steps = 0,
    draws = 0
  const loop = new GameLoop(
    () => steps++,
    (alpha) => {
      if (alpha < 0 || alpha >= 1) throw Error('interpolation')
      draws++
    },
  )
  for (const hz of [30, 60, 120]) for (let i = 0; i < hz; i++) loop.advance(1 / hz)
  expect(steps).toBe(360)
  expect(draws).toBe(210)
  expect(loop.droppedSeconds).toBe(0)
  loop.advance(0.42)
  expect(steps).toBe(364)
  expect(loop.droppedSeconds).toBeCloseTo(0.42 - 4 * config.step, 7)
  loop.advance(config.step)
  expect(steps).toBe(365)
  loop.maxFPS = 30
  loop.advance(0.05)
  expect(steps).toBe(371)
})

test('pausing from a physics callback cannot resurrect a second animation loop', async ({ page }) => {
  await page.goto('/?map=chamber')
  const runs = await page.evaluate(async () => {
    const g = window.game
    g.loop.stop()
    const { GameLoop } = await import('/src/core/GameLoop.ts')
    let steps = 0,
      draws = 0
    const loop = new GameLoop(
      () => {
        steps++
        loop.stop()
      },
      () => draws++,
    )
    const frames = async (n: number) => {
      for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame)
    }
    loop.start()
    await frames(24)
    const first = steps
    loop.start()
    loop.start()
    await frames(24)
    const second = steps
    await frames(12)
    return [first, second, steps]
  })
  expect(runs).toEqual([1, 2, 2])
})

test('repeated navigation releases the scene once and a restored tab reads fresh state', async ({ page }) => {
  await page.goto('/?map=chamber')
  await page.waitForFunction(() => !!window.game)
  const clean = await page.evaluate(() => {
    const g = window.game
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
    g.dispose()
    return g.physics.world.bodies.length
  })
  expect(clean).toBe(0)
  await page.evaluate(() => {
    window.stale = true
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  })
  await page.waitForFunction(() => !window.stale && !!window.game?.physics.world.bodies.length)
})
