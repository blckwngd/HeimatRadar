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

import { readFileSync, existsSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHmac, timingSafeEqual, randomUUID, randomBytes } from 'node:crypto'
import { createAccessKey, openRequest, makeTicket, checkTicket, rateLimiter } from './access.mjs'
import nodemailer from 'nodemailer'
import { EventSource } from 'eventsource'
import { AjnaManager } from './vendor/ajna/AjnaManager.js'
import { MARKET_KEY_PREFIX, slugProblem, validateMarket, validateImprint, siteConfig, timeText, parseDate, expiryOf, isEmail }
  from './markets.mjs'
import { typeOf, FILES_MAX, FILE_MAX_BYTES } from './mail-files.mjs'
import { MAILS, validateTemplate, renderTemplate, placeImages } from './mail-templates.mjs'
import { createMailStore } from './mail-store.mjs'
import { createMailings } from './mailing.mjs'
import '../pocketbase/pb_public/inc/heimatradar/address.js'   // legt HR_ADDRESS an, dieselben Regeln wie im Formular
import { readHookConfig, writeConfigJson, loadWordings, writeMarketPages, removeMarketPages, linkDomains } from '../tools/build-pages.mjs'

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
  adminToken:    process.env.ADMIN_TOKEN || '',
  // Erste Person, die Flohmärkte anlegen darf. Weitere nimmt sie selbst auf.
  // ADMIN_EMAIL hieß die Angabe, als es nur einen Flohmarkt gab.
  operatorEmail: (process.env.BETREIBER_EMAIL || process.env.ADMIN_EMAIL || '').trim(),
  publicBaseUrl: process.env.PUBLIC_BASE_URL || 'http://127.0.0.1:8090',
  // Der eigene Webserver holt die Kartenbilder ab (deploy/Caddyfile.template).
  mapProxy: process.env.MAP_PROXY === 'true',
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
const CONTACT_TYPE = 'fleamarket-contact'   // Kontaktdaten zu EINEM Stand, nie öffentlich
const JOB_TYPE = 'fleamarket-job'           // Auftrag aus Assistent und Einstellungen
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
import { htmlToText } from './mail-text.mjs'
const pb = new PocketBase(cfg.pbUrl)
pb.autoCancellation(false)
const ajna = new AjnaManager({ pb })   // Ajna-Routinen über diesen Manager

// ── Mailer (nodemailer; ohne Host = Dry-Run) ──────────────────────────────
let mailer = null
if (cfg.smtp.host) {
  mailer = nodemailer.createTransport({
    host: cfg.smtp.host, port: cfg.smtp.port, secure: cfg.smtp.secure,
    auth: cfg.smtp.user ? { user: cfg.smtp.user, pass: cfg.smtp.pass } : undefined,
    // Die Vorgaben von nodemailer sind Minuten; so lange wartet keine Seite auf ihren Auftrag.
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
  })
}
let mailOk = true   // steht in status.json, siehe writeStatus
async function sendMail(to, subject, html, { replyTo, attachments } = {}) {
  if (!to) return
  if (!mailer) { log(`[mail] DRY-RUN (kein SMTP) → ${to}: "${subject}"`); return }
  try { await mailer.sendMail({ from: cfg.smtp.from, to, subject, html, text: htmlToText(html), ...(replyTo ? { replyTo } : {}), ...(attachments?.length ? { attachments } : {}) }) }
  catch (err) {
    // Eine vertippte Empfängeradresse ist keine Störung des Versands.
    if (err?.command !== 'RCPT TO') mailOk = false
    throw err
  }
  mailOk = true
  log(`[mail] gesendet → ${to}: "${subject}"`)
}

// ── Geocoding (Google Maps) ────────────────────────────────────────────────
async function geocode(strasse, hausnummer, place) {
  if (!cfg.gmapsKey) { log('[geo] kein GOOGLE_MAPS_API_KEY — übersprungen'); return null }
  const addr = `${strasse} ${hausnummer}, ${place.zip} ${place.city}, ${place.country}`
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(addr)}&language=de&key=${cfg.gmapsKey}`
  try {
    const data = await (await fetch(url)).json()
    if (data.status === 'OK' && data.results[0]) {
      const r = data.results[0]
      const loc = r.geometry.location
      // `partial_match` ist GOOGLES EIGENE Auskunft, dass es die Eingabe nicht
      // genau getroffen hat — das genaueste Zeichen für einen Tippfehler in der
      // Straße, das zu haben ist, und es kostet keine Konfiguration.
      // `formatted_address` ist, was Google verstanden hat; nur damit kann ein
      // Organisator entscheiden, ob es passt.
      return {
        lat: loc.lat, lon: loc.lng,
        partial: r.partial_match === true,
        formatted: String(r.formatted_address || ''),
        // Amtliche Schreibweise; `long_name`, weil `formatted_address` abkürzt.
        street: String((r.address_components || []).find(c => (c.types || []).includes('route'))?.long_name || ''),
      }
    }
    log(`[geo] ${data.status}: ${data.error_message || ''}`)
    return null
  } catch (e) { log('[geo] Fehler: ' + (e?.message || e)); return null }
}

/** Kartenmitte für einen Ort: Google, sonst OpenStreetMap. null = nicht gefunden. */
async function geocodePlace({ zip, city, country }) {
  const hit = cfg.gmapsKey ? await geocode('', '', { zip, city, country }) : null
  if (hit) return [hit.lat, hit.lon]
  for (let attempt = 1; attempt <= 2; attempt++) try {
    const q = encodeURIComponent(`${zip} ${city}, ${country}`)
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${q}`, {
      headers: { 'User-Agent': 'HeimatRadar (https://github.com/blckwngd/HeimatRadar)' }, signal: AbortSignal.timeout(8000),
    })
    const t = (await r.json())?.[0]
    return t ? [Number(t.lat), Number(t.lon)] : null
  } catch (e) { log('[geo] Ortssuche fehlgeschlagen: ' + (e?.message || e)) }
  return null
}

/** Kartenmitte nachholen, wo sie beim Anlegen nicht zu bekommen war. */
async function findMissingPlaces() {
  for (const slug of [...markets.keys()]) {
    if (markets.get(slug)?.coords) continue
    const coords = await geocodePlace(markets.get(slug))
    const market = markets.get(slug)   // kann inzwischen geändert oder entfernt sein
    if (coords && market && !market.coords) await saveMarket({ ...market.data, coords })
  }
}

/** Entfernung in km (Haversine) — nur für die Plausibilitätsprüfung. */
function distanzKm(lat1, lon1, lat2, lon2) {
  const r = (d) => (d * Math.PI) / 180
  const dLat = r(lat2 - lat1), dLon = r(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(a))
}

/**
 * Mitte der Veranstaltung, aus dem BESTAND geschätzt — Median der vorhandenen
 * Koordinaten.
 *
 * WARUM NICHT AUS DER KONFIGURATION: Verwalter sollen keine Geokoordinaten
 * eintragen müssen. Der Median kalibriert sich selbst, braucht nichts, und ist
 * gegen einzelne Ausreißer unempfindlich — anders als ein Mittelwert, den ein
 * falsch gesetzter Stand mitzöge.
 *
 * Unter `MIN_FUER_MITTE` Ständen gibt es keine verlässliche Mitte; dann wird
 * nicht geprüft, statt zu raten.
 */
const MIN_FUER_MITTE = 5
const ADR_MAX_KM = parseFloat(process.env.ADR_MAX_KM || '15')

