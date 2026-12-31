/// <reference path="../pb_data/types.d.ts" />
//
// Die Durchgangsablage nimmt jetzt alle Dateien für Mails auf, nicht nur PDFs.
// Welche Arten erlaubt sind, prüft der Agent an Endung und Inhalt
// (agents/mail-files.mjs); er ist auch der Einzige, der hier lesen darf.

migrate((app) => {
  const col = app.findCollectionByNameOrId("fleamarket_uploads"), file = col.fields.getByName("file")
  file.maxSize = 5 * 1024 * 1024
  file.mimeTypes = []
  app.save(col)
}, (app) => {
  const col = app.findCollectionByNameOrId("fleamarket_uploads"), file = col.fields.getByName("file")
  file.maxSize = 3 * 1024 * 1024
  file.mimeTypes = ["application/pdf"]
  app.save(col)
})
