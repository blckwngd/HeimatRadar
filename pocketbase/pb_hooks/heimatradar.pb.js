/// <reference path="../pb_data/types.d.ts" />
//
// HeimatRadar — app-spezifische Routen auf dem Ajna-Grundsystem.
// (Ajnas eigene Hooks liegen in main.pb.js + permissions.js.)
//
// =====================================================================
// POST /hr/register — Anmeldung eines Stands
//
// Anonyme Nutzer dürfen in Ajna keine objects anlegen (objects.createRule
// verlangt Auth). Deshalb läuft die Anlage hier serverseitig mit
// $app-Privileg: es entsteht ein leichter "Wegwerf"-User (Owner) + ein
// objects-Record vom type "hofflohmarkt-stand".
//
// Body (JSON):
//   email      (Pflicht)  — Login-Kennung + Empfänger der Bestätigung
//   name       (Pflicht)  — Anzeigename (personenbezogen → liegt am User)
//   strasse    (Pflicht)
//   hausnummer (Pflicht)
//   anzahl     (Pflicht, 1..10)
//   angebot    (optional)
//   icon       (optional, default "store")
//   telefon    (optional, personenbezogen → liegt am User)
//   kommentar  (optional, intern → app_data.heimatradar.kommentar am User)
//
// Antwort: { ok: true, id, key }
//   key = generierter Token (= Passwort des Wegwerf-Users) für späteres
//         Login/Bearbeiten des eigenen Eintrags.
// =====================================================================

routerAdd("POST", "/hr/register", (e) => {
  // WICHTIG: Helfer MÜSSEN im Handler leben. PocketBase führt Route-Handler
  // in einem gepoolten goja-VM aus, der KEINE Datei-Scope-Variablen vom
  // Boot-VM teilt (siehe permissions.js-Header). Top-Level-Closures wären
  // zur Laufzeit undefined.
  const HR_ICONS = ["store", "cart", "food", "coffee", "info", "parking", "toilet"]
  const hrRandomString = (len) => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
    let s = ""
    for (let i = 0; i < len; i++) s += chars.charAt(Math.floor(Math.random() * chars.length))
    return s
  }

  const config = require(`${__hooks}/config.js`)

  const info = e.requestInfo()
  const b = info.body || {}

  // --- Gate: anonyme Einträge erlaubt? ------------------------------
  if (!info.auth && !config.allowAnonymousEntries) {
    return e.json(403, { error: "anonymous entries are disabled" })
  }

  // --- Validierung (state ist generisch → hier prüfen) --------------
  const email = ("" + (b.email || "")).trim().toLowerCase()
  const name  = ("" + (b.name || "")).trim()
  const strasse = ("" + (b.strasse || "")).trim()
  const hausnummer = ("" + (b.hausnummer || "")).trim()

  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return e.json(400, { error: "valid 'email' is required" })
  }
  if (!strasse)    return e.json(400, { error: "field 'strasse' is required" })
  if (!hausnummer) return e.json(400, { error: "field 'hausnummer' is required" })

  const anzahl = parseInt(b.anzahl, 10)
  if (!Number.isFinite(anzahl) || anzahl < 1 || anzahl > 10) {
    return e.json(400, { error: "field 'anzahl' must be a number between 1 and 10" })
  }
  const icon = HR_ICONS.indexOf(b.icon) >= 0 ? b.icon : "store"

  // --- Doppelregistrierung verhindern (ein User = ein Eintrag) ------
  let dup = null
  try {
    dup = $app.findFirstRecordByFilter("users", "email = {:email}", { email })
  } catch (_) { /* none */ }
  if (dup) {
    return e.json(409, { error: "an entry with this email already exists" })
  }

  const token = hrRandomString(10)

  let user = null
  let object = null
  try {
    // 1) Leichter User (Owner des Eintrags)
    const uCol = $app.findCollectionByNameOrId("users")
    user = new Record(uCol)
    user.set("email", email)
    user.set("emailVisibility", false)
    user.set("verified", true)
    user.set("name", name)
    if (b.telefon) user.set("telefon", ("" + b.telefon).trim())
    // `angelegt_von_hr` markiert diesen Datensatz als WEGWERF-Konto, das nur
    // für diese Anmeldung entstanden ist. /reject löscht Konten ausschließlich
    // mit dieser Markierung — sonst könnte das Ablehnen eines Standes das
    // Konto einer Person löschen, die sich in einer ANDEREN Ajna-Anwendung
    // auf derselben Instanz angemeldet hat.
    user.set("app_data", {
      heimatradar: {
        kommentar: ("" + (b.kommentar || "")).trim(),
        angelegt_von_hr: true,
      },
    })
    user.setPassword(token)
    $app.save(user)

    // 2) Objekt (Stand). Programmatischer Save → Ajnas owner-Request-Hook
    //    (onRecordCreateRequest) greift NICHT, daher Owner explizit setzen.
    const oCol = $app.findCollectionByNameOrId("objects")
    object = new Record(oCol)
    object.set("type", "hofflohmarkt-stand")
    object.set("owner", user.id)
    object.set("state", {
      strasse: strasse,
      hausnummer: hausnummer,
      angebot: ("" + (b.angebot || "")).trim(),
      anzahl: anzahl,
      icon: icon,
      verifiziert: !config.requireEntryValidation,
      source: "heimatradar",
    })
    $app.save(object)

    // 3) Ohne Validierungspflicht sofort öffentlich → everyone:view-ACE
    if (!config.requireEntryValidation) {
      const pCol = $app.findCollectionByNameOrId("object_permissions")
      const ace = new Record(pCol)
      ace.set("object", object.id)
      ace.set("subject_type", "everyone")
      ace.set("subject", "")
      ace.set("rights", ["view"])
      ace.set("interact_actions", [])
      $app.save(ace)
    }
  } catch (err) {
    // Best-effort-Rollback: User entfernen, wenn das Objekt nicht entstand
    // (keine Eintrags-Leichen). Der Pre-Check oben fängt den Normalfall der
    // Doppel-Mail bereits VOR jeder Anlage ab; dies hier ist der Race-Backstop.
    if (user && !object) { try { $app.delete(user) } catch (_) {} }
    const msg = (err && err.message ? err.message : "" + err)
    console.log("[hr/register] error: " + msg)
    if (/unique/i.test(msg)) {
      return e.json(409, { error: "an entry with this email already exists" })
    }
    return e.json(500, { error: "registration failed" })
  }

  return e.json(200, { ok: true, id: object.id, key: token })
})


