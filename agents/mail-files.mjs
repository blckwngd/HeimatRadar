// mail-files.mjs — Dateien und Bilder für die Mails eines Flohmarkts prüfen, dazu
// die Umwandlung des Zusatztexts aus der ersten Fassung. Ohne PocketBase
// (tools/mail-files.test.mjs).

export const FILE_MAX_BYTES = 5 * 1024 * 1024
/** Je Mail zusammen: Viele Postfächer lehnen größere Mails ab. */
export const FILES_MAX_BYTES = 8 * 1024 * 1024
export const FILES_MAX = 5
export const IMAGE_MAX_BYTES = 1024 * 1024

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

/** Eingegebener Text → HTML: Leerzeile = Absatz, Webadressen werden Links. Alles andere bleibt Text. */
export function textToHtml(text) {
  const linked = (line) => line.split(/(https?:\/\/[^\s<>"]+)/).map((part, i) => {
    if (i % 2 === 0) return esc(part)
    // Satzzeichen am Ende gehören zum Satz, nicht zur Adresse.
    const [, url, rest] = part.match(/^(.*?)([.,;:!?)]*)$/)
    return `<a href="${esc(url)}">${esc(url)}</a>${esc(rest)}`
  }).join('')
  return String(text || '').split(/\n{2,}/).filter(p => p.trim())
    .map(p => `<p>${p.split('\n').map(linked).join('<br>')}</p>`).join('\n')
}

const startsWith = (...bytes) => (buf) => bytes.every((b, i) => buf[i] === b)
const ZIP = startsWith(0x50, 0x4b, 0x03, 0x04), JPEG = startsWith(0xff, 0xd8, 0xff), PNG = startsWith(0x89, 0x50, 0x4e, 0x47)
const TEXT = (buf) => !buf.includes(0)
const OFFICE = 'application/vnd.openxmlformats-officedocument.', ODF = 'application/vnd.oasis.opendocument.'

/**
 * Erlaubte Arten: Endung → [Typ, Prüfung des Inhalts].
 *
 * KEIN HTML UND KEIN SVG: Dateien können auch als Link verschickt werden und
 * liegen dann auf der Website. Ein Skript darin läse die Anmeldungen aller mit.
 * Programme und Archive lehnen die meisten Postfächer ohnehin ab.
 */
const TYPES = {
  pdf: ['application/pdf', (buf) => buf.subarray(0, 5).toString('latin1') === '%PDF-'],
  jpg: ['image/jpeg', JPEG], jpeg: ['image/jpeg', JPEG], png: ['image/png', PNG],
  docx: [OFFICE + 'wordprocessingml.document', ZIP], xlsx: [OFFICE + 'spreadsheetml.sheet', ZIP], pptx: [OFFICE + 'presentationml.presentation', ZIP],
  odt: [ODF + 'text', ZIP], ods: [ODF + 'spreadsheet', ZIP], odp: [ODF + 'presentation', ZIP],
  txt: ['text/plain', TEXT], csv: ['text/csv', TEXT], ics: ['text/calendar', TEXT],
}
const extension = (name) => String(name).match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase()

/** Typ einer Datei nach ihrer Endung, null = nicht erlaubt. */
export const typeOf = (name) => (Object.hasOwn(TYPES, extension(name) ?? '') ? TYPES[extension(name)][0] : null)

/** Erlaubte Art, erlaubte Größe, und der Inhalt passt zur Endung? */
export const isAllowedFile = (name, buf) =>
  !!typeOf(name) && buf.length > 0 && buf.length <= FILE_MAX_BYTES && TYPES[extension(name)][1](buf)

/** Dateiname ohne Pfade, Steuer- und Sonderzeichen. */
export function safeName(name) {
  const last = String(name || '').split(/[\\/]/).pop(), ext = extension(last) || ''
  const base = last.slice(0, last.length - (ext ? ext.length + 1 : 0))
    .replace(/[^\p{L}\p{M}\p{N} ._()-]/gu, '').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80).trim()
  return (base || 'Datei') + (ext && '.' + ext)
}

/** Endung eines Bilds für den Mailtext, null = keins oder zu groß. */
export function imageExtension(buf) {
  if (!buf.length || buf.length > IMAGE_MAX_BYTES) return null
  return JPEG(buf) ? 'jpg' : PNG(buf) ? 'png' : null
}
