// routes.pb.js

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
    console.log(`accepting entry #${id}`)
    let token = e.requestInfo().query["token"]
    let record = $app.findRecordById("dorfflohmarkt", id)

    console.log("akzeptiere Eintrag " + record.get("id"))

    if (record.get("verifiziert")) {
        console.warn("Eintrag " + record.get("id") + "wurde bereits zuvor akzeptiert.")
        $app.logger().warn("Eintrag " + record.get("id") + "wurde bereits zuvor akzeptiert.")
        return e.json(200, { "message": "Eintrag " + record.get("id") + "wurde bereits zuvor akzeptiert." })
    }

    console.log("noch nicht verifiziert.")

    if (token == config.admin_token) {
        let success = utils.sendConfirmationToParticipant(record, config)
        if (success) {
            record.set("verifiziert", true);
            $app.save(record);
            $app.logger().info("Eintrag " + record.get("id") + "wurde akzeptiert.")
            return e.json(200, { "message": "Eintrag " + record.get("id") + "wurde akzeptiert." })
        } else {
            return e.json(405, { "message": `Fehler beim Versenden der Mailbenachrichtigung an ${record.get("email")}` })
        }
    } else {
        console.log("falscher token!!")
        return e.json(401, { "message": "Du bist nicht authorisiert" })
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

routerAdd("GET", "/de/{name}", (e) => {
    console.log("name", e.request.pathValue("name"))
})

routerAdd("GET", "/en/{name}", (e) => {
    console.log("name", e.request.pathValue("name"))
})

routerAdd("GET", "/registrierung", (e) => {

    const config = require(`${__hooks}/config.js`)
    const utils = require(`${__hooks}/utils.js`)
    const language = utils.checkLanguage(e.requestInfo().query["l"], config.languages)
    const i18n = require(`${__hooks}/../pb_public/i18n/${language}.json`)

    const html = $template.loadFiles(
        `${__hooks}/views/registrierung.html`,
        `${__hooks}/views/header.html`
    ).render({
        "config": config,
        "i18n": i18n,
        "active": "registrierung",
        "isLoggedIn": !!e.auth,
        "selectedLanguage": language
    })

    return e.html(200, html)
})

/** Page: registriert */
routerAdd("GET", "/registriert", (e) => {

    const config = require(`${__hooks}/config.js`)
    const utils = require(`${__hooks}/utils.js`)
    const language = utils.checkLanguage(e.requestInfo().query["l"], config.languages)
    const i18n = require(`${__hooks}/../pb_public/i18n/${language}.json`)

    // wenn ein key angegeben ist wird dieser genutzt um den user instant einzuloggen
    let key = e.request.url.query().get("key")

    const html = $template.loadFiles(
        `${__hooks}/views/registriert.html`,
        `${__hooks}/views/header.html`
    ).render({
        "config": config,
        "i18n": i18n,
        "active": "registrierung",
        "isLoggedIn": !!e.auth,
        "selectedLanguage": language,
        "key": key
    })

    return e.html(200, html)
})

/** Page: karte */
routerAdd("GET", "/karte", (e) => {

    const config = require(`${__hooks}/config.js`)
    const utils = require(`${__hooks}/utils.js`)
    const language = utils.checkLanguage(e.requestInfo().query["l"], config.languages)
    const i18n = require(`${__hooks}/../pb_public/i18n/${language}.json`)
    const isPrintView = e.requestInfo().query.hasOwnProperty("print")

    const html = $template.loadFiles(
        `${__hooks}/views/karte.html`,
        `${__hooks}/views/header.html`
    ).render({
        "config": config,
        "i18n": i18n,
        "active": "karte",
        "isLoggedIn": false,
        "selectedLanguage": language,
        "isPrintView": isPrintView
    })

    return e.html(200, html)
})

routerAdd("GET", "/login", (e) => {

    const config = require(`${__hooks}/config.js`)

    if (!config.enable_entry_edit) {
        return e.html(400, "Login-Funktion ist deaktiviert")
    }

    const utils = require(`${__hooks}/utils.js`)
    const language = utils.checkLanguage(e.requestInfo().query["l"], config.languages)
    const i18n = require(`${__hooks}/../pb_public/i18n/${language}.json`)

    // wenn ein key angegeben ist wird dieser genutzt um den user instant einzuloggen
    let key = e.request.url.query().get("key")

    const html = $template.loadFiles(
        `${__hooks}/views/login.html`,
        `${__hooks}/views/header.html`
    ).render({
        "config": config,
        "i18n": i18n,
        "active": "login",
        "isLoggedIn": false,
        "selectedLanguage": language,
        "key": key
    })

    return e.html(200, html)
})