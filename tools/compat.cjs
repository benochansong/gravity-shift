// Development server on the Playwright port. Use fresh, isolated browser contexts.
const { chromium, firefox } = require('playwright')
const fs = require('node:fs')
;(async () => {
  const results = []
  for (const channel of ['chrome', 'msedge', 'firefox']) {
    const record = { channel, errors: [] }
    results.push(record)
    let browser
    try {
      browser =
        channel === 'firefox'
          ? await firefox.launch({ firefoxUserPrefs: { 'webgl.force-enabled': true } })
          : await chromium.launch({ channel, args: ['--enable-unsafe-swiftshader'] })
      record.version = browser.version()
      const context = await browser.newContext({
        baseURL: 'http://127.0.0.1:5174',
        viewport: { width: 1280, height: 720 },
      })
      const p = await context.newPage()
      p.setDefaultTimeout(12000)
      p.on('pageerror', (e) => record.errors.push(e.message))
      p.on('console', (m) => {
        if (m.type() === 'error') record.errors.push(m.text().slice(0, 120))
      })
      await p.goto('/?map=mastery')
      await p.waitForFunction(() => window.game)
      await p.waitForTimeout(800)
      record.initial = await p.evaluate(() => {
        const g = window.game
        return {
          webgl2: !!g.renderer.gl.getContext(),
          post: g.presentation.pipeline.active,
          voices: g.sound.active,
          track: g.sound.track,
        }
      })
      await p.mouse.click(640, 360)
      await p.waitForTimeout(350)
      record.lock = await p.evaluate(() => !!document.pointerLockElement)
      await p.mouse.move(680, 360)
      await p.mouse.down()
      await p.waitForTimeout(100)
      record.charge = await p.evaluate(() => window.game.combat.abilities.charging)
      await p.mouse.up()
      await p.keyboard.press('2')
      await p.keyboard.press('o')
      await p.setViewportSize({ width: 1366, height: 768 })
      await p.waitForTimeout(480)
      record.play = await p.evaluate(() => {
        const g = window.game
        return {
          gravity: g.physics.gravity.index,
          voices: g.sound.active,
          audio: g.sound.context?.state,
          aspect: g.view.camera.aspect,
          hud: document.body.dataset.hud,
        }
      })
      await p.keyboard.press('p')
      await p.evaluate(() =>
        document.addEventListener(
          'keydown',
          () => document.documentElement.requestFullscreen().catch(() => {}),
          { once: true },
        ),
      )
      await p.keyboard.press('a')
      await p.waitForTimeout(700)
      record.fullscreen = await p.evaluate(() => !!document.fullscreenElement)
      if (record.fullscreen) await p.evaluate(() => document.exitFullscreen())
      await p.waitForTimeout(550)
      await p.reload()
      await p.waitForFunction(() => window.game)
      record.persist = await p.evaluate(() => document.body.dataset.hud)
      const tab = await p.context().newPage()
      await tab.bringToFront()
      await p.waitForTimeout(300)
      record.tab = await p.evaluate(() => ({ hidden: document.hidden, paused: window.game.paused }))
      await tab.close()
    } catch (e) {
      record.errors.push(e.message.slice(0, 240))
    } finally {
      await browser?.close()
    }
    console.log(JSON.stringify(record))
    fs.writeFileSync('docs/quality/compat.json', JSON.stringify(results, null, 2) + '\n')
  }
})()
