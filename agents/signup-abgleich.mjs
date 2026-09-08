// agents/signup-abgleich.mjs — Anmelde-Schalter von HeimatRadar und Ajna abgleichen.
//
// Über die Anmeldung ohne Login entscheiden ZWEI Stellen:
//
//   • HeimatRadar, pb_hooks/config.js: `allowAnonymousEntries`, `require_email`
//     — bestimmen, was das FORMULAR anbietet (Feld Pflicht oder optional).
//   • Ajna, Collection `settings`: `signup.guests`, `signup.require_email`
//     — bestimmen, was der SERVER annimmt. Vorgabe beider: true.
//
// Ist HeimatRadar großzügiger als die Instanz, weist der Server ab (403 mit
// Code) — das Formular zeigt dann eine Meldung, aber die Person hat umsonst
// ausgefüllt. Umgekehrt (HeimatRadar strenger) ist unkritisch. Die Einstellung
// gehört der INSTANZ (sie gilt für alle Anwendungen darauf); HeimatRadar setzt
// sie deshalb nicht still, sondern meldet die Abweichung: der Agent beim
// Start, `npm run setup` in Schritt 2 — dort mit Angebot, sie zu setzen.
//
// Gemeinsam für Agent und Setup, ohne weitere Abhängigkeiten (fetch reicht).

export const AJNA_VORGABEN = Object.freeze({ 'signup.guests': true, 'signup.require_email': true })

/**
 * Wert eines settings-Datensatzes lesen — wie Ajnas gastkonten.js: Das
 * JSON-Feld liefert ein Primitiv oder (über die REST-API) auch mal Text.
 * Leer oder unlesbar → Vorgabe.
 */
export function einstellungsWert(roh, vorgabe) {
  if (typeof roh === 'boolean' || typeof roh === 'number') return roh
  if (roh === null || roh === undefined || roh === '') return vorgabe
  if (typeof roh === 'string') {
    try { const v = JSON.parse(roh); return (v === null || v === undefined) ? vorgabe : v }
    catch { return vorgabe }
  }
  return vorgabe
}

/** `allowAnonymousEntries` und `require_email` aus dem Text von config.js (ohne sie auszuführen). */
export function leseHeimatRadarSchalter(text) {
  const aus = {}
  for (const key of ['allowAnonymousEntries', 'require_email']) {
    const m = String(text).match(new RegExp(`^\\s*${key}\\s*:\\s*(true|false)\\b`, 'm'))
    if (m) aus[key] = m[1] === 'true'
  }
  return aus
}

/** signup.* aus Ajnas settings-Collection (Superuser-Token). Nicht gesetzt → Vorgabe. */
export async function leseSignupEinstellungen(pbUrl, token, fetchImpl = fetch) {
  const filter = Object.keys(AJNA_VORGABEN).map(k => `key = "${k}"`).join(' || ')
  const url = `${pbUrl.replace(/\/$/, '')}/api/collections/settings/records?perPage=50&filter=${encodeURIComponent(filter)}`
  const r = await fetchImpl(url, { headers: { Authorization: token } })
  if (!r.ok) throw new Error(`settings nicht lesbar (HTTP ${r.status})`)
  const j = await r.json()
  const aus = { ...AJNA_VORGABEN, gesetzt: [] }
  for (const rec of j.items || []) {
    if (!(rec.key in AJNA_VORGABEN)) continue
    aus[rec.key] = einstellungsWert(rec.value, AJNA_VORGABEN[rec.key])
    aus.gesetzt.push(rec.key)
  }
  return aus
}

/**
 * Einen settings-Schlüssel setzen (Superuser-Token): vorhandenen Datensatz
 * ändern, sonst anlegen. Nur auf ausdrückliche Entscheidung der Betreiber:in
 * aufrufen — siehe Kopfkommentar.
 */
