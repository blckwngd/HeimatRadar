// confirmation.mjs — PDF zur Bestätigungsmail prüfen und den Zusatztext aus der
// ersten Fassung umwandeln. Ohne PocketBase (tools/confirmation.test.mjs).

export const PDF_MAX_BYTES = 3 * 1024 * 1024
/** Fester Name, damit der Link aus älteren Mails immer die aktuelle Fassung zeigt. */
export const PDF_PUBLIC_NAME = 'informationen.pdf'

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

/** Dateiname für den Anhang, ohne Pfade und Steuerzeichen. */
export function pdfName(name) {
  const base = String(name || '').split(/[\\/]/).pop().replace(/\.pdf$/i, '')
    .replace(/[^\p{L}\p{N} ._()-]/gu, '').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80).trim()
  return (base || 'Informationen') + '.pdf'
}

/** Ist das ein PDF in erlaubter Größe? Die Dateiendung allein sagt nichts. */
export const isPdf = (buf) => buf.length <= PDF_MAX_BYTES && buf.subarray(0, 5).toString('latin1') === '%PDF-'
