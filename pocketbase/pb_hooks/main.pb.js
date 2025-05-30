// main.pb.js

onRecordAfterCreateSuccess((e) => {
    const data = {
        id: e.record.get("id"),
        name: e.record.get("name"),
        email: e.record.get("email"),
        telefon: e.record.get("telefon"),
        strasse: e.record.get("strasse"),
        hausnummer: e.record.get("hausnummer"),
        anzahl: e.record.get("anzahl"),
        kommentar: e.record.get("kommentar"),
        angebot: e.record.get("angebot"),
        token: e.record.get("token")
    }
    
    const config = require(`${__hooks}/config.js`)
    const utils = require(`${__hooks}/utils.js`)

    if (data.strasse && data.hausnummer) {
        const geoJson = utils.geocodeAddress(data.strasse, data.hausnummer, config.event_plz, config.event_ort, config.event_land, config.google_maps_api_key);
        if (geoJson) {
            e.record.set("koordinaten", geoJson);
        }
    }

    // create dummy user to edit the entry later (username=userId, password=entryToken)
    let collection = $app.findCollectionByNameOrId("users")
    let record = new Record(collection)

    record.set("password", data.token)
    record.set("passwordConfirm", data.token)
    record.set("email", data.email)
    record.set("emailVisibility", false)
    record.set("verified", true)
    record.set("name", data.name)
    $app.save(record)
    var userId = record.get("id")

    // set dummy user as owner of the entry
    e.record.set("owner", userId)
    $app.save(e.record)

    // sending confirmation mail
    console.log("sending mail to " + config.mail_recipient);

    e.next()
    
    const html = $template.loadFiles(
        `${__hooks}/templates/${config.mail_new_entry_body_template}`
    ).render({config: config, entry: data})


    const message = new MailerMessage({
        from: {
            address: e.app.settings().meta.senderAddress,
            name:    e.app.settings().meta.senderName,
        },
        to:      [{address: config.mail_recipient}],
        subject: config.mail_new_entry_subject,
        html:    html
        // bcc, cc and custom headers are also supported...
    });

    e.app.newMailClient().send(message);

}, "dorfflohmarkt");


onRecordUpdateRequest((e) => {
    const strasse = e.record.get("strasse");
    const hausnummer = e.record.get("hausnummer");
    
    const utils = require(`${__hooks}/utils.js`)

    if (strasse && hausnummer) {
        const geoJson = utils.geocodeAddress(strasse, hausnummer);
        if (geoJson) {
            e.record.set("koordinaten", geoJson);
        }
    }
    e.next()
}, "dorfflohmarkt");


/** CRONJOB (1 min) */
cronAdd("hello", "*/1 * * * *", () => {
    // this runs every minute in background
    // Todo: put entry geocoding of new entries and sending of mails here
    console.log("cron says HELLO")
})