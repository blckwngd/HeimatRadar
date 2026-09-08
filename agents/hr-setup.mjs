#!/usr/bin/env node
//
// agents/hr-setup.mjs — Einrichtungsassistent für den HeimatRadar-Agenten.
//
// Der Agent braucht ein knappes Dutzend Werte, und drei davon sind
// erfahrungsgemäß die Stolpersteine:
//
//   • das Superuser-Passwort (steht nirgends, wird oft geändert),
//   • ADMIN_TOKEN, ohne das die Freigabe-Links aus der Mail nicht funktionieren,
//   • SMTP, das ohne Test erst beim ersten echten Eintrag auffällt.
//
// Deshalb fragt der Assistent nicht nur ab, sondern PRÜFT: PocketBase
// erreichbar, Superuser-Login gültig, Ajna-Schema vorhanden, Geocoding-Key
// funktioniert (mit echter Beispiel-Abfrage), SMTP nimmt eine Verbindung an.
// Was nicht geprüft werden kann, wird ausdrücklich als ungeprüft gemeldet.
//
// Bewusst OHNE Ajnas Wizard-Bibliothek: die berechnet ihre Pfade aus der
// eigenen Ordnerstruktur und hängt an Ajnas geschichteter `.env.<agent>`-
// Konvention. HeimatRadar hat eine einzige .env und soll eigenständig
// installierbar bleiben — eine Kopie wäre hier keine Ableitung mehr, sondern
// eine Abwandlung, und genau die driftet wieder weg.
//
// Aufruf:  npm run setup        (oder: node hr-setup.mjs)

import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import readline from 'node:readline/promises'
import { Writable } from 'node:stream'
import nodemailer from 'nodemailer'
import { leseHeimatRadarSchalter, leseSignupEinstellungen, setzeEinstellung, signupAbgleich } from './signup-abgleich.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ENV_PATH = resolve(__dirname, '.env')
const CONFIG_PATH = resolve(__dirname, '..', 'pocketbase', 'pb_hooks', 'config.js')

// ─── Darstellung ───────────────────────────────────────────────────────────
const USE_COLOR = !!process.stdout.isTTY && !process.env.NO_COLOR
const sgr = (n) => (USE_COLOR ? `\x1b[${n}m` : '')
const C = {
  reset: sgr(0), bold: sgr(1), dim: sgr(2),
  red: sgr(31), green: sgr(32), yellow: sgr(33), cyan: sgr(36),
}
const ok = (m) => console.log(`${C.green}✓${C.reset} ${m}`)
const warnLine = (m) => console.log(`${C.yellow}⚠${C.reset} ${m}`)
const failLine = (m) => console.log(`${C.red}✗${C.reset} ${m}`)
const infoLine = (m) => console.log(`${C.cyan}ℹ${C.reset} ${m}`)

function banner(title, subtitle = '') {
  console.log(`\n${C.cyan}${C.bold}══ ${title} ${'═'.repeat(Math.max(2, 56 - title.length))}${C.reset}`)
  if (subtitle) hint(subtitle)
  console.log('')
}
function header(title) {
  console.log(`\n${C.cyan}${C.bold}── ${title} ──${C.reset}`)
}
/** Gedimmte Erklärzeile, bricht auf Terminalbreite um. */
function hint(text) {
  const width = Math.max(40, Math.min(96, process.stdout.columns || 80)) - 4
  let line = ''
  const flush = () => { if (line) { console.log(`${C.dim}   ${line}${C.reset}`); line = '' } }
  for (const word of String(text).split(/\s+/)) {
    if (line && (line.length + 1 + word.length) > width) flush()
    line = line ? `${line} ${word}` : word
  }
  flush()
}

// ─── Eingabe ───────────────────────────────────────────────────────────────
const muted = new Writable({
  write(chunk, enc, cb) { if (!muted.hide) process.stdout.write(chunk, enc); cb() },
})
muted.hide = false
const rl = readline.createInterface({ input: process.stdin, output: muted, terminal: true })

