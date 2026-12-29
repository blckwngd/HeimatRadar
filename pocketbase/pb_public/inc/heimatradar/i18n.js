// i18n.js — Sprachumschaltung zur Laufzeit, aufgesetzt auf Ajnas i18n-Modul.
//
// DER DEUTSCHE SATZ IST DER SCHLÜSSEL (siehe vendor/i18n.js, Kopf). Die
// Vorlagen in frontend/ enthalten fertiges Deutsch; übersetzbare Stellen sind
// nur MARKIERT:
//
//   <h1 data-i18n>Willkommen beim Hof- und Gartenflohmarkt</h1>
//   <input placeholder="Nr." data-i18n-attr="placeholder">
//
// Der Katalog lang/en.js ordnet deutschen Sätzen englische zu — dasselbe
// Format wie Ajnas client/lang/en.js, und `t()` ist Ajnas `t()`. JS-gebaute
// Texte (Popups, Zusammenfassung) rufen es über `HR_I18N.t()` auf.
//
// Ohne JavaScript bleibt alles Deutsch, es steht ja im HTML. Und für Deutsch
// wird auch MIT JavaScript nichts geladen und nichts neu gezeichnet — kein
// Aufblitzen von Platzhaltern.
//
// Ein Modul, kein klassisches Script: Es läuft nach dem Parsen der Seite, das
// Dokument steht also beim ersten Durchlauf. Die Sprachwahl liegt unter Ajnas
// Schlüssel im localStorage — wer im selben Browser auch eine Ajna-App nutzt,
// stellt die Sprache nur einmal um. `?lang=` gewinnt, damit ein geteilter Link
// die Sprache mitbringt.

import { t, setzeSprache, gewuenschteSprache, sprache, beiSprachwechsel, SPRACHEN, fehlende }
  from './vendor/i18n.js'

// ANGEBOTENE SPRACHEN kommen aus config.js (`languages`): Der Generator schreibt
// ihre Kürzel als `data-languages` an <html>. Ajnas Modul kennt nur seine
// eigenen; hier wird die Liste auf das gebracht, was diese Installation anbietet.
// Eine vorhandene, aber nicht eingeschaltete lang/<code>.js bleibt so unsichtbar
// — auch für die automatische Wahl nach der Browsersprache.
const angeboten = (document.documentElement.dataset.languages || '').split(',').filter(Boolean)
if (angeboten.length) {
  const liste = ['de', ...angeboten.filter(c => c !== 'de')]
  SPRACHEN.splice(0, SPRACHEN.length,
    ...liste.map(code => SPRACHEN.find(s => s.code === code) || { code, label: code }))
}

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
// HTML nur bei echtem Tag-Muster, nicht bei jedem "<": Fließtext wie „a < b"
// verschwände sonst zur Hälfte im vermeintlichen Tag. Gleiche Regel wie im
// Generator (tools/build-pages.mjs).
const looksLikeHtml = (s) => /<\/?[a-zA-Z][^>]*>/.test(String(s))

/**
 * Deutscher Urzustand je Element, EINMAL beim Start festgehalten — bevor ein
 * anderes Script den Inhalt anfasst (die Zusammenfassung auf der Karte wird
 * von heimatradar.js überschrieben). Daraus kommt der Schlüssel, und dahin
 * geht es beim Wechsel zurück auf Deutsch.
 */
const urzustand = new Map()

function merken(root = document) {
  for (const el of root.querySelectorAll('[data-i18n], [data-i18n-attr]')) {
    if (urzustand.has(el)) continue
    const o = { html: el.innerHTML, key: null, attrs: [] }
    if (el.hasAttribute('data-i18n')) {
      // Ausdrücklicher Schlüssel (data-i18n="…") oder der sichtbare Text.
      o.key = el.getAttribute('data-i18n') || norm(el.textContent)
    }
    // Mehrere Attribute durch Leerzeichen getrennt: "placeholder aria-label".
    for (const attr of (el.getAttribute('data-i18n-attr') ?? '').split(/\s+/).filter(Boolean)) {
      o.attrs.push([attr, el.getAttribute(attr) ?? ''])
    }
    urzustand.set(el, o)
  }
}

/**
 * Platzhalter aus der Konfiguration — Termin, Gebiet, Kontakt.
 *
 * WARUM SIE HIER NOCHMAL GEBRAUCHT WERDEN: Der Generator setzt sie beim Bauen
 * in den DEUTSCHEN Satz ein und schreibt den Satz MIT Platzhaltern als
 * Schlüssel hin (`data-i18n="am {datum}, {zeit}, in {gebiet}"`). Ohne
 * JavaScript steht damit der fertige Satz da, und der Schlüssel bleibt über
 * Termine und Installationen hinweg derselbe. Die ÜBERSETZUNG aus lang/en.js
 * trägt die Platzhalter aber noch — sie muss hier gefüllt werden.
 *
 * Für Deutsch passiert das nicht: dort greift unten der gemerkte Urzustand,
 * und der ist schon gefüllt.
 */
