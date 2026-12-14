import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
import type { Kind } from '../src/enemies/EnemyConfig'
declare global {
  interface Window {
    game: Game
  }
}
test('All 8 types under each global axis, real push, recovery, telegraph dodge and controller cargo', async ({
  page,
}) => {
  await page.goto('/?map=warzone')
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
    for (let i = 0; i < 6; i++) {
      reset()
      const units = kinds.map((k, j) => spawn(k, (j - 3) * 4, 13, -8))
      // Test the global response before allowing the assassin to choose an independent route.
      units[4].turnAt = 2
      g.physics.gravity.set(i)
      tick(50)
      for (const e of units) {
        const axis = g.physics.gravity.up
        if (e.anchored) {
          check(e.body.position.distanceTo(e.home) < 0.001, 'anchor')
          continue
        }
        const actual = vec(0, 1, 0).applyQuaternion(e.object.model.quaternion.copy(e.body.quaternion))
        check(actual.dot(axis) > 0.97 && e.gravity.dot(axis) < -9, 'axis ' + i + ' ' + e.kind)
        if (e.kind !== 'Drone') check(axis.dot(e.body.velocity) < -3, 'fall ' + e.kind)
      }
    }
    reset()
    const e = spawn('Soldier')
    tick(12)
    g.view.camera.lookAt(e.pos)
    a.action('Attack')
    a.action('Release')
    tick(2)
    check(e.state === 'STAGGER' && e.hp < 100, 'push')
    const hp = e.hp
    a.action('Attack')
    a.action('Release')
    check(e.hp === hp, 'cooldown')
    tick(86)
    check(e.state !== 'STAGGER', 'recover')
    reset()
    m.god = false
    const soldier = spawn('Soldier')
    for (let i = 0; i < 180 && !soldier.attack; i++) tick(1)
    check(soldier.attack === 'bolt', 'windup')
    b.position.x = 5
    tick(144)
    check(soldier.shots === 1 && m.damage.health === 100, 'sidestep')
    reset()
    const c = spawn('Controller', 0, 1.2, 5)
    c.special = 100
    c.shots = 1
    c.ready = 0
    tick(100)
    check(c.cargo, 'cargo secured')
    tick(150)
    check(m.combat.thrown.size > 0 || c.shots === 2, 'cargo launched')
  })
})
