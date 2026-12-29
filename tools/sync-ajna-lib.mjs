#!/usr/bin/env node
// sync-ajna-lib.mjs — Ajnas Client-Bibliothek nach HeimatRadar übernehmen.
//
// HeimatRadar hält ZWEI Kopien von Ajnas Bibliothek, und zwar mit Absicht:
//
//   • agents/vendor/ajna/            — ESM, für den Node-Agenten. Wortgleich.
//   • pocketbase/pb_public/inc/…/    — Browser-Port fürs Frontend. Nutzt das
//     globale `PocketBase` aus pocketbase.umd.js statt eines ESM-Imports,
//     damit die Seiten ohne Build-Schritt auskommen.
//   • …/inc/heimatradar/vendor/      — wortgleiche ESM-Kopien für den Browser
//     (<script type="module">), derzeit i18n.js.
//   • pocketbase/pb_hooks/            — Ajnas Server-Hooks für den Eigenbetrieb,
//     wortgleich; HeimatRadars eigene Hooks (frontend.pb.js, config*.js)
//     stehen daneben. Das Schema dazu: tools/snapshot-ajna-schema.mjs.
//
// Von Hand kopiert driften die beiden weg (real passiert: knapp 300 Zeilen in
// zwei Monaten). Dieses Skript macht daraus einen reproduzierbaren Schritt und
// schreibt in jede erzeugte Datei, aus welchem Ajna-Commit sie stammt.
//
// GRUNDREGEL: Der Browser-Port ist ERZEUGT, nicht gepflegt. Wer dort etwas von
// Hand ändert, verliert es beim nächsten Lauf. Änderungen gehören in die
// Ajna-Quelle — oder, wenn sie WIRKLICH nur den Browser betreffen, als Regel
// in BROWSER_RULES hier unten.
//
// Jede Regel muss GENAU EINMAL greifen. Tut sie das nicht, bricht das Skript
// ab, statt eine halb übersetzte Datei zu schreiben: Ändert Ajna eine der
// gepatchten Stellen, soll das auffallen und nicht still kaputtgehen.
//
// Aufruf:
//   node tools/sync-ajna-lib.mjs            # übernehmen
//   node tools/sync-ajna-lib.mjs --check    # nur prüfen (Exit 1 = veraltet)
//   AJNA_SRC=../Ajna node tools/sync-ajna-lib.mjs

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const AJNA = path.resolve(ROOT, process.env.AJNA_SRC || '../Ajna')
const SRC = path.join(AJNA, 'client', 'core')
const CHECK = process.argv.includes('--check')

// Was der Agent (ESM/Node) braucht. AjnaManager zieht AjnaClient,
// ServerRegistry UND PrivacyPolicy nach — fehlt eine davon, stirbt der Import.
// Die Liste wird unten gegen die echten Imports geprüft, damit ein neuer
// Ajna-Import nicht unbemerkt durchrutscht.
const VENDOR = ['AjnaClient.js', 'AjnaManager.js', 'ServerRegistry.js', 'PrivacyPolicy.js', 'aktionsReichweite.js', 'anchors.js']
const VENDOR_DIR = path.join(ROOT, 'agents', 'vendor', 'ajna')

const BROWSER_OUT = path.join(ROOT, 'pocketbase', 'pb_public', 'inc', 'heimatradar', 'AjnaClient.js')

// ─── Übersetzungsregeln ESM → Browser ──────────────────────────────────────
const BROWSER_RULES = [
  {
    why: 'pocketbase.umd.js legt den Client als Global ab — kein ESM-Import.',
    find: "import PocketBase, { LocalAuthStore } from 'pocketbase'\n",
    replace: '// `PocketBase` kommt global aus pocketbase.umd.js (siehe Kopf oben).\n',
  },
  {
    why: 'Das UMD-Bundle exportiert NUR den Client; LocalAuthStore ist dort nicht '
       + 'erreichbar. Ohne zweites Argument legt PocketBase selbst einen Store an '
       + '— für HeimatRadar mit genau einem Server ist das das richtige Verhalten.',
    find: '      const storageKey = opts.authStorageKey ?? `ajna_auth_${this.id}`\n'
        + '      this.pb = new PocketBase(opts.url, new LocalAuthStore(storageKey))\n',
    replace: '      // Kein LocalAuthStore im UMD-Bundle → PocketBase legt selbst einen\n'
           + '      // mit Default-Schlüssel an. HeimatRadar spricht nur einen Server,\n'
           + '      // ein eigener Schlüssel pro Server wäre also ohne Wirkung.\n'
           + '      this.pb = new PocketBase(opts.url)\n',
  },
  {
    why: 'Klassisches Script, kein Modul — der Name muss global werden.',
    find: 'export class AjnaClient {',
    replace: 'class AjnaClient {',
  },
]

