import { all } from '../src/progression/Modes'
import { expect, test, type Page } from '@playwright/test'
import { stages, duration, unlocked } from '../src/campaign/StageRegistry'
import { fresh, checkpoint, selectStage, result, empty, key } from '../src/campaign/CampaignSaveSystem'
import type { Game } from '../src/core/Game'
declare global {
  interface Window {
    game: Game
  }
}
test('checkpoint boundaries, stage economy, ordered and full replay', () => {
  const d = fresh()
  expect(selectStage(d, 5)).toBe(false)
  for (const s of stages) {
    const counts = s.zones.map((z) => (z.foes || '').replaceAll(' ', '').length).reduce((a, b) => a + b, 0)
    expect(counts).toBeGreaterThanOrEqual([15, 25, 25, 24, 50, 43, 60, 80, 49, 56][s.id - 1])
    expect(d.cp.stage).toBe(s.id)
    const powers = unlocked(s.id, s.zones.length - 1)
    expect(powers.includes('collapse')).toBe(s.id >= 5)
    d.powers = powers
    const r = result(d, { ...empty(), seconds: 120, taken: 50 })
    expect(r.first).toBeTruthy()
    expect(r.gp).toBeGreaterThanOrEqual(s.reward)
  }
  expect(d.finished).toBeTruthy()
  expect(selectStage(d, 1, true)).toBe(true)
  expect(d.cp.powers).toContain('collapse')
  expect(result(d, { ...empty(), seconds: 160, taken: 50 }).gp).toBeLessThan(500)
  selectStage(d, 1)
  expect(d.cp.powers).toEqual(['shift'])
  expect(['EASY', 'NORMAL', 'HARD', 'NIGHTMARE'].map((l) => duration(90, l))).toEqual([126, 90, 82, 76])
})
test('menu, camera, jump, gravity tutorial, checkpoint reload, resume and corrupt save', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await expect(page.getByText('CONTINUE')).toBeDisabled()
  await page.screenshot({ path: 'playwright-report/menu.jpg' })
  await page.locator('[data-cmd="0"]').click()
  await page.waitForFunction(() => window.game?.campaign)
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.game.campaign!.time > 0.15)
  await page.evaluate(() => window.game.loop.stop())
  await page.mouse.move(500, 300)
  await page.mouse.down()
  await page.mouse.move(518, 280)
  await page.mouse.up()
  await page.keyboard.down('w')
  await page.keyboard.press('Space')
  await page.evaluate(() => {
    for (let i = 0; i < 120; i++) window.game.step()
  })
  await page.keyboard.up('w')
  for (const k of ['3', '1', 'q']) {
    await page.keyboard.press(k)
    await page.evaluate(() => {
      for (let i = 0; i < 42; i++) window.game.step()
      window.game.draw(1, 1)
    })
  }
  const progress = await page.evaluate(() => {
    const o = window.game.campaign!.objective
    return [o.training, o.current]
  })
  expect(progress).toEqual(['완료', 'wall'])
  await page.keyboard.press('F')
  await page.keyboard.press('X')
  expect(await page.evaluate(() => window.game.advanced!.hole.active)).toBeFalsy()
  await page.keyboard.press('3')
  expect(
    await page.evaluate(() => {
      for (let i = 0; i < 520; i++) window.game.step()
      return window.game.campaign!.objective.current
    }),
  ).toBe('roof')
  await page.evaluate(() => {
    window.game.enemies!.damage.health = 0
    window.game.step()
  })
  await expect(page.locator('#outcome')).toContainText('복귀')
  await page.keyboard.press('r')
  await page.waitForFunction(() => window.game?.campaign?.time! > 0)
  const other = await context.newPage()
  await page.close()
  await other.goto('/')
  await other.locator('[data-cmd="1"]').click()
  await other.waitForFunction(() => window.game?.campaign?.time! > 0)
  expect(await other.evaluate(() => window.game.enemies!.damage.health)).toBe(100)
  const backup = await other.evaluate((k) => localStorage.getItem(k + '.previous'), key)
  expect(backup).toBeTruthy()
  await other.evaluate((k) => localStorage.setItem(k, '{'), key)
  await other.goto('/')
  await expect(other.locator('#campaign-menu')).toContainText('백업 후 복구')
  await other.getByText('백업 후 복구').click()
  await expect(other.locator('[data-cmd="1"]')).toBeEnabled()
  expect(await other.evaluate((k) => localStorage.getItem(k), key)).toBe(backup)
})
test('chapter I + II | all zones, restored entry states, gated physics and assisted transitions', async ({
  page,
}) => {
  await finishStory(page, false)
})
test('NEW GAME+ | assisted ten-stage run preserves the story slot and advances the cycle', async ({
  page,
}) => {
  await finishStory(page, true)
})
async function finishStory(page: Page, plus: boolean) {
  test.setTimeout(1200000)
  await page.routeWebSocket(/.*/, () => {}) // Ignore Vite reloads during the full checkpoint replay.
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const story = checkpoint(7, 2)
  if (plus) {
    const data = fresh()
    Object.assign(data, {
      cp: story,
      powers: all(),
      open: 10,
      campaignClear: true,
      coreDefeated: true,
      finalEscape: true,
    })
    for (const stage of stages) data.records[stage.id] = { time: 120, grade: 2, score: 900, bonus: [] }
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(data)])
    await page.reload()
    await page.locator('[data-cmd="8"]').click()
    await page.locator('[data-action="plus"]').click()
  } else await page.locator('[data-cmd="0"]').click()
  for (const stage of stages) {
    for (const [index, zone] of stage.zones.entries()) {
      await page.waitForFunction(
        ([s, z]) => window.game?.stage?.cp.stage === s && window.game.stage.cp.zone === z,
        [stage.id, index],
        { timeout: 18000 },
      )
      if (!plus || (!index && stage.id === 1)) {
        const died = await page.evaluate(() => {
          const g = window.game,
            cp = g.stage!.cp
          g.loop.stop()
          g.campaign!.skip()
          const before = JSON.stringify([cp.stage, cp.zone, cp.powers, g.stage!.data.gp, cp.stats])
          g.enemies!.damage.health = 0
          g.combat!.abilities.impact.score += 999
          g.step()
          return { failed: !!document.querySelector('#outcome')!.textContent, before }
        })
        expect(died.failed).toBeTruthy()
        await page.keyboard.press('r')
        await page.waitForFunction(
          () => window.game?.campaign && !window.game.campaign.frozen && window.game.campaign.time > 0,
        )
        const restored = await page.evaluate(() => {
          const g = window.game,
            cp = g.stage!.cp
          return JSON.stringify([cp.stage, cp.zone, cp.powers, g.stage!.data.gp, cp.stats])
        })
        expect(restored).toEqual(died.before)
      }
      const outcome = await page.evaluate(() => {
        const g = window.game,
          s = g.stage!,
          c = g.campaign!,
          m = g.enemies!,
          o = c.objective
        g.loop.stop()
        c.skip()
        const cp = s.cp
        const move = (x: number, y: number, z: number, axis = 0) => {
          g.physics.gravity.set(axis)
          g.controller.reset()
          g.player.body.position.set(x, y, z)
          g.player.body.velocity.setZero()
          g.player.align()
        }
        const steps = (n: number) => {
          for (let i = 0; i < n; i++) g.step()
        }
        const energy = g.battle!.energy
        // Reload may render several frames before Playwright stops the loop.
        const entry =
          m.damage.health === cp.hp &&
          Math.abs(energy.value - energy.recovered - cp.energy) < 1e-6 &&
          energy.spent === 0 &&
          m.score === 0
        if (cp.energy < 100) console.log('restored', cp.energy, energy.value, energy.recovered)
        if (s.zone.learn?.includes('collapse')) {
          if (!g.advanced!.gauge.full) throw Error('gauge')
          g.advanced!.action('KeyX')
        }
        if (s.logs.length) {
          move(...(s.logs[0].position.toArray() as [number, number, number]))
          steps(2)
        }
        if (s.cores.size) o.reset()
        for (const k of s.zone.goals) {
          const p = s.points[k] ?? [0, 1, 0]
          const l = s.late!
          const go = (axis = 0) => {
            const a = l.point(k)!
            move(a.x, a.y, a.z, axis)
            c.action('KeyL')
            steps(2)
          }
          if (k === 'network') {
            for (const i of [2, 0, 1, 3]) {
              energy.value = 100
              g.fields!.cast(
                (['zero', 'crush', 'local', 'local'] as const)[i],
                l.nodes[i].position,
                o.target.set(1, 0, 0),
              )
              steps(3)
            }
          } else if (k === 'tune') {
            go()
            go(1)
          } else if (k === 'districts') {
            for (let i = 0; i < 5 && !o.completed.has(k); i++) go()
          } else if (k === 'ride' || k === 'dock') {
            for (let i = 0; i < 1200 && !o.completed.has(k); i++) {
              const a = l.arena.deck.position
              if (i === 0 || (!l.arena.contact && i % 90 === 0)) move(a.x, a.y + 1.38, a.z)
              c.action('KeyL')
              g.step()
            }
          } else if (k === 'reroute') {
            steps(900)
            go()
          } else if (k === 'portal') {
            for (let i = 0; i < 5 && !o.completed.has(k); i++) {
              steps(144)
              go()
            }
          } else if (k === 'cargoGate') {
            const a = l.portals.gates[0].ring.position,
              b = s.cores.get(k)!.body
            b.wakeUp()
            b.position.set(a.x, a.y, a.z + 3)
            b.velocity.set(0, 0, -12)
            steps(36)
          } else if (k === 'jammer' || k === 'links') {
            for (const n of k === 'jammer' ? [l.jam!] : l.links)
              g.destruction!.hit(n, {
                amount: 5000,
                id: 'link' + n.id,
                point: n.center,
                direction: o.target.set(0, 0, -1),
                depth: 0,
              })
            steps(4)
          } else if (k === 'vacate') {
            move(0, 1, 20)
            g.view.camera.position.set(0, 2, 20)
            g.view.camera.lookAt(l.barrier!.center)
            g.advanced!.action('KeyF')
            steps(90)
          } else if (k.endsWith('Seal')) go()
          else if (k === 'fight') {
            // NG+ adds a squad and some units survive the 350 damage cap.
            // Replaying the same fixture hit honours the seven-second duplicate guard.
            const maxSteps = g.cycle ? 120 * 120 : 6500
            for (let i = 0; i < maxSteps && !o.encounter.clear; i++) {
              g.step()
              if (g.boss && i % 60 === 0) g.boss.hit(g.boss.model.core, 950, 'fixture', true)
              for (const e of m.units.values()) if (!e.dead) m.damage.hit(e, 9999, 'fixture' + e.id)
            }
            steps(3)
          } else if (k === 'glass') {
            const n = s.glass!
            g.destruction!.hit(n, {
              id: 'glass',
              amount: 5000,
              depth: 0,
              point: n.center,
              direction: o.target.set(0, 0, -1),
            })
            steps(4)
          } else if (k === 'field' || k === 'press') {
            move(0, 1, 19)
            const f = g.fields!,
              v = o.target.clone()
            if (k === 'field') f.cast('local', v.set(-10, 0, 7), o.target.set(1, 0, 0))
            else f.cast('crush', v.set(10, 0, 0), o.target.set(0, -1, 0))
            steps(160)
          } else if (k === 'zero') {
            move(...(p as [number, number, number]))
            g.fields!.cast('zero', o.target.clone().set(...(p as [number, number, number])), o.target)
            steps(5)
          } else if (k === 'carry') {
            const a = g.combat!.abilities,
              ball = s.cores.get('carry')!
            o.reset()
            move(-3, 1, -13)
            steps(2)
            g.view.camera.position.set(-3, 1.4, -13)
            g.view.camera.lookAt(o.target.copy(ball.body.position))
            a.action('Pull')
            if (a.held !== ball) throw Error('pull targeting')
            steps(3)
            // Carry the core using the real spring. Turn the fixture east and move behind the target.
            move(3, 1, -8)
            g.view.camera.position.set(2, 1, -8)
            g.view.camera.lookAt(7, 1, -8)
            steps(180)
            a.action('Drop')
          } else if (k === 'train') {
            c.action('KeyH')
            steps(2)
          } else {
            const axis = k === 'roof' || k === 'rise' ? 1 : k === 'wall' ? 2 : 0
            move(...(p as [number, number, number]), axis)
            c.action('KeyL')
            steps(k === 'wall' || k === 'roof' || k === 'tower' ? 60 : 2)
          }
          if (!o.completed.has(k))
            return {
              error: [
                s.zone.name,
                k,
                o.current,
                o.label,
                g.player.body.position.toString(),
                s.cores.get(k)?.body.position.toString(),
                [...o.activated],
                g.controller.zero,
                m.kills,
                m.waves.left,
                m.damage.health,
                c.frozen,
              ],
            }
        }
        return {
          name: s.zone.name,
          seconds: c.time,
          entry,
          health: m.damage.health,
          kills: m.kills,
          powers: cp.powers.length,
        }
      })
      console.log('zone', JSON.stringify(outcome))
      expect(outcome.error).toBeUndefined()
      expect(outcome.entry).toBeTruthy()
      expect(outcome.powers).toEqual(plus ? all().length : unlocked(stage.id, index).length)
      if (zone.elite) {
        await expect(page.locator('#outcome')).toContainText('BOSS DEFEATED')
        await page.locator('#boss-next').click()
        continue
      }
      const last = index === stage.zones.length - 1
      await page.evaluate(() => {
        const g = window.game
        for (const n of g.city!.nodes)
          g.destruction!.hit(n, {
            amount: 1e5,
            point: n.center,
            depth: 0,
            id: 'clear' + n.id,
            direction: n.center.clone().normalize(),
          })
        for (let i = 0; i < 4; i++) g.step()
      })
      await page.evaluate(() => {
        const g = window.game,
          s = g.stage!
        g.player.body.position.set(...s.points.exit!)
        g.player.body.velocity.setZero()
        g.step()
        if (g.campaign!.frozen) g.campaign!.skip()
      })
      if (last) {
        await expect(page.locator('#outcome')).toContainText('CLEAR')
        console.log('stage', await page.locator('#outcome').innerText())
        if (stage.id === 5) await expect(page.locator('#outcome')).toContainText('CHAPTER I COMPLETE')
        if (stage.id !== 10) await page.getByText('다음 스테이지 →').click()
      }
    }
  }
  await expect(page.locator('#outcome')).toContainText('CAMPAIGN COMPLETE')
  const end = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key)
  if (plus) {
    expect(end.cp).toEqual(story)
    expect(end.ng.finished).toBe(true)
    expect(end.ng.cp.stage).toBe(10)
    expect(end.growth.cycles).toBe(1)
    expect(errors).toEqual([])
    return
  }
  expect(end.logs).toHaveLength(20)
  expect(end.gp).toBeGreaterThan(6100)
  expect(end.finished).toBe(true)
  expect(end.cp.stage).toBe(10)
  expect(end.elite).toHaveLength(0)
  expect(end.bosses).toHaveLength(5)
  expect(end.previewClear).toBe(false)
  expect(end.campaignClear && end.coreDefeated && end.finalEscape).toBe(true)
  expect(end.endingSeen).toBe(false)
  await page.getByText('메인 메뉴', { exact: true }).click()
  await expect(page.locator('#campaign-menu')).toBeVisible()
  expect(errors).toEqual([])
}
test('all difficulties | timer fail, pause and checkpoint reconstruction', async ({ page }) => {
  await page.goto('/')
  for (const difficulty of ['EASY', 'NORMAL', 'HARD', 'NIGHTMARE']) {
    const d = { ...fresh(), cp: checkpoint(1, 4), difficulty }
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(d)])
    await page.goto('/?map=campaign')
    const state = await page.evaluate(() => {
      const g = window.game,
        c = g.campaign!
      g.loop.stop()
      c.skip()
      g.pause(true)
      const t = c.hazard.left
      g.pause(false)
      g.loop.stop()
      c.hazard.left = 0.001
      g.step()
      return { name: g.enemies!.level.name, t, spent: c.time, rate: g.battle!.rules.regen }
    })
    expect(state.name).toBe(difficulty)
    expect(state.t).toBe(duration(90, difficulty))
    await expect(page.locator('#outcome')).toContainText('시간 초과')
    await page.reload()
    await page.waitForFunction(() => window.game?.campaign?.time! > 0)
    expect(await page.evaluate(() => window.game.campaign!.hazard.left)).toBeGreaterThan(state.t - 5)
  }
})
