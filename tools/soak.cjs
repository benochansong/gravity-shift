// Real-time stability probe. Keep one assisted high-wave arena loaded, including its WebGL context.
const { chromium } = require('playwright')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const minutes = Number(process.argv[2] || 10)
assert.ok(Number.isInteger(minutes) && minutes >= 1 && minutes <= 180)
;(async () => {
  const b = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-precise-memory-info', '--enable-unsafe-swiftshader'],
  })
  const report = { minutes, chrome: b.version(), errors: [], samples: [] }
  try {
    const p = await b.newPage({ baseURL: 'http://127.0.0.1:5174', viewport: { width: 1280, height: 720 } })
    await p.routeWebSocket(/.*/, () => {})
    p.on('pageerror', (e) => report.errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') report.errors.push(m.text().slice(0, 180))
    })
    await p.goto('/')
    const ticket = await p.evaluate(async () => {
      const { fresh, key } = await import('/src/campaign/CampaignSaveSystem.ts')
      const { start } = await import('/src/progression/Modes.ts')
      const run = start('endless', 4)
      Object.assign(run, { round: 55, hp: 100, energy: 100 })
      const d = { ...fresh(), campaignClear: true, coreDefeated: true, finalEscape: true, run }
      localStorage.setItem(key, JSON.stringify(d))
      localStorage.setItem('gravity-shift.presentation.v1', JSON.stringify({ quality: 1, limit: 30 }))
      return run.token
    })
    await p.addInitScript(() => {
      const gpu = (window.gpu = {})
      for (const kind of ['Texture', 'Buffer', 'Program', 'Framebuffer', 'Renderbuffer', 'VertexArray']) {
        const proto = WebGL2RenderingContext.prototype
        const make = proto['create' + kind],
          drop = proto['delete' + kind],
          live = new WeakSet()
        gpu[kind] = 0
        proto['create' + kind] = function (...args) {
          const o = make.apply(this, args)
          if (o) {
            live.add(o)
            gpu[kind]++
          }
          return o
        }
        proto['delete' + kind] = function (o) {
          if (live.delete(o)) gpu[kind]--
          return drop.call(this, o)
        }
      }
      window.lost = false
      document.addEventListener('webglcontextlost', () => (window.lost = true), true)
    })
    const cdp = await p.context().newCDPSession(p)
    await p.goto('/?map=run&ticket=' + ticket)
    await p.keyboard.press('w')
    await p.evaluate(() => {
      const g = window.game,
        a = g.advanced,
        m = g.enemies
      if (g.trial.round !== 55) throw Error('wrong arena')
      g.loop.maxFPS = 30
      m.god = true
      const actions = (window.actions = { shifts: 0, hole: 0, ultimate: 0, replenished: 0, frames: 0 })
      const draw = g.draw.bind(g)
      g.draw = (...args) => {
        actions.frames++
        return draw(...args)
      }
      let index = 0
      window.exercise = setInterval(() => {
        index++
        if (g.paused || g.campaign.frozen) return
        if (m.units.size < 7 && m.waves.spawn.queue.length === 0) {
          m.waves.spawn.queue.push('Soldier', 'Drone', 'Guardian', 'Assassin')
          actions.replenished += 4
        }
        if (index % 4 === 1) {
          const old = g.physics.gravity.index
          g.shift((old + 1) % 6)
          if (old !== g.physics.gravity.index) actions.shifts++
        }
        g.battle.energy.value = 100
        if (index % 24 === 3 && !a.hole.running) {
          a.hole.cooldown = 0
          a.action('KeyF')
          if (a.hole.running) actions.hole++
        } else if (index % 24 === 14 && !a.collapse.running) {
          a.collapse.cooldown = 0
          a.gauge.fill()
          a.action('KeyX')
          if (a.collapse.running) actions.ultimate++
        } else if (index % 3 === 0) {
          g.combat.abilities.action('Attack')
          g.combat.abilities.action('Release')
        }
      }, 1000)
    })
    const start = Date.now()
    fs.mkdirSync('docs/release', { recursive: true })
    for (let n = 0; n <= minutes * 2; n++) {
      await p.waitForTimeout(Math.max(0, start + 30000 * n - Date.now()))
      await cdp.send('HeapProfiler.collectGarbage')
      const counters = await cdp.send('Memory.getDOMCounters')
      const heap = await cdp.send('Runtime.getHeapUsage')
      const sample = await p.evaluate(() => {
        const g = window.game,
          m = g.enemies,
          gl = g.renderer.gl
        return {
          time: +g.campaign.time.toFixed(1),
          actions: { ...window.actions },
          gpu: { ...window.gpu },
          lost: window.lost,
          frozen: g.campaign.frozen || g.paused,
          units: m.units.size,
          limit: m.limit,
          ...gl.info.memory,
          programs: gl.info.programs.length,
          shots: m.combat.count,
          bodies: g.physics.world.bodies.length,
          debris: g.destruction.debris.fragments.size,
          fields: g.fields.fields.length,
          voices: g.sound.active,
          sparks: g.presentation.sparks.active,
          canvas: document.querySelectorAll('canvas').length,
        }
      })
      Object.assign(sample, {
        wall: +((Date.now() - start) / 1000).toFixed(1),
        heapMiB: +(heap.usedSize / 1048576).toFixed(2),
        ...counters,
      })
      report.samples.push(sample)
      console.log(
        sample.wall,
        sample.time,
        sample.heapMiB,
        sample.gpu.Buffer,
        sample.textures,
        sample.jsEventListeners,
        sample.units,
      )
      fs.writeFileSync('docs/release/soak-' + minutes + 'm.json', JSON.stringify(report, null, 2) + '\n')
      assert.ok(
        !sample.lost &&
          !sample.frozen &&
          sample.canvas === 1 &&
          sample.units <= sample.limit &&
          sample.limit <= 30,
      )
      assert.equal(report.errors.length, 0)
    }
    await p.evaluate(() => clearInterval(window.exercise))
    const tail = report.samples.slice(1)
    assert.ok(tail.at(-1).time > minutes * 30)
    assert.ok(tail.at(-1).actions.ultimate >= minutes && tail.at(-1).actions.hole >= minutes)
    assert.ok(tail.at(-1).heapMiB < tail[0].heapMiB + 16)
    assert.ok(tail.at(-1).jsEventListeners <= tail[0].jsEventListeners + 8)
    for (const k of ['Framebuffer', 'Renderbuffer', 'Texture', 'Buffer', 'VertexArray', 'Program'])
      assert.ok(tail.at(-1).gpu[k] <= tail[0].gpu[k] + 32, k + ' growth')
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
