// pb_hooks/config.js
module.exports = {
    /** Google Maps API Key (für Geocoding) */
    google_maps_api_key: "DEIN_KEY_HIER",

    /** Token für die Admin-Interaktionen per Direktlink (z.B. Validierung) */
    admin_token: "DEIN_TOKEN_HIER",
    
    /** Liste der verfügbaren Sprachen */
    languages: {
        de: "Deutsch",
        en: "Englisch"
    },
    
    /** Basis-URL der Pocketbase-Instanz für HeimatRadar */
    pocketbase_uri: "http://127.0.0.1:8090",

    /** Postleitzahl der Veranstaltung */
    event_plz: "12345",

    /** Ort der Veranstaltung */
    event_ort: "Musterstadt",

    /** Land der Veranstaltung */
    event_land: "Deutschland",

    /** Start-Ausschnitt der Karte */
    initial_coords: [50.45, 7.543],
    initial_zoom: 15,

    /** Zielder Startseite (z.B. "karte" oder "reservierung") */
    initial_page: "registrierung",

    /** Daten zur Infomail, die nach Eintragung eines neuen Stands an den Admin geht */
    mail_recipient: "your@mail.com",
    mail_new_entry_subject: "Neuer Eintrag",
    mail_new_entry_body_template: "Email-NeuerEintrag.html",
    
    /** Daten zu Bestätigungsmail, die Teilnehmer*innen nach Verifizierung durch den Admin erhalten */
    confirmation_subject: "Teilnahme bestätigt",
    confirmation_body_template: `Email-Teilnahmebestaetigung.html`,

    /** Möglichkeiten für späteres Bearbeiten von Einträgen aktivieren oder deaktivieren */
    enable_entry_edit: false
}