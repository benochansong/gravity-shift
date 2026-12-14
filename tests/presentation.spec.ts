import { test, expect, type Page } from '@playwright/test'
import { key, fresh, checkpoint, selectStage } from '../src/campaign/CampaignSaveSystem'
import { tracks } from '../src/audio/ShiftSound'
const errors = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page }) => {
  const list: string[] = []
  errors.set(page, list)
  page.on('pageerror', (error) => list.push(error.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('Lightweight renderer')) list.push(m.text().slice(0, 800))
  })
  await page.routeWebSocket(/.*/, () => {})
})
test.afterEach(({ page }) => {
  expect(errors.get(page)).toEqual([])
})
test('menu, opening and skip restore controls and gravity', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#orbit')).toBeVisible()
  await page.locator('[data-cmd="0"]').click()
  await expect(page.locator('#cinema')).toContainText('THE AGE OF GRAVITY')
  const values = await page.evaluate(() => {
    const g = window.game,
      c = g.campaign!
    g.loop.stop()
    for (let j = 0; j < 2700; j++) g.step()
    g.draw(1, 0.016)
    return [c.interval, c.time, g.view.camera.position.y]
  })
  expect(values[0]).toBe(8)
  expect(values[1]).toBe(0)
  expect(values[2]).toBeLessThan(8)
  await page.keyboard.press('Space')
  expect(
    await page.evaluate(() => {
      const g = window.game
      g.step()
      g.draw(1, 0.016)
      return [g.campaign!.playing, g.player.model.visible, g.physics.gravity.index]
    }),
  ).toEqual([false, true, 0])
})
test('six suits and six gravity directions retain the same body, eight enemy pairs, isolated lab', async ({
  page,
}) => {
  const bounds = []
  for (let i = 0; i < 6; i++) {
    await page.goto('/?map=visual&zone=A&skin=' + i)
    const state = await page.evaluate((i) => {
      const g = window.game
      g.loop.stop()
      g.shift(i)
      g.presentation.cue('push')
      for (let j = 0; j < 60; j++) g.step()
      g.draw(1, 0.02)
      const b = g.player.body
      return {
        variant: g.player.suit.variant,
        up: g.player.up.dot(g.physics.gravity.up),
        body: [b.mass, b.shapes.length, b.boundingRadius],
        axis: g.physics.gravity.index,
      }
    }, i)
    expect(state.variant).toBe(i)
    expect(state.axis).toBe(i)
    expect(state.up).toBeGreaterThan(0.98)
    bounds.push(state.body.join())
  }
  expect(new Set(bounds).size).toBe(1)
  for (const extra of ['', '&elite=1']) {
    await page.goto('/?map=visual&zone=B' + extra)
    expect(
      await page.evaluate(() => new Set([...window.game.enemies!.units.values()].map((e) => e.kind)).size),
    ).toBe(8)
    await page.getByText('피격', { exact: true }).click()
  }
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBe(null)
})
test('well, collapse, budgets, resize and persisted settings', async ({ page }) => {
  await page.goto('/?map=visual&zone=D')
  await page.setViewportSize({ width: 1024, height: 640 })
  const metrics = await page.evaluate(() => {
    const g = window.game,
      a = g.advanced!,
      p = g.presentation.pipeline,
      q = document.querySelector<HTMLSelectElement>('#quality')!
    g.loop.stop()
    const run = (boss: boolean) => {
      const v = boss ? a.collapse : a.hole
      const phases = new Set<number>()
      for (let j = 0; j < 1700 && v.running; j++) {
        g.step()
        if (!phases.has(v.phase)) {
          g.draw(1, 1 / 60)
          phases.add(v.phase)
        }
      }
      return [...phases]
    }
    return [0, 1, 2].map((i) => {
      q.selectedIndex = i
      q.dispatchEvent(new Event('change'))
      a.reset()
      g.battle!.energy.value = 100
      a.hole.center.set(0, 4, 1)
      a.hole.focus.copy(a.hole.center)
      a.hole.begin()
      a.transition(a.hole)
      g.draw(1, 0.016)
      const hole = run(false)
      a.gauge.fill()
      a.action('KeyX')
      const ultimate = run(true)
      for (let j = 0; j < 100; j++) g.presentation.hit(g.player.model.position, 4)
      g.draw(1, 0.016)
      return {
        width: g.renderer.gl.domElement.width,
        active: p.active,
        hole,
        ultimate,
        count: g.presentation.sparks.active,
        calls: p.calls,
      }
    })
  })
  for (const [i, r] of metrics.entries()) {
    expect(r.hole).toEqual([0, 1, 2, 3])
    expect(r.ultimate).toEqual([0, 1, 2, 3, 4])
    expect(r.count).toBeLessThanOrEqual(480)
    expect(r.calls).toBeGreaterThan(10)
    expect(r.active).toBe(i > 0)
    if (i) expect(r.width).toBeGreaterThan(metrics[i - 1].width)
  }
  await page.keyboard.press('m')
  await page.locator('.av-settings summary').click()
  await page.locator('#quality').selectOption('MEDIUM')
  await page.locator('[data-pref="lens"]').uncheck()
  await page.locator('[data-pref="ambient"]').fill('23')
  await page.reload()
  await expect(page.locator('#quality')).toHaveValue('MEDIUM')
  await expect(page.locator('[data-pref="ambient"]')).toHaveValue('23')
  await expect(page.locator('[data-pref="lens"]')).not.toBeChecked()
})
test('audio studio, directional sound, voices and pause', async ({ page }) => {
  await page.goto('/?map=visual&zone=F')
  const studio = page.locator('#visual-lab')
  await studio.getByText('재생', { exact: true }).click()
  await studio.locator('select').first().selectOption(tracks[15])
  await page.waitForFunction(() => window.game.sound.track === 15)
  const result = await page.evaluate(() => {
    const g = window.game,
      a = g.sound,
      cam = g.view.camera
    const dirs = []
    for (let j = 0; j < 6; j++) {
      g.shift(j)
      g.step()
      g.draw(1, 0.016)
      const p = cam.position.clone().set(7, 0, 0).applyQuaternion(cam.quaternion).add(cam.position)
      a.position(p)
      dirs.push(a.pan)
    }
    for (let i = 0; i < 50; i++) a.cue('wave')
    const peak = a.active
    g.pause(true)
    return [Math.min(...dirs), peak, a.active]
  })
  expect(result[0]).toBeGreaterThan(0.99)
  expect(result[1]).toBeGreaterThan(0)
  expect(result[1]).toBeLessThanOrEqual(16)
  expect(result[2]).toBe(0)
})
test('all ten stage sets and five boss intros render without shader errors', async ({ page }) => {
  test.setTimeout(220000)
  await page.goto('/')
  for (let stage = 1; stage <= 10; stage++) {
    const d = fresh()
    d.open = 10
    selectStage(d, stage)
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(d)])
    await page.goto('/?map=campaign')
    expect(
      await page.evaluate(() => {
        const g = window.game
        g.campaign!.skip()
        g.step()
        g.draw(1, 0.016)
        return g.stage!.stage.id
      }),
    ).toBe(stage)
    if (![3, 4, 6, 9, 10].includes(stage)) continue
    await page.goto('/?map=boss&stage=' + stage + '&intro=1&god=1')
    const intro = await page.evaluate(() => {
      const g = window.game,
        c = g.campaign!
      g.loop.stop()
      const seen = c.playing
      for (let j = 0; j < 1820; j++) {
        g.step()
        if (j % 240 === 0) g.draw(1, 0.016)
      }
      return [seen, c.playing, g.player.model.visible]
    })
    expect(intro).toEqual([true, false, true])
  }
})
test('live music routing, combat, boss, escape and victory', async ({ page }) => {
  await page.goto('/')
  for (const [stage, zone] of [
    [1, 0],
    [10, 4],
    [3, -1],
  ]) {
    const save = fresh()
    save.open = 10
    save.cp = checkpoint(stage, Math.max(zone, 0))
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(save)])
    await page.goto(zone < 0 ? '/?map=boss&stage=3&god=1' : '/?map=campaign')
    await page.evaluate(() => window.game.campaign!.skip())
    await page.keyboard.press('w')
    await page.waitForFunction(() => window.game.sound.active > 0)
    const info = await page.evaluate(() => {
      const g = window.game,
        sound = g.sound
      g.loop.stop()
      const read = () => {
        sound.update(g)
        return [sound.state, sound.track]
      }
      const start = read()
      g.battle!.engaged = true
      const fight = read()
      g.campaign!.panel.textContent = 'RESULT'
      const result = read()
      return { start, fight, result }
    })
    if (stage === 1) {
      expect(info.start).toEqual(['EXPLORE', 1])
      expect(info.fight).toEqual(['COMBAT', 1])
    }
    if (stage === 10) expect(info.start).toEqual(['ESCAPE', 10])
    if (stage === 3) expect(info.start).toEqual(['BOSS', 11])
    expect(info.result).toEqual(['VICTORY', 16])
  }
})
