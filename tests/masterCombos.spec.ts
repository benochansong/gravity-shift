import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
import type { Kind } from '../src/enemies/EnemyConfig'
declare global {
  interface Window {
    game: Game
  }
}
test('K O · ten sequences via real ability, destruction and damage handlers with controlled collision inputs', async ({
  page,
}) => {
  await page.goto('/?map=mastery&zone=C')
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
    const c = g.battle!,
      adv = g.advanced!,
      shield = adv.shield,
      cam = g.view.camera
    const near = (x: number, y: number) => check(Math.abs(x - y) < 0.01, x + ' vs ' + y)

    const start = () => {
      reset()
      m.mode = 1
    }
    const impact = { mass: 120, speed: 28, relative: 28, material: 1 }
    const results: string[][] = []
    const record = () => {
      results.push(c.combo.awards.slice())
      start()
    }
    const kill = (e: ReturnType<typeof spawn>, src: ReturnType<typeof a.impact.source>, type = 'impact') =>
      m.damage.hit(e, 0, 'contact' + src.id, e.pos.clone(), src, impact, type as 'impact')
    const cut = (x: number, src = a.impact.source('wave')) => {
      const n = g.city!.nodes.find((n) => n.role === 'column' && n.center.x === x)!
      d.hit(n, {
        id: 'test' + x,
        source: src,
        amount: 1000,
        point: n.center,
        direction: vec(0, 1, 0),
        depth: 0,
      })
      tick(5)
      check(n.removed, 'support cut')
    }
    start()
    const heavy = spawn('Guardian', 0, 2, 4)
    g.shift(1)
    tick(66)
    const crush = f.cast('crush', heavy.pos, vec(0, -1, 0), 0.5)!
    tick(4)
    check(crush.targets.has(heavy.body), 'downward crush')
    kill(heavy, a.impact.sources.get(heavy.body)!)
    record()
    const air = spawn('Soldier', 0, 6, -3)
    const ball = g.physics.objects[0]
    c.dash()
    cam.lookAt(ball.body.position.x, ball.body.position.y, ball.body.position.z)
    a.action('Pull')
    check(a.held === ball, 'pull')
    a.action('Attack')
    air.body.position.y += 0.5
    kill(air, a.impact.sources.get(ball.body)!)
    record()
    spawn('Soldier', -1, 2, 5)
    spawn('Soldier', 1, 2, 5)
    f.cast('zero', vec(0, 3, 5), vec(0, 0, 0))
    tick(5)
    a.action('Attack')
    a.chargeTime = 1.5
    a.action('Release')
    record()
    const reversed = spawn('Soldier')
    g.shift(1)
    tick(76)
    g.shift(0)
    kill(reversed, a.impact.source('shift'), 'debris')
    record()
    const fire = () => {
      shield.press()
      shield.hold = 1
      const p = [...shield.slots.keys()][0]
      shield.release()
      const src = a.impact.sources.get(p)!
      check(src?.ability === 'shield', 'volley source')
      return src
    }
    const shooter = spawn('Soldier', 0, 1, 1)
    shield.press()
    const block = [...shield.slots.keys()][0]
    block.position.set(0, 1, 6)
    block.aabbNeedsUpdate = true
    shooter.aim.copy(m.player)
    m.combat.shoot(shooter, 'bolt')
    for (let i = 0; i < 80; i++) m.combat.update()
    kill(shooter, fire())
    record()
    const burst = () => {
      const h = adv.hole
      h.center.set(0, 4, 1)
      h.focus.copy(h.center)
      h.begin()
      tick(16)
      check(h.targets.size >= 2, 'mass')
      h.elapsed = 6.6
      tick(1)
      return h.source!
    }
    const src = burst()
    src.count = 3
    c.chain(src)
    record()
    const sky = spawn('Soldier', 3, 2, 2)
    g.shift(1)
    const source = a.impact.source('wave')
    cut(-7, source)
    kill(sky, source, 'structural')
    record()
    const wall = g.city!.nodes.find((n) => n.role === 'wall')!
    d.hit(wall, {
      amount: 500,
      id: 'wall',
      source: a.impact.source('wave'),
      point: wall.center,
      direction: vec(0, 1, 0),
      depth: 0,
    })
    tick(3)
    b.position.set(wall.center.x, 1, wall.center.z + 4)
    tick(2)
    shield.press()
    c.dash()
    const salvo = fire()
    kill(spawn('Soldier', 4), salvo)
    kill(spawn('Drone', 5, 3), salvo)
    record()
    cut(-7)
    const explosion = burst()
    const remaining = g.city!.nodes.find((n) => n.role === 'column' && !n.removed)
    if (remaining) cut(remaining.center.x, explosion)
    tick(6)
    record()
    spawn('Soldier', -1, 1, 2)
    spawn('Soldier', 1, 1, 2)
    f.cast('zero', vec(0, 1, 2), vec(0, 0, 0))
    tick(5)
    f.cast('local', vec(0, 1, 12), vec(0, 1, 0))
    tick(5)
    adv.hole.center.set(0, 4, 1)
    adv.hole.focus.copy(adv.hole.center)
    adv.hole.begin()
    tick(8)
    adv.gauge.fill()
    adv.action('KeyX')
    tick(565)
    record()
    return results
  })
  console.log('combos', results)
  const expected = [
    'GRAVITY HAMMER',
    'ORBITAL STRIKE',
    'ZERO BOMB',
    'REVERSE EXECUTION',
    'PERFECT COUNTER',
    'BLACK HOLE STORM',
    'SKY COLLAPSE',
    'DEBRIS APOCALYPSE',
    'WORLD BREAKER',
    'TOTAL GRAVITY COLLAPSE',
  ]
  results.forEach((list, i) => expect.soft(list).toContain(expected[i]))
})