async function ask(question, def = '') {
  const suffix = def ? ` ${C.dim}[${def}]${C.reset}` : ''
  const a = (await rl.question(`${C.bold}?${C.reset} ${question}${suffix}: `)).trim()
  return a || def
}
async function askHidden(question) {
  process.stdout.write(`${C.bold}?${C.reset} ${question}: `)
  muted.hide = true
  try { return (await rl.question('')).trim() } finally { muted.hide = false; process.stdout.write('\n') }
}
async function confirm(question, def = true) {
  const a = (await rl.question(`${C.bold}?${C.reset} ${question} ${C.dim}[${def ? 'J/n' : 'j/N'}]${C.reset} `)).trim().toLowerCase()
  if (!a) return def
  return ['j', 'ja', 'y', 'yes'].includes(a)
}

// ─── .env lesen/schreiben ──────────────────────────────────────────────────
export function readEnv(path = ENV_PATH) {
  const out = {}
  if (!existsSync(path)) return out
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const s = line.replace(/^\s*#.*$/, '').trim()
    if (!s) continue
    const m = s.match(/^([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/i)
    if (!m) continue
    let v = m[2].trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    out[m[1]] = v
  }
  return out
}

export const ENV_LAYOUT = [
  ['PocketBase / Superuser-Anbindung', ['HR_PB_URL', 'HR_SU_EMAIL', 'HR_SU_PASSWORD']],
  ['Geocoding (Google Maps Geocoding API)', ['GOOGLE_MAPS_API_KEY', 'EVENT_PLZ', 'EVENT_ORT', 'EVENT_LAND']],
  ['Admin-Benachrichtigung + Direktlinks', ['ADMIN_EMAIL', 'ADMIN_TOKEN', 'PUBLIC_BASE_URL']],
  ['SMTP (nodemailer) — ohne SMTP_HOST nur Dry-Run', ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM']],
]

/** Werte quoten, wenn sie Leerzeichen oder Sonderzeichen enthalten. */
const quote = (v) => (/^[A-Za-z0-9_.:\/@-]*$/.test(v) ? v : `"${String(v).replace(/"/g, '\\"')}"`)

export function writeEnv(path, values, previous) {
  const known = new Set(ENV_LAYOUT.flatMap(([, keys]) => keys))
  const lines = [
    '# HeimatRadar-Bridge — erzeugt von `npm run setup` (hr-setup.mjs).',
    '# Von Hand änderbar; der Assistent übernimmt beim nächsten Lauf die Werte',
    '# als Vorgabe. Diese Datei enthält Zugangsdaten und ist gitignored.',
  ]
  for (const [title, keys] of ENV_LAYOUT) {
    lines.push('', `# --- ${title} ---`)
    for (const k of keys) lines.push(`${k}=${quote(values[k] ?? '')}`)
  }
  // Alles, was der Assistent nicht kennt, bleibt erhalten — sonst verlöre ein
  // Update des Agenten still die von Hand ergänzten Einstellungen.
  const extra = Object.keys(previous).filter(k => !known.has(k))
  if (extra.length) {
    lines.push('', '# --- weitere Einstellungen (vom Assistenten unverändert übernommen) ---')
    for (const k of extra) lines.push(`${k}=${quote(previous[k])}`)
  }
  writeFileSync(path, lines.join('\n') + '\n')
  try { chmodSync(path, 0o600) } catch { /* Windows/FAT: nicht kritisch */ }
}

// ─── pb_hooks/config.js ────────────────────────────────────────────────────
/** Einzelnen String-Wert aus config.js lesen (ohne die Datei auszuführen). */
export function configValue(text, key) {
  const m = text.match(new RegExp(`^\\s*${key}\\s*:\\s*"([^"]*)"`, 'm'))
  return m ? m[1] : null
}

// ─── Prüfungen ─────────────────────────────────────────────────────────────
async function req(url, opts = {}, timeoutMs = 8000) {
  try {
    const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) })
    let body = null
    try { body = await r.json() } catch { /* kein JSON */ }
    return { status: r.status, body }
  } catch (err) {
    return { status: 0, error: err?.message || String(err) }
  }
}

async function probePocketBase(url) {
  const r = await req(`${url.replace(/\/$/, '')}/api/health`)
  return r.status === 200
}

