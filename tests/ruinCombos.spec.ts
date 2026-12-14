import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
declare global {
  interface Window {
    game: Game
  }
}

test('G H L · throw reuse, shield, storm, zero and world combos with debris', async ({ page }) => {
  await page.goto('/?map=city&zone=C')
  const result = await page.evaluate(() => {
    const g = game
    g.loop.stop()
    g.reset()
    const d = g.destruction!,
      a = g.combat!.abilities,
      c = g.advanced!,
      m = g.fields!
    const tick = (n: number) => {
      while (n-- > 0) g.step()
    }
    const wave = () => {
      a.action('Attack')
      tick(180)
      a.action('Release')
      tick(10)
    }
    const key = (code: string) => {
      dispatchEvent(new KeyboardEvent('keydown', { code }))
      dispatchEvent(new KeyboardEvent('keyup', { code }))
    }
    const logs = []
    const report = () => {
      logs.push({
        awards: [...d.combat.combos],
        attacks: d.combat.attacks,
        pieces: d.debris.fragments.size,
        broken: d.combat.destroyed,
        points: d.combat.score,
      })
      g.reset()
    }
    const aim = (v: { x: number; y: number; z: number }) => g.view.camera.lookAt(v.x, v.y, v.z)
    const ball = g.physics.objects.find((o) => o.body.mass === 42)!
    tick(5)
    aim(ball.body.position)
    a.action('Pull')
    tick(100)
    const pulled = a.held === ball
    aim(g.city!.nodes[0].center)
    a.action('Attack')
    tick(28)
    const targets = [...d.debris.fragments.values()].filter((f) => f.node.role === 'wall')
    tick(40)
    for (const f of targets) {
      aim(f.o.body.position)
      a.action('Pull')
      if (a.held) break
    }
    const held = !!a.held
    report()
    wave()
    key('KeyC')
    tick(420)
    const blocks = c.shield.blocks
    const metal = [...c.shield.slots.keys()].filter((b) => d.debris.fragments.has(b)).length
    key('ShiftLeft')
    tick(15)
    c.action('KeyC')
    tick(62)
    c.action('EndKeyC')
    const shots = [...a.impact.sources.values()].filter((s) => s.ability === 'shield').length
    tick(350)
    report()
    wave()
    key('KeyF')
    tick(122)
    const caught = [...c.hole.targets].filter((b) => d.debris.fragments.has(b)).length
    tick(154)
    key('KeyF')
    tick(140)
    report()
    const base = g.player.up.clone().set(0, 2, 6)
    m.cast('zero', base, g.player.up)
    wave()
    tick(50)
    m.cast('crush', base, base.clone().setScalar(0), 1)
    tick(250)
    report()
    m.cast('local', base, g.player.up)
    wave()
    key('KeyF')
    tick(398)
    const gauge = c.gauge.value
    if (!c.gauge.full) c.gauge.fill()
    key('KeyX')
    tick(740)
    report()
    return { pulled, held, blocks, metal, caught, gauge, logs, shots }
  })
  console.log(JSON.stringify(result))
  expect(result.pulled && result.held).toBe(true)
  expect(result.caught).toBeGreaterThan(1)
  expect(result.blocks).toBeGreaterThan(0)
  expect(result.metal).toBeGreaterThan(0)
  for (const [i, name] of [
    'WALL BREAKER',
    'RUIN SHIELD',
    'DEBRIS STORM',
    'ZERO DESTRUCTION',
    'WORLD BREAKER',
  ].entries())
    expect(result.logs[i].awards).toContain(name)
})

test('J L · upward robot contact and a falling beam breaks the next support', async ({ page }) => {
  await page.goto('/?map=city&zone=B')
  const result = await page.evaluate(() => {
    const g = game
    g.loop.stop()
    g.reset()
    const d = g.destruction!,
      nodes = g.city!.nodes
    const tick = (n: number) => {
      while (n-- > 0) g.step()
    }
    g.shift(1)
    g.fields!.cast('crush', g.player.up.clone().set(0, 1, 2), g.player.up.clone().negate(), 0.4)
    tick(270)
    const sky = [...d.combat.combos],
      stat = [
        d.combat.detached,
        d.combat.attacks,
        d.combat.destroyed,
        ...[...d.debris.fragments.values()]
          .filter((f) => f.whole)
          .map((f) => [f.node.id, f.o.body.position.toString()]),
      ]
    g.reset()
    // Only the first connector is in range of the crush. The beam must cut the second one.
    g.fields!.cast('crush', g.player.up.clone().set(-2.9, 7.8, -7), g.player.up.clone().negate(), 0.21)
    tick(340)
    return {
      sky,
      stat,
      chain: d.collapse.chains,
      domino: [...d.combat.combos],
      hp: nodes.slice(-4).map((n) => n.hp),
    }
  })
  console.log(result)
  expect(result.sky).toContain('SKY COLLAPSE')
  expect(result.chain).toBeGreaterThan(0)
  expect(result.domino).toContain('GRAVITY DOMINO')
})
