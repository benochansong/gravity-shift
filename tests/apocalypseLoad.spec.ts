import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
declare global {
  interface Window {
    game: Game
  }
}
test('M N · full collapse, frame sample and repeated resets', async ({ page }) => {
  await page.goto('/?map=apocalypse&zone=C')
  await page.keyboard.press('F2')
  await page.keyboard.press('u')
  await page.keyboard.press('x')
  const sample = await page.evaluate(async () => {
    const g = game,
      a = g.advanced!,
      u = a.collapse
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    const heap = () =>
      (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize
    const gl = g.renderer.gl.getContext(),
      ext = gl.getExtension('WEBGL_debug_renderer_info')
    const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'
    const initial = g.physics.world.bodies.length
    if (!a.gauge.debug || !u.running) throw Error('debug input')
    const start = performance.now(),
      before = heap()
    let frames = 0,
      peak = 0,
      raised = 0,
      maxSpeed = 0,
      released = 0,
      peakMemory = 0
    while (u.running && performance.now() - start < 18000) {
      await new Promise(requestAnimationFrame)
      frames++
      peak = Math.max(peak, u.targets.size)
      peakMemory = Math.max(peakMemory, heap() || 0)
      if (u.phase === 1) raised = Math.max(raised, [...u.targets].filter((b) => b.position.y > 2).length)
      if (u.phase === 3)
        released = Math.max(released, g.physics.objects.filter((o) => o.body.velocity.length() > 18).length)
      for (const o of g.physics.objects) {
        const b = o.body
        maxSpeed = Math.max(maxSpeed, b.velocity.length())
        if (
          !(
            Math.abs(b.position.x) <= 28 &&
            Math.abs(b.position.z) <= 28 &&
            b.position.y >= 0 &&
            b.position.y <= 30
          )
        )
          throw Error('escaped')
      }
    }
    const ms = performance.now() - start
    g.loop.stop()
    const score = a.ultimateScore,
      charge = a.gauge.value
    const resources = () => [
      g.physics.world.bodies.length,
      g.renderer.gl.info.memory.geometries,
      g.renderer.gl.info.memory.textures,
      g.renderer.gl.info.programs?.length,
    ]
    const cycle = () => {
      g.reset()
      a.action('KeyC')
      tick(10)
      g.draw(1, 0.16)
      a.action('KeyF')
      tick(65)
      g.draw(1, 0.12)
      a.action('KeyU')
      a.action('KeyX')
      tick(219)
      g.draw(1, 0.1)
      tick(325)
      g.draw(1, 0.1)
      tick(185)
      g.reset()
    }
    cycle()
    const warm = resources()
    for (let i = 0; i < 8; i++) cycle()
    const after = resources()
    return {
      gpu,
      frames,
      ms,
      fps: (frames * 1000) / ms,
      peak,
      raised,
      released,
      score,
      charge,
      maxSpeed,
      before,
      peakMemory,
      heap: heap(),
      initial,
      warm,
      after,
      voices: g.sound.active,
      targets: u.targets.size + a.shield.slots.size + a.hole.targets.size,
    }
  })
  const session = await page.context().newCDPSession(page)
  await session.send('HeapProfiler.collectGarbage')
  const heapAfterGC = (await session.send('Runtime.getHeapUsage')).usedSize
  console.log({ ...sample, heapAfterGC })
  expect(sample.peak).toBe(80)
  expect(sample.raised).toBeGreaterThan(50)
  expect(sample.released).toBeGreaterThan(25)
  expect(sample.maxSpeed).toBeLessThanOrEqual(45.001)
  expect(sample.score).toBeGreaterThan(0)
  expect(sample.charge).toBe(0)
  expect(sample.after).toEqual(sample.warm)
  expect(sample.voices + sample.targets).toBe(0)
})
test('O · 180 s, result, retry, persisted record and debug exclusion', async ({ page }) => {
  await page.goto('/?map=apocalypse&zone=E')
  const result = await page.evaluate(() => {
    const g = game
    g.loop.stop()
    g.reset()
    const c = g.combat!,
      a = g.advanced!,
      stored = () => Number(localStorage.getItem('gravity-shift.apocalypse.best'))
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    a.action('KeyC')
    tick(420)
    a.action('KeyF')
    tick(490)
    a.action('KeyX')
    tick(20689)
    const before = c.left
    tick(2)
    g.draw(1, 0.12)
    const end = [c.left, c.abilities.impact.score, c.best, stored(), a.gauge.uses, a.shield.blocks]
    return { before, end }
  })
  console.log(result)
  expect(result.before).toBeGreaterThan(0)
  const [time, score, best, record, uses, blocks] = result.end
  expect(time).toBe(0)
  expect(best).toBe(score)
  expect(record).toBe(best)
  expect(uses).toBe(1)
  expect(blocks).toBeGreaterThan(0)
  await expect(page.locator('#summary')).toContainText(String(score))
  await page.keyboard.press('r')
  await expect(page.locator('#summary')).toBeHidden()
  const debug = await page.evaluate(() => {
    const c = game.combat!,
      a = game.advanced!
    if (c.left !== 180 || c.active || c.abilities.impact.score) throw Error('retry')
    a.gauge.fill()
    a.action('KeyX')
    c.abilities.impact.score = c.best + 1
    c.left = 0.01
    game.step()
    game.step()
    return [c.best, Number(localStorage.getItem('gravity-shift.apocalypse.best'))]
  })
  expect(debug).toEqual([best, best])
  await page.reload()
  expect(await page.evaluate(() => game.combat!.best)).toBe(best)
})
