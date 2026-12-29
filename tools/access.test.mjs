// Tests für den Zugang ohne Passwort (agents/access.mjs) und das Impressum.
//
// Aufruf: node --test tools/access.test.mjs

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAccessKey, openRequest, makeTicket, checkTicket, rateLimiter } from '../agents/access.mjs'
import { validateImprint } from '../agents/markets.mjs'

// Dasselbe wie HeimatRadarClient.requestAccess im Browser.
async function seal(publicKey, message) {
  const curve = { name: 'ECDH', namedCurve: 'P-256' }, b64 = (b) => Buffer.from(b).toString('base64')
  const agent = await crypto.subtle.importKey('raw', Buffer.from(publicKey, 'base64'), curve, false, [])
  const mine = await crypto.subtle.generateKey(curve, false, ['deriveBits'])
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: agent }, mine.privateKey, 256)
  const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', shared), 'AES-GCM', false, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(message)))
  return { from: b64(await crypto.subtle.exportKey('raw', mine.publicKey)), iv: b64(iv), data: b64(data) }
}

test('verschlüsselte Anfrage: nur der Agent liest sie', async () => {
  const key = createAccessKey('geheim'), sealed = await seal(key.publicKey, { email: 'a@example.org', ts: 1 })
  assert.deepEqual(openRequest(key, sealed), { email: 'a@example.org', ts: 1 })
  assert.equal(createAccessKey('geheim').publicKey, key.publicKey)
  assert.equal(openRequest(createAccessKey('anders'), sealed), null)
  assert.ok(!JSON.stringify(sealed).includes('example'))
  for (const bad of [undefined, {}, { from: 'x', iv: 'y', data: 'z' }, { ...sealed, data: sealed.data.slice(4) }, { ...sealed, iv: '' }]) {
    assert.equal(openRequest(key, bad), null)
  }
  assert.equal(createAccessKey(''), null)
})

test('Ticket gilt nur für dieses Konto und nur eine Zeit lang', () => {
  const t = makeTicket('geheim', 'nutzer1', 3600, 1_000_000)
  assert.ok(checkTicket('geheim', 'nutzer1', t, 2_000_000))
  assert.ok(!checkTicket('geheim', 'nutzer2', t, 2_000_000))
  assert.ok(!checkTicket('anders', 'nutzer1', t, 2_000_000))
  assert.ok(!checkTicket('geheim', 'nutzer1', t, 1_000_000 + 3601_000))
  assert.ok(!checkTicket('geheim', 'nutzer1', '9' + t, 2_000_000))
  for (const bad of ['', 'x', '.', 'undefined', '9999999999.']) assert.ok(!checkTicket('geheim', 'nutzer1', bad), bad)
  assert.ok(!checkTicket('', 'nutzer1', makeTicket('x', 'nutzer1', 60)))
})

test('Mengenbegrenzung je Adresse', () => {
  const allow = rateLimiter(2, 1000)
  assert.deepEqual([allow('a', 0), allow('a', 1), allow('a', 2), allow('b', 2), allow('a', 1500)], [true, true, false, true, true])
})

test('Impressum: Pflichtfelder und keine Auszeichnung', () => {
  const good = { name: 'Verein e.V.', address: 'Weg 1, 12345 Ort', email: 'a@example.org', phone: '+49 (0)2622 / 902787' }
  assert.ok(validateImprint(good).ok)
  assert.deepEqual(Object.keys(validateImprint({}).errors).sort(), ['address', 'email', 'name'])
  assert.equal(validateImprint({ ...good, register: '<b>x</b>' }).errors.register, 'invalid')
})
