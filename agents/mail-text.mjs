// mail-text.mjs — aus dem HTML einer Mail die reine Textfassung machen.
//
// WARUM: Mails nur aus HTML werten Spamfilter ab. Die Textfassung aus dem HTML
// abzuleiten hält beide gleich, ohne jeden Text zweimal zu pflegen.
// Gedacht für die einfachen Vorlagen in heimatradar-bridge.mjs, nicht für
// beliebiges HTML.

const ENTITIES = { nbsp: ' ', lt: '<', gt: '>', quot: '"', amp: '&' }

export function htmlToText(html) {
  return String(html)
    .replace(/\s+/g, ' ')
    .replace(/<img\b[^>]*\balt="([^"]*)"[^>]*>/gi, (_, alt) => (alt ? `[${alt}]` : ''))
    .replace(/<a\b[^>]*\bhref="([^"]*)"[^>]*>(.*?)<\/a>/gi, (_, url, inner) => {
      const text = inner.replace(/<[^>]+>/g, '').trim()
      const target = url.replace(/^mailto:/i, '')
      return target === text ? text : `${text}: ${target}`
    })
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|h[1-6]|ul|ol|div)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    // Alle Zeichen in EINEM Durchgang, sonst würde aus &amp;lt; ein <.
    .replace(/&(nbsp|lt|gt|quot|amp);/g, (_, name) => ENTITIES[name])
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
