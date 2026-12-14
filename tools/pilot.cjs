// Fixed-step assisted steering and aim. Real AI, stage abilities, incoming damage and energy costs.
const { chromium } = require('playwright')
const fs = require('node:fs')
const difficulty = process.argv[2] || 'EASY'
if (!['EASY', 'NORMAL', 'HARD', 'NIGHTMARE'].includes(difficulty)) throw Error('Unknown difficulty')
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ baseURL: 'http://127.0.0.1:5174' })
    page.setDefaultTimeout(60000)
    await page.routeWebSocket(/.*/, () => {})
    const results = []
    const spacing = process.argv.includes('--spacing')
    const guard = process.argv.includes('--guard')
    const charge = process.argv.includes('--charge')
    const flank = process.argv.includes('--flank')
    const sweep = process.argv.includes('--sweep')
    const distances = [3, 5, 2, 6, 3.5, 4.5, 2.5, 1.5, 5.5, 1]
    const stages = sweep
      ? distances.map(() => 3)
      : spacing || flank || charge || guard
        ? [3]
        : [3, 4, 6, 9, 10]
    for (const stage of stages) {
      await page.goto('/?map=boss&stage=' + stage + '&difficulty=' + difficulty)
      const evade = process.argv.includes('--evade')
      const out = await page.evaluate(
        ([difficulty, evade, flank, charge, guard, distance]) => {
          const g = window.game,
            b = g.boss,
            m = b.model,
            a = g.combat.abilities,
            cam = g.view.camera,
            keys = g.input.keys,
            body = g.player.body
          g.loop.stop()
          if (g.enemies.god || !b.ai || g.progress.difficulty !== difficulty) throw Error('pilot setup')
          let end = 0,
            shots = 0,
            moves = 0
          const delta = m.pos.clone(),
            forward = delta.clone(),
            q = g.view.heading.clone()
          for (let i = 0; i < 120 * 960 && !b.run && !g.campaign.frozen; i++) {
            g.step()
            if (g.enemies.god && !b.run) throw Error('invulnerability')
            if (i % 12) continue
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
            if (range < 10) keys.add(flank ? 'KeyA' : 'KeyD')
            if (plane.length() > distance) {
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
            if (guard && b.wind > 0.5 && !g.advanced.shield.active && !g.advanced.shield.cooldown) {
              g.handle('KeyC')
              g.handle('EndKeyC')
            }
            if (charge && i % 216 === 0 && range < 12) {
              keys.clear()
              keys.add('KeyW')
              g.handle('ShiftLeft')
            }
            if (
              evade &&
              b.state === 'ATTACK_WINDUP' &&
              b.until - b.time < 0.18 &&
              g.controller.remaining <= 0
            ) {
              keys.delete('KeyW')
              keys.add(flank ? 'KeyA' : 'KeyD')
              g.handle('ShiftLeft')
            }
            if (range <= 15) {
              cam.position.copy(body.position)
              cam.lookAt(target.center)
              if (g.campaign.has('collapse') && g.advanced.gauge.full) g.advanced.action('KeyX')
              else {
                if (!a.cooldown.wave || a.charging) {
                  a.action('Attack')
                  if (a.charge < 1) continue
                  a.action('ReleaseWave')
                } else if (!a.cooldown.push) {
                  a.action('Attack')
                  a.action('Release')
                } else continue
                shots++
              }
            }
            if (i % 1800 === 0) end = b.hp
          }
          return {
            stage: b.spec.stage,
            distance,
            playerHP: g.enemies.damage.health,
            taken: b.run?.taken ?? g.enemies.damage.taken,
            hp: b.hp,
            secs: b.time,
            history: b.history,
            shots,
            moves,
            broken: b.broken,
            ultimate: b.ultimate,
            end,
            state: b.state,
            powers: g.stage.cp.powers,
            zone: g.stage.cp.zone,
          }
        },
        [difficulty, evade, flank, charge, guard, sweep ? distances[results.length] : spacing ? 7 : 4],
      )
      if (stage !== out.stage) throw Error('stage ' + stage)
      results.push(out)
      console.log(stage, out.playerHP, out.hp, out.secs)
      fs.writeFileSync(
        'playwright-report/pilot-' +
          difficulty +
          (evade ? '-evade' : '') +
          (flank ? '-flank' : '') +
          (charge ? '-charge' : '') +
          (guard ? '-guard' : '') +
          (spacing ? '-spacing' : '') +
          (sweep ? '-sweep' : '') +
          '.json',
        JSON.stringify(results, null, 2) + '\n',
      )
      if (sweep && !out.hp) break
    }
    if (sweep ? results.every((r) => r.hp > 0) : results.some((r) => r.hp > 0)) process.exitCode = 1
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
