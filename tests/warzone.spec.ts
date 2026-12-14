import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
import type { Kind } from '../src/enemies/EnemyConfig'
declare global {
  interface Window {
    game: Game
  }
}
test('A–D · autonomous attacks, six faces, sight, pursuit, drone and personal gravity', async ({ page }) => {
  await page.goto('/?map=warzone')
  const results = await page.evaluate(() => {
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

    const kinds: Kind[] = [
      'Soldier',
      'Drone',
      'Guardian',
      'Anchor',
      'Assassin',
      'Reflector',
      'Nullifier',
      'Controller',
    ]
    const samples = kinds.map((k) => {
      reset()
      const e = spawn(
        k,
        0,
        k === 'Guardian' ? 1.51 : k === 'Drone' ? 4 : 1,
        k === 'Guardian' ? 8 : k === 'Soldier' ? -6 : 4,
      )
      const states = new Set<string>()
      let moves = 0
      for (let i = 0; i < 1100; i++) {
        tick(1)
        states.add(e.state)
        moves = Math.max(moves, e.home.distanceTo(e.pos))
      }
      const hp = e.hp
      m.damage.hit(e, 2000, 'first')
      m.damage.hit(e, 2000, 'first')
      tick(4)
      check(m.kills === 1 && !m.units.size && d.debris.fragments.size > 0, k + ' death')
      return [k, e.shots, moves, hp, states.has('ATTACK_WINDUP'), e.special]
    })
    const axes = []
    for (let i = 0; i < 6; i++) {
      reset()
      const e = spawn('Soldier', 0, 1, 0)
      e.ready = 99
      tick(5)
      g.physics.gravity.set(i)
      tick(440)
      const up = vec(0, 1, 0).applyQuaternion(e.object.model.quaternion.copy(e.body.quaternion))
      axes.push([
        i,
        e.grounded,
        e.up.dot(g.physics.gravity.up),
        up.dot(e.up),
        e.pos.toArray().map(Math.round),
      ])
      check(
        e.grounded && up.dot(e.up) > 0.95 && e.up.dot(g.physics.gravity.up) > 0.99,
        'gravity ' + JSON.stringify(axes),
      )
    }
    reset()
    const assassin = spawn('Assassin', 0, 1, -5)
    let wall = false,
      ceiling = false
    for (let i = 0; i < 960; i++) {
      tick(1)
      wall ||= Math.abs(assassin.pos.x) > 28 && assassin.grounded
      ceiling ||= assassin.pos.y > 25 && assassin.grounded
    }
    check(g.physics.gravity.index === 0, 'personal gravity')
    reset()
    const scout = spawn('Soldier', 0, 1, -20)
    check(!m.perception.observe(scout), 'out of range')
    check(!m.perception.clear(vec(13, 1, 8), vec(13, 1, 0)), 'blocked sight')
    m.perception.hear(scout.pos, 2)
    tick(24)
    check(scout.plan === 'INVESTIGATE', 'sound memory')
    reset()
    const drone = spawn('Drone', 0, 3, 5)
    f.cast('zero', drone.pos, vec(0, 0, 0))
    tick(14)
    check(drone.state === 'ZERO_GRAVITY', 'zero flight')
    return { samples, axes, wall, ceiling }
  })
  console.log(JSON.stringify(results))
  expect(results.samples.every((r) => r[1] > 0 && r[4])).toBeTruthy()
  expect(results.samples[0][2]).toBeGreaterThan(3)
  expect(results.samples[1][2]).toBeGreaterThan(3)
  expect(results.wall && results.ceiling).toBeTruthy()
})
test('E–M · armor, attachment, directional shield, interference, arbitration, capture, orbital block, path invalidation, roles', async ({
  page,
}) => {
  await page.goto('/?map=warzone&zone=C')
  await page.evaluate(() => {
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

    const heavy = spawn('Guardian', 0, 1.5, 6)
    m.damage.hit(heavy, 60, 'core', heavy.pos.clone().add(vec(0, 0, 1)))
    m.damage.hit(heavy, 60, 'back', heavy.pos.clone().sub(vec(0, 0, 1)))
    check(heavy.resist < 0.4 && heavy.plates[1] === 0, 'plates')
    reset()
    const mount = spawn('Anchor')
    m.damage.hit(mount, 70, 'mount')
    check(!mount.anchored && a.target.light(mount.object), 'mount hp')
    reset()
    const n = g.city!.nodes.find((n) => n.name === '포탑 받침')!
    const anchor = m.factory.create('Anchor', vec(0, 3.95, 0), vec(0, 1, 0), n.id)
    const scout = spawn('Soldier', 0, 1, -6)
    scout.heardUntil = 10
    scout.last.copy(m.player)
    tick(60)
    const old = m.graph.revision,
      search = m.graph.searches
    d.hit(n, { amount: 1000, id: 'test', point: n.center, direction: vec(1, 0, 0), depth: 0 })
    tick(100)
    check(!anchor.anchored && anchor.body.mass > 0, 'support detach')
    check(
      m.graph.revision > old && m.graph.searches > search && !scout.path.some((w) => w.structure === n.id),
      'path invalidation',
    )
    reset()
    m.god = false
    const r = spawn('Reflector')
    tick(105)
    check(r.specialEnd > m.time, 'shield')
    const src = a.impact.source('push')
    const reflected = m.damage.direct(r.body, src, 1)
    m.damage.direct(r.body, src, 1)
    check(reflected === 0 && m.damage.taken === 8 && r.hp === 160, 'reflect front')
    r.shield.set(1, 0, 0)
    m.damage.direct(r.body, a.impact.source('push'), 1)
    check(r.hp < 160, 'flank')
    tick(420)
    check(r.special > m.time && r.specialEnd < m.time, 'reflect cooldown')
    reset()
    const jammer = spawn('Nullifier', 0, 1, 6)
    tick(110)
    check(m.suppressed && m.damage.direct(jammer.body, a.impact.source('wave'), 1) === 0.6, 'suppression')
    g.shift(3)
    check(g.physics.gravity.index === 3, 'essential shift')
    reset()
    const controller = spawn('Controller')
    tick(320)
    check(
      f.fields.some((x) => x.hostile && x.radius === 7),
      'cast enemy field',
    )
    const own = f.cast('local', m.player, vec(0, 1, 0))
    tick(2)
    check(g.physics.gravity.resolver.field(b) === own, 'local priority')
    m.remove(controller)
    check(!f.fields.some((x) => x.hostile), 'cleanup')
    reset()
    const drone = spawn('Drone', 0, 4, 5)
    const h = g.advanced!.hole
    h.center.copy(drone.pos)
    h.focus.copy(h.center)
    h.begin()
    tick(50)
    check(drone.state === 'CAPTURED' && drone.steer.length() === 0 && drone.shots === 0, 'black hole')
    reset()
    const shooter = spawn('Soldier', 0, 1, 1)
    const shield = g.advanced!.shield
    check(shield.press(), 'shield cast')
    const block = [...shield.slots.keys()][0]
    block.position.set(0, 1, 6)
    block.aabbNeedsUpdate = true
    shooter.aim.copy(m.player)
    m.combat.shoot(shooter, 'bolt')
    for (let i = 0; i < 75; i++) m.combat.update()
    check(shield.blocks === 1 && m.combat.count === 0, 'orbital object intercept')
    reset()
    spawn('Soldier', -2, 1, 5)
    spawn('Guardian', 0, 1.5, 7)
    spawn('Drone', 3, 5, 6)
    spawn('Nullifier', -5, 1, 6)
    let roles = new Set<string>()
    for (let i = 0; i < 520; i++) {
      tick(1)
      let melee = 0
      for (const e of m.units.values()) {
        if (e.role) roles.add(e.role)
        if (e.rush > m.time || ['dash', 'charge', 'slam', 'strike'].includes(e.attack ?? '')) melee++
      }
      check(melee <= 2, 'melee budget')
    }
    check(roles.size >= 4, 'roles ' + [...roles])
  })
})