// Geschwister-Module, die AjnaClient.js importiert. Der Browser-Port ist EIN
// klassisches Script, also werden sie eingebettet — jedes in einer eigenen
// Funktion, damit seine Hilfsfunktionen nicht global werden.
function inlineSiblings(text) {
  return text.replace(/^import\s*\{([^}]*)\}\s*from\s+'\.\/([^']+)'[^\n]*\n/gm, (_, names, file) => {
    const src = fs.readFileSync(path.join(SRC, file), 'utf8')
    if (/^\s*import\s/m.test(src) || /^export\s+(default|\{|\*)/m.test(src)) {
      die(`${file} lässt sich nicht einbetten (eigene Imports oder Sammel-Exporte).\n`
        + '  → inlineSiblings() in tools/sync-ajna-lib.mjs erweitern.')
    }
    const body = src.replace(/^export\s+/gm, '').trimEnd()
    const list = names.trim().replace(/\s+as\s+/g, ': ')
    const own = names.split(',').map(n => n.trim().split(/\s+as\s+/)[0]).filter(Boolean).join(', ')
    return `// Eingebettet aus Ajna client/core/${file}\n`
      + `const { ${list} } = (() => {\n${body}\nreturn { ${own} }\n})()\n`
  })
}

const BROWSER_TAIL = '\nif (typeof window !== \'undefined\') window.AjnaClient = AjnaClient\n'

// ─── Hilfen ────────────────────────────────────────────────────────────────
function die(msg) { console.error(`\x1b[31m✗ ${msg}\x1b[0m`); process.exit(1) }

