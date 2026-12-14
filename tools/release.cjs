// Test only the built files. The app has no development game handle here.
const { chromium, firefox } = require('playwright')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { version } = require('../package.json')
const baseURL = 'http://127.0.0.1:4173/gravity-shift/'
const key = 'gravity-shift.campaign.v1'
async function run(channel) {
  const record = { channel, errors: [] }
  let browser
  const launch = async () =>
    channel === 'firefox'
      ? firefox.launch({ firefoxUserPrefs: { 'webgl.force-enabled': true } })
      : chromium.launch({ channel, args: ['--enable-unsafe-swiftshader'] })
  const open = async (storageState) => {
    browser = await launch()
    record.browser = browser.version()
    const context = await browser.newContext({
      baseURL,
      storageState,
      viewport: { width: 1366, height: 768 },
    })
    const page = await context.newPage()
    page.setDefaultTimeout(20000)
    page.on('pageerror', (e) => record.errors.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400 || !r.url().startsWith(baseURL)) record.errors.push(r.status() + ' ' + r.url())
    })
    await page.addInitScript(() => {
      const create = AudioContext.prototype.createOscillator
      AudioContext.prototype.createOscillator = function (...args) {
        window.observedAudio = this
        return create.apply(this, args)
      }
    })
    await page.goto('./')
    return page
  }
  try {
    let p = await open()
    const click = (sel) => p.locator(sel).click()
    const press = (k) => p.keyboard.press(k)
    const disk = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)
    const settings = async () => {
      await click('[data-tab="3"]')
      await click('[data-cmd="6"]')
    }
    const load = () =>
      p.waitForFunction(
        () =>
          document.body.classList.contains('story') &&
          !document.getElementById('loading') &&
          document.querySelector('canvas') &&
          !('game' in window),
      )
    assert.ok((await p.locator('.build-info').innerText()).includes(version))
    assert.ok(await p.locator('[data-cmd="1"]').isDisabled())
    await click('[data-cmd="2"]')
    await p.waitForFunction(() => document.querySelectorAll('[data-stage]').length === 10)
    record.cards = await p.evaluate(async () => {
      const cards = [...document.querySelectorAll('[data-stage]')]
      await Promise.all(
        cards.map((card) => {
          const img = new Image()
          img.src = card.style.backgroundImage.match(/url\("([^"]+)"\)/)[1]
          return img.decode()
        }),
      )
      return cards.length
    })
    await click('#back')
    await p.selectOption('#difficulty', 'EASY')
    await click('[data-cmd="0"]')
    await load()
    record.startMs = Math.round(await p.evaluate(() => performance.now()))
    assert.equal((await disk()).difficulty, 'EASY')
    await press('Space')
    await p.waitForTimeout(850)
    await p.mouse.click(683, 384)
    await p.waitForTimeout(350)
    record.lock = await p.evaluate(() => !!document.pointerLockElement)
    await p.mouse.move(699, 375)
    await p.keyboard.down('w')
    await press('Space')
    await p.waitForTimeout(450)
    await p.keyboard.up('w')
    await press('3')
    await p.waitForTimeout(450)
    record.audio = await p.evaluate(() => window.observedAudio?.state)
    await p.evaluate(() => window.dispatchEvent(new Event('blur')))
    await p.waitForSelector('dialog[open]')
    record.blurPaused = await p.evaluate(() => !document.pointerLockElement)
    await p.getByText('전체화면 · 전환', { exact: true }).click()
    await p.waitForTimeout(850)
    record.fullscreen = await p.evaluate(() => !!document.fullscreenElement)
    if (record.fullscreen) await p.evaluate(() => document.exitFullscreen())
    await click('.home-link')
    await settings()
    await p.locator('.sub-menu select').first().selectOption('HARD')
    const download = p.waitForEvent('download')
    await click('[data-action=export]')
    const data = JSON.parse(fs.readFileSync(await (await download).path(), 'utf8'))
    assert.equal(data.difficulty, 'HARD')
    assert.deepEqual(data, await disk())
    const restore = async (d) => {
      p.once('dialog', (x) => x.accept())
      await Promise.all([
        p.waitForEvent('load'),
        p.locator('.dashboard input[type=file]').setInputFiles({
          name: 'save.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(d)),
        }),
      ])
      await p.waitForSelector('#difficulty')
    }
    await restore(data)
    assert.deepEqual(data, await disk())
    record.roundTrip = true
    const state = await p.context().storageState()
    await browser.close()
    p = await open(state)
    await click('[data-cmd="1"]')
    await load()
    await p.reload()
    await load()
    assert.equal((await disk()).difficulty, 'HARD')
    record.relaunchWithStorage = true
    await p.goto('./')
    await settings()
    // Load a test checkpoint inside the first gate. From here use real keys and the exit trigger.
    data.difficulty = 'EASY'
    Object.assign(data.cp, {
      zone: 4,
      position: [0, 23.5, 6],
      gravity: 1,
      powers: ['shift', 'push', 'pull', 'throw', 'dash', 'wave'],
    })
    await restore(data)
    await click('[data-cmd="1"]')
    await load()
    await p.waitForTimeout(600)
    await p.waitForFunction(() => document.getElementById('mission')?.textContent.includes('하강 게이트'))
    await press('1')
    await p.waitForTimeout(950)
    await p.keyboard.down('w')
    await p.waitForFunction(() => document.getElementById('mission')?.textContent.includes('다음 구역으로'))
    await p.waitForSelector('#cinema:not([hidden])')
    await p.keyboard.up('w')
    await press('Space')
    await p.getByText('다음 스테이지 →').click()
    await load()
    assert.equal((await disk()).cp.stage, 2)
    record.nextStageMs = Math.round(await p.evaluate(() => performance.now()))
    await p.reload()
    await load()
    assert.equal((await disk()).cp.stage, 2)
    record.stage2 = true
    assert.ok(record.lock && record.blurPaused && record.fullscreen && record.audio === 'running')
  } catch (e) {
    record.errors.push(e.message.slice(0, 350))
    const p = browser?.contexts()[0]?.pages()[0]
    if (p) {
      console.log(
        await p
          .locator('body')
          .innerText({ timeout: 2000 })
          .catch(() => '')
          .then((s) => s.slice(-520)),
      )
      await p
        .screenshot({ path: 'playwright-report/error-' + channel + '.jpg', timeout: 5000 })
        .catch(() => {})
    }
  } finally {
    await browser?.close()
  }
  console.log(record)
  return record
}
;(async () => {
  const results = []
  for (const name of process.argv.length > 2 ? process.argv.slice(2) : ['chrome', 'msedge', 'firefox'])
    results.push(await run(name))
  fs.mkdirSync('docs/release', { recursive: true })
  if (process.argv.length === 2)
    fs.writeFileSync(
      'docs/release/production-' + version + '.json',
      JSON.stringify({ version, results }, null, 2) + '\n',
    )
  if (results.some((r) => r.errors.length)) process.exitCode = 1
})()
