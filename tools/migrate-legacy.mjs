#!/usr/bin/env node
// migrate-legacy.mjs — Stände der Vorgängerversion (bis Juni 2026) übernehmen.
//
// WAS DIE ALTE VERSION HATTE: eine Collection `dorfflohmarkt` (ein Datensatz je
// Stand samt Kontaktdaten, Token und `verifiziert`), die Sicht `staende` für
// die Karte und je Stand ein Konto in `users`, dessen Passwort das Token war
// (Bearbeiten-Link `login?email=…&key=…`).
//
// WAS DARAUS WIRD: je Stand ein Ajna-Objekt (`objects`, type
// hofflohmarkt-stand) mit dem alten Konto als Besitzer:in; Kontaktdaten
// wandern ans Konto (telefon, app_data.heimatradar); freigegebene Stände
// bekommen die everyone:view-Berechtigung und sind sofort auf der Karte.
// Koordinaten kommen aus dem alten GeoJSON, nichts wird neu geocodiert.
//
// SO WENIG RECHTE WIE MÖGLICH: Das Objekt legt das ALTE KONTO SELBST an — der
// Login mit dem Token aus dem Datensatz klappt genau dann, wenn die Person ihr
// Passwort nie geändert hat (der Normalfall; das Token war ihr Bearbeiten-
// Link). So setzt Ajnas Owner-Hook den richtigen Besitzer, ohne dass hier
// jemand an Passwörtern dreht. Klappt der Login nicht, wird der Stand als
// „manuell" gemeldet und übersprungen — niemand verliert seinen Zugang.
//
// IDEMPOTENT: Übernommene Stände tragen `state.legacy_id`; ein zweiter Lauf
// überspringt sie. Vorgabe ist ein PROBELAUF; erst `--apply` schreibt.
//
// Vorher: PocketBase mit der neuen Version starten (Migrationen laufen),
// Superuser-Zugang wie der Agent (agents/.env: HR_PB_URL, HR_SU_EMAIL,
// HR_SU_PASSWORD) oder über die Umgebung.
//
//   node tools/migrate-legacy.mjs            # Probelauf
//   node tools/migrate-legacy.mjs --apply    # übernehmen
//
// Danach: Karte prüfen; wenn alles da ist, dürfen `dorfflohmarkt` und
// `staende` in der Verwaltung gelöscht werden — dieses Skript rührt sie nicht an.

