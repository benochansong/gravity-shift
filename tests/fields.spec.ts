import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
declare global {
  interface Window {
    game: Game
  }
}

test('real bindings, zero flight, dash, camera, gravity selection, cleanup and cooldown', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?map=field')
  await page.evaluate(() => {
    const g = window.game
    g.loop.stop()
    g.reset()
    for (let i = 0; i < 72; i++) g.step()
    g.draw(1, 0.1)
  })
  const advance = (n: number) =>
    page.evaluate((n) => {
      const g = window.game
      for (let i = 0; i < n; i++) g.step()
      g.draw(1, 0.12)
    }, n)
  await page.keyboard.down('z')
  await advance(4)
  await expect(page.locator('#spatialNotice')).toContainText('8.0 m')
  await page.keyboard.up('z')
  await advance(2)
  await page.screenshot({ path: 'test-results/zero.png' })
  await expect(page.locator('#spatial')).toContainText('ZERO GRAVITY')
  await page.keyboard.press('z')
  await page.keyboard.down('Space')
  await advance(36)
  await page.keyboard.up('Space')
  expect(await page.evaluate(() => window.game.player.body.velocity.y)).toBeGreaterThan(4)
  await page.keyboard.down('ControlLeft')
  await advance(46)
  await page.keyboard.up('ControlLeft')
  expect(await page.evaluate(() => window.game.player.body.velocity.y)).toBeLessThan(-1)
  await page.keyboard.press('ShiftLeft')
  await advance(4)
  expect(await page.evaluate(() => window.game.controller.speed)).toBeGreaterThan(23)
  await page.keyboard.press('r')
  await page.keyboard.press('Alt+4')
  expect(
    await page.evaluate(() => [window.game.fields!.selected, window.game.physics.gravity.index]),
  ).toEqual([3, 0])
  await page.keyboard.press('e')
  await advance(10)
  await page.keyboard.press('2')
  await advance(2)
  expect(
    await page.evaluate(() => {
      const g = window.game
      return [g.physics.gravity.index, g.player.up.x, g.physics.gravity.accelerationAt(g.player.body).x]
    }),
  ).toEqual([1, -1, 19.62])
  await page.keyboard.press('r')
  await page.keyboard.down('b')
  await page.keyboard.press('2')
  await page.keyboard.up('b')
  await page.keyboard.press('e')
  await advance(55)
  await page.screenshot({ path: 'test-results/local.png' })
  await page.keyboard.down('e')
  await advance(50)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.keyboard.up('e')
  expect(await page.evaluate(() => window.game.fields!.fields.length)).toBe(1)
  await expect(page.locator('dialog')).toBeVisible()
  await page.keyboard.press('p')
  await page.evaluate(() => window.game.loop.stop())
  await page.keyboard.press('r')
  await page.keyboard.down('e')
  await advance(145)
  await page.keyboard.press('p')
  await page.keyboard.up('e')
  expect(
    await page.evaluate(() => [window.game.fields!.fields.length, window.game.fields!.chargeTime]),
  ).toEqual([0, 0])
  await page.selectOption('#modifier', 'KeyH')
  await page.keyboard.press('p')
  await page.evaluate(() => window.game.loop.stop())
  await page.keyboard.down('h')
  await page.keyboard.press('3')
  await page.keyboard.up('h')
  expect(await page.evaluate(() => window.game.fields!.selected)).toBe(2)
  expect(errors).toEqual([])
})

