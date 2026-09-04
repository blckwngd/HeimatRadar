#!/usr/bin/env node
// build-pages.mjs — erzeugt die auslieferbaren Seiten aus frontend/.
//
// WARUM ES DIESEN SCHRITT GIBT
// Die Seiten sollen drei Dinge gleichzeitig können:
//   1. ohne JavaScript sauberes DEUTSCH zeigen (Flyer-Publikum, Druck, Suche),
//   2. die Sprache dynamisch wechseln,
//   3. von Organisator:innen gepflegt werden, OHNE dass sie HTML anfassen.
// Das geht nur, wenn das deutsche HTML nicht gepflegt, sondern ERZEUGT wird:
// gepflegt wird `pb_public/i18n/de.json`, und dieser Generator stempelt die
// Texte in die Vorlagen. Zur Laufzeit tauscht i18n.js nur noch, wenn jemand
// eine ANDERE Sprache wählt — Deutsch braucht keinen Fetch und flackert nicht.
//
// AUSGABE IST STATISCH. Kein Server-Rendering, keine Template-Engine im
// Betrieb. PocketBase liefert pb_public/ von sich aus aus; derselbe Ordner
// läuft aber genauso auf jedem Webspace, CDN oder GitHub Pages — dann zeigt
// `pocketbase_uri` in config.json auf die PocketBase-Instanz.
//
// Aufruf:
//   node tools/build-pages.mjs           # erzeugen
//   node tools/build-pages.mjs --check   # nur prüfen (Exit 1 = veraltet)

import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs'
import { dirname, resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = join(ROOT, 'frontend')
const PARTIALS = join(SRC, '_partials')
const OUT = join(ROOT, 'pocketbase', 'pb_public')
const I18N_DIR = join(OUT, 'i18n')
const HOOK_CONFIG = join(ROOT, 'pocketbase', 'pb_hooks', 'config.js')
const CHECK = process.argv.includes('--check')

const die = (msg) => { console.error(`\x1b[31m✗ ${msg}\x1b[0m`); process.exit(1) }

// ─── Konfiguration: die frontend-tauglichen Felder aus pb_hooks/config.js ──
// EINE Quelle für Website und Server. Ausdrücklich als Positivliste: sonst
// landete beim nächsten neuen Feld womöglich `admin_token` im Browser.
const PUBLIC_CONFIG_KEYS = [
  'pocketbase_uri', 'languages', 'initial_page', 'initial_coords', 'initial_zoom',
  'event_plz', 'event_ort', 'event_land', 'enable_entry_edit', 'enable_clustering',
  'cluster_radius', 'cluster_max_zoom', 'allowAnonymousEntries',
]

/**
 * config.js lesen, ohne sie auszuführen (sie ist für PocketBases JSVM gedacht,
 * nicht für Node). Deckt String, Zahl, Bool, Array und flaches Objekt ab —
 * mehr steht in dieser Datei nicht.
 */
export function parseHookConfig(text, keys = PUBLIC_CONFIG_KEYS) {
  const out = {}
  for (const key of keys) {
    const m = text.match(new RegExp(`^\\s*${key}\\s*:\\s*(.+?),?\\s*$`, 'm'))
    if (!m) continue
    // JS-Objektliteral → JSON: unquotierte Schlüssel quoten und einfache
    // Anführungszeichen ersetzen. `languages: { de: "Deutsch" }` ist sonst
    // kein gültiges JSON und fiele still unter den Tisch.
    const literal = m[1].replace(/,\s*$/, '')
      .replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":')
      .replace(/'([^']*)'/g, '"$1"')
    try { out[key] = JSON.parse(literal) }
    catch { console.warn(`⚠ config.js: "${key}" nicht lesbar (${literal}) — ausgelassen`) }
  }
  return out
}

function readHookConfig() {
  if (!existsSync(HOOK_CONFIG)) return null
  return parseHookConfig(readFileSync(HOOK_CONFIG, 'utf8'))
}

