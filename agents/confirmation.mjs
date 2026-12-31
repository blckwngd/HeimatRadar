// confirmation.mjs — Zusatztext und PDF für die Mail „Deine Teilnahme ist
// bestätigt". Reine Prüf- und Umwandlungsfunktionen ohne PocketBase, damit sie
// sich testen lassen (tools/confirmation.test.mjs).

export const TEXT_MAX = 2000
export const PDF_MAX_BYTES = 3 * 1024 * 1024
/** Fester Name, damit der Link aus älteren Mails immer die aktuelle Fassung zeigt. */
export const PDF_PUBLIC_NAME = 'informationen.pdf'

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

/** @returns {{ok: boolean, value: {text: string, pdf_mode: 'link'|'attach'}, errors: object}} */
export function validateConfirmation(data) {
  const d = data && typeof data === 'object' ? data : {}
  const text = String(d.text ?? '').replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
  const errors = text.length > TEXT_MAX ? { text: 'invalid' } : {}
  return { ok: !errors.text, value: { text, pdf_mode: d.pdf_mode === 'attach' ? 'attach' : 'link' }, errors }
}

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
