var map;
var markerLayer;          // L.featureGroup ODER L.markerClusterGroup (in init gesetzt)
var markersById = {};     // id -> Leaflet-Marker (idempotentes Re-Rendern, Realtime)
var gpsCentered = false;  // einmaliges Auto-Zentrieren auf die Nutzerposition

// Plattformabhängiger Maps-Link: native App auf Apple/Android, sonst Google Maps.
function mapsUrl(strasse, hausnummer, config) {
  const q = encodeURIComponent((`${strasse} ${hausnummer}, ${config.eventPlz || ''} ${config.eventCity || ''}`).trim())
  const ua = navigator.userAgent || ''
  if (/iPhone|iPad|iPod|Macintosh/.test(ua)) return `https://maps.apple.com/?q=${q}`   // Apple → Apple Maps
  return `https://www.google.com/maps/search/?api=1&query=${q}`                         // Android (native App) + Desktop → Google Maps
}

function iconFor(stand, config) {
  const opts = { markerColor: 'green', iconColor: 'white', prefix: 'fa', extraClasses: 'big', svg: true }
  switch (stand.icon) {
    case 'cart':    opts.icon = 'fa-shopping-cart'; break
    case 'food':    opts.icon = 'fa-utensils'; break
    case 'coffee':  opts.icon = 'fa-coffee'; break
    case 'info':    opts.icon = 'fa-info-circle'; break
    case 'parking': opts.icon = 'fa-car'; break
    case 'toilet':  opts.icon = 'fa-restroom'; break
    default:        opts.icon = 'fa-store'
  }
  if (config.isPrintView) opts.shadowSize = [0, 0]
  return L.ExtraMarkers.icon(opts)
}

function popupHtml(stand, config) {
  const numberHint = (stand.anzahl == 1) ? `1 ${config.i18n.standSingular}` : `${stand.anzahl} ${config.i18n.standPlural}`
  const link = config.isPrintView ? '' : `<a href="${mapsUrl(stand.strasse, stand.hausnummer, config)}" target="_blank" rel="noopener">In Maps öffnen</a>`
  return `<b>${stand.strasse} ${stand.hausnummer} (${numberHint})</b><br>${stand.angebot}<br/>${link}`
}

async function highlightStand() {
  map.closePopup();
  var m = markersById[this.originalId];
  if (m) m.openPopup();
}

async function updateTable(staende, config) {
  var el = document.getElementById("tableContent")
  var numStaende = 0
  if (!Array.isArray(staende)) // nur ein Element, kein Array
    staende = [staende]
  if (staende.length == 0) {
    return
  }
  for (var i in staende) {
    var stand = staende[i];
    numStaende += parseInt(stand.anzahl) || 0;
    var link = config.isPrintView ? '' : `<br/>(<a href="${mapsUrl(stand.strasse, stand.hausnummer, config)}" target="_blank" rel="noopener">In Maps öffnen</a>)`;
    var elStand = document.getElementById("stand" + stand.id);
    if (elStand) {
      // update table element (öffentliche Spalten)
      var els = elStand.getElementsByTagName("td");
      els[0].innerHTML = `${stand.strasse} ${stand.hausnummer}${link}`;
      els[1].innerHTML = stand.anzahl || '-';
      els[2].innerHTML = stand.angebot || '-';
    } else {
      // create new table element (öffentliche Spalten)
      var elStand = document.createElement("tr");
      elStand.id = "stand" + stand.id;

      var eAdresse = document.createElement("td");
      eAdresse.innerHTML = `${stand.strasse} ${stand.hausnummer}${link}`;
      elStand.appendChild(eAdresse);

      var eAnzahl = document.createElement("td");
      eAnzahl.innerHTML = `${stand.anzahl}`;
      eAnzahl.style.textAlign = 'center'
      elStand.appendChild(eAnzahl);

      var eAngebot = document.createElement("td");
      eAngebot.innerHTML = stand.angebot || '-';
      elStand.appendChild(eAngebot);

      elStand.originalId = stand.id;
      if (!config.isPrintView) {
        elStand.addEventListener("mouseover", highlightStand);
      }
      el.appendChild(elStand);
    }
  }
  var elSum = document.getElementById("summary");
  let summary = config.isPrintView ? config.i18n.karte.zusammenfassung_druckansicht : config.i18n.karte.zusammenfassung
  summary = summary.replace("%1", `${numStaende}`)
  summary = summary.replace("%2", `${staende.length}`)
  summary = summary.replace("%3", `?print`)
  elSum.innerHTML = summary
  /*
  if (config.isPrintView) {
    elSum.innerHTML = `Es nehmen <b>${numStaende}</b> Stände an <b>${staende.length}</b> Standorten teil.<br/>Interaktive Karte unter <b>www.rethink-ev.de</b>`
  } else {
    elSum.innerHTML = `Es sind bereits <b>${numStaende}</b> Stände an <b>${staende.length}</b> Standorten registriert! (<a href="?l=${config.selectedLanguage}&print">Druckversion</a>) (<a href="#" onclick="toggleFullscreen()">Vollbild</a>)`
  }*/
  
}