function mitteAusBestand(market) {
  const punkte = stallsOf(market.slug).filter(hasCoords)
  if (punkte.length < MIN_FUER_MITTE) return market.coords ? { lat: market.coords[0], lon: market.coords[1] } : null
  const median = (xs) => {
    const s = [...xs].sort((a, b) => a - b)
    const m = Math.floor(s.length / 2)
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
  }
  return { lat: median(punkte.map(p => p.lat)), lon: median(punkte.map(p => p.lon)) }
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

// ── Verfallsdatum aus dem Termin ───────────────────────────────────────────
//
// Aus dem Termin des Flohmarkts wird `state.expires_at` in jedem Stand, und
// Ajnas Cron `object_expiry` löscht ihn danach. Die sieben Tage sind die Zusage
// aus dem Datenschutzhinweis. AUCH UNFREIGEGEBENE STÄNDE bekommen das Datum:
// Eine Anmeldung, die niemand bearbeitet hat, soll nicht ewig liegen bleiben.
//
// Ein bereits ABGELAUFENES Datum wird nie geschrieben (registerMarket): Der Cron
// löschte sonst beim nächsten Lauf den ganzen Bestand. So geschehen am
// 20.10.2026 in der Testumgebung, wo noch der Vorjahrestermin stand.

/** Das Verfallsdatum in einen Stand eintragen, falls es dort fehlt oder abweicht. */
async function ensureExpiry(rec, market) {
  const iso = market.expiryIso
  if (!iso) return false
  const st = stateOf(rec)
  if (st.expires_at === iso) return false
  await ajna.updateObject(composite(rec.id), { state: { ...st, expires_at: iso } })
  return true
}

// ── Mehrere Flohmärkte ─────────────────────────────────────────────────────
//
// Jeder Stand gehört zu genau EINEM Flohmarkt (`state.market`). Daran hängt, welche Gruppe ihn sieht, wohin die Mail geht
// und wann er verfällt.
//
// WARUM DIE ZUGEHÖRIGKEIT FESTGEHALTEN WIRD (`pinned`): Die Orga-Gruppe darf
// `state` schreiben. Ohne Festhalten könnte sie einen Stand mit einer einzigen
// Änderung auf die Karte eines anderen Ortes setzen. Maßgeblich ist deshalb die
// Berechtigung, die dieser Agent beim Anlegen vergeben hat: Sie liegt
// außerhalb dessen, was die Gruppe ändern darf, und übersteht einen Neustart.
const markets = new Map()   // slug → { slug, name, group, expiryIso, zip, city, country, coords, data }
const pinned = new Map()    // rohe Stand-ID → slug
let siteDefaults = {}       // technische Vorgaben der Website (config.js oder Voreinstellung)
let wordings = null         // deutsche Umformulierungen aus lang/de.js

const composite = (id) => (String(id).includes(':') ? String(id) : `${ajna.defaultClient.id}:${id}`)
const jsonValue = (v) => {
  if (typeof v !== 'string') return v
  try { return JSON.parse(v) } catch { return v }
}

function registerMarket(data) {
  const slug = data.slug
  const end = expiryOf(data.date, data.cleanup_days ?? 7)
  const before = markets.get(slug)
  markets.set(slug, {
    slug, name: data.name, group: data.group,
    expiryIso: end && end.getTime() > Date.now() ? end.toISOString() : null,
    zip: data.zip, city: data.city, country: data.country, coords: data.coords || null,
    domainLive: !!data.domain && before?.data.domain === data.domain && before.domainLive,
    data,
  })
  return markets.get(slug)
}

/** Alle Flohmärkte aus den Instanz-Einstellungen lesen und ihre Seiten erzeugen. */
async function loadMarkets() {
  const list = await ajna.pb.collection('settings').getFullList({ filter: `key ~ "${MARKET_KEY_PREFIX}%"` })
  for (const row of list) {
    const data = jsonValue(row.value)
    const slug = String(row.key).slice(MARKET_KEY_PREFIX.length)
    if (!data || data.slug !== slug || slugProblem(slug) || !data.group) {
      log(`⚠ [markt] Einstellung ${row.key} ist unvollständig — übersprungen`); continue
    }
    const m = registerMarket(data)
    try { buildPages(m) } catch (err) { log(`⚠ [markt] ${slug}: Seiten nicht erzeugt (${err?.message || err})`) }
    log(`[markt] ${slug}: "${m.name}" am ${data.date}, Anmeldung ${HR_SIGNUP.signupState(data).open ? 'offen' + (data.signup_until ? ` bis ${data.signup_until}` : '') : 'geschlossen'}`
      + (m.expiryIso ? '' : ' — Termin vorbei, kein Verfallsdatum'))
  }
}

// ── Eigene Domain ──────────────────────────────────────────────────────────
//
// Ein Flohmarkt darf zusätzlich unter einer eigenen Domain erreichbar sein. In
// Mails und QR-Codes steht sie ERST, WENN SIE ANTWORTET: Der DNS-Eintrag liegt
// bei jemand anderem und kommt oft Tage später oder mit Tippfehler. Unter
// `/<slug>/` bleiben die Seiten immer erreichbar.
const DOMAIN_CHECK_MS = 60 * 60 * 1000
const homeHost = () => new URL(cfg.publicBaseUrl).hostname

function syncDomains() {
  const wanted = new Map([...markets.values()].filter(m => m.data.domain).map(m => [m.data.domain, m.slug]))
  try { linkDomains(wanted) } catch (err) { log('⚠ [domain] Verweise nicht angelegt: ' + (err?.message || err)) }
}

function domainProblem(domain, slug) {
  if (!domain) return null
  if (domain === homeHost()) return 'reserved'
  return [...markets.values()].some(m => m.slug !== slug && m.data.domain === domain) ? 'taken' : null
}

/** Zeigt die Domain auf die Seiten dieses Flohmarkts? Beim ersten Mal entsteht dabei das Zertifikat. */
async function checkDomain(market) {
  const { domain } = market.data
  if (!domain) return false
  let live = false
  try {
    const r = await fetch(`https://${domain}/config.json`, { redirect: 'error', signal: AbortSignal.timeout(15000) })
    live = r.ok && (await r.json()).market === market.slug
  } catch { /* noch kein DNS-Eintrag, kein Zertifikat oder fremder Server */ }
  if (markets.get(market.slug) === market && live !== market.domainLive) {
    market.domainLive = live
    log(`[domain] ${domain} (${market.slug}): ${live ? 'erreichbar' : 'nicht mehr erreichbar'}`)
    buildPages(market)
  }
  return live
}

const checkDomains = () => Promise.all([...markets.values()].map(checkDomain))

function buildPages(market) {
  const urls = { home: cfg.publicBaseUrl.replace(/\/?$/, '/'), url: market.domainLive ? `https://${market.data.domain}/` : '' }
  const n = writeMarketPages(market.slug, siteConfig(siteDefaults, market.data, urls), wordings)
  if (n) log(`[markt] ${market.slug}: ${n} Seite(n) erzeugt`)
}

async function putSetting(key, value, note, isPublic = true) {
  const col = ajna.pb.collection('settings')
  const row = await col.getFirstListItem(`key = ${JSON.stringify(key)}`).catch(() => null)
  if (row) return col.update(row.id, { value, public: isPublic })
  return col.create({ key, value, public: isPublic, note })
}

async function saveMarket(data) {
  await putSetting(MARKET_KEY_PREFIX + data.slug, data, 'Flohmarkt, verwaltet vom HeimatRadar-Agenten — Änderungen über einstellungen.html.')
  const m = registerMarket(data)
  buildPages(m)
  syncDomains()
  return m
}

// ── Mails an Teilnehmende ─────────────────────────────────────────────────
//
// Texte, Bilder und Dateien pflegt jede Organisation selbst (einstellungen.html),
// die Standardtexte stehen in mail-templates.mjs, die Ablage in mail-store.mjs.
const MAIL_DIR = resolve(__dirname, '../pocketbase/pb_data/heimatradar')
const mailStore = createMailStore({ dataDir: MAIL_DIR, publicDir: resolve(__dirname, '../pocketbase/pb_public') })
const MAIL_PAUSE_MS = Number(process.env.MAIL_PAUSE_MS || 2000)
const mailings = createMailings({ dataDir: MAIL_DIR, send: sendMailingTo, pauseMs: MAIL_PAUSE_MS, log })

/**
 * Mails nach Freigabe, Ablehnung und Löschen: eine nach der anderen. Wer viele
 * Stände auf einmal bearbeitet, öffnete sonst ebenso viele Verbindungen zugleich,
 * und Mail-Anbieter sperren so etwas. Der Auftrag selbst wartet nicht darauf.
 */
let mailQueue = Promise.resolve(), mailsWaiting = 0
function queueMail(fn) {
  mailsWaiting++
  mailQueue = mailQueue.then(fn).catch(err => log('[mail] Fehler: ' + (err?.message || err)))
    .then(() => (--mailsWaiting ? new Promise(r => setTimeout(r, MAIL_PAUSE_MS)) : null))
}

const isApproved = (rec, slug) => approved.get(slug)?.has(rawId(rec.id)) === true
const addressOf = (rec) => { const st = stateOf(rec); return `${st.strasse ?? ''} ${st.hausnummer ?? ''}`.trim() }

/** Eine der Mails aus mail-templates.mjs mit den Angaben zu diesen Ständen (einer Person) füllen. */
function composeMail(key, market, stalls, contact, link = null) {
  const { data } = market, { mode, list } = mailStore.filesOf(market.slug, key)
  const files = list.filter(file => {
    const there = existsSync(mailStore.filePath(market.slug, file.id))
    if (!there) log(`[mail] ${market.slug}: Datei ${file.id} fehlt auf der Platte, Mail geht ohne raus`)
    return there
  })
  const all = stallsOf(market.slug).filter(o => isApproved(o, market.slug))
  const mail = renderTemplate(mailStore.of(market.slug).templates[key] || MAILS[key], {
    name: stateOf(contact).name || '', adresse: [...new Set(stalls.map(addressOf))].join(' und '), flohmarkt: market.name,
    wochentag: parseDate(data.date)?.toLocaleDateString('de-DE', { weekday: 'long' }) || '',
    termin: data.date, uhrzeit: timeText(data.time_from, data.time_to), kontakt: data.contact_email,
    standzahl: all.reduce((sum, o) => sum + Math.max(1, Number(stateOf(o).anzahl) || 1), 0),
    standorte: new Set(all.map(addressOf)).size,
  }, { karte: seite('karte.html', market), druck: seite('druck.html', market), standlink: link?.url || null },
  mode === 'link' ? files.map(({ id, name }) => ({ name, url: seite(`dateien/${id}/${encodeURIComponent(name)}`, market) })) : [])
  return { ...mail, mode, files }
}

/** @param stalls Stände EINER Person. @param link persönlicher Link oder null. */
async function sendParticipantMail(to, key, market, stalls, contact, link = null) {
  const { subject, html, mode, files } = composeMail(key, market, stalls, contact, link)
  const attachments = mode === 'link' ? [] : files.map(({ id, name }) =>
    ({ filename: name, path: mailStore.filePath(market.slug, id), contentType: typeOf(name) }))
  // Bilder eingebettet statt verlinkt: Viele Programme laden fremde Bilder erst auf Nachfrage.
  const body = placeImages(html, (name) => {
    const path = mailStore.imagePath(market.slug, name), cid = `${name}@heimatradar`
    if (!existsSync(path)) return null
    if (!attachments.some(a => a.cid === cid)) attachments.push({ filename: name, path, cid, contentType: typeOf(name), contentDisposition: 'inline' })
    return 'cid:' + cid
  })
  await sendMail(to, subject, body, { replyTo: market.data.contact_email, attachments })
}

/** Wie oben, und festhalten, dass die Mail raus ist. */
async function sendAndRecord(to, key, market, stalls, contact, link) {
  await sendParticipantMail(to, key, market, stalls, contact, link)
  if (mailer) mailings.record(market.slug, key, stalls.map(o => rawId(o.id)))
}

/** Wohin geht Post zu diesem Stand? Den persönlichen Link gibt es nur für die Adresse des Kontos. */
async function recipientOf(rec, market) {
  const contact = await ensureContact(rec, market), owner = await ownerOf(rec)
  const to = stateOf(contact).email || owner?.email || ''
  return { to, contact, linkFor: owner?.email && owner.email === to ? owner : null }
}

/** Die Personen zu diesen Ständen: eine je Mail-Adresse. `without`: Stände ohne Adresse. */
async function participantsOf(market, stalls) {
  const contacts = await ajna.pb.collection('objects').getFullList({
    filter: ajna.pb.filter(`type = "${CONTACT_TYPE}" && state.market = {:m}`, { m: market.slug }) })
  const people = new Map(), without = []
  for (const rec of stalls) {
    const raw = rawId(rec.id)
    // Der Besitzer muss passen: Kontaktdatensätze kann jedes Konto anlegen.
    const contact = contacts.find(k => k.owner === rec.owner && stateOf(k).stall === raw)
    const to = stateOf(contact).email || (await ownerOf(rec))?.email
    if (!to) { without.push(raw); continue }
    const key = to.toLowerCase()
    if (!people.has(key)) people.set(key, [])
    people.get(key).push(raw)
  }
  return { people: [...people.values()], without }
}

/** Eine Person einer Rundmail bedienen. false = kein passender Stand mehr da. */
async function sendMailingTo(slug, key, raws) {
  const market = markets.get(slug)
  const stalls = market ? stallsOf(slug).filter(o => raws.includes(rawId(o.id)) && (MAILS[key].single === 'any' || isApproved(o, slug))) : []
  if (!stalls.length) return false
  const { to, contact, linkFor } = await recipientOf(stalls[0], market)
  if (!to) return false
  await sendParticipantMail(to, key, market, stalls, contact, linkFor && await ownStallsLink(linkFor, market))
  return true
}

const stallsOf = (slug) => ajna.getObjects().filter(o => o.type === TYPE
  && (pinned.get(rawId(o.id)) ?? String(stateOf(o).market || '')) === slug)

/** Zu welchem Flohmarkt gehört der Stand? null = zu keinem bekannten. */
async function marketOf(rec) {
  const raw = rawId(rec.id)
  const claimed = String(stateOf(rec).market || '')
  if (!pinned.has(raw)) {
    const groups = new Set((await ajna.listPermissions(rec.id))
      .filter(a => a.subject_type === 'group').map(a => String(a.subject)))
    const byGroup = [...markets.values()].filter(m => m.group && groups.has(String(m.group)))
    const own = byGroup.find(m => m.slug === claimed) || byGroup[0]
    // Unbekanntes NICHT festhalten: Sonst bliebe ein Stand unbeaufsichtigt, der
    // erst danach auf einen echten Flohmarkt umgetragen wird.
    const slug = own ? own.slug : claimed
    if (!markets.has(slug)) { log(`[markt] Stand ${raw}: unbekannter Flohmarkt "${slug}" — bleibt unbearbeitet`); return null }
    pinned.set(raw, slug)
  }
  const market = markets.get(pinned.get(raw))
  if (!market) return null
  if (claimed !== market.slug) {
    log(`[markt] Stand ${raw}: Zugehörigkeit auf "${market.slug}" zurückgesetzt`)
    const st = { ...stateOf(rec), market: market.slug }
    await ajna.updateObject(composite(rec.id), { state: st })
    rec.state = st
  }
  return market
}

// ── Freigaben ──────────────────────────────────────────────────────────────
//
// WAS FREIGEGEBEN IST, STEHT IN EINER INSTANZ-EINSTELLUNG, nicht am Stand. Die
// teilnehmende Person besitzt ihren Stand: Sie darf `state.verifiziert` setzen,
// ihm selbst Rechte geben (everyone:view) und ihn in ein öffentliches
// Sammelobjekt hängen, dessen Rechte er erbt. Jedes davon hätte ihn an der
// Organisation vorbei auf die Karte gebracht. Einstellungen kann nur dieser
// Agent schreiben; alles am Stand wird danach ausgerichtet (syncApproval).
const IMPRINT_KEY = 'heimatradar.imprint'
const APPROVED_PREFIX = 'heimatradar.approved.'
const approved = new Map()   // slug → Set roher Stand-IDs
let approvalWrites = Promise.resolve()

function saveApproved(slug) {
  approvalWrites = approvalWrites.catch(() => {}).then(() => putSetting(APPROVED_PREFIX + slug, [...approved.get(slug)],
    'Freigegebene Stände, geführt vom HeimatRadar-Agenten. Nicht von Hand ändern.', false))
  return approvalWrites
}

/** Freigaben lesen. Beim ersten Mal gilt als freigegeben, was schon öffentlich ist. */
async function loadApproved(slug) {
  const row = await ajna.pb.collection('settings').getFirstListItem(`key = "${APPROVED_PREFIX}${slug}"`).catch(err => {
    // Nur „gibt es nicht" ist ein erstes Mal. Bei jedem anderen Fehler lieber
    // nicht starten, als die Liste aus den Ständen neu zu bilden.
    if (err?.status === 404) return null
    throw err
  })
  if (row) {
    const ids = jsonValue(row.value)
    approved.set(slug, new Set(Array.isArray(ids) ? ids : []))
    return
  }
  const ids = new Set()
  for (const rec of stallsOf(slug)) if (stateOf(rec).verifiziert && await hasEveryoneViewAce(rec.id)) ids.add(rawId(rec.id))
  approved.set(slug, ids)
  await saveApproved(slug)
}

/** Stände freigeben. Erst der Vermerk, dann die Wirkung. */
async function approve(raws, market) {
  const set = approved.get(market.slug), added = raws.filter(raw => !set.has(raw))
  for (const raw of added) set.add(raw)
  try { if (added.length) await saveApproved(market.slug) }
  catch (err) { for (const raw of added) set.delete(raw); throw err }
  for (const raw of raws) {
    await inOrder(composite(raw), async () => {
      const rec = ajna.getObjects().find(o => rawId(o.id) === raw)
      if (rec) await syncApproval(rec, market)
    })
  }
}

/** Merkmal, Rechte und Sichtbarkeit eines Stands auf den Vermerk ausrichten. */
async function syncApproval(rec, market, { withMail = true } = {}) {
  const raw = rawId(rec.id), set = approved.get(market.slug)
  if (siteDefaults.requireEntryValidation === false && !set.has(raw)) { set.add(raw); await saveApproved(market.slug) }
  const ok = set.has(raw)
  if (rec.parent) {
    await ajna.updateObject(composite(raw), { parent: '' })
    log(`[freigabe] ${raw}: aus Sammelobjekt gelöst`)
  }
  if ((stateOf(rec).verifiziert === true) !== ok) {
    if (!ok) log(`[freigabe] ${raw}: nicht freigegeben, Merkmal zurückgesetzt`)
    const now = fresh(rec)
    await ajna.updateObject(composite(raw), { state: { ...stateOf(now), verifiziert: ok } })
  }
  if (ok) return onVerified(rec, { withMail, market })
  for (const ace of await ajna.listPermissions(composite(raw))) {
    if (ace.subject_type === 'group' && String(ace.subject) === String(market.group)) continue
    await ajna.removePermission(ace.id)
    log(`[freigabe] ${raw}: nicht freigegeben, Recht für ${ace.subject_type} entfernt`)
  }
}

/** Rechte an einem Stand geändert: Orga-Zugriff und Freigabe wiederherstellen. */
function onPermissionEvent({ record }) {
  const raw = String(record?.object || '')
  if (!pinned.has(raw)) return
  inOrder(composite(raw), async () => {
    // Frisch holen: Beim Löschen eines Stands verschwinden erst seine Rechte.
    const row = await ajna.pb.collection('objects').getOne(raw)
    const rec = { ...row, id: composite(raw) }
    const market = await marketOf(rec)
    if (!market) return
    await ensureGroupAce(rec.id, market.group, ORGA_RECHTE)
    if (!approved.get(market.slug).has(raw)) await syncApproval(rec, market)
  }).catch(err => { if (err?.status !== 404) log('[freigabe] Fehler: ' + (err?.message || err)) })
}

// ── Kontaktdaten je Stand ──────────────────────────────────────────────────
//
// WARUM NICHT AM KONTO: Ein Konto gilt für die ganze Instanz. Wer an zwei
// Orten teilnimmt, dessen Telefonnummer und Kommentar sähen sonst beide
// Organisationen. Deshalb liegt zu jedem Stand ein eigener Datensatz; lesen
// dürfen ihn die teilnehmende Person und die Gruppe DIESES Flohmarkts.
const REMINDER_YEARS = 5   // Zusage aus dem Datenschutzhinweis

function contactExpiry(market, reminder) {
  if (!reminder) return market.expiryIso
  const d = parseDate(market.data?.date) || new Date()
  d.setFullYear(d.getFullYear() + REMINDER_YEARS)
  return d.toISOString()
}

async function contactsFor(rawStall, owner) {
  return ajna.pb.collection('objects').getFullList({
    filter: `type = "${CONTACT_TYPE}" && state.stall = "${rawStall}"` + (owner ? ` && owner = "${owner}"` : ''),
  })
}

/** Kontaktdatensatz sicherstellen: anlegen (Altbestand), Gruppe berechtigen, Frist setzen. */
async function ensureContact(rec, market) {
  if (!rec.owner) return null
  const raw = rawId(rec.id)
  let contact = (await contactsFor(raw, rec.owner))[0] || null
  if (!contact) {
    // Stände aus der Zeit davor: Die Angaben stehen noch am Konto.
    const owner = await ownerOf(rec)
    const hr = owner?.app_data?.heimatradar || {}
    contact = await ajna.pb.collection('objects').create({
      type: CONTACT_TYPE, owner: rec.owner,
      state: {
        market: market.slug, stall: raw, name: hr.name || '', email: owner?.email || '',
        phone: owner?.telefon || '', comment: hr.kommentar || '', reminder: hr.erinnerung === true,
        consent_at: hr.einwilligung || '',
      },
    })
    log(`[kontakt] ${raw}: aus dem Konto übernommen`)
  }
  if (market.group) await ensureGroupAce(contact.id, market.group, ['view'])
  const st = stateOf(contact), expires = contactExpiry(market, st.reminder === true)
  if ((st.expires_at || null) !== expires || (st.market || '') !== market.slug) {
    contact = await ajna.pb.collection('objects').update(contact.id,
      { state: { ...st, market: market.slug, expires_at: expires || '' } })
  }
  return contact
}

/** Der Stand ist weg: Kontaktdaten löschen, oder für die Erinnerung auf Name und E-Mail kürzen. */
async function settleContact(contact) {
  const st = stateOf(contact)
  if (st.reminder !== true || !st.email) { await ajna.pb.collection('objects').delete(contact.id); return 'deleted' }
  if (st.kept_since) return 'kept'
  await ajna.pb.collection('objects').update(contact.id, { state: {
    market: st.market || '', stall: st.stall || '', name: st.name || '', email: st.email, reminder: true,
    consent_at: st.consent_at || '', kept_since: new Date().toISOString(), expires_at: st.expires_at || '',
  } })
  return 'kept'
}

// ── Die Orga-Gruppe ────────────────────────────────────────────────────────
//
// WARUM ES SIE GEBEN MUSS. Ein frisch angemeldeter Stand ist auf einem
// Standard-Ajna für NIEMANDEN sichtbar ausser seinem Besitzer — so lauten
// `objects.listRule` und `viewRule`. Ein Organisator, der die Anmeldungen
// durchsehen will, sieht also nichts, solange ihm niemand ein Recht einträgt.
// Bisher löste das die Mail: je Anmeldung eine Nachricht mit zwei signierten
// Links. Für eine Übersicht reicht das nicht.
//
// DIE RECHTE SIND KNAPP GEWÄHLT, und das ist eine Entscheidung, nicht
// Bequemlichkeit. Gemessen an Ajnas Regeln:
//
//   sehen (nicht freigegebener Stand)   braucht `view`
//   einen Stand berichtigen             braucht `edit`
//   eine ACE anlegen (= freigeben)      braucht `owner`
//
// Die Gruppe bekommt `view` + `edit` — nicht `owner`. Freigeben heisst für das
// Dashboard deshalb: diesen Agenten beauftragen (Auftrag `approve`). Damit bleibt alles
// Nebenwirkende an einer Stelle, und ein Helferkonto kann keine fremden
// Rechte verteilen.

// ── Betreiber ──────────────────────────────────────────────────────────────
//
// Wer Flohmärkte anlegen darf. Die Gruppe legt dieser Agent selbst an und merkt
// sich ihre KENNUNG in einer Einstellung, die nur er schreiben kann. Nach dem
// Namen zu suchen wäre unsicher: Gruppen darf jedes Konto anlegen, auch
// gleichnamige.
const SETTING_OPERATORS = 'heimatradar.betreiber_gruppe'
const operators = { slug: '', name: '', group: null }

async function ensureOperators() {
  const missing = (err) => { if (err?.status === 404) return null; throw err }
  const row = await ajna.pb.collection('settings').getFirstListItem(`key = "${SETTING_OPERATORS}"`).catch(missing)
  const id = String(jsonValue(row?.value) || '')
  let group = id ? await ajna.pb.collection('groups').getOne(id).catch(missing) : null
  if (!group) {
    group = await ajna.pb.collection('groups').create({ name: 'HeimatRadar-Betreiber', members: [] })
    await putSetting(SETTING_OPERATORS, group.id, 'Gruppe, deren Mitglieder Flohmärkte anlegen. Gesetzt vom HeimatRadar-Agenten.')
  }
  operators.group = group.id
  if ((group.members || []).length) return
  if (!isEmail(cfg.operatorEmail)) {
    log('⚠ [cfg] Noch niemand darf Flohmärkte anlegen. BETREIBER_EMAIL in agents/.env setzen und neu starten.')
    return
  }
  await addToTeam(operators, cfg.operatorEmail.toLowerCase())
}

// Was die Organisation an einem Stand darf. `view` + `edit`, nicht `owner`:
// Rechte weitergeben soll sie nicht.
//
// Die Interaktion `contact` (Ajna gibt damit Mail und Telefon des KONTOS
// heraus) bekommt sie nicht mehr: Kontaktdaten liegen je Stand in einem eigenen
// Datensatz. Bei älteren Ständen wird sie zurückgenommen.
const ORGA_RECHTE = ['view', 'edit']

async function ensureGroupAce(objectId, group, rights) {
  if (!group) return false
  const aces = await ajna.listPermissions(composite(objectId))
  const da = aces.find(a => a.subject_type === 'group' && String(a.subject) === String(group))
  if (!da) {
    await ajna.addPermission(composite(objectId), { subject_type: 'group', subject: group, rights: rights.slice(), interact_actions: [] })
    return true
  }
  // Bestand nachziehen statt neu anlegen: (object, subject_type, subject) ist eindeutig.
  const have = Array.isArray(da.rights) ? da.rights : []
  const actions = Array.isArray(da.interact_actions) ? da.interact_actions : []
  const missing = rights.filter(r => !have.includes(r))
  if (!missing.length && !actions.includes('contact')) return false
  await ajna.updatePermission(da.id, { rights: [...have, ...missing], interact_actions: actions.filter(a => a !== 'contact') })
  return true
}
async function setCoords(market, objectId, strasse, hausnummer) {
  const c = await geocode(strasse, hausnummer, market)
  if (!c) return false
  await ajna.moveObject(objectId, c.lat, c.lon)
  log(`[geo] ${objectId} → ${c.lat}, ${c.lon}${c.partial ? ' (partial_match!)' : ''}`)

  // Plausibilität vermerken, NICHT entscheiden. Ein Stand wird deswegen nicht
  // abgewiesen — ein Tippfehler ist kein Grund, jemanden auszuschliessen. Er
  // landet in der Orga-Sicht unter „Adresse prüfen", und ein Mensch sieht hin.
  const mitte = mitteAusBestand(market)
  const weit = mitte ? distanzKm(mitte.lat, mitte.lon, c.lat, c.lon) : null
  const unklar = c.partial || (weit !== null && weit > ADR_MAX_KM)
  const grund = c.partial
    ? 'Google hat die Adresse nur ungefähr getroffen'
    : (unklar ? `${weit.toFixed(1)} km von der Mitte der übrigen Stände entfernt` : '')

  // Die Schreibweise des Kartendienstes gilt, solange es dieselbe Straße ist.
  // Ein anderer Name kann ein Tippfehler sein oder eine andere Straße: den
  // ersetzt niemand still, er steht unter „Adresse prüfen“.
  // Durch dieselben Regeln, sonst berichtigten sich beide endlos gegenseitig.
  const official = HR_ADDRESS.normalizeAddress(c.street, hausnummer).street
  const spelling = !c.partial && official && HR_ADDRESS.streetKey(official) === HR_ADDRESS.streetKey(strasse) ? official : strasse
  await merkeAdressPruefung(objectId, { unklar, grund, formatted: c.formatted, strasse, spelling })
  if (unklar) log(`[geo] ${objectId} ADRESSE UNKLAR: ${grund} — „${c.formatted}"`)
  return true
}

/**
 * Das Ergebnis der Adressprüfung in den Stand schreiben.
 *
 * NUR BEI ÄNDERUNG. Jedes Schreiben löst ein Update-Event aus, das dieser
 * Agent selbst wieder hört — unverändert zu schreiben wäre der Anfang einer
 * Schleife. (Dieselbe Falle hat `ensureAppearance` schon einmal 342.000
 * Updates in einer halben Stunde gekostet.)
 */
async function merkeAdressPruefung(objectId, { unklar, grund, formatted, strasse, spelling }) {
  const rec = ajna.getObjects().find(o => o.id === objectId)
    || await ajna.pb.collection('objects').getOne(rawId(objectId)).catch(() => null)
  if (!rec) return
  const st = stateOf(rec)
  const neu = {
    adresse_unklar: unklar === true,
    adresse_hinweis: unklar ? String(grund || '') : '',
    geo_adresse: String(formatted || ''),
  }
  // Nur wenn inzwischen niemand eine andere Straße eingetragen hat.
  const rename = spelling !== strasse && st.strasse === strasse
  if (rename) neu.strasse = spelling
  if (!rename && st.adresse_unklar === neu.adresse_unklar
    && (st.adresse_hinweis || '') === neu.adresse_hinweis
    && (st.geo_adresse || '') === neu.geo_adresse) return
  const id = objectId.includes(':') ? objectId : `${ajna.defaultClient.id}:${objectId}`
  // Vor dem Schreiben merken, sonst gilt das eigene Update als neue Adresse.
  if (rename) {
    addrCache.set(rec.id, addrKey({ state: { ...st, ...neu } }))
    log(`[adresse] ${rec.id}: „${strasse}“ → „${spelling}“`)
  }
  await ajna.updateObject(id, { state: { ...st, ...neu } })
}

/** Straße und Hausnummer nach den festen Regeln berichtigen. Gibt den gültigen Stand zurück. */
async function tidyAddress(rec) {
  const st = stateOf(rec)
  if (typeof st.strasse !== 'string' || !st.strasse) return rec
  const { street, number } = HR_ADDRESS.normalizeAddress(st.strasse, st.hausnummer)
  if (street === st.strasse && number === String(st.hausnummer ?? '')) return rec
  log(`[adresse] ${rec.id}: „${st.strasse}“ → „${street}“`)
  return ajna.updateObject(rec.id, { state: { ...st, strasse: street, hausnummer: number } })
}

/** Adresse → Koordinaten im Auge behalten, um Änderungen zu erkennen. */
const addrCache = new Map()

// ── Mail-Inhalte ───────────────────────────────────────────────────────────
function esc(s) { return ('' + (s ?? '')).replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c])) }
const label = (market) => (market.name ? ` (${market.name})` : '')
function adminMailHtml(market, st, contact, acceptUrl, rejectUrl) {
  const c = stateOf(contact)
  return `<h2>Neuer Hofflohmarkt-Eintrag${esc(label(market))}</h2>
<ul>
  <li><b>Name:</b> ${esc(c.name)}</li>
  <li><b>Adresse:</b> ${esc(st.strasse)} ${esc(st.hausnummer)}</li>
  <li><b>Angebot:</b> ${esc(st.angebot)}</li>
  <li><b>Anzahl Stände:</b> ${esc(st.anzahl)}</li>
  <li><b>E-Mail:</b> ${esc(c.email)}</li>
  <li><b>Telefon:</b> ${esc(c.phone)}</li>
  <li><b>Kommentar:</b> ${esc(c.comment)}</li>
</ul>
<p><a href="${esc(acceptUrl)}">✅ Annehmen</a> &nbsp;|&nbsp; <a href="${esc(rejectUrl)}">❌ Ablehnen</a></p>`
}
const mailLink = (url, text) => `<p><a href="${esc(url)}"><b>${esc(text)}</b></a></p>`
/** Der Absatz unter dem persönlichen Link. Ohne persönlichen Link (richtiges Konto) leer. */
const linkNote = (link) => (link.personal
  ? '<p>Der Link gilt nur für dich, ein Passwort brauchst du nicht. Bitte gib ihn nicht weiter.</p>' : '')
