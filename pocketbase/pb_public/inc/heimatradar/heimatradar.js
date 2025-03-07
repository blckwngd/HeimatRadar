var map;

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
  console.log(result);
  if (result.status == "OK") {
    alert(result.message);
    window.location.reload();
  } else {
    alert("ERROR");
  }
}

async function updateTable(staende, isPrintView) {
  console.log(staende);
  var el = document.getElementById("tableContent");
  var numStaende = 0;
  // if (typeof staende[0] != "object") // nur ein Element, kein Array
  if (!Array.isArray(staende)) // nur ein Element, kein Array
    staende = [staende];
  if (staende.length == 0) {
    console.log("empty")
    return
  }
  for (var i in staende) {
    var stand = staende[i];
    numStaende += parseInt(stand.anzahl) || 0;
    var link = isPrintView ? '' : `<br/>(<a href="bingmaps:?cp=${stand.strasse}, 56566 Neuwied" target="_blank"><a href="https://maps.apple.com/maps?q=${stand.strasse}, 56566 Neuwied" target="_blank">In Maps öffnen</a></a>)`;
    var found = false;
    var elStand = document.getElementById("stand" + stand.id);
    if (elStand) {
      // update table element
      var els = elStand.getElementsByTagName("td");
      var addr = stand.strasse + ", 56566 Neuwied";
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

      if (isLoggedIn && !isPrintView) {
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

      if (isLoggedIn && !isPrintView) {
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
      if (!isPrintView) {
        elStand.addEventListener("mouseover", highlightStand);
      }
      el.appendChild(elStand);
    }
  }
  var elSum = document.getElementById("summary");
  if (isPrintView) {
    elSum.innerHTML = "Es nehmen <b>" + numStaende + "</b> Stände an <b>" + staende.length + "</b> Standorten teil.<br/>Interaktive Karte unter <b>www.rethink-ev.de</b>"
  } else {
    elSum.innerHTML = "Es sind bereits <b>" + numStaende + "</b> Stände an <b>" + staende.length + "</b> Standorten registriert! (<a href=\"?print\">Druckversion</a>) (<a href=\"#\" onclick=\"toggleFullscreen()\">Vollbild</a>)"
  }
  
}

async function updateMap(map, staende, isPrintView) {
  console.log("Staende")
  console.log(staende)
  if (typeof staende[0] != "object") // nur ein Element, kein Array
    staende = [staende];
  if (staende.length == 0) {
    console.log("empty")
    return
  }
  for (var i in staende) {
    var stand = staende[i];
    var found = false;
    var link = isPrintView ? '' : `<a href="bingmaps:?cp=${stand.strasse}, 56566 Neuwied" target="_blank"><a href="https://maps.apple.com/maps?q=${stand.strasse}, 56566 Neuwied" target="_blank">In Maps öffnen</a></a>`;
    map.eachLayer(function(layer){
        if (typeof layer.dbId != "undefined" && layer.dbId == stand.id) {
          found = true;
          if (layer.dbStrasse !== stand.strasse) {
            layer.dbStrasse = stand.strasse;
            layer.options.title = layer._icon.title = `${stand.strasse}: ${stand.angebot}`;
            layer.bindPopup(`<b>${stand.strasse}</b><br>${stand.angebot}<br/>${link}`);
          }
          if (layer.dbAngebot !== stand.angebot) {
            layer.dbAngebot = stand.angebot;
            layer.options.title = layer._icon.title = `${stand.strasse}: ${stand.angebot}`;
            layer.bindPopup(`<b>${stand.strasse}</b><br>${stand.angebot}<br/>${link}`);
          }
        }
    });
    if (!found) {
      //var marker = L.marker([stand.lat, stand.lon], {icon:myMarker, title:`${stand.strasse}: ${stand.angebot}`});
      console.log("stand");
      console.log(stand);
      var marker = L.marker(stand.koordinaten.coordinates.reverse(), {icon:myMarker, title:`${stand.strasse}: ${stand.angebot}`});
      marker.dbId = stand.id;
      marker.dbStrasse = stand.strasse;
      marker.dbAngebot = stand.angebot;
      marker.addTo(map);
      marker.bindPopup(`<b>${stand.strasse}</b><br>${stand.angebot}<br/>${link}`);
    }
  }
  
  if (isPrintView) { fitView(); }
  
}

async function updateData(map, isPrintView) {
  let Response = await fetch('/staende.php/');
  let staende = await Response.json();
  updateMap(map, staende, isPrintView);
  updateTable(staende, isPrintView);
  staende0 = staende;
}

function initHeimatRadar(isPrintView, initialCoords, initialZoom) {

  map = L.map('map', {zoomSnap: 0.25, fullscreenControl: true}).setView(initialCoords, initialZoom);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap',
      tileSize: 512,
      zoomOffset: -1
  }).addTo(map);
  if (isPrintView) {
    map.removeControl(map.zoomControl)
    map.removeControl(map.attributionControl)
  }
  
  // fetch a paginated records list
  const resultList = pb.collection('staende').getList(1, 500,).then((e) => {
    console.log("THEN!", e);
    updateMap(map, e.items, isPrintView)
    updateTable(e.items, isPrintView)
  });

  updateMap(map, staende0, isPrintView)
  updateTable(staende0, isPrintView)
  if (!isPrintView) {
    //window.setInterval(function(){updateData(map, isPrintView)}, 5000)
    map.addControl(
      new L.Control.Gps({
         autoActive: true,
         title: 'Karte auf Standort zentrieren',
         style: {radius:8,color:'#c20',fillColor:'#f23'}
      })
    );
  }
  
  //map.locate({setView: false, maxZoom: 16});
  
}

function fitView() {
  var el = document.getElementById("map")
  el.style.width="210mm"
  el.style.height="250mm"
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