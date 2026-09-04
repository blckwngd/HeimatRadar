#!/usr/bin/env node
//
// agents/heimatradar-bridge.mjs — autonomer HeimatRadar-Agent ("Bridge")
//
// Dockt als PocketBase-**Superuser** an die HeimatRadar-Instanz an und
// übernimmt die Seiteneffekte rund um Stände (type "hofflohmarkt-stand"):
//
//   • Neuer Eintrag      → Adresse geocoden (Google Maps) → lat/lon;
//                          Benachrichtigung an Admin mit Accept/Reject-Links.
//   • Adresse geändert   → Koordinaten neu geocoden.
//   • Verifiziert        → öffentlich freischalten (everyone:view-ACE) +
//                          Bestätigungsmail an die teilnehmende Person.
//   • Boot-Sweep         → verpasste Geocodings/Freischaltungen nachholen.
//
// Objekt-Operationen laufen über die **Ajna-Bibliothek** (AjnaManager):
// moveObject (Koordinaten), addPermission/listPermissions (Freischaltung).
// Realtime-Events werden direkt am PB-SDK abonniert, weil die Event-Action
// (create/update) gebraucht wird, die onObjectsChanged() nicht liefert.
// Superuser-Auth + arbiträre User-Reads laufen über `ajna.pb` (Escape-Hatch),
// da der Superuser nicht über die users-Collection authentifiziert.
//
// Mail über eigenes SMTP (nodemailer); ohne SMTP-Config Dry-Run (nur Log).
// Konfiguration via .env (siehe .env.example). Start:  npm start

import { readFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import nodemailer from 'nodemailer'
import { EventSource } from 'eventsource'
import { AjnaManager } from './vendor/ajna/AjnaManager.js'

if (typeof globalThis.EventSource !== 'function') globalThis.EventSource = EventSource

const __dirname = dirname(fileURLToPath(import.meta.url))

// ── .env laden ──────────────────────────────────────────────────────────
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

if (!cfg.suEmail || !cfg.suPass) {
  die(`HR_SU_EMAIL / HR_SU_PASSWORD fehlen${existsSync(resolve(__dirname, '.env')) ? ' in .env' : ' — es gibt noch keine .env'}.\n`
    + '  Einrichtung starten mit:  npm run setup')
}
// Der Agent würde ohne Token zwar laufen, aber die Accept-Links aus der
// Admin-Mail liefen alle ins 401 — das fällt sonst erst beim ersten echten
// Eintrag auf, also lieber hier warnen.
if (!cfg.adminToken) {
  console.warn('⚠ ADMIN_TOKEN fehlt — die Annehmen/Ablehnen-Links funktionieren nicht. (npm run setup)')
}

// ── Ajna-Anbindung (Superuser) ────────────────────────────────────────────
import PocketBase from 'pocketbase'
const pb = new PocketBase(cfg.pbUrl)
pb.autoCancellation(false)
const ajna = new AjnaManager({ pb })   // Ajna-Routinen über diesen Manager

// ── Mailer (nodemailer; ohne Host = Dry-Run) ──────────────────────────────
let mailer = null
if (cfg.smtp.host) {
  mailer = nodemailer.createTransport({
    host: cfg.smtp.host, port: cfg.smtp.port, secure: cfg.smtp.secure,
    auth: cfg.smtp.user ? { user: cfg.smtp.user, pass: cfg.smtp.pass } : undefined,
  })
}
async function sendMail(to, subject, html) {
  if (!to) return
  if (!mailer) { log(`[mail] DRY-RUN (kein SMTP) → ${to}: "${subject}"`); return }
  await mailer.sendMail({ from: cfg.smtp.from, to, subject, html })
  log(`[mail] gesendet → ${to}: "${subject}"`)
}

// ── Geocoding (Google Maps) ────────────────────────────────────────────────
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

// ── Helfer (Ajna-Routinen für die Operationen) ─────────────────────────────
const stateOf = (rec) => (rec && rec.state && typeof rec.state === 'object') ? rec.state : {}
// Ajna liefert Objekt-IDs composite ("default:<rawId>"); die PB-Routen
// (/accept,/reject) erwarten die ROHE ID — Präfix entfernen.
const rawId = (id) => (id && String(id).includes(':')) ? String(id).slice(String(id).indexOf(':') + 1) : id
const addrKey = (rec) => {
  const st = stateOf(rec)
  return (st.strasse && st.hausnummer) ? (st.strasse + '\u0000' + st.hausnummer) : null
}
const hasCoords = (rec) => rec.lat != null && rec.lon != null && !(rec.lat === 0 && rec.lon === 0)

async function hasEveryoneViewAce(objectId) {
  const aces = await ajna.listPermissions(objectId)
  return aces.some(a => a.subject_type === 'everyone' && (a.rights || []).indexOf('view') >= 0)
}
async function publish(objectId) {
  await ajna.addPermission(objectId, { subject_type: 'everyone', subject: '', rights: ['view'], interact_actions: [] })
}
async function setCoords(objectId, strasse, hausnummer) {
  const c = await geocode(strasse, hausnummer)
  if (c) { await ajna.moveObject(objectId, c.lat, c.lon); log(`[geo] ${objectId} → ${c.lat}, ${c.lon}`); return true }
  return false
}

/** Adresse → Koordinaten im Auge behalten, um Änderungen zu erkennen. */
const addrCache = new Map()

// ── Mail-Inhalte ───────────────────────────────────────────────────────────
function esc(s) { return ('' + (s ?? '')).replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c])) }
function adminMailHtml(st, owner, acceptUrl, rejectUrl) {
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
<p><a href="${esc(acceptUrl)}">✅ Annehmen</a> &nbsp;|&nbsp; <a href="${esc(rejectUrl)}">❌ Ablehnen</a></p>`
}
function confirmMailHtml(st, owner) {
  return `<h2>Deine Teilnahme ist bestätigt</h2>
<p>Hallo ${esc(owner?.name)},</p>
<p>dein Stand in der <b>${esc(st.strasse)} ${esc(st.hausnummer)}</b> ist jetzt auf der Karte sichtbar.</p>
<p><a href="${esc(cfg.publicBaseUrl)}/karte">Zur Karte</a></p>`
}
async function ownerOf(rec) {
  return rec.owner ? await ajna.pb.collection('users').getOne(rec.owner).catch(() => null) : null
}

// ── Darstellung für Ajna-Clients (Karte + AR) ──────────────────────────────
//
// HeimatRadars eigene Karte baut ihre Symbole selbst aus `state.icon`. Der
// generische Ajna-Client kann das nicht wissen — er liest `appearance`. Ohne
// das erscheinen Stände dort als namenlose Fallback-Kreuze.
//
// `label` ist eine VORLAGE, keine fertige Zeile: die Entfernung kennt nur das
// Gerät des Besuchers und ändert sich mit jedem Schritt. Der Client setzt sie
// ein und zeichnet daraus die Tafel samt Bodensäule.
const ICON_EMOJI = {
  store: '🛍️', cart: '🛒', food: '🍽️', coffee: '☕',
  info: 'ℹ️', parking: '🅿️', toilet: '🚻',
}
const STAND_COLOR = '#3f8f10'

function appearanceFor(rec) {
  const st = stateOf(rec)
  return {
    emoji: ICON_EMOJI[st.icon] || ICON_EMOJI.store,
    color: STAND_COLOR,
    // Zeile 1: Symbol, Adresse, Entfernung. Zeile 2: wie viele Stände dort
    // stehen — die Ein-/Mehrzahl wählt der Client (`|Stand|Stände`), damit die
    // Grammatik nicht in den Daten landet. Das Angebot steht bewusst NICHT
    // hier: es ist oft lang und macht die Tafel im Vorbeigehen unlesbar.
    label: '{emoji} {state.strasse} {state.hausnummer} · {distance}\n{state.anzahl|Stand|Stände}',
  }
}

/**
 * JSON mit sortierten Schlüsseln — zum Vergleichen. PocketBase liefert ein
 * JSON-Feld mit ALPHABETISCH sortierten Schlüsseln zurück; `appearanceFor`
 * baut es in Schreibreihenfolge (emoji, color, label). Ein naives
 * JSON.stringify-Paar war deshalb NIE gleich: Der Agent schrieb die
 * Darstellung, bekam sein eigenes Update-Event, schrieb erneut — 342.000
 * Schreibvorgänge in einer halben Stunde, gefunden beim Test gegen eine
 * Ajna-Instanz mit vorhandenem `appearance`-Feld (auf der eigenen Instanz
 * fehlte das Feld zuvor, da fiel es nicht auf).
 */
function canon(o) {
  if (!o || typeof o !== 'object') return JSON.stringify(o)
  if (Array.isArray(o)) return '[' + o.map(canon).join(',') + ']'
  return '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + canon(o[k])).join(',') + '}'
}

/** Darstellung setzen, aber nur wenn sie sich wirklich ändert. */
async function ensureAppearance(rec) {
  const soll = appearanceFor(rec)
  const ist = (rec.appearance && typeof rec.appearance === 'object') ? rec.appearance : null
  // Reihenfolge-unabhängiger Vergleich (siehe canon): sonst schriebe jeder
  // Tick erneut und löste ein Update-Event aus, das wieder hier landet.
  if (ist && canon(ist) === canon(soll)) return false
  await ajna.updateObject(rec.id, { appearance: soll })
  log(`[look] ${rec.id} Darstellung gesetzt (${soll.emoji})`)
  return true
}

// ── Event-Handler ───────────────────────────────────────────────────────────
async function onNewEntry(rec) {
  log(`[event] neuer Eintrag ${rec.id}`)
  const st = stateOf(rec)
  // Cache VOR dem Geocoding setzen: das von moveObject ausgelöste Update-Event
  // soll nicht erneut als "Adresse geändert" gewertet werden (Doppel-Geocoding).
  addrCache.set(rec.id, addrKey(rec))
  if (st.strasse && st.hausnummer) await setCoords(rec.id, st.strasse, st.hausnummer)
  await ensureAppearance(rec)

  const raw = rawId(rec.id)
  const accept = `${cfg.publicBaseUrl}/accept/${raw}?token=${encodeURIComponent(cfg.adminToken)}`
  const reject = `${cfg.publicBaseUrl}/reject/${raw}?token=${encodeURIComponent(cfg.adminToken)}`
  if (!mailer) {
    log(`[admin] DRY-RUN — Annehmen: ${accept}`)
    log(`[admin] DRY-RUN — Ablehnen: ${reject}`)
  }
  if (cfg.adminEmail) await sendMail(cfg.adminEmail, 'Neuer Hofflohmarkt-Eintrag', adminMailHtml(st, await ownerOf(rec), accept, reject))
}

async function onUpdate(rec) {
  // Symbol/Angebot können sich beim Bearbeiten ändern → Darstellung nachziehen.
  await ensureAppearance(rec)
  // Adresse geändert → neu geocoden
  const key = addrKey(rec)
  if (key && addrCache.get(rec.id) !== key) {
    const st = stateOf(rec)
    log(`[event] Adresse geändert ${rec.id} → neu geocoden`)
    await setCoords(rec.id, st.strasse, st.hausnummer)
    addrCache.set(rec.id, key)
  }
  // Verifiziert → öffentlich freischalten
  if (stateOf(rec).verifiziert) await onVerified(rec, { withMail: true })
}

async function onVerified(rec, { withMail }) {
  if (await hasEveryoneViewAce(rec.id)) return
  await publish(rec.id)
  log(`[ace] ${rec.id} öffentlich freigeschaltet (everyone:view)`)
  if (withMail) {
    const owner = await ownerOf(rec)
    if (owner?.email) await sendMail(owner.email, 'Deine Teilnahme ist bestätigt', confirmMailHtml(stateOf(rec), owner))
  }
}

// ── Boot-Sweep (ohne Mail, um Re-Sends bei Neustart zu vermeiden) ──────────
async function bootSweep() {
  const all = ajna.getObjects().filter(o => o.type === TYPE)
  log(`[sweep] ${all.length} Stände geprüft`)
  for (const rec of all) {
    try {
      addrCache.set(rec.id, addrKey(rec))
      const st = stateOf(rec)
      if (!hasCoords(rec) && st.strasse && st.hausnummer) await setCoords(rec.id, st.strasse, st.hausnummer)
      await ensureAppearance(rec)     // holt Bestandsdaten nach
      if (st.verifiziert) await onVerified(rec, { withMail: false })
    } catch (e) { log(`[sweep] ${rec.id} Fehler: ${e?.message || e}`) }
  }
}

// ── Start ───────────────────────────────────────────────────────────────────
async function main() {
  await ajna.pb.collection('_superusers').authWithPassword(cfg.suEmail, cfg.suPass)
  log(`[pb] eingeloggt als Superuser ${cfg.suEmail} @ ${cfg.pbUrl}`)
  log(`[cfg] geocoding=${cfg.gmapsKey ? 'an' : 'AUS'}  smtp=${cfg.smtp.host ? 'an' : 'DRY-RUN'}  adminMail=${cfg.adminEmail || '—'}`)

  await ajna.refreshObjects()   // lädt Objekte + aktiviert das Realtime-Abo (Ajna)
  await bootSweep()

  // Collection-weite Realtime-Events MIT Action über die Ajna-Lib.
  ajna.onObjectEvent(async (rec, action) => {
    try {
      if (!rec || rec.type !== TYPE) return
      if (action === 'create') await onNewEntry(rec)
      else if (action === 'update') await onUpdate(rec)
    } catch (err) { log('[event] Fehler: ' + (err?.message || err)) }
  })

  log('[agent] läuft — warte auf Events. Strg+C zum Beenden.')
}

main().catch(e => die(e?.message || e))
process.stdin.resume()
process.on('SIGINT', () => { log('[agent] SIGINT — beende.'); process.exit(0) })
process.on('SIGTERM', () => { log('[agent] SIGTERM — beende.'); process.exit(0) })
