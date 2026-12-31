// mail-templates.mjs — die Mails eines Flohmarkts an Teilnehmende: Standardtexte,
// Prüfung der angepassten Fassungen und Einsetzen der Platzhalter. Reine
// Funktionen ohne PocketBase (tools/mail-templates.test.mjs).
//
// PLATZHALTER sind deutsch, weil die Organisation sie im Text sieht. Zwei Arten:
//   {name}                      wird durch den Wert ersetzt
//   <a href="{karte}">…</a>     Linkziel; allein im Text steht dafür ein fertiger Link
// Ein Absatz mit einem Link, den es in dieser Mail nicht gibt (kein PDF, kein
// persönlicher Link), entfällt ganz.
//
// NICHT anpassbar sind Mails mit Passwort- oder Zugangslink: Fehlt dort der
// Link, kommt niemand mehr hinein.

export const SUBJECT_MAX = 150
export const HTML_MAX = 10_000

const QUESTIONS = '<p>Fragen? Schreib an {kontakt}.</p>'
const STALL_LINK = '<p><a href="{standlink}"><b>Stand ansehen oder ändern</b></a><br>Der Link gilt nur für dich. Bitte gib ihn nicht weiter.</p>'

export const MAILS = {
  received: {
    links: ['karte', 'standlink'],
    subject: 'Deine Anmeldung ist eingegangen ({flohmarkt})',
    html: '<h2>Deine Anmeldung ist eingegangen</h2><p>Hallo {name},</p>'
      + '<p>danke, dass du beim <b>{flohmarkt}</b> mitmachst. Dein Stand: <b>{adresse}</b>.</p>'
      + '<p>Sobald wir ihn freigegeben haben, erscheint er auf der Karte und du bekommst noch eine Mail.</p>'
      + STALL_LINK + QUESTIONS,
  },
  confirmed: {
    links: ['karte', 'standlink', 'pdf'],
    subject: 'Deine Teilnahme ist bestätigt ({flohmarkt})',
    html: '<h2>Deine Teilnahme ist bestätigt</h2><p>Hallo {name},</p>'
      + '<p>dein Stand in der <b>{adresse}</b> ist jetzt auf der Karte sichtbar.</p>'
      + '<p><a href="{pdf}">Weitere Informationen (PDF)</a></p>'
      + '<p><a href="{karte}">Zur Karte</a></p>' + STALL_LINK + QUESTIONS,
  },
  rejected: {
    links: ['karte'],
    subject: 'Dein Stand wurde nicht aufgenommen ({flohmarkt})',
    html: '<h2>Dein Stand wurde nicht aufgenommen</h2><p>Hallo {name},</p>'
      + '<p>die Organisation hat deine Anmeldung <b>{adresse}</b> beim {flohmarkt} nicht angenommen. Der Eintrag ist gelöscht.</p>' + QUESTIONS,
  },
  removed: {
    links: ['karte'],
    subject: 'Dein Stand wurde entfernt ({flohmarkt})',
    html: '<h2>Dein Stand wurde von der Karte entfernt</h2><p>Hallo {name},</p>'
      + '<p>die Organisation hat deinen Stand <b>{adresse}</b> beim {flohmarkt} entfernt. Der Eintrag ist gelöscht.</p>' + QUESTIONS,
  },
}
const VALUES = ['name', 'adresse', 'flohmarkt', 'termin', 'uhrzeit', 'kontakt']
const LINK_TEXT = { karte: 'Zur Karte', standlink: 'Stand ansehen oder ändern', pdf: 'Weitere Informationen (PDF)' }

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
/** In EINEM Durchgang, sonst würde aus &amp;lt; ein <. */
const decode = (s) => s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(\w+));/gi, (all, dec, hex, name) => {
  if (name) return NAMED[name.toLowerCase()] ?? all
  const code = dec ? Number(dec) : parseInt(hex, 16)
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
})

const TAGS = { p: 'p', div: 'p', h1: 'h2', h2: 'h2', h3: 'h2', h4: 'h2', h5: 'h2', h6: 'h2', ul: 'ul', ol: 'ol', li: 'li',
  b: 'b', strong: 'b', i: 'i', em: 'i', u: 'u', a: 'a', br: 'br' }

