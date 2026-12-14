import { test, expect, type Page } from '@playwright/test'
import { fresh, key } from '../src/campaign/CampaignSaveSystem'
import { start } from '../src/progression/Modes'
async function open(page: Page, kind: 'endless' | 'master', i: number, round = 1) {
  const r = start(kind, i)
  r.round = round
  r.hp = 100
  r.energy = 100
  const d = { ...fresh(), campaignClear: true, coreDefeated: true, finalEscape: true, run: r }
  await page.goto('/')
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(d)])
  await page.goto('/?map=run&ticket=' + r.token)
}
test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {})
})
test('survival accelerated | 51 waves including real spawn queues, five boss exits and draft picks', async ({
  page,
}) => {
  test.setTimeout(600000)
  await open(page, 'endless', 0)
  for (let n = 1; n <= 51; n++) {
    await page.waitForFunction((n) => window.game?.trial?.round === n, n, { timeout: 25000 })
    const state = await page.evaluate((n) => {
      const g = window.game,
        c = g.campaign!,
        m = g.enemies!,
        r = g.trial!,
        sp = m.waves.spawn
      g.loop.stop()
      let count = 0
      if (g.boss) {
        g.step()
        g.boss.hit(g.boss.model.core, 1e6, 'fixture', true)
      }
      for (let i = 0; i < 2000 && r.round === n && !c.frozen; i++) {
        sp.next = 0
        for (const a of sp.pending) a.at = 0
        for (const e of m.units.values())
          if (!e.dead) {
            m.damage.hit(e, 9999, 'fixture' + e.id + '-' + i)
            if (e.dead) count++
          }
        g.step()
      }
      const pick = c.panel.querySelector<HTMLButtonElement>('[data-buff]')
      const result = [
        n,
        count,
        g.boss?.spec.id,
        c.warning.innerText,
        pick?.dataset.buff,
        r.round,
        c.time,
        g.destruction!.debris.fragments.size,
      ]
      if (pick) {
        const time = c.time
        g.step()
        if (time !== c.time) throw Error('draft not frozen')
        pick.click()
      }
      if (n === 51) {
        m.damage.health = 0
        g.step()
      }
      return result
    }, n)
    console.log('wave', JSON.stringify(state))
    if (n % 10) expect(state[1]).toBeGreaterThan(0)
  }
  const d = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key)
  expect(d.growth.stats.wave).toBe(51)
  expect(d.growth.ledger.filter((l: any) => l.event.startsWith('WAVE '))).toHaveLength(51)
  expect(d.run).toBeNull()
  await page.goto('/?map=campaign')
  expect(await page.evaluate(() => window.game.upgrades.range)).toBe(1)
})
test('master trials | ten playable scenes with injected goals, result grade and no repeat payout', async ({
  page,
}) => {
  test.setTimeout(300000)
  for (let i = 0; i < 10; i++) {
    await open(page, 'master', i)
    const state = await page.evaluate((i) => {
      const g = window.game,
        c = g.campaign!,
        m = g.enemies!,
        b = g.battle!
      g.loop.stop()
      g.step()
      g.draw(1, 0.016)
      const initial = [m.waves.left, g.controller.zero, b.energy.value, g.city!.nodes.length]
      if (i === 0) {
        for (const [index, x, y, z] of [
          [0, 0, 1, 7],
          [2, -29, 9, 3],
          [1, -10, 26, -9],
          [0, 0, 1, -19],
        ]) {
          g.physics.gravity.set(index)
          c.shifted(index)
          g.player.body.position.set(x, y, z)
          c.mode!.after()
        }
        g.controller.airJumps = 1
        b.dash()
      }
      if (i === 1) {
        const e = m.factory.create('Soldier', m.player.clone().addScalar(3), g.player.up)
        {
          if (m.damage.hit(e, 999, 'push', undefined, b.impact.source('push'))) throw Error('illegal damage')
        }
      }
      if (i === 3) {
        c.session.add('holes')
        b.stats.peakChain = 2
        b.impact.score += 1000
      }
      if (i === 4) {
        c.time = 26
        c.session.volley(2)
        b.stats.blocks = 1
      }
      if (i === 5) {
        c.session.add('wall')
        b.defense(false)
        b.dash()
      }
      if (i === 6) {
        b.stats.broken = 9
        c.session.add('throws')
      }
      if (i === 9) {
        b.combo.best = 6
        b.combo.unique.add('fixture')
        g.boss!.hit(g.boss!.model.core, 1e6, 'fixture', true)
      }
      for (let j = 0; j < 1900 && !c.frozen; j++) {
        const sp = m.waves.spawn
        sp.next = 0
        for (const a of sp.pending) a.at = 0
        for (const e of m.units.values())
          if (!e.dead) m.damage.hit(e, 9999, 'test' + e.id + '-' + j, undefined, b.impact.source('throw'))
        g.step()
      }
      const gp = c.s.data.gp
      c.mode!.finish(true)
      return {
        initial,
        grade: c.s.data.growth.grades[i],
        single: gp === c.s.data.gp,
        panel: c.panel.innerText,
        warning: c.warning.innerText,
      }
    }, i)
    console.log('trial', i, JSON.stringify(state))
    expect(state.grade).toBeGreaterThan(0)
    expect(state.single).toBe(true)
  }
})
test('survival performance | loaded arenas and high wave, real frame loop', async ({ page }) => {
  test.setTimeout(260000)
  for (const i of [0, 1, 2, 3, 4]) {
    await open(page, 'endless', i, 51 + i)
    const metrics = await page.evaluate(async (i) => {
      const g = window.game,
        m = g.enemies!,
        ready = performance.now(),
        step = g.step.bind(g)
      m.god = true
      let steps = 0,
        ai = 0,
        physics = 0,
        units = 0,
        fragments = 0,
        frames = 0
      g.step = () => {
        step()
        steps++
        ai += m.aiMs
        physics += m.physicsMs
        units = Math.max(units, m.units.size)
        fragments = Math.max(fragments, g.destruction!.debris.fragments.size)
      }
      while (performance.now() - ready < (i === 4 ? 30000 : 3200)) {
        await new Promise(requestAnimationFrame)
        frames++
      }
      const ms = (performance.now() - ready) / frames
      return {
        ready,
        ms,
        fps: 1000 / ms,
        physics: physics / steps,
        ai: ai / steps,
        units,
        fragments,
        heap: (performance as any).memory?.usedJSHeapSize / 1048576,
      }
    }, i)
    console.log('arena', i, JSON.stringify(metrics))
    expect(metrics.units).toBeLessThanOrEqual(12)
  }
})
