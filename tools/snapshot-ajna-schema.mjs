#!/usr/bin/env node
// snapshot-ajna-schema.mjs — Ajnas Schema als EINE Migration abziehen.
//
// WARUM ES DAS GIBT
// Für den Eigenbetrieb (eigene PocketBase statt einer fremden Ajna-Instanz)
// braucht HeimatRadar Ajnas Schema. Ajnas Migrationskette ist aber nicht aus
// dem Leeren abspielbar — sie beginnt mit „updated_objects" und setzt eine
// bestehende Collection voraus (Stand September 2026: „failed to apply
// 1773779228_updated_objects.js: no rows"). Deshalb ein ABZUG des fertigen
// Schemas von einer laufenden Ajna-Instanz, als importCollections-Migration.
//
// Idempotent (deleteMissing = false): eine frische Instanz bekommt alles,
// eine bestehende die fehlenden Collections und Felder — Datensätze bleiben.
// Jeder Abzug bekommt einen neuen Dateinamen; frühere Abzüge werden entfernt. So spielt eine bestehende Installation beim nächsten Start
// genau den neuen Abzug ein, eine frische nur diesen einen.
//
// REIHENFOLGE: PocketBase spielt Migrationen nach Dateinamen ab. Der Abzug muss
// NACH der Legacy-Vorarbeit (1788850000) und VOR HeimatRadars eigenen
// Migrationen (ab 1788900000) laufen, denn die brauchen das Schema. Deshalb die
// feste Vorsilbe; der Zeitstempel dahinter macht den Namen nur neu.
//
// WAS NICHT MITKOMMT: Instanz-Einstellungen (Ratenbegrenzung, SMTP, appURL) —
// die sind kein Schema. Ajna setzt sie in eigenen Migrationen; im Eigenbetrieb
// stellt man sie in der Verwaltung ein.
//
// Quelle ist eine LAUFENDE Instanz mit Superuser-Zugang — dieselben Werte, die
// der Agent benutzt (agents/.env: HR_PB_URL, HR_SU_EMAIL, HR_SU_PASSWORD), oder
// die Umgebung. Die Hooks dazu holt tools/sync-ajna-lib.mjs aus dem Ajna-Repo.
//
// Aufruf:
//   node tools/snapshot-ajna-schema.mjs
//   HR_PB_URL=http://127.0.0.1:8090 HR_SU_EMAIL=… HR_SU_PASSWORD=… node tools/snapshot-ajna-schema.mjs

import { readFileSync, writeFileSync, existsSync, readdirSync, unlinkSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const MIGRATIONS = join(ROOT, 'pocketbase', 'pb_migrations')
const AJNA = resolve(ROOT, process.env.AJNA_SRC || '../Ajna')
const ORDER_PREFIX = '1788880000'   // siehe REIHENFOLGE oben
const die = (msg) => { console.error(`\x1b[31m✗ ${msg}\x1b[0m`); process.exit(1) }

// ─── Zugang wie der Agent: Umgebung schlägt agents/.env ─────────────────────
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
const email = process.env.HR_SU_EMAIL, pass = process.env.HR_SU_PASSWORD
if (!email || !pass) die('HR_SU_EMAIL / HR_SU_PASSWORD fehlen (agents/.env oder Umgebung).')

function ajnaCommit() {
  try { return execFileSync('git', ['-C', AJNA, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim() }
  catch { return 'unbekannt' }
}

async function api(path, opts = {}) {
  const r = await fetch(url + path, { ...opts, signal: AbortSignal.timeout(15000) })
  const body = await r.json().catch(() => null)
  if (!r.ok) die(`${path} → HTTP ${r.status}: ${body?.message || ''}`)
  return body
}

// ─── Abzug ──────────────────────────────────────────────────────────────────
const auth = await api('/api/collections/_superusers/auth-with-password', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ identity: email, password: pass }),
})
const headers = { Authorization: auth.token }
const list = await api('/api/collections?perPage=500', { headers })
// Systemcollections (_superusers, _authOrigins, …) legt PocketBase selbst an.
const collections = (list.items || []).filter(c => !c.system)
if (!collections.some(c => c.name === 'objects')) die(`${url} hat keine objects-Collection — keine Ajna-Instanz?`)

