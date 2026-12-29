// boot.js — gemeinsamer Start jeder HeimatRadar-Seite.
//
// Lädt config.json (für jeden Flohmarkt erzeugt, siehe tools/build-pages.mjs) und baut daraus den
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
    initial_coords: [51.16, 10.45],
    initial_zoom: 6,
    event_plz: '', event_ort: '', event_land: '',
    enable_entry_edit: false,
    enable_clustering: false,
  }

  async function loadConfig() {
    try {
      // Neben der SEITE, nicht neben der Bibliothek: Weitere Flohmärkte liegen
      // in eigenen Ordnern und teilen sich inc/.
      const r = await fetch('config.json', { cache: 'no-cache' })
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
      market: config.market || '',
      orga_gruppe: config.orga_gruppe || '',
    })
    HR.client.checkLoginState()
    fillLanguageSelect(config)
    // Termin, Gebiet und Kontakt an i18n.js weiterreichen. Der Generator hat
    // sie schon in den DEUTSCHEN Satz eingesetzt; gebraucht werden sie nur,
    // wenn eine Übersetzung greift, denn die trägt die Platzhalter noch.
    // `HR_setzePlatzhalter` existiert erst, wenn i18n.js geladen ist — das ist
    // ein Modul und läuft nach diesem Script, deshalb der Mikrotask.
    const werte = {
      markt: config.market_name,
      datum: config.event_datum, zeit: config.event_zeit, gebiet: config.event_gebiet,
      ort: config.event_ort, plz: config.event_plz, land: config.event_land,
      mail: config.kontakt_mail, telefon: config.kontakt_telefon,
      verantwortlich: config.kontakt_verantwortlich || config.kontakt_mail,
    }
    Promise.resolve().then(() => window.HR_setzePlatzhalter?.(werte))
    // Den Menüpunkt „Anmeldungen" nur Mitgliedern der Orga-Gruppe zeigen. Das
    // ist Bequemlichkeit, keine Absicherung — wer orga.html direkt aufruft,
    // sieht ohne Gruppenrecht ohnehin keine unfreigegebenen Stände, weil Ajnas
    // listRule entscheidet und nicht diese Zeile.
    if (HR.client.isLoggedIn()) {
      HR.client.istOrganisator().then(ja => {
        if (!ja) return
        for (const el of document.getElementsByClassName('isOrga')) el.style.display = ''
      }).catch(() => {})
      HR.client.istBetreiber().then(ja => {
        if (!ja) return
        for (const el of document.getElementsByClassName('isBetreiber')) {
          el.style.display = ''
          // Gibt es nur an der Wurzel, unter einer eigenen Domain also nicht.
          const eigene = config.market_url && window.location.href.startsWith(config.market_url)
          el.href = (eigene ? config.home_url : BASE) + 'flohmaerkte.html'
        }
      }).catch(() => {})
    }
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
