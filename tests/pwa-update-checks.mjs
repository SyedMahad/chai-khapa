import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
const root = resolve(import.meta.dirname,'..')
const version = JSON.parse(readFileSync(resolve(root,'dist/version.json'),'utf8'))
const sw = readFileSync(resolve(root,'dist/sw.js'),'utf8')
const source = readFileSync(resolve(root,'public/sw.js'),'utf8')
assert.match(version.version,/^[\w-]{8,}$/)
assert.ok(sw.includes(`chai-khapa-static-${version.version}`))
assert.ok(!sw.includes('__CK_SW_VERSION__'))
assert.ok(!/install[\s\S]{0,300}skipWaiting/.test(sw))
assert.match(sw,/showNotification/)
assert.match(sw,/SKIP_WAITING/)
assert.match(sw,/notificationclick/)
assert.match(sw,/request\.mode === 'navigate'/)
assert.ok(existsSync(resolve(root,'dist/_headers')))
assert.ok(existsSync(resolve(root,'dist/privacy/index.html')))
assert.ok(existsSync(resolve(root,'dist/terms/index.html')))
console.log('All 10 PWA release and privacy-route checks passed')
