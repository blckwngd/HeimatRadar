/// <reference path="../pb_data/types.d.ts" />
//
// Eigenbetrieb: den Verfall von Objekten EINSCHALTEN.
//
// Ajnas Migration 1792500000_object_expiry.js legt die beiden Schalter an —
// mit `objects.expiry = false`, denn für ein Rahmenwerk ist eine Einstellung,
// die Daten löscht, zu Recht erst einmal aus. Im Eigenbetrieb läuft Ajnas
// Migrationskette nicht (das Schema kommt als Abzug, und ein Abzug trägt keine
// Datensätze), also gäbe es den Schalter hier gar nicht.
//
// FÜR HEIMATRADAR IST ER AN, und das ist keine Bequemlichkeit: der
// Datenschutzhinweis auf der Anmeldeseite SAGT ZU, dass Daten nach der
// Veranstaltung verschwinden. Der Agent trägt dafür `state.expires_at` in jeden
// Stand ein (aus `event_datum` + `event_aufraeumen_tage`). Stünde der Schalter
// auf false, schriebe er brav Verfallsdaten und niemand löschte etwas — eine
// Zusage, die stillschweigend nicht eingehalten wird. Genau der Zustand, in dem
// HeimatRadar bis Oktober 2026 war.
//
// Wer das nicht will, setzt den Schalter in der Verwaltung auf false; diese
// Migration überschreibt eine vorhandene Entscheidung nicht.
//
// Nicht öffentlich: kein Client muss vor dem Login wissen, ob aufgeräumt wird.

migrate((app) => {
  let settings = null
  try { settings = app.findCollectionByNameOrId("settings") } catch (e) { settings = null }
  if (!settings) return

  const werte = {
    "objects.expiry": {
      value: true,
      note: "Objekte mit state.expires_at verfallen (Ajna-Cron object_expiry, stündlich). "
        + "Für HeimatRadar AN: der Agent setzt das Datum aus event_datum + event_aufraeumen_tage, "
        + "und der Datenschutzhinweis der Anmeldeseite sagt die Löschung zu.",
    },
    "objects.expiry_max": {
      value: 200,
      note: "Höchstens so viele verfallene Objekte je Lauf — Schutz gegen eine falsch gestellte "
        + "Uhr oder ein versehentlich gesetztes expires_at.",
    },
  }

  for (const key in werte) {
    let rec = null
    try { rec = app.findFirstRecordByFilter("settings", "key = {:k}", { k: key }) } catch (e) { rec = null }
    if (rec) continue   // vorhandene Entscheidung bleibt
    rec = new Record(settings)
    rec.set("key", key)
    rec.set("value", werte[key].value)
    rec.set("note", werte[key].note)
    if (settings.fields.getByName("public")) rec.set("public", false)
    app.save(rec)
  }
}, (app) => {
  // Die Datensätze bleiben: Betriebsentscheidung, kein Schema.
})