// Idempotentes Re-Rendern der Marker über ein Register (markersById) auf der
// markerLayer (FeatureGroup oder Cluster-Gruppe). Funktioniert mit Realtime
// (wiederholte Aufrufe mit der vollen Liste) und mit Clustering.
async function updateMap(map, staende, config) {
  if (!markerLayer) return
  if (!Array.isArray(staende)) staende = [staende]
  const seen = {}
  for (var i in staende) {
    var stand = staende[i]
    if (!stand.koordinaten) {
      console.log(`coordinates for entry at ${stand.strasse} ${stand.hausnummer} were not set.`)
      continue
    }
    seen[stand.id] = true
    var c = stand.koordinaten.coordinates          // [lon, lat] — NICHT mutieren
    var latlng = [c[1], c[0]]
    var title = `${stand.strasse} ${stand.hausnummer}: ${stand.angebot}`
    var m = markersById[stand.id]
    if (m) {
      m.setLatLng(latlng)
      m.setIcon(iconFor(stand, config))
      m.options.title = title
      m.setPopupContent(popupHtml(stand, config))
    } else {
      m = L.marker(latlng, { icon: iconFor(stand, config), title: title })
      m.dbId = stand.id
      m.bindPopup(popupHtml(stand, config))
      markersById[stand.id] = m
      markerLayer.addLayer(m)
    }
  }
  // Stände, die nicht mehr in der Liste sind (gelöscht/offline), entfernen.
  for (var id in markersById) {
    if (!seen[id]) { markerLayer.removeLayer(markersById[id]); delete markersById[id] }
  }

  if (config.isPrintView) { fitView(); }
}

function compareStreetAddress(a, b) {
  // prüfe Straßennamen auf Gleichheit (Case-insensitiv)
  let result = a.strasse.localeCompare(b.strasse, "de", { ignorePunctuation: true })
  if (result != 0) {
    // Straßennamen unterscheiden sich
    return result
  }
  // Straße identisch; prüfe numerischen Wert der Hausnummer
  result = a.hausnummer.localeCompare(b.hausnummer, "de", { numeric: true })
  
  return result
}


  var d=null
  
