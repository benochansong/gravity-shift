import { test, expect } from '@playwright/test'
import { bosses } from '../src/boss/BossConfig'
test('boss render samples at 1440x900', async ({ page }) => {
  test.setTimeout(240000)
  await page.routeWebSocket(/.*/, () => {})
  for (const s of bosses) {
    await page.goto('/?map=boss&god=1&stage=' + s.stage)
    const sample = await page.evaluate(async () => {
      const g = window.game,
        b = g.boss!,
        ready = performance.now(),
        m = g.enemies!
      const start = performance.now()
      let last = start,
        peak = 0,
        particles = 0,
        fields = 0,
        heap = 0,
        ai = 0,
        physics = 0,
        n = 0,
        burst = false
      const frames: number[] = []
      const step = g.step.bind(g)
      g.step = () => {
        step()
        n++
        ai += b.ms
        physics += m.physicsMs
        peak = Math.max(peak, g.destruction!.debris.fragments.size)
        particles = Math.max(particles, b.attacks.active)
        fields = Math.max(fields, g.stage!.ambient.length + g.fields!.fields.length)
      }
      b.attacks.begin(b.phase.attacks.find((a) => a.mode === 'bolt') ?? b.phase.attacks[1])
      while (last - start < 6500) {
        await new Promise(requestAnimationFrame)
        const t = performance.now()
        if (!burst && t - start > 1800) {
          b.arena.field(b.model.pos, 8, -2, 4)
          b.arena.collapse(2)
          b.arena.scrap()
          burst = true
        }
        frames.push(t - last)
        last = t
        heap = Math.max(heap, Number((performance as any).memory?.usedJSHeapSize ?? 0))
      }
      const round = (x: number) => +x.toFixed(3)
      return {
        stage: b.spec.stage,
        ready: Math.round(ready),
        fps: round((1000 * frames.length) / (last - start)),
        mean: round((last - start) / frames.length),
        physics: round(physics / n),
        boss: round(ai / n),
        debris: peak,
        shots: particles,
        fields,
        heapMiB: round(heap / 1048576),
        quality: (document.getElementById('quality') as HTMLSelectElement).value,
      }
    })
    console.log('boss sample', JSON.stringify(sample))
    expect(sample.fps).toBeGreaterThan(0)
    expect(Number.isFinite(sample.physics + sample.boss)).toBe(true)
  }
})
test('boss lab controls, reload isolation, debug and attack cleanup', async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {})
  await page.goto('/')
  await page.locator('[data-tab="3"]').click()
  await page.locator('[data-cmd="3"]').click()
  await page.locator('a[href*="map=boss"]').first().click()
  await page.waitForFunction(() => window.game?.boss?.live)
  await page.keyboard.press('m')
  const f = page.locator('#boss-lab')
  await f.locator('[name=stage]').selectOption('10')
  await f.locator('[name=phase]').selectOption('4')
  await f.locator('[name=difficulty]').selectOption('HARD')
  await f.locator('[name=hp]').fill('72')
  await f.locator('[name=stop]').check()
  await f.locator('[name=god]').check()
  await f.locator('button').first().click()
  for (let i = 0; i < 4; i++) {
    await page.waitForFunction(() => window.game?.boss?.live)
    const t = await page.evaluate(() => {
      const g = window.game,
        b = g.boss!
      g.loop.stop()
      const start = [b.index, b.max, g.enemies!.damage.health, b.ai, b.attacks.active, g.enemies!.god]
      b.attacks.begin(b.spec.phases[0].attacks[1])
      for (let i = 0; i < 170; i++) g.step()
      const shots = b.attacks.active
      const orig = b.model.parts.map((p) => p.body)
      b.cleanup()
      b.cleanup()
      g.draw(1, 0.016)
      return {
        start,
        shots,
        bodies: orig.filter((b) => b.world).length,
        fields: b.arena.fields.size,
        count: b.attacks.active,
        huds: document.querySelectorAll('#boss-hud').length,
        meshes: g.renderer.gl.info.memory.geometries,
      }
    })
    console.log('boss restart', JSON.stringify(t))
    expect(t.start).toEqual([3, 15000, 72, false, 0, true])
    expect(t.shots).toBeGreaterThan(0)
    expect(t.bodies + t.fields + t.count + t.huds).toBe(0)
    if (i < 3) await Promise.all([page.waitForEvent('load'), page.keyboard.press('r')])
  }
})
test('boss physical armor reuse and gravity reversals', async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {})
  await page.goto('/?map=boss&stage=3&stop=1&god=1')
  const info = await page.evaluate(() => {
    const g = window.game,
      b = g.boss!,
      a = g.combat!.abilities,
      cam = g.view.camera
    g.loop.stop()
    g.step()
    const run = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    b.hit(
      b.model.parts.find((p) => p.kind === 'armor')!,
      180,
      'fixture',
      true,
    )
    run(14)
    const frag = [...g.destruction!.debris.fragments.values()].find((f) => f.node.id <= -800)!
    const o = frag.o
    g.player.body.position.set(0, 2, 10)
    g.player.body.velocity.setZero()
    o.body.position.set(0, 3, 6)
    o.body.velocity.setZero()
    o.body.aabbNeedsUpdate = true
    cam.position.set(0, 3, 10)
    cam.lookAt(0, 3, 6)
    a.action('Pull')
    const held = a.held === o
    const before = b.hp
    cam.lookAt(0, 6, -6)
    a.action('Attack')
    run(110)
    const loss = before - b.hp
    for (const axis of [1, 2, 3, 4, 5, 0]) {
      b.arena.shift(axis)
      run(65)
    }
    return {
      held,
      loss,
      finite: g.physics.world.bodies.every((p) => Number.isFinite(p.position.length())),
      axis: g.physics.gravity.index,
    }
  })
  console.log('boss reuse', info)
  expect(info).toMatchObject({ held: true, finite: true, axis: 0 })
  expect(info.loss).toBeGreaterThan(0)
})
