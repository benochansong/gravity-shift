import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
declare global {
  interface Window {
    game: Game
  }
}

test('A B C K · materials, durability thresholds, idempotent fracture, mass and passage', async ({
  page,
}) => {
  await page.goto('/?map=city')
  const result = await page.evaluate(() => {
    const g = game
    g.loop.stop()
    g.reset()
    const d = g.destruction!,
      w = g.physics.world
    const changed: number[] = []
    window.addEventListener('EnvironmentChanged', (e) => changed.push((e as CustomEvent).detail.id))
    const tick = (n: number) => {
      while (n-- > 0) g.step()
    }
    const nodes = g.city!.nodes.slice(0, 8)
    const limits = nodes.map((n) => n.max)
    const old = nodes.map((n) => n.fixed)
    const stages = [nodes[3].stage]
    const line = g.player.up.clone().set(0, 0, -1)
    const origin = g.player.model.position.clone()
    const before = g.physics.collisions.cameraLimit(origin, line, 18)
    for (let i = 0; i < 4; i++) {
      for (const n of nodes) {
        const hit = {
          id: 'test' + i,
          source: d.combat.impact.source('throw'),
          amount: n.max / 4,
          direction: line,
          point: n.center,
          depth: 0,
        }
        d.hit(n, hit)
        d.hit(n, hit)
      }
      stages.push(nodes[3].stage)
    }
    tick(9)
    const after = g.physics.collisions.cameraLimit(origin, line, 18)
    const gone = old.every((v) => !v.body.world && !g.physics.collisions.solids.includes(v.box))
    const fragments = [...d.debris.fragments.values()]
    const mass = nodes.every(
      (n) => Math.abs(n.mass - fragments.filter((f) => f.node === n).reduce((t, f) => t + f.mass, 0)) < 0.001,
    )
    const speed = Math.max(...fragments.map((f) => f.o.body.velocity.length()))
    const count = changed.length,
      score = d.combat.score
    const registries = fragments.every(
      (f) => w.bodies.includes(f.o.body) && g.combat!.abilities.target.objects.has(f.o.body),
    )
    g.input.keys.add('KeyW')
    tick(25)
    dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }))
    tick(152)
    const z = g.player.body.position.z
    g.reset()
    return {
      limits,
      stages,
      before,
      after,
      gone,
      mass,
      speed,
      count,
      score,
      registries,
      z,
      restored: g.physics.collisions.cameraLimit(origin, line, 18),
      objects: g.physics.objects.length,
    }
  })
  console.log(result)
  expect(result.limits.sort((a, b) => a - b)).toEqual([20, 50, 60, 100, 180, 300, 600, 1000])
  expect(result.stages).toEqual([0, 1, 2, 3, 4])
  expect(result.gone && result.mass && result.registries).toBe(true)
  expect(result.speed).toBeLessThan(12)
  expect(result.count).toBe(8)
  expect(result.before).toBeCloseTo(result.restored)
  expect(result.after).toBeGreaterThan(result.before + 3)
  expect(result.z).toBeLessThan(3)
  expect(result.objects).toBe(2)
})

