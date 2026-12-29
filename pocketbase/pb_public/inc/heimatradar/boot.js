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
    ticket: '',
    /** [data-konfig] aus config.json, [data-feld] aus den Impressum-Angaben füllen. */
    fillConfig: () => fill('konfig', HR.config),
    fillImprint: (values) => fill('feld', values || {}),
    ready: null,
  }
  window.HR = HR

  function fill(name, values) {
    for (const el of document.querySelectorAll('[data-' + name + ']')) {
      const v = String(values[el.dataset[name]] || '')
      el.textContent = v
      if (el.tagName === 'A') el.href = 'mailto:' + v
      const row = el.closest('dl > div')
      if (row) row.hidden = !v
    }
  }

  /**
   * „Problem melden": eine Mail vorbereiten, die schon enthält, was man zum
   * Nachstellen braucht. Von der Adresse nur der Pfad, dahinter stehen in
   * manchen Links Zugangsdaten.
   */
  async function reportProblem(ev) {
    ev.preventDefault()
    const t = (s) => (window.HR_I18N ? HR_I18N.t(s) : s)
    const to = (await HR.client.imprint())?.email || HR.config.kontakt_mail || ''
    const body = [t('Was wolltest du tun, und was ist stattdessen passiert?'), '', '', '', '---',
      location.origin + location.pathname, navigator.userAgent,
      innerWidth + ' × ' + innerHeight + ', ' + document.documentElement.lang + ', ' + document.documentElement.dataset.theme,
      new Date().toISOString()].join('\r\n')
    location.href = 'mailto:' + to + '?subject=' + encodeURIComponent('HeimatRadar: ' + t('Problem melden')) + '&body=' + encodeURIComponent(body)
  }

  /** Auflösen, sobald das Dokument steht — dieses Modul liegt im <head>. */
  const domReady = new Promise(res => {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', res, { once: true })
    else res()
  })

  // Auf BEIDES warten: Konfiguration UND Dokument. Sonst greifen die Aufrufer
  // (und der Aufbau der Sprachauswahl unten) ins Leere, wenn die
  // config.json-Anfrage schneller ist als das Parsen der Seite.
  HR.ready = Promise.all([loadConfig(), domReady]).then(async ([config]) => {
    HR.config = config
    HR.client = new HeimatRadarClient({
      pocketbase_uri: config.pocketbase_uri || window.location.origin,
      market: config.market || '',
      orga_gruppe: config.orga_gruppe || '',
      accessKey: config.access_key || '',
    })
    await enterByLink()
    HR.client.checkLoginState()
    document.getElementById('problemMelden')?.addEventListener('click', reportProblem)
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

  /**
   * Persönlicher Link aus einer Mail: #zugang=… meldet an, #ticket=… erlaubt
   * zusätzlich ein neues Passwort (passwort.html). Beides verschwindet sofort aus
   * der Adresszeile, damit es nicht mit weitergegeben wird.
   */
  async function enterByLink() {
    const p = new URLSearchParams(location.hash.slice(1)), token = p.get('zugang')
    if (!token) return
    HR.ticket = p.get('ticket') || ''
    history.replaceState(null, '', location.pathname + location.search)
    if (await HR.client.loginWithToken(token)) return
    location.replace('login.html?grund=abgelaufen')
    await new Promise(() => {})   // die Seite nicht noch kurz ohne Anmeldung aufbauen
  }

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
