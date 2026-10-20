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
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto'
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
  // Name einer Ajna-GRUPPE, deren Mitglieder die Anmeldungen sehen und
  // freigeben dürfen (Seite orga.html). Leer = keine Orga-Sicht.
  orgaGruppe:    process.env.ORGA_GRUPPE || '',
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

function mitteAusBestand() {
  const punkte = ajna.getObjects().filter(o => o.type === TYPE && hasCoords(o))
  if (punkte.length < MIN_FUER_MITTE) return null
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
let verfallIso = null         // fertiger Zeitpunkt oder null (= abgeschaltet)

/** Deutsches oder ISO-Datum → Date (lokale Mitternacht). null bei Unsinn. */
function lesDatum(text) {
  const s = String(text || '').trim()
  let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/)
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]))
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return null
}

/**
 * Den Verfallszeitpunkt aus der Website-Konfiguration bestimmen.
 *
 * Gerechnet wird auf das ENDE des n-ten Tages nach der Veranstaltung: der
 * Datenschutzhinweis sagt „innerhalb von 7 Tagen", nicht „am siebten Tag um
 * null Uhr". Also Termin + (n + 1) Tage, lokale Mitternacht.
 */
async function bestimmeVerfall() {
  let cfgDatei = null
  try {
    const pfad = resolve(__dirname, '..', 'pocketbase', 'pb_hooks', 'config.js')
    if (!existsSync(pfad)) { log('[verfall] pb_hooks/config.js nicht gefunden — kein Verfallsdatum'); return null }
    cfgDatei = readFileSync(pfad, 'utf8')
  } catch (err) { log('[verfall] config.js nicht lesbar: ' + (err?.message || err)); return null }

  let werte
  try {
    // Dynamischer Import, kein require: dieser Agent ist ein ES-Modul.
    // `parseHookConfig` ist derselbe Leser, den der Seitengenerator benutzt —
    // damit kann die Auswertung nicht auseinanderlaufen.
    const { parseHookConfig } = await import(
      pathToFileURL(resolve(__dirname, '..', 'tools', 'build-pages.mjs')).href)
    werte = parseHookConfig(cfgDatei)
  } catch (err) { log('[verfall] config.js nicht auswertbar: ' + (err?.message || err)); return null }

  const tage = Number(werte.event_aufraeumen_tage)
  if (!isFinite(tage) || tage <= 0) { log('[verfall] abgeschaltet (event_aufraeumen_tage ≤ 0)'); return null }
  const termin = lesDatum(werte.event_datum)
  if (!termin) {
    log(`[verfall] event_datum "${werte.event_datum}" nicht lesbar (erwartet TT.MM.JJJJ oder JJJJ-MM-TT) — kein Verfallsdatum`)
    return null
  }
  const ende = new Date(termin.getTime())
  ende.setDate(ende.getDate() + tage + 1)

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
async function ensureExpiry(rec) {
  if (!verfallIso) return false
  const st = stateOf(rec)
  if (st.expires_at === verfallIso) return false
  const id = rec.id.includes(':') ? rec.id : `${ajna.defaultClient.id}:${rec.id}`
  await ajna.updateObject(id, { state: { ...st, expires_at: verfallIso } })
  return true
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
//   ein Flag setzen (verifiziert)       braucht `edit`
//   eine ACE anlegen (= freigeben)      braucht `owner`
//
// Die Gruppe bekommt `view` + `edit` — nicht `owner`. Freigeben heisst für das
// Dashboard deshalb „Flag setzen", und die WIRKUNG (everyone-ACE,
// Bestätigungsmail) macht weiterhin dieser Agent. Damit bleibt alles
// Nebenwirkende an einer Stelle, und ein Helferkonto kann keine fremden
// Rechte verteilen.
let orgaGruppeId = null

/** Gruppe nach Namen suchen. null, wenn keine konfiguriert oder keine da ist. */
async function findeOrgaGruppe() {
  if (!cfg.orgaGruppe) return null
  try {
    const liste = await ajna.pb.collection('groups').getList(1, 2, {
      filter: `name = ${JSON.stringify(cfg.orgaGruppe)}`,
    })
    if (!liste.items.length) {
      log(`[orga] Gruppe "${cfg.orgaGruppe}" gibt es nicht — die Orga-Sicht bleibt leer. `
        + 'Anlegen: Verwaltung → Collections → groups (name, members).')
      return null
    }
    if (liste.items.length > 1) {
      log(`[orga] mehrere Gruppen heissen "${cfg.orgaGruppe}" — nehme die erste (${liste.items[0].id}).`)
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

async function veroeffentlicheOrgaGruppe(gruppenId) {
  try {
    const vorhanden = await ajna.pb.collection('settings')
      .getFirstListItem(`key = ${JSON.stringify(SETTING_ORGA)}`).catch(() => null)
    const wert = gruppenId || ''
    if (vorhanden) {
      // Nur schreiben, wenn sich etwas ändert — jedes Schreiben ist ein Event.
      if (String(vorhanden.value ?? '') === String(wert)) return
      await ajna.pb.collection('settings').update(vorhanden.id, { value: wert, public: true })
    } else {
      await ajna.pb.collection('settings').create({
        key: SETTING_ORGA, value: wert, public: true,
        note: 'Gruppe, deren Mitglieder in orga.html die Anmeldungen sehen und freigeben. Gesetzt vom HeimatRadar-Agenten (ORGA_GRUPPE).',
      })
    }
    log(`[orga] Gruppenkennung veröffentlicht (${SETTING_ORGA} = ${wert || '—'})`)
  } catch (err) {
    log(`[orga] Gruppenkennung nicht veröffentlicht (${err?.message || err}) — orga.html bleibt leer`)
  }
}

/** Der Orga-Gruppe view+edit auf einen Stand geben, falls noch nicht da. */
// Was die Organisation an einem Stand darf. `view` + `edit`, nicht `owner`:
// Rechte weitergeben soll sie nicht.
//
// `contact` ist eine Interaktion, kein Recht — damit gibt Ajna über
// `GET /api/objects/{id}/owner` Name, Mail und Telefon des eintragenden Kontos
// heraus. Ohne das sieht die Orga-Sicht nur den Stand und nicht den Menschen
// dahinter; `users.viewRule` bleibt zu („nur das eigene Konto"), und das soll
// so bleiben. Ajna wertet `contact` absichtlich NUR bei benannten Subjekten
// aus — eine `everyone`-ACE würde nichts freigeben.
const ORGA_RECHTE = ['view', 'edit']
const ORGA_AKTIONEN = ['contact']

async function ensureOrgaAce(objectId) {
  if (!orgaGruppeId) return false
  const aces = await ajna.listPermissions(objectId)
  const da = aces.find(a => a.subject_type === 'group'
    && String(a.subject) === String(orgaGruppeId))
  if (!da) {
    await ajna.addPermission(objectId, {
      subject_type: 'group', subject: orgaGruppeId,
      rights: ORGA_RECHTE.slice(), interact_actions: ORGA_AKTIONEN.slice(),
    })
    return true
  }
  // Bestand nachziehen statt neu anlegen: (object, subject_type, subject) ist
  // eindeutig, und die ACEs der ersten Stände kannten `contact` noch nicht.
  const rechte = Array.isArray(da.rights) ? da.rights : []
  const aktionen = Array.isArray(da.interact_actions) ? da.interact_actions : []
  const fehltRecht = ORGA_RECHTE.filter(r => !rechte.includes(r))
  const fehltAktion = aktionen.includes('*')
    ? [] : ORGA_AKTIONEN.filter(a => !aktionen.includes(a))
  if (!fehltRecht.length && !fehltAktion.length) return false
  await ajna.updatePermission(da.id, {
    rights: [...rechte, ...fehltRecht],
    interact_actions: [...aktionen, ...fehltAktion],
  })
  return true
}
async function setCoords(objectId, strasse, hausnummer) {
  const c = await geocode(strasse, hausnummer)
  if (!c) return false
  await ajna.moveObject(objectId, c.lat, c.lon)
  log(`[geo] ${objectId} → ${c.lat}, ${c.lon}${c.partial ? ' (partial_match!)' : ''}`)

  // Plausibilität vermerken, NICHT entscheiden. Ein Stand wird deswegen nicht
  // abgewiesen — ein Tippfehler ist kein Grund, jemanden auszuschliessen. Er
  // landet in der Orga-Sicht unter „Adresse prüfen", und ein Mensch sieht hin.
  const mitte = mitteAusBestand()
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
async function istOrgaMitglied(userId) {
  if (!userId || !orgaGruppeId) return false
  try {
    const g = await ajna.pb.collection('groups').getOne(orgaGruppeId)
    return (g.members || []).some(m => String(m) === String(userId))
  } catch (err) { log('[orga] Mitgliedschaft nicht prüfbar: ' + (err?.message || err)); return false }
}

/** Adressen aller freigegebenen Stände sammeln und an die Orga-Adresse mailen. */
async function onAdressen(evt) {
  if (!await istOrgaMitglied(evt?.source)) { log('[adressen] abgewiesen (nicht in der Orga-Gruppe)'); return }
  if (!cfg.adminEmail) { log('[adressen] keine ADMIN_EMAIL gesetzt — nichts zu tun'); return }

  const freigegeben = ajna.getObjects().filter(o => o.type === TYPE && stateOf(o).verifiziert)
  const adressen = []
  const ohne = []
  for (const rec of freigegeben) {
    const owner = await ownerOf(rec)
    const st = stateOf(rec)
    const wo = `${st.strasse || ''} ${st.hausnummer || ''}`.trim()
    if (owner?.email) adressen.push(owner.email)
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
  await sendMail(cfg.adminEmail, `Adressliste (${eindeutig.length} Stände)`, html)
  log(`[adressen] ${eindeutig.length} Adresse(n) an ${cfg.adminEmail}${ohne.length ? `, ${ohne.length} ohne Adresse` : ''}`)
}

/** Anmeldung öffnen oder schliessen — Ajnas Einstellung `signup.guests`. */
async function onAnmeldung(evt) {
  if (!await istOrgaMitglied(evt?.source)) { log('[anmeldung] abgewiesen (nicht in der Orga-Gruppe)'); return }
  const an = evt?.payload?.an === true
  try {
    const vorhanden = await ajna.pb.collection('settings')
      .getFirstListItem('key = "signup.guests"').catch(() => null)
    if (vorhanden) await ajna.pb.collection('settings').update(vorhanden.id, { value: an, public: true })
    else await ajna.pb.collection('settings').create({ key: 'signup.guests', value: an, public: true })
    log(`[anmeldung] Anmeldung ohne Login jetzt ${an ? 'AN' : 'AUS'} (settings signup.guests)`)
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
//   ohne Erinnerungswunsch      Wegwerf-Konto ganz weg; sonst Adresse, Telefon,
//                               Name und Kommentar aus dem Konto entfernt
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

/** Wer hängt an den Ständen, und was wäre mit wem zu tun? */
async function bereinigungPlanen() {
  const staende = ajna.getObjects().filter(o => o.type === TYPE)
  const besitzer = new Map()   // userId → { rec, erinnerung, wegwerf, weitere }
  for (const st of staende) {
    if (!st.owner || besitzer.has(st.owner)) continue
    let owner = null
    try { owner = await ajna.pb.collection('users').getOne(st.owner) } catch (err) { /* schon weg */ }
    if (!owner) continue
    const hr = owner.app_data?.heimatradar || {}
    // Weitere Objekte BELIEBIGEN Typs: ein Konto, das dieselbe Ajna-Instanz
    // auch für etwas anderes benutzt, wird nicht gelöscht.
    let weitere = 0
    try {
      const r = await ajna.pb.collection('objects').getList(1, 1, {
        filter: `owner = "${owner.id}" && type != "${TYPE}"`,
      })
      weitere = r.totalItems
    } catch (err) { weitere = 1 }   // im Zweifel: nicht löschen
    besitzer.set(owner.id, {
      rec: owner,
      erinnerung: hr.erinnerung === true,
      wegwerf: (owner.guest === true || hr.angelegt_von_hr === true) && weitere === 0,
      weitere,
    })
  }
  const werte = [...besitzer.values()]
  return {
    staende,
    besitzer: werte,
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
  if (!await istOrgaMitglied(evt?.source)) return antwort(false, 'abgewiesen', 'Nicht berechtigt.')

  const plan = await bereinigungPlanen()

  // Schritt 1: zählen, nichts tun.
  if (p.bestaetigt !== true) {
    const marke = randomUUID().replace(/-/g, '')
    bereinigungsMarken.set(marke, { ts: Date.now(), zahlen: plan.zahlen })
    for (const [k, v] of bereinigungsMarken) if (Date.now() - v.ts > MARKE_TTL_MS) bereinigungsMarken.delete(k)
    log(`[bereinigen] Probelauf: ${JSON.stringify(plan.zahlen)}`)
    return antwort(true, 'probe', 'Probelauf', { ...plan.zahlen, marke })
  }

  // Schritt 2: nur mit gültiger Marke aus dem Probelauf.
  const eintrag = bereinigungsMarken.get(String(p.marke || ''))
  if (!eintrag || Date.now() - eintrag.ts > MARKE_TTL_MS) {
    return antwort(false, 'marke', 'Der Probelauf ist abgelaufen — bitte erneut prüfen.')
  }
  bereinigungsMarken.delete(String(p.marke))

  let staendeWeg = 0, kontenWeg = 0, kontenGeleert = 0, kontenBehalten = 0
  for (const st of plan.staende) {
    try { await ajna.deleteObject(st.id); addrCache.delete(st.id); staendeWeg++ }
    catch (err) { log(`[bereinigen] Stand ${st.id}: ${err?.message || err}`) }
  }
  for (const b of plan.besitzer) {
    const hr = { ...(b.rec.app_data?.heimatradar || {}) }
    try {
      if (!b.erinnerung && b.wegwerf) {
        await ajna.pb.collection('users').delete(b.rec.id)
        kontenWeg++
      } else if (!b.erinnerung) {
        // Konto bleibt (es ist keins zum Wegwerfen), die Daten gehen. Die
        // E-Mail-Adresse ist die Login-Kennung und bleibt deshalb stehen —
        // ohne sie käme niemand mehr an sein eigenes Konto.
        delete hr.name; delete hr.kommentar; delete hr.erinnerung
        await ajna.pb.collection('users').update(b.rec.id, {
          telefon: '', app_data: { ...(b.rec.app_data || {}), heimatradar: hr },
        })
        kontenGeleert++
      } else {
        // Erinnerung gewünscht: Name und Adresse bleiben, alles Übrige geht.
        delete hr.kommentar
        hr.aufbewahrt_fuer = 'erinnerung'
        hr.aufbewahrt_seit = new Date().toISOString()
        await ajna.pb.collection('users').update(b.rec.id, {
          telefon: '', app_data: { ...(b.rec.app_data || {}), heimatradar: hr },
        })
        kontenBehalten++
      }
    } catch (err) { log(`[bereinigen] Konto ${b.rec.id}: ${err?.message || err}`) }
  }

  const zahlen = { staende: staendeWeg, kontenWeg, kontenGeleert, kontenBehalten }
  log(`[bereinigen] AUSGEFÜHRT: ${JSON.stringify(zahlen)}`)
  return antwort(true, 'fertig', 'Bereinigt.', zahlen)
}

/**
 * Einen Stand ablehnen: Eintrag weg, Wegwerf-Konto weg.
 *
 * ZWEI WEGE FÜHREN HIERHER — der signierte Link aus der Admin-Mail und das
 * Flag `state.abgelehnt`, das die Orga-Sicht setzt. Das Dashboard kann nicht
 * selbst löschen: `objects.deleteRule` verlangt Besitz, und die Orga-Gruppe hat
 * bewusst nur `view` + `edit`. Also setzt sie ein Flag, und die Wirkung bleibt
 * hier — an einer Stelle, wie alles Nebenwirkende in diesem Agenten.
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

// ── Event-Handler ───────────────────────────────────────────────────────────
async function onNewEntry(rec) {
  log(`[event] neuer Eintrag ${rec.id}`)
  const st = stateOf(rec)
  // Cache VOR dem Geocoding setzen: das von moveObject ausgelöste Update-Event
  // soll nicht erneut als "Adresse geändert" gewertet werden (Doppel-Geocoding).
  addrCache.set(rec.id, addrKey(rec))
  if (st.strasse && st.hausnummer) await setCoords(rec.id, st.strasse, st.hausnummer)
  await ensureAppearance(rec)
  // SOFORT, nicht erst bei der Freigabe: die Orga-Sicht lebt davon, die noch
  // NICHT freigegebenen Stände zu sehen.
  if (await ensureOrgaAce(rec.id)) log(`[orga] ${rec.id} für die Orga-Gruppe sichtbar`)
  await ensureExpiry(rec)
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
  // ZUERST: abgelehnt heisst weg. Alles Weitere an einem Stand, der gleich
  // gelöscht wird, wäre vergeudet — und ein Geocoding-Aufruf dafür kostet
  // Google-Kontingent.
  if (stateOf(rec).abgelehnt === true) { await ablehnen(rec); return }
  // Symbol/Angebot können sich beim Bearbeiten ändern → Darstellung nachziehen.
  await ensureAppearance(rec)
  // Deckt den Fall ab, dass jemand den Termin verschiebt: beim nächsten
  // Anfassen eines Standes zieht das Datum mit. `ensureExpiry` schreibt nur bei
  // Abweichung, löst hier also keine Schleife aus.
  await ensureExpiry(rec)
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
  let nachgetragen = 0, verfallNachgetragen = 0
  for (const rec of all) {
    try {
      addrCache.set(rec.id, addrKey(rec))
      const st = stateOf(rec)
      if (!hasCoords(rec) && st.strasse && st.hausnummer) await setCoords(rec.id, st.strasse, st.hausnummer)
      await ensureAppearance(rec)     // holt Bestandsdaten nach
      // Deckt den Bestand ab: Stände, die vor der Orga-Gruppe angelegt wurden,
      // und die Zeit, in der der Agent nicht lief.
      if (await ensureOrgaAce(rec.id)) nachgetragen++
      if (await ensureExpiry(rec)) verfallNachgetragen++
      if (st.verifiziert) await onVerified(rec, { withMail: false })
    } catch (e) { log(`[sweep] ${rec.id} Fehler: ${e?.message || e}`) }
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

  verfallIso = await bestimmeVerfall()
  if (verfallIso) {
    log(`[cfg] Verfallsdatum der Stände: ${verfallIso} (aus config.js: event_datum + event_aufraeumen_tage)`)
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

  orgaGruppeId = await findeOrgaGruppe()
  log(`[cfg] Orga-Gruppe: ${cfg.orgaGruppe
    ? (orgaGruppeId ? `"${cfg.orgaGruppe}" (${orgaGruppeId})` : `"${cfg.orgaGruppe}" — NICHT GEFUNDEN`)
    : 'keine (ORGA_GRUPPE leer) — orga.html bleibt leer'}`)
  await veroeffentlicheOrgaGruppe(orgaGruppeId)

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
