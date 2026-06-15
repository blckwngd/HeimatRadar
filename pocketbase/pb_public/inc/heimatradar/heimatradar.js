var map;
var gpsControl;

async function highlightStand() {
  var standId = this.originalId;
  map.closePopup();
  map.eachLayer(function(layer){
        if (typeof layer.dbId != "undefined" && layer.dbId == standId) {
          layer.openPopup();
        }
    });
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
    var link = config.isPrintView ? '' : `<br/>(<a href="https://maps.apple.com/maps?q=${stand.strasse} ${stand.hausnummer}, ${config.eventPlz} ${config.eventCity}" target="_blank">In Maps öffnen</a>)`;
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

async function updateMap(map, staende, config) {
  if (typeof staende[0] != "object") // nur ein Element, kein Array
    staende = [staende];
  if (staende.length == 0) {
    return
  }
  for (var i in staende) {
    var stand = staende[i];
    var found = false;
    var link = config.isPrintView ? '' : `<a href="bingmaps:?cp=${stand.strasse}, ${config.eventPlz} ${config.eventCity}" target="_blank"><a href="https://maps.apple.com/maps?q=${stand.strasse} ${stand.hausnummer}, ${config.eventPlz} ${config.eventCity}" target="_blank">In Maps öffnen</a></a>`;
    var numberHint = (stand.anzahl == 1) ? `1 ${config.i18n.standSingular}` : `${stand.anzahl} ${config.i18n.standPlural}`

    map.eachLayer(function(layer){
        if (typeof layer.dbId != "undefined" && layer.dbId == stand.id) {
          found = true;
          if (layer.dbStrasse !== stand.strasse) {
            layer.dbStrasse = stand.strasse;
            layer.options.title = layer._icon.title = `${stand.strasse} ${stand.hausnummer}: ${stand.angebot}`;
            layer.bindPopup(`<b>${stand.strasse} ${stand.hausnummer} (${numberHint})</b><br>${stand.angebot}<br/>${link}`);
          }
          if (layer.dbAngebot !== stand.angebot) {
            layer.dbAngebot = stand.angebot;
            layer.options.title = layer._icon.title = `${stand.strasse} ${stand.hausnummer}: ${stand.angebot}`;
            layer.bindPopup(`<b>${stand.strasse} ${stand.hausnummer} (${numberHint})</b><br>${stand.angebot}<br/>${link}`);
          }
        }
    });
    if (!found) {
      var markerOptions = {
        markerColor: 'green',
        iconColor: 'white',
        prefix: 'fa',
        extraClasses: 'big',
        svg: true
      }

      switch(stand.icon) {
        case 'store': markerOptions.icon='fa-store'; break;
        case 'cart': markerOptions.icon='fa-shopping-cart'; break;
        case 'food': markerOptions.icon='fa-utensils'; break;
        case 'coffee': markerOptions.icon='fa-coffee'; break;
        case 'info': markerOptions.icon='fa-info-circle'; break;
        case 'parking': markerOptions.icon='fa-car'; break;
        case 'toilet': markerOptions.icon='fa-restroom'; break;
        default: markerOptions.icon='fa-store';
      }

      if (config.isPrintView) { markerOptions.shadowSize = [0, 0] }

      var myMarker = L.ExtraMarkers.icon(markerOptions);
      if (stand.koordinaten) {
        var marker = L.marker(stand.koordinaten.coordinates.reverse(), {icon:myMarker, title:`${stand.strasse} ${stand.hausnummer}: ${stand.angebot}`});
        marker.dbId = stand.id;
        marker.dbStrasse = stand.strasse;
        marker.dbAngebot = stand.angebot;
        marker.addTo(map);
        marker.bindPopup(`<b>${stand.strasse} ${stand.hausnummer} (${numberHint})</b><br>${stand.angebot}<br/>${link}`);
      } else {
        console.log(`coordinates for entry at ${stand.strasse} ${stand.hausnummer} were not set.`)
      }
    }
  }
  
  if (config.isPrintView) { fitView(); }
  
}

async function updateData(map, isPrintView) {
  let Response = await fetch('/staende.php/');
  let staende = await Response.json();
  updateMap(map, staende, isPrintView);
  updateTable(staende, isPrintView);
  staende0 = staende;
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

  map = L.map('map', {zoomSnap: 0.25, fullscreenControl: true}).setView(config.initialCoords, config.initialZoom);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap',
      tileSize: 512,
      zoomOffset: -1
  }).addTo(map);
  if (config.isPrintView) {
    map.removeControl(map.zoomControl)
    map.removeControl(map.attributionControl)
    window.setTimeout(fitView, 1000)
  }
  
  // Objekte (Stände) laden und auf das vom Renderer erwartete flache Format
  // mappen: Domänenfelder liegen jetzt in state.*, Koordinaten in lat/lon.
  // Die listRule liefert anonym automatisch nur freigeschaltete Stände.
  const toStand = (o) => ({
    id: o.id,
    strasse: (o.state && o.state.strasse) || '',
    hausnummer: (o.state && o.state.hausnummer) || '',
    angebot: (o.state && o.state.angebot) || '',
    anzahl: (o.state && o.state.anzahl) || 1,
    icon: (o.state && o.state.icon) || 'store',
    koordinaten: (o.lon != null && o.lat != null) ? { type: 'Point', coordinates: [o.lon, o.lat] } : null
  })
  const render = (objects) => {
    const e = objects.filter(o => o.type === 'hofflohmarkt-stand').map(toStand)
    d = e
    e.sort(compareStreetAddress)
    updateMap(map, e, config)
    updateTable(e, config)
  }
  // Realtime über die Ajna-Bibliothek: onObjectsChanged feuert bei jeder
  // Änderung; connect() lädt initial + aktiviert das Realtime-Abo.
  hr.ajna.onObjectsChanged(render)
  hr.ajna.connect()
  // Neu freigeschaltete Stände lösen kein objects-Event aus (nur die ACE
  // ändert sich) → periodischer Refresh als Ergänzung zum Realtime-Abo.
  if (!config.isPrintView) setInterval(() => hr.ajna.refreshObjects().catch(() => {}), 30000)

  if (!config.isPrintView) {
    //window.setInterval(function(){updateData(map, isPrintView)}, 5000)
    gpsControl = new L.Control.Gps({
        autoActive: true,
        title: 'Karte auf Standort zentrieren',
        style: {radius:8,color:'#c20',fillColor:'#f23'},
        callErr: (e) => { /** don't spam the browser */ gpsControl.activate()},
        textErr: 'location error'
    })
    map.addControl(gpsControl)
    gpsControl._button.innerHTML='🎯'
  } else {
//    alert(config.i18n.karte.hinweis_druckansicht)
  }
  
}

function fitView() {
  var el = document.getElementById("map")
  el.style.width="200mm"
  el.style.height="200mm"
  el.style.marginLeft="5mm"
  map.invalidateSize()
  var markers = []
  map.eachLayer(function (layer) { 
    if (typeof layer.dbId != "undefined") {
      markers.push(layer)
    }
  });
  var group = new L.featureGroup(markers)
  map.fitBounds(group.getBounds())
  map.zoomIn(0.5)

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