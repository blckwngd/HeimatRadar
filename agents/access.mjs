// access.mjs — Bausteine für den Zugang ohne Passwort. Reine Funktionen ohne
// PocketBase, damit sie sich testen lassen (tools/access.test.mjs).

import { createECDH, createDecipheriv, createHash, createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Schlüssel, mit dem Seiten eine E-Mail-Adresse für den Agenten verschlüsseln.
 * Aus ADMIN_TOKEN abgeleitet: So bleibt er über Neustarts gleich, ohne dass eine
 * weitere Datei zu hüten wäre. null ohne Token.
 */
export function createAccessKey(adminToken) {
  if (!adminToken) return null
  const ecdh = createECDH('prime256v1')
  ecdh.setPrivateKey(createHmac('sha256', adminToken).update('access-key').digest())
  return { ecdh, publicKey: ecdh.getPublicKey('base64') }
}

/** Gegenstück zu HeimatRadarClient.requestAccess. null, wenn nicht lesbar. */
export function openRequest(key, { from, iv, data } = {}) {
  if (!key || ![from, iv, data].every(x => typeof x === 'string' && x.length < 2000)) return null
  try {
    const secret = createHash('sha256').update(key.ecdh.computeSecret(Buffer.from(from, 'base64'))).digest()
    const sealed = Buffer.from(data, 'base64')
    if (sealed.length < 17) return null
    const d = createDecipheriv('aes-256-gcm', secret, Buffer.from(iv, 'base64'), { authTagLength: 16 })
    d.setAuthTag(sealed.subarray(-16))
    const out = JSON.parse(Buffer.concat([d.update(sealed.subarray(0, -16)), d.final()]).toString('utf8'))
    return out && typeof out === 'object' ? out : null
  } catch { return null }
}

const sign = (adminToken, userId, until) =>
  createHmac('sha256', adminToken).update(`password:${userId}:${until}`).digest('base64url')

/** Nachweis aus einer Mail: Dieses Konto darf bis dahin ein Passwort festlegen. */
export function makeTicket(adminToken, userId, seconds, now = Date.now()) {
  const until = Math.round(now / 1000 + seconds)
  return `${until}.${sign(adminToken, userId, until)}`
}
export function checkTicket(adminToken, userId, ticket, now = Date.now()) {
  const [until, sig] = String(ticket).split('.')
  if (!adminToken || !sig || !/^\d+$/.test(until) || Number(until) * 1000 < now) return false
  const want = Buffer.from(sign(adminToken, userId, until)), got = Buffer.from(sig)
  return want.length === got.length && timingSafeEqual(want, got)
}

/** Höchstens `max` Treffer je Schlüssel und Zeitfenster. */
export function rateLimiter(max, windowMs) {
  const hits = new Map()
  return (key, now = Date.now()) => {
    for (const [k, times] of hits) if (times[times.length - 1] <= now - windowMs) hits.delete(k)
    const recent = (hits.get(key) || []).filter(t => t > now - windowMs)
    if (recent.length >= max) return false
    hits.set(key, [...recent, now])
    return true
  }
}
