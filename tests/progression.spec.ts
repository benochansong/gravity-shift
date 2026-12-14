import { test, expect, type Page } from '@playwright/test'
import { fresh, key, decode, checkpoint } from '../src/campaign/CampaignSaveSystem'
import { all, rush, start, wave, project, merge, plusReady, type Trial } from '../src/progression/Modes'
import {
  profile,
  log,
  derive,
  buy,
  equip,
  respec,
  check,
  trophies,
  sum,
  valid,
} from '../src/progression/Profile'
function data() {
  const d = fresh()
  Object.assign(d, {
    gp: 70000,
    growth: profile(70000),
    open: 10,
    cp: checkpoint(7, 2),
    powers: all(),
    campaignClear: true,
    finalEscape: true,
    coreDefeated: true,
  })
  for (let i = 1; i <= 10; i++) d.records[i] = { time: 120, grade: 2, score: 900, bonus: [] }
  return d
}
test('progression A-H N P | ledger, gates, caps, loadouts, reset, achievements, rejected imports', () => {
  const d = data(),
    p = d.growth
  expect(trophies(d).length).toBeGreaterThanOrEqual(50)
  expect(buy(d, 4)).toBeFalsy()
  expect(buy(fresh(), 0)).toBeFalsy()
  log(d, 'XP', 0, 999999)
  expect(p.level).toBe(30)
  for (let i = 0; i < 25; i++) {
    for (let j = 0; j < (i % 5 === 4 ? 1 : 3); j++) expect(buy(d, i)).toBe(true)
    expect(buy(d, i)).toBe(false)
    expect(valid(d)).toBe(true)
  }
  expect(sum(p.paid)).toBe(63500)
  for (const m of [4, 9, 14, 19, 24]) expect(equip(p, [m])).toBe(true)
  expect(equip(p, [4, 4])).toBe(false)
  expect(equip(p, [4, 9, 14])).toBe(false)
  expect(equip(p, [4, 24])).toBe(true)
  const a = derive(p, Array(10).fill(3))
  expect([a.hp, a.energy, a.kinetic, a.speed, a.slots, a.charges, a.gauge, a.hole, a.zero]).toEqual([
    160, 130, 1.4, 1.15, 11, 3, 1.3, 3, 3,
  ])
  expect(derive(p, undefined, true).hp).toBe(100)
  check(d)
  const before = d.gp
  check(d)
  expect(d.gp).toBe(before)
  expect(respec(d)).toBeTruthy()
  expect(p.masters).toEqual([])
  expect(d.gp).toBe(before + 63500)
  expect(respec(d)).toBeFalsy()
  buy(d, 0)
  respec(d)
  expect(d.gp).toBe(before + 63000)
  expect(decode(JSON.stringify(d))).toEqual(d)
  for (const version of [1, 2, 3]) expect(decode(JSON.stringify({ ...d, version })).gp).toBe(d.gp)
  for (const v of [{ level: 31 }, { ranks: [1] }, { masters: [4] }, { xp: -1 }, { spent: NaN }, { skin: 11 }])
    expect(() => decode(JSON.stringify({ ...d, growth: { ...p, ...v } }))).toThrow()
})
test('progression J-L | 500 waves and independent slots', () => {
  for (let n = 1; n <= 500; n++) {
    const w = wave(n, n % 5)
    expect(w.hp <= 2.25 && w.damage <= 1.75 && w.foes.length <= 12).toBe(true)
    expect(!w.foes).toEqual(!(n % 10))
  }
  const d = data()
  expect(plusReady(d)).toBeTruthy()
  d.ng = { open: 1, cp: checkpoint(), finished: false, seen: [] }
  const a = project(d, 'plus')
  a.cp = checkpoint(2)
  a.open = 2
  const out = merge(d, a, 'plus')
  expect(out.cp).toEqual(d.cp)
  expect(out.ng!.cp.stage).toBe(2)
})
async function enter(page: Page, r?: Trial) {
  await page.routeWebSocket(/.*/, () => {})
  await page.goto('/')
  const d = data()
  if (r) d.run = r
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(d)])
  await page.goto(r ? '/?map=run&ticket=' + r.token : '/')
}
test('progression B H O Q | shop clicks, save failure, import guard, plus and lab', async ({ page }) => {
  await enter(page)
  const click = (a: string) =>
    page
      .locator('[data-action="' + a + '"]')
      .first()
      .click()
  await page.locator('[data-tab="2"]').click()
  await page.locator('[data-cmd="13"]').click()
  page.on('dialog', (d) => d.accept())
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw Error('disk')
    }
  })
  await click('buy')
  const read = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key)
  expect((await read()).gp).toBe(70000)
  await page.reload()
  await page.locator('[data-tab="2"]').click()
  await page.locator('[data-cmd="13"]').click()
  for (let i = 0; i < 5; i++) {
    if (i) await click('node' + i)
    for (let j = 0; j < (i === 4 ? 1 : 3); j++) await click('buy')
  }
  await click('page15')
  await click('masterEquip4')
  await click('save1')
  await click('masterEquip4')
  await click('load1')
  expect((await read()).growth.masters).toEqual([4])
  await page.goto('/')
  await page.locator('[data-tab="2"]').click()
  await page.locator('[data-cmd="16"]').click()
  await click('suit1')
  await page.goto('/')
  await page.locator('[data-tab="0"]').click()
  await page.locator('[data-cmd="8"]').click()
  await click('plus')
  await page.waitForFunction(() => window.game?.cycle)
  expect(
    await page.evaluate(() => [
      window.game.stage!.cp.powers.length,
      window.game.upgrades.kinetic,
      window.game.enemies!.level.hp,
    ]),
  ).toEqual([all().length, 1.24, 1.25])
  expect((await read()).cp.stage).toBe(7)
  await page.goto('/?map=chamber')
  expect(await page.evaluate(() => window.game.upgrades.kinetic)).toBe(1)
})
test('progression E | master triggers, persistent cooldowns, impact and guard', async ({ page }) => {
  await enter(page)
  const d = data()
  for (let i = 0; i < 25; i++) while (buy(d, i)) {}
  equip(d.growth, [14, 19])
  d.cp = checkpoint(2, 0)
  d.cp.powers = all()
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(d)])
  await page.goto('/?map=campaign')
  const result = await page.evaluate(() => {
    const g = window.game,
      c = g.campaign!,
      m = g.enemies!,
      b = g.battle!,
      a = g.upgrades
    g.loop.stop()
    c.skip()
    b.energy.value = 12
    g.step()
    m.damage.hurt(500)
    const v = [m.damage.health, Math.floor(b.energy.value), a.invincible, a.overdrive > 0]
    a.masters = [4, 9]
    g.controller.charges = 0
    b.defense(false)
    b.defense(false)
    const e = m.factory.create('Soldier', m.player.clone().addScalar(2), g.player.up)
    m.damage.hit(e, 999, 'hit', undefined, b.impact.source('throw'), {
      mass: 500,
      speed: 45,
      relative: 45,
      material: 1,
    })
    a.masters = [24]
    c.session.singularity(m.player, b.impact.source('collapse'))
    const gauge = g.advanced!.gauge.value
    for (let i = 0; i < 50; i++) g.step()
    return [
      v,
      g.controller.charges,
      g.progress!.growth.deadlines.every((x) => x > 0),
      gauge === g.advanced!.gauge.value,
      a.phantom > 0,
    ]
  })
  expect(result).toEqual([[1, 37, 2, true], 1, true, true, true])
})
for (const [index, mode] of rush.entries())
  test(
    'progression I | five boss rush handoffs, recovery, single result, replay protection · ' + mode,
    async ({ page }) => {
      test.setTimeout(200000)
      await enter(page, start('rush', index))
      for (let n = 1; n <= 5; n++) {
        await page.waitForFunction((n) => window.game?.trial?.round === n, n)
        const out = await page.evaluate(() => {
          const g = window.game,
            b = g.boss!,
            m = g.enemies!,
            c = g.campaign!
          g.loop.stop()
          g.step()
          m.damage.health = 45
          g.advanced!.gauge.value = 47
          b.hit(b.model.core, 1e6, 'fixture', true)
          for (let i = 0; i < 1800 && !c.frozen; i++) g.step()
          return {
            id: b.spec.id,
            hp: g.trial!.hp,
            current: m.damage.health,
            maximum: g.upgrades.hp,
            warning: c.warning.innerText,
            splits: g.trial!.splits.length,
          }
        })
        console.log('rush', out)
        expect(out.splits).toBe(n)
        expect(out.warning).toBe('')
        if (n < 5) {
          // Pickups during the defeat sequence can heal before the round bonus.
          const bonus = Math.ceil(out.maximum * (index === 2 ? 0.1 : 0.25))
          expect(out.hp).toBe(Math.min(out.maximum, out.current + bonus))
          expect(out.hp).toBeGreaterThanOrEqual(index === 2 ? 55 : 70)
          await page.locator('#outcome button').click()
        }
      }
      const d = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key)
      expect(d.bossRecords).toEqual({})
      expect(d.cp.stage).toBe(7)
      expect(d.growth.stats.rush).toBe(1)
      const category = [
        'rush',
        mode,
        index === 2 ? 'NIGHTMARE' : 'NORMAL',
        index === 1 ? 'BASE' : 'TRAINED',
      ].join(' / ')
      expect(d.growth.best[category].splits).toHaveLength(5)
      expect(d.growth.best[category].time).toBeGreaterThan(0)
      await page.reload()
      await expect(page.locator('#campaign-menu')).toBeVisible()
    },
  )
