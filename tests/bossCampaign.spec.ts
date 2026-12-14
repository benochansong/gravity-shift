import { test, expect } from '@playwright/test'
import { fresh, key, checkpoint } from '../src/campaign/CampaignSaveSystem'
import { levels } from '../src/campaign/StageRegistry'
import { bosses, difficulty, warn } from '../src/boss/BossConfig'

test('boss original v2 preview, intro skip, one payout and post-fight restore', async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {})
  await page.goto('/')
  const old = {
    ...fresh(),
    open: 10,
    cp: checkpoint(10, 3),
    version: 2,
    gp: 14300,
    campaignClear: true,
    elite: bosses.map((s) => s.id),
    logs: [1, 7, 9],
  }
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(old)])
  await page.goto('/?map=campaign')
  const state = await page.evaluate((k) => {
    const g = window.game,
      c = g.campaign!,
      b = g.boss!,
      dirs = new Set<number>()
    g.loop.stop()
    for (let i = 0; i < 1700; i++) {
      g.step()
      if (i % 30 === 0) {
        g.draw(1, 0.016)
        dirs.add(g.physics.gravity.index)
      }
    }
    const line = c.cinema.textContent
    c.skip()
    const restored = g.physics.gravity.index
    g.step()
    b.hit(b.model.core, 1e5, 'fixture', true)
    for (let i = 0; i < 1800; i++) g.step()
    const raw = localStorage.getItem(k)
    b.settle()
    b.event!.defeated()
    b.settle()
    for (let i = 0; i < 12; i++) g.step()
    const d = g.progress!,
      record = d.bossRecords[b.spec.id]
    return {
      same: raw === localStorage.getItem(k) && JSON.parse(raw!).gp === d.gp,
      kills: record.kills,
      open: d.open,
      credits: d.gp - 14300,
      growthCredits: d.growth.ledger
        .filter((l) => !l.event.startsWith('BOSS '))
        .reduce((n, l) => n + l.gp, 0),
      reward: b.reward,
      dirs: dirs.size,
      line,
      restored,
      core: d.coreDefeated,
      clear: d.campaignClear,
      formal: d.cp.formal,
      elite: d.elite,
      logs: d.logs,
    }
  }, key)
  expect(state).toMatchObject({
    same: true,
    kills: 1,
    open: 10,
    dirs: 6,
    restored: 0,
    core: true,
    clear: false,
    formal: true,
    elite: old.elite,
    logs: old.logs,
  })
  expect(state.line).toContain('FINAL ANOMALY')
  expect(state.credits).toBe(state.reward!.gp + state.growthCredits)
  expect(state.growthCredits).toBeGreaterThan(0)
  expect(state.credits).toBeGreaterThanOrEqual(5000)
  await page.locator('#boss-next').click()
  await page.waitForFunction(() => window.game?.stage?.cp.zone === 4)
  await page.evaluate(() => {
    const c = window.game.campaign!
    c.skip()
    c.fail('test')
  })
  await Promise.all([page.waitForEvent('load'), page.keyboard.press('r')])
  expect(
    await page.evaluate(() => {
      const g = window.game
      return [!!g.boss, g.stage?.cp.formal, g.stage?.zone.name, g.progress?.gp]
    }),
  ).toEqual([false, true, 'FINAL COLLAPSE', old.gp + state.credits])
})
test('boss lab difficulty matrix and recovery', async ({ page }) => {
  test.setTimeout(240000)
  await page.routeWebSocket(/.*/, () => {})
  for (const s of bosses)
    for (const level of levels) {
      await page.goto('/?map=boss&stage=' + s.stage + '&stop=1&difficulty=' + level)
      const sample = await page.evaluate(() => {
        const g = window.game,
          b = g.boss!
        g.loop.stop()
        g.step()
        const a = b.phase.attacks[0]
        b.attacks.begin(a)
        const warning = b.duration,
          cd = b.attacks.next.get(a.name)! - b.time
        b.expose(4)
        const exposure = b.duration
        b.arena.shift(1)
        for (let i = 0; i < 460; i++) g.step()
        return {
          max: b.max,
          warning,
          cd,
          exposure,
          damage: b.rules.damage,
          restored: g.physics.gravity.index,
          active: b.live,
        }
      })
      const d = difficulty(level),
        a = s.phases[0].attacks[0]
      expect(sample).toMatchObject({
        max: Math.round(s.hp * d.hp),
        damage: d.damage,
        restored: 0,
        active: true,
      })
      expect(sample.cd).toBeCloseTo(a.cooldown * d.delay)
      expect(sample.warning).toBeCloseTo(warn(a, d))
      expect(sample.exposure).toBeCloseTo(4 * d.expose + (s.stage === 3 ? 0.5 : 0.25))
    }
})