export async function setzeEinstellung(pbUrl, token, key, value, note = 'gesetzt von HeimatRadar (npm run setup)', fetchImpl = fetch) {
  const base = `${pbUrl.replace(/\/$/, '')}/api/collections/settings/records`
  const headers = { Authorization: token, 'content-type': 'application/json' }
  try {
    const such = await fetchImpl(`${base}?perPage=1&filter=${encodeURIComponent(`key = "${key}"`)}`, { headers })
    const treffer = such.ok ? (await such.json()).items?.[0] : null
    const r = treffer
      ? await fetchImpl(`${base}/${treffer.id}`, { method: 'PATCH', headers, body: JSON.stringify({ value }) })
      : await fetchImpl(base, { method: 'POST', headers, body: JSON.stringify({ key, value, note }) })
    if (r.ok) return { ok: true }
    let msg = `HTTP ${r.status}`
    try { msg = (await r.json()).message || msg } catch { /* kein JSON */ }
    return { ok: false, why: msg }
  } catch (err) {
    return { ok: false, why: err?.message || String(err) }
  }
}

/**
 * Abgleich. `config` = Schalter aus config.js (fehlend = Vorgabe true),
 * `ajna` = Ergebnis von leseSignupEinstellungen().
 *
 * Liefert warnungen (HeimatRadar großzügiger als Ajna → Server lehnt ab),
 * hinweise (HeimatRadar strenger → in Ordnung), korrekturen ([key, soll] je
 * Warnung, für das Setup-Angebot) und eine Zusammenfassung für das Log.
 */
export function signupAbgleich(config = {}, ajna = {}) {
  const hr = { gaeste: config.allowAnonymousEntries !== false, email: config.require_email !== false }
  const aj = { gaeste: ajna['signup.guests'] !== false, email: ajna['signup.require_email'] !== false }
  const warnungen = [], hinweise = [], korrekturen = []

  if (hr.gaeste && !aj.gaeste) {
    warnungen.push('config.js hat allowAnonymousEntries=true, die Ajna-Instanz aber signup.guests=false: '
      + 'Das Formular ist offen, der Server lehnt jede Anmeldung ohne Login ab (403 guest_signup_disabled). '
      + 'Entweder auf der Instanz signup.guests=true setzen oder in config.js allowAnonymousEntries=false.')
    korrekturen.push(['signup.guests', true])
  }
  if (!hr.email && aj.email) {
    warnungen.push('config.js hat require_email=false, die Ajna-Instanz aber signup.require_email=true (Vorgabe): '
      + 'Das Formular lässt die Adresse weg, der Server weist Gäste ohne Adresse ab (403 guest_email_required). '
      + 'Entweder auf der Instanz signup.require_email=false setzen (settings-Datensatz: key, value) oder in config.js require_email=true.')
    korrekturen.push(['signup.require_email', false])
  }
  if (!hr.gaeste && aj.gaeste) {
    hinweise.push('Anmeldung ohne Login ist in config.js aus; Ajna würde sie annehmen (signup.guests=true). HeimatRadar ist hier strenger — in Ordnung.')
  }
  if (hr.email && !aj.email) {
    hinweise.push('E-Mail ist in config.js Pflicht; Ajna nähme Gäste auch ohne Adresse an (signup.require_email=false). HeimatRadar ist hier strenger — in Ordnung.')
  }

  const wirksam = {
    gaeste: hr.gaeste && aj.gaeste,
    email: hr.email || aj.email,
  }
  const zusammenfassung = `Anmeldung ohne Login: ${wirksam.gaeste ? 'an' : 'AUS'} · E-Mail: ${wirksam.email ? 'Pflicht' : 'optional'}`
    + ` (config.js: allowAnonymousEntries=${hr.gaeste}, require_email=${hr.email}; Ajna: signup.guests=${aj.gaeste}, signup.require_email=${aj.email})`

  return { warnungen, hinweise, korrekturen, zusammenfassung, wirksam, hr, ajna: aj }
}