function accessMailHtml(link) {
  return `<h2>Dein Link</h2>
<p>Hier kannst du deine Stände ansehen und ändern:</p>
${mailLink(link.url, 'Zu meinen Ständen')}
${linkNote(link)}
<p>Du hast das nicht angefordert? Dann kannst du diese Mail löschen.</p>`
}
function passwordMailHtml(url) {
  return `<h2>Neues Passwort festlegen</h2>
${mailLink(url, 'Passwort festlegen')}
<p>Der Link gilt eine Stunde.</p>
<p>Du hast das nicht angefordert? Dann kannst du diese Mail löschen, dein Passwort bleibt wie es ist.</p>`
}
/** Benachrichtigungen gehen an alle in der Organisation dieses Ortes. */
async function recipientsOf(market) {
  const mails = []
  for (const id of await membersOf(market.group)) {
    const u = await ajna.pb.collection('users').getOne(id).catch(() => null)
    if (u?.email) mails.push(u.email)
  }
  return mails
}
async function notify(market, subject, html) {
  const to = await recipientsOf(market)
  if (!to.length) log(`[mail] ${market.slug}: niemand zu benachrichtigen — "${subject}"`)
  for (const mail of to) await sendMail(mail, subject, html)
}
async function ownerOf(rec) {
  return rec.owner ? await ajna.pb.collection('users').getOne(rec.owner).catch(() => null) : null
}

