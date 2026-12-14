import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'

declare global {
  interface Window {
    game: Game
  }
}
test('Chamber: real input, fixed physics, aim, rotation, HUD and resize', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/?map=chamber')
  await page.evaluate(async () => {
    if (!window.game) throw Error('game failed to start')
    window.game.loop.stop()
    window.game.reset()
    for (let i = 0; i < 90; i++) window.game.step()
    window.game.draw(1, 0.016)
  })
  await page.screenshot({ path: 'test-results/start.png' })
  await page.keyboard.press('q')
  await expect(page.locator('#name')).toHaveText('전방')
  await page.keyboard.press('r')
  await page.keyboard.press('F2')
  await expect(page.locator('#debug')).toBeVisible()
  await page.keyboard.press('F2')
  await page.keyboard.press('p')
  await expect(page.locator('dialog')).toBeVisible()
  await page.keyboard.press('p')
  await expect(page.locator('dialog')).toBeHidden()
  await page.evaluate(() => window.game.loop.stop())

  for (const [index, label] of ['아래', '위', '왼쪽', '오른쪽', '전방', '후방'].entries()) {
    await page.keyboard.press('r')
    await page.keyboard.press(String(index + 1))
    await expect(page.locator('#name')).toHaveText(label)
    const result = await page.evaluate(() => {
      const g = window.game,
        { player: p, physics: ph } = g
      const up = ph.gravity.up
      // Leave space in both tangent directions at the rear wall.
      if (ph.gravity.index === 5) p.body.position.y = 12
      const prop = ph.objects[0].body
      const pos = prop.position.clone()
      const fixed = ph.world.bodies.filter((b) => !b.mass).map((b) => b.position.clone())
      let hits = 0
      for (let i = 0; i < 450; i++) {
        g.step()
        if (ph.world.contacts.some((c) => c.bi.mass && c.bj.mass)) hits++
      }
      g.draw(1, 1)
      const grounded = p.grounded
      const still = ph.world.bodies.filter((b) => !b.mass).every((b, i) => b.position.almostEquals(fixed[i]))
      const down = prop.position.vsub(pos)
      const from = p.body.position.clone()
      g.input.keys.add('KeyW')
      for (let i = 0; i < 45; i++) g.step()
      g.input.clear()
      const delta = p.body.position.vsub(from)
      const forward = up.clone().set(0, 0, -1).applyQuaternion(g.view.heading)
      return {
        grounded,
        still,
        hits,
        drop: -up.dot(down),
        distance: forward.dot(delta),
        aligned: g.view.camera.up.dot(up),
      }
    })
    console.log(label, result)
    expect(result.grounded).toBe(true)
    expect(result.still).toBe(true)
    expect(result.aligned).toBeGreaterThan(0.999)
    expect(result.distance).toBeGreaterThan(0.8)
    if (index) expect(result.drop).toBeGreaterThan(1)
    await page.keyboard.press('Space')
    expect(
      await page.evaluate(() => {
        const g = window.game
        g.step()
        return g.physics.gravity.up.dot(g.player.body.velocity)
      }),
    ).toBeGreaterThan(5)
  }
  expect(
    await page.evaluate(() => {
      const g = window.game
      g.reset()
      const [a, b] = g.physics.objects
      a.body.position.set(-2, 6, 0)
      b.body.position.set(2, 6, 0)
      a.body.velocity.x = 7
      b.body.velocity.x = -7
      let collision = false
      for (let i = 0; i < 80; i++) {
        g.step()
        if (
          g.physics.world.contacts.some((c) => [c.bi, c.bj].includes(a.body) && [c.bi, c.bj].includes(b.body))
        )
          collision = true
      }
      return collision && b.body.velocity.x > 0 && a.body.velocity.x < b.body.velocity.x
    }),
  ).toBe(true)
  await page.evaluate(() => {
    const g = window.game
    for (let i = 0; i < 100; i++) {
      g.shift(i % 6)
      for (let j = 0; j < 36; j++) g.step()
      g.view.update(g.player.model, g.physics.collisions, 0.3)
      if (!Number.isFinite(g.view.camera.quaternion.length())) throw Error('camera invalid')
    }
    g.reset()
  })
  for (const [width, height] of [
    [1280, 720],
    [860, 540],
    [640, 360],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    expect(
      await page.evaluate(() => {
        const rects = ['header', 'aside', '#vitals', '#field', 'footer', '#capture']
          .map((s) => document.querySelector(s)!.getBoundingClientRect())
          .filter((r) => r.width)
        return rects.every(
          (a, i) =>
            a.left >= 0 &&
            a.right <= innerWidth &&
            a.bottom <= innerHeight &&
            rects
              .slice(i + 1)
              .every((b) => a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom),
        )
      }),
    ).toBe(true)
  }
  expect(errors).toEqual([])
})
