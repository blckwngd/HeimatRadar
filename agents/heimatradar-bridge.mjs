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
import { createHmac, timingSafeEqual } from 'node:crypto'
import nodemailer from 'nodemailer'
import { EventSource } from 'eventsource'
import { AjnaManager } from './vendor/ajna/AjnaManager.js'
import { leseHeimatRadarSchalter, leseSignupEinstellungen, signupAbgleich } from './signup-abgleich.mjs'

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
const SOURCE = 'heimatradar'   // Agent-Name: Ziel von /api/agents/heimatradar/command
const log = (...a) => console.log(`[${new Date().toISOString()}]`, ...a)
const die = (m) => { console.error('✗ ' + m); process.exit(1) }

if (!cfg.suEmail || !cfg.suPass) {
  die(`HR_SU_EMAIL / HR_SU_PASSWORD fehlen${existsSync(resolve(__dirname, '.env')) ? ' in .env' : ' — es gibt noch keine .env'}.\n`
    + '  Einrichtung starten mit:  npm run setup')
}
// Ohne ADMIN_TOKEN gibt es keine signierten Freigabe-Links: Der Agent liefe
// zwar, lehnte aber jeden Annehmen/Ablehnen-Aufruf ab — das fällt sonst erst
// beim ersten echten Eintrag auf, also lieber hier warnen.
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
// Ajna liefert Objekt-IDs composite ("default:<rawId>"); Links und Kommandos
// tragen die ROHE ID — Präfix entfernen.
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
// Der Name der Person steht in app_data.heimatradar.name: users.name ist bei
// Ajna eindeutig und trägt bei Anmeldungen über die Website nur einen
// erzeugten Handle (gast-…). Ältere Konten (frühere Server-Route) haben den
// Namen noch in users.name.
const personName = (owner) => owner?.app_data?.heimatradar?.name || owner?.name || ''
function adminMailHtml(st, owner, acceptUrl, rejectUrl) {
  return `<h2>Neuer Hofflohmarkt-Eintrag</h2>
<ul>
  <li><b>Name:</b> ${esc(personName(owner))}</li>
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
<p>Hallo ${esc(personName(owner))},</p>
<p>dein Stand in der <b>${esc(st.strasse)} ${esc(st.hausnummer)}</b> ist jetzt auf der Karte sichtbar.</p>
<p><a href="${esc(seite('karte.html'))}">Zur Karte</a></p>`
}
async function ownerOf(rec) {
  return rec.owner ? await ajna.pb.collection('users').getOne(rec.owner).catch(() => null) : null
}

// ── Freigabe-Links: vom Agenten signiert, vom Agenten geprüft ──────────────
//
// Der Link in der Admin-Mail führt auf freigabe.html; die Seite schickt ein
// ANONYMES Kommando über Ajnas generische Route (/api/agents/heimatradar/
// command). Der Server prüft nichts — er reicht durch. Legitim ist der Aufruf,
// wenn die Seite NACHWEIST, das Token aus dem Link zu kennen (siehe
// nachweisGueltig): HMAC(ADMIN_TOKEN, "<aktion>:<objekt-id>"). Ein Token gilt
// genau für EIN Objekt und EINE Aktion: Aus einem Annehmen-Link wird kein
// Ablehnen-Link, und auf einen anderen Stand lässt er sich nicht übertragen.
// Das Geheimnis kennt nur der Agent (agents/.env); in pb_hooks/config.js steht
// nichts mehr, und der Server braucht keine HeimatRadar-Route.
const AKTIONEN = ['annehmen', 'ablehnen']

/** Adresse einer Frontend-Seite — PUBLIC_BASE_URL ist, wo die Website liegt. */
function seite(name) {
  return new URL(name, cfg.publicBaseUrl.replace(/\/?$/, '/')).href
}
function freigabeToken(aktion, raw) {
  return createHmac('sha256', cfg.adminToken).update(`${aktion}:${raw}`).digest('base64url').slice(0, 32)
}
/**
 * Nachweis prüfen, dass der Aufrufer das Token aus dem Link kennt — OHNE dass
 * das Token selbst über den Broker geht. Die Seite schickt statt des Tokens
 * einen HMAC darüber, gebunden an Aktion, Objekt, Antwortadresse und Zeit:
 *
 *   proof = HMAC-SHA256(token, "<aktion>:<id>:<antwort>:<ts>")
 *
 * Grund (Messung der Ajna-Seite): Realtime-Topics sind für jedes angemeldete
 * Konto mitlesbar, ein rohes Token im Kommando wäre also kein Geheimnis mehr.
 * Der Nachweis ist für Mitleser wertlos: an eine Antwortadresse gebunden, die
 * nur einmal angenommen wird, und nach zehn Minuten verfallen. Der Link in der
 * Mail bleibt dagegen so lange gültig wie bisher.
 */
