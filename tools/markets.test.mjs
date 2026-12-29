// Tests für agents/markets.mjs und die Seiten der Flohmärkte.
//
// Aufruf: node --test tools/markets.test.mjs

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, existsSync, rmSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { slugify, slugProblem, parseDate, expiryOf, validateMarket, timeText, siteConfig, isEmail } from '../agents/markets.mjs'
import { writeMarketPages, removeMarketPages, eineEbeneTiefer } from './build-pages.mjs'

const NOW = new Date(2027, 0, 15)
const GOOD = {
  name: 'Hofflohmarkt Engers', city: 'Neuwied-Engers', zip: '56566', country: '', area: '',
  date: '2027-06-12', time_from: '09:00', time_to: '16:30',
  contact_email: 'info@example.org', contact_phone: '01234 567890', controller: 'Verein e.V., Weg 1, 56566 Neuwied',
}

test('Slug: Umlaute, Reserviertes, Pfadtricks', () => {
  assert.equal(slugify('Bad Hönningen (Süd)'), 'bad-hoenningen-sued')
  assert.equal(slugProblem('engers'), null)
  for (const s of ['', 'a', '../inc', 'a/b', 'Engers', '-a', 'a-', 'a'.repeat(41)]) assert.equal(slugProblem(s), 'format', s)
  for (const s of ['inc', 'api', 'orga']) assert.equal(slugProblem(s), 'reserved', s)
})

test('gültige Angaben werden vereinheitlicht', () => {
  const { ok, value, errors } = validateMarket(GOOD, NOW)
  assert.deepEqual(errors, {}); assert.ok(ok)
  assert.equal(value.date, '12.06.2027')
  assert.equal(value.area, 'Neuwied-Engers')
  assert.equal(value.country, 'Deutschland')
})

test('Pflichtfelder, Vergangenheit und unmögliche Tage', () => {
  assert.deepEqual(Object.values(validateMarket({}, NOW).errors).filter(c => c !== 'missing'), [])
  assert.equal(validateMarket({ ...GOOD, date: '2027-01-10' }, NOW).errors.date, 'past')
  assert.equal(validateMarket({ ...GOOD, date: '2027-01-15' }, NOW).errors.date, undefined, 'heute ist erlaubt')
  assert.equal(validateMarket({ ...GOOD, date: '2027-02-31' }, NOW).errors.date, 'invalid')
  assert.equal(validateMarket({ ...GOOD, time_to: '08:00' }, NOW).errors.time_to, 'invalid')
})

test('kein HTML und keine Platzhalter in Texten — alle Orte teilen sich eine Herkunft', () => {
  for (const f of ['name', 'city', 'country', 'area', 'controller', 'zip', 'contact_email', 'contact_phone']) {
    for (const böse of ['<img src=x onerror=alert(1)>', 'a"onload="x', '{mail}']) {
      assert.ok(validateMarket({ ...GOOD, [f]: böse }, NOW).errors[f], `${f}: ${böse}`)
    }
  }
  assert.equal(isEmail('a@b.de"><script>'), false)
})

test('Verfallsdatum: Ende des n-ten Tages, abschaltbar', () => {
  assert.equal(expiryOf('05.06.2027', 7).getTime(), new Date(2027, 5, 13).getTime())
  assert.equal(expiryOf('05.06.2027', 0), null)
  assert.equal(parseDate('31.02.2027'), null)
})

test('Uhrzeit kurz geschrieben', () => {
  assert.equal(timeText('09:00', '16:00'), '9-16 Uhr')
  assert.equal(timeText('09:30', '16:00'), '9:30-16 Uhr')
})

test('Pfade zeigen auf die gemeinsame Bibliothek, Seitenlinks bleiben im Ordner', () => {
  assert.equal(eineEbeneTiefer('<script src="inc/a.js"></script><a href="karte.html">'),
    '<script src="../inc/a.js"></script><a href="karte.html">')
})

test('Seiten eines Flohmarkts: eigener Termin, eigener Verantwortlicher, kein Assistent', () => {
  const out = mkdtempSync(join(tmpdir(), 'hr-markt-'))
  try {
    const market = { ...validateMarket(GOOD, NOW).value, slug: 'engers', group: 'g1' }
    const cfg = siteConfig({ languages: { de: 'Deutsch', pl: 'Polski' }, kontakt_verantwortlich: 'Anderer Verein' }, market)
    assert.ok(writeMarketPages('engers', cfg, null, out) > 5)
    assert.equal(writeMarketPages('engers', cfg, null, out), 0, 'zweiter Lauf schreibt nichts')
    const reg = readFileSync(join(out, 'engers', 'registrierung.html'), 'utf8')
    assert.match(reg, /am 12\.06\.2027/)
    assert.match(reg, /Verantwortlich ist Verein e\.V\., Weg 1, 56566 Neuwied\./)
    assert.doesNotMatch(reg, /Anderer Verein|(src|href)="inc\//)
    for (const p of ['flohmaerkte.html', 'start.html']) assert.equal(existsSync(join(out, 'engers', p)), false, p)
    assert.equal(cfg.initial_zoom, 6, 'ohne gefundenen Ort ganz Deutschland')
    assert.throws(() => writeMarketPages('../weg', cfg, null, out))

    assert.equal(removeMarketPages('engers', out), true)
    mkdirSync(join(out, 'inc')); writeFileSync(join(out, 'inc', 'x.js'), '')
    assert.equal(removeMarketPages('inc', out), false, 'fremde Ordner bleiben')
    assert.deepEqual(readdirSync(out), ['inc'])
  } finally { rmSync(out, { recursive: true, force: true }) }
})