// ── Zugang ohne Passwort ───────────────────────────────────────────────────
//
// Wer einen Stand anmeldet, bekommt einen persönlichen Link per Mail und braucht
// kein Passwort. Im Link steht eine Anmeldung für genau dieses Konto, hinter
// dem #, damit sie in keinem Serverprotokoll landet. Sie verfällt nach dem
// Flohmarkt und sofort, sobald jemand ein Passwort festlegt.
//
// NUR FÜR GÄSTE. Ein richtiges Konto kann Rechte haben (Organisation) oder auf
// derselben Ajna-Instanz etwas anderes tun; dafür gibt es einen Link, der eine
// Stunde gilt und zum Festlegen eines Passworts führt.
const HOUR_S = 3600, DAY_S = 24 * HOUR_S
const accessKey = createAccessKey(cfg.adminToken)

async function sessionToken(userId, seconds) {
  return (await ajna.pb.collection('users').impersonate(userId, Math.round(seconds))).authStore.token
}
/** Gehört das Konto zur Organisation irgendeines Flohmarkts oder zu den Betreibern? */
async function hasDuties(userId) {
  for (const m of [operators, ...markets.values()]) if (await isMember(userId, m)) return true
  return false
}
const isGuest = async (user) => user?.guest === true && user.verified !== true && !await hasDuties(user.id)

/** Link zu den eigenen Ständen: persönlich für Gäste, sonst die normale Seite. */
async function ownStallsLink(user, market) {
  const url = seite('konto.html', market)
  if (!user || !await isGuest(user)) return { url, personal: false }
  const left = market.expiryIso ? (Date.parse(market.expiryIso) - Date.now()) / 1000 : 365 * DAY_S
  const token = await sessionToken(user.id, Math.min(Math.max(left, 30 * DAY_S), 550 * DAY_S))
  return { url: `${url}#zugang=${token}`, personal: true }
}

async function passwordLink(userId, market, seconds) {
  const token = await sessionToken(userId, seconds)
  return `${seite('passwort.html', market)}#zugang=${token}&ticket=${makeTicket(cfg.adminToken, userId, seconds)}`
}

const perAddress = rateLimiter(3, 15 * 60 * 1000), overall = rateLimiter(60, 60 * 60 * 1000)

/** Wohin gehört das Konto? Der angefragte Ort, sonst der Ort seines Stands. */
function marketFor(userId, slug) {
  const own = ajna.getObjects().filter(o => o.type === TYPE && rawId(o.owner) === userId).map(o => stateOf(o).market)
  return markets.get(own.includes(slug) ? slug : own.find(s => markets.has(s)) || slug)
    || (markets.size === 1 ? [...markets.values()][0] : null)
}

async function sendAccessMail(email, slug) {
  if (!perAddress(email.toLowerCase()) || !overall('all')) { log('[zugang] zu viele Anfragen, keine Mail'); return }
  const user = await ajna.pb.collection('users').getFirstListItem(ajna.pb.filter('email = {:e}', { e: email })).catch(err => {
    if (err?.status === 404) return null
    throw err
  })
  if (!user) { log('[zugang] Adresse unbekannt, keine Mail'); return }
  const market = marketFor(user.id, slug)
  if (market && await isGuest(user)) return sendMail(user.email, 'Dein Link' + label(market), accessMailHtml(await ownStallsLink(user, market)))
  return sendPasswordMail(user, market)
}
const sendPasswordMail = async (user, market) =>
  sendMail(user.email, 'Passwort festlegen', passwordMailHtml(await passwordLink(user.id, market, HOUR_S)))

/**
 * „Link per Mail schicken" von login.html. Kommt anonym über den Kommandokanal,
 * den jedes angemeldete Konto mitlesen kann; die Adresse ist deshalb für diesen
 * Agenten verschlüsselt. Ob es sie gibt, erfährt die Seite nicht.
 */
