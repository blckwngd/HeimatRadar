// pb_hooks/hr_utils.js — gemeinsame Helfer für HeimatRadar-Routen.
//
// WICHTIG: per require() INNERHALB der Handler laden — PocketBase führt
// Route-Handler in einem gepoolten goja-VM aus, der keine Datei-Scope-
// Variablen mit dem Boot-VM teilt.

module.exports = {
  /**
   * Liest ein JSON-Feld eines Records robust als Objekt.
   * goja-Bridge-Fallstrick: PB liefert JSON-Felder im JSVM unter bestimmten
   * Bedingungen als Byte-/Char-Array (Go-[]byte) statt als geparstes Objekt.
   * Ohne diese Behandlung würde ein read-modify-write die übrigen Keys
   * verlieren. (Gleiches Muster wie in Ajnas permissions.js#applyOwnerDefaults.)
   */
  parseJsonField(value) {
    if (value && typeof value === "object" && !Array.isArray(value)) return value
    if (Array.isArray(value) && value.length > 0 && typeof value[0] !== "object") {
      try {
        const raw = typeof value[0] === "number"
          ? String.fromCharCode.apply(null, value)
          : value.join("")
        const parsed = JSON.parse(raw)
        return (parsed && typeof parsed === "object" && !Array.isArray(parsed)) ? parsed : {}
      } catch (_) { return {} }
    }
    return {}
  },

  /** Minimal-HTML-Seite für browsergeklickte Admin-Links (Accept/Reject). */
  htmlPage(title, bodyHtml) {
    return '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8">'
      + '<meta name="viewport" content="width=device-width, initial-scale=1">'
      + '<title>' + title + ' – HeimatRadar</title>'
      + '<style>body{font-family:system-ui,sans-serif;max-width:40rem;margin:3rem auto;'
      + 'padding:0 1rem;line-height:1.5;color:#222}h1{font-size:1.4rem}a{color:#2b6}</style>'
      + '</head><body><h1>' + title + '</h1><p>' + bodyHtml + '</p></body></html>'
  },
}
