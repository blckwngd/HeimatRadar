// pb_hooks/utils.js
module.exports = {
    hello: (name) => {
        console.log("Hello " + name)
    },

    geocodeAddress: (strasse, hausnummer, plz, ort, land, apiKey) => {
        const address = `${strasse} ${hausnummer}, ${plz} ${ort}, ${land}`;
        const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${apiKey}`;
        console.log(url);
        console.log("ORT:" + process.env.FIXED_ORT);
        

        try {
            const response = $http.send({ 
                url:     url,
                method:  "GET",
                body:    "", // ex. JSON.stringify({"test": 123}) or new FormData()
                headers: {"content-type": "application/json"},
                timeout: 120, // in seconds
            });
            if (response.json.status === "OK") {
                console.log(response.raw);
                const location = response.json.results[0].geometry.location;
                return {
                    type: 'Point',
                    coordinates: [location.lng, location.lat]
                };
            } else {
                console.error('Geocoding-Fehler: ' + response.json.status + " (" + response.json.error_message + ")");
                return null;
            }
        } catch (error) {
            console.error('Geocoding-Anfrage fehlgeschlagen:', error);
            return null;
        }
    },

    sendConfirmationToParticipant: (record, config) => {
        console.log("mail subroutine")

        let email = record.get("email")
        console.log("mail: " + email)

        if (email) {
            console.log("send Bestätigungsmail an " + email);

            const html = $template.loadFiles(
                `${__hooks}/templates/${config.confirmation_body_template}`
            ).render()

            const message = new MailerMessage({
                from: {
                    address: $app.settings().meta.senderAddress,
                    name:    $app.settings().meta.senderName,
                },
                to:     [{address: email}],
                bcc:    [{address: $app.settings().meta.senderAddress}],
                subject: config.confirmation_subject,
                html: html
            });
            console.log("sending NOW")
            $app.newMailClient().send(message);
        } else {
            console.log("Keine Mailadresse angegeben - Bestätigungsmail wird nicht versendet.")
        }
        return true;
    },

    i18n: (language) => {
        // todo: lade i18n file entsprechend der gewählten Sprache.
        // Stelle sicher, dass keine Manipulation des Dateipfads möglich ist!
    },

    checkLanguage: (requestedLanguage, availableLanguages) => {
        let keys = Object.keys(availableLanguages)
        if (keys.includes(requestedLanguage)) {
            return requestedLanguage
        } else {
            // TODO: maybe make this configurable in config.js
            return "de"
        }
    },

    randomString: (length)  => {
        var text = "";
        const possible = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
        for(var i = 0; i < length; i++) {
            text += possible.charAt(Math.floor(Math.random() * possible.length));
        }
        return text;
    }

}