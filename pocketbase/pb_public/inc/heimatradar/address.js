// address.js — Straßennamen vereinheitlichen.
//
// „Engersgaustr“, „Engersgaustr.“ und „Engersgaustrasse“ sind dieselbe Straße
// und müssen in der Liste nebeneinander stehen. Die Regeln gelten im Formular
// UND im Agenten; deshalb eine Datei ohne import/export, die beide laden: der
// Browser als <script>, der Agent per import. Sie legt nur HR_ADDRESS an.
//
// Was Regeln nicht wissen können („Engersgau Str.“ oder „Engersgaustraße“?),
// entscheidet der Agent anhand der Antwort des Kartendienstes.
;(function () {
  const SMALL_WORDS = new Set(['am', 'an', 'auf', 'aus', 'bei', 'beim', 'das', 'dem', 'den', 'der', 'des', 'die',
    'hinter', 'im', 'in', 'ob', 'und', 'von', 'vom', 'vor', 'zu', 'zum', 'zur'])

  // Ein großes „ß“ wären zwei Buchstaben.
  const upperFirst = (w) => (w[0] === 'ß' ? w : w[0].toUpperCase() + w.slice(1))

  /** Ausgeschriebene, richtig groß geschriebene Fassung eines Straßennamens. */
  function normalizeStreet(input) {
    let s = String(input ?? '').normalize('NFC').replace(/\s+/g, ' ').trim()
    // Durchgehend klein oder groß getippt: Wörter neu schreiben. Gemischtes
    // bleibt, wie es ist — „Am alten Rhein“ hat sich jemand überlegt.
    if (!/\p{Lu}/u.test(s) || !/[a-zäöü]/.test(s)) {
      s = s.toLowerCase().replace(/\p{L}+/gu, (w, at) => at > 0 && SMALL_WORDS.has(w) ? w : upperFirst(w))
    }
    return s
      .replace(/(?<=\p{L})(?:str\.|str(?![\p{L}])|stra(?:ss|ß|s)e(?!\p{L}))/giu, 'straße')
      .replace(/(?<!\p{L})(?:str\.|str(?![\p{L}])|stra(?:ss|ß|s)e(?!\p{L}))/giu, 'Straße')
      .replace(/(?<=\p{L})pl\./giu, 'platz')
      .replace(/(?<!\p{L})pl\./giu, 'Platz')
      .replace(/(straße|platz)(?=\d)/giu, '$1 ')
      .replace(/^\p{Ll}/u, upperFirst)
      .trim()
  }

  /**
   * Straße und Hausnummer. Automatisches Ausfüllen schreibt oft beides in das
   * erste Feld; die Nummer wandert hinüber, wenn das zweite leer ist oder
   * dasselbe enthält.
   */
  function normalizeAddress(street, number) {
    // Bis sich nichts mehr ändert: Der Agent schreibt bei jeder Abweichung, ein
    // Name, der hin- und herspringt, ergäbe eine Schleife.
    let a = tidyOnce(street, number)
    for (let i = 0; i < 5; i++) {
      const next = tidyOnce(a.street, a.number)
      if (next.street === a.street && next.number === a.number) break
      a = next
    }
    return a
  }

  function tidyOnce(street, number) {
    let s = String(street ?? '').replace(/\s+/g, ' ').trim()
    let n = String(number ?? '').replace(/\s+/g, ' ').trim()
    const hit = s.match(/^(.*\p{L}{3,}\.?),? ?(\d+ ?[a-z]?)$/iu)
    const plain = (x) => x.replace(/ /g, '').toLowerCase()
    if (hit && (!n || plain(n) === plain(hit[2]))) { s = hit[1]; n = n || hit[2] }
    return { street: normalizeStreet(s), number: n }
  }

  /** Vergleichsform: gleich, wenn sich zwei Namen nur in der Schreibweise unterscheiden. */
  function streetKey(street) {
    return normalizeStreet(street).toLowerCase()
      .replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
      .replace(/[^\p{L}\d]/gu, '')
  }

  /** Für die Suche: „strasse“ und „str.“ finden „straße“. */
  const searchText = (text) => String(text ?? '').toLowerCase().replace(/ß/g, 'ss').replace(/str\.(?=\s|$)/g, 'str')

  globalThis.HR_ADDRESS = { normalizeStreet, normalizeAddress, streetKey, searchText }
})()
