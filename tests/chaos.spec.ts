import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
declare global {
  interface Window {
    game: Game
  }
}

test('six field combinations earn one bonus each from real contacts', async ({ page }) => {
  await page.goto('/?map=field&zone=D')
  const events = await page.evaluate(() => {
    const g = window.game
    g.loop.stop()
    g.reset()
    const m = g.fields!,
      b = g.player.body,
      world = g.physics.world
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    const a = g.combat!.abilities,
      impact = a.impact
    const v = (x: number, y: number, z: number) => g.player.up.clone().set(x, y, z)
    const out: (number | string)[][] = []
    const report = () => out.push([m.combos!.last, impact.hits, impact.score, m.combos!.bonus])
    const wave = () => {
      a.action('Attack')
      tick(180)
      a.action('Release')
      tick(300)
    }
    const zero = () => m.cast('zero', v(0, 2, 5), v(0, 0, 0))
    const up = () => m.cast('local', v(0, 3, 4), v(0, 1, 0))
    const side = () => m.cast('local', v(0, 4, 4), v(1, 0, 0))
    zero()
    tick(8)
    wave()
    report()
    g.reset()
    up()
    tick(79)
    m.cast('crush', v(0, 0, 4), v(0, -1, 0))
    tick(165)
    report()
    g.reset()
    b.position.set(0, 12, 7)
    g.draw(1, 0.1)
    const o = g.physics.objects[0]
    o.body.position.set(0.83, 12.26, 1)
    o.body.aabbNeedsUpdate = world.broadphase.dirty = true
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }))
    m.cast('zero', v(0, 12, 1), v(0, 0, 0))
    tick(3)
    a.action('Pull')
    tick(3)
    a.action('Attack')
    tick(115)
    report()
    g.reset()
    up()
    tick(50)
    side()
    tick(260)
    report()
    g.reset()
    zero()
    tick(25)
    m.cast('crush', v(0, 3, 4), v(0, 0, 0))
    tick(22)
    wave()
    report()
    g.reset()
    g.shift(1)
    tick(40)
    side()
    tick(300)
    report()
    return out
  })
  console.log(events)
  expect(events.map((e) => e[0])).toEqual([
    'ZERO BOMB',
    'GRAVITY HAMMER',
    'ORBITAL STRIKE',
    'CROSS GRAVITY',
    'GRAVITY EXECUTION',
    'REVERSE IMPACT',
  ])
  expect(events.every((e) => e[3] === 500 && Number(e[1]) > 0)).toBe(true)
})

test('120 seconds of Chaos, persistence, duplicate protection, replay and resistance', async ({ page }) => {
  await page.goto('/?map=field&zone=F')
  const result = await page.evaluate(() => {
    const g = window.game
    g.loop.stop()
    g.reset()
    const c = g.combat!,
      m = g.fields!,
      a = c.abilities
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    const v = (x: number, y: number, z: number) => g.player.up.clone().set(x, y, z)
    const units = [...g.fieldLab!.units.keys()].slice(0, 4).map((o) => o.body)
    const fixed = units[3].position.clone()
    m.cast('local', v(0, 2, -11), v(0, 1, 0))
    tick(15)
    const reactions = units.map((b) => b.velocity.y)
    m.cast('zero', v(0, 2, 5), v(0, 0, 0))
    tick(1)
    c.action('Attack')
    tick(181)
    c.action('Release')
    tick(270)
    m.cast('crush', v(0, 6, 3), v(0, 0, 0))
    tick(300)
    g.shift(1)
    tick(350)
    g.shift(0)
    tick(14400 - 1117)
    const { score, hits } = a.impact
    const bonus = m.combos!.bonus,
      best = c.best,
      left = c.left
    tick(60)
    if (a.impact.score !== score || !units[3].position.almostEquals(fixed))
      throw Error('post-end or anchor movement')
    g.reset()
    return { score, hits, bonus, best, left, restart: c.left, reactions }
  })
  console.log(result)
  expect(result.left).toBe(0)
  expect(result.restart).toBe(120)
  expect(result.best).toBe(result.score)
  expect(result.bonus).toBeGreaterThanOrEqual(500)
  expect(result.reactions[0]).toBeGreaterThan(result.reactions[1])
  expect(result.reactions[1]).toBeGreaterThan(result.reactions[2])
  expect(result.reactions[2]).toBeGreaterThan(0)
  expect(result.reactions[3]).toBe(0)
  await page.reload()
  expect(await page.evaluate(() => window.game.combat!.best)).toBe(result.best)
})

