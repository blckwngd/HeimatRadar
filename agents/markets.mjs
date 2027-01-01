// markets.mjs — mehrere Flohmärkte auf EINER Instanz: Eingaben prüfen,
// Konfiguration ableiten, Verfallsdatum rechnen. Reine Funktionen ohne
// PocketBase, damit sie sich testen lassen (tools/markets.test.mjs).
//
// WAS EIN FLOHMARKT IST: ein `settings`-Datensatz `heimatradar.market.<slug>`
// (öffentlich lesbar, nur der Agent kann ihn schreiben), eine Ajna-Gruppe für
// seine Organisation und ein Ordner `pb_public/<slug>/` mit erzeugten Seiten.
// An der Wurzel der Website liegen nur Startseite, Login und Assistent.
//
// PERSÖNLICHES GEHÖRT NICHT IN DIESEN DATENSATZ. Er ist für jeden lesbar; an
// wen Benachrichtigungen gehen, ergibt sich deshalb aus der Gruppe.

import '../pocketbase/pb_public/inc/heimatradar/signup.js'   // legt HR_SIGNUP an, dieselbe Regel wie auf den Seiten

export const MARKET_KEY_PREFIX = 'heimatradar.market.'

/** Ordner und Seitennamen, die ein Slug nicht verdecken darf. */
export const RESERVED_SLUGS = new Set(['inc', 'lang', 'api', 'static', 'assets', 'admin', 'www',
  'index', 'karte', 'registrierung', 'registriert', 'login', 'druck', 'konto', 'orga', 'freigabe',
  'flohmaerkte', 'einstellungen', 'start', 'root', 'de', 'en', 'tr', 'pl', 'uk'])

/** „Bad Hönningen" → „bad-hoenningen" */
export function slugify(text) {
  return String(text || '').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
}

export function slugProblem(slug) {
  if (!/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])$/.test(String(slug || ''))) return 'format'
  if (RESERVED_SLUGS.has(slug)) return 'reserved'
  return null
}

/** Deutsches oder ISO-Datum → Date (lokale Mitternacht). null bei Unsinn. */
export function parseDate(text) {
  const s = String(text || '').trim()
  let y, m, d
  let hit = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/)
  if (hit) [, d, m, y] = hit
  else if ((hit = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) [, y, m, d] = hit
  else return null
  const date = new Date(Number(y), Number(m) - 1, Number(d))
  // 31.02. rollt sonst still in den März.
  return date.getMonth() === Number(m) - 1 && date.getDate() === Number(d) ? date : null
}

const germanDate = (d) => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`

/** Ende des n-ten Tages nach der Veranstaltung. null, wenn abgeschaltet oder unlesbar. */
export function expiryOf(eventDate, days) {
  const n = Number(days), date = parseDate(eventDate)
  if (!Number.isFinite(n) || n <= 0 || !date) return null
  date.setDate(date.getDate() + n + 1)
  return date
}

/**
 * Eigene Domain eines Flohmarkts: „https://Flohmarkt.Bendorf.de/" →
 * „flohmarkt.bendorf.de", leer bleibt leer, null bei Unsinn. Der Name wird zum
 * Ordnernamen unter pocketbase/domains/, deshalb die enge Prüfung.
 */
export function normalizeDomain(input) {
  const s = String(input ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/$/, '')
  if (!s) return ''
  if (/[\s/\\:@?#%]/.test(s)) return null
  let host
  try { host = new URL('https://' + s).hostname } catch { return null }   // macht aus Umlauten Punycode
  return host.length <= 200 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)$/.test(host) ? host : null
}

const EMAIL = /^[^\s@<>"'(),;:\\]+@[^\s@<>"'(),;:\\]+\.[A-Za-z0-9-]{2,}$/
export const isEmail = (s) => typeof s === 'string' && s.length <= 100 && EMAIL.test(s)

/**
 * Text aus einem Formular. Spitze Klammern und Anführungszeichen sind
 * VERBOTEN, nicht maskiert: Die Werte landen in erzeugten Seiten und über
 * i18n.js in innerHTML, und alle Flohmärkte teilen sich eine Herkunft — ein
 * eingeschleustes Script könnte Anmeldungen der anderen Orte mitlesen.
 * Geschweifte Klammern sind die Platzhalter-Schreibweise der Sprachdateien.
 */
function text(value, max) {
  const s = String(value ?? '').replace(/\s+/g, ' ').trim()
  return s.length > max || /[<>"`{}\\\u0000-\u001f]/.test(s) ? null : s
}

/**
 * Angaben aus dem Assistenten prüfen.
 * @param before  bisheriger Datensatz. Ein schon vergangener Anmeldeschluss darf stehen
 *                bleiben, solange auch der Termin bleibt. Wer den Termin aufs nächste Jahr
 *                setzt, muss ihn ändern: Sonst wäre die Anmeldung von Anfang an zu.
 * @returns {{ok: boolean, value: object, errors: Object<string,string>}}
 *          errors: Feld → Code (missing | invalid | past | after_event)
 */
