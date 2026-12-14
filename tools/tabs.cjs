// Chrome's test framework normally forces foreground focus. Use an isolated, pipe-only
// browser for visibility assertions. No user profile, debugger port or script injection into other tabs.
const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { version } = require('../package.json')
const assert = require('node:assert/strict')
const { setTimeout: delay } = require('node:timers/promises')
const url = 'http://127.0.0.1:4173/gravity-shift/?map=chamber'
async function run(exe) {
  const profile = fs.mkdtempSync(path.resolve('playwright-report/tab-'))
  const child = spawn(
    exe,
    [
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-sync',
      '--remote-debugging-pipe',
      '--user-data-dir=' + profile,
      '--headless',
      'about:blank',
    ],
    { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
  )
  const pending = new Map()
  let id = 0,
    buf = ''
  child.stdio[4].setEncoding('utf8').on('data', (data) => {
    const lines = (buf + data).split('\0')
    buf = lines.pop()
    for (const str of lines) {
      const { id, result, error } = JSON.parse(str)
      const callback = pending.get(id)
      if (callback) callback(result, error)
    }
  })
  function send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const n = ++id
      const timer = setTimeout(() => {
        pending.delete(n)
        reject(Error('timeout ' + method))
      }, 45000)
      pending.set(n, (res, e) => {
        clearTimeout(timer)
        pending.delete(n)
        if (e) reject(Error(e.message))
        else resolve(res)
      })
      child.stdio[3].write(JSON.stringify({ id: n, method, params, sessionId }) + '\0')
    })
  }
  try {
    const { product } = await send('Browser.getVersion')
    const { targetId } = await send('Target.createTarget', { url })
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
    const call = (m, p) => send(m, p, sessionId)
    const evaluate = async (expression) =>
      (await call('Runtime.evaluate', { expression, returnByValue: true })).result.value
    const until = async (expression) => {
      for (let i = 0; i < 150; i++) {
        if (await evaluate(expression)) return
        await delay(200)
      }
      throw Error(expression)
    }
    await send('Target.activateTarget', { targetId })
    await until(
      "!!document.querySelector('canvas') && !document.querySelector('#loading') && !document.hidden",
    )
    await evaluate(
      "window.states=[];document.addEventListener('visibilitychange',()=>states.push(document.visibilityState));true",
    )
    const click = async (x, y) => {
      for (const type of ['mousePressed', 'mouseReleased'])
        await call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
    }
    const center = await evaluate('[innerWidth/2,innerHeight/2]')
    await click(...center)
    await delay(500)
    const locked = await evaluate('!!document.pointerLockElement')
    const { targetId: other } = await send('Target.createTarget', { url: 'about:blank' })
    await send('Target.activateTarget', { targetId: other })
    await delay(1300)
    await send('Target.activateTarget', { targetId })
    await delay(500)
    const result = await evaluate(
      "({states,paused:!!document.querySelector('dialog[open]'),released:!document.pointerLockElement})",
    )
    if (result.paused) {
      await evaluate("document.querySelector('#resume').scrollIntoView()")
      const resume = await evaluate(
        "(()=>{const r=document.querySelector('#resume').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()",
      )
      await click(...resume)
      await delay(350)
      await click(...center)
      await delay(400)
    }
    result.resumed = await evaluate("!document.querySelector('dialog[open]')&&!!document.pointerLockElement")
    console.log(product, locked, result)
    assert.ok(
      locked &&
        result.states.includes('hidden') &&
        result.states.at(-1) === 'visible' &&
        result.released &&
        result.paused &&
        result.resumed,
    )
    return { product, locked, ...result }
  } finally {
    if (child.exitCode === null) await send('Browser.close').catch(() => {})
  }
}
;(async () => {
  fs.mkdirSync('playwright-report', { recursive: true })
  const results = []
  for (const suffix of ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe']) {
    const exe = [process.env.ProgramFiles, process.env['ProgramFiles(x86)']]
      .filter(Boolean)
      .map((dir) => path.join(dir, suffix))
      .find((f) => fs.existsSync(f))
    assert.ok(exe)
    results.push(await run(exe))
  }
  fs.writeFileSync(
    'docs/release/tabs-' + version + '.json',
    JSON.stringify({ version, results }, null, 2) + '\n',
  )
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
