#!/usr/bin/env node
//
// agents/heimatradar-bridge.mjs — autonomer HeimatRadar-Agent ("Bridge")
//
// Dockt als PocketBase-**Superuser** an die HeimatRadar-Instanz (Ajna-Schema)
// an und übernimmt die Seiteneffekte rund um Stände vom type
// "hofflohmarkt-stand":
//
//   • Neuer Eintrag  → Adresse geocoden (Google Maps) → lat/lon setzen;
//                      Benachrichtigung an Admin mit Accept/Reject-Links.
//   • Verifiziert    → öffentlich freischalten (everyone:view-ACE) +
//                      Bestätigungsmail an die teilnehmende Person.
//   • Boot-Sweep     → verpasste Geocodings/Freischaltungen nachholen
//                      (deckt Agent-Downtime ab).
//
// Superuser ist nötig, weil unverifizierte Objekte nur dem Owner sichtbar
// sind und ACEs nur der Owner setzen darf — beides umgeht der Superuser.
//
// Mail läuft über eigenes SMTP (nodemailer) — flexibel für spätere
// HTML-Rundmails mit Bildern/Anhängen. Ohne SMTP-Config: Dry-Run (nur Log).
//
// Konfiguration via .env (siehe .env.example). Start:  npm start

import { readFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import PocketBase from 'pocketbase'
import nodemailer from 'nodemailer'
import { EventSource } from 'eventsource'

// PB-SDK öffnet beim ersten Realtime-Subscribe eine SSE über globalThis.EventSource.
if (typeof globalThis.EventSource !== 'function') globalThis.EventSource = EventSource

const __dirname = dirname(fileURLToPath(import.meta.url))

// ───────────────────────────────────────────────────────────────────────
//  .env laden (kleiner Parser, gleiches Schema wie Ajnas Bridges)
// ───────────────────────────────────────────────────────────────────────
function loadDotenv() {
  const path = resolve(__dirname, '.env')
  if (!existsSync(path)) return
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const s = line.replace(/^\s*#.*$/, '').trim()
    if (!s) continue
    const m = s.match(/^([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/i)
    if (!m) continue
    let v = m[2].trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    if (process.env[m[1]] === undefined) process.env[m[1]] = v
  }
}
loadDotenv()

const cfg = {
  pbUrl:     process.env.HR_PB_URL || 'http://127.0.0.1:8090',
  suEmail:   process.env.HR_SU_EMAIL,
  suPass:    process.env.HR_SU_PASSWORD,
  gmapsKey:  process.env.GOOGLE_MAPS_API_KEY || '',
  eventPlz:  process.env.EVENT_PLZ || '',
  eventOrt:  process.env.EVENT_ORT || '',
  eventLand: process.env.EVENT_LAND || 'Deutschland',
  adminEmail:    process.env.ADMIN_EMAIL || '',
  adminToken:    process.env.ADMIN_TOKEN || '',
  publicBaseUrl: process.env.PUBLIC_BASE_URL || 'http://127.0.0.1:8090',
  smtp: {
    host:   process.env.SMTP_HOST || '',
    port:   parseInt(process.env.SMTP_PORT || '587', 10),
    secure: (process.env.SMTP_SECURE || 'false') === 'true',
    user:   process.env.SMTP_USER || '',
    pass:   process.env.SMTP_PASS || '',
    from:   process.env.SMTP_FROM || 'HeimatRadar <noreply@example.com>',
  },
}

const TYPE = 'hofflohmarkt-stand'
const log = (...a) => console.log(`[${new Date().toISOString()}]`, ...a)
const die = (m) => { console.error('✗ ' + m); process.exit(1) }

if (!cfg.suEmail || !cfg.suPass) die('HR_SU_EMAIL / HR_SU_PASSWORD fehlen (.env)')

// ───────────────────────────────────────────────────────────────────────
//  PocketBase + Mailer
// ───────────────────────────────────────────────────────────────────────
const pb = new PocketBase(cfg.pbUrl)
pb.autoCancellation(false) // langlebiger Agent — parallele Requests nicht abbrechen

let mailer = null
if (cfg.smtp.host) {
  mailer = nodemailer.createTransport({
    host: cfg.smtp.host,
    port: cfg.smtp.port,
    secure: cfg.smtp.secure,
    auth: cfg.smtp.user ? { user: cfg.smtp.user, pass: cfg.smtp.pass } : undefined,
  })
}

async function sendMail(to, subject, html, attachments) {
  if (!to) return
  if (!mailer) { log(`[mail] DRY-RUN (kein SMTP) → ${to}: "${subject}"`); return }
  await mailer.sendMail({ from: cfg.smtp.from, to, subject, html, attachments })
  log(`[mail] gesendet → ${to}: "${subject}"`)
}

// ───────────────────────────────────────────────────────────────────────
//  Geocoding (Google Maps)
// ───────────────────────────────────────────────────────────────────────
async function geocode(strasse, hausnummer) {
  if (!cfg.gmapsKey) { log('[geo] kein GOOGLE_MAPS_API_KEY — übersprungen'); return null }
  const addr = `${strasse} ${hausnummer}, ${cfg.eventPlz} ${cfg.eventOrt}, ${cfg.eventLand}`
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(addr)}&key=${cfg.gmapsKey}`
  try {
    const data = await (await fetch(url)).json()
    if (data.status === 'OK' && data.results[0]) {
      const loc = data.results[0].geometry.location
      return { lat: loc.lat, lon: loc.lng }
    }
    log(`[geo] ${data.status}: ${data.error_message || ''}`)
    return null
  } catch (e) { log('[geo] Fehler: ' + (e?.message || e)); return null }
}

// ───────────────────────────────────────────────────────────────────────
//  ACE-Helfer (öffentlich = everyone:view)
// ───────────────────────────────────────────────────────────────────────
async function hasEveryoneViewAce(objectId) {
  const list = await pb.collection('object_permissions').getFullList({
    filter: `object="${objectId}" && subject_type="everyone"`,
  })
  return list.length > 0
}
async function addEveryoneViewAce(objectId) {
  await pb.collection('object_permissions').create({
    object: objectId, subject_type: 'everyone', subject: '', rights: ['view'], interact_actions: [],
  })
}

// SDK liefert JSON-Felder über HTTP korrekt geparst (kein goja-Byte-Array-Problem).
const stateOf = (rec) => (rec && rec.state && typeof rec.state === 'object') ? rec.state : {}

// ───────────────────────────────────────────────────────────────────────
//  Mail-Inhalte (einfaches HTML; Rundmail-Templates kommen später)
// ───────────────────────────────────────────────────────────────────────
function esc(s) {
  return ('' + (s ?? '')).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
}
function adminMailHtml(rec, st, owner, acceptUrl, rejectUrl) {
  return `<h2>Neuer Hofflohmarkt-Eintrag</h2>
<ul>
  <li><b>Name:</b> ${esc(owner?.name)}</li>
  <li><b>Adresse:</b> ${esc(st.strasse)} ${esc(st.hausnummer)}</li>
  <li><b>Angebot:</b> ${esc(st.angebot)}</li>
  <li><b>Anzahl Stände:</b> ${esc(st.anzahl)}</li>
  <li><b>E-Mail:</b> ${esc(owner?.email)}</li>
  <li><b>Telefon:</b> ${esc(owner?.telefon)}</li>
  <li><b>Kommentar:</b> ${esc(owner?.app_data?.heimatradar?.kommentar)}</li>
</ul>
<p>
  <a href="${esc(acceptUrl)}">✅ Annehmen</a> &nbsp;|&nbsp;
  <a href="${esc(rejectUrl)}">❌ Ablehnen</a>
</p>`
}
function confirmMailHtml(rec, st, owner) {
  return `<h2>Deine Teilnahme ist bestätigt</h2>
<p>Hallo ${esc(owner?.name)},</p>
<p>dein Stand in der <b>${esc(st.strasse)} ${esc(st.hausnummer)}</b> ist jetzt auf der
Karte sichtbar.</p>
<p><a href="${esc(cfg.publicBaseUrl)}/karte">Zur Karte</a></p>`
}

// ───────────────────────────────────────────────────────────────────────
//  Event-Handler
// ───────────────────────────────────────────────────────────────────────
async function geocodeIfNeeded(rec) {
  const st = stateOf(rec)
  if ((rec.lat == null || rec.lon == null || (rec.lat === 0 && rec.lon === 0)) && st.strasse && st.hausnummer) {
    const c = await geocode(st.strasse, st.hausnummer)
    if (c) { await pb.collection('objects').update(rec.id, { lat: c.lat, lon: c.lon }); log(`[geo] ${rec.id} → ${c.lat}, ${c.lon}`) }
  }
}

async function onNewEntry(rec) {
  log(`[event] neuer Eintrag ${rec.id}`)
  await geocodeIfNeeded(rec)

  const accept = `${cfg.publicBaseUrl}/accept/${rec.id}?token=${encodeURIComponent(cfg.adminToken)}`
  const reject = `${cfg.publicBaseUrl}/reject/${rec.id}?token=${encodeURIComponent(cfg.adminToken)}`

  // Dry-Run (kein SMTP): Direktlinks in die Konsole schreiben, damit der
  // Accept/Reject-Vorgang ohne Mailversand manuell ausgeführt werden kann.
  if (!mailer) {
    log(`[admin] DRY-RUN — Annehmen: ${accept}`)
    log(`[admin] DRY-RUN — Ablehnen: ${reject}`)
  }

  if (cfg.adminEmail) {
    const owner = rec.owner ? await pb.collection('users').getOne(rec.owner).catch(() => null) : null
    await sendMail(cfg.adminEmail, 'Neuer Hofflohmarkt-Eintrag', adminMailHtml(rec, stateOf(rec), owner, accept, reject))
  }
}

async function onVerified(rec, { withMail }) {
  if (await hasEveryoneViewAce(rec.id)) return
  await addEveryoneViewAce(rec.id)
  log(`[ace] ${rec.id} öffentlich freigeschaltet (everyone:view)`)
  if (withMail && rec.owner) {
    const owner = await pb.collection('users').getOne(rec.owner).catch(() => null)
    if (owner?.email) await sendMail(owner.email, 'Deine Teilnahme ist bestätigt', confirmMailHtml(rec, stateOf(rec), owner))
  }
}

// ───────────────────────────────────────────────────────────────────────
//  Boot-Sweep — verpasste Arbeit nachholen (ohne Mail, um Re-Sends bei
//  jedem Neustart zu vermeiden).
// ───────────────────────────────────────────────────────────────────────
async function bootSweep() {
  const all = await pb.collection('objects').getFullList({ filter: `type="${TYPE}"` })
  log(`[sweep] ${all.length} Stände geprüft`)
  for (const rec of all) {
    try {
      await geocodeIfNeeded(rec)
      if (stateOf(rec).verifiziert) await onVerified(rec, { withMail: false })
    } catch (e) { log(`[sweep] ${rec.id} Fehler: ${e?.message || e}`) }
  }
}

// ───────────────────────────────────────────────────────────────────────
//  Start
// ───────────────────────────────────────────────────────────────────────
async function main() {
  await pb.collection('_superusers').authWithPassword(cfg.suEmail, cfg.suPass)
  log(`[pb] eingeloggt als Superuser ${cfg.suEmail} @ ${cfg.pbUrl}`)
  log(`[cfg] geocoding=${cfg.gmapsKey ? 'an' : 'AUS'}  smtp=${cfg.smtp.host ? 'an' : 'DRY-RUN'}  adminMail=${cfg.adminEmail || '—'}`)

  await bootSweep()

  await pb.collection('objects').subscribe('*', async (e) => {
    try {
      const rec = e.record
      if (!rec || rec.type !== TYPE) return
      if (e.action === 'create') await onNewEntry(rec)
      else if (e.action === 'update' && stateOf(rec).verifiziert) await onVerified(rec, { withMail: true })
    } catch (err) { log('[event] Fehler: ' + (err?.message || err)) }
  })

  log('[agent] läuft — warte auf Events. Strg+C zum Beenden.')
}

main().catch(e => die(e?.message || e))
process.stdin.resume()
process.on('SIGINT', () => { log('[agent] SIGINT — beende.'); process.exit(0) })
process.on('SIGTERM', () => { log('[agent] SIGTERM — beende.'); process.exit(0) })
