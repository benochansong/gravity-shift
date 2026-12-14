import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
import type { Kind } from '../src/enemies/EnemyConfig'
declare global {
  interface Window {
    game: Game
  }
}

test('A E F M · ability lifecycle, insufficient funds, pause, emergency and ultimate', async ({ page }) => {
  await page.goto('/?map=mastery&zone=B')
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
    const c = g.battle!,
      adv = g.advanced!,
      shield = adv.shield,
      cam = g.view.camera
    const near = (x: number, y: number) => check(Math.abs(x - y) < 0.01, x + ' vs ' + y)

    m.mode = 1
    const e = spawn('Soldier')
    cam.lookAt(e.pos)
    a.action('Attack')
    a.action('Release')
    near(c.energy.value, 94)
    check(e.hp < 100 && a.cooldown.push > 0, 'actual push')
    a.action('Attack')
    a.action('Release')
    near(c.energy.value, 94)
    a.action('Attack')
    tick(180)
    a.action('Cancel')
    near(c.energy.spent, 6)
    a.action('Attack')
    tick(180)
    a.action('Release')
    near(c.energy.spent, 28)
    check(a.cooldown.wave > 0, 'wave cooldown')
    reset()
    const target = spawn('Guardian', 0, 1.5, 5)
    f.cast('zero', target.pos, vec(0, 0, 0))
    near(c.energy.value, 82)
    f.cast('local', target.pos, vec(0, 1, 0))
    near(c.energy.value, 67)
    check(target.hp === target.max, 'utility no direct damage')
    f.cast('crush', target.pos, vec(0, -1, 0), 1)
    near(c.energy.value, 37)
    tick(10)
    const hp = target.hp
    tick(35)
    check(hp < target.max && hp === target.hp, 'dot gap')
    tick(20)
    check(target.hp < hp, 'dot repeat')
    reset()
    const o = g.physics.objects[0]
    cam.lookAt(o.body.position.x, o.body.position.y, o.body.position.z)
    a.action('Pull')
    check(a.held, 'pull held')
    tick(120)
    near(c.energy.spent, 3)
    a.action('Attack')
    near(c.energy.spent, 11)
    check(a.cooldown.throw > 0, 'throw')
    reset()
    g.shift(1)
    near(c.energy.value, 97)
    g.shift(1)
    near(c.energy.value, 97)
    reset()
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }))
    near(c.energy.value, 92)
    reset()
    check(adv.hole.cast(), 'hole')
    near(c.energy.value, 60)
    check(!adv.hole.cast(), 'repeat')
    near(c.energy.value, 60)
    const captured = spawn('Guardian', adv.hole.focus.x, adv.hole.focus.y, adv.hole.focus.z)
    tick(70)
    check(captured.hp < captured.max, 'absorb tick')
    tick(210)
    adv.hole.cast()
    tick(5)
    check(adv.hole.releases === 1 && adv.hole.cooldown >= 0, 'burst')
    reset()
    check(shield.press(), 'activate')
    tick(120)
    near(c.energy.spent, 12)
    shield.press()
    tick(72)
    shield.release()
    near(c.energy.spent, 21.2)
    reset()
    c.energy.value = 10.12
    shield.press()
    tick(12)
    check(!shield.active && c.energy.value === 0, 'auto stop')
    a.action('Attack')
    a.action('Release')
    check(!a.cooldown.push, 'insufficient')
    g.shift(1)
    check(g.physics.gravity.index === 1, 'emergency')
    tick(40)
    g.shift(2)
    check(g.physics.gravity.index === 1, 'emergency cd')
    reset()
    c.energy.value = 0
    const boss = spawn('Guardian', 0, 1.5, 1)
    c.charge(100, 'test')
    adv.action('KeyX')
    check(adv.gauge.value === 0 && c.energy.spent === 0, 'ultimate cost')
    tick(790)
    check(
      adv.gauge.value === 0 && adv.collapse.cooldown > 0 && boss.hp < boss.max,
      'no feedback ' + adv.gauge.value,
    )
    reset()
    m.god = false
    c.energy.value = 33
    g.pause(true)
  })
  await page.waitForTimeout(850)
  expect(await page.evaluate(() => window.game.battle!.energy.value)).toBe(33)
})
test('B C D I N O · real contact intensity, armor, cells, debuffs, death and reuse', async ({ page }) => {
  await page.goto('/?map=mastery')
  const samples = await page.evaluate(() => {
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

    const samples = [12, 55, 140].map((mass) => {
      reset()
      m.mode = 1
      const target = spawn('Guardian', 0, 1.5, -4),
        o = g.physics.objects.find((o) => o.body.mass === mass)!
      o.body.position.set(0, 1.5, 0)
      o.body.velocity.set(0, 0, -19)
      o.body.aabbNeedsUpdate = true
      const src = a.impact.source('throw')
      a.impact.sources.set(o.body, src)
      tick(22)
      const ev = c.damage.recent.find((ev) => ev.target === target.body.id)
      check(ev?.motion && ev.final > 0, 'actual hit ' + mass)
      const hp = target.hp
      m.damage.hit(target, 90, 'duplicate', undefined, src)
      const next = target.hp
      m.damage.hit(target, 90, 'duplicate', undefined, src)
      check(target.hp === next && c.damage.duplicates > 0 && hp < target.max, 'dedup')
      return ev!.final
    })
    const list: Kind[] = [
      'Soldier',
      'Drone',
      'Guardian',
      'Anchor',
      'Assassin',
      'Reflector',
      'Nullifier',
      'Controller',
    ]
    for (const [i, k] of list.entries()) {
      reset()
      const e = spawn(k)
      e.recovery = 2
      e.shots = 1
      const point = [
        vec(0, 0.2, 1),
        vec(1, 0, 0),
        vec(0, 0, -1),
        vec(0, -1, 0),
        vec(0, 0, 1),
        vec(0, 0, -1),
        vec(0, 1, 0),
        vec(0, 0.2, 1),
      ][i].add(e.pos)
      m.damage.hit(e, 12, 'weak', point, a.impact.source('push'))
      check(c.damage.recent[0].critical && e.effects.weak > m.time, k)
    }
    reset()
    m.mode = 1
    const e = spawn('Guardian')
    m.damage.hit(e, 65, 'rear', e.pos.clone().add(vec(0, 0, -1)), a.impact.source('throw'))
    check(e.effects.armor === 8 && e.disable > 1, 'armor break')
    const end = e.stagger
    m.damage.hit(e, 10, 'repeat')
    check(e.stagger === end, 'stun protection')
    tick(1000)
    check(e.effects.armor < m.time && e.disable < m.time, 'expiry')
    reset()
    m.god = false
    c.receive(55, 'energy')
    near(m.damage.health, 50)
    c.cells.spawn(0, m.player)
    tick(2)
    near(m.damage.health, 70)
    c.cells.collect(1)
    near(m.damage.health, 100)
    c.energy.value = 0
    c.cells.collect(2)
    c.cells.collect(3)
    near(c.energy.value, 60)
    check(c.energy.boost > 0, 'overcharge')
    c.cells.collect(4)
    near(adv.gauge.value, 15)
    c.cells.collect(5)
    tick(45)
    c.receive(55, 'energy')
    check(m.damage.health > 60, 'armor module')
    tick(60)
    m.damage.hurt(100)
    tick(1)
    check(m.done, 'death')
    reset()
    near(m.damage.health, 100)
    return samples
  })
  console.log('impact by mass', samples)
  expect(samples[0]).toBeLessThan(samples[1])
  expect(samples[1]).toBeLessThanOrEqual(samples[2])
})
test('G H · swept projectile intercept, perfect timing, dodge and mitigation', async ({ page }) => {
  await page.goto('/?map=mastery&zone=B')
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
    const c = g.battle!,
      adv = g.advanced!,
      shield = adv.shield,
      cam = g.view.camera
    const near = (x: number, y: number) => check(Math.abs(x - y) < 0.01, x + ' vs ' + y)

    const e = spawn('Soldier', 0, 1, 1)
    shield.press()
    const block = [...shield.slots.keys()][0]
    block.position.set(0, 1, 6)
    block.aabbNeedsUpdate = true
    e.aim.copy(m.player)
    m.combat.shoot(e, 'bolt')
    for (let i = 0; i < 75; i++) m.combat.update()
    check(c.stats.blocks === 1 && adv.gauge.value === 3, 'perfect block')
    c.defense(true)
    check(c.stats.blocks === 1, 'duplicate block')
    m.god = false
    c.receive(40, 'gravity', e, true)
    check(m.damage.taken < 30 && m.damage.taken > 0, 'area leak')
    reset()
    m.god = false
    const s = spawn('Soldier', 0, 1, 6)
    s.aim.copy(m.player)
    m.combat.shoot(s, 'bolt')
    tick(23)
    g.input.keys.add('KeyD')
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }))
    tick(28)
    check(c.stats.dodges === 1 && m.damage.taken === 0, 'projectile dodge ' + c.stats.dodges)
    reset()
    c.dash()
    tick(60)
    check(c.stats.dodges === 0, 'empty dash')
  })
})
