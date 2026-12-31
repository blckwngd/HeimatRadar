/// <reference path="../pb_data/types.d.ts" />
//
// Durchgangsablage für PDFs, die eine Organisation ihrer Bestätigungsmail
// beilegt (einstellungen.html).
//
// WARUM EINE EIGENE TABELLE: In einem Auftrag (`objects.state`) müsste die Datei
// als Text durch den Realtime-Kanal. Ab einigen hundert KB blockiert das den
// Agenten sekundenlang (gemessen 31.12.2026: 480 KB = 16 s).
//
// Hochladen darf, wer angemeldet ist und eine bestätigte Adresse hat, lesen und
// löschen nur der Agent. Er prüft, ob der Auftrag zu der Datei aus der
// Organisation kommt, übernimmt sie und löscht den Datensatz. Liegengebliebenes
// räumt er nach zehn Minuten weg.

migrate((app) => {
  try { app.findCollectionByNameOrId("fleamarket_uploads"); return } catch (e) { /* noch nicht da */ }
  const users = app.findCollectionByNameOrId("users")
  app.save(new Collection({
    type: "base",
    name: "fleamarket_uploads",
    listRule: null,
    viewRule: null,
    createRule: "@request.auth.id != '' && @request.auth.verified = true && owner = @request.auth.id",
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: "owner", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
      { name: "file", type: "file", maxSelect: 1, maxSize: 3 * 1024 * 1024, mimeTypes: ["application/pdf"], required: true, protected: true },
      { name: "created", type: "autodate", onCreate: true },
    ],
  }))
}, (app) => {
  try { app.delete(app.findCollectionByNameOrId("fleamarket_uploads")) } catch (e) { /* schon weg */ }
})