async function onAccessRequest(evt) {
  const p = (evt.payload && typeof evt.payload === 'object') ? evt.payload : {}
  const request = openRequest(accessKey, p)
  if (!request || !isEmail(request.email) || Math.abs(Date.now() - Number(request.ts)) > NACHWEIS_FENSTER_MS) {
    log('[zugang] unlesbare Anfrage verworfen'); return
  }
  await sendAccessMail(request.email, String(p.market || ''))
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
function seite(name, market = null) {
  if (market?.domainLive) return `https://${market.data.domain}/${name}`
  const dir = market?.slug ? market.slug + '/' : ''
  return new URL(dir + name, cfg.publicBaseUrl.replace(/\/?$/, '/')).href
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
function freigabeUrl(aktion, raw, market) {
  const u = new URL(seite('freigabe.html', market))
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
    const market = await marketOf({ ...rec, id })
    if (!market) return antwort(false, 'fehlt', 'Dieser Eintrag existiert nicht (mehr).')
    if (approved.get(market.slug).has(raw)) return antwort(true, 'bereits', 'Dieser Eintrag war bereits angenommen.')
    await approve([raw], market)
    return antwort(true, 'angenommen', 'Angenommen — der Stand erscheint in Kürze auf der Karte.')
  }

  await ablehnen(rec)
  return antwort(true, 'abgelehnt', 'Abgelehnt — der Eintrag wurde gelöscht.')
}

/** Verteiler: welches Kommando wohin. Unbekanntes wird still verworfen. */
async function kommando(evt) {
  const c = String(evt?.command || '')
  if (AKTIONEN.includes(c)) return onFreigabe(evt)
  if (c === 'zugang') return onAccessRequest(evt)
  if (c === 'adressen') return onAdressen(evt)
  if (c === 'anmeldung') return onAnmeldung(evt)
  if (c === 'bereinigen') return onBereinigen(evt)
}

// ── Kommandos der Orga-Sicht ───────────────────────────────────────────────
//
// WARUM SIE ÜBERHAUPT HIER LANDEN und nicht die Seite selbst machen:
//
//   Adressliste  `users.viewRule` ist `id = @request.auth.id` — ein
//                Standard-Ajna gibt fremde Kontaktdaten NICHT an die Website
//                heraus, und das soll so bleiben. Nur dieser Agent (Superuser)
//                sieht sie, also sammelt er sie und MAILT sie. Über den
//                Rückkanal (Chat-Topic) dürfen sie nicht gehen: der ist für
//                jedes angemeldete Konto mitlesbar.
//   Anmeldung    `settings` ist nur für Superuser schreibbar. Die Seite darf
//                die Regel lesen, umlegen muss sie jemand anderes.
//
// BERECHTIGT IST, WER IN DER ORGA-GRUPPE IST. Der Server setzt `source` auf die
// Konto-Kennung des Absenders (anonyme Aufrufe haben keine) — darauf lässt sich
// bauen, anders als auf Angaben aus der Nutzlast.
async function membersOf(group) {
  if (!group) return []
  try { return ((await ajna.pb.collection('groups').getOne(group)).members || []).map(String) }
  catch (err) { log('[orga] Gruppe nicht lesbar: ' + (err?.message || err)); return [] }
}
async function isMember(userId, market) {
  return !!userId && !!market && (await membersOf(market.group)).includes(String(userId))
}
const isOperator = (userId) => isMember(userId, operators)
/** Flohmarkt eines Kommandos — nur, wenn der Absender zu dessen Organisation gehört. */
async function marketOfCommand(evt) {
  const market = markets.get(String(evt?.payload?.market || ''))
  return await isMember(evt?.source, market) ? market : null
}

/** Adressen aller freigegebenen Stände sammeln und an die Orga-Adresse mailen. */
async function onAdressen(evt) {
  const market = await marketOfCommand(evt)
  if (!market) { log('[adressen] abgewiesen (nicht in der Orga-Gruppe)'); return }

  const freigegeben = stallsOf(market.slug).filter(o => stateOf(o).verifiziert)
  const adressen = []
  const ohne = []
  for (const rec of freigegeben) {
    const contact = stateOf(await ensureContact(rec, market))
    const st = stateOf(rec)
    const wo = `${st.strasse || ''} ${st.hausnummer || ''}`.trim()
    if (contact.email) adressen.push(contact.email)
    else ohne.push(wo || rawId(rec.id))
  }
  const eindeutig = [...new Set(adressen)].sort()

  // Als EINE Zeile zum Kopieren — genau das, was in ein BCC-Feld gehört. Die
  // Mail geht an die Orga-Adresse, nicht an die Teilnehmer: von dort schickt
  // ein Mensch die Rundmail, und niemand verschickt versehentlich etwas.
  const html = `<h2>Adressen der freigegebenen Stände</h2>
<p>${eindeutig.length} Adresse(n) von ${freigegeben.length} freigegebenen Ständen.</p>
<p style="word-break:break-all"><code>${esc(eindeutig.join(', '))}</code></p>
${ohne.length ? `<p><b>Ohne E-Mail-Adresse (${ohne.length}):</b> ${esc(ohne.join(' · '))}<br>
<small>Das sind Gastkonten ohne Adresse — sie bekommen keine Rundmail.</small></p>` : ''}
<p><small>Zum Versenden ins <b>BCC</b> setzen, nicht ins An-Feld: sonst sehen alle Teilnehmer die Adressen der anderen.</small></p>`
  await notify(market, `Adressliste${label(market)}: ${eindeutig.length} Adressen`, html)
  log(`[adressen] ${market.slug}: ${eindeutig.length} Adresse(n) verschickt${ohne.length ? `, ${ohne.length} ohne Adresse` : ''}`)
}

/**
 * Anmeldung öffnen oder schliessen — je Flohmarkt.
 *
 * Ajnas `signup.guests` gilt für die GANZE Instanz: Damit schlösse ein Ort
 * alle anderen mit. Geschaltet wird deshalb nur der Vermerk dieses Ortes.
 */
async function onAnmeldung(evt) {
  const market = await marketOfCommand(evt)
  if (!market) { log('[anmeldung] abgewiesen (nicht in der Orga-Gruppe)'); return }
  const an = evt?.payload?.an === true
  try {
    await saveMarket({ ...market.data, signup_open: an })
    log(`[anmeldung] ${market.slug}: Anmeldung jetzt ${an ? 'AN' : 'AUS'}`)
  } catch (err) { log('[anmeldung] nicht geändert: ' + (err?.message || err)) }
}

// ── Bereinigen nach der Veranstaltung ──────────────────────────────────────
//
// DIE REGEL IST NICHT ERFUNDEN, sie steht im Datenschutztext der Anmeldeseite
// und ist damit eine Zusage an die Teilnehmer:
//
//   „Wenn du dich für eine Erinnerung entscheidest, bewahren wir deine
//    Kontaktdaten bis zu 5 Jahre auf, andernfalls löschen wir sie innerhalb
//    von 7 Tagen nach der Veranstaltung."
//
// Umgesetzt war sie bis heute nicht — es gab nichts, was sie ausgeführt hätte.
// Das tut dieser Knopf.
//
//   Stände                      werden gelöscht (die Veranstaltung ist vorbei)
//   ohne Erinnerungswunsch      Kontaktdaten weg, Wegwerf-Konto ganz weg
//   Teilnahme an anderem Ort    Konto bleibt, nur die Daten von hier gehen
//   mit Erinnerungswunsch       Name und E-Mail BLEIBEN (dafür ist die
//                               Erinnerung da), Telefon und Kommentar gehen
//
// ZWEI SCHRITTE, UND DER ERSTE LÖSCHT NICHTS. Ein zerstörender Knopf mit bloßem
// „Sind Sie sicher?" ist keine Zusicherung: niemand weiß vorher, was „alles"
// bedeutet. Der Probelauf zählt und gibt eine MARKE zurück; ohne diese Marke
// führt der zweite Schritt nicht aus. Damit kann auch ein versehentlich
// wiederholtes Kommando nichts anrichten.
const bereinigungsMarken = new Map()   // marke → { ts, zahlen }
const MARKE_TTL_MS = 10 * 60 * 1000

/** Wer hängt an den Ständen DIESES Flohmarkts, und was wäre mit wem zu tun? */
async function bereinigungPlanen(market) {
  const staende = stallsOf(market.slug)
  const kontakte = (await ajna.pb.collection('objects').getFullList({ filter: `type = "${CONTACT_TYPE}"` }))
    .filter(k => String(stateOf(k).market || '') === market.slug && !stateOf(k).kept_since)
  const eigene = new Set([...staende.map(s => rawId(s.id)), ...kontakte.map(k => k.id)])
  const personen = new Map()   // userId → { rec, erinnerung, wegwerf, nochHier }
  for (const o of [...staende, ...kontakte]) {
    if (!o.owner || personen.has(o.owner)) continue
    const rec = await ajna.pb.collection('users').getOne(o.owner).catch(() => null)
    if (!rec) continue
    // Alles Übrige dieses Kontos, auch Stände an anderen Orten: Dann bleibt es.
    // Lässt es sich nicht feststellen, bleibt es ebenfalls.
    let uebrig = null
    try { uebrig = (await ajna.pb.collection('objects').getFullList({ filter: `owner = "${rec.id}"`, fields: 'id,type' })).filter(x => !eigene.has(x.id)) }
    catch (err) { log('[bereinigen] ' + (err?.message || err)) }
    personen.set(rec.id, {
      rec,
      erinnerung: kontakte.some(k => k.owner === rec.id && stateOf(k).reminder === true && stateOf(k).email),
      wegwerf: (rec.guest === true || rec.app_data?.heimatradar?.angelegt_von_hr === true) && !!uebrig && uebrig.length === 0,
      nochHier: !uebrig || uebrig.some(x => x.type === TYPE || x.type === CONTACT_TYPE),
    })
  }
  const werte = [...personen.values()]
  return {
    staende, kontakte, besitzer: werte,
    zahlen: {
      staende: staende.length,
      konten: werte.length,
      kontenWeg: werte.filter(b => !b.erinnerung && b.wegwerf).length,
      kontenGeleert: werte.filter(b => !b.erinnerung && !b.wegwerf).length,
      kontenBehalten: werte.filter(b => b.erinnerung).length,
    },
  }
}

async function onBereinigen(evt) {
  const p = (evt.payload && typeof evt.payload === 'object') ? evt.payload : {}
  const antwort = (ok, code, text, zahlen = null) => {
    log(`[bereinigen] ${code}`)
    if (!p.antwort || typeof p.antwort !== 'string') return Promise.resolve()
    return ajna.sendChat(p.antwort.slice(0, 64), { text, meta: { ok, code, zahlen } })
      .catch(err => log('[bereinigen] Antwort nicht zustellbar: ' + (err?.message || err)))
  }
  const market = await marketOfCommand(evt)
  if (!market) return antwort(false, 'abgewiesen', 'Nicht berechtigt.')

  const plan = await bereinigungPlanen(market)

  // Schritt 1: zählen, nichts tun.
  if (p.bestaetigt !== true) {
    const marke = randomUUID().replace(/-/g, '')
    bereinigungsMarken.set(marke, { ts: Date.now(), market: market.slug })
    for (const [k, v] of bereinigungsMarken) if (Date.now() - v.ts > MARKE_TTL_MS) bereinigungsMarken.delete(k)
    log(`[bereinigen] Probelauf: ${JSON.stringify(plan.zahlen)}`)
    return antwort(true, 'probe', 'Probelauf', { ...plan.zahlen, marke })
  }

  // Schritt 2: nur mit gültiger Marke aus dem Probelauf.
  const eintrag = bereinigungsMarken.get(String(p.marke || ''))
  if (!eintrag || eintrag.market !== market.slug || Date.now() - eintrag.ts > MARKE_TTL_MS) {
    return antwort(false, 'marke', 'Der Probelauf ist abgelaufen — bitte erneut prüfen.')
  }
  bereinigungsMarken.delete(String(p.marke))

  let staendeWeg = 0, kontenWeg = 0, kontenGeleert = 0, kontenBehalten = 0
  for (const st of plan.staende) {
    try { await ajna.deleteObject(st.id); addrCache.delete(st.id); staendeWeg++ }
    catch (err) { log(`[bereinigen] Stand ${st.id}: ${err?.message || err}`) }
  }
  for (const k of plan.kontakte) {
    try { await settleContact(k) } catch (err) { if (err?.status !== 404) log(`[bereinigen] Kontakt ${k.id}: ${err?.message || err}`) }
  }
  for (const b of plan.besitzer) {
    try {
      if (!b.erinnerung && b.wegwerf) {
        await ajna.pb.collection('users').delete(b.rec.id)
        kontenWeg++
        continue
      }
      if (b.erinnerung) kontenBehalten++; else kontenGeleert++
      // Angaben am Konto selbst (Altbestand, Vorbelegung des Formulars) nur
      // entfernen, wenn die Person an keinem anderen Ort mehr teilnimmt. Die
      // E-Mail-Adresse ist die Login-Kennung und bleibt.
      if (b.nochHier) continue
      const hr = { ...(b.rec.app_data?.heimatradar || {}) }
      delete hr.name; delete hr.kommentar; delete hr.erinnerung
      await ajna.pb.collection('users').update(b.rec.id, {
        telefon: '', app_data: { ...(b.rec.app_data || {}), heimatradar: hr },
      })
    } catch (err) { log(`[bereinigen] Konto ${b.rec.id}: ${err?.message || err}`) }
  }

  const zahlen = { staende: staendeWeg, kontenWeg, kontenGeleert, kontenBehalten }
  log(`[bereinigen] AUSGEFÜHRT: ${JSON.stringify(zahlen)}`)
  return antwort(true, 'fertig', 'Bereinigt.', zahlen)
}

/**
 * Einen Stand ablehnen: Eintrag weg, Wegwerf-Konto weg.
 *
 * ZWEI WEGE FÜHREN HIERHER — der signierte Link aus der Admin-Mail und der
 * Auftrag `reject` der Orga-Sicht. Sie kann nicht selbst löschen:
 * `objects.deleteRule` verlangt Besitz, und die Orga-Gruppe hat bewusst nur
 * `view` + `edit`.
 *
 * DAS KONTO WIRD NUR GELÖSCHT, WENN ES WIRKLICH EIN WEGWERF-KONTO IST:
 * Ajnas `users.guest` oder HeimatRadars ältere Markierung
 * `app_data.heimatradar.angelegt_von_hr`, UND kein weiteres Objekt beliebigen
 * Typs. Sonst löschte das Ablehnen eines Standes das Konto einer Person, die
 * dieselbe Ajna-Instanz für etwas anderes benutzt.
 */
async function ablehnen(rec, mail = null) {
  const raw = rawId(rec.id)
  const id = `${ajna.defaultClient.id}:${raw}`
  const ownerId = rec.owner
  // Vor dem Löschen lesen, danach sind Kontakt und Konto weg.
  const market = await marketOf({ ...rec, id }).catch(() => null)
  const contact = market ? await ensureContact({ ...rec, id }, market).catch(() => null) : null
  const to = stateOf(contact).email || (await ownerOf(rec))?.email
  const wasPublic = !!market && !!approved.get(market.slug)?.has(raw)
  await ajna.deleteObject(id)
  if (to && market) {
    queueMail(() => sendParticipantMail(to, mail || (wasPublic ? 'removed' : 'rejected'), market, [rec], contact))
  }
  addrCache.delete(id)
  addrCache.delete(rec.id)
  log(`[ablehnen] ${raw} gelöscht`)
  if (!ownerId) return
  try {
    const rest = await ajna.pb.collection('objects').getList(1, 1, { filter: `owner = "${ownerId}"` })
    if (rest.totalItems > 0) return
    const owner = await ajna.pb.collection('users').getOne(ownerId)
    if (owner?.guest === true || owner?.app_data?.heimatradar?.angelegt_von_hr === true) {
      await ajna.pb.collection('users').delete(ownerId)
      log(`[ablehnen] Wegwerf-Konto ${ownerId} gelöscht`)
    }
  } catch (err) { log('[ablehnen] Konto-Prüfung: ' + (err?.message || err)) }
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

/** Ereignisse je Stand nacheinander — zwei gleichzeitige schalteten sonst doppelt frei. */
const running = new Map()
function inOrder(id, fn) {
  const next = (running.get(id) || Promise.resolve()).catch(() => {}).then(fn)
  running.set(id, next)
  const done = () => { if (running.get(id) === next) running.delete(id) }
  next.then(done, done)
  return next
}

/**
 * Nach dem Anmeldeschluss eingetragen? Die Seite sperrt das Formular, aber wer es
 * noch offen hat, kann es abschicken. Die Organisation darf Nachzügler eintragen.
 *
 * NUR BEI NEUEN STÄNDEN, nie beim Start über den Bestand: Wird der Anmeldeschluss
 * vorgezogen, wären sonst längst angemeldete Stände weg.
 */
async function cameTooLate(rec, market) {
  const created = Date.parse(String(rec.created || '').replace(' ', 'T')) || Date.now()
  const { open, reason } = HR_SIGNUP.signupState(market.data, created)
  if (open || await isMember(rec.owner, market)) return false
  log(`[anmeldung] ${rawId(rec.id)}: ${market.slug} nimmt keine Anmeldungen mehr an (${reason})`)
  return true
}

// ── Event-Handler ───────────────────────────────────────────────────────────
async function onNewEntry(rec) {
  log(`[event] neuer Eintrag ${rec.id}`)
  const market = await marketOf(rec)
  if (!market) return
  if (await cameTooLate(rec, market)) return ablehnen(rec, 'late')
  rec = await tidyAddress(rec)
  const st = stateOf(rec)
  // Cache VOR dem Geocoding setzen: das von moveObject ausgelöste Update-Event
  // soll nicht erneut als "Adresse geändert" gewertet werden (Doppel-Geocoding).
  addrCache.set(rec.id, addrKey(rec))
  if (st.strasse && st.hausnummer) await setCoords(market, rec.id, st.strasse, st.hausnummer)
  await ensureAppearance(rec)
  // SOFORT, nicht erst bei der Freigabe: die Orga-Sicht lebt davon, die noch
  // NICHT freigegebenen Stände zu sehen.
  if (await ensureGroupAce(rec.id, market.group, ORGA_RECHTE)) log(`[orga] ${rec.id} für die Orga-Gruppe sichtbar`)
  const contact = await ensureContact(rec, market)
  await ensureExpiry(fresh(rec), market)
  await syncApproval(fresh(rec), market)

  const owner = await ownerOf(rec)
  if (owner?.email) {
    // Eine Störung beim Mailversand darf die Organisation nicht um ihre Nachricht bringen.
    const link = await ownStallsLink(owner, market)
    await sendAndRecord(owner.email, 'received', market, [fresh(rec)], contact, link)
      .catch(err => log('[mail] Fehler: ' + (err?.message || err)))
  }

  const raw = rawId(rec.id)
  const accept = freigabeUrl('annehmen', raw, market)
  const reject = freigabeUrl('ablehnen', raw, market)
  if (!mailer) {
    log(`[admin] DRY-RUN — Annehmen: ${accept}`)
    log(`[admin] DRY-RUN — Ablehnen: ${reject}`)
  }
  await notify(market, 'Neuer Hofflohmarkt-Eintrag' + label(market), adminMailHtml(market, stateOf(fresh(rec)), contact, accept, reject))
}

/** Aktuelle Fassung aus dem Zwischenspeicher — `rec` ist nach dem Geocoding überholt. */
const fresh = (rec) => ajna.getObjects().find(o => o.id === rec.id) || rec

async function onUpdate(rec) {
  // Dieses Ereignis kann älter sein als eine eigene Änderung; damit weiter zu
  // rechnen, schriebe den alten Straßennamen zurück.
  const latest = fresh(rec)
  if (String(latest.updated) > String(rec.updated)) rec = latest
  const market = await marketOf(rec)
  if (!market) return
  // Symbol/Angebot können sich beim Bearbeiten ändern → Darstellung nachziehen.
  await ensureAppearance(rec)
  // Deckt den Fall ab, dass jemand den Termin verschiebt: beim nächsten
  // Anfassen eines Standes zieht das Datum mit. `ensureExpiry` schreibt nur bei
  // Abweichung, löst hier also keine Schleife aus.
  await ensureExpiry(rec, market)
  // Adresse geändert → neu geocoden
  rec = await tidyAddress(rec)
  const key = addrKey(rec)
  if (key && addrCache.get(rec.id) !== key) {
    const st = stateOf(rec)
    log(`[event] Adresse geändert ${rec.id} → neu geocoden`)
    addrCache.set(rec.id, key)
    await setCoords(market, rec.id, st.strasse, st.hausnummer)
  }
  await syncApproval(fresh(rec), market)
}

async function onVerified(rec, { withMail, market }) {
  if (await hasEveryoneViewAce(rec.id)) return
  await publish(rec.id)
  log(`[ace] ${rec.id} öffentlich freigeschaltet (everyone:view)`)
  if (!withMail) return
  const { to, contact, linkFor } = await recipientOf(rec, market)
  const link = linkFor && await ownStallsLink(linkFor, market)
  // Nicht abwarten: Eine Sammelfreigabe hinge sonst am Mailserver.
  if (to) queueMail(() => sendAndRecord(to, 'confirmed', market, [rec], contact, link))
}

/** Stand gelöscht — zurückgezogen oder verfallen. */
async function onStallDeleted(rec) {
  const raw = rawId(rec.id)
  for (const [slug, set] of approved) if (set.delete(raw)) await saveApproved(slug)
  pinned.delete(raw); addrCache.delete(rec.id)
  for (const slug of markets.keys()) mailings.forget(slug, raw)
  for (const k of await contactsFor(raw)) await settleContact(k).catch(err => { if (err?.status !== 404) throw err })
}

/** Kontaktdaten geändert: Der Erinnerungswunsch bestimmt die Aufbewahrungsfrist. */
async function onContactUpdated(rec) {
  const st = stateOf(rec)
  if (st.kept_since) return
  const stall = ajna.getObjects().find(o => o.type === TYPE && rawId(o.id) === st.stall && o.owner === rec.owner)
  const market = stall && await marketOf(stall)
  if (market) await ensureContact(stall, market)
}

// ── Aufträge aus Assistent und Einstellungen ───────────────────────────────
//
// WARUM EIN DATENSATZ UND KEIN KOMMANDO: Der Kommandokanal `agent:heimatradar`
// ist für jedes angemeldete Konto mitlesbar; im Auftrag stehen aber die
// Adressen der Organisator:innen. Ein eigener Datensatz ohne Berechtigungen ist
// nur für seinen Besitzer und diesen Agenten sichtbar, und den Besitzer setzt
// beim Anlegen der Server — daran hängt, was der Auftrag darf.
const JOB_TTL_MS = 10 * 60 * 1000
let jobQueue = Promise.resolve()

function onJob(rec) {
  jobQueue = jobQueue.then(() => runJob(rec)).catch(err => log('[auftrag] Fehler: ' + (err?.message || err)))
  return jobQueue
}

async function runJob(rec) {
  const raw = rawId(rec.id), st = stateOf(rec), command = String(st.command || '')
  if (st.done) return
  let result
  try { result = await JOBS[command]?.(rec.owner, st) || { ok: false, code: 'unknown' } }
  catch (err) {
    log(`[auftrag] ${command}: ${err?.message || err}`)
    result = { ok: false, code: 'failed' }
  }
  log(`[auftrag] ${command} ${st.market || ''}: ${result.ok ? 'ok' : result.code}`)
  // Der Auftrag selbst wird überschrieben: Adressen sollen nicht liegen bleiben.
  await ajna.pb.collection('objects').update(raw, { state: { command, done: true, ...result } })
    .catch(err => { if (err?.status !== 404) log('[auftrag] Ergebnis nicht ablegbar: ' + (err?.message || err)) })
  setTimeout(() => ajna.pb.collection('objects').delete(raw).catch(() => {}), JOB_TTL_MS).unref()
}

const denied = { ok: false, code: 'denied' }
/** Flohmarkt eines Auftrags, wenn der Auftraggeber ihn verwalten darf. Ohne Ort: die Betreiber-Gruppe. */
async function managedMarket(userId, st) {
  if (!st.market) return await isOperator(userId) ? operators : null
  const market = markets.get(String(st.market || ''))
  if (!market?.group) return null
  return (await isMember(userId, market) || await isOperator(userId)) ? market : null
}

/** Die Stände eines Auftrags, soweit sie zu diesem Flohmarkt gehören. */
const stallsOfJob = (market, st) => {
  const wanted = new Set((Array.isArray(st.stalls) ? st.stalls : []).slice(0, 500).map(String))
  return stallsOf(market.slug).filter(o => wanted.has(rawId(o.id)))
}

const usedTickets = new Set()

/**
 * Eine hochgeladene Datei abholen und aus der Durchgangsablage löschen. null = nicht von dieser Person.
 * Was darin steckt, prüft der Aufrufer.
 */
async function takeUpload(userId, id) {
  if (!/^[a-z0-9]{15}$/.test(id)) return null
  const col = ajna.pb.collection('fleamarket_uploads')
  const rec = await col.getOne(id).catch(err => { if (err?.status === 404) return null; throw err })
  if (!rec || rec.owner !== userId) return null
  try {
    const url = ajna.pb.files.getURL(rec, rec.file, { token: await ajna.pb.files.getToken() })
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) })
    if (!r.ok) throw new Error('Datei nicht lesbar: ' + r.status)
    return Buffer.from(await r.arrayBuffer())
  } finally { await col.delete(id).catch(() => {}) }
}