test('field lifetimes, global vs local, charge levels, active cap, overlapping casts and recovery', async ({
  page,
}) => {
  await page.goto('/?map=field&zone=D')
  const report = await page.evaluate(() => {
    const g = window.game
    g.loop.stop()
    const m = g.fields!,
      b = g.player.body,
      world = g.physics.world
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    const radii = []
    for (const n of [36, 138, 240]) {
      g.reset()
      m.action('KeyE')
      tick(n)
      m.action('EndKeyE')
      const f = m.fields[0]
      radii.push([f.radius, f.strength])
      if (!f.radial) throw Error('expected air compression')
      tick(270)
      if (g.physics.objects.some((o) => !(o.body.velocity.length() <= 45.001)))
        throw Error('invalid velocity')
      const all = [...f.targets]
      if (all.some((a, i) => all.slice(i + 1).some((b) => a.position.distanceTo(b.position) < 0.32)))
        throw Error('overlap')
    }
    g.reset()
    // Keep the player clear of the cargo pile to isolate expiration from collision impulses.
    const center = g.player.up.clone().set(0, 17, 10)
    const dir = g.player.up.clone()
    b.position.set(0, 17, 10)
    m.cast('local', center, dir)
    m.cast('zero', center, dir.clone().setScalar(0))
    m.cast('crush', center, dir.clone().setScalar(0))
    const type = () => g.physics.gravity.resolver.field(b)?.kind ?? 'world'
    tick(2)
    const order = [type()]
    tick(300)
    order.push(type())
    if (!g.controller.zero) throw Error('not in zero')
    g.shift(3)
    tick(660)
    order.push(type())
    if (g.player.up.y !== -1) throw Error('local horizon')
    tick(240)
    order.push(type())
    if (g.player.up.x !== -1) throw Error('global horizon')
    g.reset()
    center.set(0, 12, 0)
    const outside = g.physics.objects[0].body,
      inside = g.physics.objects[3].body
    outside.position.set(15, 12, 12)
    inside.position.set(0, 12, 0)
    inside.sleep()
    const field = m.cast('local', center, dir)!
    g.shift(3)
    tick(24)
    if (outside.velocity.x < 1 || inside.velocity.y < 3 || field.targets.has(outside))
      throw Error('world leaked')
    m.cast('local', center, dir)
    m.cast('local', center, dir)
    if (m.cast('local', center, dir)) throw Error('cooldown')
    tick(938)
    m.cast('local', center, dir)
    if (m.fields.length !== 3 || field.active) throw Error('eviction failed')
    tick(1202)
    if (m.fields.length || m.localPlayer || !Number.isFinite(g.view.heading.length()))
      throw Error('cleanup failed')
    return { radii, order, fixed: world.bodies.filter((o) => !o.mass).length }
  })
  console.log(report)
  expect(report.order).toEqual(['crush', 'zero', 'local', 'world'])
  expect(report.radii.map((pair) => Math.round(pair[0]))).toEqual([4, 8, 12])
})

test('pull overrides a field, release restores it and all four attacks run inside zero and local', async ({
  page,
}) => {
  await page.goto('/?map=field&zone=B')
  await page.evaluate(() => {
    const g = window.game
    g.loop.stop()
    const m = g.fields!,
      a = g.combat!.abilities
    for (const kind of ['zero', 'local'] as const) {
      g.reset()
      const dir = g.player.up.clone().set(0, kind === 'zero' ? 0 : 1, 0)
      const f = m.cast(kind, g.player.up.clone().set(0, 2, 6), dir)!
      g.step()
      const load = g.physics.objects[0]
      a.action('Pull')
      if (a.held !== load) throw Error('aim')
      for (let i = 0; i < 10; i++) g.step()
      if (f.targets.has(load.body)) throw Error('double control')
      a.action('Drop')
      g.step()
      if (!f.targets.has(load.body)) throw Error('release')
      a.action('Attack')
      a.action('Release')
      if (!a.affected) throw Error('push')
      g.reset()
      m.cast(kind, g.player.up.clone().set(0, 2, 6), dir)
      g.step()
      a.action('Pull')
      a.action('Attack')
      if (!a.cooldown.throw) throw Error('throw')
      a.action('Attack')
      for (let i = 0; i < 40; i++) g.step()
      a.action('Release')
      if (!a.cooldown.wave || !m.localPlayer) throw Error('wave')
    }
  })
})
