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
    const o = { html: el.innerHTML, key: null, attr: null, attrKey: null }
    if (el.hasAttribute('data-i18n')) {
      // Ausdrücklicher Schlüssel (data-i18n="…") oder der sichtbare Text.
      o.key = el.getAttribute('data-i18n') || norm(el.textContent)
    }
    const attr = el.getAttribute('data-i18n-attr')
    if (attr) { o.attr = attr; o.attrKey = el.getAttribute(attr) ?? '' }
    urzustand.set(el, o)
  }
}

/** Alle markierten Stellen auf die aktive Sprache umstellen. */
function anwenden() {
  merken()   // Elemente, die nach dem Start dazukamen
  for (const [el, o] of urzustand) {
    if (!el.isConnected) { urzustand.delete(el); continue }
    if (o.attr) el.setAttribute(o.attr, t(o.attrKey))   // ohne Übersetzung: der Schlüssel = Deutsch
    if (o.key == null) continue
    const val = t(o.key)
    if (val === o.key) {                                  // keine Übersetzung → deutscher Urzustand
      if (el.innerHTML !== o.html) el.innerHTML = o.html
    } else if (looksLikeHtml(val)) {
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
