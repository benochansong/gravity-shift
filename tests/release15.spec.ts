import { test, expect } from '@playwright/test'
import { checkpoint, decode, fresh, key } from '../src/campaign/CampaignSaveSystem'

test('15 · validate the actual migrated checkpoint and reject nested save overrides', () => {
  const d = fresh()
  const legacy = {
    ...d,
    version: 1,
    finished: true,
    open: 5,
    records: { 5: { score: 30, time: 180, grade: 2, bonus: [] } },
  }
  expect(decode(JSON.stringify(legacy)).cp.stage).toBe(6)
  d.coreDefeated = d.finalEscape = d.campaignClear = true
  d.ng = { cp: d.cp, open: 1, finished: false, seen: [] }
  expect(decode(JSON.stringify(d))).toEqual(d)
  for (const invalid of [
    { ng: { ...d.ng, gp: 5000, growth: { ...d.growth, earned: 5000 } } },
    { ng: { ...d.ng, cp: { ...d.cp, hp: 0 } } },
    { milestones: { 1: 'broken' } },
    { bossRecords: { fake: { best: true, paid: true, kills: 1, fastest: 2 } } },
    { cp: { ...d.cp, completed: [{}] } },
  ])
    expect(() => decode(JSON.stringify({ ...d, ...invalid }))).toThrow()
})

test('15 · practice, god mode and debug gauge cannot commit progress', async ({ page }) => {
  for (const flag of ['practice', 'god', 'gauge']) {
    await page.goto('/')
    const d = fresh()
    d.cp = checkpoint(1, 1)
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(d)])
    await page.goto('/?map=campaign')
    const status = await page.evaluate(
      ([flag, key]) => {
        const g = window.game,
          c = g.campaign!
        g.loop.stop()
        c.skip()
        const before = localStorage.getItem(key)
        if (flag === 'gauge') g.advanced!.gauge.debug = true
        else if (flag === 'practice') g.enemies!.practice = true
        else g.enemies!.god = true
        g.step()
        c.s.data.seen.push('trial-only')
        return [c.session.tainted, c.persist(), localStorage.getItem(key) === before]
      },
      [flag, key],
    )
    expect(status, flag).toEqual([true, false, true])
  }
})

test('15 · invalid write, quota and two damaged slots preserve the original until confirmed file recovery', async ({
  page,
}) => {
  await page.goto('/')
  const d = fresh()
  d.growth.earned = d.gp = 735
  const file = JSON.stringify(d)
  const result = await page.evaluate(
    async ({ key, file }) => {
      const { save, read } = await import('/src/campaign/CampaignSaveSystem.ts')
      localStorage.setItem(key, file)
      const data = read()!
      data.cp.hp = 0
      const invalid = save(data)
      data.cp.hp = 77
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function (k, v) {
        if (k === key) throw new DOMException('Storage full', 'QuotaExceededError')
        set.call(this, k, v)
      }
      const full = save(data)
      Storage.prototype.setItem = set
      return [invalid, full, localStorage.getItem(key), localStorage.getItem(key + '.previous')]
    },
    { key, file },
  )
  expect(result).toEqual([false, false, file, file])
  await page.evaluate((k) => {
    localStorage.setItem(k, '{bad')
    localStorage.setItem(k + '.previous', 'false')
  }, key)
  await page.reload()
  page.once('dialog', (x) => x.dismiss())
  await page.getByText('백업 후 복구').click()
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBe('{bad')
  page.once('dialog', (x) => x.accept())
  await page
    .locator('#campaign-menu input[type=file]')
    .setInputFiles({ name: 'restore.json', mimeType: 'application/json', buffer: Buffer.from(file) })
  await expect(page.locator('[data-cmd="1"]')).toBeEnabled()
  expect(
    await page.evaluate(
      (k) => [
        localStorage.getItem(k),
        Object.keys(localStorage).some(
          (x) => x.startsWith(k + '.backup.') && localStorage.getItem(x) === '{bad',
        ),
      ],
      key,
    ),
  ).toEqual([file, true])
})

