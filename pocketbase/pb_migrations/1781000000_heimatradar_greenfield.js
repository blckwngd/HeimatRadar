/// <reference path="../pb_data/types.d.ts" />
//
// HeimatRadar — Greenfield-Baseline auf dem Ajna-Schema.
//
// Das Schema selbst stammt aus Ajnas data.db (maßgebliche Quelle; Ajnas
// Migrations-Set ist NICHT aus dem Leeren replaybar — es startet bei
// "updated_objects" ohne created_objects/created_invitations). Diese
// Migration macht den kopierten Ajna-Stand zu einem sauberen
// HeimatRadar-Greenfield:
//
//   1) alle Anwendungs-Records + Ajna-Superuser löschen (frische DB)
//   2) App-Settings auf HeimatRadar zurücksetzen, SMTP deaktivieren
//      (keine versehentlichen Mails mit Fremd-Credentials)
//   3) Phase-1-Schema-Diff: users.telefon + users.app_data ergänzen
//      (generisch, app-namespaced — HeimatRadar nutzt app_data.heimatradar)
//
// Nach `migrate up` existiert KEIN Superuser mehr → per CLI neu anlegen:
//   pocketbase.exe superuser upsert <email> <pass>

migrate((app) => {
  // --- 1) Anwendungsdaten leeren -------------------------------------
  // Reihenfolge: abhängige zuerst. object_permissions/effective_permissions
  // cascaden zwar an objects, wir leeren aber explizit (idempotent).
  const wipe = [
    "effective_permissions",
    "object_permissions",
    "objects",
    "agent_manifests",
    "invitations",
    "groups",
    "users",
  ]
  for (const coll of wipe) {
    try {
      const recs = app.findAllRecords(coll)
      for (const r of recs) { if (r) app.delete(r) }
      console.log(`[greenfield] wiped ${recs.length} from ${coll}`)
    } catch (e) {
      console.log(`[greenfield] skip ${coll}: ${e && e.message ? e.message : e}`)
    }
  }

  // Fremd-Superuser entfernen — HeimatRadar legt seinen eigenen via CLI an.
  try {
    const su = app.findAllRecords("_superusers")
    for (const s of su) { if (s) app.delete(s) }
    console.log(`[greenfield] removed ${su.length} foreign superusers`)
  } catch (e) {
    console.log(`[greenfield] superuser cleanup skipped: ${e && e.message ? e.message : e}`)
  }

  // --- 2) Settings auf HeimatRadar zurücksetzen ----------------------
  try {
    const s = app.settings()
    s.meta.appName = "HeimatRadar"
    if (s.smtp) s.smtp.enabled = false
    app.save(s)
    console.log("[greenfield] settings reset (appName=HeimatRadar, smtp disabled)")
  } catch (e) {
    console.log(`[greenfield] settings reset skipped: ${e && e.message ? e.message : e}`)
  }

  // --- 3) Phase-1-Schema-Diff: users-Felder --------------------------
  const users = app.findCollectionByNameOrId("_pb_users_auth_")

  users.fields.add(new Field({
    type: "text",
    id: "text_hr_telefon",
    name: "telefon",
    required: false,
    max: 25,
  }))
  users.fields.add(new Field({
    type: "json",
    id: "json_hr_app_data",
    name: "app_data",
    required: false,
    maxSize: 0,
  }))
  app.save(users)
  console.log("[greenfield] users.telefon + users.app_data added")
}, (app) => {
  // Down: nur die Felder zurücknehmen (Daten-Wipe ist nicht reversibel).
  const users = app.findCollectionByNameOrId("_pb_users_auth_")
  try { users.fields.removeById("text_hr_telefon") } catch (e) {}
  try { users.fields.removeById("json_hr_app_data") } catch (e) {}
  app.save(users)
})
