// heimatradar.js — Karte, Liste und der HeimatRadar-Client.
//
// Zwei Betriebsarten aus EINER Codebasis (`config.mode`):
//   'screen' — interaktive Karte: Clustering, Gesten, GPS, Live-Aktualisierung.
//   'print'  — Aushang: feste Blattmaße, nummerierte Marker, kein Bedienzeug.
// Früher war das ein `isPrintView`-Flag, das quer durch die Funktionen
// gereicht wurde; die Druckansicht war die Bildschirmseite mit ausgeblendeten
// Teilen. Getrennte Modi machen sichtbar, was auf Papier anders sein MUSS.
//
// MARKER: eigene SVG-Nadeln (L.divIcon) statt Leaflet.ExtraMarkers +
// FontAwesome. Das spart nicht nur ~1,5 MB CDN-Last, sondern erlaubt vor allem
// NUMMERN auf den Nadeln — auf einem gedruckten Plan sind zwanzig gleiche
// grüne Punkte sonst nicht der Liste zuzuordnen.

var map
var markerLayer
var markersById = {}
var gpsCentered = false
var hrStands = []          // zuletzt gerenderte Stände, in Anzeigereihenfolge

// Übersetzen — der deutsche Satz ist der Schlüssel (siehe i18n.js, lang/en.js).
// Ohne das Modul (sehr alter Browser) bleibt es bei Deutsch; nur die
// Platzhalter werden noch eingesetzt.
const t = (text, werte) => (window.HR_I18N
  ? HR_I18N.t(text, werte)
  : String(text).replace(/\{(\w+)\}/g, (m, k) => (werte && k in werte) ? String(werte[k]) : m))

// ─── Darstellung der Stände ────────────────────────────────────────────────

// Symbol je Standtyp, gezeichnet auf 24×24. Keine Emojis: Die sehen auf jedem
// Gerät anders aus und waren in der Nadel kaum zu erkennen.
const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="none"/>`
const STAND_SYMBOL = {
  store: '<path d="M4.5 2.5h15L22 9a2.5 2.5 0 0 1-5 .6 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0A2.5 2.5 0 0 1 2 9z" fill="#fff" stroke="none"/><path d="M4.7 13.5v8M19.3 13.5v8M4.7 16.3h14.6"/>',
  cart: '<path d="M2 3.5h3.2l2.6 11.3h10.4L20.7 7H6.2"/>' + dot(9.3, 19.6, 1.9) + dot(17, 19.6, 1.9),
  food: '<path d="M4.5 2.5V8a3 3 0 0 0 6 0V2.5M7.5 2.5v19M17.5 21.5v-19c-2.6 1.6-3.6 4.6-3.6 8.5 0 1.6 1.2 2.6 3.6 2.6"/>',
  coffee: '<path d="M3.5 9.5h13v6a4.5 4.5 0 0 1-4.5 4.500H8a4.5 4.5 0 0 1-4.5-4.500zM16.5 11h1.300a2.7 2.7 0 0 1 0 5.400h-1.300M7.5 2.500v3.500M12.5 2.500v3.5"/>',
  info: dot(12, 4.7, 2.4) + '<path d="M12 11v10" stroke-width="4"/>',
  parking: '<path d="M7.5 21.500v-19h5.300a5.4 5.4 0 0 1 0 10.800H7.5" stroke-width="3.6"/>',
  toilet: dot(6.5, 4, 2.3) + dot(17.5, 4, 2.3) + '<path d="M6.5 9.500v11.5" stroke-width="4.4"/><path d="M17.5 8.500l3.6 7.500h-7.200zM17.5 16v5" stroke-width="2.4" fill="#fff"/>',
}

/** Nadel am Bildschirm: weißes Symbol auf grünem Grund. */
function standIcon(kind) {
  const size = [40, 48]
  return L.divIcon({
    html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 48" width="${size[0]}" height="${size[1]}" aria-hidden="true">
      <path d="M20 46C20 46 37 28.5 37 19A17 17 0 1 0 3 19C3 28.5 20 46 20 46Z"
            fill="#357a0d" stroke="#ffffff" stroke-width="2.5"/>
      <g transform="translate(8.6 7.6) scale(.95)" fill="none" stroke="#ffffff" stroke-width="2.2"
         stroke-linecap="round" stroke-linejoin="round">${STAND_SYMBOL[kind] || STAND_SYMBOL.store}</g>
    </svg>`,
    className: 'hr-pin',
    iconSize: size,
    iconAnchor: [20, 46],
    popupAnchor: [0, -42],
  })
}

/**
 * Nadel für den Druck, als Inline-SVG. `label` steht im Kopf der Nadel: die
 * laufende Nummer aus der Liste.
 * `count > 1` setzt zusätzlich ein Abzeichen: so viele Stände teilen sich
 * diese Nadel (siehe groupNearby).
 *
 * Der viewBox-Ursprung liegt bei -4/-2, damit rechts oben Platz fürs
 * Abzeichen ist, OHNE dass die Nadelspitze aus der Mitte rutscht: die Spitze
 * sitzt bei x=15, das ist in einer 38 breiten Box ab -4 exakt die Hälfte.
 */
