import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
import type { Kind } from '../src/enemies/EnemyConfig'
declare global {
  interface Window {
    game: Game
  }
}
test('N O · robot scrap reuse, player health, restart, debug cleanup and controls', async ({ page }) => {
  await page.goto('/?map=warzone')
  await page.evaluate(() => {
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

    const e = spawn('Soldier')
    m.damage.hit(e, 200, 'death')
    tick(3)
    const pieces = [...d.debris.fragments.keys()]
    check(pieces.length === 5, 'parts')
    const first = pieces[0]
    g.view.camera.lookAt(first.position.x, first.position.y, first.position.z)
    a.action('Pull')
    check(a.held && pieces.includes(a.held.body), 'pull')
    const held = a.held!.body
    a.action('Attack')
    check(a.impact.sources.get(held)?.ability === 'throw', 'throw')
    const shield = g.advanced!.shield
    shield.press()
    check(
      pieces.some((p) => shield.has(p)),
      'scrap shield',
    )
    const h = g.advanced!.hole
    h.center.copy(e.pos)
    h.focus.copy(e.pos)
    h.begin()
    tick(6)
    check(
      pieces.some((p) => h.targets.has(p)),
      'scrap capture',
    )
    reset()
    m.god = false
    m.damage.hurt(25)
    m.damage.hurt(25)
    check(m.damage.health === 75, 'i-frames')
    tick(60)
    m.damage.hurt(100)
    tick(2)
    g.draw(1, 0.1)
    check(m.done === 'SYSTEM DOWN', 'defeat')
  })
  await expect(page.locator('#summary')).toContainText('SYSTEM DOWN')
  await page.keyboard.press('r')
  await page.keyboard.press('F2')
  await page.keyboard.press('k')
  await page.keyboard.press('i')
  await page.keyboard.press(']')
  await page.keyboard.press('n')
  await page.evaluate(() => {
    const g = window.game
    for (let i = 0; i < 200; i++) g.step()
    g.draw(1, 0.1)
  })
  await expect(page.locator('#telemetry')).toContainText('GOD')
  await page.keyboard.press('F2')
  expect(
    await page.evaluate(() => {
      const m = window.game.enemies!
      return [m.mode, m.god, m.damage.health, m.units.size, m.practice]
    }),
  ).toEqual([0, false, 100, 2, true])
})
test('P · 10 complete wave transitions with injected lethal damage, persistence, debug exclusion', async ({
  page,
}) => {
  test.setTimeout(240000)
  await page.goto('/?map=warzone&zone=F')
  const result = await page.evaluate(() => {
    const g = window.game,
      m = g.enemies!
    g.loop.stop()
    g.reset()
    const counts = Array(10).fill(0),
      types = new Set<string>()
    for (let i = 0; i < 16000 && !m.done; i++) {
      g.step()
      for (const e of m.units.values()) {
        if (e.dead) continue
        counts[m.waves.number - 1]++
        if (m.waves.number === 10) types.add(e.kind)
        m.damage.hit(e, 9999, 'test')
      }
    }
    g.draw(1, 0.1)
    const best = m.waves.best
    const result = { counts, types: types.size, best, kills: m.kills, done: m.done, time: m.time }
    if (!m.done) throw Error(JSON.stringify(result))
    return result
  })
  console.log(result)
  expect(result.counts).toEqual([4, 7, 7, 8, 9, 9, 10, 11, 11, 20])
  expect(result.types).toBe(8)
  expect(result.best).toBeGreaterThan(0)
  await expect(page.locator('#summary')).toContainText('WARZONE CLEAR')
  await page.reload()
  expect(await page.evaluate(() => window.game.enemies!.waves.best)).toBe(result.best)
  await page.keyboard.press('F2')
  await page.keyboard.press('PageUp')
  expect(
    await page.evaluate(() => {
      const m = window.game.enemies!
      window.game.combat!.abilities.impact.score = 999999
      m.finish(true)
      return m.waves.best
    }),
  ).toBe(result.best)
})
test('Q · difficulty, reaction and special cadence', async ({ page }) => {
  await page.goto('/?map=warzone')
  const rows = await page.evaluate(async () => {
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

    const { difficulty } = await import('/src/enemies/EnemyConfig.ts')
    return difficulty.map((level) => {
      reset()
      m.level = level
      m.god = false
      const e = spawn('Reflector')
      tick(144)
      m.damage.hurt(20 * level.damage)
      return [e.max, m.damage.taken, e.alertAt, e.special]
    })
  })
  console.log(rows)
  expect(rows.map((r) => r.slice(0, 2))).toEqual([
    [128, 13],
    [160, 20],
    [192, 25],
    [224, 30],
  ])
  for (let i = 1; i < 4; i++) {
    expect(rows[i][2]).toBeLessThan(rows[i - 1][2])
    expect(rows[i][3]).toBeLessThan(rows[i - 1][3])
  }
})
