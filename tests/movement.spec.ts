import { expect, test } from '@playwright/test'

test('parkour: traverse all gates using movement inputs, save, retry and recover', async ({ page }) => {
  await page.goto('/?map=parkour')
  await page.evaluate(() => {
    window.game.loop.stop()
    window.game.reset()
  })
  await page.screenshot({ path: 'test-results/lab.png' })
  const result = await page.evaluate(() => {
    const g = window.game,
      l = g.lab!,
      b = g.player.body,
      k = g.input.keys
    const frames = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    const jump = () => {
      g.controller.jumpBuffer = 0.12
    }
    const dash = () => g.controller.dash(g.view, k, g.physics.gravity.up)
    const report: string[] = []
    const progress = () =>
      report.push(
        l.index +
          ' ' +
          b.position
            .toArray()
            .map((x) => x.toFixed(1))
            .join(','),
      )
    frames(60)
    k.add('KeyW')
    frames(156)
    jump()
    frames(66)
    k.delete('KeyW')
    k.add('KeyS')
    frames(96)
    g.input.clear()
    frames(55)
    k.add('KeyW')
    frames(130)
    k.clear()
    frames(50)
    progress()
    g.shift(2)
    frames(340)
    progress()
    g.respawn()
    frames(60)
    const recovery = b.position.distanceTo(l.checkpoint as any)
    k.add('KeyW')
    frames(370)
    g.input.clear()
    frames(55)
    progress()
    g.shift(1)
    frames(390)
    progress()
    k.add('KeyW')
    frames(174)
    g.input.clear()
    frames(45)
    progress()
    k.add('KeyA')
    frames(370)
    g.input.clear()
    frames(45)
    progress()
    k.add('KeyW')
    frames(115)
    g.input.clear()
    frames(40)
    g.shift(0)
    frames(300)
    progress()
    k.add('KeyW')
    frames(50)
    jump()
    frames(45)
    dash()
    frames(39)
    jump()
    frames(95)
    g.input.clear()
    frames(140)
    progress()
    if (l.index === 9) {
      g.respawn()
      frames(60)
      k.add('KeyW')
      frames(100)
      k.delete('KeyW')
      k.add('KeyS')
      frames(72)
      k.clear()
      frames(310)
      progress()
      g.shift(1)
      frames(510)
      progress()
      k.add('KeyW')
      frames(172)
      k.clear()
      frames(50)
      g.shift(0)
      frames(510)
      progress()
    }
    return { report, recovery, best: l.best, time: l.time, done: l.done }
  })
  console.log(result)
  expect(result.done).toBe(true)
  expect(result.best).toBe(result.time)
  expect(result.recovery).toBeLessThan(1)
  await page.keyboard.press('r')
  expect(await page.evaluate(() => window.game.lab!.index)).toBe(0)
  await page.reload()
  expect(await page.evaluate(() => window.game.lab!.best)).toBe(result.best)
})

test('six surfaces, dash, aerial combo, camera, speed and long run', async ({ page }) => {
  await page.goto('/?map=chamber')
  const report = await page.evaluate(() => {
    const g = window.game
    g.loop.stop()
    const c = g.controller,
      k = g.input.keys,
      p = g.player,
      b = p.body
    let peak = 0
    const step = (n: number) => {
      for (let i = 0; i < n; i++) {
        g.step()
        peak = Math.max(peak, c.speed)
        if (
          !Number.isFinite(c.speed) ||
          Math.abs(b.position.x) > 20 ||
          b.position.y > 24 ||
          b.position.y < 0 ||
          Math.abs(b.position.z) > 20
        )
          throw Error('out of bounds')
      }
    }
    for (let i = 0; i < 6; i++) {
      g.reset()
      b.position.set(0, 12, 0)
      g.shift(i)
      step(410)
      if (!p.grounded) throw Error('not grounded ' + i)
      k.add('KeyW')
      k.add('KeyX')
      step(35)
      if (Math.abs(c.speed - 3) > 0.5) throw Error('walk ' + i + ' ' + c.speed)
      k.delete('KeyX')
      step(32)
      if (c.speed < 5.4) throw Error('run ' + i)
      k.add('ControlLeft')
      step(26)
      if (c.speed < 9) throw Error('sprint ' + i)
      if (!c.dash(g.view, k, g.physics.gravity.up)) throw Error('dash ' + i)
      step(10)
      if (c.speed < 20) throw Error('dash speed ' + i)
      g.draw(1, 0.1)
      step(40)
    }
    g.reset()
    step(40)
    c.jumpBuffer = 0.1
    step(30)
    c.jumpBuffer = 0.1
    step(3)
    if (c.extra !== 0 || b.velocity.y < 6) throw Error('double jump')
    g.shift(2)
    if (c.extra) throw Error('jump reset')
    k.add('KeyW')
    if (!c.dash(g.view, k, g.physics.gravity.up)) throw Error('air dash')
    step(40)
    k.clear()
    step(320)
    if (!p.grounded) throw Error('wall')
    c.jumpBuffer = 0.1
    step(2)
    if (b.velocity.x < 6) throw Error('wall jump')
    g.reset()
    g.shift(1)
    step(180)
    if (!c.surf) throw Error('surf')
    g.shift(3)
    const inherited = b.velocity.y
    step(4)
    if (b.velocity.y < inherited - 0.2) throw Error('momentum')
    for (let i = 0; i < 220; i++) {
      g.shift(i % 6)
      g.view.cycle()
      if (i % 3 === 0) c.dash(g.view, k, g.physics.gravity.up)
      step(38)
      p.sync(1)
      g.view.update(p.model, g.physics.collisions, 0.32)
      if (Math.abs(g.view.camera.quaternion.length() - 1) > 1e-5) throw Error('camera')
    }
    g.reset()
    const counts = []
    for (let i = 0; i < 8; i++) {
      g.reset()
      counts.push(g.renderer.gl.info.memory.geometries)
    }
    return { peak, counts }
  })
  console.log(report)
  expect(report.peak).toBeLessThanOrEqual(35.01)
  expect(new Set(report.counts).size).toBe(1)
})
