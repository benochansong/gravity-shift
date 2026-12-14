import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
import type { Kind } from '../src/enemies/EnemyConfig'
declare global {
  interface Window {
    game: Game
  }
}
test('Q R · Gravity God 300 seconds, results, GP, debug and difficulty separation', async ({ page }) => {
  test.setTimeout(360000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?map=mastery&zone=F&difficulty=EASY')
  const stats = await page.evaluate(() => {
    const g = window.game,
      m = g.enemies!,
      c = g.battle!,
      a = g.combat!.abilities,
      adv = g.advanced!,
      cam = g.view.camera
    g.loop.stop()
    g.reset()
    let assisted = 0
    for (let i = 0; i < 36004 && !m.done; i++) {
      if (i % 24 === 0) {
        const list = [...m.units.values()]
          .filter((u) => !u.dead)
          .sort((x, y) => x.pos.distanceTo(m.player) - y.pos.distanceTo(m.player))
        const t = list[0]
        if (t) {
          cam.lookAt(t.pos)
          const distance = t.pos.distanceTo(m.player)
          if (adv.gauge.full && !adv.collapse.cooldown) adv.action('KeyX')
          else if (adv.hole.active && adv.hole.elapsed > 2.1) adv.action('KeyF')
          else if (!adv.hole.running && !adv.collapse.running) {
            if (list.length >= 3 && !adv.hole.cooldown && c.energy.value >= 40) adv.action('KeyF')
            else if (!a.cooldown.wave && distance < 15 && c.energy.value >= 22) {
              a.action('Attack')
              a.chargeTime = 1.5
              a.action('Release')
            } else if (distance < 15 && !a.cooldown.push && c.energy.value >= 6) {
              a.action('Attack')
              a.action('Release')
            } else if (!g.controller.shiftDelay && distance > 16 && i % 360 === 0)
              g.shift(g.physics.gravity.index === 0 ? 1 : 0)
          }
        }
        if (m.damage.health < 45) {
          c.cells.collect(1)
          assisted++
        }
      }
      g.step()
    }
    g.draw(1, 0.1)
    return {
      done: m.done,
      time: m.time,
      kills: m.kills,
      wave: m.waves.number,
      score: m.score,
      record: m.waves.best,
      key: m.waves.key,
      gp: c.stats.points,
      spent: c.energy.spent,
      taken: m.damage.taken,
      assisted,
      combo: c.combo.max,
      used: adv.gauge.uses,
      style: c.combo.best,
    }
  })
  console.log('300s', stats)
  expect(stats.done).toBe('GRAVITY GOD CHALLENGE')
  expect(stats.time).toBeCloseTo(300)
  expect(stats.record).toBeGreaterThan(0)
  expect(stats.kills).toBeGreaterThan(0)
  await expect(page.locator('#summary')).toContainText('NEW RECORD')
  await page.getByRole('button', { name: '상세 통계' }).click()
  await page.evaluate(() => window.game.draw(1, 0.1))
  await expect(page.locator('#summary')).toContainText('총 피해')
  await page.keyboard.press('r')
  expect(await page.evaluate(() => window.game.battle!.energy.value)).toBe(100)
  await page.reload()
  expect(await page.evaluate(() => window.game.enemies!.waves.best)).toBe(stats.record)
  await page.goto('/?map=mastery&zone=F&difficulty=HARD')
  await page.keyboard.press('F2')
  await page.keyboard.press('u')
  const persisted = await page.evaluate(() => {
    const m = window.game.enemies!
    window.game.combat!.abilities.impact.score = 999999
    m.finish(true)
    return [m.waves.best, JSON.parse(localStorage.getItem('gravity-shift.rewards.v1')!).total]
  })
  expect(persisted).toEqual([0, stats.gp])
  expect(errors).toEqual([])
})
test('S · urban destruction + black hole and collapse frame times', async ({ page }) => {
  test.setTimeout(180000)
  await page.goto('/?map=mastery&zone=D')
  const result = await page.evaluate(async () => {
    const g = window.game,
      m = g.enemies!,
      a = g.combat!.abilities,
      f = g.fields!,
      d = g.destruction!,
      b = g.player.body,
      vec = (x: number, y: number, z: number) => m.player.clone().set(x, y, z),
      tick = (n: number) => {
        while (n-- > 0) g.step()
      },
      reset = () => {
        g.reset()
        m.clear()
        m.god = true
      },
      spawn = (k: Kind, x = 0, y = 1, z = 4) => m.factory.create(k, vec(x, y, z), vec(0, 1, 0))
    g.loop.stop()
    reset()
    const check = (ok: unknown, n: string) => {
      if (!ok) throw new Error(n)
    }
    const c = g.battle!,
      adv = g.advanced!,
      shield = adv.shield,
      cam = g.view.camera
    const near = (x: number, y: number) => check(Math.abs(x - y) < 0.01, x + ' vs ' + y)

    const heap = () => performance.memory?.usedJSHeapSize
    const before = heap()
    const list: Kind[] = ['Drone', 'Soldier', 'Guardian', 'Reflector', 'Assassin', 'Controller']
    for (let i = 0; i < 18; i++)
      spawn(list[i % 6], ((i % 6) - 2.5) * 4, i % 6 === 0 ? 5 : 1.5, Math.floor(i / 6) * 4 - 1)
    const src = a.impact.source('wave')
    for (const n of g.city!.nodes)
      if (n.center.z < 0 && n.center.x < 0 && !n.protected)
        d.hit(n, {
          amount: 1000,
          id: 'stress',
          point: n.center,
          direction: vec(0, 0, -1),
          depth: 0,
          source: src,
        })
    tick(35)
    adv.action('KeyF')
    check(adv.hole.active, 'black hole')
    g.draw(1, 0)
    const step = g.step.bind(g)
    let ms = 0,
      damage = 0,
      steps = 0,
      peak = 0,
      fragments = 0,
      units = 0,
      events = 0
    g.step = () => {
      step()
      steps++
      ms += m.physicsMs
      damage += c.damage.ms
    }
    const log = c.damage.log.bind(c.damage)
    c.damage.log = (ev) => {
      events++
      log(ev)
    }
    const start = performance.now()
    let prev = start
    const frames: number[] = []
    g.loop.start()
    while (m.time < 7.2 && performance.now() - start < 60000) {
      await new Promise(requestAnimationFrame)
      if (m.time > 1.55 && !adv.gauge.uses) {
        adv.gauge.fill()
        adv.action('KeyX')
      }
      const now = performance.now()
      frames.push(now - prev)
      prev = now
      peak = Math.max(peak, heap() ?? 0)
      fragments = Math.max(fragments, d.debris.fragments.size)
      units = Math.max(units, m.units.size)
    }
    g.loop.stop()
    g.step = step
    frames.sort((x, y) => x - y)
    return {
      seconds: (prev - start) / 1000,
      frames: frames.length,
      fps: (frames.length * 1000) / (prev - start),
      mean: (prev - start) / frames.length,
      p99: frames[Math.floor(frames.length * 0.99)],
      worst: frames.at(-1),
      steps,
      physics: ms / steps,
      damage: damage / steps,
      events,
      units,
      fragments,
      before,
      peak,
      after: heap(),
      uses: adv.gauge.uses,
      release: adv.collapse.releases,
    }
  })
  console.log('mastery load', JSON.stringify(result))
  expect(result.release).toBe(1)
  expect(result.events).toBeGreaterThan(0)
  expect(result.fragments).toBeLessThanOrEqual(250)
})
