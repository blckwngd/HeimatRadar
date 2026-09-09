#!/usr/bin/env node
//
// tools/installer.mjs — Einrichtungsassistent für eine Server-Installation.
//
// Läuft als root auf einem Linux-Server (Debian/Ubuntu, systemd), nachdem
// install.sh Node, Caddy, PocketBase und den Code besorgt hat. Fragt in
// verständlichen Schritten alles ab, was eine Installation braucht, und
// richtet dann ein:
//
//   • pb_hooks/config.js (Veranstaltung, Kartenmitte) und agents/.env
//   • PocketBase als Dienst (nur Loopback), Superuser mit zufälligem Passwort,
//     Instanz-Einstellungen (Adresse, Mailversand, Sicherungen, Proxy)
//   • den Agenten als Dienst
//   • Ajnas Web-Client (optional) samt Backend — nur für Superuser erreichbar
//     (Instanz-Einstellung client.access = superusers)
//   • Caddy mit automatischem HTTPS für die Domain
//   • den Befehl `heimatradar` (status, logs, update, setup)
//
// Zielgruppe sind Menschen ohne Server-Erfahrung: Jeder Schritt sagt, wozu er
// dient und was passiert, wenn man ihn überspringt. Zugangsdaten werden
// erzeugt, angezeigt und in /root/heimatradar-zugangsdaten.txt abgelegt.
//
// Aufruf (durch install.sh):   node tools/installer.mjs [< /dev/tty]
// Erneut (heimatradar setup):  node tools/installer.mjs --erneut
// Ohne Rückfragen:             node tools/installer.mjs --antworten antworten.json
//   antworten.json: { domain, ajnaDomain, adminEmail, plz, ort, land, lat, lon,
//                     googleKey, smtpHost, smtpPort, smtpSecure, smtpUser,
//                     smtpPass, smtpFrom }  — fehlende Werte = Vorgabe
// Umgebung: HR_OHNE_AJNA=1 → Ajna-Client nicht einrichten.

