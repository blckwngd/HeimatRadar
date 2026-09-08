/// <reference path="../pb_data/types.d.ts" />
//
// Update von der Vorgängerversion (HeimatRadar bis Juni 2026, eigenes Schema
// mit `dorfflohmarkt`): users.name eindeutig und nicht leer machen.
//
// WARUM: Der Ajna-Schema-Abzug (…_ajna_schema.js, läuft direkt danach) legt
// einen UNIQUE-Index auf `users.name`. In der alten Version war der Name
// optional — es gibt leere und doppelte Namen. Der Index-Aufbau scheiterte,
// PocketBase bräche die Migration ab und startete nicht mehr. Genau das darf
// ein Update nicht tun.
//
// WAS PASSIERT: Nur wenn die alte Collection `dorfflohmarkt` existiert (also
// eine Alt-Installation vorliegt), bekommen leere Namen einen Handle
// `gast-<6 Zeichen>` und Doppelte einen Zusatz „(2)", „(3)" …. Der
// ursprüngliche Name der Person wandert beim Übernehmen der Stände nach
// app_data.heimatradar.name (tools/migrate-legacy.mjs); die Website liest
// zuerst dort, dann users.name — für die Betroffenen ändert sich sichtbar
// nichts.
//
// Frische Installationen und Ajna-Instanzen haben kein `dorfflohmarkt`; hier
// passiert dann nichts.

migrate((app) => {
  try { app.findCollectionByNameOrId("dorfflohmarkt") }
  catch (err) { return }   // keine Alt-Installation

  const users = app.findAllRecords("users")
  const vergeben = {}
  const handle = () => {
    for (let versuch = 0; versuch < 20; versuch++) {
      const h = "gast-" + (Math.random().toString(36).slice(2, 8) + "000000").slice(0, 6)
      if (!vergeben[h]) return h
    }
    return "gast-" + Date.now().toString(36).slice(-6)
  }

  // Erst einsammeln, wer seinen Namen behalten darf (erster Träger gewinnt).
  const behalten = []
  const umbenennen = []
  for (let i = 0; i < users.length; i++) {
    const u = users[i]
    const name = String(u.get("name") || "").trim()
    if (name && !vergeben[name]) { vergeben[name] = true; behalten.push(u); continue }
    umbenennen.push(u)
  }

  let leer = 0, doppelt = 0
  for (let i = 0; i < umbenennen.length; i++) {
    const u = umbenennen[i]
    const alt = String(u.get("name") || "").trim()
    let neu
    if (!alt) { neu = handle(); leer++ }
    else {
      let n = 2
      while (vergeben[`${alt} (${n})`]) n++
      neu = `${alt} (${n})`
      doppelt++
    }
    vergeben[neu] = true
    u.set("name", neu)
    app.save(u)
  }
  if (leer || doppelt) {
    console.log(`[legacy_users_names] users.name eindeutig gemacht: ${leer} leer → Handle, ${doppelt} doppelt → Zusatz`)
  }
}, (app) => {
  // Kein Down: Die Namen sind Daten, ein Zurück gäbe es nicht.
})