async function loginSuperuser(url, identity, password) {
  const r = await req(`${url.replace(/\/$/, '')}/api/collections/_superusers/auth-with-password`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ identity, password }),
  })
  if (r.status === 200 && r.body?.token) return { ok: true, token: r.body.token }
  if (r.status === 0) return { ok: false, why: `nicht erreichbar (${r.error})` }
  return { ok: false, why: r.body?.message || `HTTP ${r.status}` }
}

/** Ist das Ajna-Schema da? Ohne `objects` läuft der Agent ins Leere. */
async function checkSchema(url, token) {
  const missing = []
  for (const c of ['objects', 'object_permissions', 'users']) {
    const r = await req(`${url.replace(/\/$/, '')}/api/collections/${c}/records?perPage=1`,
      { headers: { Authorization: token } })
    if (r.status !== 200) missing.push(c)
  }
  return missing
}

/**
 * Anmelde-Schalter abgleichen: Was das Formular anbietet (config.js), muss der
 * Server annehmen (Ajna settings signup.*), sonst füllen Leute vergeblich aus.
 * Bei Abweichung zeigt das Setup den Weg — und bietet an, die Instanz-
 * Einstellung zu setzen. Die gilt für die GANZE Instanz (alle Anwendungen
 * darauf), deshalb nur auf Nachfrage und mit Vorgabe „nein".
 */
async function checkSignup(url, token, cfgText) {
  let einst
  try { einst = await leseSignupEinstellungen(url, token) }
  catch (err) { warnLine(`Ajna-Einstellungen signup.* nicht lesbar: ${err?.message || err}`); return }
  const a = signupAbgleich(cfgText ? leseHeimatRadarSchalter(cfgText) : {}, einst)
  infoLine(a.zusammenfassung)
  for (const h of a.hinweise) hint(h)
  if (!a.warnungen.length) { ok('Anmelde-Schalter von config.js und Ajna passen zusammen'); return }
  for (const w of a.warnungen) warnLine(w)
  hint('Die Einstellung gilt für die ganze Ajna-Instanz, nicht nur für HeimatRadar. '
    + 'Teilt sich die Instanz mit anderen Anwendungen, lieber config.js anpassen.')
  for (const [key, soll] of a.korrekturen) {
    if (!(await confirm(`${key} auf der Instanz jetzt auf ${soll} setzen?`, false))) continue
    const r = await setzeEinstellung(url, token, key, soll)
    if (r.ok) ok(`${key} = ${soll} gesetzt (wirkt sofort, kein Neustart nötig)`)
    else failLine(`${key} setzen fehlgeschlagen: ${r.why}`)
  }
}

