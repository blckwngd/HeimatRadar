#!/usr/bin/env node
// build-pages.mjs — erzeugt die auslieferbaren Seiten aus frontend/.
//
// WARUM ES DIESEN SCHRITT GIBT
// Die Seiten sollen drei Dinge gleichzeitig können:
//   1. ohne JavaScript sauberes DEUTSCH zeigen (Flyer-Publikum, Druck, Suche),
//   2. die Sprache dynamisch wechseln,
//   3. von Organisator:innen angepasst werden, OHNE dass sie HTML anfassen.
//
// Das Deutsche steht fertig in den Vorlagen, und DER DEUTSCHE SATZ IST DER
// ÜBERSETZUNGSSCHLÜSSEL — Ajnas i18n-Modell, das die Seiten zur Laufzeit über
// inc/heimatradar/vendor/i18n.js benutzen. Dieser Generator
//   • setzt die Bausteine ein (<!--#include name-->),
//   • wendet lang/de.js an, falls vorhanden: deutsche UMFORMULIERUNGEN je
//     Veranstaltung (Datum im Titel, eigener Datenschutzhinweis …). Original
//     → neuer Text, die Vorlage bleibt unberührt,
//   • erzeugt config.json aus den Voreinstellungen und pb_hooks/config.js,
//   • warnt, welche deutschen Sätze in lang/en.js noch keine Übersetzung haben.
//
// AUSGABE IST STATISCH. Kein Server-Rendering, keine Template-Engine im
// Betrieb. PocketBase liefert pb_public/ von sich aus aus; derselbe Ordner
// läuft aber genauso auf jedem Webspace, CDN oder GitHub Pages — dann zeigt
// `pocketbase_uri` in config.json auf die PocketBase-Instanz.
//
// Aufruf:
//   node tools/build-pages.mjs           # erzeugen
//   node tools/build-pages.mjs --check   # nur prüfen (Exit 1 = veraltet)

