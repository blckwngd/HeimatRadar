// Tests für die Sprachdateien in inc/heimatradar/lang/.
//
// WARUM: Eine Lücke oder ein verlorener Platzhalter fällt niemandem auf, der
// die Sprache nicht liest. Maßstab ist en.js — was dort steht, muss jede
// weitere Sprache auch haben, mit denselben Platzhaltern und denselben Links.
//
// Aufruf: node --test tools/lang.test.mjs

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { sprachenEintragen } from './build-pages.mjs'

const LANG = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'pocketbase', 'pb_public', 'inc', 'heimatradar', 'lang')
const lade = async (code) => (await import(pathToFileURL(join(LANG, `${code}.js`)).href)).texte
const en = await lade('en')
const codes = readdirSync(LANG).map(f => f.match(/^([a-z]{2})\.js$/)?.[1]).filter(c => c && c !== 'de' && c !== 'en')

// Mehrzahlformen unterscheiden sich je Sprache und stehen deshalb außerhalb des Vergleichs.
const istForm = (k) => /^Stände \((few|many|other)\)$/.test(k)
const platzhalter = (s) => [...String(s).matchAll(/\{\w+\}/g)].map(m => m[0]).sort()
const links = (s) => [...String(s).matchAll(/href=["']([^"']+)["']/g)].map(m => m[1]).sort()

for (const code of codes) {
  const texte = await lade(code)

  test(`${code}: vollständig und ohne überzählige Sätze`, () => {
    const soll = Object.keys(en).filter(k => !istForm(k)), ist = Object.keys(texte).filter(k => !istForm(k))
    assert.deepEqual(soll.filter(k => !(k in texte)), [], 'fehlt')
    assert.deepEqual(ist.filter(k => !(k in en)), [], 'überzählig')
  })

  test(`${code}: Platzhalter und Links wie im Englischen`, () => {
    for (const k of Object.keys(texte).filter(k => k in en)) {
      assert.deepEqual(platzhalter(texte[k]), platzhalter(en[k]), k)
      assert.deepEqual(links(texte[k]), links(en[k]), k)
      assert.ok(String(texte[k]).trim(), `leer: ${k}`)
    }
  })

  test(`${code}: jede Mehrzahlform, die die Sprache kennt`, () => {
    for (const form of new Intl.PluralRules(code).resolvedOptions().pluralCategories) {
      if (form !== 'one') assert.ok(texte[`Stände (${form})`], form)
    }
  })
}

test('angebotene Sprachen stehen an <html>', () => {
  assert.equal(sprachenEintragen('<html lang="de">', { de: 'Deutsch', tr: 'Türkçe' }),
    '<html data-languages="de,tr" lang="de">')
  assert.equal(sprachenEintragen('<html lang="de">', undefined), '<html lang="de">')
})
