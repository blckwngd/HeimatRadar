// Tests für die Schreibweise von Straßennamen (Formular und Agent).
//
// Aufruf: node --test tools/address.test.mjs

import { test } from 'node:test'
import assert from 'node:assert/strict'
import '../pocketbase/pb_public/inc/heimatradar/address.js'

const { normalizeStreet, normalizeAddress, streetKey, searchText } = globalThis.HR_ADDRESS

test('alle Schreibweisen einer Straße werden gleich', () => {
  for (const s of ['Engersgaustr', 'Engersgaustr.', 'Engersgaustraße', 'Engersgaustrasse', ' engersgaustr. ',
    'ENGERSGAUSTRASSE', 'ENGERSGAUSTRAßE', 'EngersgauStr.', 'engersgaustraße', 'Engersgaustrase']) assert.equal(normalizeStreet(s), 'Engersgaustraße', s)
})

test('getrennt, mit Bindestrich, am Anfang, Platz', () => {
  for (const [from, to] of [['Bendorfer Str.', 'Bendorfer Straße'], ['bendorfer strasse', 'Bendorfer Straße'],
    ['Geschwister-Scholl-Str.', 'Geschwister-Scholl-Straße'], ['Str. des Friedens', 'Straße des Friedens'],
    ['Straße des 17. Juni', 'Straße des 17. Juni'], ['Marktpl.', 'Marktplatz'], ['in der au', 'In der Au'],
    ['AN DER ALTEN KIRCHE', 'An der Alten Kirche'], ['Am alten Rhein', 'Am alten Rhein']]) assert.equal(normalizeStreet(from), to, from)
})

test('andere Namen bleiben unberührt, zweimal anwenden ändert nichts', () => {
  for (const s of ['Strandweg', 'Straßburger Weg', 'Strasser Weg', 'Burgstraßenweg', 'Hofstraßer Ring', 'Plaidter Weg', 'Ölmühle', 'A-Straße', 'Platzhof', '']) {
    assert.equal(normalizeStreet(s), s, s)
  }
  // Sonst schriebe der Agent denselben Stand immer wieder.
  const parts = ['Haupt', 'str', 'Str.', 'strasse', 'pl.', ' ', '-', '5', '12a', 'AM ', 'der ', '.', ',', 'ß', 'Ö']
  let seed = 7
  const pick = (n) => (seed = (seed * 48271) % 2147483647) % n
  for (let i = 0; i < 20000; i++) {
    const raw = Array.from({ length: 1 + pick(6) }, () => parts[pick(parts.length)]).join('')
    const a = normalizeAddress(raw, ['', '5'][pick(2)])
    assert.deepEqual(normalizeAddress(a.street, a.number), a, raw)
  }
})

test('Hausnummer im Straßenfeld wandert hinüber', () => {
  assert.deepEqual(normalizeAddress('Engersgaustr. 12a', ''), { street: 'Engersgaustraße', number: '12a' })
  assert.deepEqual(normalizeAddress('Engersgaustr.12', '12'), { street: 'Engersgaustraße', number: '12' })
  assert.deepEqual(normalizeAddress('Engersgaustr. 5', '12'), { street: 'Engersgaustraße 5', number: '12' })
  assert.deepEqual(normalizeAddress('C 4', ''), { street: 'C 4', number: '' })
})

test('Vergleich unterscheidet Schreibweise und andere Straße', () => {
  assert.equal(streetKey('Engersgau Str.'), streetKey('Engersgaustraße'))
  assert.notEqual(streetKey('Bergstraße'), streetKey('Burgstraße'))
})

test('Suche findet jede Schreibweise', () => {
  for (const q of ['Engersgaustr.', 'engersgaustrasse', 'Engersgaustraße']) assert.ok(searchText('Engersgaustraße 5').includes(searchText(q)), q)
})
