// i18n.js — Sprachumschaltung zur Laufzeit.
//
// Deutsch steht bereits fertig im HTML (tools/build-pages.mjs stempelt es aus
// de.json hinein). Dieses Modul wird deshalb nur aktiv, wenn jemand eine
// ANDERE Sprache wählt: Datei holen, alle [data-i18n] durchgehen, austauschen.
// Für Deutsch gibt es weder Netzanfrage noch Neuzeichnen — also auch kein
// Aufblitzen unübersetzter Platzhalter.
//
// Ersetzt den früheren CDN-Übersetzer (@andreasremdt/simple-translator): eine
// externe Abhängigkeit weniger, und `data-i18n-attr` sowie HTML-haltige Texte
// (Datenschutzhinweis, Fußzeile) verhalten sich hier genauso wie im Generator.
//
// Die Sprachwahl liegt in localStorage und in `?lang=` — der Parameter gewinnt,
// damit ein geteilter Link die Sprache mitbringt.

(function () {
  const DEFAULT_LANG = 'de'
  const STORE_KEY = 'heimatradar.lang'
  // Basis aus dem eigenen <script src> ableiten statt "/i18n" fest zu
  // verdrahten: so läuft das Bündel auch in einem Unterordner eines
  // fremden Webspace, nicht nur an der Wurzel einer PocketBase.
  const BASE = (document.currentScript ? document.currentScript.src : '')
    .replace(/inc\/heimatradar\/i18n\.js.*$/, '')
  const FILES = BASE + 'i18n'

  const dicts = { }          // lang → Übersetzungsobjekt
  let current = DEFAULT_LANG

  const lookup = (dict, key) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), dict)

  /** Eine Sprache holen (einmal pro Sitzung). */
  async function load(lang) {
    if (dicts[lang]) return dicts[lang]
    const r = await fetch(`${FILES}/${lang}.json`, { cache: 'no-cache' })
    if (!r.ok) throw new Error(`i18n ${lang}: HTTP ${r.status}`)
    dicts[lang] = await r.json()
    return dicts[lang]
  }

  /** Alle markierten Stellen auf `dict` umstellen. */
  function apply(dict, root = document) {
    for (const el of root.querySelectorAll('[data-i18n]')) {
      const key = el.getAttribute('data-i18n')
      const val = lookup(dict, key)
      if (val === undefined) continue          // fehlt → deutscher Text bleibt stehen
      const attr = el.getAttribute('data-i18n-attr')
      if (attr) { el.setAttribute(attr, val); continue }
      // HTML nur bei echtem Tag-Muster, nicht bei jedem "<": Fließtext wie
      // „a < b" verschwände sonst zur Hälfte im vermeintlichen Tag. Muss zur
      // gleichen Regel im Generator passen (tools/build-pages.mjs).
      if (/<\/?[a-zA-Z][^>]*>/.test(String(val))) el.innerHTML = val
      else el.textContent = val
    }
    document.documentElement.lang = current
  }

  /** Sprache setzen: Auswahl merken, Seite umstellen, Interessenten wecken. */
  async function setLanguage(lang) {
    if (!lang || lang === current) return
    try {
      const dict = await load(lang)
      current = lang
      try { localStorage.setItem(STORE_KEY, lang) } catch { /* privater Modus */ }
      apply(dict)
      window.dispatchEvent(new CustomEvent('hr:languagechange', { detail: { lang, dict } }))
    } catch (err) {
      console.warn('[i18n] Sprachwechsel fehlgeschlagen:', err.message)
    }
  }

  /** Gewünschte Sprache: ?lang= schlägt gemerkte Auswahl. */
  function preferred() {
    const p = new URLSearchParams(location.search).get('lang')
    if (p) return p
    try { return localStorage.getItem(STORE_KEY) || DEFAULT_LANG } catch { return DEFAULT_LANG }
  }

  const HR_I18N = {
    get lang() { return current },
    /** Übersetzungen der AKTUELLEN Sprache — für Texte, die JS selbst baut. */
    get dict() { return dicts[current] || {} },
    t(key, fallback = '') { const v = lookup(this.dict, key); return v === undefined ? fallback : v },
    setLanguage,
    /** Deutsch nachladen, damit `dict`/`t()` auch ohne Sprachwechsel etwas liefern. */
    ready: null,
  }
  window.HR_I18N = HR_I18N

  /** Auflösen, sobald das Dokument steht — dieses Modul liegt im <head>. */
  const domReady = new Promise(res => {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', res, { once: true })
    else res()
  })

  // Beim Start: Deutsch immer laden (JS-gebaute Texte brauchen es), und wenn
  // eine andere Sprache gewünscht ist, danach umstellen. Das Umstellen MUSS
  // auf das Dokument warten — sonst liefe der [data-i18n]-Durchlauf über eine
  // noch leere Seite und die gewählte Sprache bliebe unsichtbar.
  const want = preferred()
  HR_I18N.ready = load(DEFAULT_LANG)
    .then(() => domReady)
    .then(() => (want !== DEFAULT_LANG ? setLanguage(want) : undefined))
    .catch(err => console.warn('[i18n]', err.message))

  // Sprachauswahl im Kopfbereich verdrahten (existiert nicht auf jeder Seite).
  domReady.then(() => {
    const sel = document.getElementById('languageSelect')
    if (!sel) return
    sel.value = want
    sel.addEventListener('change', () => setLanguage(sel.value))
  })
})()
