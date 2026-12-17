import {
  mkdirSync,
  readdirSync,
  readFileSync,
  existsSync,
  writeFileSync,
  copyFileSync,
  constants,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { zipSync, unzipSync } from 'three/addons/libs/fflate.module.js'
import assert from 'node:assert/strict'
const target = 'release/COLOSSAL_ENGINE_EN_KO_itchio.zip'
const digest = (buf) => createHash('sha256').update(buf).digest('hex')
const entries = { 'index.html': readFileSync('dist/index.html') }
assert.deepEqual(
  readdirSync('dist'),
  ['index.html'],
  'Expected clean Vite single-file build',
)
for (const [name, dir] of Object.entries({
  three: 'three',
  anton: '@fontsource/anton',
  noto_kr: '@fontsource-variable/noto-sans-kr',
})) {
  entries['licenses/' + name + '.txt'] = readFileSync(
    'node_modules/' + dir + '/LICENSE',
  )
}
const html = entries['index.html'].toString()
assert.doesNotMatch(
  html,
  /localhost:\d+|127\.0\.0\.1:\d+|file:\/\/\/|[a-z]:[\\/]Users[\\/]|<script[^>]+\bsrc=|playTrace|previousTrace|[?]test\b/i,
)
assert.match(html, /data:font\//)
const zip = Buffer.from(
  zipSync(entries, { level: 6, mtime: new Date(2020, 0, 1) }),
)
const unpack = unzipSync(zip)
assert.deepEqual(Object.keys(unpack), Object.keys(entries))
for (const [key, value] of Object.entries(entries))
  assert.ok(value.length && value.equals(unpack[key]), key)
mkdirSync('release', { recursive: true })
if (existsSync(target)) {
  const old = digest(readFileSync(target))
  if (old !== digest(zip)) {
    const backup = target.replace('.zip', '-' + old + '.zip')
    if (!existsSync(backup))
      copyFileSync(target, backup, constants.COPYFILE_EXCL)
    assert.equal(digest(readFileSync(backup)), old)
  }
}
writeFileSync(target, zip)
assert.ok(zip.equals(readFileSync(target)))
console.log(target, zip.length, 'bytes', Object.keys(entries), digest(zip))