import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, rmSync, lstatSync, readlinkSync, symlinkSync, unlinkSync } from 'node:fs'
import { dirname, resolve, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = join(ROOT, 'frontend')
const PARTIALS = join(SRC, '_partials')
const OUT = join(ROOT, 'pocketbase', 'pb_public')
const DOMAINS = join(ROOT, 'pocketbase', 'domains')
const LANG_DIR = join(OUT, 'inc', 'heimatradar', 'lang')
const HOOK_CONFIG = join(ROOT, 'pocketbase', 'pb_hooks', 'config.js')
const CHECK = process.argv.includes('--check')

// Der Agent benutzt diese Datei als Bibliothek; dort darf ein Fehler in einer
// Vorlage nicht den ganzen Dienst beenden.
const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
const die = (msg) => {
  if (!invokedDirectly) throw new Error(msg)
  console.error(`\x1b[31m✗ ${msg}\x1b[0m`); process.exit(1)
}

// ─── Konfiguration ─────────────────────────────────────────────────────────
// Technische Vorgaben der Website. pb_hooks/config.js darf sie übersteuern, muss
// es aber nicht geben. Termin, Ort und Kontakt gehören zum einzelnen Flohmarkt
// und kommen aus dem Assistenten (agents/markets.mjs, siteConfig).
// Zugleich die POSITIVLISTE dessen, was aus config.js in den Browser gelangt.
export const SITE_DEFAULTS = {
  pocketbase_uri: '',
  languages: { de: 'Deutsch', en: 'English', tr: 'Türkçe', pl: 'Polski', uk: 'Українська' },
  initial_zoom: 15,
  requireEntryValidation: true,
  enable_entry_edit: true,
  enable_clustering: true,
  cluster_radius: 45,
  cluster_max_zoom: 18,
}

/**
 * Platzhalter, die in übersetzbaren Texten aus der Konfiguration gefüllt werden.
 * Name im Text → Schlüssel in config.js.
 *
 * NUR DIESE. Ein unbekanntes `{etwas}` bleibt unangetastet — `{staende}` und
 * `{orte}` in der Zusammenfassung setzt erst der Browser ein, und ein Generator,
 * der alles Geklammerte anfasst, würde sie leeren.
 */
export const TEXT_PLATZHALTER = {
  markt: 'market_name',
  datum: 'event_datum',
  zeit: 'event_zeit',
  gebiet: 'event_gebiet',
  ort: 'event_ort',
  plz: 'event_plz',
  land: 'event_land',
  mail: 'kontakt_mail',
  telefon: 'kontakt_telefon',
  verantwortlich: 'kontakt_verantwortlich',
}

/** Die Werte zu den Platzhaltern oben, aus einer gelesenen config.js. */
export function textWerte(cfg) {
  const werte = {}
  for (const [name, key] of Object.entries(TEXT_PLATZHALTER)) {
    if (cfg && cfg[key] !== undefined && cfg[key] !== null) werte[name] = String(cfg[key])
  }
  // Ältere config.js ohne dieses Feld: lieber die Kontaktadresse nennen als
  // einen leeren Platzhalter im Datenschutzhinweis stehen lassen.
  if (!werte.verantwortlich && werte.mail) werte.verantwortlich = werte.mail
  return werte
}

/**
 * config.js lesen, ohne sie auszuführen (sie ist für PocketBases JSVM gedacht,
 * nicht für Node). Deckt String, Zahl, Bool, Array und flaches Objekt ab —
 * mehr steht in dieser Datei nicht.
 */
export function parseHookConfig(text, keys = Object.keys(SITE_DEFAULTS)) {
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

export function readHookConfig() {
  return { ...SITE_DEFAULTS, ...(existsSync(HOOK_CONFIG) ? parseHookConfig(readFileSync(HOOK_CONFIG, 'utf8')) : {}) }
}

/** config.json der Startseite schreiben, falls sie sich ändert. */
export function writeConfigJson(cfg, outDir = OUT) {
  const dest = join(outDir, 'config.json'), json = JSON.stringify(cfg, null, 2) + '\n'
  if (existsSync(dest) && readFileSync(dest, 'utf8') === json) return false
  writeFileSync(dest, json, { mode: 0o644 })
  return true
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

// ─── Texte ─────────────────────────────────────────────────────────────────
const escapeHtml = (s) => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
const escapeAttr = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const unescape = (s) => String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
const norm = (s) => String(s).replace(/\s+/g, ' ').trim()

// Enthält der Text Auszeichnung? Geprüft wird auf ein TAG-Muster, nicht bloß
// auf ein "<": Fließtext wie „a < b" wäre sonst plötzlich HTML und der Rest
// der Zeile verschwände im vermeintlichen Tag. Gleiche Regel wie in i18n.js.
export const looksLikeHtml = (s) => /<\/?[a-zA-Z][^>]*>/.test(String(s))

/**
 * Der Übersetzungsschlüssel eines markierten Elements: sein sichtbarer Text —
 * dasselbe, was i18n.js im Browser aus `textContent` gewinnt. Ein
 * ausdrückliches data-i18n="…" geht vor.
 */
const keyOf = (explicit, inner) => explicit || norm(unescape(inner.replace(/<[^>]+>/g, '')))

// Vertrag (bewusst eng, damit eine Regex reicht und Fehler auffallen):
//   <tag … data-i18n>Deutscher Text</tag>                    Inhalt
//   <tag … placeholder="…" data-i18n-attr="placeholder" …>   Attribut
const RE_CONTENT = /<([a-zA-Z][\w-]*)((?:\s+[^<>]*?)?\sdata-i18n(?:="([^"]*)")?(?:\s+[^<>]*?)?)>([\s\S]*?)<\/\1>/g
const RE_ATTR = /<([a-zA-Z][\w-]*)((?:\s+[^<>]*?)?\sdata-i18n-attr="([^"]+)"(?:\s+[^<>]*?)?)>/g

/** Alle Schlüssel einer fertigen Seite — für den Abgleich mit lang/en.js. */
export function sammleSchluessel(html) {
  const keys = new Set()
  for (const m of html.matchAll(RE_CONTENT)) keys.add(keyOf(m[3], m[4]))
  for (const m of html.matchAll(RE_ATTR)) {
    for (const attr of m[3].split(/\s+/).filter(Boolean)) {
      const val = m[2].match(new RegExp(`\\s${attr}="([^"]*)"`))
      if (val) keys.add(unescape(val[1]))
    }
  }
  return keys
}

/**
 * Deutsche Umformulierungen aus lang/de.js anwenden (Original → neuer Text).
 * Enthält der neue Text HTML, wird er unescaped eingesetzt; die Datei liegt
 * serverseitig und gilt als vertrauenswürdig.
 *
 * Danach ist der NEUE Satz der Schlüssel — auch für lang/en.js. Das ist Ajnas
 * Preis für Klartext-Schlüssel: Wer einen deutschen Satz ändert, trägt die
 * englische Fassung unter dem neuen Satz nach (der Lauf warnt darauf hin).
 */
export function umformulieren(html, dict, where = '(Test)') {
  html = html.replace(RE_ATTR, (whole, tag, attrs, namen) => {
    let neueAttrs = attrs
    for (const name of namen.split(/\s+/).filter(Boolean)) {
      neueAttrs = neueAttrs.replace(new RegExp(`\\s${name}="([^"]*)"`), (alt, wert) => {
        const neu = dict[unescape(wert)]
        return neu === undefined ? alt : ` ${name}="${escapeAttr(neu)}"`
      })
    }
    return `<${tag}${neueAttrs}>`
  })
  html = html.replace(RE_CONTENT, (whole, tag, attrs, explicit, inner) => {
    const neu = dict[keyOf(explicit, inner)]
    if (neu === undefined) return whole
    const text = String(neu)
    if (new RegExp(`</${tag}\\b`, 'i').test(text)) {
      die(`Umformulierung in lang/de.js enthält </${tag}> — das zerlegt die Vorlage.\n`
        + `  Anderes Umschließungselement in ${where} wählen.`)
    }
    return `<${tag}${attrs}>${looksLikeHtml(text) ? text : escapeHtml(text)}</${tag}>`
  })
  return html
}

/**
 * Konfigurationswerte in die markierten Texte einsetzen — und dabei den
 * Übersetzungsschlüssel festschreiben.
 *
 * DAS IST DER EIGENTLICHE TRICK. Ein Element wie
 *
 *   <p data-i18n>am {datum}, {zeit}, in {gebiet}</p>
 *
 * wird zu
 *
 *   <p data-i18n="am {datum}, {zeit}, in {gebiet}">am 30.05.2026, 9-16 Uhr, in …</p>
 *
 * Damit stimmt beides gleichzeitig, was sich sonst ausschliesst:
 *
 *   • OHNE JavaScript steht der fertige deutsche Satz in der Seite — kein
 *     Platzhalter blitzt auf, nichts muss nachgeladen werden.
 *   • Der SCHLÜSSEL bleibt der Satz mit Platzhaltern. Er ändert sich also
 *     nicht, wenn der Termin wechselt oder eine andere Installation andere
 *     Werte hat, und lang/en.js passt weiterhin.
 *
 * Angefasst werden nur Elemente, deren Text einen BEKANNTEN Platzhalter
 * enthält; alles andere bleibt Zeichen für Zeichen, wie es war.
 *
 * ATTRIBUTE BLEIBEN AUSSEN VOR (`data-i18n-attr`): dort ist der Attributwert
 * selbst der Schlüssel, es gibt keine zweite Stelle für den Urzustand. Ein
 * Platzhalter in einem Attribut würde den Schlüssel mitverändern — genau das,
 * was hier verhindert werden soll.
 */
export function einsetzenAusKonfig(html, werte, where = '(Test)') {
  // OHNE `g`: `test()` auf einer globalen Regex merkt sich `lastIndex`, und der
  // zweite Aufruf fängt dann mitten im Text an. Gefüllt wird unten mit einer
  // eigenen, globalen Fassung.
  const namen = Object.keys(TEXT_PLATZHALTER).join('|')
  const bekannt = new RegExp(`\\{(${namen})\\}`)
  const bekanntAlle = new RegExp(`\\{(${namen})\\}`, 'g')
  const fehlend = new Set()

  const fuellen = (text) => String(text).replace(bekanntAlle, (ganz, name) => {
    const v = werte?.[name]
    if (v === undefined || v === '') { fehlend.add(name); return ganz }
    return String(v)
  })

  const out = html.replace(RE_CONTENT, (whole, tag, attrs, explicit, inner) => {
    // Der Schlüssel, den der Browser später bildet: sichtbarer Text ohne Tags.
    const key = keyOf(explicit, inner)
    if (!bekannt.test(key) && !bekannt.test(inner)) return whole
    const gefuellt = fuellen(inner)
    if (gefuellt === inner) return whole
    // Schlüssel ausdrücklich hinschreiben — sonst nimmt der Browser den
    // GEFÜLLTEN Text als Schlüssel, und die Übersetzung griffe nie.
    //
    // `|$` im Lookahead ist nicht Zierde: bei `<p data-i18n>` endet die
    // Attributgruppe GENAU hinter `data-i18n` (das `>` steht ausserhalb), und
    // ohne diesen Zweig blieb der Schlüssel ungeschrieben — der Text war
    // gefüllt, die Übersetzung aber tot. Ein Test hat es gefunden.
    const neueAttrs = explicit !== undefined
      ? attrs.replace(/\sdata-i18n="[^"]*"/, ` data-i18n="${escapeAttr(key)}"`)
      : attrs.replace(/\sdata-i18n(?=[\s>]|$)/, ` data-i18n="${escapeAttr(key)}"`)
    return `<${tag}${neueAttrs}>${gefuellt}</${tag}>`
  })

  if (fehlend.size) {
    console.warn(`⚠ ${where}: Platzhalter ohne Wert in config.js — der Satz bleibt lückenhaft: `
      + [...fehlend].map(n => `{${n}} (${TEXT_PLATZHALTER[n]})`).join(', '))
  }
  return out
}

/** Angebotene Sprachen an <html> schreiben — i18n.js braucht sie vor config.json. */
export function sprachenEintragen(html, languages) {
  const codes = Object.keys(languages || {}).filter(c => /^[a-z]{2}$/.test(c))
  return codes.length ? html.replace(/<html\b/, `<html data-languages="${codes.join(',')}"`) : html
}

/** lang/<code>.js laden (ESM mit `export const texte`), fehlend → null. */
async function ladeKatalog(code) {
  const file = join(LANG_DIR, `${code}.js`)
  if (!existsSync(file)) return null
  try {
    const mod = await import(pathToFileURL(file).href)
    const texte = mod?.texte || mod?.default
    if (!texte || typeof texte !== 'object') die(`${file}: erwartet \`export const texte = { … }\``)
    return texte
  } catch (err) { die(`${file} nicht ladbar: ${err.message}`) }
}

/** Eine Vorlage fertig rendern (Bausteine, Umformulierungen, Konfiguration, Sprachen). */
function renderPage(page, cfg, deUeber, keys = null) {
  let html = expandIncludes(readFileSync(join(SRC, page), 'utf8').replace(/\r\n/g, '\n'))
  if (deUeber) html = umformulieren(html, deUeber, `frontend/${page}`)
  if (keys) sammleSchluessel(html).forEach(k => keys.add(k))
  // NACH der Umformulierung: so darf auch ein umformulierter deutscher Satz
  // Platzhalter enthalten.
  if (cfg.market) html = einsetzenAusKonfig(html, textWerte(cfg), `frontend/${page}`)
  html = sprachenEintragen(html, cfg.languages)
  const banner = '<!-- ERZEUGT von tools/build-pages.mjs aus frontend/' + page
    + ' — NICHT hier ändern.\n     Struktur und deutsche Texte stehen in frontend/, Übersetzungen in'
    + ' inc/heimatradar/lang/. -->\n'
  return banner + html
}

const templates = () => readdirSync(SRC).filter(f => f.endsWith('.html'))

/** Seiten, die es nur an der Wurzel gibt. */
const ROOT_ONLY = new Set(['start.html', 'flohmaerkte.html'])

/**
 * Was an der Wurzel liegt: Datei → Vorlage. Die Startseite steht dort auch unter
 * den Namen der Flohmarkt-Seiten: Gibt es nur einen Flohmarkt, leitet sie auf
 * dessen Seite weiter, sonst zeigt sie die Auswahl. So bleiben alte Adressen
 * wie /karte.html auf Flyern gültig.
 */
export const ROOT_PAGES = {
  'login.html': 'login.html', 'flohmaerkte.html': 'flohmaerkte.html', 'einstellungen.html': 'einstellungen.html',
  'impressum.html': 'impressum.html', 'datenschutz.html': 'datenschutz.html', 'passwort.html': 'passwort.html',
  ...Object.fromEntries(['index', 'karte', 'registrierung', 'registriert', 'druck', 'konto', 'orga', 'freigabe']
    .map(n => [n + '.html', 'start.html'])),
}

/** Deutsche Umformulierungen aus lang/de.js, null ohne Datei. */
export const loadWordings = () => ladeKatalog('de')

/** Bibliothek und Symbol liegen EINMAL an der Wurzel, die Seiten eine Ebene tiefer. */
export const eineEbeneTiefer = (html) =>
  html.replace(/\b(src|href)="(inc\/|favicon\.ico")/g, '$1="../$2')

/**
 * Die Seiten eines Flohmarkts nach pb_public/<slug>/ schreiben.
 * Aufgerufen vom Agenten: beim Start für alle, sonst nach jeder Änderung.
 * @returns {number} geschriebene Dateien
 */
export function writeMarketPages(slug, cfg, wordings = null, outDir = OUT) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) throw new Error(`ungültiger Slug: ${slug}`)
  // ERST alles rendern, DANN schreiben — wie beim Hauptlauf unten.
  const files = templates().filter(p => !ROOT_ONLY.has(p))
    .map(p => [p, eineEbeneTiefer(renderPage(p, cfg, wordings))])
  files.push(['config.json', JSON.stringify(cfg, null, 2) + '\n'])
  const dir = join(outDir, slug)
  mkdirSync(dir, { recursive: true, mode: 0o755 })
  let written = 0
  for (const [name, content] of files) {
    const dest = join(dir, name)
    if (existsSync(dest) && readFileSync(dest, 'utf8') === content) continue
    writeFileSync(dest, content, { mode: 0o644 })
    written++
  }
  return written
}

