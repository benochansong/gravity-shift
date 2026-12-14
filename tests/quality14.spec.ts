import { test, expect } from '@playwright/test'
import { fresh, checkpoint, key, decode } from '../src/campaign/CampaignSaveSystem'
import { actions, assign, binds, binding, logical } from '../src/input/Bindings'
import { EnergySystem } from '../src/mastery/EnergySystem'
import { tier } from '../src/mastery/CombatBalanceConfig'
import { derive, profile } from '../src/progression/Profile'

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {})
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  await page.exposeFunction('checkErrors', () => errors)
})
test('14 · alternate attack bindings, movement, guide and toggle', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    localStorage.setItem(
      'gravity-shift.controls.v1',
      JSON.stringify({
        settings: { toggle: true },
        binds: {
          Attack: 'Comma',
          Wave: 'Period',
          KeyQ: 'KeyP',
          KeyP: 'Slash',
          KeyW: 'ArrowUp',
          Crush: 'Quote',
        },
      }),
    )
  })
  await page.goto('/?map=mastery')
  await page.evaluate(() => {
    const g = window.game
    g.loop.stop()
    g.enemies!.god = true
  })
  await page.keyboard.down('ArrowUp')
  expect(await page.evaluate(() => window.game.input.keys.has('KeyW'))).toBe(true)
  await page.keyboard.up('ArrowUp')
  await page.keyboard.press('Period')
  await page.evaluate(() => {
    for (let i = 0; i < 120; i++) window.game.step()
  })
  await page.keyboard.press('Period')
  expect(await page.evaluate(() => window.game.combat!.abilities.cooldown.wave)).toBeGreaterThan(2)
  await page.keyboard.press('Comma')
  await page.keyboard.press('Comma')
  expect(await page.evaluate(() => window.game.combat!.abilities.cooldown.push)).toBeGreaterThan(0)
  await page.keyboard.press('Slash')
  await page.getByText('HOW TO PLAY', { exact: true }).click()
  await expect(page.locator('.guide')).toContainText('Period')
  await expect(page.locator('.guide')).toContainText('Comma')
})
test.afterEach(async ({ page }) => {
  if (!page.isClosed()) expect(await page.evaluate(() => (window as any).checkErrors())).toEqual([])
})