function initHeimatRadar(hr, config) {

  map = L.map('map', {
    zoomSnap: 0.25,
    maxZoom: 20,            // nötig für maplibre-gl-leaflet (Vektor-Layer)
    minZoom: 3,
    fullscreenControl: true,
    // Mobil: eine Fingergeste scrollt die SEITE (Karte fängt das Wischen nicht
    // ab), zwei Finger bewegen die Karte. Desktop: Strg/⌘ + Scrollen zoomt.
    gestureHandling: !config.isPrintView,
    gestureHandlingOptions: {
      text: {
        touch: "Zum Bewegen zwei Finger benutzen",
        scroll: "Zum Zoomen Strg + Scrollen",
        scrollMac: "Zum Zoomen ⌘ + Scrollen"
      }
    }
  }).setView(config.initialCoords, config.initialZoom);

  // Vektor-Basemap via MapLibre-GL (in Leaflet eingebettet, Plugin
  // maplibre-gl-leaflet). Beschriftungen werden live gerendert → auf JEDER
  // Zoomstufe scharf und (anders als bei Raster-Kacheln) viele Straßennamen
  // sichtbar, auch auf der Orts-Übersicht → druckgeeignet.
  // Freier, key-freier Vektor-Style von OpenFreeMap. preserveDrawingBuffer
  // sorgt dafür, dass der WebGL-Canvas auch beim Drucken/Screenshot erscheint.
  if (L.maplibreGL) {
    L.maplibreGL({
      style: 'https://tiles.openfreemap.org/styles/liberty',
      attribution: '© OpenFreeMap © OpenMapTiles © OpenStreetMap',
      preserveDrawingBuffer: true
    }).addTo(map);
  } else {
    // Fallback, falls MapLibre nicht lädt: Raster-Basemap (große @2x-Labels).
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png', {
      subdomains: 'abcd', maxZoom: 20, tileSize: 512, zoomOffset: -1,
      attribution: '© OpenStreetMap, © CARTO'
    }).addTo(map);
  }

  // Marker-Ebene: optional Clustering (config.clustering), sonst FeatureGroup.
  markerLayer = (config.clustering && L.markerClusterGroup)
    ? L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 45 })
    : L.featureGroup();
  markerLayer.addTo(map);

  if (config.isPrintView) {
    map.removeControl(map.zoomControl)
    map.removeControl(map.attributionControl)
    window.setTimeout(fitView, 1000)
  }

  // Objekte (Stände) live über die Ajna-Bibliothek. Felder liegen in state.*,
  // Koordinaten in lat/lon; die anonyme listRule liefert nur freigeschaltete.
  const toStand = (o) => ({
    id: o.id,
    strasse: (o.state && o.state.strasse) || '',
    hausnummer: (o.state && o.state.hausnummer) || '',
    angebot: (o.state && o.state.angebot) || '',
    anzahl: (o.state && o.state.anzahl) || 1,
    icon: (o.state && o.state.icon) || 'store',
    koordinaten: (o.lon != null && o.lat != null) ? { type: 'Point', coordinates: [o.lon, o.lat] } : null
  })
  let initialFitDone = false
  const render = (objects) => {
    const e = objects.filter(o => o.type === 'hofflohmarkt-stand').map(toStand)
    d = e
    e.sort(compareStreetAddress)
    updateMap(map, e, config)
    updateTable(e, config)
    // Einmalig auf alle Stände einpassen (sobald welche geladen sind) — außer
    // GPS hat bereits auf die Nutzerposition zentriert.
    if (!initialFitDone && !gpsCentered && !config.isPrintView && markerLayer.getLayers().length) {
      map.fitBounds(markerLayer.getBounds(), { padding: [30, 30], maxZoom: 17 })
      initialFitDone = true
    }
  }
  // Realtime über die Ajna-Bibliothek: onObjectsChanged feuert bei jeder
  // Änderung; connect() lädt initial + aktiviert das Realtime-Abo.
  hr.ajna.onObjectsChanged(render)
  hr.ajna.connect()
  // Neu freigeschaltete Stände lösen kein objects-Event aus (nur die ACE
  // ändert sich) → periodischer Refresh als Ergänzung zum Realtime-Abo.
  if (!config.isPrintView) setInterval(() => hr.ajna.refreshObjects().catch(() => {}), 30000)

  if (!config.isPrintView) setupGps(config)
}

