// Tests für die anpassbaren Mails (agents/mail-templates.mjs).
// Aufruf: node --test tools/mail-templates.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAILS, HTML_MAX, sanitizeHtml, validateTemplate, renderTemplate, confirmedWithNote } from '../agents/mail-templates.mjs'

const values = { name: 'Kim', adresse: 'Weg 1', flohmarkt: 'Markt <Ort>', termin: '05.06.2027', uhrzeit: '9-16 Uhr', kontakt: 'a@example.org' }
const links = { karte: 'https://x.de/k', standlink: 'https://x.de/s#a=1&b=2', pdf: 'https://x.de/i.pdf' }

test('Standardtexte sind gültig, unverändert und werden als Standard erkannt', () => {
  for (const [key, mail] of Object.entries(MAILS)) {
    assert.equal(sanitizeHtml(mail.html), mail.html, key)
    const r = validateTemplate(key, mail)
    assert.ok(r.ok && r.standard, key)
    const out = renderTemplate(mail, values, links)
    assert.ok(!/[{}]/.test(out.html + out.subject), key)
    assert.ok(out.html.includes('Markt &lt;Ort&gt;') || key === 'confirmed')
  }
})

test('Gefährliches kommt nicht durch', () => {
  for (const evil of ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<p onclick="x()">a</p>', '<a href="javascript:alert(1)">a</a>',
    '<a href="java&#115;cript:alert(1)">a</a>', '<a href=" &#x6a;avascript:x">a</a>', '<svg onload=alert(1)>', '<style>p{}</style>', '<iframe src=x></iframe>',
    '<a href="https://a.de/&quot; onmouseover=&quot;x">a</a>', '<scr<script>x</script>ipt>alert(1)</script>', '<p style="x">a', '<!--><img src=x onerror=1>-->', '<a href="data:text/html,x">a</a>']) {
    const out = sanitizeHtml(evil)
    assert.ok(/^(?:[^<>]|<\/?(?:p|h2|ul|ol|li|b|i|u)>|<br>|<a href="(?:https?:|mailto:)[^"<>\s]*">|<\/a>)*$/.test(out), evil + ' → ' + out)
    assert.equal(sanitizeHtml(out), out, 'stabil: ' + evil)
  }
  assert.equal(sanitizeHtml('&lt;script&gt; &amp;lt;'), '<p>&lt;script&gt; &amp;lt;</p>')
})

test('Eigenheiten der Browser werden vereinheitlicht', () => {
  assert.equal(sanitizeHtml('Text<div>Zeile</div><h1>T</h1>'), '<p>Text</p><p>Zeile</p><h2>T</h2>')
  assert.equal(sanitizeHtml('<p><ul><li>a</li><li><p>b</p></li></ul></p>'), '<ul><li>a</li><li>b</li></ul>')
  assert.equal(sanitizeHtml('<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>'), '<ul><li>a</li><li>b</li><li>c</li></ul>')
  assert.equal(sanitizeHtml('<p><strong>a<em>b</strong></em>&nbsp;c</p><p></p><p><br></p>'), '<p><b>a<i>b</i></b> c</p>')
  assert.equal(sanitizeHtml('<p>a</p><p><br></p><p>b</p>'), '<p>a</p><p><br></p><p>b</p>')
})

test('Prüfung meldet leere Felder, Überlänge und Tippfehler in Platzhaltern', () => {
  assert.deepEqual(validateTemplate('received', { subject: ' ', html: '<p><br></p>' }).errors, { subject: 'missing', html: 'missing' })
  assert.equal(validateTemplate('received', { subject: 'x', html: '<p>{nmae}</p>' }).errors.html, 'placeholder')
  assert.equal(validateTemplate('received', { subject: '{karte}', html: '<p>x</p>' }).errors.subject, 'placeholder')
  assert.equal(validateTemplate('rejected', { subject: 'x', html: '<p><a href="{standlink}">x</a></p>' }).errors.html, 'placeholder')
  assert.equal(validateTemplate('received', { subject: 'x', html: 'y'.repeat(HTML_MAX) }).errors.html, 'invalid')
  assert.equal(validateTemplate('received', { subject: 'a\r\nBcc: x@y.de', html: '<p>x</p>' }).value.subject, 'a Bcc: x@y.de')
  assert.equal(validateTemplate('constructor', {}).ok, false)
})

test('Einsetzen: Werte bleiben Text, fehlende Links entfallen samt Absatz', () => {
  const evil = renderTemplate({ subject: 'Für {name}', html: '<p>Hallo {name}</p><p>{karte}</p>' }, { ...values, name: '<b>{karte}\r\nBcc: x' }, links)
  assert.equal(evil.html.split('</p>')[0], '<p>Hallo &lt;b&gt;{karte}\r\nBcc: x')
  assert.equal(evil.subject, 'Für <b>{karte} Bcc: x')
  const bare = renderTemplate(MAILS.confirmed, { ...values, name: '' }, { karte: links.karte })
  assert.ok(bare.html.includes('<p>Hallo,</p>') && !/PDF|Stand ansehen|gilt nur für dich/.test(bare.html) && bare.html.includes('href="https://x.de/k"'))
  assert.ok(renderTemplate(MAILS.confirmed, values, links).html.includes('href="https://x.de/s#a=1&amp;b=2"'))
  assert.ok(renderTemplate({ subject: 'x', html: '<p>Kurz</p>' }, values, links).html.endsWith('(PDF)</a></p>'))
})

test('früherer Zusatztext steht in der Bestätigung', () => {
  const t = confirmedWithNote('<p>Aufbau ab 8 Uhr. $&</p>')
  assert.ok(t.html.includes('sichtbar.</p><p>Aufbau ab 8 Uhr. $&amp;</p><p><a href="{pdf}">'))
  assert.ok(validateTemplate('confirmed', t).ok && !validateTemplate('confirmed', t).standard)
})