// =====================================================================
// GET /accept/{id}?token=…  — Admin-Direktlink aus der Mail.
//
// Setzt NUR state.verifiziert = true (privilegiert). Das öffentliche
// Freischalten (everyone:view-ACE) und die Bestätigungsmail übernimmt
// der Agent (Phase 4), der auf das Flag reagiert.
// =====================================================================
routerAdd("GET", "/accept/{id}", (e) => {
  const config = require(`${__hooks}/config.js`)
  const utils  = require(`${__hooks}/hr_utils.js`)

  const id = e.request.pathValue("id")
  const token = e.requestInfo().query.token

  if (token !== config.admin_token) {
    return e.html(401, utils.htmlPage("Nicht autorisiert", "Ungültiger oder fehlender Token."))
  }

  let rec
  try { rec = $app.findRecordById("objects", id) }
  catch (_) { return e.html(404, utils.htmlPage("Nicht gefunden", "Dieser Eintrag existiert nicht (mehr).")) }

  if (rec.get("type") !== "hofflohmarkt-stand") {
    return e.html(400, utils.htmlPage("Ungültig", "Das ist kein Hofflohmarkt-Eintrag."))
  }

  const state = utils.parseJsonField(rec.get("state"))

  if (state.verifiziert) {
    return e.html(200, utils.htmlPage("Bereits akzeptiert",
      "Dieser Eintrag wurde bereits verifiziert."))
  }

  state.verifiziert = true
  rec.set("state", state)
  $app.save(rec)

  return e.html(200, utils.htmlPage("Akzeptiert",
    'Der Eintrag wurde akzeptiert und erscheint in Kürze auf der Karte. '
    + '<a href="/karte">Zur Karte</a>'))
})


// =====================================================================
// GET /reject/{id}?token=…  — Admin-Direktlink aus der Mail.
//
// Löscht den Eintrag. Der zugehörige Wegwerf-User wird mitgelöscht,
// wenn er keine weiteren Stände besitzt (1 User = 1 Eintrag).
// =====================================================================
routerAdd("GET", "/reject/{id}", (e) => {
  const config = require(`${__hooks}/config.js`)
  const utils  = require(`${__hooks}/hr_utils.js`)

  const id = e.request.pathValue("id")
  const token = e.requestInfo().query.token

  if (token !== config.admin_token) {
    return e.html(401, utils.htmlPage("Nicht autorisiert", "Ungültiger oder fehlender Token."))
  }

  let rec
  try { rec = $app.findRecordById("objects", id) }
  catch (_) { return e.html(404, utils.htmlPage("Nicht gefunden", "Dieser Eintrag existiert nicht (mehr).")) }

  if (rec.get("type") !== "hofflohmarkt-stand") {
    return e.html(400, utils.htmlPage("Ungültig", "Das ist kein Hofflohmarkt-Eintrag."))
  }

  const ownerId = rec.get("owner")
  $app.delete(rec)

  // Wegwerf-Konto mitlöschen — aber NUR, wenn es wirklich eines ist.
  //
  // Zwei Bedingungen, beide nötig: Das Konto muss von /hr/register stammen
  // (Markierung `app_data.heimatradar.angelegt_von_hr`) UND darf kein weiteres
  // Objekt besitzen. Ohne die Markierung würde das Ablehnen eines Standes das
  // Konto einer Person löschen, die dieselbe Ajna-Instanz für etwas anderes
  // nutzt und dort zufällig gerade kein Objekt besitzt. Die Objektabfrage
  // zählt bewusst ALLE Typen, nicht nur Stände.
  //
  // Konten aus älteren Fassungen tragen die Markierung nicht und bleiben
  // stehen. Ein verwaistes Konto ist der harmlosere Fehler.
  if (ownerId) {
    try {
      const remaining = $app.findRecordsByFilter("objects", "owner = {:o}", "", 1, 0, { o: ownerId })
      if (!remaining || remaining.length === 0) {
        const utils2 = require(`${__hooks}/hr_utils.js`)
        const owner = $app.findRecordById("users", ownerId)
        const appData = utils2.parseJsonField(owner.get("app_data")) || {}
        if (appData.heimatradar && appData.heimatradar.angelegt_von_hr === true) {
          $app.delete(owner)
        }
      }
    } catch (_) { /* User evtl. schon weg — egal */ }
  }

  return e.html(200, utils.htmlPage("Abgelehnt", "Der Eintrag wurde gelöscht."))
})