// ─── Vorlagen ──────────────────────────────────────────────────────────────
/** `<!--#include name-->` durch frontend/_partials/name.html ersetzen. */
export function expandIncludes(html, depth = 0) {
  if (depth > 5) die('include-Schleife (mehr als 5 Ebenen tief)')
  return html.replace(/<!--#include\s+([\w-]+)\s*-->/g, (_, name) => {
    const p = join(PARTIALS, `${name}.html`)
    if (!existsSync(p)) die(`Baustein fehlt: frontend/_partials/${name}.html`)
    return expandIncludes(readFileSync(p, 'utf8').trim(), depth + 1)
  })
}

/** Punktpfad in den Übersetzungen auflösen ("reg.titel"). */
function lookup(dict, key) {
  return key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), dict)
}

const escapeHtml = (s) => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
const escapeAttr = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

// Enthält der Text Auszeichnung? Geprüft wird auf ein TAG-Muster, nicht bloß
// auf ein "<": Fließtext wie „a < b" wäre sonst plötzlich HTML und der Rest
// der Zeile verschwände im vermeintlichen Tag.
export const looksLikeHtml = (s) => /<\/?[a-zA-Z][^>]*>/.test(String(s))

/**
 * Übersetzungen in die Vorlage stempeln.
 *
 * Vertrag (bewusst eng, damit eine Regex reicht und Fehler auffallen):
 *   <tag … data-i18n="schlüssel">Platzhalter</tag>
 *   <tag … data-i18n="schlüssel" data-i18n-attr="placeholder" …>
 * Enthält der Text HTML (`<`), wird er unescaped eingesetzt — genau wie das
 * frühere `| raw` der Go-Templates. Die Übersetzungsdateien liegen serverseitig
 * und gelten als vertrauenswürdig.
 */
export function stampI18n(html, dict, where = '(Test)') {
  const missing = new Set()

  // 1) Attribute (zuerst: verändert den Tag-Kopf, nicht den Inhalt)
  html = html.replace(
    /<([a-zA-Z][\w-]*)((?:\s+[^<>]*?)?\sdata-i18n="([^"]+)"(?:\s+[^<>]*?)?)>/g,
    (whole, tag, attrs, key) => {
      const attrMatch = attrs.match(/\sdata-i18n-attr="([^"]+)"/)
      if (!attrMatch) return whole
      const val = lookup(dict, key)
      if (val === undefined) { missing.add(key); return whole }
      const name = attrMatch[1]
      const re = new RegExp(`\\s${name}="[^"]*"`)
      const set = ` ${name}="${escapeAttr(val)}"`
      return `<${tag}${re.test(attrs) ? attrs.replace(re, set) : attrs + set}>`
    })

  // 2) Elementinhalte
  html = html.replace(
    /<([a-zA-Z][\w-]*)((?:\s+[^<>]*?)?\sdata-i18n="([^"]+)"(?:\s+[^<>]*?)?)>([\s\S]*?)<\/\1>/g,
    (whole, tag, attrs, key, _old) => {
      if (/\sdata-i18n-attr="/.test(attrs)) return whole   // reine Attribut-Übersetzung
      const val = lookup(dict, key)
      if (val === undefined) { missing.add(key); return whole }
      const text = String(val)
      if (new RegExp(`</${tag}\\b`, 'i').test(text)) {
        die(`Übersetzung "${key}" enthält </${tag}> — das zerlegt die Vorlage.\n`
          + `  Anderes Umschließungselement in ${where} wählen.`)
      }
      return `<${tag}${attrs}>${looksLikeHtml(text) ? text : escapeHtml(text)}</${tag}>`
    })

  return { html, missing: [...missing] }
}

// ─── Lauf ──────────────────────────────────────────────────────────────────
// Nur bei direktem Aufruf; die Helfer oben sind exportiert und werden getestet.
const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) main()

