import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
declare global {
  interface Window {
    game: Game
  }
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw err
  })
})

test('A B C · 50 targets, angular motion, natural and manual release, cover and immunity', async ({
  page,
}) => {
  await page.goto('/?map=apocalypse')
  await page.evaluate(() => {
    game.loop.stop()
    game.reset()
  })
  await page.keyboard.press('f')
  const result = await page.evaluate(() => {
    const g = game,
      a = g.advanced!,
      h = a.hole
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    const phase = []
    let peak = 0,
      angular = 0
    for (let i = 0; i < 840; i++) {
      tick(1)
      if (h.targets.has(g.player.body) || h.targets.size > 50) throw Error('selection')
      peak = Math.max(peak, h.targets.size)
      if (h.running && phase.at(-1) !== h.phase) phase.push(h.phase)
      for (const b of h.targets) {
        const acc = g.physics.gravity.resolver.effective(b, g.physics.world.gravity)
        if (!(acc.length() <= 45.001)) throw Error('acceleration')
        const v = h.focus.clone().sub(b.position).normalize().cross(g.player.up)
        angular = Math.max(angular, v.dot(b.velocity))
      }
    }
    const natural = [h.releases, h.cooldown, a.combos.awards.join(), a.gauge.value]
    g.reset()
    a.action('KeyF')
    tick(238)
    a.action('KeyF')
    tick(2)
    const before = h.releases
    a.action('KeyF')
    tick(5)
    a.action('KeyF')
    tick(60)
    const after = h.releases
    g.reset()
    const obj = g.physics.objects[0].body
    h.focus.set(0, 2, -10)
    obj.position.set(0, 2, -16)
    const blocked = !h.accepts(obj)
    obj.position.set(0, 2, -10)
    const center = h.acceleration(obj, g.player.up.clone()).length()
    return { natural, peak, phase, angular, before, after, blocked, center }
  })
  console.log(result)
  expect(result.natural).toEqual([1, 25, 'BLACK HOLE STORM', 100])
  expect(result.peak).toBe(50)
  expect(result.phase).toEqual([0, 1, 2, 3])
  expect(result.angular).toBeGreaterThan(2)
  expect(result.before).toBe(0)
  expect(result.after).toBe(1)
  expect(result.blocked).toBe(true)
  expect(result.center).toBeLessThanOrEqual(45)
})

test('D E F G · orbital contacts, six axes, dash, launch and cancellation', async ({ page }) => {
  await page.goto('/?map=apocalypse&zone=B')
  await page.evaluate(() => {
    game.loop.stop()
    game.reset()
  })
  await page.keyboard.press('c')
  const result = await page.evaluate(() => {
    const g = game,
      a = g.advanced!,
      s = a.shield
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    const start = s.slots.size,
      mass = [...s.slots.keys()].reduce((n, b) => n + b.mass, 0)
    tick(1300)
    const stats = [g.apocalypseLab!.shots, s.blocks, s.slots.size, s.lost]
    const axes = []
    for (let i = 0; i < 6; i++) {
      g.reset()
      a.action('KeyC')
      a.action('EndKeyC')
      tick(50)
      if (i) g.shift(i)
      g.input.keys.add('KeyW')
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))
      tick(12)
      dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }))
      tick(75)
      const up = g.player.up.clone().set(0, 1, 0).applyQuaternion(s.axis)
      axes.push([
        s.slots.size,
        up.dot(g.player.up),
        g.controller.charges,
        g.player.body.position.distanceTo(g.player.spawn),
      ])
    }
    g.reset()
    a.action('KeyC')
    a.action('EndKeyC')
    tick(85)
    a.action('KeyC')
    tick(59)
    a.action('EndKeyC')
    const short = [s.active, s.cooldown, g.combat!.abilities.impact.sources.size]
    g.reset()
    a.action('KeyC')
    a.action('EndKeyC')
    tick(80)
    return { stats, axes, start, mass, short }
  })
  console.log(result)
  await page.keyboard.down('c')
  await page.evaluate(() => {
    for (let i = 0; i < 60; i++) game.step()
  })
  await page.keyboard.up('c')
  const volley = await page.evaluate(() => {
    const g = game,
      s = g.advanced!.shield,
      impact = g.combat!.abilities.impact
    const shots = [...impact.sources.values()].filter((x) => x.ability === 'shield').length
    for (let i = 0; i < 145; i++) g.step()
    return [shots, impact.hits, impact.bestChain, s.slots.size]
  })
  console.log(volley)
  expect(result.start).toBe(8)
  expect(result.mass).toBeLessThanOrEqual(350)
  expect(result.stats[1]).toBeGreaterThan(0)
  for (const [count, dot, charges, d] of result.axes) {
    expect(count).toBeGreaterThan(0)
    expect(dot).toBeGreaterThan(0.99)
    expect(charges).toBe(1)
    expect(d).toBeGreaterThan(1)
  }
  expect(result.short).toEqual([false, 18, 0])
  expect(volley[0]).toBeGreaterThan(1)
  expect(volley[2]).toBeGreaterThan(1)
  expect(volley[3]).toBe(0)
  await page.keyboard.press('r')
  await page.keyboard.press('c')
  await page.keyboard.down('c')
  await page.evaluate(() => dispatchEvent(new Event('blur')))
  await page.keyboard.up('c')
  expect(await page.evaluate(() => game.advanced!.shield.hold)).toBe(-1)
})

