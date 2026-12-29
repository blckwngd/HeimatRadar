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
import { createHmac, timingSafeEqual, randomUUID, randomBytes } from 'node:crypto'
import nodemailer from 'nodemailer'
import { EventSource } from 'eventsource'
import { AjnaManager } from './vendor/ajna/AjnaManager.js'
import { MARKET_KEY_PREFIX, ROOT_STATE_KEY, slugProblem, validateMarket, siteConfig, parseDate, expiryOf, isEmail }
  from './markets.mjs'
import { readHookConfig, writeMarketPages, removeMarketPages } from '../tools/build-pages.mjs'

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
  // Name einer Ajna-GRUPPE, deren Mitglieder die Anmeldungen sehen und
  // freigeben dürfen (Seite orga.html). Leer = keine Orga-Sicht.
  orgaGruppe:    process.env.ORGA_GRUPPE || '',
  // Name der Gruppe, deren Mitglieder neue Flohmärkte anlegen dürfen
  // (Seite flohmaerkte.html). Leer = nur der Haupt-Flohmarkt.
  operatorGroup: process.env.BETREIBER_GRUPPE || '',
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
async function geocode(strasse, hausnummer, place) {
  if (!cfg.gmapsKey) { log('[geo] kein GOOGLE_MAPS_API_KEY — übersprungen'); return null }
  const addr = `${strasse} ${hausnummer}, ${place.zip} ${place.city}, ${place.country}`
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(addr)}&key=${cfg.gmapsKey}`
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
  try {
    const q = encodeURIComponent(`${zip} ${city}, ${country}`)
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${q}`, {
      headers: { 'User-Agent': 'HeimatRadar (https://github.com/blckwngd/HeimatRadar)' }, signal: AbortSignal.timeout(10000),
    })
    const t = (await r.json())?.[0]
    return t ? [Number(t.lat), Number(t.lon)] : null
  } catch (e) { log('[geo] Ort nicht gefunden: ' + (e?.message || e)); return null }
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
// WOHER DER TERMIN KOMMT. Aus `pb_hooks/config.js` — derselben Datei, aus der
// die Website ihn nimmt. NICHT aus dieser .env: der Termin stünde dann an zwei
// Stellen, und bei einem Tippfehler zeigte die Karte ein anderes Datum als das,
// nach dem aufgeräumt wird. Dieselbe Regel wie beim Gruppennamen, nur
// umgekehrte Richtung: was die Website ohnehin kennt, liest der Agent von dort.
//
// WAS DARAUS WIRD. `state.expires_at` in jedem Stand, und Ajnas Cron
// `object_expiry` löscht ihn, sobald der Zeitpunkt vorbei ist (docs/betrieb.md).
// Die sieben Tage sind nicht gewählt, sondern die Zusage aus dem
// Datenschutzhinweis der Anmeldeseite.
//
// AUCH UNFREIGEGEBENE STÄNDE bekommen eines: eine Anmeldung, die niemand
// bearbeitet hat, soll genauso wenig ewig liegen bleiben.

/**
 * Den Verfallszeitpunkt aus der Website-Konfiguration bestimmen.
 *
 * Gerechnet wird auf das ENDE des n-ten Tages nach der Veranstaltung: der
 * Datenschutzhinweis sagt „innerhalb von 7 Tagen", nicht „am siebten Tag um
 * null Uhr". Also Termin + (n + 1) Tage, lokale Mitternacht.
 */