export function validateMarket(data, now = new Date(), before = null) {
  const d = data && typeof data === 'object' ? data : {}
  const errors = {}, value = {}
  const take = (field, max, required) => {
    const s = text(d[field], max)
    if (s === null) errors[field] = 'invalid'
    else if (!s && required) errors[field] = 'missing'
    else value[field] = s
  }
  take('name', 60, true)
  take('city', 60, true)
  take('country', 40, false)
  if (value.country === '') value.country = 'Deutschland'
  take('area', 60, false)
  if (value.area === '') value.area = value.city
  take('controller', 160, true)

  value.zip = String(d.zip ?? '').trim()
  if (!value.zip) errors.zip = 'missing'
  else if (!/^[A-Za-z0-9 -]{3,10}$/.test(value.zip)) errors.zip = 'invalid'

  const date = parseDate(d.date)
  if (!d.date) errors.date = 'missing'
  else if (!date) errors.date = 'invalid'
  else if (date.getTime() + 86400000 <= now.getTime()) errors.date = 'past'
  else value.date = germanDate(date)

  const last = parseDate(d.signup_until)
  if (!String(d.signup_until ?? '').trim()) value.signup_until = ''
  else if (!last) errors.signup_until = 'invalid'
  else if (date && last > date) errors.signup_until = 'after_event'
  else {
    value.signup_until = germanDate(last)
    const kept = before && before.date === value.date && before.signup_until === value.signup_until
    if (!kept && HR_SIGNUP.isoDay(value.signup_until) < HR_SIGNUP.dayOf(now)) errors.signup_until = 'past'
  }

  const time = /^([01]?\d|2[0-3]):([0-5]\d)$/
  for (const f of ['time_from', 'time_to']) {
    const s = String(d[f] ?? '').trim()
    if (!s) errors[f] = 'missing'
    else if (!time.test(s)) errors[f] = 'invalid'
    else value[f] = s.padStart(5, '0')
  }
  if (value.time_from && value.time_to && value.time_from >= value.time_to) errors.time_to = 'invalid'

  value.contact_email = String(d.contact_email ?? '').trim()
  if (!value.contact_email) errors.contact_email = 'missing'
  else if (!isEmail(value.contact_email)) errors.contact_email = 'invalid'
  value.contact_phone = String(d.contact_phone ?? '').trim()
  if (!value.contact_phone) errors.contact_phone = 'missing'
  else if (!/^\+?[0-9 ()/-]{3,30}$/.test(value.contact_phone)) errors.contact_phone = 'invalid'

  const domain = normalizeDomain(d.domain)
  if (domain === null) errors.domain = 'invalid'
  else value.domain = domain

  return { ok: Object.keys(errors).length === 0, value, errors }
}

/**
 * Angaben für das Impressum. Pflicht ist, was § 5 DDG von jedem verlangt; der Rest
 * hängt davon ab, wer die Installation betreibt.
 */
export function validateImprint(data) {
  const d = data && typeof data === 'object' ? data : {}
  const errors = {}, value = {}
  for (const [field, max, required] of [['name', 100, true], ['address', 160, true], ['represented_by', 160, false],
    ['register', 160, false], ['responsible', 200, false]]) {
    const s = text(d[field], max)
    if (s === null) errors[field] = 'invalid'
    else if (!s && required) errors[field] = 'missing'
    else value[field] = s
  }
  value.email = String(d.email ?? '').trim()
  if (!value.email) errors.email = 'missing'
  else if (!isEmail(value.email)) errors.email = 'invalid'
  value.phone = String(d.phone ?? '').trim()
  if (value.phone && !/^\+?[0-9 ()/-]{3,30}$/.test(value.phone)) errors.phone = 'invalid'
  return { ok: Object.keys(errors).length === 0, value, errors }
}

/** „09:00", „16:30" → „9-16:30 Uhr". */
export function timeText(from, to) {
  const short = (s) => { const [h, m] = s.split(':'); return Number(h) + (m === '00' ? '' : ':' + m) }
  return `${short(from)}-${short(to)} Uhr`
}

/**
 * Website-Konfiguration eines Flohmarkts: technische Vorgaben der Installation
 * plus alles Örtliche. Ohne gefundenen Ort zeigt die Karte ganz Deutschland.
 * `home` ist die Adresse der Installation, `url` die eigene Domain des
 * Flohmarkts, sobald sie erreichbar ist.
 */
export function siteConfig(defaults, market, { home = '', url = '' } = {}) {
  return {
    ...defaults,
    initial_coords: market.coords || [51.16, 10.45],
    initial_zoom: market.coords ? defaults.initial_zoom : 6,
    event_plz: market.zip, event_ort: market.city, event_land: market.country,
    event_datum: market.date,
    event_zeit: timeText(market.time_from, market.time_to),
    event_gebiet: market.area,
    kontakt_mail: market.contact_email,
    kontakt_telefon: market.contact_phone,
    kontakt_verantwortlich: market.controller,
    market: market.slug,
    market_name: market.name,
    home_url: home,
    market_url: url,
    orga_gruppe: market.group,
  }
}
