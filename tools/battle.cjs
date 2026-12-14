// Run against Vite with no other tests active. Each trial gets a fresh checkpoint.
const { chromium } = require('playwright')
const fs = require('node:fs')
;(async () => {
  const highOnly = process.argv.includes('--high')
  const b = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader', '--enable-precise-memory-info'],
  })
  const report = { chrome: b.version(), samples: [] }
  try {
    const p = await b.newPage({ baseURL: 'http://127.0.0.1:5174', viewport: { width: 1280, height: 720 } })
    await p.routeWebSocket(/.*/, () => {})
    p.on('pageerror', (e) => console.error(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text().slice(0, 300))
    })
    await p.goto('/')
    const scenarios = highOnly
      ? Array.from({ length: 3 }, () => ['battle', 1, 2])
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
          const { fresh, key } = await import('/src/campaign/CampaignSaveSystem.ts')
          const { start } = await import('/src/progression/Modes.ts')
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
        async ([mode, q]) => {
          const g = window.game,
            m = g.enemies,
            p = g.presentation,
            pipe = p.pipeline,
            gl = g.renderer.gl
          const ctx = gl.getContext(),
            ext = ctx.getExtension('WEBGL_debug_renderer_info')
          const renderer = ext && ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL)
          const ready = performance.now()
          if (!m || pipe.quality !== q || (mode !== 'battle' && g.trial?.kind !== mode))
            throw Error('trial setup')
          m.god = true
          if (mode === 'battle') {
            const { kinds } = await import('/src/enemies/EnemyConfig.ts')
            m.waves.spawn.queue.push(...kinds, ...kinds, ...kinds)
          }
          const times = []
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
          const start = (last = now())
          let phase = 0
          while (last - start < 12000) {
            await new Promise(requestAnimationFrame)
            const t = now()
            times.push(t - last)
            last = t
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
          const summary = {
            renderer,
            ready,
            frames,
            fps: (1000 * frames) / (last - start),
            ms: (last - start) / frames,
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
        [mode, q],
      )
      const { renderer, ...result } = stats
      report.renderer = renderer
      report.samples.push({ mode, round, q, ...result })
      console.log(mode, round, q, result.fps, result.p99, result.peakAI, result.peakDebris, result.paused)
      fs.writeFileSync(
        highOnly ? 'docs/visual/high.json' : 'docs/visual/battle.json',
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