test('15 · WebGL loss pauses the game and offers a reload', async ({ page }) => {
  await page.goto('/?map=chamber')
  await page.waitForFunction(
    () => window.game?.renderer.gl.getContext().getExtension('WEBGL_lose_context') != null,
  )
  await page.evaluate(() =>
    window.game.renderer.gl.getContext().getExtension('WEBGL_lose_context')!.loseContext(),
  )
  await expect(page.locator('#context-lost')).toBeVisible()
  expect(await page.evaluate(() => window.game.paused)).toBe(true)
  await page.locator('#context-lost button').click()
  await page.waitForFunction(() => window.game && !window.game.paused)
})

test('15 · escape from the regular 01 E entrance using movement and gravity keys', async ({ page }) => {
  const data = fresh()
  data.cp = checkpoint(1, 4)
  data.difficulty = 'EASY'
  await page.goto('/')
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(data)])
  await page.goto('/?map=campaign')
  await page.evaluate(() => {
    const g = window.game
    g.loop.stop()
    g.campaign!.skip()
  })
  const tick = (count: number, until = '') =>
    page.evaluate(
      ([count, until]) => {
        const g = window.game,
          c = g.campaign!
        for (let n = 0; n < count && !c.playing; n++) {
          g.step()
          if (c.objective.current === until) break
        }
        return c.playing ? 'sequence' : c.objective.current
      },
      [count, until] as const,
    )
  await tick(72)
  await page.keyboard.press('2')
  await tick(70)
  await page.keyboard.down('w')
  expect(await tick(400, 'drop')).toBe('drop')
  await tick(112)
  await page.keyboard.up('w')
  await page.keyboard.press('1')
  await tick(203)
  await page.keyboard.down('w')
  expect(await tick(750)).toBe('sequence')
  await page.keyboard.up('w')
  await page.keyboard.press('Space')
  await page.evaluate(() => {
    const g = window.game
    g.step()
    g.draw(1, 0.016)
  })
  await expect(page.locator('#outcome')).toContainText('CLEAR')
  await page.getByText('다음 스테이지 →').click()
  await page.waitForFunction(() => window.game?.stage?.cp.stage === 2)
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).cp.stage, key)).toBe(2)
})
test('15 · every home command, locked modes and escaped player history', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const data = fresh()
  const marker = '<img src=x onerror=alert(1)>'
  data.growth.stats[marker] = 3
  data.growth.best[marker] = { wave: 0, time: 12, grade: 0, score: 1, combo: 0, impact: 0, splits: [] }
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(data)])
  await page.reload()
  const commands: number[] = []
  for (let tab = 0; tab < 4; tab++) {
    await page.locator('[data-tab="' + tab + '"]').click()
    const ids = await page
      .locator('[data-cmd]')
      .evaluateAll((xs) => xs.map((x) => Number(x.getAttribute('data-cmd'))))
    for (const id of ids) {
      const cmd = page.locator('[data-cmd="' + id + '"]')
      await expect(cmd).toBeVisible()
      commands.push(id)
      if (id < 2) continue
      await cmd.click()
      await expect(page.locator('.sub-menu')).toBeVisible()
      expect((await page.locator('.sub-menu').innerText()).trim().length).toBeGreaterThan(15)
      // CHALLENGES is a child command in GRAVITY LAB.
      if (id === 3) {
        await page.locator('.sub-menu [data-cmd="4"]').click()
        await expect(page.locator('.sub-menu h2')).toHaveText('CHALLENGES')
        await expect(page.locator('.sub-menu a')).toHaveCount(7)
        commands.push(4)
      }
      if (id === 18) {
        await expect(page.locator('.dashboard')).toContainText(marker)
        await expect(page.locator('.dashboard img')).toHaveCount(0)
      }
      await page.locator('#back').click()
    }
  }
  expect(commands.sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i))
  expect(errors).toEqual([])
})
