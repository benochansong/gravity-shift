const { chromium } = require('playwright')
const fs = require('fs')
;(async () => {
  const id = process.argv[2]
  if (!['before', 'after'].includes(id)) throw Error('Use before or after')
  const dir = 'docs/visual/' + id
  fs.mkdirSync(dir, { recursive: true })
  const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const p = await b.newPage({ baseURL: 'http://127.0.0.1:5174', viewport: { width: 1280, height: 720 } })
    p.on('pageerror', (e) => console.error(e.message))
    p.on('console', (e) => {
      if (e.type() === 'error') console.error(e.text().slice(0, 400))
    })
    await p.routeWebSocket(/.*/, () => {})
    const results = {}
    for (const [name, stage, zone] of [
      ['menu', 0],
      ['player', 1, 0],
      ['unit', 2, 1],
      ['elite', 8, 1],
      ['city', 2, 2],
      ['sky', 7, 0],
      ['rift', 9, 1],
      ['warden', 3, -1],
      ['core', 10, -1],
      ['hole', 2, 2],
      ['collapse', 2, 2],
      ['debris', 2, 2],
    ]) {
      if (stage) {
        await p.evaluate(
          async ([s, z]) => {
            const { fresh, checkpoint, key } = await import('/src/campaign/CampaignSaveSystem.ts')
            const d = fresh()
            d.cp = checkpoint(s, z)
            d.open = 10
            d.settings.quality = 'HIGH'
            localStorage.setItem(key, JSON.stringify(d))
          },
          [stage, Math.max(zone, 0)],
        )
        await p.goto(zone < 0 ? '/?map=boss&god=1&stage=' + stage : '/?map=campaign')
        const result = await p.evaluate(async (name) => {
          const g = window.game,
            m = g.enemies,
            c = g.campaign,
            gl = g.renderer.gl,
            a = g.advanced
          const ready = performance.now()
          g.loop.stop()
          c.skip()
          m.god = true
          for (let i = 0; i < 5; i++) g.step()
          g.draw(1, 1 / 60)
          if (name === 'unit' || name === 'elite') {
            m.factory.create(
              name === 'unit' ? 'Soldier' : 'Guardian',
              m.player.clone().set(1.6, 1.4, 16),
              g.player.up,
            )
          }
          if (name === 'hole') {
            a.hole.center.set(0, 4, 8)
            a.hole.focus.copy(a.hole.center)
            a.hole.begin()
            a.hole.elapsed = 2
          }
          if (name === 'collapse') {
            a.gauge.value = 100
            a.action('KeyX')
            a.collapse.elapsed = 3.6
          }
          if (name === 'debris') {
            g.destruction.blast(
              g.combat.abilities.impact.source('wave'),
              m.player.clone().set(9, 2, 15),
              16,
              1600,
            )
          }
          for (let i = 0; i < (name === 'debris' ? 42 : 6); i++) g.step()
          for (let i = 0; i < 8; i++) g.draw(1, 1 / 60)
          if (name === 'player' || name === 'unit' || name === 'elite') {
            const cam = g.view.camera
            cam.position.set(1.2, 1.65, 17.6)
            cam.lookAt(0, 1.25, 20)
            if (name !== 'player') {
              cam.position.set(2.8, 1.8, 19.6)
              cam.lookAt(1.6, 1.15, 16)
            }
            gl.render(g.renderer.scene, cam)
          }
          await new Promise(requestAnimationFrame)
          return {
            ready,
            quality: document.getElementById('quality').value,
            calls: g.presentation?.pipeline.calls ?? gl.info.render.calls,
            tri: g.presentation?.pipeline.triangles ?? gl.info.render.triangles,
            heap: performance.memory?.usedJSHeapSize / 1048576,
          }
        }, name)
        results[name] = result
      } else await p.goto('/')
      await p.waitForTimeout(300)
      await p.screenshot({ path: dir + '/' + name + '.jpg', quality: 87 })
      if (['city', 'core', 'hole'].includes(name)) {
        const m = await p.evaluate(async () => {
          const g = window.game,
            gl = g.renderer.gl
          let n = 0,
            draw = 0
          const begin = performance.now()
          do {
            await new Promise(requestAnimationFrame)
            g.step()
            g.step()
            g.draw(1, 1 / 60)
            n++
            draw += g.presentation?.pipeline.calls ?? gl.info.render.calls
          } while (performance.now() - begin < 4500)
          const ms = (performance.now() - begin) / n
          return { fps: 1000 / ms, ms, draw: draw / n, heap: performance.memory?.usedJSHeapSize / 1048576 }
        })
        Object.assign(results[name], m)
      }
      console.log(name, results[name])
      fs.writeFileSync(dir + '/measurements.json', JSON.stringify(results, null, 2) + '\n')
    }
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
