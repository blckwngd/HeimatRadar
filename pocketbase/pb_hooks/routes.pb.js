// routes.pb.js


/** serve static files */
routerAdd("GET", "/favicon.ico", (e) => { $apis.static($os.dirFS(`${__hooks}/../pb_public/favicon.ico`), false) } )

/* register "GET /reject/{id}" route
 *
 * wird als Direktlink aus Admin-Mails aufgerufen.
 * Löscht einen unerwünschten Eintrag.
 * 
 * Parameter:
 * id   : (Pfadparameter) id des abzulehnenden Eintrags
 * token: (Query-Parameter) Auth-Token, global in config.js definiert.
 **/
routerAdd("GET", "/reject/{id}", (e) => {

    const config = require(`${__hooks}/config.js`)

    let id = e.request.pathValue("id")
    let token = e.requestInfo().query["token"]
    let record = $app.findRecordById("dorfflohmarkt", id)

    if (token == config.admin_token) {
        console.log("Eintrag wird gelöscht!!")
        $app.delete(record);
        return e.json(200, { "message": "Eintrag wurde gelöscht" })
    } else {
        console.log("falscher token!!")
        return e.json(401, { "message": "Nicht authorisiert" })
    }

})

/* register "GET /accept/{id}" route
 *
 * wird als Direktlink aus Admin-Mails aufgerufen.
 * 
 * Markiert einen neuen Eintrag als "nicht verifiziert"
 * 
 * Parameter:
 * id   : (Pfadparameter) id des zu akzeptierenden Eintrags
 * token: (Query-Parameter) Auth-Token, global in config.js definiert.
 **/
routerAdd("GET", "/accept/{id}", (e) => {
    
    const utils = require(`${__hooks}/utils.js`)
    const config = require(`${__hooks}/config.js`)
    let id = e.request.pathValue("id")
    let token = e.requestInfo().query["token"]

    if (token != config.admin_token) {
        console.log("falscher token!!")
        return e.html(401, `<html><body>NICHT AUTORISIERT.</body></html>`) 
    }

    try {
        var record = $app.findRecordById("dorfflohmarkt", id)
    } catch(err) {
        return e.html(404, `<html><body>Eintrag ${id} existiert nicht.</body></html>`) 
    }
    var recordId = record.get("id") // makes sure that only valid ids are rendered later

    console.log(`akzeptiere Eintrag ${recordId}`)

    if (record.get("verifiziert")) {
        console.warn(`Eintrag ${recordId} wurde bereits zuvor akzeptiert`)
        $app.logger().warn(`Eintrag ${recordId} wurde bereits zuvor akzeptiert.`)
        return e.html(401, `<html><body>Eintrag ${recordId} wurde bereits zuvor akzeptiert.</body></html>`)   
    }

    console.log("noch nicht verifiziert.")

    let success = utils.sendConfirmationToParticipant(record, config)
    if (success) {
        record.set("verifiziert", true)
        $app.save(record)
        $app.logger().info(`Eintrag ${recordId} wurde akzeptiert`)
        return e.html(200, `<html><body>Eintrag ${recordId} wurde akzeptiert<br/><a href="${config.pocketbase_uri}/karte">ZUR KARTE</a></body></html>`)
    } else {
        return e.html(200, `<html><body>Fehler beim Versenden der Mailbenachrichtigung an ${record.get("email")}</body></html>`)
    }

})

/** serve static files */
routerAdd("GET", "/static/{path...}", $apis.static($os.dirFS(`${__hooks}/../pb_public`), false))

/** redirect route for / */
routerAdd("GET", "/{$}", (e) => {
    const config = require(`${__hooks}/config.js`)
    console.log(`redirecting / to ${config.initial_page}`)
    e.redirect(307, "/" + config.initial_page)
})


routerAdd("GET", "/{path...}", (e) => {
    const config = require(`${__hooks}/config.js`)
    const renderers = require(`${__hooks}/renderers.js`)
    const utils = require(`${__hooks}/utils.js`)

    // default language
    var lang = Object.getOwnPropertyNames(config.languages)[0]
    // default page
    var page = config.initial_page

    // parse path; example: /en/karte
    var path = e.request.pathValue("path")
    var parts = path.split("/")
    // remove trailing slash
    if (parts[parts.length-1].length == 0) {
        parts.pop()
    }
    // validity checks
    if (parts.length > 2) {
        // too/many/parts/in/path
        console.warn("ungültige Pfadangabe", parts)
        // will be redirected to initial page
    } else if (parts.length == 1) {
        // only /page ist given (that's fine)
        page = parts[0]
    } else {
        // .../lang/page
        lang = utils.checkLanguage(parts[0], config.languages)
        page = parts[1]
    }

    const i18n = require(`${__hooks}/../pb_public/i18n/${lang}.json`)

    // render the correct page
    switch (page) {
        case "karte":
            return renderers.renderKarte(e, lang, config, utils, i18n)
        case "registrierung":
            return renderers.renderRegistrierung(e, lang, config, utils, i18n)
        case "registriert":
            return renderers.renderRegistriert(e, lang, config, utils, i18n)
        case "login":
            return renderers.renderLogin(e, lang, config, utils, i18n)
        case "test":
            console.log("trying to render test...")
            return renderers.renderTest(e, lang, config)
        default:
            return e.json(401, { "message": "ungültige Seite" })
    }
})