test('large field workload with spatial pruning, pooled effects and HUD', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?map=field&zone=F')
  const stats = await page.evaluate(async () => {
    const g = window.game
    g.loop.stop()
    g.reset()
    const m = g.fields!
    const v = (x: number, y: number, z: number) => g.player.up.clone().set(x, y, z)
    const setup = () => {
      m.cast('local', v(-6, 3, -4), v(0, 1, 0))
      m.cast('local', v(6, 3, -4), v(0, 0, -1))
      m.cast('local', v(0, 3, 8), v(1, 0, 0))
      m.cast('zero', v(-4, 3, 5), v(0, 0, 0))
      m.cast('crush', v(5, 3, 4), v(0, 0, 0), 0.66)
      g.step()
      g.draw(1, 0.1)
    }
    setup()
    const resources = () => {
      const ids: number[] = []
      g.renderer.scene.traverse((node) => {
        if ('geometry' in node) ids.push((node.geometry as { id: number }).id)
      })
      return ids.join(',')
    }
    const initial = resources()
    const affected = m.fields.reduce((n, f) => n + f.targets.size, 0)
    const start = performance.now()
    g.loop.start()
    let count = 0
    for (; count < 240 && performance.now() - start < 5000; count++) await new Promise(requestAnimationFrame)
    const ms = performance.now() - start
    g.loop.stop()
    const gl = g.renderer.gl.getContext(),
      ext = gl.getExtension('WEBGL_debug_renderer_info')
    const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'
    if (
      g.physics.objects.some(
        (o) => !Number.isFinite(o.body.position.length()) || o.body.velocity.length() > 45.01,
      )
    )
      throw Error('speed')
    // GPU allocation is lazy. Include the first contact flashes and motion trail before comparing.
    const geometry = g.renderer.gl.info.memory.geometries
    for (let i = 0; i < 5; i++) {
      g.reset()
      setup()
    }
    if (initial !== resources()) throw Error('scene geometry changed during reuse')
    return {
      affected,
      dynamic: g.physics.objects.filter((o) => o.body.mass).length,
      ms,
      frames: count,
      fps: (count * 1000) / ms,
      gpu,
      geometry,
      after: g.renderer.gl.info.memory.geometries,
    }
  })
  console.log(stats)
  expect(stats.dynamic).toBeGreaterThanOrEqual(50)
  expect(stats.affected).toBeGreaterThanOrEqual(50)
  expect(stats.after).toBe(stats.geometry)
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [1024, 640],
    [820, 520],
    [640, 360],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    const overlaps = await page.evaluate(() => {
      const nodes = [
        'header',
        'aside',
        '#motion',
        '#race',
        '#combat',
        '#field',
        '#vitals',
        '#spatial',
        'footer',
        '#capture',
      ]
      return nodes.flatMap((s, i) => {
        const a = document.querySelector(s)!.getBoundingClientRect()
        if (!a.width) return []
        if (a.top < 0 || a.left < 0 || a.right > innerWidth || a.bottom > innerHeight) return [s + ' bounds']
        return nodes
          .slice(i + 1)
          .filter((q) => {
            const b = document.querySelector(q)!.getBoundingClientRect()
            return b.width && a.right > b.left && a.left < b.right && a.top < b.bottom && a.bottom > b.top
          })
          .map((q) => s + ' / ' + q)
      })
    })
    expect(overlaps, width + 'x' + height).toEqual([])
  }
  expect(errors).toEqual([])
})