/** Liegengebliebene Uploads entfernen. */
async function sweepUploads() {
  const col = ajna.pb.collection('fleamarket_uploads')
  const before = new Date(Date.now() - JOB_TTL_MS).toISOString().replace('T', ' ')
  // 404: Instanz ohne die Tabelle, dort gibt es nichts aufzuräumen.
  const old = await col.getFullList({ filter: `created < "${before}"` }).catch(err => { if (err?.status === 404) return []; throw err })
  for (const rec of old) await col.delete(rec.id).catch(() => {})
}

/** Prüft einen Versandauftrag und findet die Empfänger. Nur für die Organisation selbst, wie die Freigabe. */
async function mailTarget(userId, st) {
  const market = markets.get(String(st.market || '')), key = String(st.mail || '')
  const problem = (code) => ({ problem: { ok: false, code } })
  if (!await isMember(userId, market)) return { problem: denied }
  const mail = Object.hasOwn(MAILS, key) ? MAILS[key] : null
  const chosen = Array.isArray(st.stalls)   // auch eine leere Auswahl ist eine Auswahl, nicht „alle"
  if (!mail || !(st.stall || chosen ? mail.single : mail.broadcast)) return problem('not_possible')
  if (mail.ownText && !mailStore.of(market.slug).templates[key]) return problem('no_text')
  if (!mailer) return problem('no_mailer')
  if (st.stall) {
    const stalls = stallsOf(market.slug).filter(o => rawId(o.id) === String(st.stall))
    if (!stalls.length || (mail.single === 'approved' && !isApproved(stalls[0], market.slug))) return problem('not_possible')
    const recipient = await recipientOf(stalls[0], market)
    if (!recipient.to) return problem('no_address')
    return { market, key, stalls, stallIds: [rawId(stalls[0].id)], ...recipient, recipients: [], count: 1, already: 0, skipped: 0, without: [] }
  }
  const wanted = chosen ? stallsOfJob(market, st) : stallsOf(market.slug)
  const suitable = wanted.filter(o => isApproved(o, market.slug) || (chosen && mail.single === 'any'))
  const { people, without } = await participantsOf(market, suitable)
  const open = people.filter(ids => !mailings.lastSent(market.slug, key, ids))
  const recipients = st.only_new === true ? open : people, sample = recipients[0] || people[0] || []
  return { market, key, stalls: stallsOf(market.slug).filter(o => sample.includes(rawId(o.id))), stallIds: sample,
    recipients, count: recipients.length, already: people.length - open.length, skipped: chosen ? wanted.length - suitable.length : 0, without }
}

async function broadcastJob(userId, st, action) {
  const market = markets.get(String(st.market || ''))
  if (!await isMember(userId, market)) return denied
  action(market.slug)
  return { ok: true, code: 'status', status: mailings.status(market.slug) }
}