test('H I J K · gauge, flow handoff and restoration', async ({ page }) => {
  await page.goto('/?map=apocalypse&zone=D')
  const stats = await page.evaluate(() => {
    const g = game
    g.loop.stop()
    g.reset()
    const a = g.advanced!,
      m = g.fields!,
      c = g.combat!.abilities
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    tick(60)
    a.action('KeyU')
    a.action('KeyX')
    const idle = [a.gauge.value, a.collapse.running]
    g.view.camera.lookAt(g.physics.objects[6].model.position)
    c.action('Pull')
    const held = c.held
    a.action('KeyC')
    a.action('EndKeyC')
    const separate = held && !a.shield.has(held.body)
    a.action('KeyF')
    tick(2)
    const takeover = held && a.hole.targets.has(held.body) && !c.held && !a.shield.has(held.body)
    g.reset()
    const center = g.player.up.clone().set(0, 2, 3)
    const b = g.physics.objects[17].body
    const order = []
    const sample = () => {
      tick(1)
      order.push(g.physics.gravity.resolver.field(b)?.priority ?? 0)
    }
    sample()
    m.cast('local', center, g.player.up)
    sample()
    m.cast('zero', center, g.player.up)
    sample()
    m.cast('crush', center, g.player.up)
    sample()
    a.action('KeyF')
    sample()
    tick(620)
    const natural = a.gauge.value
    console.log('gauge', natural, 'hits', c.impact.hits)
    if (!a.gauge.full) a.gauge.fill()
    a.action('KeyX')
    sample()
    const transferred = a.collapse.inherited.size
    const phases = new Set<number>()
    for (let i = 0; i < 719; i++) {
      phases.add(a.collapse.phase)
      tick(1)
    }
    const recovery = [a.collapse.cooldown, a.gauge.value, a.gauge.uses, a.hole.releases, a.collapse.releases]
    const restored = [...m.fields].map((f) => f.kind)
    a.gauge.fill()
    a.action('KeyX')
    const denied = a.gauge.value
    tick(7200)
    a.action('KeyX')
    return {
      idle,
      separate,
      takeover,
      order,
      natural,
      transferred,
      phases: [...phases],
      recovery,
      restored,
      denied,
      uses: a.gauge.uses,
    }
  })
  console.log(stats)
  expect(stats.idle).toEqual([0, false])
  expect(stats.separate && stats.takeover).toBe(true)
  expect(stats.order).toEqual([0, 100, 200, 300, 400, 500])
  expect(stats.natural).toBeGreaterThan(0)
  expect(stats.transferred).toBeGreaterThan(1)
  expect(stats.phases).toEqual([0, 1, 2, 3, 4])
  expect(stats.recovery).toEqual([60, 0, 1, 0, 1])
  expect(stats.restored).toEqual([])
  expect(stats.denied).toBe(100)
  expect(stats.uses).toBe(2)
})
