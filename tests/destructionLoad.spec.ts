import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
declare global {
  interface Window {
    game: Game
  }
}

test('N O · 250 fragment tower, quality caps, repeated restore, memory and real frame timings', async ({
  page,
}) => {
  test.setTimeout(240000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto('/?map=city&zone=D')
  const stats = await page.evaluate(async () => {
    const g = game
    g.loop.stop()
    g.reset()
    const d = g.destruction!,
      w = g.physics.world,
      quality = document.querySelector('#quality') as HTMLSelectElement
    const heap = () =>
      (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize
    const tick = (n: number) => {
      while (n-- > 0) g.step()
    }
    const destroy = () => {
      const src = d.combat.impact.source('collapse')
      d.blast(src, g.player.up.clone().set(0, 20, 0), 100, 4000)
      tick(28)
      g.draw(1, 0.1)
    }
    const resources = () => [
      w.bodies.length,
      g.physics.collisions.solids.length,
      g.physics.objects.length,
      g.combat!.abilities.target.objects.size,
      g.renderer.gl.info.memory.geometries,
      g.renderer.gl.info.memory.textures,
      d.debris.pool.created,
    ]
    const initial = resources()
    const caps = []
    for (let i = 0; i < 3; i++) {
      quality.selectedIndex = i
      destroy()
      caps.push(d.debris.fragments.size)
      g.reset()
    }
    const before = heap()
    destroy()
    const awake = [...d.debris.fragments.keys()].filter((b) => b.sleepState !== 2).length
    let steps = 0,
      ms = 0,
      peak = 0,
      speed = 0,
      frames = 0
    const step = g.step.bind(g)
    g.step = () => {
      step()
      steps++
      ms += d.milliseconds
    }
    const start = performance.now()
    g.loop.start()
    while (performance.now() - start < 3500 && frames < 360) {
      await new Promise(requestAnimationFrame)
      frames++
      peak = Math.max(peak, heap() || 0)
      for (const b of d.debris.fragments.keys()) {
        if (
          !Number.isFinite(b.position.length() + b.velocity.length()) ||
          Math.abs(b.position.x) > 30.05 ||
          Math.abs(b.position.z) > 30.05 ||
          b.position.y < -0.05 ||
          b.position.y > 54.05
        )
          throw Error('unstable debris')
        speed = Math.max(speed, b.velocity.length())
      }
    }
    const elapsed = performance.now() - start
    g.loop.stop()
    g.step = step
    g.reset()
    const warm = resources()
    for (let i = 0; i < 10; i++) {
      destroy()
      if (d.debris.fragments.size !== 250) throw Error('budget')
      g.reset()
      if (resources().join() !== warm.join()) throw Error('leak ' + resources() + ' / ' + warm)
    }
    const gl = g.renderer.gl.getContext(),
      ext = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      caps,
      awake,
      initial,
      warm,
      after: resources(),
      speed,
      frames,
      elapsed,
      fps: (frames * 1000) / elapsed,
      physics: ms / steps,
      steps,
      peak,
      before,
      heap: heap(),
      gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown',
    }
  })
  const session = await page.context().newCDPSession(page)
  await session.send('HeapProfiler.collectGarbage')
  const heapAfterGC = (await session.send('Runtime.getHeapUsage')).usedSize
  console.log({ ...stats, heapAfterGC })
  expect(stats.caps).toEqual([80, 150, 250])
  expect(stats.awake).toBe(250)
  expect(stats.speed).toBeLessThanOrEqual(45.001)
  expect(stats.initial.slice(0, 4)).toEqual(stats.after.slice(0, 4))
  expect(errors).toEqual([])
})

test('I P · destructive ultimate, records, retry, 180 s challenge', async ({ page }) => {
  test.setTimeout(300000)
  await page.goto('/?map=city&zone=F')
  const result = await page.evaluate(() => {
    const g = game
    g.loop.stop()
    g.reset()
    const d = g.destruction!,
      a = g.advanced!,
      c = g.combat!
    const tick = (n: number) => {
      while (n-- > 0) g.step()
    }
    a.gauge.fill()
    a.action('KeyX')
    tick(730)
    const ultimate = [
      d.combat.destroyed,
      d.combat.detached,
      d.debris.fragments.size,
      d.collisions,
      a.gauge.value,
    ]
    g.reset()
    c.action('Attack')
    tick(180)
    c.action('Release')
    tick(90)
    a.action('KeyF')
    tick(440)
    if (a.gauge.full) a.action('KeyX')
    tick(20889)
    const before = c.left
    tick(2)
    g.draw(1, 0.1)
    const end = [
      c.left,
      c.abilities.impact.score,
      c.best,
      Number(localStorage.getItem('gravity-shift.destruction.best')),
    ]
    const info = {
      ultimate,
      before,
      end,
      environment: d.combat.score,
      rank: d.combat.rank,
      summary: document.querySelector('#summary')!.textContent,
    }
    g.reset()
    return { ...info, retry: [c.left, c.active, d.combat.score, d.debris.fragments.size, c.best] }
  })
  console.log(result)
  expect(result.ultimate[0]).toBeGreaterThan(4)
  expect(result.ultimate[1]).toBeGreaterThan(0)
  expect(result.ultimate[2]).toBeGreaterThan(10)
  expect(result.ultimate[3]).toBeGreaterThan(0)
  expect(result.ultimate[4]).toBe(0)
  expect(result.before).toBeGreaterThan(0)
  const [time, score, best, saved] = result.end
  expect(time).toBe(0)
  expect(score).toBeGreaterThan(0)
  expect(best).toBe(score)
  expect(saved).toBe(best)
  expect(result.summary).toContain(result.rank)
  expect(result.retry).toEqual([180, false, 0, 0, best])
  await page.reload()
  expect(await page.evaluate(() => game.combat!.best)).toBe(best)
})
