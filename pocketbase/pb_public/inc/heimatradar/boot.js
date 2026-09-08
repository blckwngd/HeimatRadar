// boot.js — gemeinsamer Start jeder HeimatRadar-Seite.
//
// Lädt config.json (erzeugt aus pb_hooks/config.js) und baut daraus den
// HeimatRadarClient. Jede Seite wartet auf `HR.ready` statt selbst zu
// konfigurieren — früher stand die Konfiguration serverseitig im HTML, was die
// Seiten an genau die eine PocketBase-Instanz band, die sie ausgeliefert hat.
//
// `pocketbase_uri` leer (oder fehlend) heißt: dieselbe Herkunft wie die Seite.
// Das ist der Normalfall, wenn PocketBase die Seiten selbst ausliefert. Wird
// das Frontend separat gehostet, trägt man dort die PocketBase-URL ein — sonst
// ändert sich nichts.

(function () {
  const BASE = (document.currentScript ? document.currentScript.src : '')
    .replace(/inc\/heimatradar\/boot\.js.*$/, '')

  const FALLBACK = {
    pocketbase_uri: '',
    languages: { de: 'Deutsch' },
    initial_page: 'karte',
    initial_coords: [50.45, 7.543],
    initial_zoom: 15,
    event_plz: '', event_ort: '', event_land: '',
    enable_entry_edit: false,
    enable_clustering: false,
  }

  async function loadConfig() {
    try {
      const r = await fetch(BASE + 'config.json', { cache: 'no-cache' })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return Object.assign({}, FALLBACK, await r.json())
    } catch (err) {
      console.warn('[boot] config.json nicht ladbar (' + err.message + ') — Vorgaben werden benutzt')
      return Object.assign({}, FALLBACK)
    }
  }

  const HR = {
    base: BASE,
    config: null,
    client: null,
    ready: null,
  }
  window.HR = HR

  /** Auflösen, sobald das Dokument steht — dieses Modul liegt im <head>. */
  const domReady = new Promise(res => {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', res, { once: true })
    else res()
  })

  // Auf BEIDES warten: Konfiguration UND Dokument. Sonst greifen die Aufrufer
  // (und der Aufbau der Sprachauswahl unten) ins Leere, wenn die
  // config.json-Anfrage schneller ist als das Parsen der Seite.
  HR.ready = Promise.all([loadConfig(), domReady]).then(([config]) => {
    HR.config = config
    HR.client = new HeimatRadarClient({
      pocketbase_uri: config.pocketbase_uri || window.location.origin,
    })
    HR.client.checkLoginState()
    fillLanguageSelect(config)
    return HR
  })

  /** Sprachauswahl mit den konfigurierten Sprachen füllen. */
  function fillLanguageSelect(config) {
    const sel = document.getElementById('languageSelect')
    if (!sel) return
    const langs = config.languages || { de: 'Deutsch' }
    // Nur ergänzen, was die Vorlage nicht schon enthält — der Generator legt
    // Deutsch fest an, damit ohne JavaScript eine gültige Option dasteht.
    for (const [code, label] of Object.entries(langs)) {
      if (sel.querySelector(`option[value="${code}"]`)) continue
      const o = document.createElement('option')
      o.value = code; o.textContent = label
      sel.appendChild(o)
    }
    if (window.HR_I18N) sel.value = window.HR_I18N.lang
    // Eine einzige Sprache braucht keine Auswahl.
    if (Object.keys(langs).length < 2) sel.parentElement?.setAttribute('hidden', '')
  }
})()
