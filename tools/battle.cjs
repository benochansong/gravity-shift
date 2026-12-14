// Run against Vite with no other tests active. Each trial gets a fresh checkpoint.
const { chromium } = require('playwright')
const fs = require('node:fs')
;(async () => {
  const compare = ['before', 'bounded', 'after', 'hd', 'city', 'portal', 'trace'].find((x) =>
    process.argv.includes('--' + x),
  )
  const release = !!compare || process.argv.includes('--release')
  if (release) fs.mkdirSync('docs/release', { recursive: true })
  const profile = process.argv.includes('--stages')
  const hd = compare === 'hd' || process.argv.includes('--1080')
  const quality = process.argv.includes('--quality')
  const highOnly = !!compare || process.argv.includes('--high')
  const b = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader', '--enable-precise-memory-info'],
  })
  const report = { chrome: b.version(), samples: [] }
  try {
    const viewport = hd ? { width: 1920, height: 1080 } : { width: 1280, height: 720 }
    const p = await b.newPage({ baseURL: 'http://127.0.0.1:5174', viewport })
    await p.routeWebSocket(/.*/, () => {})
    p.on('pageerror', (e) => console.error(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text().slice(0, 300))
    })
    if (compare)
      await p.addInitScript(() => {
        let state = 42015
        Math.random = () => ((state = Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
      })
    await p.goto('/')
    const scenarios =
      compare === 'city'
        ? Array.from({ length: 3 }, () => [2, 2, 2])
        : compare === 'portal'
          ? [[9, 2, 2]]
          : profile
            ? [
                [1, 0, 2],
                [2, 2, 2],
                [4, 2, 2],
                [6, 1, 2],
                [7, 3, 2],
                [9, 2, 2],
                [10, 3, 2],
              ]
            : highOnly || hd
              ? Array.from({ length: 3 }, () => ['battle', 1, hd ? 1 : 2])
              : [
                  ['battle', 1, 0],
                  ['battle', 1, 1],
                  ['battle', 1, 2],
                  ['rush', 1, 2],
                  ['endless', 29, 2],
                  ['rush', 5, 2],
                  ['endless', 49, 2],
                ]
    for (const [mode, round, q] of scenarios) {
      const target = await p.evaluate(
        async ([mode, round, q]) => {
          localStorage.setItem('gravity-shift.presentation.v1', JSON.stringify({ quality: q }))
          if (mode === 'battle') return '/?map=visual&zone=E'
          const { fresh, key, checkpoint } = await import('/src/campaign/CampaignSaveSystem.ts')
          const { start } = await import('/src/progression/Modes.ts')
          if (typeof mode === 'number') {
            const save = {
              ...fresh(),
              cp: checkpoint(mode, round),
              open: mode,
              seen: [mode + '-' + round, mode + '-' + round + '-boss'],
            }
            localStorage.setItem(key, JSON.stringify(save))
            return '/?map=campaign'
          }
          const run = start(mode, 0)
          Object.assign(run, { hp: 100, energy: 100, round })
          const save = { ...fresh(), campaignClear: true, coreDefeated: true, finalEscape: true, run }
          save.settings.quality = ['LOW', 'MEDIUM', 'HIGH'][q]
          localStorage.setItem(key, JSON.stringify(save))
          return '/?map=run&ticket=' + run.token
        },
        [mode, round, q],
      )
      await p.goto(target)
      await p.keyboard.press('w')
      const stats = await p.evaluate(
        async ([mode, q, releaseMetrics, probe]) => {
          const g = window.game,
            m = g.enemies,
            p = g.presentation,
            pipe = p.pipeline,
            gl = g.renderer.gl
          const ctx = gl.getContext(),
            ext = ctx.getExtension('WEBGL_debug_renderer_info')
          const renderer = ext && ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL)
          const ready = performance.now()
          if (
            !m ||
            pipe.quality !== q ||
            (typeof mode === 'string' && mode !== 'battle' && g.trial?.kind !== mode)
          )
            throw Error('trial setup')
          m.god = true
          if (mode === 'battle') {
            const { kinds } = await import('/src/enemies/EnemyConfig.ts')
            m.waves.spawn.queue.push(...kinds, ...kinds, ...kinds)
          }
          const parts = {},
            stages = typeof mode === 'number'
          let meshes = 0,
            lights = 0,
            shots = 0,
            triangles = 0,
            bodies = 0
          if (stages) {
            if (g.stage.stage.id !== mode) throw Error('stage')
            g.campaign.skip()
          }
          if (stages || releaseMetrics) {
            for (const [obj, key, label] of [
              [g.fields, 'before', 'fields'],
              [g.flight, 'update', 'flightHUD'],
              [g.battle.hud, 'update', 'combatHUD'],
              [g.boss, 'tick', 'boss'],
              [m, 'contacts', 'contacts'],
              [g.destruction, 'contacts', 'destructionContacts'],
              [pipe, 'render', 'renderCPU'],
            ]) {
              if (!obj) continue
              parts[label] = 0
              const f = obj[key].bind(obj)
              obj[key] = (...args) => {
                const t = performance.now()
                const v = f(...args)
                parts[label] += performance.now() - t
                return v
              }
            }
          }
          const times = []
          let worst = 0,
            worstAt = 0,
            worstPhase = 0
          const portals = probe && g.stage.late.portals
          let last = 0,
            draw = 0,
            physics = 0,
            ai = 0,
            peakParticles = 0,
            peakAI = 0,
            peakDebris = 0,
            heapPeak = 0,
            voices = 0
          const now = () => performance.now()
          await new Promise((r) => setTimeout(r, 1100))
          for (const k in parts) parts[k] = 0
          if (stages) {
            if ([1, 4].includes(mode)) g.input.keys.add('KeyW')
            if (mode === 4) g.shift(1)
            if (mode === 9) {
              if (probe) m.waves.spawn.queue.push('Soldier', 'Drone', 'Guardian', 'Assassin')
              g.fields.cast('zero', g.player.model.position.clone(), g.player.up.clone(), 1)
              g.fields.cast(
                'local',
                g.player.model.position.clone().addScaledVector(g.player.up, 5),
                g.player.up.clone(),
                1,
              )
            }
            if ([2, 7].includes(mode))
              g.destruction.blast(
                g.combat.abilities.impact.source('wave'),
                g.player.up.clone().set(8, 3, -12),
                16,
                1900,
              )
          }
          const dropped = g.loop.droppedSeconds || 0
          const start = (last = now())
          let phase = 0,
            holeFrames = 0,
            collapseFrames = 0
          while (last - start < (mode === 6 ? 15500 : stages ? 4800 : 12000)) {
            await new Promise(requestAnimationFrame)
            const t = now()
            if (t - last > worst) {
              worst = t - last
              worstAt = t - start
              worstPhase = phase
            }
            if (portals && portals.progress < 2 && t - start > 700 + 1900 * portals.progress) {
              const body = g.player.body
              body.position.copy(portals.gate)
              body.velocity.setZero()
              body.aabbNeedsUpdate = true
              body.wakeUp()
            }
            times.push(t - last)
            last = t
            if (stages || releaseMetrics) {
              if (stages && t - start > 1900) g.input.keys.clear()
              triangles += pipe.triangles
              shots = Math.max(shots, m.combat.count)
              bodies = Math.max(bodies, g.physics.world.bodies.length)
              if (times.length % 20 === 1) {
                let l = 0,
                  n = 0
                g.renderer.scene.traverseVisible((o) => {
                  if (o.isMesh) n++
                  if (o.isLight) l++
                })
                meshes = Math.max(meshes, n)
                lights = Math.max(lights, l)
              }
            }
            if (g.advanced?.hole.running) holeFrames++
            if (g.advanced?.collapse.running) collapseFrames++
            draw += pipe.calls
            physics += m.physicsMs
            ai += m.aiMs
            peakParticles = Math.max(peakParticles, p.sparks.active)
            peakAI = Math.max(peakAI, m.units.size)
            peakDebris = Math.max(peakDebris, g.destruction.debris.fragments.size)
            voices = Math.max(voices, g.sound.active)
            heapPeak = Math.max(heapPeak, performance.memory?.usedJSHeapSize || 0)
            if (mode === 'battle' && phase === 0 && t - start >= 2400) {
              const pos = g.player.up.clone().set(8, 3, -12)
              g.destruction.blast(g.combat.abilities.impact.source('wave'), pos, 16, 1900)
              g.advanced.action('KeyF')
              phase++
            }
            if (mode === 'battle' && phase === 1 && t - start >= 5000) {
              g.advanced.gauge.fill()
              g.advanced.action('KeyX')
              phase++
            }
          }
          const frames = times.length
          times.sort((a, b) => a - b)
          for (const k in parts) parts[k] /= frames
          const summary = {
            ...(stages || releaseMetrics
              ? { ...parts, lights, meshes, shots, bodies, triangles: triangles / frames }
              : {}),
            renderer,
            droppedSeconds: (g.loop.droppedSeconds || 0) - dropped,
            holeFrames,
            collapseFrames,
            ready,
            frames,
            fps: (1000 * frames) / (last - start),
            ms: (last - start) / frames,
            over50: times.filter((x) => x > 50).length,
            worst,
            worstAt,
            worstPhase,
            ...(portals ? { crossings: portals.progress } : {}),
            p99: times[Math.ceil(0.99 * frames) - 1],
            calls: draw / frames,
            physics: physics / frames,
            ai: ai / frames,
            peakParticles,
            peakAI,
            peakDebris,
            voices,
            heapPeak: heapPeak / 1048576,
            width: gl.domElement.width,
            track: g.sound.track,
            paused: g.paused || !!g.campaign?.mode?.paused,
          }
          return Object.fromEntries(
            Object.entries(summary).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(3) : v]),
          )
        },
        [mode, q, release, compare === 'portal'],
      )
      const { renderer, ...result } = stats
      if (compare === 'portal' && (stats.crossings !== 2 || !stats.peakAI || stats.paused))
        throw Error(JSON.stringify(stats))
      report.renderer = renderer
      report.samples.push({ mode, round, q, ...result })
      console.log(mode, round, q, result.fps, result.p99, result.peakAI, result.peakDebris, result.paused)
      fs.writeFileSync(
        compare
          ? 'docs/release/rc2-' + compare + '.json'
          : release
            ? 'docs/release/' + (hd ? 'medium1080' : profile ? 'stages' : 'battle') + '.json'
            : hd
              ? 'docs/quality/medium1080.json'
              : profile
                ? 'docs/quality/stages.json'
                : quality
                  ? 'docs/quality/after.json'
                  : highOnly
                    ? 'docs/visual/high.json'
                    : 'docs/visual/battle.json',
        JSON.stringify(report, null, 2) + '\n',
      )
    }
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
