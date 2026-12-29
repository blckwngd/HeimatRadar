// Tests für die Helfer aus tools/build-pages.mjs.
//
// WARUM GERADE DIESER SCHRITT EINEN TEST BRAUCHT: `einsetzenAusKonfig` fasst
// JEDE Seite an und schreibt dabei den Übersetzungsschlüssel fest. Geht das
// schief, ist der Fehler still — die Seite sieht richtig aus, aber die
// englische Fassung greift nicht mehr, oder ein Platzhalter steht roh im Text.
// Beides fällt erst jemandem auf, der die Sprache umschaltet.
//
// Aufruf: node --test tools/

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  einsetzenAusKonfig, textWerte, TEXT_PLATZHALTER, SITE_DEFAULTS, ROOT_PAGES,
  sammleSchluessel, umformulieren, parseHookConfig, expandIncludes, looksLikeHtml,
} from './build-pages.mjs'

const WERTE = {
  datum: '30.05.2026', zeit: '9-16 Uhr', gebiet: 'ganz Heimbach-Weis',
  ort: 'Neuwied', plz: '56566', land: 'Deutschland',
  mail: 'info@example.org', telefon: '01234/567890',
}

// ─── Der Kern: füllen UND den Schlüssel festschreiben ─────────────────────

test('DER SCHLÜSSEL WIRD FESTGESCHRIEBEN, der Text gefüllt', () => {
  // Das ist die ganze Absicht: ohne JavaScript steht der fertige Satz da, und
  // der Schlüssel bleibt der Satz MIT Platzhaltern — über Termine und
  // Installationen hinweg derselbe.
  const out = einsetzenAusKonfig('<p data-i18n>am {datum}, {zeit}, in {gebiet}</p>', WERTE)
  assert.match(out, /data-i18n="am \{datum\}, \{zeit\}, in \{gebiet\}"/)
  assert.match(out, />am 30\.05\.2026, 9-16 Uhr, in ganz Heimbach-Weis</)
})

test('und der gesammelte Schlüssel ist der mit Platzhaltern', () => {
  // Sonst meldete der Abgleich lang/en.js als lückenhaft und die Übersetzung
  // griffe nie — der Fehler, den dieser Schritt vermeiden soll.
  const out = einsetzenAusKonfig('<p data-i18n>am {datum}, {zeit}, in {gebiet}</p>', WERTE)
  assert.deepEqual([...sammleSchluessel(out)], ['am {datum}, {zeit}, in {gebiet}'])
})

test('ein vorhandener ausdrücklicher Schlüssel wird nicht verdoppelt', () => {
  const out = einsetzenAusKonfig('<p data-i18n="Fester Schlüssel {datum}">x {datum}</p>', WERTE)
  assert.equal((out.match(/data-i18n=/g) || []).length, 1)
  assert.match(out, /data-i18n="Fester Schlüssel \{datum\}"/)
  assert.match(out, />x 30\.05\.2026</)
})

test('weitere Attribute bleiben erhalten', () => {
  const out = einsetzenAusKonfig('<p class="hr-sheet-sub" id="a" data-i18n>am {datum}</p>', WERTE)
  assert.match(out, /class="hr-sheet-sub"/)
  assert.match(out, /id="a"/)
})

// ─── Was NICHT angefasst werden darf ──────────────────────────────────────

test('UNBEKANNTE PLATZHALTER BLEIBEN STEHEN', () => {
  // `{staende}` und `{orte}` setzt erst der Browser ein. Ein Generator, der
  // alles Geklammerte anfasst, würde die Zusammenfassung leeren.
  const vorher = '<p id="summary" data-i18n>{staende} Stände an {orte} Orten</p>'
  assert.equal(einsetzenAusKonfig(vorher, WERTE), vorher)
})

test('ein Text ohne Platzhalter bleibt Zeichen für Zeichen gleich', () => {
  const vorher = '<h1 data-i18n>Willkommen beim Hof- und Gartenflohmarkt</h1>'
  assert.equal(einsetzenAusKonfig(vorher, WERTE), vorher)
})

test('nicht markierte Elemente werden nicht gefüllt', () => {
  // Ohne data-i18n ist es kein übersetzbarer Text — und nichts, was dieser
  // Schritt anfassen soll.
  const vorher = '<p>am {datum}</p>'
  assert.equal(einsetzenAusKonfig(vorher, WERTE), vorher)
})

test('ATTRIBUTE BLEIBEN AUSSEN VOR', () => {
  // Dort ist der Attributwert selbst der Schlüssel; es gibt keine zweite
  // Stelle für den Urzustand. Füllen würde den Schlüssel mitverändern.
  const vorher = '<input placeholder="Ort: {ort}" data-i18n-attr="placeholder">'
  assert.equal(einsetzenAusKonfig(vorher, WERTE), vorher)
})

// ─── Der Fall, der die Kontaktzeile betrifft ──────────────────────────────

test('ein Platzhalter in einem inneren Attribut wird gefüllt', () => {
  const out = einsetzenAusKonfig(
    '<small data-i18n><p>per <a href="mailto:{mail}">Mail</a> unter {telefon}.</p></small>', WERTE)
  assert.match(out, /href="mailto:info@example\.org"/)
  assert.match(out, /unter 01234\/567890\./)
})

test('dessen Schlüssel ist der TAG-FREIE Satz — mit dem Platzhalter, der sichtbar war', () => {
  // `keyOf` streift Tags. Der Platzhalter im href verschwindet damit aus dem
  // Schlüssel; der sichtbare `{telefon}` bleibt. Genau so steht der Eintrag in
  // lang/en.js, und i18n.js füllt beim Übersetzen beide.
  const out = einsetzenAusKonfig(
    '<small data-i18n><p>per <a href="mailto:{mail}">Mail</a> unter {telefon}.</p></small>', WERTE)
  assert.deepEqual([...sammleSchluessel(out)], ['per Mail unter {telefon}.'])
})

