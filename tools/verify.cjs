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
for (const dir of ['src', 'public', 'tests', 'tools', 'dist']) {
  for (const f of fs.readdirSync(dir, { recursive: true })) {
    const file = path.join(dir, f)
    if (fs.statSync(file).isFile() && !file.endsWith('.jpg'))
      assert.ok(!sensitive.test(read(file)), 'Review ' + file)
  }
}
console.log(
  'Verified',
  version,
  files.length,
  'static files, paths, license texts, docs and credential patterns',
)