function safeHref(raw) {
  const href = decode(raw).trim()
  if (/^\{(karte|standlink|pdf)\}$/.test(href)) return href
  if (/^https?:\/\/[^\s<>"{}]+$/i.test(href)) return href
  return /^mailto:[^\s<>"{}?&]+@[^\s<>"{}?&]+$/i.test(href) ? href : null
}

/**
 * Eingabe des Editors auf eine kleine, sichere Menge Tags zurückführen. Baut das
 * HTML NEU auf, statt Verbotenes herauszuschneiden: Was hier nicht ausdrücklich
 * erzeugt wird, kann nicht durchrutschen. Text steht immer in einem Absatz,
 * einer Überschrift oder einem Listenpunkt.
 */
export function sanitizeHtml(input) {
  const token = /<!--[\s\S]*?-->|<(script|style|title|template|textarea|noscript|iframe|svg|math)\b[\s\S]*?<\/\1\s*>|<(\/?)([a-z][a-z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|[^<]+|</gi
  let out = '', lists = 0          // lists: verschachtelte Listen, die flach gemacht werden
  const open = []
  const start = (tag, attr = '') => { out += `<${tag}${attr}>`; open.push(tag) }
  const closeTo = (tag) => { while (open.length) { const t = open.pop(); out += `</${t}>`; if (t === tag) return } }
  const inList = () => open[0] === 'ul' || open[0] === 'ol'
  const needBlock = () => {
    if (!open.length) start('p')
    else if (inList() && open.length === 1) start('li')
  }
  for (const m of String(input ?? '').matchAll(token)) {
    const [all, dropped, slash, name, attrs] = m
    if (all.startsWith('<!--') || dropped) continue
    if (!name) {
      const text = decode(all).replace(/[\u0000-\u001f\u007f\u00a0]+/g, ' ')
      if (!text.trim() && (!open.length || (inList() && open.length === 1))) continue
      needBlock()
      out += esc(text)
      continue
    }
    const tag = TAGS[name.toLowerCase()]
    if (!tag) continue
    if (slash) {
      if ((tag === 'ul' || tag === 'ol') && lists) { lists--; continue }
      if (open.includes(tag)) closeTo(tag)
    } else if (tag === 'br') {
      if (open.length && !(inList() && open.length === 1)) out += '<br>'
    } else if (tag === 'p' || tag === 'h2') {
      if (inList()) continue
      while (open.length) closeTo(open[0])
      start(tag)
    } else if (tag === 'ul' || tag === 'ol') {
      if (inList()) { lists++; continue }
      while (open.length) closeTo(open[0])
      start(tag)
    } else if (tag === 'li') {
      if (!inList()) { while (open.length) closeTo(open[0]); start('ul') }
      while (open.length > 1) closeTo(open[1])
      start('li')
    } else if (!open.includes(tag)) {
      if (tag !== 'a') { needBlock(); start(tag); continue }
      const raw = attrs.match(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
      const href = raw && safeHref(raw[1] ?? raw[2] ?? raw[3])
      if (href) { needBlock(); start('a', ` href="${esc(href)}"`) }
    }
  }
  while (open.length) closeTo(open[0])
  let before
  do { before = out; out = out.replace(/<(p|h2|li|ul|ol|b|i|u)>\s*<\/\1>|<a href="[^"]*">\s*<\/a>/g, '') } while (out !== before)
  return out.replace(/(?:<p><br><\/p>)+$/, '')
}

const unknownPlaceholder = (text, known) => [...text.matchAll(/\{([^{}\s]*)\}/g)].some(m => !known.includes(m[1]))

/** Angepasste Mail prüfen. `standard`: entspricht dem Standardtext und braucht nicht gespeichert zu werden. */
export function validateTemplate(key, data) {
  const mail = Object.hasOwn(MAILS, key) ? MAILS[key] : null
  if (!mail) return { ok: false, errors: { html: 'invalid' } }
  const errors = {}
  const subject = String(data?.subject ?? '').replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim()
  if (!subject) errors.subject = 'missing'
  else if (subject.length > SUBJECT_MAX) errors.subject = 'invalid'
  else if (unknownPlaceholder(subject, VALUES)) errors.subject = 'placeholder'
  const raw = String(data?.html ?? '')
  // Vor dem Aufräumen begrenzen: Der Ausdruck oben soll nie auf Riesentexte laufen.
  const html = raw.length > HTML_MAX * 4 ? '' : sanitizeHtml(raw)
  if (raw.length > HTML_MAX * 4 || html.length > HTML_MAX) errors.html = 'invalid'
  else if (!html.replace(/<[^>]+>/g, '').trim()) errors.html = 'missing'
  else if (unknownPlaceholder(html, [...VALUES, ...mail.links])) errors.html = 'placeholder'
  return { ok: !Object.keys(errors).length, errors, value: { subject, html }, standard: subject === mail.subject && html === mail.html }
}

/**
 * Fertige Mail. `values`: Klartext je Platzhalter, `links`: Ziel je Link oder null.
 * Alles in einem Durchgang, damit Platzhalter in den Eingaben von Teilnehmenden Text bleiben.
 */
export function renderTemplate({ subject, html }, values, links = {}) {
  let body = html.replace(/<(p|h2|li)>((?:(?!<\/\1>)[\s\S])*)<\/\1>/g, (block) =>
    (Object.keys(LINK_TEXT).some(k => !links[k] && block.includes(`{${k}}`)) ? '' : block))
  if (links.pdf && !body.includes('{pdf}')) body += `<p><a href="{pdf}">${LINK_TEXT.pdf}</a></p>`
  body = body.replace(/ ?\{name\}/g, (hit) => (values.name ? hit : ''))
    .replace(/href="\{(\w+)\}"|\{(\w+)\}/g, (all, target, word) => {
      if (target) return links[target] ? `href="${esc(links[target])}"` : all
      if (word === 'kontakt') return `<a href="mailto:${esc(values.kontakt)}">${esc(values.kontakt)}</a>`
      if (LINK_TEXT[word]) return links[word] ? `<a href="${esc(links[word])}">${LINK_TEXT[word]}</a>` : ''
      return VALUES.includes(word) ? esc(values[word]) : all
    })
  const line = subject.replace(/\{(\w+)\}/g, (all, word) => (VALUES.includes(word) ? String(values[word] ?? '') : all))
    .replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim()
  return { subject: line, html: body }
}

/** Zusatztext aus der ersten Fassung dieser Einstellung (31.12.2026) in die Bestätigung übernehmen. */
export function confirmedWithNote(noteHtml) {
  const { subject, html } = MAILS.confirmed, anchor = 'auf der Karte sichtbar.</p>'
  return { subject, html: sanitizeHtml(html.replace(anchor, () => anchor + noteHtml)) }
}
