// Englische Texte für HeimatRadar. Der SCHLÜSSEL ist der deutsche Satz, so
// wie er in frontend/*.html sichtbar steht (bzw. wörtlich im JavaScript) —
// siehe inc/heimatradar/vendor/i18n.js, warum.
//
// Ein fehlender Eintrag ist kein Fehler: Dann steht der deutsche Satz da.
// Im Browser listet `ajnaFehlendeTexte()` auf, was unübersetzt angezeigt
// wurde; `node tools/build-pages.mjs` warnt, welche Sätze der Vorlagen hier
// noch fehlen. Ändert sich ein deutscher Satz, verliert er seine Übersetzung
// — dann hier den Schlüssel anpassen.
//
// Platzhalter in geschweiften Klammern müssen erhalten bleiben: `{staende}`,
// `{orte}`. Enthält ein Wert HTML, wird er als HTML eingesetzt.

export const texte = {
  // ── reg ───────────────────────────────────────────────────────────────
  "Teilnehmen": "Participate",
  "Teilnahme am Hof- und Gartenflohmarkt am 30. Mai 2026": "Participation at Hof- und Gartenflohmarkt on May 30th, 2026",
  "ACHTUNG: Stände müssen auf dem eigenen Grundstück stehen; Gehweg, Straße o.Ä. sind leider nicht gestattet.": "ATTENTION: market stalls must be on your own property. Pavement, street or the like are not permitted.",
  "Name": "Name",
  "dein Name (optional, wird nicht veröffentlicht; max. 100 Zeichen)": "your name (optional, will not be published)",
  "Straße": "Street",
  "bitte Straße und Hausnummer eingeben (Pflichtfeld)": "please enter street and house number (required)",
  "Nr.": "No. (required)",
  "Email": "Email",
  "(Pflichtfeld, wird nicht veröffentlicht) an diese Adresse senden wir Informationen zum Markt und den Link zum Bearbeiten deines Eintrags.": "(required, will not be published) we send event info and your entry's edit link to this address.",
  "Telefonnummer": "Phone",
  "(optional, wird nicht veröffentlicht)": "(optional, will not be published)",
  "Anzahl Stände": "No. of stalls",
  "Wie viele Haushalte werden an dieser Adresse teilnehmen?": "how many households will participate at this address?",
  "Angebot": "Offer",
  "(optional) was bietest du an? (max. 200 Zeichen)": "please enter what you want to sell at your stall. (200 characters max.)",
  "Kommentar": "Comment",
  "(optional, wird nicht veröffentlicht) möchtest du uns noch etwas mitteilen? (max. 200 Zeichen)": "(optional) what do you want to let us know? (200 characters max.)",
  "Ich möchte an der Veranstaltung an o.g. Adresse teilnehmen.": "I want to participate at the given address.",
  "Ich möchte kommendes Jahr eine Erinnerung erhalten wenn die Anmeldung für die Veranstaltung startet.": "I want to receive a reminder next year when the registration phase for this event starts.",
  "Ich habe die u.g. Hinweise zum Datenschutz zur Kenntnis genommen und akzeptiert.": "I have read and accepted the privacy policy mentioned below.",
  "ALLGEMEINE HINWEISE": "GENERAL NOTICE",
  "Es sind ausschließlich private Angebote erlaubt. Gewerbliche Anbieter sind von der Teilnahme ausgeschlossen.Sollten nachträglich Änderungen am Eintrag gewünscht sein, gib uns bitte kurz per Mail oder telefonisch unter 02622/902787 Bescheid.": "<p><strong>only private stalls</strong> are permitted. Commercial vendors are barred from the event.</p><p>In case you wish to make <strong>subsequent modifications to your offer</strong>, feel free to contact us by <a href=\"mailto:info@rethink-ev.de\">mail</a> oder by phone under (+49)2622/902787.</p>",
  "HINWEISE ZUM DATENSCHUTZ": "DATA PRIVACY",
  "Deine Daten werden ausschließlich für die Durchführung der Veranstaltung gespeichert und verarbeitet. Die Adresse kann online und auf Flyern und Plakaten veröffentlicht werden, um Besuchern das Auffinden des jeweiligen Verkaufsstandes zu ermöglichen. Wenn du dich für eine Erinnerung entscheidest, werden deine Daten bis zu 5 Jahre gespeichert. Andernfalls werden sie innerhalb von 7 Tagen nach der Veranstaltung von unseren Systemen gelöscht. Eine Löschung kann auch zu jedem früheren Zeitpunkt beantragt werden. Die Rechtsgrundlage der Verarbeitung ist deine Einwilligung gemäß Art. 6 Abs. 1 lit. a DSGVO, welche du jederzeit widerrufen kannst. Verantwortlich für die Datenverarbeitung ist ReThink e.V., Hauptstraße 127, 56566 Neuwied. Eine Weitergabe der Daten an Dritte zu anderen als den oben genannten Zwecken ist ausgeschlossen. Du hast das Recht auf Auskunft, Berichtigung, Löschung und Einschränkung der Verarbeitung deiner Daten sowie ein Beschwerderecht bei der zuständigen Datenschutzbehörde.": "Your data will only be stored and processed for the purpose of organizing the event. The address may be published online and on flyers and posters to help visitors locate the respective sales stand. When you chose to be reminded for upcoming events your contact data will be stored up to 5 years, otherwise it will be deleted from our systems within 7 days after the event. You may also request the deletion of your data at any time before that. The legal basis for processing is your consent in accordance with Art. 6(1)(a) GDPR, which you can withdraw at any time. The person responsible for data processing is ReThink e.V., Hauptstraße 127, 56566 Neuwied. Your data will not be shared with third parties for purposes other than those mentioned above. You have the right to access, rectify, delete, and restrict the processing of your data, as well as the right to lodge a complaint with the competent data protection authority.",
  "JETZT TEILNEHMEN": "PARTICIPATE NOW",
  "Mit dieser E-Mail-Adresse wurde bereits ein Stand angemeldet. Pro Adresse ist nur eine Anmeldung möglich. Für Änderungen oder weitere Stände kontaktiere uns bitte per Mail.": "A stall has already been registered with this email address. Only one registration per address is possible. For changes or additional stalls, please contact us by mail.",
  "Ungültige Daten. Bitte prüfe deine Eingaben und versuche es erneut.": "Invalid data. Please check your entries and try again.",
  "Anmeldungen sind derzeit nicht möglich.": "Registrations are currently not possible.",
  "Ein Fehler ist aufgetreten. Bitte versuche es später noch einmal.": "An error occurred. Please try again later.",
  "Verbindungsfehler. Bitte versuche es später noch einmal.": "Connection error. Please try again later.",
  "weiteren Stand anlegen": "register another stall",
  "Du bearbeitest deinen bestehenden Eintrag. Über „weiteren Stand anlegen“ kannst du stattdessen einen zusätzlichen Stand eintragen.": "You are editing your existing entry. Use “register another stall” to add a second one instead.",

  // ── regdone ───────────────────────────────────────────────────────────
  "Du bist registriert!": "You´ve signed up successfully!",
  "Vielen Dank für deine Teilnahme am Hof- und Gartenflohmarkt! Bitte beachte, dass dein Eintrag erst auf der Karte erscheint, wenn er von uns verifiziert wurde. Wenn du eine Mailadresse hinterlegt hast erhältst du dann eine Information.": "Thank you for participating in our Hof- und Gartenflohmarkt! Please note, that your entry will not be shown on the map until we verify it. If you entered a mail address, you will receive a notofication as soon as your entry is online.",
  "Zur Karte aller Stände": "To the map",
  "Du kannst deinen Eintrag nachträglich bearbeiten, indem du folgenden Link benutzt:": "You can edit your entry later by using this link:",
  "ACHTUNG: gib diesen Link aus Sicherheitsgründen niemals weiter!": "ATTENTION: for security reasons, never give this link to others!",

  // ── karte ─────────────────────────────────────────────────────────────
  "Karte": "Map",
  "Willkommen beim Hof- und Gartenflohmarkt": "Welcome to the yard flea market",
  "am 30.05.2026, 9-16 Uhr, in ganz Heimbach-Weis": "on May 30th 2026, 9am to 4pm, all over Heimbach-Weis",
  "{staende} Stände an {orte} Standorten — die Nummern auf der Karte entsprechen der Liste.": "{staende} stalls at {orte} locations — the numbers on the map match the list.",
  "Es sind bereits <b>{staende} Stände an {orte} Standorten</b> registriert.": "<b>{staende} stalls at {orte} locations</b> have signed up so far.",
  "Mein Standort": "My location",
  "Stände werden geladen …": "Loading stalls …",
  "Es sind noch keine Stände eingetragen. Schau später noch einmal vorbei!": "No stalls have been registered yet. Please check back later!",
  "Druckansicht / Aushang": "Print view / poster",
  "Vollbild": "Fullscreen",
  "Straße oder Angebot suchen …": "Search street or offer …",
  "In Maps öffnen": "Open in Maps",
  "↓ Zur Liste aller Stände": "↓ To the list of all stalls",
  "↑ Karte": "↑ Map",

  // ── druck ─────────────────────────────────────────────────────────────
  "Hof- und Gartenflohmarkt — Aushang": "Yard flea market — poster",
  "Diese Ansicht ist für den Druck auf A4 gedacht. Die Nummern auf der Karte entsprechen den Nummern in der Liste.": "This view is made for printing on A4. The numbers on the map match the numbers in the list.",
  "Drucken": "Print",
  "zurück zur Karte": "back to the map",
  "Karte online": "Map online",
  "Stände": "stalls",
  "Spalte: Stände": "Stalls",

  // ── login ─────────────────────────────────────────────────────────────
  "Einloggen": "Login",
  "Zum Bearbeiten anmelden": "Sign in to edit",
  "E-Mail": "Email",
  "deine@email.de": "you@email.com",
  "Passwort": "Password",
  "*******": "*******",
  "Login fehlgeschlagen.": "Login failed.",

  // ── allgemein ─────────────────────────────────────────────────────────
  "ausloggen": "log out",
  "Stand": "stall",
  "HeimatRadar by ReThink e.V. ist Open Source 💚": "<a href='https://github.com/blckwngd/HeimaRadar' target='_blank'>HeimatRadar</a> by <a href='https://www.rethink-ev.de' target='_blank'>ReThink e.V.</a> is Open Source 💚",

  // ── freigabe (Freigabe-Links aus der Admin-Mail + Antworten des Agenten) ──
  "Eintrag freigeben": "Release entry",
  "Einen Moment …": "One moment …",
  "Dieser Link ist unvollständig.": "This link is incomplete.",
  "Eintrag wird angenommen …": "Accepting the entry …",
  "Eintrag wird abgelehnt …": "Rejecting the entry …",
  "Der Aufruf ist fehlgeschlagen. Bitte später erneut versuchen.": "The request failed. Please try again later.",
  "Der HeimatRadar-Dienst läuft gerade nicht. Bitte später erneut versuchen — der Link bleibt gültig.": "The HeimatRadar service is not running right now. Please try again later — the link stays valid.",
  "Keine Rückmeldung erhalten. Prüfe auf der Karte, ob der Stand erschienen ist.": "No reply received. Check the map to see whether the stall has appeared.",
  "Ungültige Kennung.": "Invalid identifier.",
  "Der Link ist ungültig oder abgelaufen.": "This link is invalid or has expired.",
  "Dieser Eintrag existiert nicht (mehr).": "This entry does not exist (any more).",
  "Dieser Eintrag war bereits angenommen.": "This entry had already been accepted.",
  "Angenommen — der Stand erscheint in Kürze auf der Karte.": "Accepted — the stall will appear on the map shortly.",
  "Abgelehnt — der Eintrag wurde gelöscht.": "Rejected — the entry has been deleted.",
  "Diese Seite braucht eine sichere Verbindung (https).": "This page needs a secure connection (https).",

  // ── Anmeldung ohne Server-Route ──
  "Anmeldungen ohne Login sind derzeit nicht möglich.": "Registrations without login are currently not possible.",
  "Zu viele Anmeldungen von diesem Anschluss. Bitte versuche es in einer Stunde noch einmal.": "Too many registrations from this connection. Please try again in an hour.",

  // ── Gastkonten (E-Mail optional, Passwort-Mail) ──
  "(wird nicht veröffentlicht) An diese Adresse senden wir die Bestätigung und eine Mail, mit der du ein Passwort für spätere Änderungen vergibst.": "(will not be published) We send the confirmation to this address, plus an e-mail that lets you set a password for later changes.",
  "Ohne Adresse kannst du deinen Eintrag nur auf diesem Gerät bearbeiten und bekommst keine Bestätigung.": "Without an address you can only edit your entry on this device and will not receive a confirmation.",
  "Bitte gib eine E-Mail-Adresse an.": "Please enter an e-mail address.",
  "Falls die Adresse stimmt, bekommst du außerdem eine Mail, mit der du ein eigenes Passwort vergibst. Danach meldest du dich mit E-Mail und Passwort an; bis dahin gilt dieser Link.": "If the address is correct, you will also receive an e-mail that lets you set your own password. After that, sign in with e-mail and password; until then this link works.",
  "Ohne E-Mail-Adresse gibt es keinen zweiten Schlüssel: Dieser Link ist der einzige Zugang zu deinem Eintrag. Speichere ihn dir — geht er verloren, kannst du den Eintrag nur noch über die Organisator:innen ändern.": "Without an e-mail address there is no second key: this link is the only way to your entry. Save it — if it is lost, only the organisers can change the entry for you.",
}
