import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
declare global {
  interface Window {
    game: Game
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/?map=combat')
  await page.evaluate(() => {
    const g = window.game
    g.loop.stop()
    g.reset()
    for (let i = 0; i < 90; i++) g.step()
    g.draw(1, 0.1)
  })
})

test('mouse targeting, push, cooldown, pull, throw and pause', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.screenshot({ path: 'test-results/combat.png' })
  await page.mouse.click(720, 450)
  await page.waitForFunction(() => !!document.pointerLockElement)
  await page.mouse.click(720, 450)
  const output = await page.evaluate(() => {
    const g = window.game,
      a = g.combat!.abilities,
      objects = g.physics.objects
    const speeds = objects.slice(0, 3).map((o) => o.body.velocity.length())
    const hit = a.affected
    a.action('Attack')
    a.action('Release')
    const same = speeds[0] === objects[0].body.velocity.length()
    for (let i = 0; i < 120; i++) g.step()
    const score = a.impact.score
    g.reset()
    return { speeds, same, hit, score }
  })
  console.log(output)
  expect(output.speeds[0]).toBeGreaterThan(output.speeds[1])
  expect(output.speeds[1]).toBeGreaterThan(output.speeds[2])
  expect(output.hit).toBeGreaterThan(2)
  expect(output.same).toBe(true)
  await page.mouse.down({ button: 'right' })
  await page.evaluate(() => {
    const g = window.game
    const a = g.combat!.abilities
    if (!a.held) throw Error('failed pull')
    g.input.keys.add('KeyW')
    for (let i = 0; i < 75; i++) g.step()
    g.input.clear()
    g.shift(2)
    for (let i = 0; i < 25; i++) g.step()
    g.draw(1, 0.18)
    const d = a.held.body.position.distanceTo(g.player.body.position)
    if (d < 1.2 || d > 8) throw Error('hold distance ' + d)
  })
  await page.mouse.click(720, 450)
  expect(await page.evaluate(() => window.game.combat!.abilities.cooldown.throw)).toBe(0.8)
  await page.mouse.up({ button: 'right' })
  await page.keyboard.press('r')
  await page.mouse.down()
  await page.keyboard.press('p')
  expect(await page.evaluate(() => window.game.combat!.abilities.charging)).toBe(false)
  await page.mouse.up()
  expect(errors).toEqual([])
})

test('six orientations, aerial combos, throw mass and obstruction', async ({ page }) => {
  const outputs = await page.evaluate(() => {
    const g = window.game,
      a = g.combat!.abilities,
      props = g.physics.objects
    const b = g.player.body
    const result = []
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    for (let i = 0; i < 6; i++) {
      g.reset()
      b.position.set(0, 15, 10)
      g.shift(i)
      g.draw(1, 1)
      const camera = g.view.camera,
        dir = camera.getWorldDirection(g.physics.gravity.up.clone())
      const target = camera.position.clone().addScaledVector(dir, 10)
      const load = props[i % 2 ? 2 : 0]
      const aim = () => {
        load.body.position.set(target.x, target.y, target.z)
        load.body.velocity.setZero()
        load.body.aabbNeedsUpdate = true
        g.physics.world.broadphase.dirty = true
      }
      aim()
      a.action('Attack')
      a.action('Release')
      if (load.body.velocity.length() < 0.1 || dir.dot(load.body.velocity as any) < 0)
        throw Error('push ' + i)
      aim()
      a.action('Pull')
      if (a.held !== load) throw Error('pull ' + i)
      g.controller.jumpBuffer = 0.12
      tick(3)
      g.controller.dash(g.view, g.input.keys, g.physics.gravity.up)
      tick(3)
      a.action('Attack')
      const speed = dir.dot(load.body.velocity as any)
      if (speed < 10 || load.body.velocity.length() > 45.01 || a.held) throw Error('throw ' + i)
      aim()
      a.action('Attack')
      tick(60)
      a.action('Release')
      if (!a.cooldown.wave) throw Error('wave ' + i)
      result.push(speed)
    }
    g.combat!.select(1)
    const hidden = props[8]
    if (a.target.clear(hidden)) throw Error('obstacle')
    if (a.target.light(props[7])) throw Error('heavy')
    return result
  })
  console.log(outputs)
  expect(outputs[0]).toBeGreaterThan(outputs[1])
})

test('charge levels, 30 targets, chain provenance, challenge record and restart', async ({ page }) => {
  const result = await page.evaluate(() => {
    const g = window.game,
      c = g.combat!,
      a = c.abilities,
      impact = a.impact
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    const counts = []
    for (const n of [30, 108, 180]) {
      c.select(3)
      tick(60)
      if (impact.score) throw Error('natural points')
      a.action('Attack')
      tick(n)
      a.action('Release')
      counts.push(a.affected)
      g.draw(1, 0.02)
      tick(150)
      if (
        g.physics.objects.some(
          (o) => !Number.isFinite(o.body.position.length()) || o.body.velocity.length() > 45.01,
        )
      )
        throw Error('invalid body')
    }
    c.select(5)
    tick(60)
    const objects = g.physics.objects
    const ammo = objects.filter((o) => o.body.mass > 0 && o.body.mass < 25).slice(0, 3)
    ammo.forEach((o, i) => {
      o.body.position.set(0.83, 1.1, -12 - i * 3.1)
      o.body.wakeUp()
      o.body.aabbNeedsUpdate = true
    })
    g.physics.world.broadphase.dirty = true
    g.draw(1, 0.1)
    c.action('Pull')
    if (!a.held) throw Error('challenge aim')
    tick(32)
    c.action('Attack')
    tick(325)
    const first = impact.bestChain
    tick(95)
    const old = impact.score
    tick(90)
    if (impact.score !== old || impact.sources.size) throw Error('attribution did not expire')
    c.action('Attack')
    tick(180)
    c.action('Release')
    tick(10100)
    const score = impact.score,
      best = c.best,
      left = c.left,
      hits = impact.hits
    tick(30)
    if (impact.score !== score) throw Error('post challenge scoring')
    g.reset()
    return { counts, first, score, best, left, hits, reset: c.left }
  })
  console.log(result)
  expect(result.counts[2]).toBe(30)
  expect(result.counts[1]).toBeGreaterThan(result.counts[0])
  expect(result.first).toBeGreaterThanOrEqual(2)
  expect(result.score).toBeGreaterThan(0)
  expect(result.best).toBe(result.score)
  expect(result.left).toBe(0)
  expect(result.reset).toBe(90)
  await page.reload()
  expect(await page.evaluate(() => window.game.combat!.best)).toBe(result.best)
})

test('combat load: measure real frame time during full wave', async ({ page }) => {
  const stats = await page.evaluate(async () => {
    const g = window.game,
      c = g.combat!
    c.select(3)
    c.action('Attack')
    for (let i = 0; i < 180; i++) g.step()
    c.action('Release')
    g.loop.start()
    const start = performance.now()
    for (let i = 0; i < 180; i++) await new Promise(requestAnimationFrame)
    const ms = performance.now() - start
    const gl = g.renderer.gl.getContext(),
      ext = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      n: c.abilities.affected,
      ms,
      fps: 180000 / ms,
      gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
    }
  })
  console.log(stats)
  expect(stats.n).toBe(30)
})
