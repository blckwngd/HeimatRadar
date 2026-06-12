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

async function verify(id) {
  var el = document.getElementById("stand"+id);
  var btns = el.getElementsByTagName("button");
  var action = "verify";
  if (btns[0].classList.contains("btn-warning")) {
    if (!confirm("take down for maintenance?")) {
      return;
    }
    action = "unverify";
  }
  let Response = await fetch('/staende.php', {
    method: 'PATCH',
    headers: {
    'Content-Type': 'application/json',
    },
    body: JSON.stringify({ id: id, action: action }),
  });
  let result = await Response.json();
  if (result.status == "OK") {
    alert(result.message);
    window.location.reload();
  } else {
    alert("ERROR");
  }
}

async function updateTable(staende, config) {
  let isLoggedIn = config.isLoggedIn || false
  var el = document.getElementById("tableContent")
  var numStaende = 0
  // if (typeof staende[0] != "object") // nur ein Element, kein Array
  if (!Array.isArray(staende)) // nur ein Element, kein Array
    staende = [staende]
  if (staende.length == 0) {
    return
  }
  for (var i in staende) {
    var stand = staende[i];
    numStaende += parseInt(stand.anzahl) || 0;
    var link = config.isPrintView ? '' : `<br/>(<a href="bingmaps:?cp=${stand.strasse} ${stand.hausnummer}, ${config.eventPlz} ${config.eventCity}" target="_blank"><a href="https://maps.apple.com/maps?q=${stand.strasse} ${stand.hausnummer}, ${config.eventPlz} ${config.eventCity}" target="_blank">In Maps öffnen</a></a>)`;
    var found = false;
    var elStand = document.getElementById("stand" + stand.id);
    if (elStand) {
      // update table element
      var els = elStand.getElementsByTagName("td");
      var addr = stand.strasse + ", ${config.eventPlz} ${config.eventCity}";
      if (isLoggedIn) {
        els[0].innerHTML = (stand.name || '-') + (stand.wannValidiert ? " ✔" : " ❓");
        els[1].innerHTML = stand.email || '-';
        els[2].innerHTML = stand.telefon || '-';
        els[3].innerHTML = `${stand.strasse} ${stand.hausnummer}${link}`;
        els[4].innerHTML = stand.anzahl || '-';
        els[5].innerHTML = stand.angebot || '-';
      } else {
        els[0].innerHTML = `${stand.strasse}${link}`;
        els[1].innerHTML = stand.anzahl || '-';
        els[2].innerHTML = stand.angebot || '-';
      }
    } else {
      // create new table element
      var elStand = document.createElement("tr");
      elStand.id = "stand" + stand.id;

      if (isLoggedIn && !config.isPrintView) {
        var eName = document.createElement("td");
        eName.innerHTML = `${stand.name}` || '-';
        eName.innerHTML += (stand.wannValidiert ? " ✔" : " ❓");
        elStand.appendChild(eName);
        
        var eEmail = document.createElement("td");
        eEmail.innerHTML = `${stand.email}` || '-';
        elStand.appendChild(eEmail);
        
        var eTelefon = document.createElement("td");
        eTelefon.innerHTML = `${stand.telefon}` || '-';
        elStand.appendChild(eTelefon);
      }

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

      if (isLoggedIn && !config.isPrintView) {
        var eKommentar = document.createElement("td");
        eKommentar.innerHTML = stand.kommentar || '-';
        elStand.appendChild(eKommentar);

        
        var eAktionen = document.createElement("td");
        var verificationClass = (stand.wannValidiert ? "btn-warning" : "btn-success");
        eAktionen.innerHTML  = `<button type="button" class="btn ${verificationClass}" onClick="verify(${stand.id})" title="change verification state" data-i18n="karte.inputVerify_label">verify</button>`;
        eAktionen.innerHTML += `<button type="button" class="btn btn-danger" onClick="delete(${stand.id})" title="delete" data-i18n="karte.inputDelete_label">delete</button>`;
        elStand.appendChild(eAktionen);
        
      }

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
  hr.pb.collection('objects').getFullList({ filter: 'type="hofflohmarkt-stand"' }).then((objs) => {
    const e = objs.map(toStand)
    d = e
    e.sort(compareStreetAddress)
    updateMap(map, e, config)
    updateTable(e, config)
  });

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

class HeimatRadarClient {

  constructor(config) {
    this.config = config
    this.pb = new PocketBase(config.pocketbase_uri)
  }

  getOwnEntry() {
    return this.pb.collection('objects').getFullList({ filter: 'type="hofflohmarkt-stand"' }).then((e) => {
      return e[0]
    })
  }

  isLoggedIn() {
    return this.pb.authStore.isValid
  }

  checkLoginState() {
    let els1 = document.getElementsByClassName("isLoggedIn")
    let els2 = document.getElementsByClassName("isNotLoggedIn")

    for (var i=0; i<els1.length; i++) {
      els1[i].style.display = this.pb.authStore.isValid ? 'block' : 'none'
    }
    for (var i=0; i<els2.length; i++) {
      els2[i].style.display = this.pb.authStore.isValid ? 'none' : 'block'
    }
  }

  logout() {
    this.pb.authStore.clear()
    window.location.reload()
  }

}