// agents/env-datei.mjs — agents/.env lesen und schreiben.
//
// Gemeinsam für den Einrichtungsassistenten (hr-setup.mjs) und den
// Server-Installer (tools/installer.mjs): Beide erzeugen dieselbe Datei und
// sollen sie in derselben Form hinterlassen, damit der jeweils andere sie
// beim nächsten Lauf als Vorgabe lesen kann.

import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ENV_PATH = resolve(dirname(fileURLToPath(import.meta.url)), '.env')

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
  // ORGA_GRUPPE ist der Name einer Ajna-GRUPPE (Verwaltung → Collections →
  // groups). Wer dort Mitglied ist, sieht auf orga.html die Anmeldungen und
  // kann sie freigeben. Leer = keine Orga-Sicht; dann bleibt es bei den
  // Freigabe-Links in der Benachrichtigungsmail.
  //
  // Der Name steht NUR HIER. Der Agent sucht die Gruppe und veröffentlicht
  // ihre Kennung als Instanz-Einstellung `heimatradar.orga_gruppe`; die Website
  // liest sie von dort. Stünde er zusätzlich in config.js, könnten die beiden
  // auseinanderlaufen — und der Fehler wäre still.
  ['Orga-Sicht (orga.html)', ['ORGA_GRUPPE', 'ADR_MAX_KM']],
  // Wer dort Mitglied ist, legt auf flohmaerkte.html weitere Flohmärkte an.
  ['Weitere Flohmärkte (flohmaerkte.html)', ['BETREIBER_GRUPPE']],
  ['SMTP (nodemailer) — ohne SMTP_HOST nur Dry-Run', ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM']],
]

/** Werte quoten, wenn sie Leerzeichen oder Sonderzeichen enthalten. */
export const quote = (v) => (/^[A-Za-z0-9_.:\/@-]*$/.test(v) ? v : `"${String(v).replace(/"/g, '\\"')}"`)

/**
 * .env schreiben. `previous` (die bisherigen Werte) bleibt für alles erhalten,
 * was der Assistent nicht kennt — sonst verlöre ein Update still die von Hand
 * ergänzten Einstellungen.
 */
export function writeEnv(path, values, previous = {}, { erzeugtVon = 'npm run setup (hr-setup.mjs)' } = {}) {
  const known = new Set(ENV_LAYOUT.flatMap(([, keys]) => keys))
  const lines = [
    `# HeimatRadar-Bridge — erzeugt von ${erzeugtVon}.`,
    '# Von Hand änderbar; der Assistent übernimmt beim nächsten Lauf die Werte',
    '# als Vorgabe. Diese Datei enthält Zugangsdaten und ist gitignored.',
  ]
  for (const [title, keys] of ENV_LAYOUT) {
    lines.push('', `# --- ${title} ---`)
    for (const k of keys) lines.push(`${k}=${quote(values[k] ?? '')}`)
  }
  const extra = Object.keys(previous).filter(k => !known.has(k))
  if (extra.length) {
    lines.push('', '# --- weitere Einstellungen (vom Assistenten unverändert übernommen) ---')
    for (const k of extra) lines.push(`${k}=${quote(previous[k])}`)
  }
  writeFileSync(path, lines.join('\n') + '\n')
  try { chmodSync(path, 0o600) } catch { /* Windows/FAT: nicht kritisch */ }
}