// ─── Fehlende Werte ───────────────────────────────────────────────────────

test('ein fehlender Wert lässt den Platzhalter STEHEN, statt eine Lücke zu reissen', () => {
  // Ein leerer Satz („erreichst du uns unter .") wäre schwerer zu bemerken als
  // ein sichtbares {telefon}. Der Lauf warnt zusätzlich.
  const out = einsetzenAusKonfig('<p data-i18n>unter {telefon}</p>', { datum: 'x' })
  assert.match(out, />unter \{telefon\}</)
})

test('ein leerer Wert zählt als fehlend', () => {
  const out = einsetzenAusKonfig('<p data-i18n>unter {telefon}</p>', { telefon: '' })
  assert.match(out, />unter \{telefon\}</)
})

test('die Null ist ein Wert, keine Lücke', () => {
  const out = einsetzenAusKonfig('<p data-i18n>Stand {plz}</p>', { plz: 0 })
  assert.match(out, />Stand 0</)
})

// ─── textWerte ────────────────────────────────────────────────────────────

test('textWerte bildet die Konfiguration auf die Platzhalternamen ab', () => {
  const w = textWerte({ event_datum: '1.1.2027', event_ort: 'Koblenz', kontakt_telefon: '0261/1' })
  assert.equal(w.datum, '1.1.2027')
  assert.equal(w.ort, 'Koblenz')
  assert.equal(w.telefon, '0261/1')
  assert.equal(w.gebiet, undefined, 'was nicht konfiguriert ist, fehlt auch hier')
})

test('textWerte verträgt eine fehlende Konfiguration', () => {
  assert.deepEqual(textWerte(null), {})
  assert.deepEqual(textWerte(undefined), {})
})

test('jeder Platzhaltername zeigt auf einen Konfigurationsschlüssel', () => {
  for (const [name, key] of Object.entries(TEXT_PLATZHALTER)) {
    assert.match(name, /^[a-z_]+$/, name)
    assert.match(key, /^[a-z_]+$/, key)
  }
})

// ─── Zusammenspiel mit den übrigen Schritten ──────────────────────────────

test('eine deutsche Umformulierung darf selbst Platzhalter enthalten', () => {
  // Deshalb läuft einsetzenAusKonfig NACH umformulieren.
  const html = '<p data-i18n>am {datum}, {zeit}, in {gebiet}</p>'
  const umformuliert = umformulieren(html, { 'am {datum}, {zeit}, in {gebiet}': 'Termin: {datum}' })
  const out = einsetzenAusKonfig(umformuliert, WERTE)
  assert.match(out, />Termin: 30\.05\.2026</)
  assert.match(out, /data-i18n="Termin: \{datum\}"/)
})

test('config.js übersteuert nur technische Vorgaben', () => {
  const cfg = parseHookConfig([
    'module.exports = {',
    '  languages: { de: "Deutsch", pl: \'Polski\' },',
    '  requireEntryValidation: false,',
    '  cluster_radius: 30,',
    '  event_datum: "30.05.2026",',
    '  admin_token: "geheim",',
    '}',
  ].join('\n'))
  assert.deepEqual(cfg, { languages: { de: 'Deutsch', pl: 'Polski' }, requireEntryValidation: false, cluster_radius: 30 })
})

test('die Vorlage config.example.js nennt genau die Voreinstellungen', () => {
  const text = readFileSync(new URL('../pocketbase/pb_hooks/config.example.js', import.meta.url), 'utf8')
  assert.deepEqual(parseHookConfig(text), SITE_DEFAULTS)
})

test('an der Wurzel liegen keine Seiten mit Platzhaltern', () => {
  for (const vorlage of new Set(Object.values(ROOT_PAGES))) {
    const html = expandIncludes(readFileSync(new URL('../frontend/' + vorlage, import.meta.url), 'utf8'))
    for (const name of Object.keys(TEXT_PLATZHALTER)) assert.ok(!html.includes('{' + name + '}'), vorlage + ' {' + name + '}')
  }
})

// ─── Bestandshelfer, damit ein Umbau sie nicht still bricht ───────────────

test('looksLikeHtml trennt Tags von Fließtext mit Kleinerzeichen', () => {
  assert.equal(looksLikeHtml('<p>x</p>'), true)
  assert.equal(looksLikeHtml('a < b'), false)
})

test('expandIncludes setzt Bausteine ein und verträgt Unbekanntes', () => {
  assert.doesNotThrow(() => expandIncludes('<p>ohne Baustein</p>'))
})

test('mehrere Attribute an einem Element werden alle gesammelt', () => {
  const keys = sammleSchluessel('<input placeholder="Nr." data-i18n-attr="placeholder aria-label" aria-label="Hausnummer">')
  assert.deepEqual([...keys].sort(), ['Hausnummer', 'Nr.'])
})

test('Umformulieren trifft jedes von mehreren Attributen', () => {
  const vorher = '<input placeholder="Nr." data-i18n-attr="placeholder aria-label" aria-label="Hausnummer">'
  assert.equal(umformulieren(vorher, { 'Nr.': 'Haus', Hausnummer: 'Nummer' }),
    '<input placeholder="Haus" data-i18n-attr="placeholder aria-label" aria-label="Nummer">')
  assert.equal(umformulieren(vorher, {}), vorher)
})