import { readFileSync, writeFileSync, existsSync, mkdirSync, chmodSync, chownSync, copyFileSync } from 'node:fs'
import { dirname, resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'
import { execFileSync, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { userInfo } from 'node:os'
import readline from 'node:readline/promises'
import { Writable } from 'node:stream'
import { readEnv, writeEnv } from '../agents/env-datei.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const AJNA = join(ROOT, 'ajna')
const DEPLOY = join(ROOT, 'deploy')
const ENV_PATH = join(ROOT, 'agents', '.env')
const CONFIG_PATH = join(ROOT, 'pocketbase', 'pb_hooks', 'config.js')
const CONFIG_EXAMPLE = join(ROOT, 'pocketbase', 'pb_hooks', 'config.example.js')
const MERKZETTEL = join(ROOT, '.installer.json')            // nicht-geheime Antworten (Vorgaben beim nächsten Lauf, heimatradar status)
const ZUGANGSDATEN = '/root/heimatradar-zugangsdaten.txt'
const PB_URL = 'http://127.0.0.1:8090'
const NUTZER = 'heimatradar'
const NODE = process.execPath

const args = process.argv.slice(2)
const antwortenPfad = args.includes('--antworten') ? args[args.indexOf('--antworten') + 1] : null
const UNBEAUFSICHTIGT = !!antwortenPfad
const OHNE_AJNA = process.env.HR_OHNE_AJNA === '1' || !existsSync(join(AJNA, 'package.json'))

// ─── Darstellung ───────────────────────────────────────────────────────────
const USE_COLOR = !!process.stdout.isTTY && !process.env.NO_COLOR
const sgr = (n) => (USE_COLOR ? `\x1b[${n}m` : '')
const C = { reset: sgr(0), bold: sgr(1), dim: sgr(2), red: sgr(31), green: sgr(32), yellow: sgr(33), cyan: sgr(36) }
const ok = (m) => console.log(`${C.green}✓${C.reset} ${m}`)
const warn = (m) => console.log(`${C.yellow}⚠${C.reset} ${m}`)
const fail = (m) => console.log(`${C.red}✗${C.reset} ${m}`)
const info = (m) => console.log(`${C.cyan}ℹ${C.reset} ${m}`)
const die = (m) => { fail(m); process.exit(1) }
function header(title) { console.log(`\n${C.cyan}${C.bold}── ${title} ──${C.reset}`) }
/** Erklärtext, gedimmt, auf Terminalbreite umgebrochen. Absätze mit Leerzeile. */
function erklaere(text) {
  const width = Math.max(40, Math.min(96, process.stdout.columns || 80)) - 4
  for (const absatz of String(text).trim().split(/\n\s*\n/)) {
    let line = ''
    const flush = () => { if (line) { console.log(`${C.dim}   ${line}${C.reset}`); line = '' } }
    for (const word of absatz.split(/\s+/)) {
      if (line && (line.length + 1 + word.length) > width) flush()
      line = line ? `${line} ${word}` : word
    }
    flush()
  }
}

// ─── Eingabe (Konsole oder Antwortdatei) ───────────────────────────────────
const antworten = antwortenPfad ? JSON.parse(readFileSync(antwortenPfad, 'utf8')) : null
const muted = new Writable({ write(chunk, enc, cb) { if (!muted.hide) process.stdout.write(chunk, enc); cb() } })
muted.hide = false
const rl = UNBEAUFSICHTIGT ? null : readline.createInterface({ input: process.stdin, output: muted, terminal: true })

async function frage(key, text, vorgabe = '', { geheim = false, pflicht = false } = {}) {
  if (UNBEAUFSICHTIGT) {
    const v = antworten[key] !== undefined && antworten[key] !== null ? String(antworten[key]) : vorgabe
    if (pflicht && !v) die(`Antwortdatei: "${key}" fehlt (${text}).`)
    return v
  }
  for (;;) {
    let a
    if (geheim) {
      process.stdout.write(`${C.bold}?${C.reset} ${text}${vorgabe ? ` ${C.dim}[gespeichertes behalten]${C.reset}` : ''}: `)
      muted.hide = true
      try { a = (await rl.question('')).trim() } finally { muted.hide = false; process.stdout.write('\n') }
    } else {
      a = (await rl.question(`${C.bold}?${C.reset} ${text}${vorgabe ? ` ${C.dim}[${vorgabe}]${C.reset}` : ''}: `)).trim()
    }
    const v = a || vorgabe
    if (pflicht && !v) { fail('Diese Angabe wird gebraucht.'); continue }
    return v
  }
}
async function bestaetige(key, text, vorgabe = true) {
  if (UNBEAUFSICHTIGT) return antworten[key] !== undefined ? !!antworten[key] : vorgabe
  const a = (await rl.question(`${C.bold}?${C.reset} ${text} ${C.dim}[${vorgabe ? 'J/n' : 'j/N'}]${C.reset} `)).trim().toLowerCase()
  if (!a) return vorgabe
  return ['j', 'ja', 'y', 'yes'].includes(a)
}

// ─── Befehle ───────────────────────────────────────────────────────────────
function sh(cmd, argv, { cwd, still = false } = {}) {
  const r = spawnSync(cmd, argv, { cwd, stdio: still ? ['ignore', 'pipe', 'pipe'] : 'inherit', encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`${cmd} ${argv.join(' ')} → Exit ${r.status}${still ? '\n' + (r.stderr || r.stdout) : ''}`)
  return r.stdout || ''
}
/** Als Dienstnutzer ausführen (Dateien gehören ihm; root soll nichts anlegen, was er nachher nicht lesen darf). */
const alsNutzer = (cmd, argv, opts = {}) => sh('sudo', ['-u', NUTZER, '-H', 'env', `PATH=${process.env.PATH}`, 'npm_config_cache=/var/cache/heimatradar/npm', cmd, ...argv], opts)
const systemctl = (...a) => sh('systemctl', a, { still: true })
const dienstAktiv = (name) => spawnSync('systemctl', ['is-active', '--quiet', name]).status === 0
function chownR(pfad) { sh('chown', ['-R', `${NUTZER}:${NUTZER}`, pfad], { still: true }) }

async function req(url, opts = {}, timeoutMs = 10000) {
  try {
    const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) })
    let body = null
    try { body = await r.json() } catch { /* kein JSON */ }
    return { status: r.status, body }
  } catch (err) { return { status: 0, error: err?.message || String(err) } }
}
async function warteAufPocketBase(sekunden = 30) {
  for (let i = 0; i < sekunden * 2; i++) {
    if ((await req(`${PB_URL}/api/health`, {}, 2000)).status === 200) return true
    await new Promise(r => setTimeout(r, 500))
  }
  return false
}

