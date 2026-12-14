import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
declare global {
  interface Window {
    game: Game
  }
}

test('slope, movement at 30/60/120 Hz, jump buffer, speed caps, bounds and respawn', async ({ page }) => {
  await page.goto('/?map=parkour')
  const result = await page.evaluate(() => {
    const g = window.game,
      p = g.player,
      b = p.body,
      k = g.input.keys
    g.loop.stop()
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    g.reset()
    b.position.set(15, 1, 38)
    tick(50)
    k.add('KeyW')
    tick(172)
    const ramp = [b.position.y, p.grounded]
    const distances = []
    for (const hz of [30, 60, 120]) {
      g.reset()
      tick(40)
      k.add('KeyW')
      for (let i = 0; i < hz; i++) {
        for (let s = 0; s < 120 / hz; s++) g.step()
        p.sync(1)
        g.view.update(p.model, g.physics.collisions, 1 / hz)
      }
      distances.push(b.position.z)
    }
    g.reset()
    b.position.set(5, 1.15, 38)
    b.velocity.y = -5
    g.controller.extra = 0
    g.controller.jumpBuffer = 0.12
    tick(12)
    const jumped = b.velocity.y > 5
    b.position.set(0, 9, 49)
    b.velocity.set(0, 0, 35)
    let maxZ = 0
    for (let i = 0; i < 30; i++) {
      g.step()
      maxZ = Math.max(maxZ, b.position.z)
    }
    b.position.set(3, 12, 10)
    b.velocity.set(0, -35, 0)
    tick(47)
    const landed = b.position.y > 0.5 && g.controller.state.state === 'STUN'
    b.position.set(500, 1, 15)
    tick(1)
    return { ramp, distances, jumped, maxZ, landed, restored: b.position.z }
  })
  console.log(result)
  expect(result.ramp[0]).toBeGreaterThan(3)
  expect(result.ramp[1]).toBe(true)
  expect(new Set(result.distances).size).toBe(1)
  expect(result.jumped).toBe(true)
  expect(result.maxZ).toBeLessThan(50)
  expect(result.landed).toBe(true)
  expect(result.restored).toBe(40)
})

test('combat input cleanup, held body vs wall, wave cool down and HUD sizes', async ({ page }) => {
  await page.goto('/?map=combat')
  await page.evaluate(() => {
    const g = window.game,
      c = g.combat!,
      a = c.abilities
    g.loop.stop()
    g.reset()
    c.action('Pull')
    if (!a.held) throw Error('no held object')
    const load = a.held.body
    g.input.keys.add('KeyW')
    for (let i = 0; i < 310; i++) {
      g.step()
      if (load.position.z < -4.5 || load.position.distanceTo(g.player.body.position) < 0.9)
        throw Error('penetration')
    }
    g.input.clear()
    c.action('Cancel')
    if (a.held) throw Error('held after cancel')
    c.select(3)
    for (let cast = 0; cast < 2; cast++) {
      c.action('Attack')
      for (let i = 0; i < 180; i++) g.step()
      c.action('Release')
    }
    if (a.cooldown.wave > 1.51 || a.cooldown.wave < 1.49) throw Error('cooldown bypass')
    g.reset()
    g.draw(1, 0.1)
  })
  for (const [width, height] of [
    [1600, 900],
    [1280, 720],
    [1024, 600],
    [820, 520],
    [640, 360],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    const overlap = await page.evaluate(() => {
      const elements = [
        'header',
        'aside',
        '#race',
        '#motion',
        '#vitals',
        '#combat',
        '#field',
        'footer',
        '#capture',
      ]
      return elements.flatMap((name, i) => {
        const a = document.querySelector(name)!.getBoundingClientRect()
        if (!a.width) return []
        if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight)
          return [name + ' offscreen']
        return elements
          .slice(i + 1)
          .filter((other) => {
            const b = document.querySelector(other)!.getBoundingClientRect()
            return b.width > 0 && a.right > b.left && a.left < b.right && a.top < b.bottom && a.bottom > b.top
          })
          .map((other) => name + ' + ' + other)
      })
    })
    expect(overlap, 'viewport ' + width + 'x' + height).toEqual([])
  }
})