const JOBS = {
  /** „Passwort festlegen" auf der Konto-Seite: Mail an die eigene Adresse. */
  async password_mail(userId, st) {
    const user = await ajna.pb.collection('users').getOne(userId)
    if (!user.email) return denied
    if (!perAddress(user.email.toLowerCase()) || !overall('all')) return { ok: false, code: 'too_many' }
    await sendPasswordMail(user, markets.get(String(st.market || '')) || null)
    return { ok: true, code: 'sent' }
  },

  /**
   * Neues Passwort, Schritt 1. Das alte kennt die Person nicht, und ohne altes
   * lässt PocketBase niemanden das eigene Passwort ändern. Die Seite würfelt
   * deshalb ein Zwischenpasswort, das hier gesetzt wird, und ersetzt es sofort
   * selbst durch das richtige. So steht das richtige nie in einem Auftrag.
   * Das Ticket stammt aus der Mail und beweist, dass die Adresse stimmt.
   */
  async set_password(userId, st) {
    const ticket = String(st.ticket || ''), temp = String(st.temp || '')
    if (!checkTicket(cfg.adminToken, userId, ticket) || usedTickets.has(ticket)) return { ok: false, code: 'expired' }
    if (!/^[A-Za-z0-9]{32,64}$/.test(temp)) return denied
    usedTickets.add(ticket)
    await ajna.pb.collection('users').update(userId, { password: temp, passwordConfirm: temp, verified: true })
    return { ok: true, code: 'set' }
  },

  /** Angaben für das Impressum, gilt für die ganze Installation. */
  async imprint(userId, st) {
    if (!await isOperator(userId)) return denied
    const { ok, value, errors } = validateImprint(st.data)
    if (!ok) return { ok: false, code: 'fields', errors }
    await putSetting(IMPRINT_KEY, value, 'HeimatRadar: Angaben für das Impressum')
    return { ok: true, code: 'saved' }
  },

  async approve(userId, st) {
    const market = markets.get(String(st.market || ''))
    if (!await isMember(userId, market)) return denied
    const list = stallsOfJob(market, st)
    await approve(list.map(o => rawId(o.id)), market)
    return { ok: true, code: 'approved', count: list.length }
  },

  async reject(userId, st) {
    const market = markets.get(String(st.market || ''))
    if (!await isMember(userId, market)) return denied
    const list = stallsOfJob(market, st)
    let count = 0
    for (const rec of list) {
      // Ein Fehler bei einem Stand soll die übrigen nicht aufhalten.
      try { await ablehnen(rec); count++ } catch (err) { log(`[ablehnen] ${rawId(rec.id)}: ${err?.message || err}`) }
    }
    return { ok: true, code: 'rejected', count }
  },

  async list(userId) {
    if (!await isOperator(userId)) return denied
    return { ok: true, code: 'list', markets: [...markets.values()].map(m => ({
      slug: m.slug, name: m.name, date: m.data.date, signup_open: HR_SIGNUP.signupState(m.data).open, stalls: stallsOf(m.slug).length,
    })) }
  },

  async create(userId, st) {
    if (!await isOperator(userId)) return denied
    const { ok, value, errors } = validateMarket(st.data)
    const slug = String(st.data?.slug || '')
    const problem = slugProblem(slug) || (markets.has(slug) ? 'taken' : null)
    if (problem) errors.slug = problem
    const domainTaken = domainProblem(value.domain, slug)
    if (domainTaken) errors.domain = domainTaken
    const team = [...new Set((Array.isArray(st.data?.team) ? st.data.team : []).map(m => String(m).trim().toLowerCase()).filter(Boolean))]
    if (!team.length) errors.team = 'missing'
    else if (team.length > 10 || !team.every(isEmail)) errors.team = 'invalid'
    if (!ok || problem || domainTaken || errors.team) return { ok: false, code: 'fields', errors }

    const coords = await geocodePlace(value)
    const group = await ajna.pb.collection('groups').create({ name: `HeimatRadar ${slug}`, members: [] })
    const first = markets.size === 0
    let market
    approved.set(slug, new Set())
    try {
      market = await saveMarket({ slug, ...value, coords, group: group.id, signup_open: true, cleanup_days: 7, created_at: new Date().toISOString() })
      await saveApproved(slug)
    } catch (err) {
      // Halb angelegt wäre schlimmer als gar nicht: alles wieder wegräumen.
      markets.delete(slug)
      const row = await ajna.pb.collection('settings').getFirstListItem(`key = "${MARKET_KEY_PREFIX}${slug}"`).catch(() => null)
      if (row) await ajna.pb.collection('settings').delete(row.id).catch(() => {})
      await ajna.pb.collection('groups').delete(group.id).catch(() => {})
      try { removeMarketPages(slug) } catch { /* nichts geschrieben */ }
      throw err
    }
    if (first) await adoptOldStalls(market)
    const failed = []
    for (const mail of team) await addToTeam(market, mail).catch(err => { log('[team] ' + (err?.message || err)); failed.push(mail) })
    return { ok: true, code: 'created', slug, url: seite('karte.html', market), place_found: !!coords, failed }
  },

  async update(userId, st) {
    const market = await managedMarket(userId, st)
    if (!market?.slug) return denied
    // Die Domain gehört zur Installation: nur Betreiber ändern sie.
    const domain = await isOperator(userId) ? st.data?.domain : market.data.domain
    const { ok, value, errors } = validateMarket({ signup_until: market.data.signup_until, ...st.data, domain }, new Date(), market.data)
    const domainTaken = domainProblem(value.domain, market.slug)
    if (domainTaken) errors.domain = domainTaken
    if (!ok || domainTaken) return { ok: false, code: 'fields', errors }
    const moved = value.zip !== market.zip || value.city !== market.city || value.country !== market.country
    const coords = moved || !market.coords ? await geocodePlace(value) : market.coords
    const next = await saveMarket({ ...market.data, ...value, coords })
    for (const rec of stallsOf(next.slug)) {
      await ensureExpiry(rec, next)
      await ensureContact(rec, next)
    }
    return { ok: true, code: 'saved', place_found: !!coords }
  },

  /** Mails an Teilnehmende: aktuelle Fassung, Standardtext, mögliche Links und Dateien. */
  async mails_get(userId, st) {
    const market = await managedMarket(userId, st)
    if (!market?.slug) return denied
    const { templates } = mailStore.of(market.slug)
    const mails = Object.fromEntries(Object.entries(MAILS).map(([key, { links, subject, html }]) =>
      [key, { ...(templates[key] || { subject, html }), links, standard: { subject, html }, files: mailStore.filesOf(market.slug, key) }]))
    return { ok: true, code: 'mails', mails, limits: { files: FILES_MAX, file_bytes: FILE_MAX_BYTES } }
  },

  /** Text und Dateien einer Mail. `files`: Kennungen, die bleiben. `uploads`: [{ id, name }]. */
  async mail_save(userId, st) {
    const market = await managedMarket(userId, st)
    if (!market?.slug) return denied
    const key = String(st.mail || ''), { ok, errors, value, standard } = validateTemplate(key, st.data)
    if (!ok) return { ok: false, code: 'fields', errors }
    const list = (x) => (Array.isArray(x) ? x : []), uploads = list(st.data.uploads)
    if (uploads.length > FILES_MAX) return { ok: false, code: 'fields', errors: { files: 'files' } }
    const added = []
    for (const u of uploads) added.push({ name: String(u?.name || ''), buf: await takeUpload(userId, String(u?.id || '')) })
    const before = JSON.stringify(mailStore.of(market.slug).templates[key])
    const problem = mailStore.saveMail(market.slug, key, { template: standard ? null : value, mode: st.data.mode, keep: list(st.data.files).map(String), added })
    if (problem) return { ok: false, code: 'fields', errors: { files: problem } }
    if (MAILS[key].ownText && JSON.stringify(mailStore.of(market.slug).templates[key]) !== before) mailings.reset(market.slug, key)
    return { ok: true, code: 'saved', mail: { ...value, files: mailStore.filesOf(market.slug, key) } }
  },

  /** Bild für einen Mailtext. Es bleibt nur, wenn die Mail danach gespeichert wird. */
  async image_add(userId, st) {
    const market = await managedMarket(userId, st)
    if (!market?.slug) return denied
    const buf = await takeUpload(userId, String(st.upload || '')), src = buf && mailStore.addImage(market.slug, buf)
    return src ? { ok: true, code: 'saved', src } : { ok: false, code: 'image' }
  },

  /**
   * Was ginge an wen? Mit `stall` für diesen Stand, mit `stalls` für diese Auswahl,
   * sonst an alle Freigegebenen. Gezeigt werden die Angaben der ersten Person. Der persönliche Link steht hier OHNE Zugang:
   * Damit könnte sich die Organisation als diese Person anmelden.
   */
  async mail_preview(userId, st) {
    const target = await mailTarget(userId, st)
    if (target.problem) return target.problem
    const { market, key, stalls, stallIds, count, already, skipped, without } = target
    const contact = stalls.length ? await ensureContact(stalls[0], market) : null
    const { subject, html, mode, files } = composeMail(key, market, stalls, contact, { url: seite('konto.html', market) })
    return { ok: true, code: 'preview', subject, html, mode, files: files.map(f => f.name), count, already, skipped, without,
      email: st.stall ? target.to : '', last_sent: st.stall ? mailings.lastSent(market.slug, key, stallIds) : '' }
  },

  async mail_send(userId, st) {
    const target = await mailTarget(userId, st)
    if (target.problem) return target.problem
    if (!st.stall) return denied
    const { market, key, stalls, to, contact, linkFor } = target
    try { await sendAndRecord(to, key, market, stalls, contact, linkFor && await ownStallsLink(linkFor, market)) }
    catch (err) {
      log('[mail] Fehler: ' + (err?.message || err))
      return { ok: false, code: err?.command === 'RCPT TO' ? 'rejected_address' : 'mail_failed' }
    }
    return { ok: true, code: 'sent' }
  },

  async broadcast_start(userId, st) {
    const target = await mailTarget(userId, { ...st, stall: '' })
    if (target.problem) return target.problem
    const { market, key, recipients, count } = target
    // Verschickt wird genau an so viele, wie auf der Seite standen.
    if (!count || count !== Number(st.count)) return { ok: false, code: 'changed' }
    if (!mailings.start(market.slug, key, recipients)) return { ok: false, code: 'busy' }
    return { ok: true, code: 'started', status: mailings.status(market.slug) }
  },
  broadcast_status: (userId, st) => broadcastJob(userId, st, () => {}),
  broadcast_stop: (userId, st) => broadcastJob(userId, st, (slug) => mailings.halt(slug)),
  broadcast_resume: (userId, st) => broadcastJob(userId, st, (slug) => mailings.resume(slug)),

  async domain_check(userId, st) {
    const market = await managedMarket(userId, st)
    if (!market?.slug) return denied
    return { ok: true, code: 'domain', domain: market.data.domain || '', live: await checkDomain(market), target: homeHost() }
  },

  async team_list(userId, st) {
    const market = await managedMarket(userId, st)
    if (!market) return denied
    const team = []
    for (const id of await membersOf(market.group)) {
      const u = await ajna.pb.collection('users').getOne(id).catch(() => null)
      if (u) team.push({ id, email: u.email || u.name, active: u.verified === true })
    }
    return { ok: true, code: 'team', team }
  },

  async team_add(userId, st) {
    const market = await managedMarket(userId, st)
    if (!market) return denied
    const email = String(st.email || '').trim().toLowerCase()
    if (!isEmail(email)) return { ok: false, code: 'fields', errors: { team: 'invalid' } }
    await addToTeam(market, email)
    return { ok: true, code: 'team_added' }
  },

  async team_remove(userId, st) {
    const market = await managedMarket(userId, st)
    if (!market) return denied
    const members = await membersOf(market.group), rest = members.filter(id => id !== String(st.member))
    if (!rest.length) return { ok: false, code: 'last_member' }
    if (rest.length !== members.length) await ajna.pb.collection('groups').update(market.group, { members: rest })
    return { ok: true, code: 'team_removed' }
  },

  /** Nur leere Flohmärkte: Erst bereinigen, dann entfernen. */
  async remove(userId, st) {
    const market = markets.get(String(st.market || ''))
    if (!market?.slug || !await isOperator(userId)) return denied
    const contacts = (await ajna.pb.collection('objects').getFullList({ filter: `type = "${CONTACT_TYPE}"` }))
      .filter(k => String(stateOf(k).market || '') === market.slug)
    if (stallsOf(market.slug).length || contacts.length) return { ok: false, code: 'not_empty' }
    const row = await ajna.pb.collection('settings').getFirstListItem(`key = "${MARKET_KEY_PREFIX}${market.slug}"`)
    await ajna.pb.collection('settings').delete(row.id)
    markets.delete(market.slug)
    approved.delete(market.slug)
    mailStore.remove(market.slug)
    mailings.remove(market.slug)
    await ajna.pb.collection('settings').getFirstListItem(`key = "${APPROVED_PREFIX}${market.slug}"`)
      .then(r => ajna.pb.collection('settings').delete(r.id)).catch(err => { if (err?.status !== 404) throw err })
    await ajna.pb.collection('groups').delete(market.group).catch(err => log('[markt] Gruppe: ' + (err?.message || err)))
    removeMarketPages(market.slug)
    syncDomains()
    return { ok: true, code: 'removed' }
  },
}

