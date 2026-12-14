import { test, expect } from '@playwright/test'
import { bosses, difficulty, stepPhase, multiplier, warn } from '../src/boss/BossConfig'
import { fresh, checkpoint, empty, key, result, read } from '../src/campaign/CampaignSaveSystem'
import { award } from '../src/boss/BossRewards'
import { levels, unlocked } from '../src/campaign/StageRegistry'
test('boss thresholds, warnings, repeat awards and legacy migration', () => {
  expect(bosses.flatMap((s) => s.phases)).toHaveLength(19)
  for (const s of bosses) {
    const d = fresh(),
      r = {
        seconds: 222,
        taken: 5,
        combo: 16,
        style: 3,
        broken: 2,
        blocks: 1,
        dodges: 4,
        ultimate: 0,
        special: 1,
      }
    expect(award(d, s, r, 5).gp).toBeGreaterThanOrEqual(s.reward)
    expect(award(d, s, r, 5).gp).toEqual(0)
    expect(award(d, s, { ...r, seconds: 211 }, 5).gp).toBeLessThanOrEqual(150)
    expect(d.bossRecords[s.id].kills).toBe(3)
    for (const [i, p] of s.phases.entries()) {
      expect(stepPhase(s, i, p.floor * s.hp, s.hp)).toBe(Math.min(i + 1, s.phases.length - 1))
      for (const a of p.attacks)
        for (const l of levels) expect(warn(a, difficulty(l))).toBeGreaterThanOrEqual(a.min)
    }
  }
  expect(multiplier('weak', false, false)).toBeGreaterThan(multiplier('body', false, false))
  expect(multiplier('core', true, true)).toBeGreaterThan(multiplier('core', true, false))
  const legacy = {
    ...fresh(),
    version: 2,
    cp: checkpoint(10, 4),
    campaignClear: true,
    open: 10,
    elite: ['GRAVITY CORE'],
    gp: 1020,
    logs: [1, 4],
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: () => JSON.stringify(legacy) },
    configurable: true,
  })
  try {
    const d = read()!
    expect([d.version, d.gp, d.logs, d.bosses, d.coreDefeated, d.previewClear]).toEqual([
      4,
      1020,
      [1, 4],
      [],
      false,
      true,
    ])
    result(d, empty())
    expect(d.campaignClear).toBe(false)
  } finally {
    Reflect.deleteProperty(globalThis, 'localStorage')
  }
})
for (const s of bosses) {
  test('boss patterns, weak parts and disposal ' + s.id, async ({ page }) => {
    await page.routeWebSocket(/.*/, () => {})
    await page.goto('/?map=boss&stop=1&god=1&stage=' + s.stage)
    const out = await page.evaluate((k) => {
      const g = window.game,
        b = g.boss!,
        m = b.model
      g.loop.stop()
      g.step()
      localStorage.setItem(k, 'untouched')
      const parts = m.parts.map((p) => p.body)
      const initial = b.resist
      let cast = 0,
        peak = 0,
        shifts = 0
      for (const [i, ph] of b.spec.phases.entries()) {
        b.index = i
        b.arena.phase()
        for (const a of ph.attacks) {
          b.attacks.clear()
          b.arena.clear(false)
          b.attacks.begin(a)
          if (!b.attacks.warning.includes(a.name) || b.duration < a.min || b.attacks.choose() === a)
            throw Error(a.name)
          const before = g.physics.gravity.index
          for (let i = 0; i < Math.ceil(b.duration * 120) + 4; i++) {
            b.tick()
            if (b.state !== 'ATTACK_WINDUP') break
          }
          if (!['ATTACK_EXECUTE', 'DEFENDING', 'OVERLOAD'].includes(b.state))
            throw Error(a.name + ' ' + b.state)
          for (let i = 0; i < Math.ceil(a.duration * 120) + 3; i++) b.tick()
          if (before !== g.physics.gravity.index) shifts++
          peak = Math.max(peak, b.arena.fields.size)
          cast++
        }
      }
      b.attacks.clear()
      b.arena.clear()
      b.enter('TRACKING', 1)
      b.index = 0
      for (const p of m.parts) {
        if (p.sphere.center.distanceTo(p.body.position) > 0.001) throw Error(p.name)
        if (p.max) {
          b.hit(p, p.max, 'throw', true)
          if (p.body.world || p.node.visible || b.hit(p, 100, 'again')) throw Error('ghost')
        }
      }
      for (let i = 0; i < 12; i++) g.step()
      const resist = b.resist < initial,
        frags = [...g.destruction!.debris.fragments.values()].filter(
          (f) => f.node.id <= -800 && f.node.id > -1000,
        ).length
      b.hit(m.core, 999999, 'fixture')
      for (let i = 0; i < 1900; i++) g.step()
      b.settle()
      b.settle()
      return {
        hp: b.hp,
        frags,
        shifts,
        peak,
        cast,
        resist,
        broken: b.broken,
        possible: b.possible,
        state: b.state,
        history: b.history,
        clear:
          !b.attacks.active &&
          !b.arena.fields.size &&
          parts.every((p) => !p.world) &&
          !m.root.parent &&
          !b.hud.root.isConnected,
        save: localStorage.getItem(k),
        reward: b.reward,
      }
    }, key)
    console.log('boss coverage', s.stage, JSON.stringify(out))
    expect(out.cast).toBe(s.phases.flatMap((p) => p.attacks).length)
    expect(out.history).toEqual(s.phases.map((_, i) => i))
    expect(out.broken).toBe(out.possible)
    expect(out.frags).toBeGreaterThan(0)
    expect(out).toMatchObject({ state: 'CLEANUP', hp: 0, clear: true, save: 'untouched', resist: true })
    if (s.stage === 6 || s.stage === 10) expect(out.shifts).toBeGreaterThan(0)
    expect(out.reward).toBeUndefined()
  })
  for (const basic of s.stage === 10 ? [false, true] : [false])
    test(
      'boss assisted aim, live AI and stage powers ' + s.id + (basic ? ' · no ultimate' : ''),
      async ({ page }) => {
        test.setTimeout(240000)
        await page.routeWebSocket(/.*/, () => {})
        await page.goto('/?map=boss&god=1&stage=' + s.stage)
        const out = await page.evaluate((basic) => {
          const g = window.game,
            b = g.boss!,
            m = b.model,
            a = g.combat!.abilities,
            cam = g.view.camera,
            keys = g.input.keys,
            body = g.player.body
          g.loop.stop()
          let end = 0,
            shots = 0,
            moves = 0
          const delta = m.pos.clone(),
            forward = delta.clone(),
            q = g.view.heading.clone()
          for (let i = 0; i < 120 * 960 && !b.run && !g.campaign!.frozen; i++) {
            g.step()
            if (i % 18) continue
            const p = m.parts
              .filter((p) => p.hp && p.kind === 'weak')
              .sort(
                (x, y) =>
                  x.sphere.center.distanceTo(body.position) - y.sphere.center.distanceTo(body.position),
              )[0]
            const target = (b.exposed ? m.core : (p ?? m.core)).sphere
            delta.copy(target.center).sub(body.position)
            const range = delta.length() - target.radius
            keys.clear()
            const up = g.player.up
            const plane = delta.clone().projectOnPlane(up)
            if (plane.length() > 4) {
              forward.set(0, 0, -1).applyQuaternion(g.view.heading)
              q.setFromUnitVectors(forward, plane.normalize())
              g.view.heading.premultiply(q).normalize()
              keys.add('KeyW')
              moves++
            }
            if (range > 14 && i % 180 === 0) {
              const axis =
                Math.abs(delta.x) > Math.abs(delta.y)
                  ? Math.abs(delta.z) > Math.abs(delta.x)
                    ? 2
                    : 0
                  : Math.abs(delta.z) > Math.abs(delta.y)
                    ? 2
                    : 1
              const v = delta.getComponent(axis)
              g.shift(axis === 0 ? (v < 0 ? 2 : 3) : axis === 1 ? (v < 0 ? 0 : 1) : v < 0 ? 4 : 5)
            }
            if (i % 90 === 0 && range <= 15) {
              cam.position.copy(body.position)
              cam.lookAt(target.center)
              if (!basic && g.campaign!.has('collapse') && g.advanced!.gauge.full) g.advanced!.action('KeyX')
              else {
                a.action('Attack')
                a.action('Release')
                shots++
              }
            }
            if (i % 1800 === 0) end = b.hp
          }
          return {
            stage: b.spec.stage,
            hp: b.hp,
            secs: b.time,
            history: b.history,
            shots,
            moves,
            broken: b.broken,
            ultimate: b.ultimate,
            end,
            state: b.state,
            powers: g.stage!.cp.powers,
            zone: g.stage!.cp.zone,
          }
        }, basic)
        if (basic) expect(out.ultimate).toBe(0)
        console.log('assisted aiming', JSON.stringify(out))
        expect(out.powers).toEqual(unlocked(s.stage, out.zone))
        expect(out.hp).toBe(0)
        expect(out.history.length).toBe(s.phases.length)
      },
    )
}
test('boss field priority, armor, player hole, shield and ultimate', async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {})
  await page.goto('/?map=boss&stage=4&free=1&stop=1&gauge=100')
  const h = await page.evaluate(() => {
    const g = window.game,
      b = g.boss!,
      m = g.enemies!,
      a = g.advanced!,
      cam = g.view.camera
    g.loop.stop()
    const run = (n: number) => {
      for (let i = 0; i < n; i++) g.step()
    }
    run(4)
    const beam = b.phase.attacks[0]
    b.attacks.begin(beam)
    run(240)
    const hit = m.damage.health
    b.attacks.begin(beam)
    run(162)
    a.action('KeyC')
    run(45)
    const blocks = a.shield.blocks,
      after = m.damage.health
    a.shield.stop()
    g.player.body.position.set(0, 2, 10)
    g.player.body.velocity.setZero()
    run(8)
    const p = b.player.clone(),
      center = b.model.pos.clone()
    b.arena.field(p, 9, 0, 5, 1.8)
    run(2)
    const owner = g.physics.gravity.resolver.field(g.player.body)?.owner
    g.fields!.cast('zero', p, g.player.up)
    run(2)
    const priority = g.physics.gravity.resolver.field(g.player.body)?.kind
    g.fields!.clearPlayerFields()
    b.arena.clear()
    g.battle!.energy.value = 100
    g.fields!.cast('crush', center, g.player.up)
    run(90)
    const crush = b.max - b.hp
    cam.position.copy(g.player.body.position)
    cam.lookAt(center)
    g.fields!.targeting.depth = cam.position.distanceTo(center)
    g.battle!.energy.value = 100
    const old = b.hp
    a.action('KeyF')
    run(90)
    const hole = old - b.hp,
      slow = b.slow
    const start = b.hp
    a.action('KeyX')
    run(380)
    return {
      hit,
      blocks,
      after,
      owner,
      priority,
      crush,
      hole,
      slow,
      ult: b.ultimate,
      damage: start - b.hp,
      alive: b.live,
    }
  })
  console.log('boss skills', h)
  expect(h.hit).toBeLessThan(100)
  expect(h.hit).toBe(h.after)
  expect(h.blocks).toBeGreaterThan(0)
  expect(h).toMatchObject({ owner: -2, priority: 'zero', slow: true, ult: 1, alive: true })
  expect(Math.min(h.hole, h.crush, h.damage)).toBeGreaterThan(0)
})