function bestimmeVerfall(werte) {
  const tage = Number(werte.event_aufraeumen_tage)
  if (!isFinite(tage) || tage <= 0) { log('[verfall] abgeschaltet (event_aufraeumen_tage ≤ 0)'); return null }
  const ende = expiryOf(werte.event_datum, tage)
  if (!ende) {
    log(`[verfall] event_datum "${werte.event_datum}" nicht lesbar (erwartet TT.MM.JJJJ oder JJJJ-MM-TT) — kein Verfallsdatum`)
    return null
  }

  // EIN BEREITS ABGELAUFENES DATUM WIRD NICHT GESCHRIEBEN.
  //
  // Das ist am 20.10.2026 teuer gelernt worden: in der Testumgebung stand noch
  // `event_datum: 30.05.2026`, die Frist war also seit Monaten um. Der Agent
  // trug das Datum in alle Stände ein, der Cron sah ein abgelaufenes
  // `expires_at` — und löschte beim nächsten Lauf den gesamten Bestand. Völlig
  // regelkonform, und trotzdem das Gegenteil von gewollt.
  //
  // Ein Stand, der JETZT angelegt wird, kann nicht schon verfallen sein. Ist
  // der konfigurierte Termin vorbei, ist nicht der Stand alt, sondern die
  // Konfiguration — und die Antwort darauf ist eine Warnung, kein Löschen.
  // Wirklich alte Daten räumt der Bereinigen-Knopf auf: ausdrücklich, mit
  // Vorschau und Bestätigung.
  if (ende.getTime() <= Date.now()) {
    log(`⚠ [verfall] event_datum (${werte.event_datum}) + ${tage} Tage liegt in der VERGANGENHEIT `
      + `(${ende.toISOString()}) — es wird KEIN Verfallsdatum geschrieben. Sonst wären alle Stände `
      + `beim nächsten Cron-Lauf weg. Termin in pb_hooks/config.js aktualisieren; bereits `
      + `abgelaufene Veranstaltungen über „Nach der Veranstaltung bereinigen" aufräumen.`)
    return null
  }
  return ende.toISOString()
}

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
// Jeder Stand gehört zu genau EINEM Flohmarkt (`state.market`, leer = der
// Haupt-Flohmarkt). Daran hängt, welche Gruppe ihn sieht, wohin die Mail geht
// und wann er verfällt.
//
// WARUM DIE ZUGEHÖRIGKEIT FESTGEHALTEN WIRD (`pinned`): Die Orga-Gruppe darf
// `state` schreiben. Ohne Festhalten könnte sie einen Stand mit einer einzigen
// Änderung auf die Karte eines anderen Ortes setzen. Maßgeblich ist deshalb die
// Berechtigung, die dieser Agent beim Anlegen vergeben hat: Sie liegt
// außerhalb dessen, was die Gruppe ändern darf, und übersteht einen Neustart.
const ROOT_SLUG = ''
const markets = new Map()   // slug → { slug, name, group, expiryIso, signupOpen, zip, city, country, coords, data }
const pinned = new Map()    // rohe Stand-ID → slug
let rootConfig = {}

const composite = (id) => (String(id).includes(':') ? String(id) : `${ajna.defaultClient.id}:${id}`)
const jsonValue = (v) => {
  if (typeof v !== 'string') return v
  try { return JSON.parse(v) } catch { return v }
}

function registerMarket(data) {
  const slug = data.slug
  const end = expiryOf(data.date, data.cleanup_days ?? 7)
  markets.set(slug, {
    slug, name: data.name, group: data.group,
    expiryIso: end && end.getTime() > Date.now() ? end.toISOString() : null,
    signupOpen: data.signup_open !== false,
    zip: data.zip, city: data.city, country: data.country, coords: data.coords || null,
    data,
  })
  return markets.get(slug)
}

/** Alle weiteren Flohmärkte aus den Instanz-Einstellungen lesen und ihre Seiten erzeugen. */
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
    log(`[markt] ${slug}: "${m.name}" am ${data.date}, Anmeldung ${m.signupOpen ? 'offen' : 'geschlossen'}`
      + (m.expiryIso ? '' : ' — Termin vorbei, kein Verfallsdatum'))
  }
}

function buildPages(market) {
  const n = writeMarketPages(market.slug, siteConfig(rootConfig, market.data))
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
  return m
}

