/** pb_hooks/renderers.js
 * 
 * encapsulates rendering of html pages
 */

module.exports = {
    renderTest: (e, language, config) => {
        console.log("Hello in " + language)
        return e.json(400, { "message": "rendering test OK" })
    },

    /** map with appended list of all entries */
    renderKarte: (e, language, config, utils, i18n) => {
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
    },

    /** registration form */
    renderRegistrierung: (e, language, config, utils, i18n) => {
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
    },

    /** confirmation, that the registration was successful */
    renderRegistriert: (e, language, config, utils, i18n) => {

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
    },

    /** login form */
    renderLogin: (e, language, config, utils, i18n) => {
        if (!config.enable_entry_edit) {
            return e.html(400, "Login-Funktion ist deaktiviert")
        }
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
    },
}