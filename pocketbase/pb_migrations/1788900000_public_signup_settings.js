/// <reference path="../pb_data/types.d.ts" />
//
// Eigenbetrieb: die beiden öffentlichen Anmelde-Einstellungen anlegen.
//
// Ajnas Migration 1788200000_settings_public.js legt `signup.guests` und
// `signup.require_email` als öffentliche settings-Datensätze an. Im
// Eigenbetrieb läuft Ajnas Migrationskette nicht — das Schema kommt als Abzug
// (<ts>_ajna_schema.js: Feld settings.public, View public_settings), und ein
// Abzug trägt keine Datensätze. Ohne die beiden fiele das Formular auf Ajnas
// Vorgaben zurück (Gäste ja, Adresse Pflicht) — richtig, aber in der
// Verwaltung unsichtbar. Hier stehen sie, damit die Betreiber:in sie findet
// und umstellen kann (README, Abschnitt „Konfiguration").
//
// Idempotent: vorhandene Datensätze werden höchstens markiert, nie
// überschrieben. Läuft der Abzug ohne settings.public (älterer Stand), tut die
// Migration nichts und stört nicht.

migrate((app) => {
  let settings = null
  try { settings = app.findCollectionByNameOrId("settings") } catch (e) { settings = null }
  if (!settings || !settings.fields.getByName("public")) return

  const oeffentlich = {
    "signup.guests": {
      value: true,
      note: "Stände dürfen ohne Login angemeldet werden (Gastkonten). Öffentlich, damit das Formular es vor dem Login weiß.",
    },
    "signup.require_email": {
      value: true,
      note: "E-Mail-Adresse bei der Anmeldung Pflicht; false = optional (Eintrag dann nur auf dem Gerät der Anmeldung bearbeitbar). Öffentlich, damit das Formular das Feld richtig markiert.",
    },
  }
  for (const key in oeffentlich) {
    let rec = null
    try { rec = app.findFirstRecordByFilter("settings", "key = {:k}", { k: key }) } catch (e) { rec = null }
    if (rec) {
      if (!rec.getBool("public")) { rec.set("public", true); app.save(rec) }
      continue
    }
    rec = new Record(settings)
    rec.set("key", key)
    rec.set("value", oeffentlich[key].value)
    rec.set("note", oeffentlich[key].note)
    rec.set("public", true)
    app.save(rec)
  }
}, (app) => {
  // Die Datensätze bleiben: Sie sind Betriebsentscheidungen, kein Schema.
})
