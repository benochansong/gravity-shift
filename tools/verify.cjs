// Offline checks over the deployable directory and the checked-in release documents.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { version } = require('../package.json')
const read = (p) => fs.readFileSync(p, 'utf8')
const lock = require('../package-lock.json')
assert.equal(lock.version, version)
assert.equal(lock.packages[''].version, version)
for (const name of ['README', 'CHANGELOG', 'RELEASE_NOTES', 'RELEASE_CHECKLIST']) {
  assert.ok(read(name + '.md').includes(version), name + ' needs ' + version)
}
for (const file of [
  ...fs.readdirSync('.').filter((x) => x.endsWith('.md')),
  'docs/HISTORY.md',
  'docs/screenshots/README.md',
]) {
  for (const [, ref] of read(file).matchAll(/\]\(([^)]+)\)/g)) {
    if (/^https?:|^#/.test(ref)) continue
    assert.ok(fs.existsSync(path.resolve(path.dirname(file), ref.split('#')[0])), file + ' missing ' + ref)
  }
}
const files = fs
  .readdirSync('dist', { recursive: true })
  .filter((f) => fs.statSync(path.join('dist', f)).isFile())
for (const file of files) {
  assert.match(
    file,
    /^(?:index\.html|mark\.svg|sector(?:10|[1-9])\.jpg|THIRD_PARTY_NOTICES\.txt|assets[\\/][\w.-]+\.(?:css|js))$/,
  )
}
const html = read('dist/index.html')
for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  assert.match(url, /^\.(?:\/)|^\?/)
  if (url.startsWith('./')) assert.ok(fs.existsSync(path.join('dist', url)), url)
}
for (let i = 1; i <= 10; i++) {
  const name = 'sector' + i + '.jpg'
  assert.ok(fs.readFileSync('public/' + name).equals(fs.readFileSync('dist/' + name)))
}
const notices = read('dist/THIRD_PARTY_NOTICES.txt')
for (const name of ['three', 'cannon-es']) {
  const original = read('node_modules/' + name + '/LICENSE')
    .trim()
    .replaceAll('\r', '')
  assert.ok(notices.replaceAll('\r', '').includes(original))
  assert.ok(read('ASSET_CREDITS.md').replaceAll('\r', '').includes(original))
}
const sensitive =
  /(?:-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|AKIA[A-Z0-9]{16}|sk-[a-zA-Z0-9_-]{28,}|[a-z]:[\\/]+Users[\\/])/i
for (const dir of ['src', 'public', 'tests', 'tools', 'dist', 'docs/release']) {
  for (const f of fs.readdirSync(dir, { recursive: true })) {
    const file = path.join(dir, f)
    if (fs.statSync(file).isFile() && !file.endsWith('.jpg'))
      assert.ok(!sensitive.test(read(file)), 'Review ' + file)
  }
}
if (process.argv.includes('--release')) {
  const report = (name) => JSON.parse(read('docs/release/' + name + '.json'))
  const checked = (name) => {
    const data = report(name + '-' + version)
    assert.equal(data.version, version)
    return data.results
  }
  const prod = checked('production')
  assert.deepEqual(
    prod.map((r) => r.channel),
    ['chrome', 'msedge', 'firefox'],
  )
  for (const r of prod) {
    assert.deepEqual(r.errors, [])
    assert.ok(r.stage2 && r.relaunchWithStorage && r.roundTrip && r.lock && r.blurPaused && r.fullscreen)
    assert.equal(r.cards, 10)
    assert.equal(r.audio, 'running')
  }
  const tabs = checked('tabs')
  assert.equal(tabs.length, 2)
  for (const r of tabs) {
    assert.ok(r.states.includes('hidden') && r.states.at(-1) === 'visible')
    assert.ok(r.locked && r.released && r.paused && r.resumed)
  }
  const windows = checked('window')
  for (const channel of ['chrome', 'msedge']) {
    const r = windows.find((x) => x.channel === channel)
    assert.ok(r && !r.errors.length && r.webgl2 && r.freshMenu && r.resume.lock && r.resume.running)
    assert.equal(r.resume.audio, 'running')
  }
  for (const runs of [
    report('pilot-EASY'),
    [...report('pilot-NORMAL-evade'), ...report('pilot-NORMAL-evade-sweep')],
  ]) {
    for (const [stage, phases] of [
      [3, 3],
      [4, 3],
      [6, 4],
      [9, 4],
      [10, 5],
    ]) {
      const win = runs.find(
        (r) => r.stage === stage && r.hp === 0 && r.playerHP > 0 && r.state === 'DEFEATED',
      )
      assert.ok(win, 'No boss clear for ' + stage)
      assert.deepEqual(
        win.history,
        Array.from({ length: phases }, (_, i) => i),
      )
    }
  }
  const soak = report('soak-10m')
  assert.deepEqual(soak.errors, [])
  assert.ok(soak.samples.length >= 21 && soak.samples.at(-1).wall >= 599)
  assert.ok(soak.samples.every((r) => !r.lost && !r.frozen && r.units <= r.limit && r.canvas === 1))
  assert.ok(soak.samples.at(-1).heapMiB - soak.samples[1].heapMiB < 16)
  assert.equal(report('rc2-portal').samples[0].crossings, 2)
  console.log(
    'Verified production browsers, tab lifecycle, 19 boss phases on EASY and NORMAL, soak and portals',
  )
}
console.log(
  'Verified',
  version,
  files.length,
  'static files, paths, license texts, docs and credential patterns',
)
