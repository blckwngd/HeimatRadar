/// <reference path="../pb_data/types.d.ts" />
//
// HeimatRadar — SSR-Frontend-Routen (Seiten-Rendering + statische Dateien).
// Backend-Routen liegen in heimatradar.pb.js, Ajna-Hooks in main.pb.js.
//
// Spezifischere Routen (/accept, /reject, /static, /favicon.ico, /{$})
// gewinnen gegen den Catch-all /{path...} — daher kein Konflikt.

// --- statische Dateien ---
routerAdd("GET", "/favicon.ico", (e) => e.redirect(302, "/static/favicon.ico"))
routerAdd("GET", "/static/{path...}", $apis.static($os.dirFS(`${__hooks}/../pb_public`), false))

// --- "/" -> Startseite ---
routerAdd("GET", "/{$}", (e) => {
  const config = require(`${__hooks}/config.js`)
  return e.redirect(307, "/" + config.initial_page)
})

// --- /{page}  oder  /{lang}/{page} ---
routerAdd("GET", "/{path...}", (e) => {
  const config = require(`${__hooks}/config.js`)
  const renderers = require(`${__hooks}/renderers.js`)

  // VM-Scope: Helfer im Handler.
  const checkLanguage = (req, langs) =>
    Object.keys(langs).includes(req) ? req : Object.keys(langs)[0]

  let lang = Object.getOwnPropertyNames(config.languages)[0]
  let page = config.initial_page

  const parts = e.request.pathValue("path").split("/")
  if (parts.length && parts[parts.length - 1].length === 0) parts.pop()
  if (parts.length === 1) {
    page = parts[0]
  } else if (parts.length >= 2) {
    lang = checkLanguage(parts[0], config.languages)
    page = parts[1]
  }

  let i18n
  try { i18n = require(`${__hooks}/../pb_public/i18n/${lang}.json`) }
  catch (_) { i18n = require(`${__hooks}/../pb_public/i18n/${Object.keys(config.languages)[0]}.json`) }

  switch (page) {
    case "karte":         return renderers.renderKarte(e, lang, config, {}, i18n)
    case "registrierung": return renderers.renderRegistrierung(e, lang, config, {}, i18n)
    case "registriert":   return renderers.renderRegistriert(e, lang, config, {}, i18n)
    case "login":         return renderers.renderLogin(e, lang, config, {}, i18n)
    default:              return e.html(404, "Seite nicht gefunden")
  }
})