const NACHWEIS_FENSTER_MS = 10 * 60 * 1000
const verbraucht = new Map()   // antwort → verfällt (ms)
function nachweisGueltig(aktion, raw, p) {
  if (!cfg.adminToken) return false
  const { proof, antwort, ts } = p || {}
  if (typeof proof !== 'string' || typeof antwort !== 'string' || !antwort || !Number.isFinite(Number(ts))) return false
  const jetzt = Date.now()
  if (Math.abs(jetzt - Number(ts)) > NACHWEIS_FENSTER_MS) return false
  for (const [k, bis] of verbraucht) if (bis < jetzt) verbraucht.delete(k)
  if (verbraucht.has(antwort)) return false
  const soll = Buffer.from(createHmac('sha256', freigabeToken(aktion, raw))
    .update(`${aktion}:${raw}:${antwort}:${ts}`).digest('base64url'))
  const ist = Buffer.from(proof)
  if (soll.length !== ist.length || !timingSafeEqual(soll, ist)) return false
  verbraucht.set(antwort, jetzt + NACHWEIS_FENSTER_MS)
  return true
}
function freigabeUrl(aktion, raw) {
  const u = new URL(seite('freigabe.html'))
  u.searchParams.set('id', raw)
  u.searchParams.set('aktion', aktion)
  u.searchParams.set('token', freigabeToken(aktion, raw))
  return u.href
}

/**
 * Kommando „annehmen"/„ablehnen" aus freigabe.html.
 *
 * Die Antwort geht — falls die Seite eine Antwortadresse mitschickt — als
 * Chat-Nachricht an dieses Topic; die Seite hört anonym auf `chat:<antwort>`.
 * Der Server verlangt kein Konto hinter der Adresse, nur einen angemeldeten
 * Absender, und das ist der Agent.
 */