async function checkGeocoding(key, address) {
  const u = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${encodeURIComponent(key)}`
  const r = await req(u, {}, 10000)
  if (r.status === 0) return { ok: false, why: `nicht erreichbar (${r.error})` }
  const s = r.body?.status
  if (s === 'OK') {
    const loc = r.body.results?.[0]?.geometry?.location
    return { ok: true, where: r.body.results?.[0]?.formatted_address, lat: loc?.lat, lon: loc?.lng }
  }
  if (s === 'ZERO_RESULTS') return { ok: true, zero: true }
  return { ok: false, why: `${s}${r.body?.error_message ? ' — ' + r.body.error_message : ''}` }
}

async function checkSmtp(smtp) {
  const t = nodemailer.createTransport({
    host: smtp.SMTP_HOST,
    port: Number(smtp.SMTP_PORT) || 587,
    secure: smtp.SMTP_SECURE === 'true',
    auth: smtp.SMTP_USER ? { user: smtp.SMTP_USER, pass: smtp.SMTP_PASS } : undefined,
  })
  try { await t.verify(); return { ok: true, transport: t } }
  catch (err) { return { ok: false, why: err?.message || String(err) } }
}

// ─── Ablauf ────────────────────────────────────────────────────────────────
async function main() {
  if (!process.stdin.isTTY) {
    failLine('Der Assistent braucht ein Terminal. Für automatisierte Installationen '
      + '.env aus .env.example kopieren und selbst befüllen.')
    process.exit(1)
  }

  banner('HeimatRadar — Agent einrichten',
    'Schreibt agents/.env. Bestehende Werte stehen als Vorgabe in eckigen Klammern; '
    + 'Enter übernimmt sie. Mit Strg+C jederzeit abbrechen — geschrieben wird erst am Ende.')

  const prev = readEnv()
  const val = { ...prev }
  let cfgText = existsSync(CONFIG_PATH) ? readFileSync(CONFIG_PATH, 'utf8') : null
  if (!cfgText) {
    warnLine(`pocketbase/pb_hooks/config.js nicht gefunden — Werte von dort können nicht `
      + `abgeglichen werden. (Aus config.example.js kopieren.)`)
  }

  // ── 1/6 PocketBase ────────────────────────────────────────────────────
  header('Schritt 1/6 · PocketBase')
  hint('Die HeimatRadar-Instanz, an der der Agent andockt. Muss laufen, sonst kann '
    + 'der Assistent nichts prüfen.')
  let pbUrl
  for (;;) {
    pbUrl = (await ask('URL der PocketBase-Instanz', val.HR_PB_URL || 'http://127.0.0.1:8090')).replace(/\/$/, '')
    if (await probePocketBase(pbUrl)) { ok(`erreichbar: ${pbUrl}`); break }
    failLine(`${pbUrl} antwortet nicht auf /api/health.`)
    if (!(await confirm('Trotzdem übernehmen?', false))) continue
    warnLine('ungeprüft übernommen'); break
  }
  val.HR_PB_URL = pbUrl

  // ── 2/6 Superuser ─────────────────────────────────────────────────────
  header('Schritt 2/6 · Superuser')
  hint('Der Agent meldet sich als PocketBase-Superuser an: Er muss unbestätigte '
    + 'Einträge sehen (die gehören ihm nicht), Kontaktdaten anderer Nutzer lesen und '
    + 'Freigaben setzen. Ein normaler Benutzer kann das nicht.')
  let token = null
  for (;;) {
    val.HR_SU_EMAIL = await ask('Superuser-E-Mail', val.HR_SU_EMAIL || '')
    const pass = await askHidden(val.HR_SU_PASSWORD
      ? 'Superuser-Passwort (Enter = gespeichertes behalten)'
      : 'Superuser-Passwort')
    val.HR_SU_PASSWORD = pass || val.HR_SU_PASSWORD || ''
    if (!val.HR_SU_EMAIL || !val.HR_SU_PASSWORD) { failLine('Beides wird gebraucht.'); continue }

    const res = await loginSuperuser(pbUrl, val.HR_SU_EMAIL, val.HR_SU_PASSWORD)
    if (res.ok) { token = res.token; ok('Login erfolgreich'); break }
    failLine(`Login fehlgeschlagen: ${res.why}`)
    if (await confirm('Erneut versuchen?', true)) continue
    warnLine('ungeprüft übernommen'); break
  }
  if (token) {
    const missing = await checkSchema(pbUrl, token)
    if (missing.length) {
      failLine(`Collections fehlen: ${missing.join(', ')} — das ist keine Instanz mit Ajna-Schema.`)
      hint('PocketBase einmal starten — der Schema-Abzug in pb_migrations/ läuft beim ersten Start (tools/snapshot-ajna-schema.mjs).')
    } else {
      ok('Ajna-Schema vorhanden (objects, object_permissions, users)')
      await checkSignup(pbUrl, token, cfgText)
    }
  }

  // ── 3/6 Admin-Token ───────────────────────────────────────────────────
  header('Schritt 3/6 · Admin-Token')
  hint('Geheimnis, mit dem der Agent die Annehmen/Ablehnen-Links in der '
    + 'Benachrichtigungs-Mail signiert und beim Klick selbst prüft. Nur der Agent '
    + 'kennt es (agents/.env) — der Server braucht es nicht.')
  if (val.ADMIN_TOKEN) infoLine(`Token gesetzt (${val.ADMIN_TOKEN.slice(0, 4)}…, ${val.ADMIN_TOKEN.length} Zeichen)`)
  if (!val.ADMIN_TOKEN && await confirm('Neues, zufälliges Token erzeugen?', true)) {
    val.ADMIN_TOKEN = randomBytes(24).toString('base64url')
    ok('Token erzeugt')
  } else {
    val.ADMIN_TOKEN = await ask('ADMIN_TOKEN', val.ADMIN_TOKEN || '')
  }
  if (!val.ADMIN_TOKEN) warnLine('Ohne Token funktionieren die Freigabe-Links nicht.')
  else ok('Token vorhanden')

  // ── 4/6 Veranstaltung + Geocoding ─────────────────────────────────────
  header('Schritt 4/6 · Veranstaltungsort und Geocoding')
  hint('Teilnehmende geben nur Straße und Hausnummer an; Ort und PLZ kommen von hier. '
    + 'Ohne Google-Maps-Key wird nicht geocodiert — Einträge bleiben dann ohne '
    + 'Koordinaten und tauchen auf der Karte nicht auf.')
  val.EVENT_PLZ = await ask('PLZ', val.EVENT_PLZ || (cfgText ? configValue(cfgText, 'event_plz') : '') || '')
  val.EVENT_ORT = await ask('Ort', val.EVENT_ORT || (cfgText ? configValue(cfgText, 'event_ort') : '') || '')
  val.EVENT_LAND = await ask('Land', val.EVENT_LAND || (cfgText ? configValue(cfgText, 'event_land') : '') || 'Deutschland')

  for (;;) {
    val.GOOGLE_MAPS_API_KEY = await ask('Google-Maps-API-Key (leer = kein Geocoding)', val.GOOGLE_MAPS_API_KEY || '')
    if (!val.GOOGLE_MAPS_API_KEY) { warnLine('Kein Key — Geocoding bleibt aus.'); break }
    const probe = `Hauptstraße 1, ${val.EVENT_PLZ} ${val.EVENT_ORT}, ${val.EVENT_LAND}`
    const g = await checkGeocoding(val.GOOGLE_MAPS_API_KEY, probe)
    if (g.ok && g.zero) { ok('Key gültig (Beispieladresse ergab keinen Treffer — das ist in Ordnung)'); break }
    if (g.ok) { ok(`Key gültig · Testabfrage: ${g.where} → ${g.lat?.toFixed(5)}, ${g.lon?.toFixed(5)}`); break }
    failLine(`Geocoding-Test fehlgeschlagen: ${g.why}`)
    if (await confirm('Key erneut eingeben?', true)) continue
    warnLine('ungeprüft übernommen'); break
  }

  // ── 5/6 Benachrichtigung ──────────────────────────────────────────────
  header('Schritt 5/6 · Benachrichtigung')
  hint('An diese Adresse geht die Mail mit den Annehmen/Ablehnen-Links. Die Basis-URL '
    + 'steht in diesen Links und in der Bestätigungsmail an Teilnehmende — sie muss von '
    + 'außen erreichbar sein, nicht nur vom Server selbst.')
  val.ADMIN_EMAIL = await ask('Admin-E-Mail (Organisation)', val.ADMIN_EMAIL || '')
  val.PUBLIC_BASE_URL = (await ask('Öffentliche Basis-URL', val.PUBLIC_BASE_URL || pbUrl)).replace(/\/$/, '')
  if (/127\.0\.0\.1|localhost/.test(val.PUBLIC_BASE_URL)) {
    warnLine('Basis-URL zeigt auf localhost — Links in Mails funktionieren dann nur auf diesem Rechner.')
  }

  // ── 6/6 SMTP ──────────────────────────────────────────────────────────
  header('Schritt 6/6 · Mailversand (SMTP)')
  hint('Ohne SMTP-Host protokolliert der Agent Mails nur (Dry-Run) — praktisch zum '
    + 'Testen, aber Teilnehmende bekommen dann nichts.')
  val.SMTP_HOST = await ask('SMTP-Host (leer = Dry-Run)', val.SMTP_HOST || '')
  if (val.SMTP_HOST) {
    val.SMTP_PORT = await ask('Port', val.SMTP_PORT || '587')
    val.SMTP_SECURE = (await confirm('Direkte TLS-Verbindung (meist Port 465)?', val.SMTP_SECURE === 'true')) ? 'true' : 'false'
    val.SMTP_USER = await ask('Benutzername (leer = ohne Anmeldung)', val.SMTP_USER || '')
    if (val.SMTP_USER) {
      const p = await askHidden(val.SMTP_PASS ? 'Passwort (Enter = gespeichertes behalten)' : 'Passwort')
      val.SMTP_PASS = p || val.SMTP_PASS || ''
    } else val.SMTP_PASS = ''
    val.SMTP_FROM = await ask('Absender', val.SMTP_FROM || `HeimatRadar <noreply@${val.SMTP_HOST.replace(/^smtp\./, '')}>`)

    const s = await checkSmtp(val)
    if (s.ok) {
      ok('SMTP-Verbindung und Anmeldung in Ordnung')
      if (val.ADMIN_EMAIL && await confirm(`Testmail an ${val.ADMIN_EMAIL} senden?`, false)) {
        try {
          await s.transport.sendMail({
            from: val.SMTP_FROM, to: val.ADMIN_EMAIL,
            subject: 'HeimatRadar — Testmail aus der Einrichtung',
            text: 'Wenn du das liest, kann der HeimatRadar-Agent Mails versenden.',
          })
          ok('Testmail verschickt')
        } catch (err) { failLine(`Versand fehlgeschlagen: ${err?.message || err}`) }
      }
    } else {
      failLine(`SMTP-Test fehlgeschlagen: ${s.why}`)
      warnLine('Werte werden trotzdem gespeichert — bitte vor dem Ernstfall korrigieren.')
    }
  } else {
    for (const k of ['SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS']) val[k] = val[k] || ''
    val.SMTP_FROM = val.SMTP_FROM || 'HeimatRadar <noreply@example.com>'
    warnLine('Dry-Run: Mails werden nur ins Log geschrieben.')
  }

  // ── Schreiben ─────────────────────────────────────────────────────────
  header('Zusammenfassung')
  writeEnv(ENV_PATH, val, prev)
  ok(`geschrieben: ${ENV_PATH}`)

  // Website-Konfiguration ist aus config.js abgeleitet und liegt (wie diese)
  // nicht im Git. Sie hier zu erzeugen schließt die Lücke zwischen Einrichtung
  // und erstem Agentenstart — sonst zeigte die Seite bis dahin Vorgabewerte.
  const builder = resolve(__dirname, '..', 'tools', 'build-pages.mjs')
  if (existsSync(builder)) {
    try {
      execFileSync(process.execPath, [builder], { stdio: 'inherit' })
    } catch {
      warnLine('Seiten konnten nicht erzeugt werden — bitte `npm run build` prüfen.')
    }
  }
  console.log('')
  const shown = [
    ['PocketBase', val.HR_PB_URL],
    ['Superuser', val.HR_SU_EMAIL],
    ['Veranstaltung', `${val.EVENT_PLZ} ${val.EVENT_ORT}, ${val.EVENT_LAND}`],
    ['Geocoding', val.GOOGLE_MAPS_API_KEY ? 'aktiv' : `${C.yellow}aus${C.reset}`],
    ['Admin-Mail', val.ADMIN_EMAIL || `${C.yellow}—${C.reset}`],
    ['Öffentliche URL', val.PUBLIC_BASE_URL],
    ['Mailversand', val.SMTP_HOST ? `${val.SMTP_HOST}:${val.SMTP_PORT}` : `${C.yellow}Dry-Run${C.reset}`],
  ]
  for (const [k, v] of shown) console.log(`   ${C.dim}${k.padEnd(16)}${C.reset}${v}`)

  console.log('')
  hint('Weiter geht es mit `npm start` im Ordner agents/. Wurde config.js geändert, '
    + 'PocketBase vorher neu starten — Hook-Änderungen werden sonst nicht übernommen.')
  console.log('')
}

// Nur bei direktem Aufruf starten — die Helfer oben sind exportiert und
// werden getestet; ein Import darf nicht den Assistenten öffnen.
const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) {
  main()
    .catch(err => { console.error(`\n${C.red}✗ Abbruch:${C.reset} ${err?.message || err}`); process.exitCode = 1 })
    .finally(() => rl.close())
} else {
  rl.close()
}
