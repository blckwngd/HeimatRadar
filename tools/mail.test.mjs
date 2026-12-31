// Tests für die Textfassung der Mails (agents/mail-text.mjs).
// Aufruf: node --test tools/mail.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { htmlToText } from '../agents/mail-text.mjs'

test('Absätze, Links und Listen bleiben lesbar', () => {
  assert.equal(htmlToText(`<h2>Bestätigt</h2>
<p>Hallo Kim,</p>
<p>dein Stand in der <b>Hauptstraße 1</b>.</p>
<ul>
  <li><b>Name:</b> Kim</li>
  <li><b>Angebot:</b> Bücher</li>
</ul>
<p><a href="https://example.org/?a=1&amp;b=2"><b>Zur Karte</b></a></p>`),
  'Bestätigt\n\nHallo Kim,\n\ndein Stand in der Hauptstraße 1.\n\n- Name: Kim\n- Angebot: Bücher\n\nZur Karte: https://example.org/?a=1&b=2')
})

test('Mailadresse steht nur einmal da', () => {
  assert.equal(htmlToText('<p>Schreib an <a href="mailto:a@example.org">a@example.org</a>.</p>'), 'Schreib an a@example.org.')
})

test('Eingaben von Teilnehmern bleiben Text', () => {
  assert.equal(htmlToText('<p>&lt;b&gt; &amp;lt; &quot;x&quot;</p>'), '<b> &lt; "x"')
})