async function onFreigabe(evt) {
  const aktion = String(evt?.command || '')
  if (!AKTIONEN.includes(aktion)) return
  const p = (evt.payload && typeof evt.payload === 'object') ? evt.payload : {}
  const raw = String(p.id || '')
  const antwort = (ok, code, text) => {
    log(`[freigabe] ${aktion} ${raw || '?'}: ${code}`)
    if (!p.antwort || typeof p.antwort !== 'string') return Promise.resolve()
    return ajna.sendChat(p.antwort.slice(0, 64), { text, meta: { ok, code, aktion, id: raw } })
      .catch(err => log('[freigabe] Antwort nicht zustellbar: ' + (err?.message || err)))
  }
  if (!/^[a-z0-9]{15}$/.test(raw)) return antwort(false, 'ungueltig', 'Ungültige Kennung.')
  if (!nachweisGueltig(aktion, raw, p)) return antwort(false, 'token', 'Der Link ist ungültig oder abgelaufen.')

  const rec = await ajna.pb.collection('objects').getOne(raw).catch(() => null)
  if (!rec || rec.type !== TYPE) return antwort(false, 'fehlt', 'Dieser Eintrag existiert nicht (mehr).')
  const id = `${ajna.defaultClient.id}:${raw}`   // Ajna-Routinen erwarten die zusammengesetzte ID

  if (aktion === 'annehmen') {
    const st = stateOf(rec)
    if (st.verifiziert) return antwort(true, 'bereits', 'Dieser Eintrag war bereits angenommen.')
    // Nur das Flag setzen — Freischalten (everyone:view) und Bestätigungsmail
    // übernimmt onUpdate über das Update-Event, wie bei jeder anderen Änderung.
    await ajna.updateObject(id, { state: { ...st, verifiziert: true } })
    return antwort(true, 'angenommen', 'Angenommen — der Stand erscheint in Kürze auf der Karte.')
  }

  // ablehnen: Eintrag weg, Wegwerf-Konto weg — aber NUR, wenn es wirklich
  // eines ist: Markierung `app_data.heimatradar.angelegt_von_hr` UND kein
  // weiteres Objekt (beliebigen Typs). Sonst löschte das Ablehnen eines Standes
  // das Konto einer Person, die dieselbe Ajna-Instanz für etwas anderes nutzt.
  const ownerId = rec.owner
  await ajna.deleteObject(id)
  addrCache.delete(id)
  if (ownerId) {
    try {
      const rest = await ajna.pb.collection('objects').getList(1, 1, { filter: `owner = "${ownerId}"` })
      if (rest.totalItems === 0) {
        const owner = await ajna.pb.collection('users').getOne(ownerId)
        // Ajnas Gastkonten-Flag (users.guest) oder HeimatRadars ältere Markierung.
        if (owner?.guest === true || owner?.app_data?.heimatradar?.angelegt_von_hr === true) {
          await ajna.pb.collection('users').delete(ownerId)
          log(`[freigabe] Wegwerf-Konto ${ownerId} gelöscht`)
        }
      }
    } catch (err) { log('[freigabe] Konto-Prüfung: ' + (err?.message || err)) }
  }
  return antwort(true, 'abgelehnt', 'Abgelehnt — der Eintrag wurde gelöscht.')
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
  // Ohne Freigabepflicht (requireEntryValidation=false) legt die Website den
  // Stand schon als verifiziert an — dann sofort veröffentlichen.
  if (st.verifiziert) await onVerified(rec, { withMail: true })

  const raw = rawId(rec.id)
  const accept = freigabeUrl('annehmen', raw)
  const reject = freigabeUrl('ablehnen', raw)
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

// ── Anmelde-Schalter abgleichen (config.js ↔ Ajna settings) ─────────────────
// Was das Formular anbietet (config.js) und was der Server annimmt (Ajnas
// settings signup.*) sind zwei Stellen. Eine Abweichung fiele sonst erst auf,
// wenn eine Person das Formular vergeblich ausgefüllt hat — deshalb beim
// Start melden. Nur melden: Die Einstellung gehört der Instanz, nicht uns
// (setzen kann sie `npm run setup` auf Nachfrage). Siehe signup-abgleich.mjs.
async function meldeSignupAbgleich() {
  const cfgPath = resolve(__dirname, '..', 'pocketbase', 'pb_hooks', 'config.js')
  if (!existsSync(cfgPath)) { log('[cfg] pb_hooks/config.js nicht gefunden — Abgleich der Anmelde-Schalter übersprungen'); return }
  try {
    const hrCfg = leseHeimatRadarSchalter(readFileSync(cfgPath, 'utf8'))
    const einst = await leseSignupEinstellungen(cfg.pbUrl, ajna.pb.authStore.token)
    const a = signupAbgleich(hrCfg, einst)
    log(`[cfg] ${a.zusammenfassung}`)
    for (const h of a.hinweise) log(`[cfg] ${h}`)
    for (const w of a.warnungen) console.warn(`⚠ ${w}`)
  } catch (err) {
    log(`[cfg] Abgleich der Anmelde-Schalter nicht möglich: ${err?.message || err}`)
  }
}

// ── Start ───────────────────────────────────────────────────────────────────
async function main() {
  await ajna.pb.collection('_superusers').authWithPassword(cfg.suEmail, cfg.suPass)
  log(`[pb] eingeloggt als Superuser ${cfg.suEmail} @ ${cfg.pbUrl}`)
  log(`[cfg] geocoding=${cfg.gmapsKey ? 'an' : 'AUS'}  smtp=${cfg.smtp.host ? 'an' : 'DRY-RUN'}  adminMail=${cfg.adminEmail || '—'}`)

  await meldeSignupAbgleich()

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

  // Freigabe-Links aus der Admin-Mail: Der Klick landet auf freigabe.html, die
  // Seite schickt ein ANONYMES Kommando über Ajnas generische Route. Legitim
  // ist es nur mit dem signierten Token — das prüft onFreigabe.
  await ajna.onAgentCommand(SOURCE, (evt) => {
    onFreigabe(evt).catch(err => log('[freigabe] Fehler: ' + (err?.message || err)))
  }, { public: true })

  log('[agent] läuft — warte auf Events. Strg+C zum Beenden.')
}

main().catch(e => die(e?.message || e))
process.stdin.resume()
process.on('SIGINT', () => { log('[agent] SIGINT — beende.'); process.exit(0) })
process.on('SIGTERM', () => { log('[agent] SIGTERM — beende.'); process.exit(0) })