import { readFileSync, existsSync } from 'node:fs'
import { dirname, resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const APPLY = process.argv.includes('--apply')
const die = (msg) => { console.error(`\x1b[31m✗ ${msg}\x1b[0m`); process.exit(1) }

function loadDotenv() {
  const p = join(ROOT, 'agents', '.env')
  if (!existsSync(p)) return
  for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.replace(/^\s*#.*$/, '').trim().match(/^([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/i)
    if (!m) continue
    let v = m[2].trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    if (process.env[m[1]] === undefined) process.env[m[1]] = v
  }
}
loadDotenv()
const url = (process.env.HR_PB_URL || 'http://127.0.0.1:8090').replace(/\/$/, '')
const suEmail = process.env.HR_SU_EMAIL, suPass = process.env.HR_SU_PASSWORD
if (!suEmail || !suPass) die('HR_SU_EMAIL / HR_SU_PASSWORD fehlen (agents/.env oder Umgebung).')

async function api(path, { method = 'GET', token, body } = {}) {
  const r = await fetch(url + path, {
    method, signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await r.json().catch(() => null)
  return { status: r.status, data }
}
const su = await api('/api/collections/_superusers/auth-with-password', {
  method: 'POST', body: { identity: suEmail, password: suPass },
})
if (!su.data?.token) die(`Superuser-Login an ${url} fehlgeschlagen (${su.status}).`)
const SU = su.data.token

async function alle(collection, token, filter = '') {
  const out = []
  for (let page = 1; ; page++) {
    const q = `?perPage=200&page=${page}${filter ? '&filter=' + encodeURIComponent(filter) : ''}`
    const r = await api(`/api/collections/${collection}/records${q}`, { token })
    if (r.status !== 200) die(`${collection} lesen: HTTP ${r.status} ${JSON.stringify(r.data?.message || '')}`)
    out.push(...(r.data.items || []))
    if (page >= (r.data.totalPages || 1)) break
  }
  return out
}

// ─── Alt-Bestand ────────────────────────────────────────────────────────────
const alt = await api('/api/collections/dorfflohmarkt', { token: SU })
if (alt.status === 404) { console.log('Keine Collection `dorfflohmarkt` — nichts zu übernehmen.'); process.exit(0) }
const staende = await alle('dorfflohmarkt', SU)
const objekte = await alle('objects', SU, 'type = "hofflohmarkt-stand"')
const schonDa = new Set(objekte.map(o => o.state && o.state.legacy_id).filter(Boolean))
console.log(`${APPLY ? 'ÜBERNAHME' : 'PROBELAUF'} — ${staende.length} alte Stände, davon ${schonDa.size} bereits übernommen${APPLY ? '' : ' (--apply zum Schreiben)'}\n`)

const koord = (g) => {
  const c = g && g.coordinates
  if (!Array.isArray(c) || c.length < 2) return null
  const lon = Number(c[0]), lat = Number(c[1])
  return (Number.isFinite(lat) && Number.isFinite(lon)) ? { lat, lon } : null
}
const zeile = (s, ergebnis) => console.log(`  ${ergebnis.padEnd(10)} ${s.strasse} ${s.hausnummer}  (${s.email || 'ohne E-Mail'})`)

let ok = 0, manuell = 0, uebersprungen = 0, fehler = 0
for (const s of staende) {
  if (schonDa.has(s.id)) { uebersprungen++; zeile(s, 'schon da'); continue }

  // Konto der Person: Login mit dem alten Token (= Passwort des Kontos).
  let konto = null, tok = null
  if (s.owner) konto = (await api(`/api/collections/users/records/${s.owner}`, { token: SU })).data
  if (!konto || !konto.id) { manuell++; zeile(s, 'manuell'); console.log('             kein Konto zum Stand — bitte von Hand anlegen'); continue }
  if (konto.email && s.token) {
    const l = await api('/api/collections/users/auth-with-password', { method: 'POST', body: { identity: konto.email, password: s.token } })
    tok = l.data?.token || null
  }
  if (!tok) { manuell++; zeile(s, 'manuell'); console.log('             Login mit dem alten Token klappt nicht (Passwort geändert?) — Stand bitte über die Person neu anlegen lassen'); continue }

  const pos = koord(s.koordinaten)
  const objekt = {
    type: 'hofflohmarkt-stand',
    ...(pos || {}),
    state: {
      strasse: s.strasse, hausnummer: s.hausnummer, angebot: s.angebot || '',
      anzahl: Number(s.anzahl) || 1, icon: s.icon || 'store',
      verifiziert: !!s.verifiziert, source: 'heimatradar', legacy_id: s.id,
    },
  }
  if (!APPLY) { ok++; zeile(s, 'würde'); continue }

  try {
    // 1) Objekt als Besitzer:in — Ajnas Hook setzt owner aus dem Login.
    const o = await api('/api/collections/objects/records', { method: 'POST', token: tok, body: objekt })
    if (o.status !== 200) throw new Error(`Objekt: ${o.status} ${JSON.stringify(o.data?.data || o.data?.message)}`)
    // 2) Freigegeben → sofort öffentlich (Besitzer:in darf Berechtigungen anlegen).
    if (s.verifiziert) {
      const a = await api('/api/collections/object_permissions/records', { method: 'POST', token: tok, body: {
        object: o.data.id, subject_type: 'everyone', subject: '', rights: ['view'], interact_actions: [],
      } })
      if (a.status !== 200) throw new Error(`Berechtigung: ${a.status} ${JSON.stringify(a.data?.message)}`)
    }
    // 3) Kontaktdaten ans Konto (Superuser: telefon, app_data). Der Name der
    //    Person kommt aus dem Stand oder dem Konto — falls die Migration den
    //    Kontonamen wegen Doppelung ergänzt hat, steht hier das Original.
    const hr = (konto.app_data && konto.app_data.heimatradar) || {}
    const u = await api(`/api/collections/users/records/${konto.id}`, { method: 'PATCH', token: SU, body: {
      telefon: s.telefon || konto.telefon || '',
      app_data: { ...(konto.app_data || {}), heimatradar: {
        ...hr, name: s.name || hr.name || String(konto.name || '').replace(/ \(\d+\)$/, ''),
        kommentar: s.kommentar || hr.kommentar || '', erinnerung: !!s.rememberMe, angelegt_von_hr: true,
      } },
    } })
    if (u.status !== 200) throw new Error(`Konto: ${u.status} ${JSON.stringify(u.data?.data || u.data?.message)}`)
    ok++; zeile(s, 'übernommen')
  } catch (err) {
    fehler++; zeile(s, 'FEHLER'); console.log('             ' + (err?.message || err))
  }
}

console.log(`\n${APPLY ? 'übernommen' : 'würden übernommen'}: ${ok}, manuell: ${manuell}, schon da: ${uebersprungen}, Fehler: ${fehler}`)
if (!APPLY && ok) console.log('→ node tools/migrate-legacy.mjs --apply')
if (APPLY && ok) console.log('→ Karte prüfen. Der Agent ergänzt Darstellung und fehlende Koordinaten beim nächsten Start.')
process.exit(fehler ? 1 : 0)