/** Seitenordner eines Flohmarkts entfernen — nur, wenn er wirklich einer ist. */
export function removeMarketPages(slug, outDir = OUT) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) throw new Error(`ungültiger Slug: ${slug}`)
  const dir = join(outDir, slug)
  let owner = null
  try { owner = JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8')).market } catch { return false }
  if (owner !== slug) return false
  rmSync(dir, { recursive: true, force: true })
  return true
}

/**
 * Eigene Domains: pocketbase/domains/<domain> verweist auf den Seitenordner des
 * Flohmarkts. Der Webserver findet darüber die Seiten und holt nur für Namen,
 * die hier liegen, ein Zertifikat (deploy/Caddyfile.domains.template). So
 * braucht eine neue Domain keine Änderung am Webserver.
 * @param {Map<string,string>} wanted Domain → Slug
 */
export function linkDomains(wanted, dir = DOMAINS, outDir = OUT) {
  if (!wanted.size && !existsSync(dir)) return
  mkdirSync(dir, { recursive: true, mode: 0o755 })
  const target = (slug) => join(outDir, slug)
  for (const name of readdirSync(dir)) {
    const link = join(dir, name)
    if (!lstatSync(link).isSymbolicLink()) continue   // nicht von hier
    const slug = wanted.get(name)
    if (!slug || resolve(readlinkSync(link)) !== resolve(target(slug))) unlinkSync(link)
  }
  for (const [domain, slug] of wanted) {
    const link = join(dir, domain)
    if (!existsSync(link)) symlinkSync(target(slug), link, 'junction')   // Art zählt nur unter Windows
  }
}