// EINEN ABZUG MIT KAPUTTER REGEL NICHT EINFRIEREN.
//
// In einer API-Regel heisst ein nacktes `=` auf einer `@collection.…`-Referenz
// „ALLE Zeilen der Tabelle erfüllen das", nicht „es gibt eine passende Zeile".
// Nur `?=`/`?~` meinen „mindestens eine". Eine so geschriebene Regel trifft
// genau so lange, wie die Tabelle leer ist.
//
// Das ist uns passiert: Ein Abzug vom Oktober 2026 trug `objects.updateRule`
// in der `=`-Fassung, und damit konnte in HeimatRadar niemand einen fremden
// Stand bearbeiten — die Organisation bekam 404, obwohl ihre Rechte stimmten.
// Ein Abzug friert den Zustand einer laufenden Instanz ein; wenn der kaputt
// ist, wandert der Fehler in jede neue Installation. Also hier anhalten und
// die Instanz reparieren (Ajna-Migration 1792600000), nicht abziehen.
const verdaechtig = []
for (const c of collections) {
  for (const k of ['listRule', 'viewRule', 'createRule', 'updateRule', 'deleteRule']) {
    const v = c[k]
    if (typeof v !== 'string' || !v.includes('@collection.')) continue
    // `?=` ist richtig; ein `=` direkt hinter einem `@collection.…`-Feld nicht.
    if (/@collection\.[A-Za-z0-9_.]+\s=\s/.test(v)) verdaechtig.push(`${c.name}.${k}`)
  }
}
if (verdaechtig.length) {
  die(`Die Instanz hat ${verdaechtig.length} Regel(n) mit ALL-Match (= statt ?=):\n`
    + verdaechtig.map(v => `    ${v}`).join('\n')
    + `\n  Diese Regeln treffen nur bei leerer Tabelle. Erst in Ajna beheben`
    + `\n  (pb_migrations/1792600000_update_rule_any_match.js), dann abziehen.`)
}

const namen = collections.map(c => c.name).sort()

const ts = Math.floor(Date.now() / 1000)
const datum = new Date().toISOString().slice(0, 10)
const out = `/// <reference path="../pb_data/types.d.ts" />
//
// ERZEUGT von tools/snapshot-ajna-schema.mjs — NICHT von Hand ändern.
// Quelle: Ajna-Instanz ${url}, Abzug vom ${datum}, Ajna-Repo @ ${ajnaCommit()}
//
// Ajnas Schema in einem Schritt, für den Eigenbetrieb von HeimatRadar. Macht
// eine FRISCHE Instanz aus dem Leeren lauffähig; auf einer bestehenden ergänzt
// es fehlende Collections und Felder (importCollections mit
// deleteMissing = false — Datensätze bleiben unberührt).
//
// Collections: ${namen.join(', ')}
//
// Neu abziehen, wenn Ajna sein Schema ändert: node tools/snapshot-ajna-schema.mjs

migrate((app) => {
  const collections = ${JSON.stringify(collections, null, 2).replace(/\n/g, '\n  ')}

  // BESTEHENDE INSTALLATION: Indizes vorhandener Collections BEHALTEN und nur
  // ergänzen. PocketBase weigert sich, einen vorhandenen Unique-Index auf einem
  // Systemfeld zu entfernen — Datenbanken der HeimatRadar-Vorgängerversion
  // tragen z. B. einen auf \`users.id\`. Ein Abzug, der die Liste ersetzt, ließe
  // die Migration scheitern, und PocketBase startete nicht mehr (gemessen).
  // Gleicher Name → neue Definition gewinnt; alles andere bleibt stehen.
  const indexName = (sql) => (String(sql).match(/INDEX\\s+\`?([^\`\\s]+)\`?/i) || [])[1] || String(sql)
  for (let k = 0; k < collections.length; k++) {
    const c = collections[k]
    let vorhanden = null
    try { vorhanden = app.findCollectionByNameOrId(c.id) } catch (err) {
      try { vorhanden = app.findCollectionByNameOrId(c.name) } catch (e2) { vorhanden = null }
    }
    if (!vorhanden) continue
    const neu = c.indexes || []
    const neuNamen = {}
    for (let i = 0; i < neu.length; i++) neuNamen[indexName(neu[i])] = true
    const behalten = []
    const alt = vorhanden.indexes || []
    for (let i = 0; i < alt.length; i++) if (!neuNamen[indexName(alt[i])]) behalten.push(alt[i])
    c.indexes = behalten.concat(neu)
  }

  app.importCollections(collections, false)
}, (app) => {
  // kein automatisches Down — ein Schema-Drop wäre destruktiv.
})
`

// Frühere Abzüge raus: nur der jüngste soll laufen.
const alte = readdirSync(MIGRATIONS).filter(f => /^\d+(_\d+)?_ajna_schema\.js$/.test(f))
for (const f of alte) unlinkSync(join(MIGRATIONS, f))
const name = `${ORDER_PREFIX}_${ts}_ajna_schema.js`
const file = join(MIGRATIONS, name)
writeFileSync(file, out)
console.log(`\x1b[32m✓ ${namen.length} Collections abgezogen → pocketbase/pb_migrations/${name}\x1b[0m`)
if (alte.length) console.log(`  entfernt: ${alte.join(', ')}`)
console.log(`  ${namen.join(', ')}`)