let platzhalter = {}

/** Von boot.js nachgereicht, sobald config.json da ist. */
export function setzePlatzhalter(werte) {
  platzhalter = werte && typeof werte === 'object' ? werte : {}
  anwenden()
}

window.HR_setzePlatzhalter = setzePlatzhalter

/**
 * Uhrzeit und Gebiet sind selbst deutsche Worte („9-16 Uhr", „ganz …"). Steht
 * dafür ein Eintrag im Katalog, wird er genommen, sonst der Wert, wie er ist.
 */
function uebersetzteWerte() {
  const w = { ...platzhalter }
  for (const k of ['zeit', 'gebiet']) {
    if (!w[k]) continue
    const wert = w[k]
    w[k] = t(wert)
    if (k === 'zeit' && w[k] === wert) w[k] = uhrzeit(wert)
  }
  return w
}

/** „10-15:30 Uhr" ohne Katalogeintrag: in der Schreibweise der Sprache. */
function uhrzeit(text) {
  const m = String(text).match(/^(\d{1,2})(?::(\d{2}))?-(\d{1,2})(?::(\d{2}))? Uhr$/)
  if (!m || sprache() === 'de') return text
  const eine = (h, min = '00') => {
    if (sprache() === 'en') return `${h % 12 || 12}${min === '00' ? '' : ':' + min} ${h < 12 ? 'am' : 'pm'}`
    return sprache() === 'tr' ? `${String(h).padStart(2, '0')}.${min}` : `${h}:${min}`
  }
  const zwischen = sprache() === 'en' ? ' – ' : '–'
  return eine(Number(m[1]), m[2]) + zwischen + eine(Number(m[3]), m[4])
}

/** Alle markierten Stellen auf die aktive Sprache umstellen. */
function anwenden() {
  merken()   // Elemente, die nach dem Start dazukamen
  for (const [el, o] of urzustand) {
    if (!el.isConnected) { urzustand.delete(el); continue }
    // Attribute tragen keine Konfigurations-Platzhalter (siehe
    // einsetzenAusKonfig in tools/build-pages.mjs) — also auch hier keine.
    for (const [attr, key] of o.attrs) el.setAttribute(attr, t(key))   // ohne Übersetzung: der Schlüssel = Deutsch
    if (o.key == null) continue
    // ERST FRAGEN, DANN FÜLLEN. `t(key, werte)` setzt Platzhalter AUCH im
    // Rückfall ein — mit Werten wäre das Ergebnis also nie gleich dem
    // Schlüssel, und der Zweig „keine Übersetzung" griffe nie. Bei der
    // Kontaktzeile hätte das den deutschen Urzustand samt `<a>`-Element durch
    // den tag-freien Schlüssel ersetzt: Link weg.
    const ohneWerte = t(o.key)
    if (ohneWerte === o.key) {                            // keine Übersetzung → deutscher Urzustand
      if (el.innerHTML !== o.html) el.innerHTML = o.html
      continue
    }
    const val = t(o.key, uebersetzteWerte())
    if (looksLikeHtml(val)) {
      el.innerHTML = val
    } else {
      el.textContent = val
    }
  }
  document.documentElement.lang = sprache()
}

/** Gewünschte Sprache: ?lang= schlägt die gemerkte Wahl (Ajna) und den Browser. */
function gewuenscht() {
  const p = new URLSearchParams(location.search).get('lang')
  if (p && SPRACHEN.some(s => s.code === p)) return p
  return gewuenschteSprache()
}

function syncSelect() {
  const sel = document.getElementById('languageSelect')
  if (sel && sel.value !== sprache()) sel.value = sprache()
}

// Ajna meldet jeden Wechsel — auch den zurück auf Deutsch.
beiSprachwechsel(() => {
  anwenden()
  syncSelect()
  // Für JS-gebaute Texte, die der [data-i18n]-Durchlauf nicht erreicht.
  window.dispatchEvent(new CustomEvent('hr:languagechange', { detail: { lang: sprache() } }))
})

merken()
const ready = setzeSprache(gewuenscht()).then(() => { anwenden(); syncSelect(); return sprache() })

// Sprachauswahl im Kopfbereich (existiert nicht auf jeder Seite). Die Optionen
// füllt boot.js aus config.json nach; der Handler hängt am Element selbst.
const sel = document.getElementById('languageSelect')
if (sel) sel.addEventListener('change', () => setzeSprache(sel.value))

window.HR_I18N = {
  get lang() { return sprache() },
  /** Übersetzen: `t('Deutscher Satz', { platzhalter })` — siehe vendor/i18n.js. */
  t,
  setLanguage: setzeSprache,
  /** Erfüllt, sobald die gewünschte Sprache steht. */
  ready,
  apply: anwenden,
  fehlende,
}
// Wie in Ajna: aus der Konsole umschalten und Lücken auflisten.
window.ajnaSprache = setzeSprache
window.ajnaFehlendeTexte = fehlende
