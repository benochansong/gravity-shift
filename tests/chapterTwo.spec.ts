import { test, expect, type Page } from '@playwright/test'
import { fresh, key, checkpoint } from '../src/campaign/CampaignSaveSystem'
import { duration, levels } from '../src/campaign/StageRegistry'
import type { Game } from '../src/core/Game'
declare global {
  interface Window {
    game: Game
  }
}
test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {})
  await page.goto('/')
})

test('10 E | steering, field targeting and flight from spawn to daylight on every difficulty', async ({
  page,
}) => {
  test.setTimeout(180000)
  for (const difficulty of levels) {
    await enter(page, 10, 4, difficulty)
    const walk = async (x: number | null, z: number | null, n: number) =>
      page.evaluate(
        ([x, z, n]) => {
          const g = window.game,
            c = g.campaign!,
            keys = g.input.keys,
            b = g.player.body,
            v = g.player.up.clone()
          for (let i = 0; i < n! && !c.frozen; i++) {
            keys.clear()
            if (x != null && z != null) {
              v.set(x, b.position.y, z).sub(b.position).applyQuaternion(g.view.heading.clone().invert())
              if (Math.hypot(v.x, v.z) < 0.4) break
              if (Math.abs(v.x) > 0.32) keys.add(v.x > 0 ? 'KeyD' : 'KeyA')
              if (Math.abs(v.z) > 0.32) keys.add(v.z > 0 ? 'KeyS' : 'KeyW')
            }
            const doors = g.stage!.late!.portals
            const route = doors.progress
            g.step()
            if (route !== doors.progress) break
          }
          keys.clear()
          g.draw(1, 0.08)
          return c.objective.current
        },
        [x, z, n],
      )
    await walk(null, null, 30)
    await page.evaluate(() => {
      const g = window.game,
        f = g.fields!
      g.view.camera.position.set(0, 3, 22)
      g.view.camera.lookAt(-15, 0, 4)
      f.action('Local4')
      f.action('KeyE')
      f.action('EndKeyE')
    })
    expect(await walk(null, null, 175)).toBe('portal')
    await walk(0, 4, 480)
    await walk(-7, 4, 250)
    await walk(null, null, 8)
    await page.keyboard.press('2')
    await walk(null, null, 160)
    expect(await walk(9, -8, 420)).toBe('zero')
    await walk(null, null, 8)
    await page.keyboard.press('1')
    await walk(null, null, 83)
    await walk(-4, -13, 240)
    const result = await page.evaluate(() => {
      const g = window.game,
        p = g.player.body,
        c = g.campaign!,
        f = g.fields!,
        o = c.objective
      const cam = g.view.camera
      cam.position.set(p.position.x, 3, p.position.z)
      cam.lookAt(0, 0, -12)
      f.action('KeyZ')
      f.action('EndKeyZ')
      const d = g.player.up.clone(),
        keys = g.input.keys
      cam.lookAt(0, 3, -30)
      for (let i = 0; i < 2200 && !c.frozen; i++) {
        keys.clear()
        const k = o.current
        if (!['zero', 'drift', 'exit'].includes(k)) break
        const goal = o.position()
        if (g.controller.zero) {
          d.copy(goal)
            .sub(p.position)
            .clampLength(0, 5)
            .multiplyScalar(2)
            .sub(p.velocity)
            .applyQuaternion(cam.quaternion.clone().invert())
          if (Math.abs(d.y) > 0.1) keys.add(d.y > 0 ? 'Space' : 'ControlLeft')
        } else {
          if (g.physics.gravity.index !== 0) g.shift(0)
          d.copy(goal).sub(p.position).applyQuaternion(g.view.heading.clone().invert())
        }
        if (Math.abs(d.z) > 0.1) keys.add(d.z > 0 ? 'KeyS' : 'KeyW')
        if (Math.abs(d.x) > 0.1) keys.add(d.x > 0 ? 'KeyD' : 'KeyA')
        g.step()
      }
      keys.clear()

      return {
        time: c.time,
        left: c.hazard.left,
        goal: o.current,
        ending: c.frozen && !!document.querySelector('#cinema:not([hidden])'),
      }
    })
    console.log('10 E', difficulty, result)
    expect(result).toMatchObject({ goal: 'exit', ending: true })
    expect(result.left).toBeGreaterThan(0)
  }
})
async function enter(page: Page, stage: number, zone: number, difficulty = 'NORMAL') {
  const d = { ...fresh(), open: stage, cp: checkpoint(stage, zone), difficulty }
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(d)])
  await page.goto('/?map=campaign')
  await page.evaluate(() => {
    const g = window.game
    g.loop.stop()
    g.campaign!.skip()
  })
}
test('v1 chapter completion migrates without losing rewards, settings or unlocks', async ({ page }) => {
  const prior = {
    version: 1,
    cp: checkpoint(5),
    open: 5,
    finished: true,
    gp: 7134,
    logs: [0, 8],
    powers: ['shift'],
    seen: [],
    settings: { shake: false },
    difficulty: 'HARD',
    records: { 5: { score: 321, grade: 1, time: 234, bonus: [true, false, false] } },
  }
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(prior)])
  await page.reload()
  await expect(page.locator('[data-cmd="1"]')).toContainText('STAGE 06')
  await page.locator('[data-cmd="1"]').click()
  await page.waitForFunction(() => window.game?.campaign)
  const d = await page.evaluate(() => window.game.stage!.data)
  expect(d).toMatchObject({
    version: 4,
    gp: 7134,
    difficulty: 'HARD',
    logs: [0, 8],
    records: prior.records,
    open: 6,
    cp: { stage: 6, zone: 0 },
  })
  expect(d.cp.powers).toHaveLength(13)
})
test('storm warning, recovery and environmental, hostile, friendly, singularity priorities', async ({
  page,
}) => {
  await enter(page, 6, 1)
  const state = await page.evaluate(() => {
    const g = window.game,
      l = g.stage!.late!,
      w = l.gravity,
      p = g.player.body,
      f = g.fields!,
      a = g.advanced!,
      r = g.physics.gravity.resolver
    const storms = [],
      forecast = [],
      base = g.stage!.ambient.length
    for (const t of [15, 29, 47, 59, 75]) {
      w.tick(g, t - 1.9, -5)
      forecast.push(w.warning)
      w.tick(g, t + 0.001 * Math.round(t / 10), -5)
      storms.push(w.active)
      f.before()
      w.tick(g, t + 5.1, -5)
      f.before()
    }
    const measured = []
    for (const [x, y, z] of [
      [0, 2, 20],
      [-12, 2, 10],
      [13, 2, 9],
    ]) {
      p.position.set(x, y, z)
      f.before()
      measured.push(+(g.physics.gravity.accelerationAt(p).length() / 9.81).toFixed(2))
    }
    const obj = g.physics.objects[0].body,
      point = l.nodes[0].position.clone(),
      axis = point.clone().set(1, 0, 0)
    obj.position.set(point.x, point.y, point.z)
    const read = () => {
      f.before()
      return r.field(obj)?.priority
    }
    const priority = [read()]
    f.hostile(g.physics.objects[1].body, point, axis, 6, 3)
    priority.push(read())
    f.cast('local', point, axis)
    priority.push(read())
    a.hole.center.copy(point)
    a.hole.focus.copy(point)
    a.hole.begin()
    priority.push(read())
    a.gauge.fill()
    a.action('KeyX')
    priority.push(read())
    return {
      storms,
      forecast,
      measured,
      priority,
      delta: g.stage!.ambient.length - base,
      axis: g.physics.gravity.index,
    }
  })
  expect(state.storms).toEqual(['REVERSE', 'CHAOS', 'OVERLOAD', 'ZERO', 'COLLAPSE'])
  expect(state.forecast.every((x) => x.includes('⚠'))).toBeTruthy()
  expect(state.delta).toBe(0)
  expect(state.axis).toBe(0)
  expect(state.measured).toEqual([1, 2, 0.4])
  expect(state.priority).toEqual([25, 90, 100, 400, 500])
})
test('portal velocity, cooldown, gravity, cargo reset and alternate exits', async ({ page }) => {
  await enter(page, 9, 2)
  const state = await page.evaluate(() => {
    const g = window.game,
      s = g.stage!,
      a = s.late!.portals,
      p = g.player.body
    // Cross the first gate while standing in a sideways player field.
    g.fields!.cast('local', a.gates[0].ring.position, g.player.up.clone().set(1, 0, 0))
    for (let j = 0; j < 12; j++) {
      const i = j % 2,
        gate = a.gates[i],
        q = gate.ring.position
      p.position.set(q.x, q.y, q.z)
      g.fields!.before()
      if (!i && g.player.up.x !== -1) return 'entrance'
      p.velocity.set(0, 0, -8)
      if (
        !a.travel(g, p, i, j * 2) ||
        Math.abs(Math.abs(p.velocity.x) - 8) > 1e-6 ||
        Math.abs(p.velocity.z) > 1e-6
      )
        return 'momentum'
      const dest = p.position.clone()
      p.position.set(q.x, q.y, q.z)
      if (a.travel(g, p, i, j * 2 + 0.1)) return 'cooldown'
      p.position.copy(dest)
      g.fields!.before()
      const up = g.player.up.clone().set(0, 1, 0).applyQuaternion(g.view.heading)
      if (g.player.up.y !== (i ? 1 : -1) || !(up.dot(g.player.up) > 0.999)) return 'orientation'
    }
    g.fields!.clearPlayerFields()
    const b = s.cores.get('cargoGate')!.body
    b.position.set(10, 16, -18)
    g.campaign!.action('Backspace')
    if (b.position.z !== 10) return 'restore'
    b.velocity.set(0, 4, -14)
    for (let i = 0; i < 100; i++) g.step()
    return a.cargo
  })
  expect(state).toBe(true)
})
test('moving deck contact, safe rebuild and physics stress during battle', async ({ page }) => {
  await enter(page, 9, 3)
  const state = await page.evaluate(() => {
    const g = window.game,
      s = g.stage!,
      a = s.late!.arena,
      m = g.enemies!,
      p = g.player.body
    m.god = true
    p.position.set(0, 2.45, 9)
    for (let i = 0; i < 440; i++) g.step()
    const synced = a.deck.position.distanceTo(a.body!.position) < 0.001
    const r = m.graph.revision
    p.position.set(10, 4, -3)
    const blocked = !a.rebuild(g, 4)
    p.position.set(0, 2, 18)
    p.velocity.setZero()
    const built = a.rebuild(g, 5)
    const adv = g.advanced!
    g.view.camera.position.set(0, 3, 18)
    g.view.camera.lookAt(0, 2, 0)
    adv.action('KeyF')
    for (const n of s.supports)
      g.destruction!.hit(n, {
        id: 'stress' + n.id,
        amount: 4000,
        point: n.center,
        depth: 0,
        direction: n.center.clone().normalize(),
      })
    let debris = 0,
      units = m.units.size
    for (let i = 0; i < 720; i++) {
      if (i === 125) {
        adv.gauge.fill()
        adv.action('KeyX')
      }
      g.step()
      units = Math.max(units, m.units.size)
      debris = Math.max(debris, g.destruction!.debris.fragments.size)
    }
    return {
      ridden: a.ridden,
      synced,
      blocked,
      built,
      revised: m.graph.revision > r,
      units,
      debris,
      burst: adv.collapse.releases,
      valid: g.physics.world.bodies.every((b) =>
        Number.isFinite(b.position.lengthSquared() + b.velocity.lengthSquared()),
      ),
    }
  })
  console.log('rebuild', state)
  expect(state).toMatchObject({ synced: true, blocked: true, built: true, revised: true, valid: true })
  for (const v of [state.ridden, state.units, state.debris, state.burst]) expect(v).toBeGreaterThan(0)
})
test('four difficulties, six directions and final escape to unskipped credits', async ({ page }) => {
  test.setTimeout(240000)
  for (const difficulty of levels) {
    await enter(page, 10, 3, difficulty)
    const fight = await page.evaluate(() => {
      const g = window.game,
        m = g.enemies!,
        o = g.campaign!.objective
      for (let i = 0; i < 5300 && !o.encounter.clear; i++) {
        g.step()
        if (i % 60 === 0) g.boss!.hit(g.boss!.model.core, 950, 'fixture', true)
      }
      return [m.level.name, o.encounter.clear, g.boss!.history, g.progress!.cp.formal]
    })
    expect(fight).toEqual([difficulty, true, [0, 1, 2, 3, 4], true])
    await enter(page, 10, 4, difficulty)
    const end = await page.evaluate(() => {
      const g = window.game,
        c = g.campaign!,
        s = g.stage!,
        o = c.objective,
        clock = c.hazard.left
      const move = (x: number, y: number, z: number) => {
        g.player.body.position.set(x, y, z)
        g.player.body.velocity.setZero()
      }
      const run = (n: number) => {
        for (let i = 0; i < n; i++) g.step()
      }
      for (let i = 0; i < 6; i++) {
        g.physics.gravity.set(i)
        g.player.align()
        run(4)
      }
      g.physics.gravity.set(0)
      g.player.align()
      move(0, 1, 20)
      g.fields!.cast('local', o.target.clone().set(-10, 0, 7), o.target.set(1, 0, 0))
      run(170)
      for (let i = 0; i < 2; i++) {
        const a = s.late!.portals.gate
        move(a.x, a.y, a.z)
        run(145)
      }
      move(...s.points.zero!)
      g.fields!.cast('zero', o.target.clone().set(...s.points.zero!), o.target)
      run(3)
      move(...s.points.drift!)
      run(2)
      move(...s.points.exit!)
      run(4)
      run(1200)
      g.draw(1, 0.016)
      const sky = s.late!.art.sunset.visible
      run(6400)
      return { clock, sky, seen: s.data.endingSeen, finished: s.data.finished, preview: s.data.previewClear }
    })
    expect(end).toEqual({
      clock: duration(180, difficulty),
      sky: true,
      seen: true,
      finished: true,
      preview: true,
    })
  }
})
test('ten repeated checkpoint loads retain bounded resources', async ({ page }) => {
  test.setTimeout(180000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const data = []
  for (let i = 0; i < 11; i++) {
    await enter(page, i % 2 ? 7 : 9, i % 2 ? 1 : 2)
    data.push(
      await page.evaluate(() => {
        const g = window.game
        g.draw(1, 0.016)
        const gl = g.renderer.gl.info.memory
        g.sound.unlock()
        g.sound.tone(100, 130)
        const state = [
          g.physics.world.bodies.length,
          gl.geometries,
          gl.textures,
          document.querySelectorAll('#mission').length,
          document.querySelectorAll('canvas').length,
        ]
        g.campaign!.fail('test')
        return [...state, g.sound.active]
      }),
    )
  }
  console.log('repeat', data[0], data[1], data.at(-1))
  for (let i = 2; i < data.length; i++) expect(data[i]).toEqual(data[i % 2])
  expect(data[0].slice(-3)).toEqual([1, 1, 0])
  expect(errors).toEqual([])
})
test('07 A | use directional keys and gravity switches from entry to exit without warps', async ({
  page,
}) => {
  await enter(page, 7, 0)
  const travel = async (n: number, x?: number, z?: number) =>
    page.evaluate(
      ([steps, x, z]) => {
        const g = window.game,
          c = g.campaign!,
          keys = g.input.keys,
          b = g.player.body,
          v = g.player.up.clone()
        for (let i = 0; i < steps! && !c.frozen; i++) {
          keys.clear()
          if (x != null && z != null) {
            v.set(x, b.position.y, z).sub(b.position).applyQuaternion(g.view.heading.clone().invert())
            if (Math.hypot(v.x, v.z) < 0.45) break
            if (Math.abs(v.x) > 0.35) keys.add(v.x > 0 ? 'KeyD' : 'KeyA')
            if (Math.abs(v.z) > 0.35) keys.add(v.z > 0 ? 'KeyS' : 'KeyW')
          }
          g.step()
        }
        keys.clear()
        g.draw(1, 0.1)
        return { current: c.objective.current, pos: b.position.toString(), time: c.time }
      },
      [n, x, z],
    )
  await travel(30)
  await page.keyboard.press('3')
  const wall = await travel(450)
  expect(wall.current, JSON.stringify(wall)).toBe('roof')
  await page.keyboard.press('2')
  await travel(420)
  await travel(1250, 0, 19)
  const roof = await travel(1300, 0, -13)
  expect(roof.current, JSON.stringify(roof)).toBe('rise')
  const up = await travel(900, 0, 6)
  expect(up.current, JSON.stringify(up)).toBe('exit')
  const edge = await travel(1400, 0, -24)
  await travel(90)
  console.log('07 A', wall, roof, up, edge)
  await page.keyboard.press('1')
  await page.evaluate(() => {
    const g = window.game
    for (let i = 0; i < 500 && !g.campaign!.frozen; i++) g.step()
  })
  await page.waitForFunction(() => window.game?.stage?.cp.zone === 1, null, { timeout: 12000 })
  console.log('07 A exit', await page.evaluate(() => window.game.stage!.cp.stats.seconds))
})