function numberIcon(label, opts = {}) {
  const size = [30, 35], fs = 12
  const badge = opts.count > 1 ? `
      <circle cx="27" cy="4" r="7.5" fill="#1d4d06" stroke="#ffffff" stroke-width="1.8"/>
      <text x="27" y="4" text-anchor="middle" dominant-baseline="central"
            font-family="system-ui, sans-serif" font-size="9" font-weight="700"
            fill="#ffffff">${opts.count}</text>` : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -2 38 44" width="${size[0]}" height="${size[1]}">
      <path d="M15 39C15 39 28 23.5 28 14A13 13 0 1 0 2 14C2 23.5 15 39 15 39Z"
            fill="#3f8f10" stroke="#ffffff" stroke-width="2"/>
      <circle cx="15" cy="14" r="9" fill="#ffffff"/>
      <text x="15" y="14" text-anchor="middle" dominant-baseline="central"
            font-family="system-ui, sans-serif" font-size="${fs}" font-weight="700"
            fill="#1d4d06">${label}</text>${badge}
    </svg>`
  return L.divIcon({
    html: svg,
    className: 'hr-pin',
    iconSize: size,
    iconAnchor: [size[0] / 2, size[1] * 0.932],   // Spitze bei y=39 von -2..42
    popupAnchor: [0, -size[1] + 6],
  })
}

// Abstand in BILDSCHIRMPUNKTEN, ab dem zwei Nadeln als „dieselbe Stelle"
// gelten. Bewusst in Pixeln und nicht in Metern: ob zwei Nadeln einander
// verdecken, hängt am Maßstab des Ausdrucks, nicht an der Geografie.
const GROUP_PX = 26

/**
 * Eng beieinanderliegende Stände zu einer Nadel zusammenfassen.
 *
 * Auf einem gedruckten Plan verdecken sich Nachbarn sonst gegenseitig — man
 * sieht drei Nadeln, findet aber nur zwei Nummern. Gruppen bekommen EINE
 * Nummer, die sich mehrere Tabellenzeilen teilen; das Abzeichen an der Nadel
 * sagt, wie viele Stände dort sind.
 *
 * Die Reihenfolge ist die der (nach Straße sortierten) Liste, und eine Gruppe
 * bekommt ihre Nummer, wenn ihr ERSTES Mitglied auftaucht. Dadurch laufen die
 * Nummern in der Liste weiter aufwärts; nur wenn eine Gruppe über Straßen
 * hinweggeht (Eckhaus), wiederholt sich eine Nummer weiter unten.
 *
 * Muss NACH dem Festlegen des Ausschnitts laufen — vorher steht der Maßstab
 * nicht fest, den die Pixelrechnung braucht.
 *
 * @returns {Array<{lat:number, lon:number, members:Array}>}
 */
function groupNearby(staende, thresholdPx = GROUP_PX) {
  const groups = []
  for (const s of staende) {
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lon)) continue
    const p = map.latLngToContainerPoint([s.lat, s.lon])
    let hit = null
    for (const g of groups) {
      const q = map.latLngToContainerPoint([g.lat, g.lon])
      if (Math.hypot(p.x - q.x, p.y - q.y) <= thresholdPx) { hit = g; break }
    }
    if (hit) {
      hit.members.push(s)
      // Nadel in den Schwerpunkt setzen: bei einem Abstand unter der Schwelle
      // sind das wenige Meter, dafür steht sie nicht zufällig auf einem der
      // Grundstücke und suggeriert eine Genauigkeit, die es nicht gibt.
      hit.lat = hit.members.reduce((a, m) => a + m.lat, 0) / hit.members.length
      hit.lon = hit.members.reduce((a, m) => a + m.lon, 0) / hit.members.length
    } else {
      groups.push({ lat: s.lat, lon: s.lon, members: [s] })
    }
  }
  return groups
}

// Plattformabhängiger Maps-Link: Apple-Geräte in Apple Maps, sonst Google.
function mapsUrl(strasse, hausnummer, config) {
  const q = encodeURIComponent(`${strasse} ${hausnummer}, ${config.eventPlz || ''} ${config.eventCity || ''}`.trim())
  return /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent || '')
    ? `https://maps.apple.com/?q=${q}`
    : `https://www.google.com/maps/search/?api=1&query=${q}`
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

/**
 * „Stand" passend zur Zahl. Polnisch und Ukrainisch haben mehrere
 * Mehrzahlformen, Türkisch beugt nach Zahlen gar nicht. Welche Form gilt, sagt
 * Intl.PluralRules; der Katalog führt sie als `Stände (few|many|other)`. Ohne
 * Eintrag bleibt es bei „Stände".
 */
function standEinheit(anzahl) {
  const form = new Intl.PluralRules(window.HR_I18N?.lang || 'de').select(Number(anzahl) || 0)
  if (form === 'one') return t('Stand')
  const key = `Stände (${form})`
  const wort = t(key)
  return wort === key ? t('Stände') : wort
}

function popupHtml(stand, config) {
  const einheit = standEinheit(stand.anzahl)
  const link = config.mode === 'print' ? ''
    : `<br><a href="${mapsUrl(stand.strasse, stand.hausnummer, config)}" target="_blank" rel="noopener">${t('In Maps öffnen')}</a>`
  // Nummern nur im Ausdruck, siehe updateTable.
  const nr = config.mode === 'print' ? `${esc(stand.nr)}. ` : ''
  return `<b>${nr}${esc(stand.strasse)} ${esc(stand.hausnummer)}</b>`
    + `<br>${esc(stand.anzahl)} ${esc(einheit)}`
    + (stand.angebot ? `<br>${esc(stand.angebot)}` : '')
    + link
}

// ─── Liste ─────────────────────────────────────────────────────────────────

function updateTable(staende, config) {
  const body = document.getElementById('tableContent')
  if (!body) return
  body.innerHTML = ''

  let prevNr = null
  for (const stand of staende) {
    const tr = document.createElement('tr')
    tr.id = 'stand-' + stand.id
    tr.dataset.standId = stand.id
    // Suchtext vorberechnen — der Filter läuft bei jedem Tastendruck.
    tr.dataset.search = HR_ADDRESS.searchText(`${stand.strasse} ${stand.hausnummer} ${stand.angebot}`)

    // Nummern gibt es NUR im Ausdruck. Am Bildschirm tragen die Nadeln das
    // Symbol des Standtyps (man sieht auf einen Blick, wo es Kaffee gibt) und
    // die Verbindung zur Liste stellt der Fingertipp her — eine Nummernspalte
    // verspräche dort eine Zuordnung, die die Karte gar nicht anbietet.
    if (config.mode === 'print') {
      const nr = document.createElement('td')
      nr.className = 'hr-col-nr'
      nr.textContent = stand.nr
      // Teilen sich zwei aufeinanderfolgende Zeilen eine Nummer (zusammen-
      // gefasste Nadel), gehören sie zusammen — Trennlinie weg, damit man das
      // sieht, statt die Wiederholung für einen Fehler zu halten.
      if (stand.nr === prevNr) tr.classList.add('hr-row-same-nr')
      prevNr = stand.nr
      tr.appendChild(nr)
    }

    const addr = document.createElement('td')
    addr.className = 'hr-addr'
    if (config.mode === 'print') {
      addr.textContent = `${stand.strasse} ${stand.hausnummer}`
    } else {
      const a = document.createElement('a')
      if (stand.lat && stand.lon) {
        // Ein Link, damit die Liste auch per Tastatur zur Karte führt. Den Weg
        // zu Google oder Apple Maps bietet das Infofenster der Nadel.
        a.href = '#map'
        a.className = 'hr-zur-karte'
      } else {
        // Ohne Koordinaten gibt es keine Nadel, zu der man springen könnte.
        a.href = mapsUrl(stand.strasse, stand.hausnummer, config)
        a.target = '_blank'; a.rel = 'noopener'
      }
      a.textContent = `${stand.strasse} ${stand.hausnummer}`
      addr.appendChild(a)
    }
    tr.appendChild(addr)

    const anzahl = document.createElement('td')
    anzahl.className = 'hr-col-anzahl'
    anzahl.textContent = stand.anzahl || '–'
    // Beschriftung für die gestapelte Darstellung auf schmalen Geräten: dort
    // entfällt die Kopfzeile und die nackte Zahl wäre nicht deutbar.
    anzahl.dataset.label = t('Stände')
    tr.appendChild(anzahl)

    const angebot = document.createElement('td')
    angebot.className = 'hr-col-angebot'
    angebot.textContent = stand.angebot || '–'
    tr.appendChild(angebot)

    // Eigene Stände: markieren, Freigabe-Stand zeigen, direkt zum Bearbeiten.
    if (stand.mine && config.mode !== 'print') {
      tr.classList.add('hr-mine')
      const mine = document.createElement('div')
      mine.className = 'hr-mine-badges'
      const b = document.createElement('span')
      b.className = 'hr-badge'
      b.textContent = t('Mein Stand')
      mine.appendChild(b)
      if (!stand.verifiziert) {
        const w = document.createElement('span')
        w.className = 'hr-badge hr-badge-wartet'
        w.textContent = t('wartet auf Freigabe')
        mine.appendChild(w)
      }
      if (config.enableEntryEdit) {
        const e = document.createElement('a')
        e.href = 'registrierung.html?stand=' + encodeURIComponent(String(stand.id).replace(/^[^:]+:/, ''))
        e.textContent = t('bearbeiten')
        mine.appendChild(e)
      }
      addr.appendChild(mine)
    }

    if (config.mode !== 'print') {
      tr.classList.add('hr-row-linked')
      tr.addEventListener('mouseenter', () => focusStand(stand.id))
      tr.addEventListener('click', (e) => {
        // Andere Links der Zeile (bearbeiten) behalten ihr eigenes Ziel.
        if (e.target.closest('a:not(.hr-zur-karte)')) return
        e.preventDefault()
        focusStand(stand.id, true)
      })
    }
    body.appendChild(tr)
  }

  const empty = document.getElementById('tableEmpty')
  if (empty) empty.hidden = staende.length > 0

  updateSummary(staende, config)
}

// Breite der Bedienknöpfe links auf der Karte.
const KNOPFLEISTE_PX = 56

/** Marker zum Listeneintrag hervorheben (und auf Klick anspringen). */
function focusStand(id, pan) {
  const m = markersById[id]
  if (!m) return
  map.closePopup()
  if (!pan) { m.openPopup(); return }
  // Steckt die Nadel in einer Gruppe, erst so weit hineinzoomen, dass sie
  // einzeln steht.
  const zeigen = () => {
    m.openPopup()
    const p = map.latLngToContainerPoint(m.getLatLng()), s = map.getSize()
    map.panBy([p.x - s.x / 2 - (s.x < 700 ? KNOPFLEISTE_PX / 2 : 0), p.y - s.y * 0.6])
  }
  if (markerLayer.zoomToShowLayer) markerLayer.zoomToShowLayer(m, zeigen); else zeigen()
  // Auf dem Handy liegt die Karte beim Lesen der Liste weit oben außerhalb des
  // Bildes — ein Sprung dorthin ohne Scrollen bliebe unsichtbar.
  const mapEl = document.getElementById('map')
  const r = mapEl.getBoundingClientRect()
  // Auch halb verdeckt genügt nicht: Das Infofenster steht in der Kartenmitte.
  const zuSehen = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0)
  if (zuSehen < Math.min(r.height, window.innerHeight) * 0.8) {
    mapEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
}

function updateSummary(staende, config) {
  const el = document.getElementById('summary')
  if (!el) return
  const gesamt = staende.reduce((n, s) => n + (parseInt(s.anzahl, 10) || 0), 0)
  if (staende.length === 1) {
    el.innerHTML = t(gesamt > 1
      ? 'Es sind bereits <b>{staende} Stände an einem Standort</b> registriert.'
      : 'Es ist bereits <b>ein Stand</b> registriert.', { staende: gesamt })
    return
  }
  el.innerHTML = t(config.mode === 'print'
    ? '{staende} Stände an {orte} Standorten — die Nummern auf der Karte entsprechen der Liste.'
    : 'Es sind bereits <b>{staende} Stände an {orte} Standorten</b> registriert.',
    { staende: gesamt, orte: staende.length })
}

/**
 * Schwebender Rückweg zur Karte. Sichtbar nur, solange die Karte NICHT im
 * Bild ist — beim Lesen der Liste ist sie hunderte Pixel entfernt, über der
 * Karte selbst wäre der Knopf bloß im Weg.
 *
 * IntersectionObserver statt scroll-Listener: kein Rechnen pro Scroll-Frame,
 * und das ist auf einem Mittelklasse-Telefon ein spürbarer Unterschied.
 */
function setupBackToMap() {
  const btn = document.getElementById('backToMap')
  const mapEl = document.getElementById('map')
  if (!btn || !mapEl) return
  btn.addEventListener('click', () => {
    mapEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
  if (!('IntersectionObserver' in window)) return   // ohne Beobachter bleibt er aus
  new IntersectionObserver(
    ([entry]) => { btn.hidden = entry.isIntersecting },
    { rootMargin: '-80px 0px 0px 0px' }   // erst zeigen, wenn wirklich weg
  ).observe(mapEl)
}

/** Freitextfilter über der Liste (nur Bildschirm). */
function setupTableFilter() {
  const input = document.getElementById('tableFilter')
  if (!input) return
  input.addEventListener('input', () => {
    const q = HR_ADDRESS.searchText(input.value.trim())
    for (const tr of document.querySelectorAll('#tableContent tr')) {
      tr.hidden = q && !tr.dataset.search.includes(q)
    }
  })
}

// ─── Karte ─────────────────────────────────────────────────────────────────

function updateMap(staende, config) {
  if (!markerLayer) return
  const seen = {}
  for (const stand of staende) {
    if (!stand.lat || !stand.lon) {
      console.warn(`[karte] ohne Koordinaten: ${stand.strasse} ${stand.hausnummer}`)
      continue
    }
    seen[stand.id] = true
    const latlng = [stand.lat, stand.lon]
    const icon = config.mode === 'print' ? numberIcon(stand.nr) : standIcon(stand.icon)
    const title = `${config.mode === 'print' ? stand.nr + '. ' : ''}${stand.strasse} ${stand.hausnummer}`
    const html = popupHtml(stand, config)
    let m = markersById[stand.id]
    if (m) {
      // Nur anfassen, was sich geändert hat: Leaflet blendet ein offenes
      // Infofenster beim Neusetzen kurz aus.
      if (!m.getLatLng().equals(latlng)) m.setLatLng(latlng)
      if (m.options.icon.options.html !== icon.options.html) m.setIcon(icon)
      if (m.getPopup().getContent() !== html) m.setPopupContent(html)
    } else {
      m = L.marker(latlng, {
        icon,
        title,
        // Nur für die Organisation, und nur, wenn die Seite einen Weg zum
        // Speichern mitgibt. Ein ziehbarer Marker ohne `onMove` wäre eine
        // Bewegung, die niemand sichert.
        draggable: !!(config.canMove && config.onMove),
      })
      // Schmaler und links eingerückt, damit die Bedienknöpfe der Karte auf dem
      // Handy nichts vom Text verdecken.
      m.bindPopup(html, {
        maxWidth: Math.min(300, map.getSize().x - 110),
        autoPanPaddingTopLeft: [KNOPFLEISTE_PX, 10],
        autoPanPaddingBottomRight: [10, 10],
      })
      if (config.canMove && config.onMove) {
        // RÜCKFRAGE, UND ZURÜCKSPRINGEN BEI NEIN. Auf einem Touchscreen ist ein
        // Ziehen schnell versehentlich passiert; ohne Rückfrage wäre ein Stand
        // dann still woanders, und niemand wüsste, wo er vorher war. Der
        // alte Punkt steht hier im Abschluss, also lässt sich genau dorthin
        // zurücksetzen.
        const vorher = [stand.lat, stand.lon]
        m.on('dragend', async () => {
          const neu = m.getLatLng()
          const wo = `${stand.strasse || ''} ${stand.hausnummer || ''}`.trim() || stand.nr
          const frage = t('Marker von „{wo}" hierher verschieben?', { wo })
            + '\n\n' + neu.lat.toFixed(6) + ', ' + neu.lng.toFixed(6)
          if (!window.confirm(frage)) { m.setLatLng(vorher); return }
          try {
            await config.onMove(stand, neu.lat, neu.lng)
            stand.lat = neu.lat
            stand.lon = neu.lng
          } catch (err) {
            console.error('[karte] Verschieben fehlgeschlagen:', err)
            m.setLatLng(vorher)
            window.alert(t('Das Verschieben hat nicht geklappt.'))
          }
        })
      }
      markersById[stand.id] = m
      markerLayer.addLayer(m)
    }
  }
  for (const id in markersById) {
    if (!seen[id]) { markerLayer.removeLayer(markersById[id]); delete markersById[id] }
  }
}

function compareStreetAddress(a, b) {
  const s = a.strasse.localeCompare(b.strasse, 'de', { ignorePunctuation: true })
  return s !== 0 ? s : a.hausnummer.localeCompare(b.hausnummer, 'de', { numeric: true })
}

/**
 * Alle Stände ins Bild holen. Rechnet aus den Koordinaten, nicht aus den
 * Markern — im Druck muss der Ausschnitt VOR dem Setzen der Nadeln stehen,
 * weil die Gruppierung den Maßstab braucht. Ohne Nachzoomen: das schob früher
 * Randstände wieder aus dem Bild.
 */
function fitToStands(staende, padding) {
  const pts = (staende || []).filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lon))
    .map(s => [s.lat, s.lon])
  if (!pts.length) return
  map.invalidateSize()
  map.fitBounds(L.latLngBounds(pts), { padding: padding || [24, 24], maxZoom: 18 })
}

/**
 * Druckansicht: Ausschnitt festlegen → gruppieren → nummerieren → zeichnen.
 * @returns {Array} die Stände in ANZEIGEREIHENFOLGE (nach Gruppe)
 */
function layoutPrint(staende, config) {
  fitToStands(staende, [22, 22])
  const groups = groupNearby(staende)
  groups.forEach((g, i) => {
    g.nr = i + 1
    g.members.sort(compareStreetAddress)
    for (const m of g.members) m.nr = g.nr
  })
  // Nadeln neu setzen: eine je Gruppe.
  for (const id in markersById) { markerLayer.removeLayer(markersById[id]); delete markersById[id] }
  for (const g of groups) {
    const m = L.marker([g.lat, g.lon], {
      icon: numberIcon(g.nr, { count: g.members.length }),
      title: g.members.map(s => `${s.strasse} ${s.hausnummer}`).join(' · '),
      interactive: false,
    })
    markersById['g' + g.nr] = m
    markerLayer.addLayer(m)
  }
  // Liste NACH GRUPPEN ausgeben, nicht rein alphabetisch. Sonst taucht eine
  // Nummer weiter unten noch einmal auf (ein Stand, den die Gruppierung zu
  // früheren Nachbarn gezogen hat) und sieht wie ein Fehler aus. So laufen die
  // Nummern lückenlos aufwärts und jede steht als ein Block zusammen — und
  // weil die Gruppen in Straßenreihenfolge nummeriert sind, bleibt die Liste
  // praktisch alphabetisch. Zusammengehörige Adressen stehen ohnehin da, wo
  // Besucher sie suchen: beieinander.
  return groups.flatMap(g => g.members)
}

// Der UMD-Build von leaflet-gesture-handling (1.2.x) registriert seinen
// Handler NICHT selbst. Ohne diesen Hook ist `gestureHandling: true` unten
// wirkungslos — und dann zieht auf dem Handy ein Wisch mit EINEM Finger die
// Karte, statt die Seite zu scrollen: Man kommt an der Karte vorbei nicht mehr
// zur Liste. Muss vor dem ersten L.map() laufen.
let gestureHookInstalled = false
function installGestureHandling() {
  if (gestureHookInstalled) return false
  const GH = window.leafletGestureHandling && window.leafletGestureHandling.GestureHandling
  if (!GH) return false
  L.Map.addInitHook('addHandler', 'gestureHandling', GH)
  gestureHookInstalled = true
  return true
}

/**
 * Im Vollbild gibt es keine Seite, die sich mitbewegen müsste: Dort verschiebt
 * ein Finger die Karte, und das Mausrad zoomt ohne Strg.
 */
function freeGesturesInFullscreen() {
  const free = map.isFullscreen()
  // Über die Liste statt `map.gestureHandling`: Je nach Ladeweg ist die Steuerung zweimal eingehängt.
  for (const h of map._handlers) {
    if (h instanceof window.leafletGestureHandling.GestureHandling) free ? h.disable() : h.enable()
  }
  map.getContainer().classList.remove('leaflet-gesture-handling-touch-warning', 'leaflet-gesture-handling-scroll-warning')
}

/**
 * Marker-Ebene aufbauen: gruppierend oder nicht.
 *
 * Die Stärke der Gruppierung ist Geschmackssache und hängt an der Dichte des
 * Ortes — deshalb einstellbar über `cluster_radius` in config.js UND, fürs
 * Ausprobieren ohne Neubau, über `?cluster=<Punkte>` an der Adresse
 * (`?cluster=off` schaltet sie ab). Der Parameter gewinnt.
 */
function buildMarkerLayer(config) {
  const param = new URLSearchParams(location.search).get('cluster')
  let on = !!config.clustering
  let radius = Number.isFinite(config.clusterRadius) ? config.clusterRadius : 45

  if (param !== null) {
    if (/^(off|aus|0|false|nein)$/i.test(param)) on = false
    else if (Number.isFinite(+param) && +param > 0) { on = true; radius = +param }
  }
  if (!on || !L.markerClusterGroup) {
    if (on) console.warn('[karte] Clustering gewünscht, aber die Bibliothek fehlt.')
    return L.featureGroup()
  }
  const maxZoom = Number(config.clusterMaxZoom)
  console.log(`[karte] Gruppierung an · Radius ${radius} px`
    + (maxZoom > 0 ? ` · ab Zoom ${maxZoom} einzeln` : '')
    + (param !== null ? ' (aus der Adresse)' : ''))
  return L.markerClusterGroup({
    showCoverageOnHover: false,
    maxClusterRadius: radius,
    ...(maxZoom > 0 ? { disableClusteringAtZoom: maxZoom } : {}),
  })
}

function initHeimatRadar(client, config) {
  const isPrint = config.mode === 'print'
  const gestures = !isPrint && installGestureHandling()
  if (!isPrint && !gestures) {
    console.warn('[karte] Gestensteuerung nicht verfügbar — die Karte fängt Wischgesten ab.')
  }

  map = L.map('map', {
    zoomSnap: isPrint ? 0 : 0.25,      // Druck: beliebiger Zoom = bessere Einpassung
    maxZoom: 20,                        // von maplibre-gl-leaflet gefordert
    minZoom: 3,
    zoomControl: !isPrint,
    attributionControl: !isPrint,
    fullscreenControl: !isPrint && !!L.Control.Fullscreen,
    dragging: !isPrint,
    scrollWheelZoom: !isPrint,
    doubleClickZoom: !isPrint,
    keyboard: !isPrint,
    gestureHandling: gestures,
    gestureHandlingOptions: {
      text: {
        touch: 'Zum Bewegen zwei Finger benutzen',
        scroll: 'Zum Zoomen Strg + Scrollen',
        scrollMac: 'Zum Zoomen ⌘ + Scrollen',
      },
    },
  }).setView(config.initialCoords, config.initialZoom)
  if (gestures) map.on('fullscreenchange', freeGesturesInFullscreen)

  // Vektor-Basemap: Beschriftungen werden live gerendert, sind also auf jeder
  // Zoomstufe scharf — der Grund, warum der gedruckte Plan Straßennamen zeigt.
  // preserveDrawingBuffer, damit der WebGL-Canvas im Ausdruck erscheint.
  // Mit `map_proxy` holt der eigene Webserver die Kartenbilder ab
  // (deploy/Caddyfile.template); der Kartendienst sieht dann keine Besucher.
  const TILES = 'https://tiles.openfreemap.org/'
  const viaProxy = (url) => (config.mapProxy ? url.replace(TILES, window.location.origin + '/karten/') : url)
  L.maplibreGL({
    style: viaProxy(TILES + 'styles/liberty'),
    transformRequest: (url) => ({ url: viaProxy(url) }),
    attribution: '© OpenFreeMap © OpenMapTiles © OpenStreetMap',
    preserveDrawingBuffer: true,
  }).addTo(map)

  markerLayer = buildMarkerLayer(config)
  markerLayer.addTo(map)

  // Objekte → Stände. Felder liegen in state.*, Koordinaten in lat/lon;
  // die anonyme listRule liefert ohnehin nur freigeschaltete Einträge.
  // Eigene Stände erkennt die Liste am Besitzer — angemeldet sieht man auch
  // die noch nicht freigegebenen (Ajnas listRule: owner = @request.auth.id).
  const me = client.ajna.currentUser()
  const toStand = (o) => ({
    id: o.id,
    owner: o.owner,
    mine: !!(me && o.owner === me.id),
    verifiziert: !!(o.state && o.state.verifiziert),
    strasse: (o.state && o.state.strasse) || '',
    hausnummer: (o.state && o.state.hausnummer) || '',
    angebot: (o.state && o.state.angebot) || '',
    anzahl: (o.state && o.state.anzahl) || 1,
    icon: (o.state && o.state.icon) || 'store',
    // Nicht gefundene Adressen stehen als 0,0 in der Datenbank, das liegt im Atlantik.
    lat: o.lat || o.lon ? o.lat : null, lon: o.lat || o.lon ? o.lon : null,
  })

  let initialFitDone = false
  let fokusErledigt = false
  let gezeichnet = null
  const render = (objects) => {
    const staende = objects.filter(o => o.type === STAND_TYPE && client.inMarket(o)).map(toStand)
    // Ein gesuchter Stand ohne Koordinaten kommt in die Ortsmitte: Nur dort
    // lässt er sich greifen und an die richtige Stelle ziehen.
    const gesucht = config.focusStall && staende.find(s => String(s.id).replace(/^[^:]+:/, '') === config.focusStall)
    if (gesucht && config.canMove && !(gesucht.lat && gesucht.lon)) [gesucht.lat, gesucht.lon] = config.initialCoords
    staende.sort(compareStreetAddress)
    // Gemeldet wird jede Änderung auf der Instanz. Läuft dort noch anderes, sind
    // das mehrere pro Sekunde, die mit den Ständen nichts zu tun haben.
    const stand = JSON.stringify(staende)
    if (stand === gezeichnet) return
    gezeichnet = stand
    hrStands = staende

    if (isPrint) {
      // Nummern kommen aus der Gruppierung — mehrere Stände an derselben
      // Stelle teilen sich eine, und die Liste folgt dieser Reihenfolge.
      hrStands = layoutPrint(staende, config)
    } else {
      // Nummern NACH dem Sortieren vergeben: Nadel und Listenzeile tragen
      // dieselbe Zahl, und die Liste läuft die Straßen entlang.
      staende.forEach((s, i) => { s.nr = i + 1 })
      updateMap(staende, config)
      if (!initialFitDone && staende.length && !gpsCentered) {
        initialFitDone = true
        fitToStands(staende, [30, 30])
      }
    }
    updateTable(hrStands, config)
    if (gesucht && !fokusErledigt) { fokusErledigt = true; gpsCentered = true; focusStand(gesucht.id, true) }
  }

  client.ajna.onObjectsChanged(render)
  client.ajna.connect()

  // Sprachwechsel: Zusammenfassung und Popups sind JS-gebaut, die erreicht
  // der [data-i18n]-Durchlauf nicht.
  window.addEventListener('hr:languagechange', () => {
    if (!hrStands.length) return
    updateSummary(hrStands, config)
    updateMap(hrStands, config)
    updateTable(hrStands, config)   // Spaltenbeschriftung der Stapelansicht
  })

  if (!isPrint) {
    setupTableFilter()
    setupBackToMap()
    setupGps(config)
    // Frisch freigeschaltete Stände lösen kein objects-Event aus (es ändert
    // sich nur die Freigabe) → zusätzlich periodisch nachladen.
    setInterval(() => client.ajna.refreshObjects().catch(() => {}), 30000)
  } else {
    // Vor dem Drucken neu aufbauen: Ändert der Druckdialog den Maßstab (anderes
    // Papierformat, Skalierung), stimmt die Gruppierung sonst nicht mehr — sie
    // hängt an Bildschirmpunkten. Danach passen Nadeln UND Nummern wieder.
    const relayout = () => {
      if (!hrStands.length) return
      hrStands = layoutPrint(hrStands, config)
      updateTable(hrStands, config)
    }
    window.addEventListener('beforeprint', relayout)
    setTimeout(relayout, 1500)   // Netz, falls Daten spät eintrudeln
  }
}

// Standort: Live-Punkt + Genauigkeitskreis, EINMALIGES Auto-Zentrieren,
// Button zum manuellen Re-Zentrieren. Fehler still (kein Retry-Loop).
function setupGps(config) {
  let posMarker = null, posCircle = null, lastPos = null

  map.on('locationfound', (e) => {
    lastPos = e.latlng
    if (!posMarker) {
      posMarker = L.circleMarker(e.latlng, { radius: 8, color: '#fff', weight: 2, fillColor: '#1a73e8', fillOpacity: 1 }).addTo(map)
      posCircle = L.circle(e.latlng, { radius: e.accuracy, color: '#1a73e8', weight: 1, fillColor: '#1a73e8', fillOpacity: 0.12 }).addTo(map)
    } else {
      posMarker.setLatLng(e.latlng)
      posCircle.setLatLng(e.latlng).setRadius(e.accuracy)
    }
    // Einmalig auf die eigene Position zentrieren — ABER nur, wenn man auch in
    // der Nähe des Marktes ist. Wer die Karte von zu Hause aus öffnet und 20 km
    // entfernt wohnt, bekäme sonst einen Ausschnitt ohne einen einzigen Stand
    // zu sehen und hielte die Seite für leer. Weiter weg bleibt die Übersicht
    // stehen; der Standortknopf zentriert weiterhin auf Wunsch.
    if (!gpsCentered) {
      gpsCentered = true
      const bounds = markerLayer.getLayers().length ? markerLayer.getBounds().pad(0.6) : null
      if (!bounds || bounds.contains(e.latlng)) {
        map.setView(e.latlng, Math.max(map.getZoom(), 16))
      } else {
        console.log('[karte] Standort liegt außerhalb des Marktgebiets — Übersicht bleibt stehen')
      }
    }
  })
  map.on('locationerror', () => { /* still */ })

  const Locate = L.Control.extend({
    options: { position: 'topleft' },
    onAdd() {
      const b = L.DomUtil.create('a', 'leaflet-bar leaflet-control hr-locate')
      b.href = '#'
      b.title = t('Mein Standort')
      // Der Knopf wird nur einmal gebaut — beim Sprachwechsel nachziehen.
      window.addEventListener('hr:languagechange', () => { b.title = t('Mein Standort') })
      b.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22"/></svg>'
      L.DomEvent.on(b, 'click', (ev) => {
        L.DomEvent.preventDefault(ev); L.DomEvent.stopPropagation(ev)
        if (lastPos) map.setView(lastPos, Math.max(map.getZoom(), 16))
        else map.locate({ setView: false, enableHighAccuracy: true })
      })
      return b
    },
  })
  map.addControl(new Locate())
  map.locate({ watch: true, enableHighAccuracy: true, maximumAge: 10000 })
}

function toggleFullscreen() {
  if (map && map.toggleFullscreen) map.toggleFullscreen()
}

// ─── Client ────────────────────────────────────────────────────────────────
// HeimatRadar-Fassade über den Ajna-Client (Browser-Port). Objekt-, Realtime-
// und Auth-Operationen laufen über this.ajna; this.pb bleibt Escape-Hatch für
// das, was die Bibliothek nicht abdeckt (Nutzerprofil).
const STAND_TYPE = 'hofflohmarkt-stand'
const CONTACT_TYPE = 'fleamarket-contact'   // Kontaktdaten zu einem Stand, nie öffentlich
const JOB_TYPE = 'fleamarket-job'           // Auftrag an den Agenten

class HeimatRadarClient {

  constructor(config) {
    this.config = config
    this.ajna = new AjnaClient({ id: 'hr', url: config.pocketbase_uri })
    this.pb = this.ajna.pb
    this.market = config.market || ''      // leer = Startseite der Installation
  }

  /** Gehört das Objekt zu diesem Flohmarkt? */
  inMarket(o) { return String((o.state && o.state.market) || '') === this.market }

  /** Filter für PocketBase. */
  _marketFilter(type) {
    return `type = "${type}" && state.market = "${this.market}"`
  }

  async _list(filter) {
    return this.pb.collection('objects').getFullList({ filter, requestKey: null })
  }

  /** Alle eigenen Stände, nach Straße sortiert — für Konto und Bearbeitung. */
  async getOwnEntries() {
    const me = this.ajna.currentUser()
    if (!me) return []
    // SERVERSEITIG GEFILTERT — aus demselben Grund wie bei getAllEntries():
    // `refreshObjects()` holt den GESAMTEN Objektbestand der Instanz, um hier
    // eine Handvoll eigener Stände zu zeigen. Gemessen am 20.10.2026 waren das
    // 2,47 s gegen 0,1 s, und es wächst mit jedem Objekt, das irgendein anderer
    // Agent anlegt. Die Konto-Seite wartete darauf sichtbar.
    //
    // `owner` steht im Filter, obwohl Ajnas listRule eigene Objekte ohnehin
    // durchlässt: der Filter macht aus „alles, was ich sehen darf" (eigene UND
    // freigegebene) das, was diese Liste zeigen soll — nur die eigenen.
    //
    // Kennungen sind roh, nicht zusammengesetzt — siehe getAllEntries().
    const items = await this.pb.collection('objects').getFullList({
      filter: this._marketFilter(STAND_TYPE) + ` && owner = ${JSON.stringify(me.id)}`,
      requestKey: null,
    }).then(l => l.filter(o => this.inMarket(o)))
    const adresse = (o) => ({ strasse: (o.state && o.state.strasse) || '', hausnummer: (o.state && o.state.hausnummer) || '' })
    return items.sort((a, b) => compareStreetAddress(adresse(a), adresse(b)))
  }

  /** Einen eigenen Stand nach roher ID (ohne Server-Präfix); ohne ID der erste. null = fremd oder weg. */
  async getOwnEntry(rawId) {
    const eigene = await this.getOwnEntries()
    if (!rawId) return eigene[0] || null
    return eigene.find(o => String(o.id).replace(/^[^:]+:/, '') === rawId) || null
  }

  /**
   * ALLE Stände, die ich sehen darf — für die Orga-Sicht.
   *
   * Es gibt hier keinen Sonderweg und keine Sonderrechte: Ajnas `listRule`
   * entscheidet. Ein Teilnehmer bekommt damit seine eigenen plus die
   * freigegebenen; ein Mitglied der Orga-Gruppe bekommt zusätzlich die noch
   * NICHT freigegebenen, weil der Agent der Gruppe beim Anlegen `view` + `edit`
   * einträgt. Dieselbe Abfrage, unterschiedliche Antwort — genau so soll ein
   * Rechtemodell wirken.
   *
   * SERVERSEITIG GEFILTERT, und das ist keine Feinheit. Die erste Fassung ging
   * über `ajna.refreshObjects()` und holte damit den GESAMTEN Objektbestand der
   * Instanz, nur um neun Stände zu zeigen. Gemessen am 20.10.2026 auf der
   * Testinstanz (648 sichtbare Objekte): 2,47 s ungefiltert gegen 0,24 s
   * gefiltert — und ungefiltert sind es zwei Anfragen à 500, also rund fünf
   * Sekunden. Zehnfach, und es wächst mit jedem Objekt, das irgendein anderer
   * Agent anlegt.
   *
   * Deshalb am Objekt-Zwischenspeicher vorbei direkt über `this.pb` (der
   * dokumentierte Ausweg dieser Fassade): ein gefilterter Abruf fasst
   * `objectMap` nicht an — sonst stünde dort ein halber Bestand, und
   * `getObjects()` würde andere Aufrufer belügen.
   *
   * `requestKey: null` schaltet die Auto-Stornierung des SDK ab: zwei
   * gleichartige Abrufe brechen sich sonst gegenseitig ab.
   *
   * ACHTUNG, DIE KENNUNGEN SIND ROH (`abc123…`), nicht zusammengesetzt
   * (`hr:abc123…`) wie die aus `ajna.getObjects()` — die Umschrift macht der
   * Zwischenspeicher, an dem wir hier vorbeigehen. Für alles, was diese
   * Fassade anfasst, ist das gleichgültig: `_toRaw()` nimmt beide Formen, und
   * die Seiten streifen ein Präfix nur ab, falls eines da ist. Wer die Kennung
   * aber mit einer aus `getObjects()` VERGLEICHT, muss sie vorher gleichmachen.
   */
  async getAllEntries() {
    const items = (await this._list(this._marketFilter(STAND_TYPE))).filter(o => this.inMarket(o))
    const adresse = (o) => ({ strasse: (o.state && o.state.strasse) || '', hausnummer: (o.state && o.state.hausnummer) || '' })
    return items.sort((a, b) => compareStreetAddress(adresse(a), adresse(b)))
  }

  /**
   * Bin ich in der Orga-Gruppe?
   *
   * Die Kennung der Gruppe steht in der config.json des Flohmarkts; der Agent
   * trägt sie ein.
   */
  async istOrganisator() {
    const me = this.ajna.currentUser()
    if (!me) return false
    // EINMAL FRAGEN. Die Antwort brauchen inzwischen drei Stellen (Menü,
    // Orga-Sicht, verschiebbare Marker auf der Karte) — ohne Merken wären das
    // bei jedem Seitenaufruf sechs Abfragen für eine Auskunft, die sich
    // innerhalb einer Sitzung nicht ändert.
    if (this._orgaFrage && this._orgaFuer === me.id) return this._orgaFrage
    this._orgaFuer = me.id
    this._orgaFrage = this._istOrganisatorJetzt(me)
    return this._orgaFrage
  }

  async _istOrganisatorJetzt(me) {
    return this._inGroup(this.config.orga_gruppe, me)
  }

  /** Darf ich neue Flohmärkte anlegen? */
  async istBetreiber() {
    const me = this.ajna.currentUser()
    return me ? this._inGroupOfSetting('heimatradar.betreiber_gruppe', me) : false
  }

  async _inGroupOfSetting(key, me) {
    try {
      const s = await this.pb.collection('settings').getFirstListItem(`key = "${key}"`, { requestKey: null })
      return this._inGroup(String(s?.value || ''), me)
    } catch (_) { return false }
  }

  async _inGroup(gid, me) {
    if (!gid) return false
    try {
      const g = await this.pb.collection('groups').getOne(gid, { requestKey: null })
      return (g.members || []).some(m => String(m) === String(me.id))
    } catch (_) {
      // Kein Eintrag, keine Gruppe, kein Leserecht — in jedem Fall: nein.
      return false
    }
  }

  /**
   * Einen Stand zum Bearbeiten holen — eigenen ODER, als Organisator, jeden.
   *
   * Die Regel steht nicht hier, sondern in Ajna: die Orga-Gruppe hat auf jedem
   * Stand `view` + `edit` (der Agent trägt es ein), ein Teilnehmer nur auf
   * seinen eigenen. Diese Methode fragt also einfach ab, und der Server
   * entscheidet — fehlt das Recht, kommt 404 und daraus `null`.
   *
   * Zuerst unter den eigenen suchen: das spart im Normalfall eine Abfrage und
   * liefert dieselbe Antwort.
   */
  async getEntryForEdit(rawId) {
    const eigen = await this.getOwnEntry(rawId)
    if (eigen) return eigen
    if (!rawId) return null
    try {
      const o = await this.pb.collection('objects').getOne(rawId, { requestKey: null })
      return (o && o.type === STAND_TYPE && this.inMarket(o)) ? o : null
    } catch (_) { return null }
  }

  /**
   * Kontaktdaten zu einem Stand: `{name, email, phone, comment, reminder}` oder `null`.
   *
   * Eigener Datensatz je Stand, nicht das Konto: Ein Konto gilt für alle
   * Flohmärkte der Instanz, und jede Organisation soll nur sehen, was IHR
   * mitgeteilt wurde. Lesen dürfen ihn die eintragende Person und die Gruppe
   * dieses Flohmarkts; fehlt das Recht, ist die Liste leer.
   */
  async getContact(rawStall) {
    const k = await this._contactRecord(rawStall)
    return k ? k.state : null
  }

  async _contactRecord(rawStall) {
    const id = String(rawStall || '').replace(/^[^:]+:/, '')
    if (!/^[a-z0-9]{15}$/.test(id)) return null
    try { return (await this._list(`type = "${CONTACT_TYPE}" && state.stall = "${id}"`))[0] || null }
    catch (_) { return null }
  }

  /** Kontaktdaten aller Stände dieses Flohmarkts: rohe Stand-ID → Angaben. */
  async getContacts() {
    const liste = await this._list(this._marketFilter(CONTACT_TYPE))
    return new Map(liste.filter(k => this.inMarket(k)).map(k => [k.state.stall, k.state]))
  }

  /** Meine zuletzt angegebenen Kontaktdaten — zum Vorbelegen des Formulars. */
  async getLastContact() {
    const me = this.ajna.currentUser()
    if (!me) return null
    const liste = await this._list(`type = "${CONTACT_TYPE}" && owner = "${me.id}"`).catch(() => [])
    liste.sort((a, b) => String(b.updated).localeCompare(String(a.updated)))
    return liste[0]?.state || null
  }

  /**
   * Stand samt Kontaktdaten anlegen. Der Kontakt zuerst: Der Agent verschickt
   * die Benachrichtigung, sobald der Stand da ist, und braucht ihn dafür.
   */
  async createEntry(state, contact) {
    const zeichen = 'abcdefghijklmnopqrstuvwxyz0123456789'
    const id = [...crypto.getRandomValues(new Uint32Array(15))].map(x => zeichen[x % 36]).join('')
    const objects = this.pb.collection('objects')
    const k = await objects.create({ type: CONTACT_TYPE, state: { ...contact, market: this.market, stall: id } })
    try {
      return await this.ajna.createObject({ id, type: STAND_TYPE, state: { ...state, market: this.market } })
    } catch (err) {
      await objects.delete(k.id).catch(() => {})
      throw err
    }
  }

  /** Kontaktdaten zum eigenen Stand ändern (Felder, die der Agent pflegt, bleiben). */
  async saveContact(rawStall, contact) {
    const id = String(rawStall).replace(/^[^:]+:/, '')
    const k = await this._contactRecord(id)
    const state = { ...(k ? k.state : {}), ...contact, market: this.market, stall: id }
    const objects = this.pb.collection('objects')
    return k ? objects.update(k.id, { state }) : objects.create({ type: CONTACT_TYPE, state })
  }

  /** Alles, was ich auf dieser Instanz eingetragen habe — über alle Flohmärkte. */
  async getEverythingOfMine() {
    const me = this.ajna.currentUser()
    if (!me) return []
    return this._list(`owner = "${me.id}" && (type = "${CONTACT_TYPE}" || type = "${STAND_TYPE}")`)
  }

  /** Nimmt dieser Flohmarkt Anmeldungen an? */
  async signupOpen() {
    const s = await this.ajna.publicSettings()
    let v = s['heimatradar.market.' + this.market]
    if (typeof v === 'string') { try { v = JSON.parse(v) } catch (_) { v = null } }
    return !v || v.signup_open !== false
  }

  /**
   * Einen Auftrag vom Agenten ausführen lassen und auf das Ergebnis warten.
   *
   * Als eigener Datensatz, nicht als Kommando: Den Kommandokanal kann jedes
   * angemeldete Konto mitlesen, und hier stehen Adressen drin. Der Datensatz
   * ist nur für mich und den Agenten sichtbar.
   * @returns {Promise<{ok: boolean, code: string}>} code 'timeout', wenn der Agent nicht läuft
   */
  async runJob(command, params = {}) {
    const objects = this.pb.collection('objects')
    // requestKey null: Sonst bricht das SDK einen zweiten Auftrag zur selben Zeit ab.
    const job = await objects.create({ type: JOB_TYPE, state: { market: this.market, ...params, command } }, { requestKey: null })
    try {
      for (let i = 0; i < 45; i++) {
        await new Promise(r => setTimeout(r, i < 5 ? 400 : 1000))
        const { state } = await objects.getOne(job.id, { requestKey: null })
        if (state && state.done) return state
      }
      return { ok: false, code: 'timeout' }
    } finally { objects.delete(job.id).catch(() => {}) }
  }

  /** Datei für einen Auftrag hochladen. Lesen kann sie nur der Agent. @returns {Promise<string>} ID */
  async uploadFile(file) {
    const me = this.ajna.currentUser()
    const rec = await this.pb.collection('fleamarket_uploads').create({ owner: me.id, file }, { requestKey: null })
    return rec.id
  }

  /** Angaben für Impressum und Datenschutz, null = noch nicht eingetragen. */
  async imprint() {
    try {
      let v = (await this.ajna.publicSettings())['heimatradar.imprint']
      if (typeof v === 'string') v = JSON.parse(v)
      return v && v.name ? v : null
    } catch (_) { return null }
  }

  /** Mit dem Token aus einem persönlichen Link anmelden. false = verfallen. */
  async loginWithToken(token) {
    this.pb.authStore.save(token, null)
    try { await this.pb.collection('users').authRefresh({ requestKey: null }); return true }
    catch (err) {
      console.warn('[zugang]', err)
      this.pb.authStore.clear()
      return false
    }
  }

  /**
   * Den Agenten bitten, einen Link an diese Adresse zu schicken. Der Kommandokanal
   * ist mitlesbar, deshalb verschlüsselt (Gegenstück: agents/access.mjs).
   * @returns {Promise<boolean>} false = der Agent läuft gerade nicht
   */
  async requestAccess(email) {
    if (!this.config.accessKey || !(window.crypto && crypto.subtle)) return false
    const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)))
    const curve = { name: 'ECDH', namedCurve: 'P-256' }
    const agent = await crypto.subtle.importKey('raw', Uint8Array.from(atob(this.config.accessKey), c => c.charCodeAt(0)), curve, false, [])
    const mine = await crypto.subtle.generateKey(curve, false, ['deriveBits'])
    const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: agent }, mine.privateKey, 256)
    const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', shared), 'AES-GCM', false, ['encrypt'])
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify({ email, ts: Date.now() })))
    const res = await this.ajna.sendAgentCommand('heimatradar', 'zugang',
      { market: this.market, from: b64(await crypto.subtle.exportKey('raw', mine.publicKey)), iv: b64(iv), data: b64(data) })
    return !!(res && res.delivered)
  }

  /** Neues Passwort mit dem Ticket aus der Mail (Ablauf: JOBS.set_password im Agenten). */
  async setPassword(ticket, password) {
    const me = this.ajna.currentUser()
    if (!me) return 'expired'
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
    const temp = [...crypto.getRandomValues(new Uint32Array(40))].map(x => chars[x % chars.length]).join('')
    let r
    // Mit dem Zwischenpasswort endet diese Anmeldung; das Ergebnis ist dann nicht mehr lesbar.
    try { r = await this.runJob('set_password', { ticket, temp }) } catch (_) { r = { ok: true } }
    if (!r.ok) return r.code
    const login = me.email || me.username
    await this.ajna.login(login, temp)
    await this.pb.collection('users').update(me.id, { oldPassword: temp, password, passwordConfirm: password })
    await this.ajna.login(login, password)
    return 'ok'
  }

  isLoggedIn() { return this.ajna.isLoggedIn() }

  /** Elemente mit .isLoggedIn / .isNotLoggedIn passend ein-/ausblenden. */
  checkLoginState() {
    const valid = this.ajna.isLoggedIn()
    for (const el of document.getElementsByClassName('isLoggedIn')) el.style.display = valid ? '' : 'none'
    for (const el of document.getElementsByClassName('isNotLoggedIn')) el.style.display = valid ? 'none' : ''
  }

  logout() {
    this.ajna.logout()
    window.location.reload()
  }
}

// Aktiven Navigationspunkt markieren (rein kosmetisch, daher clientseitig).
document.addEventListener('DOMContentLoaded', () => {
  const page = (location.pathname.split('/').pop() || 'karte.html').replace(/\.html$/, '')
  for (const a of document.querySelectorAll('nav [data-page]')) {
    if (a.dataset.page === page) a.setAttribute('aria-current', 'page')
  }
})