test('D E F K · redundant supports, six directions, local and zero, opening a floor and ceiling', async ({
  page,
}) => {
  await page.goto('/?map=city&zone=B')
  const stats = await page.evaluate(() => {
    const g = game
    g.loop.stop()
    g.reset()
    const d = g.destruction!,
      nodes = g.city!.nodes
    const tick = (n: number) => {
      while (n-- > 0) g.step()
    }
    const breakNode = (i: number) =>
      d.hit(nodes[i], {
        id: 'break',
        amount: 1000,
        point: nodes[i].center,
        direction: g.player.up.clone().setScalar(0),
        source: d.combat.impact.source('push'),
        depth: 0,
      })
    const speeds = []
    for (let i = 0; i < 6; i++) {
      g.reset()
      g.shift(i)
      tick(12)
      if (nodes.some((n) => n.removed)) throw Error('gravity detached anchor')
      breakNode(0)
      tick(2)
      if (nodes[2].removed) throw Error('redundant support')
      breakNode(1)
      tick(10)
      const beam = [...d.debris.fragments.values()].find((f) => f.node === nodes[2])!
      speeds.push(-g.physics.gravity.up.dot(beam.o.body.velocity))
    }
    g.reset()
    const v = g.player.up.clone().set(-9, 5, 3)
    g.fields!.cast('zero', v, g.player.up)
    breakNode(8)
    breakNode(9)
    tick(30)
    const f = [...d.debris.fragments.values()].find((p) => p.node === nodes[8])!
    const zero = f.zero && g.physics.gravity.resolver.field(f.o.body)?.kind === 'zero'
    const origin = v.clone().setY(1),
      dir = v.clone().set(0, 1, 0)
    const gap = g.physics.collisions.cameraLimit(origin, dir, 10)
    g.reset()
    g.fields!.cast('local', v, dir.clone().set(1, 0, 0))
    breakNode(9)
    tick(6)
    const side = [...d.debris.fragments.values()].map(
      (f) => g.physics.gravity.resolver.effective(f.o.body, g.physics.world.gravity).x,
    )
    g.reset()
    g.player.body.position.set(-9, 1.15, 3)
    breakNode(8)
    breakNode(9)
    g.fields!.cast('local', v, dir.clone().set(1, 0, 0))
    tick(120)
    g.player.body.position.set(-9, 1.15, 3)
    g.player.body.velocity.setZero()
    g.fields!.reset()
    g.controller.reset()
    g.shift(1)
    tick(201)
    const climbed = g.player.body.position.y
    return { speeds, zero, gap, side, climbed }
  })
  console.log(stats)
  expect(Math.min(...stats.speeds)).toBeGreaterThan(0.1)
  expect(stats.zero).toBe(true)
  expect(stats.gap).toBe(10)
  expect(Math.min(...stats.side)).toBeGreaterThan(12)
  expect(stats.climbed).toBeGreaterThan(8)
})

test('M · escape with keyboard movement, checkpoints, dash, gravity reversal and retry', async ({ page }) => {
  await page.goto('/?map=city&zone=E')
  const result = await page.evaluate(() => {
    const g = game
    g.loop.stop()
    g.reset()
    const d = g.destruction!,
      a = g.combat!.abilities,
      e = d.escape
    const tick = (n: number) => {
      while (n-- > 0) g.step()
    }
    const press = (code: string) => {
      dispatchEvent(new KeyboardEvent('keydown', { code }))
      dispatchEvent(new KeyboardEvent('keyup', { code }))
    }
    const path: number[][] = []
    function sample() {
      const { x, y, z } = g.player.body.position
      path.push([e.index, x, y, z, e.time])
    }
    a.action('Attack')
    tick(165)
    a.action('Release')
    tick(50)
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
    press('Space')
    tick(20)
    press('ShiftLeft')
    for (let i = 0; i < 420 && e.index === 0; i++) g.step()
    sample()
    press('Digit2')
    for (let i = 0; i < 320 && e.index === 1; i++) g.step()
    sample()
    press('Digit1')
    for (let i = 0; i < 400 && e.index === 2; i++) g.step()
    sample()
    const done = e.done && e.index === 3,
      best = e.best,
      removed = d.combat.destroyed
    g.reset()
    const retry = [e.time, e.index, e.best, d.combat.destroyed]
    press('ShiftLeft')
    tick(48)
    return { path, done, best, retry, removed, dash: g.controller.charges }
  })
  console.log(result)
  expect(result.done).toBe(true)
  expect(result.best).toBeGreaterThan(0)
  expect(result.removed).toBeGreaterThan(1)
  expect(result.retry).toEqual([0, 0, result.best, 0])
  expect(result.dash).toBe(1)
})