// ─── Prüfungen mit echten Anfragen ─────────────────────────────────────────
async function nominatim(plz, ort, land) {
  const q = encodeURIComponent(`${plz} ${ort}, ${land}`)
  const r = await req(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${q}`,
    { headers: { 'User-Agent': 'HeimatRadar-Installer (https://github.com/blckwngd/HeimatRadar)' } }, 12000)
  const t = Array.isArray(r.body) ? r.body[0] : null
  return t ? { lat: Number(t.lat), lon: Number(t.lon), name: t.display_name } : null
}
async function googleGeocode(key, adresse) {
  const r = await req(`https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(adresse)}&key=${encodeURIComponent(key)}`, {}, 12000)
  if (r.status === 0) return { ok: false, why: `nicht erreichbar (${r.error})` }
  if (r.body?.status === 'OK') return { ok: true }
  return { ok: false, why: `${r.body?.status || 'HTTP ' + r.status}${r.body?.error_message ? ' — ' + r.body.error_message : ''}` }
}
async function smtpPruefen(s) {
  let nodemailer
  try { nodemailer = createRequire(join(ROOT, 'agents', 'package.json'))('nodemailer') }
  catch { return { ok: false, why: 'nodemailer nicht installiert (agents/: npm ci)' } }
  const t = nodemailer.createTransport({ host: s.host, port: Number(s.port) || 587, secure: s.secure, auth: s.user ? { user: s.user, pass: s.pass } : undefined })
  try { await t.verify(); return { ok: true } } catch (err) { return { ok: false, why: err?.message || String(err) } }
}

// ─── Vorlagen füllen ───────────────────────────────────────────────────────
const fuelle = (text, werte) => text.replace(/\{\{([A-Z_]+)\}\}/g, (_, k) => (werte[k] ?? ''))
/** config.js aus einem Text erzeugen: Werte ersetzen, Kommentare und alles Übrige behalten. */
function configText(vorlage, a) {
  let t = vorlage
  const setze = (key, wert) => {
    // Wert = Liste [..], Zeichenkette ".." oder ein einzelnes Token — nie über
    // ein Komma in einer Liste hinaus (initial_coords hat zwei Zahlen).
    const re = new RegExp(`^(\\s*${key}\\s*:\\s*)(\\[[^\\]]*\\]|"[^"]*"|[^,\\n]*)(,?)`, 'm')
    if (!re.test(t)) throw new Error(`config: Schlüssel ${key} nicht gefunden`)
    t = t.replace(re, `$1${wert}$3`)
  }
  setze('event_plz', JSON.stringify(a.plz)); setze('event_ort', JSON.stringify(a.ort)); setze('event_land', JSON.stringify(a.land))
  setze('initial_coords', `[${a.lat}, ${a.lon}]`); setze('initial_zoom', String(a.zoom || 15))
  setze('enable_entry_edit', 'true')
  return t.replace(/^\/\/ pb_hooks\/config\.example\.js.*$/m, '// pb_hooks/config.js — erzeugt von tools/installer.mjs (heimatradar setup); von Hand änderbar.')
}
/** Ist der Text gültiges config.js mit den erwarteten Werten? (Ausführen in einer Sandbox ohne Zugriff auf irgendwas.) */
function configGueltig(text, a) {
  try {
    const module = { exports: {} }
    new Function('module', 'exports', 'require', text)(module, module.exports, () => { throw new Error('require') })
    const c = module.exports
    return Array.isArray(c.initial_coords) && c.initial_coords.length === 2 && c.initial_coords.every(Number.isFinite)
      && c.event_ort === a.ort && c.event_plz === a.plz
  } catch { return false }
}
function configSchreiben(a) {
  // Vorhandene config.js als Vorlage (Handänderungen bleiben) — aber nur, wenn
  // das Ergebnis gültig ist; sonst frisch aus config.example.js.
  let t = null
  if (existsSync(CONFIG_PATH)) {
    try { t = configText(readFileSync(CONFIG_PATH, 'utf8'), a) } catch { t = null }
    if (t && !configGueltig(t, a)) { warn('Vorhandene config.js war nicht lesbar — wird aus config.example.js neu erzeugt.'); t = null }
  }
  if (!t) t = configText(readFileSync(CONFIG_EXAMPLE, 'utf8'), a)
  if (!configGueltig(t, a)) throw new Error('config.js konnte nicht erzeugt werden (Vorlage geändert?)')
  writeFileSync(CONFIG_PATH, t)
  chownR(CONFIG_PATH)
}