function ajnaCommit() {
  try {
    const hash = execFileSync('git', ['-C', AJNA, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim()
    const dirty = execFileSync('git', ['-C', AJNA, 'status', '--porcelain', '--', 'client/core', 'pocketbase/pb_hooks'], { encoding: 'utf8' }).trim()
    return hash + (dirty ? ' (+ nicht eingecheckte Änderungen)' : '')
  } catch { return 'unbekannt' }
}

const banner = (file, commit, extra = '') =>
  `// ERZEUGT von tools/sync-ajna-lib.mjs — NICHT von Hand ändern.\n`
  + `// Quelle: Ajna client/core/${file} @ ${commit}\n`
  + (extra ? `// ${extra}\n` : '')
  + `//\n`

/** Imports einer Quelldatei, die auf Geschwister im selben Ordner zeigen. */
function localImports(text) {
  return [...text.matchAll(/^import[^\n]*from\s+'\.\/([^']+)'/gm)].map(m => m[1])
}

/** Schreibt nur, wenn sich etwas ändert. @returns {boolean} geändert? */
function put(dest, content) {
  const old = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8') : null
  // Zeilenenden egal: Git (autocrlf) checkt je nach Rechner CRLF aus, erzeugt wird LF.
  if (old !== null && old.replace(/\r\n/g, '\n') === content.replace(/\r\n/g, '\n')) return false
  if (!CHECK) {
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.writeFileSync(dest, content)
  }
  return true
}

// ─── Lauf ──────────────────────────────────────────────────────────────────
if (!fs.existsSync(SRC)) {
  die(`Ajna-Quelle nicht gefunden: ${SRC}\n  AJNA_SRC setzen, z. B. AJNA_SRC=../Ajna`)
}
const commit = ajnaCommit()
const changed = []

// 1) Wortgleiche ESM-Kopien für den Agenten.
for (const file of VENDOR) {
  const src = path.join(SRC, file)
  if (!fs.existsSync(src)) die(`fehlt in der Ajna-Quelle: ${file}`)
  const text = fs.readFileSync(src, 'utf8')

  // Neue Geschwister-Imports auf der Ajna-Seite würden den Agenten beim Start
  // zerlegen ("Cannot find module") — lieber hier laut werden.
  for (const dep of localImports(text)) {
    if (!VENDOR.includes(dep)) {
      die(`${file} importiert './${dep}', das steht nicht in VENDOR.\n`
        + `  → in tools/sync-ajna-lib.mjs zur Liste hinzufügen und erneut laufen lassen.`)
    }
  }
  if (put(path.join(VENDOR_DIR, file), banner(file, commit) + text)) changed.push(`agents/vendor/ajna/${file}`)
}

// 2) Browser-Port erzeugen.
let browser = fs.readFileSync(path.join(SRC, 'AjnaClient.js'), 'utf8')
for (const rule of BROWSER_RULES) {
  const hits = browser.split(rule.find).length - 1
  if (hits !== 1) {
    die(`Browser-Regel greift ${hits}× statt genau 1× — Ajna hat die Stelle geändert.\n`
      + `  Zweck: ${rule.why}\n`
      + `  Gesucht: ${JSON.stringify(rule.find.slice(0, 90))}…\n`
      + `  → Regel in tools/sync-ajna-lib.mjs an die neue Quelle anpassen.`)
  }
  browser = browser.replace(rule.find, rule.replace)
}
browser = inlineSiblings(browser)
if (/^\s*(import|export)\s/m.test(browser)) {
  die('Im Browser-Port stehen noch import/export-Zeilen — Ajna hat neue eingeführt.\n'
    + '  → Regel in BROWSER_RULES ergänzen.')
}
const browserOut = banner('AjnaClient.js', commit,
  'Browser-Port: globales PocketBase (pocketbase.umd.js) statt ESM-Import, kein Build.')
  + browser + BROWSER_TAIL
if (put(BROWSER_OUT, browserOut)) changed.push(path.relative(ROOT, BROWSER_OUT).replace(/\\/g, '/'))

// 3) Wortgleiche ESM-Kopien für den Browser. Moderne Browser laden ESM direkt
//    (<script type="module">), also braucht es hier keine Regeln — und keine
//    Geschwister-Imports, sonst müssten die mit.
//    i18n.js lädt seinen Katalog relativ zu sich selbst (`../lang/<code>.js`);
//    der Katalog liegt deshalb neben `vendor/` in `lang/` — und er ist
//    HeimatRadars eigener, nicht Ajnas (andere Sätze, gleiches Format).
const BROWSER_ESM = [
  { file: 'i18n.js', dest: path.join(ROOT, 'pocketbase', 'pb_public', 'inc', 'heimatradar', 'vendor', 'i18n.js') },
]
for (const { file, dest } of BROWSER_ESM) {
  const src = path.join(SRC, file)
  if (!fs.existsSync(src)) die(`fehlt in der Ajna-Quelle: ${file}`)
  const text = fs.readFileSync(src, 'utf8')
  const deps = localImports(text)
  if (deps.length) {
    die(`${file} importiert ${deps.map(d => `'./${d}'`).join(', ')} — eine wortgleiche Browser-Kopie\n`
      + '  braucht die Geschwister mit. → BROWSER_ESM in tools/sync-ajna-lib.mjs erweitern.')
  }
  const out = banner(file, commit, 'Wortgleiche ESM-Kopie für <script type="module">; Katalog aus ../lang/<code>.js (HeimatRadars eigener).') + text
  if (put(dest, out)) changed.push(path.relative(ROOT, dest).replace(/\\/g, '/'))
}

// 4) Ajnas Server-Hooks, wortgleich — für den Eigenbetrieb mit eigener
//    PocketBase. Sie brauchen Ajnas Schema; das liefert nicht Ajnas
//    Migrationskette (nicht aus dem Leeren abspielbar), sondern der Abzug aus
//    tools/snapshot-ajna-schema.mjs. Beides zusammen nachziehen, wenn Ajna
//    sich ändert. Dateien, die Ajna nicht mehr hat, bleiben hier liegen —
//    darauf weist der Lauf hin, gelöscht wird nichts von selbst.
const HOOKS_SRC = path.join(AJNA, 'pocketbase', 'pb_hooks')
const HOOKS_DEST = path.join(ROOT, 'pocketbase', 'pb_hooks')
const OWN_HOOKS = ['frontend.pb.js', 'config.js', 'config.example.js']
if (!fs.existsSync(HOOKS_SRC)) die(`Ajna-Hooks nicht gefunden: ${HOOKS_SRC}`)
const ajnaHooks = fs.readdirSync(HOOKS_SRC).filter(f => f.endsWith('.js'))
for (const file of ajnaHooks) {
  const text = fs.readFileSync(path.join(HOOKS_SRC, file), 'utf8')
  const kopf = `// ERZEUGT von tools/sync-ajna-lib.mjs — NICHT von Hand ändern.\n`
    + `// Quelle: Ajna pocketbase/pb_hooks/${file} @ ${commit}\n//\n`
  if (put(path.join(HOOKS_DEST, file), kopf + text)) changed.push(`pocketbase/pb_hooks/${file}`)
}
for (const f of fs.readdirSync(HOOKS_DEST).filter(f => f.endsWith('.js'))) {
  if (!ajnaHooks.includes(f) && !OWN_HOOKS.includes(f)) {
    console.warn(`⚠ pocketbase/pb_hooks/${f} gibt es in Ajna nicht (mehr) — von Hand prüfen und ggf. löschen.`)
  }
}

// ─── Bericht ───────────────────────────────────────────────────────────────
if (CHECK) {
  if (changed.length) {
    console.error(`\x1b[33m✗ ${changed.length} Datei(en) veraltet gegenüber Ajna @ ${commit}:\x1b[0m`)
    for (const c of changed) console.error(`    ${c}`)
    console.error('  → node tools/sync-ajna-lib.mjs')
    process.exit(1)
  }
  console.log(`\x1b[32m✓ Kopien aktuell (Ajna @ ${commit})\x1b[0m`)
} else if (changed.length) {
  console.log(`\x1b[32m✓ ${changed.length} Datei(en) aus Ajna @ ${commit} übernommen:\x1b[0m`)
  for (const c of changed) console.log(`    ${c}`)
} else {
  console.log(`\x1b[32m✓ nichts zu tun — bereits auf Ajna @ ${commit}\x1b[0m`)
}
