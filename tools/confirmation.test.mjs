// Tests für Zusatztext und PDF der Bestätigungsmail (agents/confirmation.mjs).
// Aufruf: node --test tools/confirmation.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateConfirmation, textToHtml, pdfName, isPdf, PDF_MAX_BYTES } from '../agents/confirmation.mjs'

test('Text: Absätze, Zeilen, Links; HTML bleibt Text', () => {
  assert.equal(textToHtml('Aufbau ab 8 Uhr.\nAbbau bis 17 Uhr.\n\nMehr: https://example.org/a?b=1&c=2.'),
    '<p>Aufbau ab 8 Uhr.<br>Abbau bis 17 Uhr.</p>\n<p>Mehr: <a href="https://example.org/a?b=1&amp;c=2">https://example.org/a?b=1&amp;c=2</a>.</p>')
  assert.equal(textToHtml('<script>x</script> javascript:alert(1)'), '<p>&lt;script&gt;x&lt;/script&gt; javascript:alert(1)</p>')
  assert.ok(!/"[^>]*onx/.test(textToHtml('https://a.de/"onx=1')))
  assert.equal(textToHtml(''), '')
})

test('Eingabe: Länge, Zeilenenden, Versandart', () => {
  assert.deepEqual(validateConfirmation({ text: ' a\r\nb\n\n\n\nc ', pdf_mode: 'attach' }).value, { text: 'a\nb\n\nc', pdf_mode: 'attach' })
  assert.equal(validateConfirmation({ pdf_mode: 'x' }).value.pdf_mode, 'link')
  assert.equal(validateConfirmation({ text: 'x'.repeat(2001) }).errors.text, 'invalid')
})

test('Dateiname ohne Pfad und Sonderzeichen', () => {
  assert.equal(pdfName('C:\\Users\\x\\Merkblatt für Stände.PDF'), 'Merkblatt für Stände.pdf')
  assert.equal(pdfName('../../"a\r\nb".pdf'), 'ab.pdf')
  assert.equal(pdfName('...'), 'Informationen.pdf')
})

test('nur echte PDFs in erlaubter Größe', () => {
  assert.ok(isPdf(Buffer.from('%PDF-1.7 Inhalt')))
  assert.ok(!isPdf(Buffer.from('<html>')))
  assert.ok(!isPdf(Buffer.alloc(0)))
  const big = Buffer.alloc(PDF_MAX_BYTES + 1); big.write('%PDF-')
  assert.ok(!isPdf(big))
})