// ═══════════════════════════════════════════════════════════════════════════
async function main() {
  if (process.platform !== 'linux') die('Der Installer ist für Linux-Server gedacht (Debian/Ubuntu mit systemd).')
  if (typeof process.getuid === 'function' && process.getuid() !== 0) die('Bitte als root ausführen (sudo).')
  if (!existsSync(join(ROOT, 'pocketbase', 'pocketbase'))) die('PocketBase fehlt unter pocketbase/pocketbase — bitte install.sh benutzen.')
  const merk = existsSync(MERKZETTEL) ? JSON.parse(readFileSync(MERKZETTEL, 'utf8')) : {}
  const env = readEnv(ENV_PATH)

  console.log(`\n${C.cyan}${C.bold}══ HeimatRadar einrichten ${'═'.repeat(34)}${C.reset}`)
  erklaere(`Dieser Assistent richtet HeimatRadar auf diesem Server ein: die Datenbank, den Hintergrund-Dienst (Agent),
    den Webserver mit HTTPS und die Zugangsdaten für die Verwaltung. Er stellt ${OHNE_AJNA ? 'fünf' : 'fünf'} Fragen
    und erklärt jeweils, wozu die Angabe dient. Enter übernimmt den Wert in eckigen Klammern. Mit Strg+C kannst du
    jederzeit abbrechen — geändert wird erst nach der Zusammenfassung am Ende.`)
  if (Object.keys(merk).length) info('Frühere Einrichtung gefunden — die bisherigen Werte stehen als Vorgabe.')

  // ── 1 Adresse ────────────────────────────────────────────────────────────
  header('Schritt 1/5 · Adresse im Internet')
  erklaere(`Unter welcher Domain sollen die Leute HeimatRadar aufrufen, zum Beispiel flohmarkt.meinort.de? Die Domain
    muss auf diesen Server zeigen (ein A-Eintrag bei deinem Domain-Anbieter auf die IP-Adresse des Servers), und die
    Ports 80 und 443 müssen aus dem Internet erreichbar sein. Dann besorgt der Webserver das HTTPS-Zertifikat von
    selbst und erneuert es auch.

    Ohne Domain läuft alles nur über die IP-Adresse und ohne Verschlüsselung — zum Ausprobieren in Ordnung, für den
    Betrieb nicht: Die Freigabe-Links in den Benachrichtigungs-Mails funktionieren im Browser nur über HTTPS.`)
  const domain = (await frage('domain', 'Domain (leer = nur IP, ohne HTTPS)', merk.domain || '')).toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')
  let ajnaDomain = ''
  if (!OHNE_AJNA) {
    erklaere(`Ajnas eigener Web-Client (Karte, Editor) wird unter einer zweiten Adresse eingerichtet, nur für die
      Verwaltung. Auch diese Subdomain braucht einen A-Eintrag auf diesen Server. Leer lassen = ohne Ajna-Client.`)
    ajnaDomain = domain
      ? (await frage('ajnaDomain', 'Adresse des Ajna-Clients', merk.ajnaDomain || `ajna.${domain}`)).toLowerCase()
      : (await frage('ajnaDomain', 'Ajna-Client ohne Domain unter Port 8081 einrichten? (ja/nein)', merk.ajnaDomain ? 'ja' : 'ja')).toLowerCase().startsWith('j') ? ':8081' : ''
  }
  const mitAjna = !OHNE_AJNA && !!ajnaDomain
  const publicUrl = domain ? `https://${domain}` : `http://${oeffentlicheIp()}`
  const ajnaUrl = !mitAjna ? '' : (domain ? `https://${ajnaDomain}` : `http://${oeffentlicheIp()}:8081`)
  if (domain) ok(`HeimatRadar: ${publicUrl}${mitAjna ? `   Ajna-Client: ${ajnaUrl}` : ''}`)
  else warn(`Ohne Domain: ${publicUrl}${mitAjna ? ` und ${ajnaUrl}` : ''} — unverschlüsselt, Freigabe-Links eingeschränkt.`)

  // ── 2 Verwaltung ─────────────────────────────────────────────────────────
  header('Schritt 2/5 · Verwaltung')
  erklaere(`Die E-Mail-Adresse der Person, die HeimatRadar betreut. An sie gehen die Benachrichtigungen über neue
    Stände (mit Annehmen/Ablehnen-Links), und sie ist der Anmeldename für die Verwaltungsoberfläche. Das Passwort dazu
    wird gleich zufällig erzeugt; du kannst es später in der Verwaltung ändern.`)
  const adminEmail = (await frage('adminEmail', 'E-Mail-Adresse der Verwaltung', merk.adminEmail || env.ADMIN_EMAIL || '', { pflicht: true })).toLowerCase()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adminEmail)) die('Das sieht nicht nach einer E-Mail-Adresse aus.')
  const suPasswort = (env.HR_SU_EMAIL === adminEmail && env.HR_SU_PASSWORD) ? env.HR_SU_PASSWORD : randomBytes(18).toString('base64url')
  const adminToken = env.ADMIN_TOKEN || randomBytes(24).toString('base64url')
  ok(env.HR_SU_PASSWORD && env.HR_SU_EMAIL === adminEmail ? 'Superuser-Passwort aus der vorhandenen Einrichtung übernommen' : 'Superuser-Passwort erzeugt (wird am Ende angezeigt)')

  // ── 3 Veranstaltung ──────────────────────────────────────────────────────
  header('Schritt 3/5 · Veranstaltungsort')
  erklaere(`Wo findet der Flohmarkt statt? Teilnehmende geben bei der Anmeldung nur Straße und Hausnummer an —
    Postleitzahl, Ort und Land kommen von hier. Aus dem Ort wird auch die Mitte der Karte bestimmt.`)
  const plz = await frage('plz', 'Postleitzahl', merk.plz || env.EVENT_PLZ || '', { pflicht: true })
  const ort = await frage('ort', 'Ort', merk.ort || env.EVENT_ORT || '', { pflicht: true })
  const land = await frage('land', 'Land', merk.land || env.EVENT_LAND || 'Deutschland', { pflicht: true })
  let lat = merk.lat, lon = merk.lon
  if (!lat || !lon || merk.ort !== ort || merk.plz !== plz) {
    const treffer = await nominatim(plz, ort, land)
    if (treffer) { lat = treffer.lat.toFixed(5); lon = treffer.lon.toFixed(5); ok(`Kartenmitte gefunden: ${treffer.name}`) }
    else warn('Ort nicht automatisch gefunden — bitte Koordinaten angeben (z. B. von openstreetmap.org, Rechtsklick → Adresse anzeigen).')
  }
  lat = await frage('lat', 'Kartenmitte, Breitengrad', lat || '', { pflicht: true })
  lon = await frage('lon', 'Kartenmitte, Längengrad', lon || '', { pflicht: true })
  if (!isFinite(Number(lat)) || !isFinite(Number(lon))) die('Koordinaten müssen Zahlen sein (z. B. 50.4521 und 7.5430).')

  // ── 4 Kartenpins ─────────────────────────────────────────────────────────
  header('Schritt 4/5 · Kartenpins (Google Maps)')
  erklaere(`Damit ein angemeldeter Stand als Pin auf der Karte erscheint, wird seine Adresse in Koordinaten
    umgerechnet. Das macht die Google Geocoding API; dafür braucht es einen API-Schlüssel aus der Google Cloud
    Console (console.cloud.google.com → APIs → „Geocoding API“ aktivieren → Anmeldedaten → API-Schlüssel). Für einen
    Flohmarkt mit ein paar hundert Ständen bleibt das im kostenlosen Kontingent.

    Ohne Schlüssel funktioniert alles andere, aber die Stände tauchen nicht auf der Karte auf — der Schlüssel lässt
    sich später mit „heimatradar setup“ nachtragen.`)
  let googleKey = await frage('googleKey', 'Google-Maps-API-Schlüssel (leer = später)', env.GOOGLE_MAPS_API_KEY || '', { geheim: true })
  if (googleKey) {
    const p = await googleGeocode(googleKey, `Hauptstraße 1, ${plz} ${ort}, ${land}`)
    if (p.ok) ok('Schlüssel geprüft — Geocoding funktioniert')
    else { warn(`Schlüssel nicht verwendbar: ${p.why}`); if (!(await bestaetige('googleKeyTrotzdem', 'Trotzdem speichern?', false))) googleKey = '' }
  } else warn('Kein Schlüssel — Stände bleiben vorerst ohne Kartenpin.')

  // ── 5 Mailversand ────────────────────────────────────────────────────────
  header('Schritt 5/5 · E-Mail-Versand (SMTP)')
  erklaere(`HeimatRadar verschickt drei Arten von Mails: die Benachrichtigung an die Verwaltung bei jedem neuen Stand,
    die Bestätigung an die Teilnehmenden nach der Freigabe, und die Mail, mit der Teilnehmende ein Passwort für ihr
    Konto vergeben. Dafür braucht der Server einen SMTP-Zugang — die gleichen Daten, die ein Mailprogramm zum Senden
    benutzt (Server, Port, Benutzername, Passwort). Dein Mail-Anbieter nennt sie unter „SMTP“ oder „Postausgang“.

    Ohne SMTP werden Mails nur ins Protokoll geschrieben (heimatradar logs agent); die Freigabe-Links stehen dann
    dort. Zum Ausprobieren reicht das.`)
  const smtp = {
    host: await frage('smtpHost', 'SMTP-Server (leer = ohne Mailversand)', env.SMTP_HOST || ''),
    port: '587', secure: false, user: '', pass: '', from: '',
  }
  if (smtp.host) {
    smtp.port = await frage('smtpPort', 'Port', env.SMTP_PORT || '587')
    smtp.secure = (await frage('smtpSecure', 'Verschlüsselung: "tls" (Port 465) oder "starttls" (Port 587)', env.SMTP_SECURE === 'true' ? 'tls' : 'starttls')).toLowerCase() === 'tls'
    smtp.user = await frage('smtpUser', 'Benutzername', env.SMTP_USER || '')
    smtp.pass = await frage('smtpPass', 'Passwort', env.SMTP_PASS || '', { geheim: true })
    smtp.from = await frage('smtpFrom', 'Absender', env.SMTP_FROM || `HeimatRadar <${smtp.user.includes('@') ? smtp.user : adminEmail}>`)
    const p = await smtpPruefen(smtp)
    if (p.ok) ok('SMTP-Verbindung geprüft')
    else { warn(`SMTP-Verbindung fehlgeschlagen: ${p.why}`); if (!(await bestaetige('smtpTrotzdem', 'Trotzdem speichern?', true))) smtp.host = '' }
  } else warn('Kein SMTP — Mails landen nur im Protokoll.')
  const absenderAdresse = (smtp.from.match(/<([^>]+)>/) || [])[1] || smtp.from || adminEmail

  // ── Zusammenfassung ──────────────────────────────────────────────────────
  header('Zusammenfassung')
  const zeilen = [
    ['Website', publicUrl], ['Ajna-Client', mitAjna ? `${ajnaUrl} (nur Superuser)` : 'nicht eingerichtet'],
    ['Verwaltung', `${adminEmail} (Passwort wird angezeigt)`], ['Veranstaltung', `${plz} ${ort}, ${land} — Karte ${lat}, ${lon}`],
    ['Kartenpins', googleKey ? 'Google-Schlüssel gesetzt' : `${C.yellow}ohne Schlüssel${C.reset}`],
    ['Mailversand', smtp.host ? `${smtp.host}:${smtp.port}` : `${C.yellow}nur Protokoll${C.reset}`],
  ]
  for (const [k, v] of zeilen) console.log(`   ${C.dim}${k.padEnd(14)}${C.reset}${v}`)
  console.log('')
  if (!(await bestaetige('los', 'So einrichten?', true))) { console.log('Abgebrochen — nichts geändert.'); process.exit(0) }

  // ═══ Einrichtung ═════════════════════════════════════════════════════════
  header('Einrichtung')
  sh('chmod', ['755', ROOT], { still: true })   // Caddy (eigener Nutzer) muss den Ajna-Client lesen dürfen

  // 1) Konfiguration und .env
  configSchreiben({ plz, ort, land, lat, lon, zoom: 15 })
  writeEnv(ENV_PATH, {
    HR_PB_URL: PB_URL, HR_SU_EMAIL: adminEmail, HR_SU_PASSWORD: suPasswort,
    GOOGLE_MAPS_API_KEY: googleKey, EVENT_PLZ: plz, EVENT_ORT: ort, EVENT_LAND: land,
    ADMIN_EMAIL: adminEmail, ADMIN_TOKEN: adminToken, PUBLIC_BASE_URL: publicUrl,
    SMTP_HOST: smtp.host, SMTP_PORT: smtp.port, SMTP_SECURE: String(smtp.secure), SMTP_USER: smtp.user, SMTP_PASS: smtp.pass,
    SMTP_FROM: smtp.from || `HeimatRadar <${adminEmail}>`,
  }, env, { erzeugtVon: 'heimatradar setup (tools/installer.mjs)' })
  chownR(ENV_PATH); chmodSync(ENV_PATH, 0o600)
  ok('Konfiguration geschrieben (pb_hooks/config.js, agents/.env)')
  alsNutzer(NODE, [join(ROOT, 'tools', 'build-pages.mjs')], { still: true })
  ok('Website erzeugt')

  // 2) PocketBase: Superuser (spielt Migrationen ein), Dienst, Einstellungen
  const pbDir = join(ROOT, 'pocketbase')
  mkdirSync(join(pbDir, 'pb_data'), { recursive: true }); chownR(join(pbDir, 'pb_data')); chmodSync(join(pbDir, 'pb_data'), 0o700)
  if (dienstAktiv('heimatradar-pocketbase')) systemctl('stop', 'heimatradar-pocketbase')
  alsNutzer(join(pbDir, 'pocketbase'), ['superuser', 'upsert', adminEmail, suPasswort,
    '--dir', join(pbDir, 'pb_data'), '--migrationsDir', join(pbDir, 'pb_migrations'), '--hooksDir', join(pbDir, 'pb_hooks')], { still: true })
  ok('Datenbank angelegt, Superuser gesetzt')
  const units = ['heimatradar-pocketbase', 'heimatradar-agent', ...(mitAjna ? ['heimatradar-ajna-api'] : [])]
  for (const u of units) writeFileSync(`/etc/systemd/system/${u}.service`, fuelle(readFileSync(join(DEPLOY, `${u}.service`), 'utf8'), { ROOT, NODE }))
  if (!mitAjna && existsSync('/etc/systemd/system/heimatradar-ajna-api.service')) { systemctl('disable', '--now', 'heimatradar-ajna-api'); sh('rm', ['-f', '/etc/systemd/system/heimatradar-ajna-api.service'], { still: true }) }
  systemctl('daemon-reload')
  systemctl('enable', '--now', 'heimatradar-pocketbase')
  if (!(await warteAufPocketBase())) die('PocketBase startet nicht — siehe: journalctl -u heimatradar-pocketbase')
  ok('PocketBase läuft (127.0.0.1:8090, nur intern)')

  const login = await req(`${PB_URL}/api/collections/_superusers/auth-with-password`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identity: adminEmail, password: suPasswort }),
  })
  if (!login.body?.token) die(`Superuser-Login fehlgeschlagen: ${login.body?.message || login.error || login.status}`)
  const H = { Authorization: login.body.token, 'content-type': 'application/json' }
  const einstellungen = {
    meta: { appName: 'HeimatRadar', appURL: publicUrl, senderName: 'HeimatRadar', senderAddress: absenderAdresse },
    smtp: smtp.host
      ? { enabled: true, host: smtp.host, port: Number(smtp.port) || 587, username: smtp.user, password: smtp.pass, tls: smtp.secure, authMethod: '' }
      : { enabled: false },
    trustedProxy: { headers: ['X-Forwarded-For'], useLeftmostIP: false },   // Caddy sitzt davor — sonst sähe die Ratenbegrenzung nur 127.0.0.1
    backups: { cron: '0 3 * * *', cronMaxKeep: 7 },                          // tägliche Sicherung in pb_data/backups, sieben behalten
  }
  const s = await req(`${PB_URL}/api/settings`, { method: 'PATCH', headers: H, body: JSON.stringify(einstellungen) })
  if (s.status !== 200) warn(`Instanz-Einstellungen nicht gesetzt (${s.status}): ${JSON.stringify(s.body?.data || s.body?.message || s.error)}`)
  else ok('Instanz-Einstellungen gesetzt (Adresse, Mailversand, Proxy, tägliche Sicherung)')
  // Ajna-Client nur für Superuser (Instanz-Einstellung; pb_hooks/clientzugang.js)
  const regel = mitAjna ? 'superusers' : 'everyone'
  const vorhanden = await req(`${PB_URL}/api/collections/settings/records?filter=${encodeURIComponent('key = "client.access"')}`, { headers: H })
  const rec = vorhanden.body?.items?.[0]
  const w = rec
    ? await req(`${PB_URL}/api/collections/settings/records/${rec.id}`, { method: 'PATCH', headers: H, body: JSON.stringify({ value: regel }) })
    : await req(`${PB_URL}/api/collections/settings/records`, { method: 'POST', headers: H, body: JSON.stringify({ key: 'client.access', value: regel, note: 'Wer darf Ajnas Web-Client öffnen (everyone | authenticated | superusers | group:<Name>). Gesetzt von heimatradar setup.' }) })
  if (w.status === 200) ok(`Ajna-Client: Zugang ${regel === 'superusers' ? 'nur für Superuser' : 'offen (kein Client installiert)'}`)
  else warn(`client.access nicht gesetzt (${w.status})`)

  // 3) Ajna-Client bauen + Backend-Dienst
  if (mitAjna) {
    info('Ajna-Client wird gebaut (dauert je nach Server ein bis drei Minuten) …')
    alsNutzer('npm', ['run', 'build', '--silent'], { cwd: AJNA, still: true })
    sh('chmod', ['-R', 'o+rX', join(AJNA, 'client')], { still: true })
    systemctl('enable', '--now', 'heimatradar-ajna-api'); systemctl('restart', 'heimatradar-ajna-api')
    ok('Ajna-Client gebaut, Backend läuft (127.0.0.1:3000)')
  }

  // 4) Caddy
  const caddyfile = fuelle(readFileSync(join(DEPLOY, 'Caddyfile.template'), 'utf8'), {
    ACME_EMAIL: adminEmail,
    GLOBAL_EXTRA: domain ? '' : '    auto_https off\n',
    HSTS: domain ? '        Strict-Transport-Security "max-age=31536000; includeSubDomains"\n' : '',
    HR_SITE: domain || ':80',
    AJNA_SITE: mitAjna ? (domain ? ajnaDomain : ':8081') : '',
    AJNA_BLOCK: mitAjna ? fuelle(readFileSync(join(DEPLOY, 'Caddyfile.ajna.template'), 'utf8'), { AJNA_SITE: domain ? ajnaDomain : ':8081', AJNA_CLIENT: join(AJNA, 'client') }) : '',
  })
  mkdirSync('/etc/caddy', { recursive: true })
  if (existsSync('/etc/caddy/Caddyfile')) copyFileSync('/etc/caddy/Caddyfile', '/etc/caddy/Caddyfile.vorher')
  writeFileSync('/etc/caddy/Caddyfile', caddyfile)
  sh('caddy', ['validate', '--config', '/etc/caddy/Caddyfile', '--adapter', 'caddyfile'], { still: true })
  systemctl('enable', '--now', 'caddy'); systemctl('reload', 'caddy')
  ok(`Webserver eingerichtet (${domain ? 'HTTPS mit automatischem Zertifikat' : 'HTTP, ohne Zertifikat'})`)

  // 5) Agent + Befehl
  systemctl('enable', '--now', 'heimatradar-agent'); systemctl('restart', 'heimatradar-agent')
  ok('Agent läuft')
  copyFileSync(join(DEPLOY, 'heimatradar.sh'), '/usr/local/bin/heimatradar'); chmodSync('/usr/local/bin/heimatradar', 0o755)

  // 6) Merkzettel und Zugangsdaten
  writeFileSync(MERKZETTEL, JSON.stringify({ domain, ajnaDomain, adminEmail, plz, ort, land, lat, lon, publicUrl, ajnaUrl, eingerichtet: new Date().toISOString() }, null, 2) + '\n')
  chownR(MERKZETTEL)
  writeFileSync(ZUGANGSDATEN, [
    'HeimatRadar — Zugangsdaten (erzeugt von heimatradar setup). Nur für root lesbar.',
    '', `Website:                 ${publicUrl}`, `Verwaltung (PocketBase): ${publicUrl}/_/`,
    ...(mitAjna ? [`Ajna-Client:             ${ajnaUrl}  (Anmeldung mit denselben Daten)`] : []),
    '', `Anmeldename:             ${adminEmail}`, `Passwort:                ${suPasswort}`,
    '', 'Passwort ändern: Verwaltung → oben rechts → Konto. Danach auch in agents/.env (HR_SU_PASSWORD) eintragen',
    'und den Agenten neu starten (heimatradar neustart), sonst kann er sich nicht mehr anmelden.',
    '',
  ].join('\n'))
  chmodSync(ZUGANGSDATEN, 0o600)

  // ── Fertig ───────────────────────────────────────────────────────────────
  console.log(`\n${C.green}${C.bold}══ Fertig ${'═'.repeat(50)}${C.reset}\n`)
  const show = [
    ['Website', publicUrl], ['Anmeldung Stände', `${publicUrl}/registrierung.html`],
    ['Verwaltung', `${publicUrl}/_/`], ...(mitAjna ? [['Ajna-Client', ajnaUrl]] : []),
    ['Anmeldename', adminEmail], ['Passwort', `${C.bold}${suPasswort}${C.reset}`],
  ]
  for (const [k, v] of show) console.log(`   ${C.dim}${k.padEnd(18)}${C.reset}${v}`)
  console.log('')
  erklaere(`Die Zugangsdaten liegen auch in ${ZUGANGSDATEN} (heimatradar zugangsdaten). Bitte das Passwort sicher
    ablegen und in der Verwaltung ändern, wenn du magst.`)
  if (domain) erklaere(`Das HTTPS-Zertifikat holt der Webserver beim ersten Aufruf der Domain. Klappt das nicht, zeigen
    die Domain oder die Ports 80/443 noch nicht auf diesen Server: heimatradar logs caddy.`)
  erklaere(`Befehle: heimatradar status · heimatradar logs [pocketbase|agent|ajna-api|caddy] · heimatradar update ·
    heimatradar setup (diese Einrichtung erneut) · heimatradar neustart`)
  console.log('')
  rl?.close()
}

function oeffentlicheIp() {
  try { return sh('hostname', ['-I'], { still: true }).trim().split(/\s+/)[0] || '127.0.0.1' } catch { return '127.0.0.1' }
}

main().catch(err => { fail(err?.message || String(err)); process.exit(1) })
