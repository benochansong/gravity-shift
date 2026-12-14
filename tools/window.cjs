const { chromium, webkit } = require('playwright')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { version } = require('../package.json')
const baseURL = 'http://127.0.0.1:4173/gravity-shift/'
async function probe(channel) {
  const apple = channel === 'webkit'
  const headed = process.argv.includes('--headed') && !apple
  const browser = apple
    ? await webkit.launch()
    : await chromium.launch({
        channel,
        headless: !headed,
        ignoreDefaultArgs: [
          '--disable-backgrounding-occluded-windows',
          '--disable-renderer-backgrounding',
          '--disable-background-timer-throttling',
          '--disable-back-forward-cache',
        ],
      })
  const r = { channel, version: browser.version(), headed, errors: [] }
  try {
    const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 720 } })
    const p = await context.newPage()
    p.setDefaultTimeout(45000)
    p.on('pageerror', (e) => r.errors.push(e.message))
    await p.addInitScript(() => {
      window.states = []
      document.addEventListener('visibilitychange', () => window.states.push(document.visibilityState))
      if (!window.AudioContext) return
      const create = AudioContext.prototype.createOscillator
      AudioContext.prototype.createOscillator = function (...args) {
        window.audio = this
        return create.apply(this, args)
      }
    })
    await p.goto('./')
    r.menu = (await p.locator('.build-info').innerText()).includes(version)
    assert.ok(r.menu)
    r.webgl2 = await p.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))
    r.webAudio = await p.evaluate(() => !!window.AudioContext)
    await p.locator('[data-cmd="0"]').click()
    if (!r.webgl2) {
      await p.getByText(/실행 오류/).waitFor()
      r.fallback = await p.getByText('다시 시도').isVisible()
      assert.ok(r.fallback)
      return r
    }
    await p.waitForFunction(
      () => document.body.classList.contains('story') && !!document.querySelector('canvas'),
    )
    await p.keyboard.press('Space')
    await p.waitForTimeout(1050)
    await p.mouse.click(640, 360)
    await p.keyboard.down('w')
    await p.waitForTimeout(450)
    r.lock = await p.evaluate(() => !!document.pointerLockElement)
    // Release Playwright's forced foreground state. Let the OS and browser deliver visibility changes.
    if (!apple) {
      const session = await context.newCDPSession(p)
      await session.send('Emulation.setFocusEmulationEnabled', { enabled: false })
    }
    const other = await p.context().newPage()
    await other.bringToFront()
    await other.waitForTimeout(700)
    await p.bringToFront()
    await p.waitForTimeout(400)
    r.states = await p.evaluate(() => window.states.slice())
    if (!r.states.includes('hidden') && !apple) {
      const client = await p.context().newCDPSession(p)
      const { windowId } = await client.send('Browser.getWindowForTarget')
      const change = (windowState) =>
        client.send('Browser.setWindowBounds', { windowId, bounds: { windowState } })
      await change('minimized')
      await new Promise((resolve) => setTimeout(resolve, 1000))
      await change('normal')
      await p.bringToFront()
      await p.waitForTimeout(400)
      r.minimize = await p.evaluate(() => window.states.slice())
    }
    await p.keyboard.up('w')
    r.paused = await p.evaluate(
      () => !!document.querySelector('dialog[open]') && !document.pointerLockElement,
    )
    if (r.paused) {
      await p.locator('#resume').click()
      await p.mouse.click(640, 360)
      await p.keyboard.press('Space')
      await p.waitForTimeout(750)
      r.resume = await p.evaluate(() => ({
        lock: !!document.pointerLockElement,
        running: !document.querySelector('dialog[open]'),
        audio: window.audio?.state,
      }))
    }
    await p.goBack({ waitUntil: 'commit', timeout: 5000 }).catch(() => {})
    await p.waitForFunction(() => !!document.querySelector('[data-cmd="1"]:enabled'))
    r.freshMenu = true
    // Playwright can keep pages visible even in the background. tabs.cjs separately
    // requires a native hidden -> visible transition without forced focus.
    if (!apple)
      assert.ok(
        r.paused &&
          r.lock &&
          r.resume?.lock &&
          r.resume.running &&
          r.resume.audio === 'running' &&
          r.freshMenu,
      )
    assert.equal(r.errors.length, 0)
  } catch (e) {
    r.errors.push(e.message.slice(0, 300))
  } finally {
    await browser.close()
    console.log(r)
  }
  return r
}
;(async () => {
  const results = []
  for (const c of ['chrome', 'msedge', 'webkit']) results.push(await probe(c))
  fs.writeFileSync(
    'docs/release/window-' + version + '.json',
    JSON.stringify({ version, results }, null, 2) + '\n',
  )
  if (results.some((x) => x.errors.length)) process.exitCode = 1
})()
