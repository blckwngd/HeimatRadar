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
// Jeder Abzug bekommt einen neuen Zeitstempel im Dateinamen; frühere Abzüge
// werden entfernt. So spielt eine bestehende Installation beim nächsten Start
// genau den neuen Abzug ein, eine frische nur diesen einen.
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
  app.importCollections(collections, false)
}, (app) => {
  // kein automatisches Down — ein Schema-Drop wäre destruktiv.
})
`

// Frühere Abzüge raus: nur der jüngste soll laufen.
const alte = readdirSync(MIGRATIONS).filter(f => /^\d+_ajna_schema\.js$/.test(f))
for (const f of alte) unlinkSync(join(MIGRATIONS, f))
const file = join(MIGRATIONS, `${ts}_ajna_schema.js`)
writeFileSync(file, out)
console.log(`\x1b[32m✓ ${namen.length} Collections abgezogen → pocketbase/pb_migrations/${ts}_ajna_schema.js\x1b[0m`)
if (alte.length) console.log(`  entfernt: ${alte.join(', ')}`)
console.log(`  ${namen.join(', ')}`)
