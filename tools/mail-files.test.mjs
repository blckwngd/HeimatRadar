// Tests für Dateien und Bilder der Mails (agents/mail-files.mjs).
// Aufruf: node --test tools/mail-files.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { textToHtml, safeName, isAllowedFile, imageExtension, typeOf, FILE_MAX_BYTES, IMAGE_MAX_BYTES } from '../agents/mail-files.mjs'

test('Text: Absätze, Zeilen, Links; HTML bleibt Text', () => {
  assert.equal(textToHtml('Aufbau ab 8 Uhr.\nAbbau bis 17 Uhr.\n\nMehr: https://example.org/a?b=1&c=2.'),
    '<p>Aufbau ab 8 Uhr.<br>Abbau bis 17 Uhr.</p>\n<p>Mehr: <a href="https://example.org/a?b=1&amp;c=2">https://example.org/a?b=1&amp;c=2</a>.</p>')
  assert.equal(textToHtml('<script>x</script> javascript:alert(1)'), '<p>&lt;script&gt;x&lt;/script&gt; javascript:alert(1)</p>')
  assert.ok(!/"[^>]*onx/.test(textToHtml('https://a.de/"onx=1')))
  assert.equal(textToHtml(''), '')
})

const PDF = Buffer.from('%PDF-1.7 Inhalt'), PNG = Buffer.from('89504e470d0a1a0a00', 'hex'), JPG = Buffer.from('ffd8ffe000', 'hex'), ZIP = Buffer.from('504b030414', 'hex')

test('Dateiname ohne Pfad und Sonderzeichen', () => {
  assert.equal(safeName('C:\\Users\\x\\Merkblatt für Stände (2).PDF'), 'Merkblatt für Stände (2).pdf')
  assert.equal(safeName('../../"a\r\nb".pdf'), 'ab.pdf')
  assert.equal(safeName('...'), 'Datei')
  assert.equal(safeName('.pdf'), 'Datei.pdf')
  assert.equal(safeName('<x>/..'), 'Datei')
})

test('nur erlaubte Arten, deren Inhalt zur Endung passt', () => {
  for (const [name, buf] of [['a.pdf', PDF], ['a.PNG', PNG], ['a.jpeg', JPG], ['a.docx', ZIP], ['a.ods', ZIP], ['a.ics', Buffer.from('BEGIN:VCALENDAR')]]) assert.ok(isAllowedFile(name, buf), name)
  for (const [name, buf] of [['a.pdf', PNG], ['a.png', PDF], ['a.html', Buffer.from('<p>')], ['a.svg', Buffer.from('<svg>')], ['a.exe', ZIP], ['a.zip', ZIP],
    ['a.pdf.html', PDF], ['a', PDF], ['a.constructor', PDF], ['a.txt', Buffer.from([1, 0])], ['a.pdf', Buffer.alloc(0)]]) assert.ok(!isAllowedFile(name, buf), name)
  const big = Buffer.alloc(FILE_MAX_BYTES + 1); big.write('%PDF-')
  assert.ok(!isAllowedFile('a.pdf', big))
  assert.equal(typeOf('x.docx').split('.').pop(), 'document')
})

test('Bilder: JPEG und PNG bis zur Grenze', () => {
  assert.equal(imageExtension(JPG), 'jpg')
  assert.equal(imageExtension(PNG), 'png')
  assert.equal(imageExtension(PDF), null)
  assert.equal(imageExtension(Buffer.concat([JPG, Buffer.alloc(IMAGE_MAX_BYTES)])), null)
})
