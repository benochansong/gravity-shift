import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
import type { Kind } from '../src/enemies/EnemyConfig'
declare global {
  interface Window {
    game: Game
  }
}
test('R S · 30 live enemies alongside rubble, real frame cost and ten restores', async ({ page }) => {
  test.setTimeout(240000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?map=warzone&zone=D')
  const stats = await page.evaluate(async () => {
    const g = window.game,
      m = g.enemies!,
      a = g.combat!.abilities,
      f = g.fields!,
      d = g.destruction!,
      b = g.player.body,
      vec = (x: number, y: number, z: number) => m.player.clone().set(x, y, z),
      tick = (n: number) => {
        while (n-- > 0) g.step()
      },
      reset = () => {
        g.reset()
        m.clear()
        m.god = true
      },
      spawn = (k: Kind, x = 0, y = 1, z = 4) => m.factory.create(k, vec(x, y, z), vec(0, 1, 0))
    g.loop.stop()
    reset()
    const check = (ok: unknown, n: string) => {
      if (!ok) throw new Error(n)
    }

    const kinds: Kind[] = [
      'Soldier',
      'Drone',
      'Guardian',
      'Anchor',
      'Assassin',
      'Reflector',
      'Nullifier',
      'Controller',
    ]
    const heap = () => performance.memory?.usedJSHeapSize
    const resources = () => [
      g.physics.world.bodies.length,
      g.physics.objects.length,
      a.target.objects.size,
      g.renderer.gl.info.memory.geometries,
      g.renderer.gl.info.memory.textures,
      f.fields.length,
      m.combat.count,
    ]
    const before = heap()
    const quality = document.getElementById('quality') as HTMLSelectElement
    const caps = [0, 1, 2].map((i) => {
      quality.selectedIndex = i
      return m.limit
    })
    for (let i = 0; i < 30; i++) {
      const x = ((i % 6) - 2.5) * 5,
        z = 1 + Math.floor(i / 6) * 5,
        k = kinds[i % 8]
      const e = spawn(k, x, k === 'Drone' ? 4 : k === 'Guardian' ? 1.51 : 1.12, z)
      e.heardUntil = 6
    }
    for (const n of g.city!.nodes)
      if (n.center.z < 0 && n.center.x < 0 && !n.protected)
        d.hit(n, { amount: 5000, id: 'stress', point: n.center, direction: vec(0, 0, -1), depth: 0 })
    tick(40)
    g.draw(1, 0.05)
    await new Promise(requestAnimationFrame)
    let ai = 0,
      phys = 0,
      steps = 0,
      peak = 0,
      maxShots = 0,
      lowest = 30,
      fragments = 0
    const step = g.step.bind(g)
    g.step = () => {
      step()
      steps++
      ai += m.aiMs
      phys += m.physicsMs
    }
    const start = performance.now()
    let prev = start
    const frames: number[] = []
    g.loop.start()
    while (performance.now() - start < 4500) {
      await new Promise(requestAnimationFrame)
      const now = performance.now()
      frames.push(now - prev)
      prev = now
      peak = Math.max(peak, heap() ?? 0)
      maxShots = Math.max(maxShots, m.combat.count)
      lowest = Math.min(lowest, m.units.size)
      fragments = Math.max(fragments, d.debris.fragments.size)
    }
    g.loop.stop()
    g.step = step
    const fps = (frames.length * 1000) / (prev - start)
    frames.sort((x, y) => x - y)
    reset()
    const repeat = () => {
      for (let i = 0; i < 8; i++) spawn(kinds[i], i * 4 - 14, 1.6, 3)
      tick(180)
      g.draw(1, 0.1)
      for (const e of m.units.values()) m.damage.hit(e, 2000, 'test')
      tick(12)
      g.draw(1, 0.1)
      reset()
    }
    repeat()
    repeat()
    const warm = resources()
    const series: number[][] = []
    for (let i = 0; i < 10; i++) {
      repeat()
      series.push(resources())
      check(resources().slice(0, 3).join() === warm.slice(0, 3).join(), 'bodies')
    }
    check(
      series.every((s) => s.join() === warm.join()),
      'resource counts ' + JSON.stringify(series),
    )
    const gl = g.renderer.gl.getContext(),
      ext = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '',
      caps,
      frames: frames.length,
      fps,
      worst: frames.at(-1),
      p99: frames[Math.floor(frames.length * 0.99)],
      steps,
      ai: ai / steps,
      physics: phys / steps,
      lowest,
      maxShots,
      fragments,
      before,
      peak,
      after: heap(),
      warm,
      resources: resources(),
    }
  })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('HeapProfiler.collectGarbage')
  console.log(JSON.stringify({ ...stats, gc: (await cdp.send('Runtime.getHeapUsage')).usedSize }))
  expect(stats.caps).toEqual([12, 20, 30])
  expect(stats.maxShots).toBeGreaterThan(0)
  expect(stats.fragments).toBeGreaterThan(60)
  expect(stats.resources).toEqual(stats.warm)
  expect(errors).toEqual([])
})
