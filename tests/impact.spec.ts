import { expect, test } from '@playwright/test'
import type { Game } from '../src/core/Game'

declare global {
  interface Window {
    game: Game
  }
}

test('surf attacks, 45 m/s wall, impact strength, robot recovery and blur', async ({ page }) => {
  await page.goto('/?map=combat')
  const report = await page.evaluate(() => {
    const g = window.game
    g.loop.stop()
    const { abilities: a } = g.combat!
    const b = g.player.body
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    const scores = []
    for (const index of [0, 2]) {
      g.reset()
      const load = g.physics.objects[index]
      b.position.set(0, 19, -23)
      b.velocity.set(0, -17, 0)
      tick(1)
      if (!g.controller.surf) throw Error('no surf')
      g.draw(1, 0.1)
      const aim = () => {
        const dir = g.view.camera.getWorldDirection(g.physics.gravity.up.clone())
        const target = g.view.camera.position.clone().addScaledVector(dir, 8)
        load.body.position.set(target.x, target.y, target.z)
        load.body.velocity.setZero()
        load.body.aabbNeedsUpdate = g.physics.world.broadphase.dirty = true
      }
      aim()
      a.action('Attack')
      a.action('Release')
      if (!a.affected) throw Error('surf push')
      aim()
      a.action('Pull')
      if (!a.held) throw Error('surf pull')
      a.action('Attack')
      if (!a.cooldown.throw) throw Error('surf throw')
      a.action('Attack')
      tick(31)
      a.action('Release')
      if (!a.cooldown.wave || !g.controller.surf) throw Error('surf wave')
      tick(6)
      const event = a.impact.recent
      if (event?.ability !== 'throw') throw Error('missing throw event')
      scores.push(event.score)
      load.body.position.set(0, 8, -30)
      load.body.velocity.set(0, 0, -45)
      for (let j = 0; j < 25; j++) {
        g.step()
        if (load.body.position.z < -32) throw Error('escaped wall')
      }
    }
    g.reset()
    const robot = [...g.combatLab!.units.values()][0]
    robot.hit(900)
    if (robot.durability > 0) throw Error('expected depleted robot')
    tick(310)
    g.combat!.action('Attack')
    window.dispatchEvent(new Event('blur'))
    return { scores, durability: robot.durability, charging: a.charging }
  })
  console.log(report)
  expect(report.scores[1]).toBeGreaterThan(report.scores[0])
  expect(report.durability).toBe(100)
  expect(report.charging).toBe(false)
})