// Standort: Live-Positionspunkt + Genauigkeitskreis, EINMALIGES Auto-Zentrieren
// (kein Zurückspringen bei jedem Fix), "Mein Standort"-Button zum manuellen
// Re-Zentrieren. Fehler werden still behandelt (kein Retry-Loop).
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
    if (!gpsCentered) { gpsCentered = true; map.setView(e.latlng, Math.max(map.getZoom(), 16)) }
  })
  map.on('locationerror', () => { /* still — kein Retry-Loop; Button bleibt nutzbar */ })

  const Locate = L.Control.extend({
    options: { position: 'topleft' },
    onAdd: function () {
      const b = L.DomUtil.create('a', 'leaflet-bar leaflet-control')
      b.href = '#'
      b.title = (config.i18n && config.i18n.karte && config.i18n.karte.gps_button) || 'Mein Standort'
      b.innerHTML = '📍'
      b.style.cssText = 'font-size:20px;text-align:center;line-height:34px;width:34px;height:34px;cursor:pointer;user-select:none;text-decoration:none'
      L.DomEvent.on(b, 'click', (ev) => {
        L.DomEvent.preventDefault(ev); L.DomEvent.stopPropagation(ev)
        if (lastPos) map.setView(lastPos, Math.max(map.getZoom(), 16))
        else map.locate({ setView: false, enableHighAccuracy: true })
      })
      return b
    }
  })
  map.addControl(new Locate())

  // Laufende Ortung starten (löst die Standortabfrage aus; bei Ablehnung
  // bleibt der Button für manuelles Auslösen).
  map.locate({ watch: true, enableHighAccuracy: true, maximumAge: 10000 })
}

function fitView() {
  var el = document.getElementById("map")
  el.style.width="200mm"
  el.style.height="200mm"
  el.style.marginLeft="5mm"
  map.invalidateSize()
  if (markerLayer && markerLayer.getLayers().length) {
    map.fitBounds(markerLayer.getBounds())
    map.zoomIn(0.5)
  }
}

function toggleFullscreen() {
  map.toggleFullscreen()
}

function setLanguage(selectEl) {
  const queryString = window.location.search
  const urlParams = new URLSearchParams(queryString)
  // get current page
  var pathParts = window.location.pathname.split("/")
  while (pathParts[pathParts.length - 1].length == 0) {
    pathParts.pop()
  }
  var page = pathParts[pathParts.length - 1]
  //var url = `?l=${selectEl.value}`
  var url =`/${selectEl.value}/${page}`
  if (urlParams.has('key')) {
    var key = urlParams.get("key")
    url += `?key=${key}`
  }
  location.href=url
}

// HeimatRadar-spezifische Fassade über den Ajna-Client (Browser-Port).
// Alle Objekt-/Realtime-/Auth-Operationen laufen über this.ajna; this.pb
// bleibt als Escape-Hatch (z. B. User-Profil-Update, das die Lib nicht abdeckt).
class HeimatRadarClient {

  constructor(config) {
    this.config = config
    this.ajna = new AjnaClient({ id: 'hr', url: config.pocketbase_uri })
    this.pb = this.ajna.pb
  }

  // Eigenen (ersten) Stand via Ajna laden — fürs Prefill der Bearbeitung.
  async getOwnEntry() {
    const me = this.ajna.currentUser()
    if (!me) return null
    await this.ajna.refreshObjects()
    return this.ajna.getObjects().find(o => o.type === 'hofflohmarkt-stand' && o.owner === me.id) || null
  }

  isLoggedIn() {
    return this.ajna.isLoggedIn()
  }

  checkLoginState() {
    const valid = this.ajna.isLoggedIn()
    for (const el of document.getElementsByClassName("isLoggedIn"))    el.style.display = valid ? 'block' : 'none'
    for (const el of document.getElementsByClassName("isNotLoggedIn")) el.style.display = valid ? 'none' : 'block'
  }

  logout() {
    this.ajna.logout()
    window.location.reload()
  }

}