const stallsOf = (slug) => ajna.getObjects().filter(o => o.type === TYPE
  && (pinned.get(rawId(o.id)) ?? String(stateOf(o).market || ROOT_SLUG)) === slug)

/** Zu welchem Flohmarkt gehört der Stand? null = zu keinem bekannten. */
async function marketOf(rec) {
  const raw = rawId(rec.id)
  const claimed = String(stateOf(rec).market || ROOT_SLUG)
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
    log(`[markt] Stand ${raw}: Zugehörigkeit auf "${market.slug || 'Haupt-Flohmarkt'}" zurückgesetzt`)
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
  if (rootConfig.requireEntryValidation === false && !set.has(raw)) { set.add(raw); await saveApproved(market.slug) }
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
let operatorGroupId = null

/** Gruppe nach Namen suchen. null, wenn keine konfiguriert oder keine da ist. */
async function findeGruppe(name) {
  if (!name) return null
  try {
    // Jedes Konto darf Gruppen anlegen, auch gleichnamige. Deshalb zählt die
    // ÄLTESTE — wer den Namen nachmacht, kommt damit nicht an fremde Stände.
    const liste = await ajna.pb.collection('groups').getList(1, 2, {
      filter: `name = ${JSON.stringify(name)}`, sort: 'created',
    })
    if (!liste.items.length) {
      log(`[orga] Gruppe "${name}" gibt es nicht. `
        + 'Anlegen: Verwaltung → Collections → groups (name, members).')
      return null
    }
    if (liste.items.length > 1) {
      log(`[orga] mehrere Gruppen heissen "${name}" — nehme die älteste (${liste.items[0].id}).`)
    }
    return liste.items[0].id
  } catch (err) {
    log(`[orga] Gruppe nicht lesbar (${err?.message || err})`)
    return null
  }
}

/**
 * Die Gruppenkennung für die Website hinterlegen — als öffentlich lesbare
 * Instanz-Einstellung.
 *
 * WARUM NICHT IN config.js: Dann stünde der Gruppenname an ZWEI Stellen (dort
 * und in dieser .env), und bei einem Tippfehler sähe der Organisator eine leere
 * Seite, während der Agent Rechte an eine Gruppe verteilt, in der niemand ist —
 * ein stiller Fehler. Es gilt dieselbe Regel wie bei der Anmelderegel: was der
 * Client wissen muss, steht als `settings`-Datensatz mit `public = true` bei
 * der Instanz, nicht in der App-Konfiguration.
 *
 * Geschrieben wird die KENNUNG, nicht der Name: damit muss die Seite keine
 * Gruppen durchsuchen, sondern fragt genau eine ab.
 */
const SETTING_ORGA = 'heimatradar.orga_gruppe'
const SETTING_OPERATORS = 'heimatradar.betreiber_gruppe'

async function publishGroup(key, id, note) {
  try {
    const row = await ajna.pb.collection('settings').getFirstListItem(`key = ${JSON.stringify(key)}`).catch(() => null)
    // Nur schreiben, wenn sich etwas ändert — jedes Schreiben ist ein Event.
    if (row ? String(row.value ?? '') === String(id || '') : !id) return
    await putSetting(key, id || '', note)
    log(`[orga] Gruppenkennung veröffentlicht (${key} = ${id || '—'})`)
  } catch (err) {
    log(`[orga] Gruppenkennung ${key} nicht veröffentlicht (${err?.message || err})`)
  }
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

  await merkeAdressPruefung(objectId, { unklar, grund, formatted: c.formatted })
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
async function merkeAdressPruefung(objectId, { unklar, grund, formatted }) {
  const rec = ajna.getObjects().find(o => o.id === objectId)
    || await ajna.pb.collection('objects').getOne(rawId(objectId)).catch(() => null)
  if (!rec) return
  const st = stateOf(rec)
  const neu = {
    adresse_unklar: unklar === true,
    adresse_hinweis: unklar ? String(grund || '') : '',
    geo_adresse: String(formatted || ''),
  }
  if (st.adresse_unklar === neu.adresse_unklar
    && (st.adresse_hinweis || '') === neu.adresse_hinweis
    && (st.geo_adresse || '') === neu.geo_adresse) return
  const id = objectId.includes(':') ? objectId : `${ajna.defaultClient.id}:${objectId}`
  await ajna.updateObject(id, { state: { ...st, ...neu } })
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
function confirmMailHtml(market, st, contact) {
  return `<h2>Deine Teilnahme ist bestätigt</h2>
<p>Hallo ${esc(stateOf(contact).name)},</p>
<p>dein Stand in der <b>${esc(st.strasse)} ${esc(st.hausnummer)}</b> ist jetzt auf der Karte sichtbar.</p>
<p><a href="${esc(seite('karte.html', market))}">Zur Karte</a></p>`
}
/** Wer bekommt die Benachrichtigungen? Haupt-Flohmarkt: ADMIN_EMAIL, sonst die Mitglieder der Gruppe. */
async function recipientsOf(market) {
  if (market.slug === ROOT_SLUG) return cfg.adminEmail ? [cfg.adminEmail] : []
  const mails = []
  for (const id of await membersOf(market.group)) {
    const u = await ajna.pb.collection('users').getOne(id).catch(() => null)
    if (u?.email) mails.push(u.email)
  }
  return mails
}
async function notify(market, subject, html) {
  const to = await recipientsOf(market)
  if (!to.length) log(`[mail] ${market.slug || 'Haupt-Flohmarkt'}: niemand zu benachrichtigen — "${subject}"`)
  for (const mail of to) await sendMail(mail, subject, html)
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
function seite(name, market = null) {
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
async function isOperator(userId) {
  return !!userId && (await membersOf(operatorGroupId)).includes(String(userId))
}
/** Flohmarkt eines Kommandos — nur, wenn der Absender zu dessen Organisation gehört. */
async function marketOfCommand(evt) {
  const market = markets.get(String(evt?.payload?.market || ROOT_SLUG))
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
  log(`[adressen] ${market.slug || 'Haupt-Flohmarkt'}: ${eindeutig.length} Adresse(n) verschickt${ohne.length ? `, ${ohne.length} ohne Adresse` : ''}`)
}

/**
 * Anmeldung öffnen oder schliessen — je Flohmarkt.
 *
 * Ajnas `signup.guests` gilt für die GANZE Instanz: Damit schlösse ein Ort
 * alle anderen mit. Geschlossen wird deshalb nur der eigene Vermerk. Öffnen am
 * Haupt-Flohmarkt schaltet die Instanz-Einstellung mit ein, falls sie aus ist —
 * so wurde sie früher geschlossen.
 */
async function onAnmeldung(evt) {
  const market = await marketOfCommand(evt)
  if (!market) { log('[anmeldung] abgewiesen (nicht in der Orga-Gruppe)'); return }
  const an = evt?.payload?.an === true
  try {
    if (market.slug === ROOT_SLUG) {
      await putSetting(ROOT_STATE_KEY, { signup_open: an }, 'Haupt-Flohmarkt: Anmeldung offen? Gesetzt über orga.html.')
      market.signupOpen = an
      if (an) await putSetting('signup.guests', true)
    } else {
      await saveMarket({ ...market.data, signup_open: an })
    }
    log(`[anmeldung] ${market.slug || 'Haupt-Flohmarkt'}: Anmeldung jetzt ${an ? 'AN' : 'AUS'}`)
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
    .filter(k => String(stateOf(k).market || ROOT_SLUG) === market.slug && !stateOf(k).kept_since)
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
async function ablehnen(rec) {
  const raw = rawId(rec.id)
  const id = `${ajna.defaultClient.id}:${raw}`
  const ownerId = rec.owner
  await ajna.deleteObject(id)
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

// ── Event-Handler ───────────────────────────────────────────────────────────
async function onNewEntry(rec) {
  log(`[event] neuer Eintrag ${rec.id}`)
  const market = await marketOf(rec)
  if (!market) return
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

  const raw = rawId(rec.id)
  const accept = freigabeUrl('annehmen', raw, market)
  const reject = freigabeUrl('ablehnen', raw, market)
  if (!mailer) {
    log(`[admin] DRY-RUN — Annehmen: ${accept}`)
    log(`[admin] DRY-RUN — Ablehnen: ${reject}`)
  }
  await notify(market, 'Neuer Hofflohmarkt-Eintrag' + label(market), adminMailHtml(market, st, contact, accept, reject))
}

/** Aktuelle Fassung aus dem Zwischenspeicher — `rec` ist nach dem Geocoding überholt. */
const fresh = (rec) => ajna.getObjects().find(o => o.id === rec.id) || rec

async function onUpdate(rec) {
  const market = await marketOf(rec)
  if (!market) return
  // Symbol/Angebot können sich beim Bearbeiten ändern → Darstellung nachziehen.
  await ensureAppearance(rec)
  // Deckt den Fall ab, dass jemand den Termin verschiebt: beim nächsten
  // Anfassen eines Standes zieht das Datum mit. `ensureExpiry` schreibt nur bei
  // Abweichung, löst hier also keine Schleife aus.
  await ensureExpiry(rec, market)
  // Adresse geändert → neu geocoden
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
  const contact = await ensureContact(rec, market)
  const to = stateOf(contact).email || (await ownerOf(rec))?.email
  // Nicht abwarten: Eine Sammelfreigabe hinge sonst am Mailserver.
  if (to) sendMail(to, 'Deine Teilnahme ist bestätigt', confirmMailHtml(market, stateOf(rec), contact))
    .catch(err => log('[mail] Fehler: ' + (err?.message || err)))
}

/** Stand gelöscht — zurückgezogen oder verfallen. */
async function onStallDeleted(rec) {
  const raw = rawId(rec.id)
  for (const [slug, set] of approved) if (set.delete(raw)) await saveApproved(slug)
  pinned.delete(raw); addrCache.delete(rec.id)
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
/** Flohmarkt eines Auftrags, wenn der Auftraggeber ihn verwalten darf. */
async function managedMarket(userId, st) {
  const market = markets.get(String(st.market || ROOT_SLUG))
  if (!market?.group) return null
  return (await isMember(userId, market) || await isOperator(userId)) ? market : null
}

/** Die Stände eines Auftrags, soweit sie zu diesem Flohmarkt gehören. */
const stallsOfJob = (market, st) => {
  const wanted = new Set((Array.isArray(st.stalls) ? st.stalls : []).slice(0, 500).map(String))
  return stallsOf(market.slug).filter(o => wanted.has(rawId(o.id)))
}

const JOBS = {
  async approve(userId, st) {
    const market = markets.get(String(st.market || ROOT_SLUG))
    if (!await isMember(userId, market)) return denied
    const list = stallsOfJob(market, st)
    await approve(list.map(o => rawId(o.id)), market)
    return { ok: true, code: 'approved', count: list.length }
  },

  async reject(userId, st) {
    const market = markets.get(String(st.market || ROOT_SLUG))
    if (!await isMember(userId, market)) return denied
    const list = stallsOfJob(market, st)
    for (const rec of list) await ablehnen(rec)
    return { ok: true, code: 'rejected', count: list.length }
  },

  async list(userId) {
    if (!await isOperator(userId)) return denied
    return { ok: true, code: 'list', markets: [...markets.values()].filter(m => m.slug).map(m => ({
      slug: m.slug, name: m.name, date: m.data.date, signup_open: m.signupOpen, stalls: stallsOf(m.slug).length,
    })) }
  },

  async create(userId, st) {
    if (!await isOperator(userId)) return denied
    const { ok, value, errors } = validateMarket(st.data)
    const slug = String(st.data?.slug || '')
    const problem = slugProblem(slug) || (markets.has(slug) ? 'taken' : null)
    if (problem) errors.slug = problem
    const team = [...new Set((Array.isArray(st.data?.team) ? st.data.team : []).map(m => String(m).trim().toLowerCase()).filter(Boolean))]
    if (!team.length) errors.team = 'missing'
    else if (team.length > 10 || !team.every(isEmail)) errors.team = 'invalid'
    if (!ok || problem || errors.team) return { ok: false, code: 'fields', errors }

    const coords = await geocodePlace(value)
    const group = await ajna.pb.collection('groups').create({ name: `HeimatRadar ${slug}`, members: [] })
    let market
    try {
      market = await saveMarket({ slug, ...value, coords, group: group.id, signup_open: true, cleanup_days: 7, created_at: new Date().toISOString() })
      approved.set(slug, new Set())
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
    const failed = []
    for (const mail of team) await addToTeam(market, mail).catch(err => { log('[team] ' + (err?.message || err)); failed.push(mail) })
    return { ok: true, code: 'created', slug, url: seite('karte.html', market), place_found: !!coords, failed }
  },

  async update(userId, st) {
    const market = await managedMarket(userId, st)
    if (!market || market.slug === ROOT_SLUG) return denied
    const { ok, value, errors } = validateMarket(st.data)
    if (!ok) return { ok: false, code: 'fields', errors }
    const moved = value.zip !== market.zip || value.city !== market.city || value.country !== market.country
    const coords = moved || !market.coords ? await geocodePlace(value) : market.coords
    const next = await saveMarket({ ...market.data, ...value, coords })
    for (const rec of stallsOf(next.slug)) {
      await ensureExpiry(rec, next)
      await ensureContact(rec, next)
    }
    return { ok: true, code: 'saved', place_found: !!coords }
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
    await ajna.pb.collection('settings').getFirstListItem(`key = "${APPROVED_PREFIX}${market.slug}"`)
      .then(r => ajna.pb.collection('settings').delete(r.id)).catch(err => { if (err?.status !== 404) throw err })
    await ajna.pb.collection('groups').delete(market.group).catch(err => log('[markt] Gruppe: ' + (err?.message || err)))
    removeMarketPages(market.slug)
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
  if (user.verified !== true) await users.requestPasswordReset(email).catch(err => log('[team] Passwort-Mail: ' + (err?.message || err)))
  await sendMail(email, 'Du organisierst mit' + label(market), `<h2>Willkommen in der Organisation${esc(label(market))}</h2>
<p>Hier siehst du die Anmeldungen und gibst sie frei:<br><a href="${esc(seite('orga.html', market))}">${esc(seite('orga.html', market))}</a></p>
${user.verified === true ? '<p>Melde dich mit deinem bestehenden Konto an.</p>'
    : '<p>In einer zweiten Mail bekommst du einen Link, mit dem du dein Passwort festlegst. Danach meldest du dich mit dieser E-Mail-Adresse an.</p>'}`)
  log(`[team] ${market.slug || 'Haupt-Flohmarkt'}: Mitglied ${user.id} aufgenommen`)
}

// ── Boot-Sweep (ohne Mail, um Re-Sends bei Neustart zu vermeiden) ──────────
async function bootSweep() {
  const all = ajna.getObjects().filter(o => o.type === TYPE)
  log(`[sweep] ${all.length} Stände geprüft`)
  let nachgetragen = 0, verfallNachgetragen = 0
  for (const slug of markets.keys()) await loadApproved(slug)
  for (const rec of all) {
    try {
      addrCache.set(rec.id, addrKey(rec))
      const market = await marketOf(rec)
      if (!market) continue
      const st = stateOf(rec)
      if (!hasCoords(rec) && st.strasse && st.hausnummer) await setCoords(market, rec.id, st.strasse, st.hausnummer)
      await ensureAppearance(fresh(rec))     // holt Bestandsdaten nach
      // Deckt den Bestand ab: Stände, die vor der Orga-Gruppe angelegt wurden,
      // und die Zeit, in der der Agent nicht lief.
      if (await ensureGroupAce(rec.id, market.group, ORGA_RECHTE)) nachgetragen++
      await ensureContact(rec, market)
      if (await ensureExpiry(fresh(rec), market)) verfallNachgetragen++
      await syncApproval(fresh(rec), market, { withMail: false })
    } catch (e) { log(`[sweep] ${rec.id} Fehler: ${e?.message || e}`) }
  }
  // Kontaktdaten, deren Stand verschwand, während der Agent nicht lief. Zehn
  // Minuten Abstand: Das Formular legt den Kontakt VOR dem Stand an.
  const vorhanden = new Set(all.map(o => rawId(o.id)))
  const alt = (o) => Date.now() - Date.parse(String(o.created).replace(' ', 'T')) > JOB_TTL_MS
  for (const o of await ajna.pb.collection('objects').getFullList({ filter: `type = "${CONTACT_TYPE}" || type = "${JOB_TYPE}"` })) {
    try {
      if (o.type === JOB_TYPE) { if (alt(o) || stateOf(o).done) await ajna.pb.collection('objects').delete(o.id); continue }
      if (!vorhanden.has(stateOf(o).stall) && alt(o)) await settleContact(o)
    } catch (e) { log(`[sweep] ${o.id} Fehler: ${e?.message || e}`) }
  }
  if (nachgetragen) log(`[orga] ${nachgetragen} Stand/Stände für die Orga-Gruppe nachgetragen`)
  if (verfallNachgetragen) log(`[verfall] ${verfallNachgetragen} Stand/Stände mit Verfallsdatum versehen`)
}

// ── Start ───────────────────────────────────────────────────────────────────
async function main() {
  await ajna.pb.collection('_superusers').authWithPassword(cfg.suEmail, cfg.suPass)
  log(`[pb] eingeloggt als Superuser ${cfg.suEmail} @ ${cfg.pbUrl}`)
  log(`[cfg] geocoding=${cfg.gmapsKey ? 'an' : 'AUS'}  smtp=${cfg.smtp.host ? 'an' : 'DRY-RUN'}  adminMail=${cfg.adminEmail || '—'}`)

  // Die Anmelderegel steht an EINER Stelle — bei der Instanz (settings
  // signup.*, öffentlich über public_settings); das Formular liest sie selbst.
  // Hier nur zeigen, damit im Log steht, womit die Seite gerade arbeitet.
  try {
    const regel = await ajna.signupPolicy()
    log(`[cfg] Anmeldung ohne Login: ${regel.guests ? 'an' : 'AUS'} · E-Mail: ${regel.requireEmail ? 'Pflicht' : 'optional'} (Instanz-Einstellung signup.*)`)
  } catch (err) { log(`[cfg] Anmelderegel der Instanz nicht lesbar (${err?.message || err}) — Formular nimmt Ajnas Vorgaben an`) }

  rootConfig = readHookConfig() || {}
  if (!Object.keys(rootConfig).length) log('⚠ [cfg] pb_hooks/config.js nicht gefunden — kein Verfallsdatum')
  const rootExpiry = bestimmeVerfall(rootConfig)
  if (rootExpiry) {
    log(`[cfg] Verfallsdatum der Stände: ${rootExpiry} (aus config.js: event_datum + event_aufraeumen_tage)`)
    // DAS DATUM ALLEIN RÄUMT NICHTS AUF, und dafür gibt es ZWEI Gründe —
    // beide müssen geprüft werden:
    //
    //   1. die Einstellung `objects.expiry` steht nicht auf true
    //   2. der Cron `object_expiry` ist auf dieser Instanz gar nicht geladen
    //
    // Der zweite ist der wahrscheinlichere und war meine eigene Lücke: Gemessen
    // am 20.10.2026 stand der Schalter auf true, das Datum war in allen neun
    // Ständen, und `/api/crons` kannte `object_expiry` nicht — HeimatRadars
    // Hook-Kopie war einen Ajna-Commit zurück. Eine Prüfung, die nur den
    // Schalter ansieht, hätte dazu geschwiegen.
    const nichtsRaeumtAuf = (grund, abhilfe) =>
      log(`⚠ [cfg] Die Instanz räumt NICHT auf (${grund}). Die Verfallsdaten werden `
        + `geschrieben, aber nichts löscht sie. ${abhilfe}`)

    try {
      const s = await ajna.pb.collection('settings')
        .getFirstListItem('key = "objects.expiry"').catch(() => null)
      if (!s) {
        nichtsRaeumtAuf('settings `objects.expiry` fehlt',
          'Migration 1792510000_object_expiry_an.js legt ihn an — Instanz neu starten.')
      } else if (s.value !== true) {
        nichtsRaeumtAuf('settings `objects.expiry` steht nicht auf true',
          'Verwaltung → Collections → settings → objects.expiry auf true setzen.')
      }
      // Den Cron selbst nachsehen: ein Superuser darf /api/crons lesen.
      const crons = await ajna.pb.send('/api/crons', { method: 'GET' }).catch(() => null)
      if (Array.isArray(crons) && !crons.some(c => c.id === 'object_expiry')) {
        nichtsRaeumtAuf('der Cron `object_expiry` ist nicht geladen',
          'Ajnas Hooks sind älter als der Cron — `npm run sync-ajna` im HeimatRadar-Repo, '
          + 'dann PocketBase neu starten (Hooks werden nur beim Start gelesen).')
      }
    } catch (err) {
      log('[cfg] Aufräum-Prüfung nicht möglich: ' + (err?.message || err))
    }
  }

  const orgaGruppeId = await findeGruppe(cfg.orgaGruppe)
  log(`[cfg] Orga-Gruppe: ${cfg.orgaGruppe
    ? (orgaGruppeId ? `"${cfg.orgaGruppe}" (${orgaGruppeId})` : `"${cfg.orgaGruppe}" — NICHT GEFUNDEN`)
    : 'keine (ORGA_GRUPPE leer) — orga.html bleibt leer'}`)
  await publishGroup(SETTING_ORGA, orgaGruppeId, 'Gruppe, deren Mitglieder in orga.html die Anmeldungen sehen und freigeben. Gesetzt vom HeimatRadar-Agenten (ORGA_GRUPPE).')
  operatorGroupId = await findeGruppe(cfg.operatorGroup)
  await publishGroup(SETTING_OPERATORS, operatorGroupId, 'Gruppe, deren Mitglieder Flohmärkte anlegen. Gesetzt vom HeimatRadar-Agenten (BETREIBER_GRUPPE).')
  log(`[cfg] Betreiber-Gruppe: ${operatorGroupId ? `"${cfg.operatorGroup}"` : 'keine — neue Flohmärkte lassen sich nicht anlegen'}`)

  const rootState = await ajna.pb.collection('settings').getFirstListItem(`key = "${ROOT_STATE_KEY}"`).catch(() => null)
  markets.set(ROOT_SLUG, {
    slug: ROOT_SLUG, name: '', group: orgaGruppeId, expiryIso: rootExpiry,
    signupOpen: jsonValue(rootState?.value)?.signup_open !== false,
    zip: cfg.eventPlz, city: cfg.eventOrt, country: cfg.eventLand, coords: null,
    data: { date: rootConfig.event_datum },
  })
  await loadMarkets()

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
}

main().catch(e => die(e?.message || e))
process.stdin.resume()
process.on('SIGINT', () => { log('[agent] SIGINT — beende.'); process.exit(0) })
process.on('SIGTERM', () => { log('[agent] SIGTERM — beende.'); process.exit(0) })
