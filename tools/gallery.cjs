// Capture live WebGL scenes in an isolated development context. No player saves are used.
const { chromium } = require('playwright')
const fs = require('node:fs')
const assert = require('node:assert/strict')
;(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const p = await b.newPage({ baseURL: 'http://127.0.0.1:5174', viewport: { width: 1440, height: 900 } })
    await p.routeWebSocket(/.*/, () => {})
    const dir = 'docs/screenshots/'
    fs.mkdirSync(dir, { recursive: true })
    const shot = async (name, hide = false) => {
      if (hide) await p.addStyleTag({ content: 'body > :not(canvas){visibility:hidden!important}' })
      await p.waitForTimeout(450)
      await p.screenshot({ path: dir + name + '.jpg', quality: 88 })
      console.log('captured', name)
    }
    p.on('pageerror', (e) => console.error(e.message))
    await p.goto('/')
    if (!process.argv.includes('--surfaces')) await shot('menu')
    const level = async (id, zone = 0) => {
      const target = await p.evaluate(
        async ([id, zone]) => {
          const { fresh, key, checkpoint } = await import('/src/campaign/CampaignSaveSystem.ts')
          const { start } = await import('/src/progression/Modes.ts')
          const d = fresh()
          d.open = 10
          if (typeof id === 'number') {
            d.cp = checkpoint(id, zone)
            if (id === 10 && zone === 4) {
              d.coreDefeated = d.cp.formal = true
            }
          } else {
            d.campaignClear = d.coreDefeated = d.finalEscape = true
            d.run = start(id, 0)
            d.run.round = zone
            d.run.hp = d.run.energy = 100
          }
          localStorage.setItem(key, JSON.stringify(d))
          return d.run ? '/?map=run&ticket=' + d.run.token : '/?map=campaign'
        },
        [id, zone],
      )
      await p.goto(target)
      await p.evaluate(() => {
        const g = window.game
        g.loop.stop()
        g.campaign.skip()
        for (let j = 0; j < 92; j++) g.step()
        g.draw(1, 0.1)
      })
    }
    for (const axis of [2, 1]) {
      await level(1, 1)
      const reached = await p.evaluate((axis) => {
        const g = window.game
        g.shift(axis)
        for (let i = 0; i < 435; i++) {
          if (axis === 2 && i === 80) g.input.keys.add('KeyA')
          if (i === 290) g.input.clear()
          g.step()
          if (i % 8 === 0) g.draw(1, 0.065)
        }
        g.draw(1, 0.05)
        return g.physics.gravity.index === axis && g.player.grounded && g.player.model.visible
      }, axis)
      assert.ok(reached)
      await shot(axis === 2 ? 'wall' : 'ceiling')
    }
    if (process.argv.includes('--surfaces')) return
    for (const [id, z] of [
      [1, 0],
      [2, 2],
      [3, 1],
      [4, 2],
      [5, 1],
      [6, 1],
      [7, 3],
      [8, 1],
      [9, 2],
      [10, 3],
    ]) {
      await level(id, z)
      await shot('sector' + id, true)
    }
    await level(10, 4)
    const lines = await p.evaluate(() => {
      const g = window.game,
        c = g.campaign,
        s = g.stage
      for (const goal of c.objective.tasks) c.objective.completed.add(goal)
      g.player.body.position.set(...s.points.exit)
      g.player.body.velocity.setZero()
      g.step()
      g.draw(1, 0.1)
      return c.sequence
    })
    assert.equal(lines[0], 'A WORLD WITHOUT CHAINS')
    await shot('ending')
    const credits = await p.evaluate(() => {
      const g = window.game,
        c = g.campaign,
        lines = []
      for (let i = 0; i < 10000 && c.playing; i++) {
        g.step()
        if (i % 60 === 0) {
          g.draw(1, 0.1)
          lines.push(document.querySelector('#cinema b')?.textContent)
        }
      }
      return { lines: [...new Set(lines)], seen: c.s.data.endingSeen, clear: c.s.data.campaignClear }
    })
    console.log(credits)
    assert.ok(
      credits.seen && credits.clear && credits.lines.includes('THE LAWS OF REALITY BELONG TO NO ONE.'),
    )
    await p.goto('/')
    await p.locator('[data-tab="2"]').click()
    await p.locator('[data-cmd="13"]').click()
    await shot('skills')
    for (const [id, z] of [
      ['rush', 5],
      ['endless', 29],
      [4, 4],
      [7, 3],
    ]) {
      await level(id, z)
      if (id === 7)
        await p.evaluate(() => {
          const g = window.game
          g.destruction.blast(
            g.combat.abilities.impact.source('wave'),
            g.player.up.clone().set(8, 3, -12),
            16,
            1900,
          )
          for (let i = 0; i < 75; i++) g.step()
          g.draw(1, 0.1)
        })
      await shot(id === 4 ? 'boss' : id === 7 ? 'destruction' : id)
    }
    for (const [name, zone, code, n] of [
      ['suit', 'A', '', 160],
      ['hole', 'D', 'KeyF', 165],
      ['shield', 'D', 'KeyC', 100],
      ['collapse', 'D', 'KeyX', 300],
    ]) {
      await p.goto('/?map=visual&zone=' + zone)
      await p.evaluate(
        ([code, n]) => {
          const g = window.game
          g.loop.stop()
          if (code) g.advanced.action(code)
          for (let i = 0; i < n; i++) {
            g.step()
            if (i % 8 === 0) g.draw(1, 0.065)
          }
          g.draw(1, 0.05)
        },
        [code, n],
      )
      await shot(name, true)
    }
    await p.goto('/?map=combat')
    await p.evaluate(() => {
      const g = window.game
      g.loop.stop()
      g.reset()
      for (let i = 0; i < 90; i++) g.step()
      g.draw(1, 0.1)
    })
    await p.mouse.click(720, 450)
    await p.waitForFunction(() => !!document.pointerLockElement)
    await p.mouse.down({ button: 'right' })
    await p.evaluate(() => {
      const g = window.game
      if (!g.combat.abilities.held) throw Error('pull')
      for (let i = 0; i < 78; i++) g.step()
      g.draw(1, 0.1)
    })
    await p.mouse.click(720, 450)
    await p.evaluate(() => {
      const g = window.game
      if (!g.combat.abilities.cooldown.throw) throw Error('throw')
      for (let i = 0; i < 12; i++) g.step()
      g.draw(1, 0.08)
    })
    await shot('throw', true)
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