// ─── Lauf ──────────────────────────────────────────────────────────────────
// Nur bei direktem Aufruf; die Helfer oben sind exportiert und werden getestet.
if (invokedDirectly) await main()

async function main() {
if (!existsSync(SRC)) die(`Quellordner fehlt: ${SRC}`)
const deUeber = await ladeKatalog('de')     // optional: Umformulierungen
// Alle vorhandenen Übersetzungen, zum Abgleich mit den Seiten.
const kataloge = {}
for (const f of readdirSync(LANG_DIR)) {
  const code = f.match(/^([a-z]{2})\.js$/)?.[1]
  if (code && code !== 'de') kataloge[code] = await ladeKatalog(code)
}

const cfg = readHookConfig()
const changed = []
const put = (dest, content) => {
  const old = existsSync(dest) ? readFileSync(dest, 'utf8') : null
  // Zeilenenden egal: Git (autocrlf) checkt je nach Rechner CRLF aus, erzeugt wird LF.
  if (old !== null && old.replace(/\r\n/g, '\n') === content.replace(/\r\n/g, '\n')) return false
  if (!CHECK) { mkdirSync(dirname(dest), { recursive: true }); writeFileSync(dest, content) }
  return true
}

// 1) config.json. Abgeleitet und deshalb nicht im Git.
if (put(join(OUT, 'config.json'), JSON.stringify(cfg, null, 2) + '\n')) changed.push('config.json')

// 2) Seiten der Wurzel — ERST alle rendern, DANN schreiben: Ein Abbruch
//    hinterlässt so keinen halb aktualisierten Ordner. Die Seiten der einzelnen
//    Flohmärkte schreibt der Agent.
const keys = new Set()
for (const page of templates()) renderPage(page, cfg, deUeber, keys)
const rendered = Object.entries(ROOT_PAGES).map(([page, template]) => [page, renderPage(template, cfg, deUeber)])
for (const [page, html] of rendered) {
  if (put(join(OUT, page), html)) changed.push(page)
}

// 3) Übersetzungen gegen die Seiten prüfen (nur Warnung — ein fehlender Eintrag
//    zeigt zur Laufzeit den deutschen Satz, das ist verkraftbar). JS-gebaute
//    Texte sieht dieser Abgleich nicht; dafür gibt es im Browser
//    `ajnaFehlendeTexte()`.
for (const code of Object.keys(cfg?.languages || {})) {
  if (code !== 'de' && !kataloge[code]) console.warn(`⚠ config.js bietet „${code}" an, aber lang/${code}.js fehlt`)
}
for (const [code, texte] of Object.entries(kataloge)) {
  const gaps = [...keys].filter(k => !(k in texte))
  if (gaps.length) {
    console.warn(`⚠ lang/${code}.js: ${gaps.length} Satz/Sätze der Seiten ohne Übersetzung (Rückfall auf Deutsch):`)
    for (const g of gaps) console.warn(`    ${JSON.stringify(g.length > 90 ? g.slice(0, 90) + '…' : g)}`)
  }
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
