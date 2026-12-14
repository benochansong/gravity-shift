import { test, expect } from '@playwright/test'
import { fresh, checkpoint, key } from '../src/campaign/CampaignSaveSystem'

// No warps, injected damage or changes to gravity, abilities or resources.
// Drive the regular input set with a fixed-step clock for reproducible route checks.
test('01 A | movement, Q, actual wall and ceiling traversal to the second checkpoint', async ({ page }) => {
  await page.goto('/')
  await page.locator('[data-cmd="0"]').click()
  await page.waitForFunction(() => window.game?.campaign)
  await page.evaluate(() => window.game.loop.stop())
  const step = async (n: number) =>
    page.evaluate((count) => {
      const g = window.game
      for (let i = 0; i < count; i++) g.step()
      g.draw(1, 1)
    }, n)
  await page.keyboard.press('Space')
  await step(60)
  await page.mouse.move(600, 440)
  await page.mouse.down()
  await page.mouse.move(605, 380)
  await page.mouse.up()
  await page.keyboard.press('Space')
  await page.keyboard.down('w')
  await step(60)
  await page.keyboard.up('w')
  await step(160)
  for (const k of ['3', '1', 'q', '3', '2']) {
    await page.keyboard.press(k)
    await step(k === '3' ? 400 : k === '2' ? 430 : 50)
  }
  const walk = async (x: number, z: number) =>
    page.evaluate(
      ([x, z]) => {
        const g = window.game,
          keys = g.input.keys,
          c = g.campaign!,
          d = g.player.up.clone()
        for (let i = 0; i < 1600 && !c.frozen; i++) {
          d.set(x, 26, z).sub(g.player.body.position).applyQuaternion(g.view.heading.clone().invert())
          keys.clear()
          if (Math.hypot(d.x, d.z) < 0.5) break
          if (Math.abs(d.x) > 0.5) keys.add(d.x > 0 ? 'KeyD' : 'KeyA')
          if (Math.abs(d.z) > 0.5) keys.add(d.z > 0 ? 'KeyS' : 'KeyW')
          g.step()
        }
        keys.clear()
        g.draw(1, 1)
        return c.objective.current
      },
      [x, z],
    )
  await walk(0, 19)
  expect(await walk(0, -13)).toBe('exit')
  await walk(0, -24)
  await page.waitForFunction(() => window.game?.stage?.cp.zone === 1, null, { timeout: 8000 })
  console.log('01A seconds', await page.evaluate(() => window.game.stage!.cp.stats.seconds))
})
test('05 A | steer in zero gravity with thrust and counterthrust to the next sector', async ({ page }) => {
  await page.goto('/')
  const d = fresh()
  d.open = 5
  d.cp = checkpoint(5, 0)
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(d)])
  await page.goto('/?map=campaign')
  const result = await page.evaluate(() => {
    const g = window.game,
      c = g.campaign!,
      keys = g.input.keys,
      b = g.player.body
    g.loop.stop()
    c.skip()
    const errors = g.player.up.clone()
    let free = false
    for (let i = 0; i < 2400 && !c.frozen; i++) {
      const goal = c.objective.position()
      errors
        .copy(goal)
        .sub(b.position)
        .clampLength(0, 5)
        .multiplyScalar(2)
        .sub(b.velocity)
        .applyQuaternion(g.view.camera.quaternion.clone().invert())
      keys.clear()
      if (Math.abs(errors.y) > 0.1) keys.add(errors.y > 0 ? 'Space' : 'ControlLeft')
      if (Math.abs(errors.z) > 0.1) keys.add(errors.z > 0 ? 'KeyS' : 'KeyW')
      if (Math.abs(errors.x) > 0.1) keys.add(errors.x > 0 ? 'KeyD' : 'KeyA')
      g.step()
      if (g.controller.zero) free = true
    }
    return { free, goal: c.objective.current, seconds: c.time }
  })
  console.log('05A route', result)
  expect(result.free).toBeTruthy()
  expect(result.goal).toBe('exit')
  await page.waitForFunction(() => window.game?.stage?.cp.zone === 1, null, { timeout: 8000 })
})
