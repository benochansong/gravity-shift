import { test, expect } from '@playwright/test'
import { UltimateGauge } from '../src/advanced/UltimateGauge'
import type { Source } from '../src/combat/ImpactSystem'
import type { Game } from '../src/core/Game'
declare global {
  interface Window {
    game: Game
  }
}

test('gauge awards only the strongest event and ignores ultimate impacts', () => {
  const q = new UltimateGauge()
  const source: Source = {
    ability: 'throw',
    id: 1,
    count: 1,
    expires: 3,
    total: 0,
    pairs: new Set(),
    credited: 0,
  }
  q.hit(source, 0, false, false)
  q.hit(source, 2, false, false)
  q.hit(source, 3, false, false)
  q.hit(source, 4, true, false)
  source.count = 3
  q.hit(source, 4, true, false)
  q.hit(source, 4, true, true)
  expect(q.value).toBe(34)
  source.ability = 'collapse'
  q.hit(source, 4, true, true)
  expect(q.value).toBe(34)
})

test('advanced display, pause, sweep and surviving fields', async ({ page }) => {
  await page.goto('/?map=apocalypse&zone=C')
  await page.evaluate(() => {
    game.loop.stop()
    game.reset()
  })
  await page.keyboard.press('c')
  await page.keyboard.down('c')
  await page.evaluate(() => {
    for (let i = 0; i < 63; i++) game.step()
  })
  await page.keyboard.press('Escape')
  await page.keyboard.up('c')
  expect(await page.evaluate(() => [game.paused, game.advanced!.shield.hold])).toEqual([true, -1])
  await page.selectOption('#quality', 'LOW')
  await page.check('#reduce')
  await page.click('#resume')
  const states = await page.evaluate(() => {
    const g = game
    g.loop.stop()
    g.reset()
    const a = g.advanced!,
      m = g.fields!,
      b = g.physics.objects[0].body
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    b.previousPosition.set(0, 2, -12)
    b.position.set(0, 2, -17)
    b.velocity.set(0, 0, -40)
    g.physics.collisions.sweep(b)
    const swept = b.position.z
    g.reset()
    const v = g.player.up.clone().set(0, 3, 4)
    m.cast('local', v, g.player.up)
    tick(2)
    a.gauge.fill()
    a.action('KeyX')
    tick(538)
    const scale = g.loop.timeScale
    tick(184)
    const restored = m.fields[0].targets.size
    g.reset()
    a.action('KeyF')
    tick(154)
    g.draw(1, 0.1)
    return { swept, scale, restored }
  })
  expect(states.swept).toBeGreaterThan(-13.5)
  expect(states.scale).toBe(1)
  expect(states.restored).toBeGreaterThan(0)
  for (const [width, height] of [
    [1440, 900],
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
        '#advanced',
        '#spatial',
        '#phase',
        '#combo',
        'footer',
        '#capture',
      ]
      return nodes.flatMap((s, i) => {
        const a = document.querySelector(s)!.getBoundingClientRect()
        if (!a.width) return []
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
})