/**
 * Eine Person per E-Mail-Adresse in die Organisation aufnehmen.
 *
 * EIN KONTO MIT UNBESTÄTIGTER ADRESSE BEKOMMT EIN NEUES PASSWORT. Konten legt
 * jeder ohne Nachweis an; wer sich vorab mit der Adresse einer Organisatorin
 * angemeldet hat, bekäme sonst ihre Rechte. Mit neuem Passwort kommt nur noch
 * hinein, wer die Passwort-Mail empfängt.
 */
async function addToTeam(market, email) {
  const users = ajna.pb.collection('users')
  let user = await users.getFirstListItem(ajna.pb.filter('email = {:e}', { e: email })).catch(err => {
    if (err?.status === 404) return null
    throw err
  })
  const password = randomBytes(24).toString('base64url')
  if (!user) {
    user = await users.create({ email, emailVisibility: false, password, passwordConfirm: password,
      name: 'orga-' + randomBytes(4).toString('hex'), guest: false })
  } else if (user.verified !== true) {
    user = await users.update(user.id, { password, passwordConfirm: password })
  }
  const members = await membersOf(market.group)
  if (!members.includes(user.id)) await ajna.pb.collection('groups').update(market.group, { members: [...members, user.id] })
  const page = seite(market === operators ? 'flohmaerkte.html' : 'orga.html', market)
  const intro = market === operators
    ? ['Du betreust HeimatRadar', 'Du betreust HeimatRadar', 'Hier legst du Flohmärkte an:']
    : ['Du organisierst mit' + label(market), 'Willkommen in der Organisation' + label(market), 'Hier siehst du die Anmeldungen und gibst sie frei:']
  await sendMail(email, intro[0], `<h2>${esc(intro[1])}</h2>
<p>${intro[2]}<br><a href="${esc(page)}">${esc(page)}</a></p>
${user.verified === true ? '<p>Melde dich mit deinem bestehenden Konto an.</p>'
    : '<p>Lege zuerst dein Passwort fest:</p>' + mailLink(await passwordLink(user.id, market === operators ? null : market, 7 * DAY_S), 'Passwort festlegen')
      + '<p>Der Link gilt sieben Tage. Danach bekommst du auf der Login-Seite einen neuen.</p>'}`)
  log(`[team] ${market.slug || 'Betreiber'}: Mitglied ${user.id} aufgenommen`)
}

/** Einen Stand auf den Sollzustand bringen: Ort, Aussehen, Rechte, Kontakt, Frist, Freigabe. */
async function bringUpToDate(rec) {
  addrCache.set(rec.id, addrKey(rec))
  const market = await marketOf(rec)
  if (!market) return
  rec = await tidyAddress(rec)
  addrCache.set(rec.id, addrKey(rec))
  const st = stateOf(rec)
  if (!hasCoords(rec) && st.strasse && st.hausnummer) await setCoords(market, rec.id, st.strasse, st.hausnummer)
  await ensureAppearance(fresh(rec))
  await ensureGroupAce(rec.id, market.group, ORGA_RECHTE)
  await ensureContact(rec, market)
  await ensureExpiry(fresh(rec), market)
  await syncApproval(fresh(rec), market, { withMail: false })
}

/**
 * Stände aus der Zeit, als eine Installation genau einen Flohmarkt trug, haben
 * keinen Ort. Sie gehen an den ersten Flohmarkt, der angelegt wird.
 */
async function adoptOldStalls(market) {
  const objects = ajna.pb.collection('objects')
  const stalls = ajna.getObjects().filter(o => o.type === TYPE && !stateOf(o).market)
  for (const rec of stalls) {
    if (stateOf(rec).verifiziert && await hasEveryoneViewAce(rec.id)) approved.get(market.slug).add(rawId(rec.id))
  }
  await saveApproved(market.slug)
  for (const rec of stalls) {
    await inOrder(rec.id, async () => {
      pinned.set(rawId(rec.id), market.slug)
      // Die frühere Orga-Gruppe hat hier nichts mehr zu sehen.
      for (const ace of await ajna.listPermissions(rec.id)) if (ace.subject_type === 'group') await ajna.removePermission(ace.id)
      await ajna.updateObject(rec.id, { state: { ...stateOf(rec), market: market.slug } })
      await bringUpToDate(fresh(rec))
    })
  }
  for (const k of await objects.getFullList({ filter: `type = "${CONTACT_TYPE}"` })) {
    if (stateOf(k).market) continue
    await objects.update(k.id, { state: { ...stateOf(k), market: market.slug } })
    await ensureGroupAce(k.id, market.group, ['view'])
  }
  if (stalls.length) log(`[markt] ${market.slug}: ${stalls.length} ältere Stände übernommen`)
}

// ── Boot-Sweep (ohne Mail, um Re-Sends bei Neustart zu vermeiden) ──────────
async function bootSweep() {
  const all = ajna.getObjects().filter(o => o.type === TYPE)
  log(`[sweep] ${all.length} Stände geprüft`)
  for (const slug of markets.keys()) { await loadApproved(slug); mailStore.load(slug) }
  for (const rec of all) {
    try { await bringUpToDate(rec) } catch (e) { log(`[sweep] ${rec.id} Fehler: ${e?.message || e}`) }
  }
  const present = new Set(all.map(o => rawId(o.id)))
  for (const slug of markets.keys()) mailings.load(slug, present)
  // Kontaktdaten, deren Stand verschwand, während der Agent nicht lief. Zehn
  // Minuten Abstand: Das Formular legt den Kontakt VOR dem Stand an.
  const alt = (o) => Date.now() - Date.parse(String(o.created).replace(' ', 'T')) > JOB_TTL_MS
  for (const o of await ajna.pb.collection('objects').getFullList({ filter: `type = "${CONTACT_TYPE}" || type = "${JOB_TYPE}"` })) {
    try {
      if (o.type === JOB_TYPE) { if (alt(o) || stateOf(o).done) await ajna.pb.collection('objects').delete(o.id); continue }
      if (!present.has(stateOf(o).stall) && alt(o)) await settleContact(o)
    } catch (e) { log(`[sweep] ${o.id} Fehler: ${e?.message || e}`) }
  }
}

/**
 * Räumt die Instanz abgelaufene Stände wirklich auf? Zwei Dinge sind nötig: die
 * Einstellung `objects.expiry` und der Cron selbst (fehlt bei zu alten Hooks).
 */
async function checkExpiryCron() {
  const warn = (why, fix) => log(`⚠ [cfg] Abgelaufene Stände werden NICHT gelöscht (${why}). ${fix}`)
  try {
    const s = await ajna.pb.collection('settings').getFirstListItem('key = "objects.expiry"').catch(() => null)
    if (s?.value !== true) warn('Einstellung objects.expiry steht nicht auf true', 'Verwaltung → Collections → settings.')
    const crons = await ajna.pb.send('/api/crons', { method: 'GET' }).catch(() => null)
    if (Array.isArray(crons) && !crons.some(c => c.id === 'object_expiry')) {
      warn('Cron object_expiry fehlt', 'Ajnas Hooks sind zu alt: aktualisieren und PocketBase neu starten.')
    }
  } catch (err) { log('[cfg] Aufräum-Prüfung nicht möglich: ' + (err?.message || err)) }
}

// ── Lebenszeichen ───────────────────────────────────────────────────────────
//
// Für die Überwachung von außen (tools/monitor.mjs): Nur wenn der Agent läuft UND
// die Datenbank antwortet, bekommt die Datei eine frische Zeit.
const STATUS_MS = 5 * 60 * 1000
const STATUS_FILE = resolve(__dirname, '../pocketbase/pb_public/status.json')
async function writeStatus() {
  try {
    await ajna.pb.collection('settings').getList(1, 1)
    writeFileSync(STATUS_FILE, JSON.stringify({ time: new Date().toISOString(), mail_ok: mailOk }) + '\n', { mode: 0o644 })
  } catch (err) { log('[status] ' + (err?.message || err)) }
}

// ── Start ───────────────────────────────────────────────────────────────────
async function main() {
  await ajna.pb.collection('_superusers').authWithPassword(cfg.suEmail, cfg.suPass)
  log(`[pb] eingeloggt als Superuser ${cfg.suEmail} @ ${cfg.pbUrl}`)
  log(`[cfg] geocoding=${cfg.gmapsKey ? 'an' : 'AUS'}  smtp=${cfg.smtp.host ? 'an' : 'DRY-RUN'}`)

  // Die Anmelderegel steht an EINER Stelle — bei der Instanz (settings
  // signup.*, öffentlich über public_settings); das Formular liest sie selbst.
  // Hier nur zeigen, damit im Log steht, womit die Seite gerade arbeitet.
  try {
    const regel = await ajna.signupPolicy()
    log(`[cfg] Anmeldung ohne Login: ${regel.guests ? 'an' : 'AUS'} · E-Mail: ${regel.requireEmail ? 'Pflicht' : 'optional'} (Instanz-Einstellung signup.*)`)
  } catch (err) { log(`[cfg] Anmelderegel der Instanz nicht lesbar (${err?.message || err}) — Formular nimmt Ajnas Vorgaben an`) }

  // `map_proxy` und `access_key` hängen an agents/.env, nicht an config.js.
  siteDefaults = { ...readHookConfig(), map_proxy: cfg.mapProxy, access_key: accessKey?.publicKey || '' }
  wordings = await loadWordings()
  writeConfigJson(siteDefaults)
  await checkExpiryCron()
  await ensureOperators()
  await loadMarkets()
  syncDomains()

  await ajna.refreshObjects()   // lädt Objekte + aktiviert das Realtime-Abo (Ajna)
  await bootSweep()

  // Collection-weite Realtime-Events MIT Action über die Ajna-Lib.
  ajna.onObjectEvent(async (rec, action) => {
    try {
      if (rec?.type === JOB_TYPE) { if (action === 'create') await onJob(rec); return }
      if (rec?.type === CONTACT_TYPE) { if (action === 'update') await onContactUpdated(rec); return }
      if (!rec || rec.type !== TYPE) return
      await inOrder(rec.id, () => {
        if (action === 'delete') return onStallDeleted(rec)
        // Beim Drankommen zählt der neueste Stand: Der Agent schreibt `state` als
        // Ganzes zurück und würfe sonst eine jüngere Änderung weg.
        const now = ajna.getObjects().find(o => o.id === rec.id)
        if (!now) return
        return action === 'create' ? onNewEntry(now) : onUpdate(now)
      })
    } catch (err) { log('[event] Fehler: ' + (err?.message || err)) }
  })

  // Rechte melden sich nicht als Objekt-Ereignis.
  await ajna.pb.collection('object_permissions').subscribe('*', onPermissionEvent)

  // Freigabe-Links aus der Admin-Mail: Der Klick landet auf freigabe.html, die
  // Seite schickt ein ANONYMES Kommando über Ajnas generische Route. Legitim
  // ist es nur mit dem signierten Token — das prüft onFreigabe.
  // Ein Verteiler für alle Kommandos. `public: true` abonniert BEIDE Themen
  // (`agent:heimatradar` für angemeldete, `…:public` für anonyme Absender) —
  // die Freigabe-Links kommen anonym mit Nachweis, die Orga-Kommandos von
  // einem angemeldeten Konto, das in der Orga-Gruppe sein muss.
  await ajna.onAgentCommand(SOURCE, (evt) => {
    kommando(evt).catch(err => log('[kommando] Fehler: ' + (err?.message || err)))
  }, { public: true })

  log('[agent] läuft — warte auf Events. Strg+C zum Beenden.')
  await writeStatus()
  setInterval(writeStatus, STATUS_MS)
  checkDomains()
  setInterval(checkDomains, DOMAIN_CHECK_MS)
  const sweep = () => sweepUploads().catch(err => log('[upload] ' + (err?.message || err)))
  sweep()
  setInterval(sweep, JOB_TTL_MS)
  findMissingPlaces().catch(err => log('[geo] Fehler: ' + (err?.message || err)))
}

main().catch(e => die(e?.message || e))
process.stdin.resume()
process.on('SIGINT', () => { log('[agent] SIGINT — beende.'); process.exit(0) })
process.on('SIGTERM', () => { log('[agent] SIGTERM — beende.'); process.exit(0) })
