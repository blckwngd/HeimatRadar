// Tests für den Versand von Rundmails (agents/mailing.mjs).
// Aufruf: node --test tools/mailing.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createMailings } from '../agents/mailing.mjs'

const wait = (ms) => new Promise(r => setTimeout(r, ms))
async function until(fn) { for (let i = 0; i < 400; i++) { if (fn()) return; await wait(5) } throw new Error('Zeit abgelaufen') }
const rejected = Object.assign(new Error('550'), { command: 'RCPT TO', responseCode: 550 })
const busy = Object.assign(new Error('451'), { command: 'RCPT TO', responseCode: 451 })
function setup(send, dataDir = mkdtempSync(join(tmpdir(), 'hr-mailing-'))) {
  const calls = []
  const m = createMailings({ dataDir, pauseMs: 1, send: async (slug, mail, stalls) => { calls.push(stalls.join('+')); return send ? send(stalls, calls.length) : true } })
  const state = () => m.status('ort')?.state
  return { m, calls, dataDir, state, file: () => readFileSync(join(dataDir, 'ort.versand.json'), 'utf8') }
}

test('jede Person einmal, Stand wird festgehalten', async () => {
  const { m, calls, state } = setup((s) => { if (s[0] === 'c') throw rejected; return s[0] !== 'd' })
  assert.equal(m.status('ort'), null)
  assert.ok(m.start('ort', 'upcoming', [['a', 'b'], ['c'], ['d'], ['e']]))
  assert.equal(m.start('ort', 'message', [['x']]), false, 'nur eine zur Zeit')
  await until(() => state() === 'done')
  assert.deepEqual(calls, ['a+b', 'c', 'd', 'e'])
  const { sent, total, failed } = m.status('ort')
  assert.deepEqual({ sent, total, failed }, { sent: 2, total: 3, failed: ['c'] })
  assert.ok(m.lastSent('ort', 'upcoming', ['b']) && !m.lastSent('ort', 'upcoming', ['c']) && !m.lastSent('ort', 'message', ['a']))
  m.forget('ort', 'a'); m.forget('ort', 'b')
  assert.equal(m.lastSent('ort', 'upcoming', ['a', 'b']), '')
  m.reset('ort', 'upcoming')
  assert.equal(m.lastSent('ort', 'upcoming', ['e']), '')
})

test('Störung beim Anbieter hält an, Fortsetzen verschickt den Rest', async () => {
  let down = true
  const { m, calls, state } = setup((s) => { if (down && s[0] !== 'a') throw busy; return true })
  m.start('ort', 'upcoming', ['a', 'b', 'c', 'd', 'e'].map(x => [x]))
  await until(() => state() === 'halted')
  assert.equal(calls.length, 4)
  assert.equal(m.status('ort').failed.length, 0)
  down = false
  await wait(10)
  m.resume('ort')
  await until(() => state() === 'done')
  assert.equal(m.status('ort').sent, 5)
  assert.deepEqual(calls.slice(4).sort(), ['b', 'c', 'd', 'e'])
})

test('Anbieter lehnt alle ab: anhalten statt durchlaufen', async () => {
  const { m, state } = setup(() => { throw rejected })
  m.start('ort', 'upcoming', Array.from({ length: 20 }, (_, i) => ['s' + i]))
  await until(() => state() === 'halted')
  assert.equal(m.status('ort').failed.length, 5)
})

test('Anhalten von Hand, auch bei der letzten Mail', async () => {
  let release
  const { m, state } = setup(() => new Promise(r => { release = r }))
  m.start('ort', 'upcoming', [['a'], ['b']])
  await until(() => release)
  m.halt('ort'); release(true); release = null
  await wait(20)
  assert.equal(state(), 'halted'); assert.equal(m.status('ort').sent, 1)
  m.resume('ort')
  await until(() => release)
  m.halt('ort'); release(true)
  await until(() => state() === 'done')
  assert.equal(m.status('ort').sent, 2)
})

test('Neustart: weiter im Text, die unterbrochene Mail nicht doppelt', async () => {
  const first = setup((s, n) => (n < 3 ? true : new Promise(() => {})))
  first.m.start('ort', 'upcoming', ['a', 'b', 'c', 'd'].map(x => [x]))
  await until(() => first.calls.length === 3)
  assert.ok(!/@/.test(first.file()))
  const second = setup(null, first.dataDir)
  second.m.load('ort', new Set(['b', 'c', 'd']))
  await until(() => second.state() === 'done')
  assert.deepEqual(second.calls, ['d'])
  const { sent, failed } = second.m.status('ort')
  assert.deepEqual({ sent, failed }, { sent: 3, failed: ['c'] })
  assert.equal(second.m.lastSent('ort', 'upcoming', ['a']), '', 'gelöschter Stand vergessen')
})

test('Flohmarkt entfernt, während verschickt wird', async () => {
  let release
  const { m, calls } = setup(() => new Promise(r => { release = r }))
  m.start('ort', 'upcoming', [['a'], ['b']])
  await until(() => release)
  m.remove('ort'); release(true)
  await wait(20)
  assert.equal(calls.length, 1)
  assert.equal(m.status('ort'), null)
})
