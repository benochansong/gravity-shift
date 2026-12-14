import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
declare global {
  interface Window {
    game: Game
  }
}
test('L · six combinations on real physical impacts', async ({ page }) => {
  await page.goto('/?map=apocalypse&zone=D')
  const runs = await page.evaluate(() => {
    const g = game
    g.loop.stop()
    g.reset()
    const a = g.advanced!,
      c = g.combat!.abilities
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    const key = (code: string) => {
      dispatchEvent(new KeyboardEvent('keydown', { code }))
      dispatchEvent(new KeyboardEvent('keyup', { code }))
    }
    const runs = []
    const log = () => {
      runs.push({ awards: [...a.combos.awards], hits: c.impact.hits, score: c.impact.score })
      g.reset()
    }
    key('KeyF')
    tick(860)
    log()
    key('KeyC')
    tick(70)
    key('ShiftLeft')
    tick(12)
    a.action('KeyC')
    tick(66)
    a.action('EndKeyC')
    tick(150)
    log()
    key('KeyZ')
    tick(6)
    c.action('Attack')
    c.action('Release')
    tick(15)
    key('KeyF')
    tick(250)
    key('KeyF')
    tick(130)
    log()
    key('Digit2')
    tick(48)
    key('KeyF')
    tick(258)
    key('KeyF')
    tick(20)
    key('Digit1')
    tick(150)
    log()
    key('KeyC')
    tick(40)
    key('KeyE')
    tick(6)
    a.action('KeyC')
    tick(65)
    a.action('EndKeyC')
    tick(27)
    c.action('Attack')
    tick(174)
    c.action('Release')
    tick(234)
    log()
    key('KeyZ')
    tick(4)
    key('KeyE')
    tick(4)
    key('KeyF')
    tick(436)
    key('KeyX')
    tick(780)
    log()
    return runs
  })
  console.log(runs)
  const expected = [
    'BLACK HOLE STORM',
    'ORBITAL CANNON',
    'ZERO SINGULARITY',
    'REVERSE APOCALYPSE',
    'GRAVITY BARRAGE',
    'TOTAL COLLAPSE',
  ]
  for (const [i, run] of runs.entries()) {
    expect(run.awards).toEqual([expected[i]])
    expect(run.hits).toBeGreaterThan(0)
  }
})