test('14 · all actions, intentional shares, reserved keys and energy budgets', async () => {
  expect(Object.keys(actions)).toHaveLength(30)
  expect(assign('KeyQ', 'KeyW')).toBeTruthy()
  expect(assign('KeyQ', 'Escape')).toBeTruthy()
  expect(assign('Attack', 'KeyJ')).toBeTruthy()
  expect(assign('Attack', 'KeyU')).toBeTruthy()
  expect(assign('Attack', 'Comma')).toBe('')
  expect(binding('Wave')).toBe('Comma')
  expect(assign('Wave', 'Period')).toBe('')
  expect(logical('Period')).toBe('Wave')
  expect(assign('Wave', 'Comma')).toBe('')
  delete binds.Attack
  for (const level of ['EASY', 'NORMAL', 'HARD', 'NIGHTMARE'])
    for (const upgraded of [false, true]) {
      const e = new EnergySystem(),
        p = profile()
      if (upgraded) p.ranks.fill(3, 15, 19)
      e.mods = derive(p)
      e.value = 0
      expect(e.shift()).toBe(true)
      let push = 0,
        mixed = 0
      const skills = [
        'hole',
        'shield',
        'volley',
        'local',
        'crush',
        'zero',
        'wave',
        'throw',
        'push',
        'dash',
      ] as const
      for (let i = 0; i < 120 * 90; i++) {
        e.tick(1 / 120, true, tier(level).regen)
        if (i < 3600 && i % 120 === 0 && e.pay('push')) push++
        if (i >= 3600 && i % 300 === 0 && e.pay(skills[((i - 3600) / 300) % skills.length])) mixed++
        if (!(e.value >= 0 && e.value <= e.mods.energy)) throw Error('energy')
      }
      expect(push).toBeGreaterThan(8)
      expect(mixed).toBeGreaterThan(5)
      console.log(level, upgraded, push, mixed)
    }
})
test('14 · v4 migration preserves old totals and a separate NG+ checkpoint', async () => {
  const d = fresh()
  d.growth.earned = d.gp = 620
  d.campaignClear = d.coreDefeated = d.finalEscape = true
  d.ng = { cp: checkpoint(2), seen: [], finished: false, open: 2 }
  const old = JSON.stringify(d, (k, v) => (['impact', 'ultimate'].includes(k) ? undefined : v))
  const migrated = decode(old)
  expect(migrated.gp).toBe(620)
  expect(migrated.ng!.cp.stats.impact).toBe(0)
  expect(migrated.cp.stats.ultimate).toBe(0)
})
test('14 · rebind, conflict, accessible settings, hold cancel on blur and defaults', async ({ page }) => {
  await page.goto('/')
  await page.locator('[data-tab="3"]').click()
  await page.locator('[data-cmd="6"]').click()
  const controls = page.getByText('CONTROLS', { exact: true })
  await controls.click()
  const keyBtn = page.locator('[data-bind=KeyQ]')
  await keyBtn.click()
  await page.keyboard.press('w')
  await expect(keyBtn).toContainText('이미 사용')
  await keyBtn.click()
  await page.keyboard.press('Period')
  await expect(keyBtn).toContainText('Period')
  await page.getByText('ACCESSIBILITY', { exact: true }).click()
  for (const k of ['comfort', 'contrast', 'invert']) await page.locator('[data-option=' + k + ']').check()
  await page.locator('[data-option=type]').fill('120')
  await page.locator('[data-option=subtitle]').fill('130')
  await page.locator('[data-do=apply]').click()
  await page.goto('/?map=mastery')
  await expect(page.locator('body')).toHaveClass(/comfort/)
  await expect(page.locator('#forecast')).toContainText('Period')
  await page.keyboard.press('o')
  await expect(page.locator('#deck')).toBeHidden()
  await page.keyboard.press('o')
  await expect(page.locator('#deck')).toBeVisible()
  await page.keyboard.down('e')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.keyboard.up('e')
  await expect(page.locator('dialog')).toBeVisible()
  expect(
    await page.evaluate(() => [
      window.game.input.keys.size,
      !!window.game.fields!.preview,
      window.game.fields!.fields.length,
    ]),
  ).toEqual([0, false, 0])
  await page.locator('[data-do=default]').click()
  await page.locator('[data-do=apply]').click()
  await page.reload()
  await expect(page.locator('body')).toHaveAttribute('data-hud', 'STANDARD')
  await expect(page.locator('#forecast')).toContainText('Q')
})
test('14 · UI bounds, live resize, full screen and projected axis', async ({ page }) => {
  test.setTimeout(240000)
  const sizes = [
    [1280, 720],
    [1366, 768],
    [1600, 900],
    [1920, 1080],
    [2560, 1440],
    [3840, 2160],
    [3440, 1440],
    [1024, 700],
  ]
  for (const url of ['/', '/?map=boss&stage=10']) {
    await page.goto(url)
    await page.evaluate(() => window.game?.loop.stop())
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await page.waitForFunction(
        (w) =>
          innerWidth === w &&
          (!window.game || Math.abs(window.game.view.camera.aspect - innerWidth / innerHeight) < 0.001),
        width,
      )
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      )
      const issues = await page.evaluate(() => {
        const g = window.game
        if (g) {
          g.draw(1, 0)
        }
        const selectors = g
          ? [
              '#mission',
              '#boss-hud',
              '#vitals',
              '#growth-strip',
              '#vector',
              '#deck',
              '#style-rank',
              '#capture',
              '#forecast',
            ]
          : [
              '.tabs',
              '.menu-copy',
              ...Array.from(
                document.querySelectorAll('[data-cmd]'),
                (e) => '[data-cmd="' + (e as HTMLElement).dataset.cmd + '"]',
              ),
            ]
        const errors: string[] = []
        const rect = selectors.map((s) => document.querySelector(s)!.getBoundingClientRect())
        rect.forEach((r, i) => {
          if (!r.width) return
          if (r.x < -1 || r.right > innerWidth + 1 || r.y < -1 || r.bottom > innerHeight + 1)
            errors.push(selectors[i])
          for (let j = 0; j < i; j++) {
            const v = rect[j]
            if (
              v.width &&
              Math.min(v.right, r.right) - Math.max(v.left, r.left) > 1 &&
              Math.min(v.bottom, r.bottom) - Math.max(v.top, r.top) > 1
            )
              errors.push(selectors[i] + ' / ' + selectors[j])
          }
        })
        if (g && Math.abs(g.view.camera.aspect - innerWidth / innerHeight) > 0.001) errors.push('aspect')
        return errors
      })
      expect.soft(issues, url + ' ' + width).toEqual([])
    }
  }
  await page.evaluate(() => {
    document.addEventListener('keydown', () => document.documentElement.requestFullscreen(), { once: true })
  })
  await page.keyboard.press('a')
  await page.waitForFunction(() => document.fullscreenElement)
  await page.evaluate(() => document.exitFullscreen())
})
test('14 · repeat stage select, return to menu, checkpoint reload and resources ×20', async ({ page }) => {
  test.setTimeout(900000)
  await page.goto('/')
  const d = { ...fresh(), open: 10 }
  await page.evaluate(([k, s]) => localStorage.setItem(k, s), [key, JSON.stringify(d)])
  await page.reload()
  page.on('dialog', (d) => d.accept())
  page.setDefaultTimeout(20000)
  const rows = []
  for (let i = 0; i < 20; i++) {
    await page.locator('[data-cmd="2"]').click()
    await page.locator('[data-stage="' + ((i % 10) + 1) + '"]').click()
    await page.waitForFunction(() => !!window.game?.campaign)
    await page.keyboard.press('Enter')
    await Promise.all([page.waitForEvent('load'), page.keyboard.press('r')])
    await page.waitForFunction(() => !!window.game?.campaign)
    rows.push(
      await page.evaluate(() => {
        const g = window.game
        g.loop.stop()
        g.draw(1, 0)
        return [
          g.stage!.stage.id,
          document.querySelectorAll('canvas').length,
          g.physics.world.bodies.length,
          g.renderer.gl.info.memory.geometries,
          g.renderer.gl.info.memory.textures,
        ]
      }),
    )
    console.log('cycle', i + 1, rows.at(-1))
    await page.keyboard.press('p')
    await page.locator('.home-link').click()
  }
  console.log('lifecycle', JSON.stringify(rows))
  for (let i = 0; i < 10; i++) {
    expect(rows[i][0]).toBe(i + 1)
    expect(rows[i + 10].slice(0, 2)).toEqual(rows[i].slice(0, 2))
  }
})
