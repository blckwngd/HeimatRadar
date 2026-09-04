/// <reference path="../pb_data/types.d.ts" />
//
// Fügt der objects-Collection das Feld `appearance` (JSON) hinzu.
//
// WARUM ES HIER FEHLTE: `1700000000_init_schema.js` ist ein EINGEFRORENER
// Abzug von Ajnas Schema aus dem Juni 2026 — `appearance` kam in Ajna erst
// danach dazu (dort Migration 1781300000). PocketBase ignoriert unbekannte
// Felder beim Schreiben STILLSCHWEIGEND: Der Agent meldete „Darstellung
// gesetzt", gespeichert wurde nichts, und im Ajna-Client blieben die Stände
// namenlose Fallback-Kreuze. Wer künftig ein Ajna-Feld vermisst, prüfe zuerst
// hier, ob der Abzug es überhaupt kennt.
//
// Feldform absichtlich identisch zu Ajnas Migration (json, optional), damit
// dieselben Daten in beiden Instanzen gleich liegen.
//
// Inhalt siehe Ajna client/core/Appearance.js — u. a. `emoji`, `color` und
// `label` (Vorlage für die Tafel im 3D-/AR-Blick).

migrate((app) => {
  const collection = app.findCollectionByNameOrId("objects")

  collection.fields.add(new Field({
    "hidden": false,
    "id": "json_appearance0",
    "maxSize": 0,
    "name": "appearance",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "json"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("objects")
  collection.fields.removeById("json_appearance0")
  return app.save(collection)
})
