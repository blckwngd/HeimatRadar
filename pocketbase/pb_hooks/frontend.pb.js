/// <reference path="../pb_data/types.d.ts" />
//
// HeimatRadar — Weiterleitungen für die ALTEN Seiten-URLs.
//
// Das Frontend wird nicht mehr serverseitig gerendert: pb_public/ enthält
// fertige statische Seiten (erzeugt aus frontend/ mit tools/build-pages.mjs),
// die PocketBase von sich aus ausliefert. Dasselbe Bündel läuft damit auch auf
// jedem anderen Webspace — die Seiten hängen nicht mehr an der Instanz, die
// sie ausliefert.
//
// KEIN CATCH-ALL: `/{path...}` würde PocketBases eingebautes Ausliefern von
// pb_public verdecken (genau deshalb brauchte die alte Fassung eine eigene
// /static-Route). Stattdessen nur die Pfade, die es wirklich noch gibt:
// auf Flyern, Plakaten und in QR-Codes stehen /karte, /de/karte und
// /karte?print.
//
// JSVM-FALLE: Handler laufen in einem gepoolten goja-VM OHNE Zugriff auf den
// Modul-Scope. Jeder Handler ist deshalb für sich abgeschlossen — kein
// gemeinsamer Helfer, keine Closure über eine Schleifenvariable.
//
// UNBEKANNTE PFADE: PocketBase liefert für die jetzt index.html aus (sein
// eingebauter Fallback fürs statische Ausliefern), das dann auf die Startseite
// weiterleitet. Früher kam ein hartes 404 vom Catch-all. Beides ist vertretbar;
// bei einem Publikum, das URLs von Flyern abtippt, ist die Karte die
// freundlichere Antwort auf einen Tippfehler. Wer lieber ein 404 hätte, kann
// das NICHT über eine weitere Route lösen — jedes /{path...} verdeckt wieder
// das Ausliefern von pb_public.

// --- statische Dateien unter /static/… (Altbestand: früher lagen die Assets
//     dort; neue Seiten adressieren sie relativ als inc/…) ---
routerAdd("GET", "/static/{path...}", $apis.static($os.dirFS(`${__hooks}/../pb_public`), false))

// --- "/" → konfigurierte Startseite ---
routerAdd("GET", "/{$}", (e) => {
  const config = require(`${__hooks}/config.js`)
  return e.redirect(302, "/" + (config.initial_page || "karte") + ".html")
})

// --- /karte  (inkl. der alten Druckansicht /karte?print) ---
routerAdd("GET", "/karte", (e) => {
  const q = e.requestInfo().query || {}
  if (Object.prototype.hasOwnProperty.call(q, "print")) return e.redirect(301, "/druck.html")
  return e.redirect(301, "/karte.html")
})

routerAdd("GET", "/registrierung", (e) => e.redirect(301, "/registrierung.html"))
routerAdd("GET", "/druck", (e) => e.redirect(301, "/druck.html"))

// /registriert und /login tragen Parameter (?key=…&email=…) aus den Mails —
// die müssen mitwandern, sonst bricht der Magic-Link.
routerAdd("GET", "/registriert", (e) => {
  const q = e.requestInfo().query || {}
  const p = []
  if (q.key) p.push("key=" + encodeURIComponent(q.key))
  if (q.email) p.push("email=" + encodeURIComponent(q.email))
  return e.redirect(301, "/registriert.html" + (p.length ? "?" + p.join("&") : ""))
})

routerAdd("GET", "/login", (e) => {
  const q = e.requestInfo().query || {}
  const p = []
  if (q.key) p.push("key=" + encodeURIComponent(q.key))
  if (q.email) p.push("email=" + encodeURIComponent(q.email))
  return e.redirect(301, "/login.html" + (p.length ? "?" + p.join("&") : ""))
})

// --- /de/{page} und /en/{page} — die alten Sprach-URLs. Die Sprache reicht
//     jetzt als ?lang= weiter; i18n.js stellt danach um.
//
//     Die Sprachen stehen hier EINZELN und nicht als /{lang}/{page}: dieses
//     Muster bringt PocketBase beim Start zum Absturz, weil Go's ServeMux es
//     nicht gegen die Admin-Route /_/{path...} ordnen kann ("neither is more
//     specific"). Mit einem festen ersten Segment gibt es keine Überschneidung.
//     Neue Sprache ⇒ hier eine Zeile ergänzen; es sind reine Alt-URLs. ---
routerAdd("GET", "/de/{page}", (e) => {
  const PAGES = ["karte", "registrierung", "registriert", "login", "druck"]
  const page = e.request.pathValue("page")
  if (PAGES.indexOf(page) < 0) return e.html(404, "Seite nicht gefunden")
  const q = e.requestInfo().query || {}
  let target = "/" + page + ".html"
  if (page === "karte" && Object.prototype.hasOwnProperty.call(q, "print")) target = "/druck.html"
  const p = ["lang=de"]
  if (q.key) p.push("key=" + encodeURIComponent(q.key))
  if (q.email) p.push("email=" + encodeURIComponent(q.email))
  return e.redirect(301, target + "?" + p.join("&"))
})

routerAdd("GET", "/en/{page}", (e) => {
  const PAGES = ["karte", "registrierung", "registriert", "login", "druck"]
  const page = e.request.pathValue("page")
  if (PAGES.indexOf(page) < 0) return e.html(404, "Seite nicht gefunden")
  const q = e.requestInfo().query || {}
  let target = "/" + page + ".html"
  if (page === "karte" && Object.prototype.hasOwnProperty.call(q, "print")) target = "/druck.html"
  const p = ["lang=en"]
  if (q.key) p.push("key=" + encodeURIComponent(q.key))
  if (q.email) p.push("email=" + encodeURIComponent(q.email))
  return e.redirect(301, target + "?" + p.join("&"))
})