function main() {
if (!existsSync(SRC)) die(`Quellordner fehlt: ${SRC}`)
const defaultLangFile = join(I18N_DIR, 'de.json')
if (!existsSync(defaultLangFile)) die(`Übersetzungen fehlen: ${defaultLangFile}`)
const de = JSON.parse(readFileSync(defaultLangFile, 'utf8'))

const cfg = readHookConfig()
const changed = []
const put = (dest, content) => {
  const old = existsSync(dest) ? readFileSync(dest, 'utf8') : null
  if (old === content) return false
  if (!CHECK) { mkdirSync(dirname(dest), { recursive: true }); writeFileSync(dest, content) }
  return true
}

// 1) config.json aus pb_hooks/config.js. Sie ist abgeleitet und deshalb (wie
//    config.js selbst) nicht im Git — sie entsteht bei jedem Lauf neu.
if (cfg) {
  const json = JSON.stringify(cfg, null, 2) + '\n'
  if (put(join(OUT, 'config.json'), json)) changed.push('config.json')
} else {
  console.warn('⚠ pb_hooks/config.js nicht gefunden — config.json bleibt unverändert')
}

// 2) Seiten — ERST alle übersetzen, DANN schreiben. Andersherum hinterließe
//    ein fehlender Schlüssel einen halb aktualisierten pb_public-Ordner,
//    und weil `npm start` diesen Generator vorschaltet, wäre das genau der
//    Moment, in dem niemand hinschaut.
const pages = readdirSync(SRC).filter(f => f.endsWith('.html'))
if (!pages.length) die('keine Vorlagen in frontend/')
const rendered = []
const allMissing = new Set()
for (const page of pages) {
  const expanded = expandIncludes(readFileSync(join(SRC, page), 'utf8'))
  const { html, missing } = stampI18n(expanded, de, `frontend/${page}`)
  missing.forEach(k => allMissing.add(k))
  const banner = '<!-- ERZEUGT von tools/build-pages.mjs aus frontend/' + page
    + ' — NICHT hier ändern.\n     Texte stehen in pb_public/i18n/*.json, Struktur in frontend/. -->\n'
  rendered.push([page, banner + html])
}
if (allMissing.size) {
  die(`Übersetzungen fehlen in de.json:\n  ${[...allMissing].sort().join('\n  ')}\n`
    + '  (Nichts geschrieben — die bisherigen Seiten bleiben unverändert.)')
}
for (const [page, html] of rendered) {
  if (put(join(OUT, page), html)) changed.push(page)
}

// 4) Andere Sprachen gegen Deutsch prüfen (nur Warnung — eine unvollständige
//    Übersetzung fällt zur Laufzeit auf Deutsch zurück, das ist verkraftbar).
const flatKeys = (o, p = '') => Object.entries(o).flatMap(([k, v]) =>
  (v && typeof v === 'object' && !Array.isArray(v)) ? flatKeys(v, `${p}${k}.`) : [`${p}${k}`])
const deKeys = new Set(flatKeys(de))
for (const f of readdirSync(I18N_DIR).filter(f => f.endsWith('.json') && f !== 'de.json')) {
  const other = new Set(flatKeys(JSON.parse(readFileSync(join(I18N_DIR, f), 'utf8'))))
  const gaps = [...deKeys].filter(k => !other.has(k))
  if (gaps.length) console.warn(`⚠ ${f}: ${gaps.length} Schlüssel fehlen (Rückfall auf Deutsch): ${gaps.slice(0, 5).join(', ')}${gaps.length > 5 ? ' …' : ''}`)
}

// ─── Bericht ───────────────────────────────────────────────────────────────
if (CHECK) {
  if (changed.length) {
    console.error(`\x1b[33m✗ ${changed.length} Datei(en) veraltet:\x1b[0m`)
    for (const c of changed) console.error(`    pb_public/${c}`)
    console.error('  → node tools/build-pages.mjs')
    process.exit(1)
  }
  console.log('\x1b[32m✓ Seiten aktuell\x1b[0m')
} else if (changed.length) {
  console.log(`\x1b[32m✓ ${changed.length} Datei(en) erzeugt:\x1b[0m`)
  for (const c of changed) console.log(`    pb_public/${c}`)
} else {
  console.log('\x1b[32m✓ nichts zu tun — Seiten sind aktuell\x1b[0m')
}
}   // main
