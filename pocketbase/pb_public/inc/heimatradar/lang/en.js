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
  "Es sind ausschließlich private Angebote erlaubt. Gewerbliche Anbieter sind von der Teilnahme ausgeschlossen.": "<p><strong>Only private stalls</strong> are permitted. Commercial vendors are barred from the event.</p>",
  "Änderungen kannst du selbst vornehmen — unter Konto siehst du deine Stände und kannst sie bearbeiten oder zurückziehen.": "<p><strong>You can make changes yourself</strong> — under <a href=\"konto.html\">Account</a> you can see your stalls and edit or withdraw them.</p>",
  "Wenn etwas nicht klappt, erreichst du uns per Mail oder telefonisch unter {telefon}.": "<p>If something does not work out, reach us by <a href=\"mailto:{mail}\">mail</a> or by phone at {telefon}.</p>",
  "HINWEISE ZUM DATENSCHUTZ": "DATA PRIVACY",
  "JETZT TEILNEHMEN": "PARTICIPATE NOW",
  "Mit dieser E-Mail-Adresse wurde bereits ein Stand angemeldet. Pro Adresse ist nur eine Anmeldung möglich. Für Änderungen oder weitere Stände kontaktiere uns bitte per Mail.": "A stall has already been registered with this email address. Only one registration per address is possible. For changes or additional stalls, please contact us by mail.",
  "Ungültige Daten. Bitte prüfe deine Eingaben und versuche es erneut.": "Invalid data. Please check your entries and try again.",
  "Anmeldungen sind derzeit nicht möglich.": "Registrations are currently not possible.",
  "Ein Fehler ist aufgetreten. Bitte versuche es später noch einmal.": "An error occurred. Please try again later.",
  "Verbindungsfehler. Bitte versuche es später noch einmal.": "Connection error. Please try again later.",

  // ── regdone ───────────────────────────────────────────────────────────
  "Du bist registriert!": "You´ve signed up successfully!",
  "Vielen Dank für deine Teilnahme am Hof- und Gartenflohmarkt! Bitte beachte, dass dein Eintrag erst auf der Karte erscheint, wenn er von uns verifiziert wurde. Wenn du eine Mailadresse hinterlegt hast erhältst du dann eine Information.": "Thank you for participating in our Hof- und Gartenflohmarkt! Please note, that your entry will not be shown on the map until we verify it. If you entered a mail address, you will receive a notofication as soon as your entry is online.",
  "Zur Karte aller Stände": "To the map",
  "Du kannst deinen Eintrag nachträglich bearbeiten, indem du folgenden Link benutzt:": "You can edit your entry later by using this link:",
  "ACHTUNG: gib diesen Link aus Sicherheitsgründen niemals weiter!": "ATTENTION: for security reasons, never give this link to others!",

  // ── karte ─────────────────────────────────────────────────────────────
  "Karte": "Map",
  "Willkommen beim Hof- und Gartenflohmarkt": "Welcome to the yard flea market",
  // Platzhalter bleiben stehen — i18n.js füllt sie aus config.json. Der
  // Schlüssel ändert sich damit NICHT, wenn der Termin wechselt.
  "am {datum}, {zeit}, in {gebiet}": "on {datum}, {zeit}, in {gebiet}",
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
  "HeimatRadar by ReThink e.V. ist Open Source 💚": "<a href='https://github.com/blckwngd/HeimatRadar' target='_blank'>HeimatRadar</a> by <a href='https://www.rethink-ev.de' target='_blank'>ReThink e.V.</a> is Open Source 💚",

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

  // ── Konto, eigene Stände, Meldungen ──
  "Stand anmelden": "Register a stall",
  "Konto": "Account",
  "Mein Konto": "My account",
  "STAND ANMELDEN": "REGISTER STALL",
  "ÄNDERUNGEN SPEICHERN": "SAVE CHANGES",
  "Teilnahme zurückziehen": "Withdraw participation",
  "Du bearbeitest einen bestehenden Stand. Unten kannst du ihn auch zurückziehen; weitere Stände legst du über „Stand anmelden“ an.": "You are editing an existing stall. Below you can also withdraw it; add further stalls via “Register a stall”.",
  "Du legst einen weiteren Stand an. Deine bestehenden Stände findest du unter „Konto“.": "You are adding another stall. Your existing stalls are listed under “Account”.",
  "Diesen Stand gibt es nicht (mehr) oder er gehört dir nicht.": "This stall does not exist (any more) or is not yours.",
  "Diesen Stand wirklich löschen? Das lässt sich nicht rückgängig machen.": "Really delete this stall? This cannot be undone.",
  "Dein weiterer Stand ist eingetragen.": "Your additional stall has been registered.",
  "Er erscheint auf der Karte, sobald wir ihn freigegeben haben. Alle deine Stände findest du unter „Konto“.": "It will appear on the map once we have released it. All your stalls are listed under “Account”.",
  "Änderungen gespeichert.": "Changes saved.",
  "Dein Stand ist aktualisiert. Alle deine Stände findest du unter „Konto“.": "Your stall has been updated. All your stalls are listed under “Account”.",
  "Zu meinen Ständen": "To my stalls",
  "Der Stand wurde gelöscht.": "The stall has been deleted.",
  "Kennung": "Handle",
  "keine E-Mail-Adresse hinterlegt": "no e-mail address on file",
  "Gastkonto: Du hast noch kein eigenes Passwort. Solange gilt dein Bearbeiten-Link. Mit E-Mail-Adresse kannst du dir eine Mail schicken lassen, um ein Passwort zu vergeben; danach meldest du dich mit E-Mail und Passwort an.": "Guest account: you do not have a password of your own yet; until then your edit link applies. With an e-mail address you can request a mail to set a password; after that, sign in with e-mail and password.",
  "Passwort-Mail anfordern": "Request password e-mail",
  "Falls die Adresse stimmt, kommt in Kürze eine Mail.": "If the address is correct, an e-mail will arrive shortly.",
  "Meine Stände": "My stalls",
  "Du hast noch keinen Stand eingetragen.": "You have not registered a stall yet.",
  "Status": "Status",
  "freigegeben": "released",
  "wartet auf Freigabe": "awaiting release",
  "bearbeiten": "edit",
  "Mein Stand": "My stall",
  "Weiteren Stand anmelden": "Register another stall",
  "Konto löschen": "Delete account",
  "Damit werden auch alle von dir eingetragenen Stände gelöscht. Das lässt sich nicht rückgängig machen.": "This also deletes all stalls you have registered. This cannot be undone.",
  "Konto und alle Stände löschen": "Delete account and all stalls",
  "Konto und alle Stände wirklich löschen? Das lässt sich nicht rückgängig machen.": "Really delete the account and all stalls? This cannot be undone.",
  "Deine Daten werden ausschließlich für die Durchführung der Veranstaltung gespeichert und verarbeitet. Die Adresse des Stands wird nach der Freigabe auf der Karte, im Aushang und ggf. auf Flyern und Plakaten veröffentlicht, damit Besucher:innen den Stand finden; für die Anzeige auf der Karte wird die Adresse einmalig an den Geocoding-Dienst von Google übermittelt. Name, E-Mail-Adresse, Telefonnummer und Kommentar werden nicht veröffentlicht. Für deinen Eintrag entsteht ein Konto auf unserem Server; mit E-Mail-Adresse erhältst du daraus eine Mail zur Vergabe eines Passworts. Wenn du dich für eine Erinnerung entscheidest, bewahren wir deine Kontaktdaten bis zu 5 Jahre auf, andernfalls löschen wir sie innerhalb von 7 Tagen nach der Veranstaltung. Du kannst deine Stände und dein Konto jederzeit selbst löschen (Seite „Konto“) oder die Löschung bei uns beantragen. Rechtsgrundlage ist deine Einwilligung nach Art. 6 Abs. 1 lit. a DSGVO, die du jederzeit widerrufen kannst. Verantwortlich ist ReThink e.V., Hauptstraße 127, 56566 Neuwied. Eine Weitergabe an Dritte zu anderen Zwecken findet nicht statt. Du hast das Recht auf Auskunft, Berichtigung, Löschung und Einschränkung der Verarbeitung deiner Daten sowie ein Beschwerderecht bei der zuständigen Datenschutzbehörde.": "Your data is stored and processed solely for running the event. After release, the stall address is published on the map, on the poster and possibly on flyers so that visitors can find the stall; to place it on the map, the address is sent once to Google’s geocoding service. Name, e-mail address, phone number and comment are not published. Your entry creates an account on our server; with an e-mail address you receive a mail from it to set a password. If you opt for a reminder, we keep your contact data for up to 5 years, otherwise we delete it within 7 days after the event. You can delete your stalls and your account yourself at any time (“Account” page) or ask us to do so. The legal basis is your consent under Art. 6(1)(a) GDPR, which you can withdraw at any time. The controller is ReThink e.V., Hauptstraße 127, 56566 Neuwied. Data is not passed on to third parties for other purposes. You have the right to access, rectify, delete and restrict the processing of your data, and the right to lodge a complaint with the competent data protection authority.",

  // ── Orga-Sicht (orga.html) ───────────────────────────────────────────
  "Anmeldungen": "Registrations",
  "Diese Seite ist für die Organisation. Dein Konto gehört nicht zur Orga-Gruppe.": "This page is for the organisers. Your account is not in the organiser group.",
  "zur Karte": "to the map",
  "offen": "pending",
  "Adresse prüfen": "check address",
  "Ausgewählte freigeben": "Approve selected",
  "Adressen für Rundmail": "Addresses for a group mail",
  "Es liegen noch keine Anmeldungen vor.": "There are no registrations yet.",
  "Name, E-Mail und Telefon stehen nicht hier: ein Standard-Ajna gibt fremde Kontaktdaten nicht an die Website heraus. Sie stehen in der Benachrichtigungsmail zur jeweiligen Anmeldung.": "Name, e-mail and phone are not shown here: a standard Ajna does not hand other people’s contact details to the website. They are in the notification mail for each registration.",
  "Anmeldung geöffnet?": "Registration open?",
  "Damit lässt sich die Anmeldung schließen und für Nachzügler wieder öffnen.": "Use this to close registration, and to open it again for latecomers.",
  "Anmeldungen werden angenommen": "Registrations are being accepted",
  "Anmeldung geschlossen": "Registration closed",
  "auswählen": "select",
  "freigeben": "approve",
  "ablehnen": "reject",
  "wird gelöscht …": "being deleted …",
  "keine Rückmeldung vom Geocoder": "no answer from the geocoder",
  "„{wo}\" ablehnen? Der Eintrag wird gelöscht.": "Reject “{wo}”? The entry will be deleted.",
  "Freigegeben — die Stände erscheinen in Kürze auf der Karte.": "Approved — the stalls will appear on the map shortly.",
  "Abgelehnt — der Eintrag wird gelöscht.": "Rejected — the entry is being deleted.",
  "Nicht alle Freigaben haben geklappt. Bitte die Liste neu laden.": "Not all approvals went through. Please reload the list.",
  "Die Anmeldungen ließen sich nicht laden.": "The registrations could not be loaded.",
  "Ablehnen hat nicht geklappt.": "Rejecting did not work.",
  "Der Agent läuft gerade nicht — bitte später erneut.": "The agent is not running right now — please try again later.",
  "Die Adressliste geht per Mail an die Organisations-Adresse.": "The address list is on its way by mail to the organisers’ address.",
  "Das hat nicht geklappt.": "That did not work.",
  "Der Agent läuft gerade nicht — die Einstellung wurde nicht geändert.": "The agent is not running right now — the setting was not changed.",
  "Anmeldung geöffnet.": "Registration opened.",
  "Anmeldung geschlossen.": "Registration closed.",

  // ── Bereinigen nach der Veranstaltung ────────────────────────────────
  "Nach der Veranstaltung bereinigen": "Clean up after the event",
  "Löscht die Stände und die personenbezogenen Daten der Teilnehmer — so, wie es der Datenschutzhinweis bei der Anmeldung zusagt: wer eine Erinnerung für das nächste Jahr wünscht, behält Name und E-Mail, alles Übrige wird entfernt.": "Deletes the stalls and the participants’ personal data — exactly as the privacy notice on the registration form promises: whoever asked for a reminder next year keeps name and e-mail, everything else is removed.",
  "Erst wird nur gezählt. Gelöscht wird nichts, bevor du die Zahlen gesehen und bestätigt hast.": "First it only counts. Nothing is deleted before you have seen the figures and confirmed them.",
  "Prüfen, was gelöscht würde": "Check what would be deleted",
  "Stände werden gelöscht": "Stalls to be deleted",
  "Konten werden ganz gelöscht": "Accounts to be deleted entirely",
  "Konten werden geleert (bleiben bestehen)": "Accounts to be emptied (kept)",
  "Konten behalten Name und E-Mail (Erinnerung gewünscht)": "Accounts keeping name and e-mail (reminder requested)",
  "Jetzt endgültig bereinigen": "Clean up now, for good",
  "Endgültig bereinigen? Stände und personenbezogene Daten werden gelöscht. Das lässt sich nicht rückgängig machen.": "Clean up for good? Stalls and personal data will be deleted. This cannot be undone.",
  "Keine Antwort vom Agenten erhalten.": "No answer from the agent.",
  "Der Agent läuft gerade nicht — es wurde nichts gelöscht.": "The agent is not running right now — nothing was deleted.",
  "Bereinigung läuft. Die Liste aktualisiert sich von selbst.": "Cleaning up. The list will refresh by itself.",

  // ── Marker verschieben / fremde Stände ───────────────────────────────
  "Dieser Stand gehört jemand anderem — du bearbeitest ihn als Mitglied der Organisation.": "This stall belongs to someone else — you are editing it as a member of the organiser group.",
  "Marker von „{wo}\" hierher verschieben?": "Move the marker for “{wo}” here?",
  "Das Verschieben hat nicht geklappt.": "Moving did not work.",

  // ── Wer hat eingetragen (nur für die Orga-Gruppe) ────────────────────
  "Eingetragen von": "Registered by",
  "Angemeldet von": "Registered by",
  "Telefon": "Phone",
  "ohne Namen": "no name given",
  "Kontaktdaten sieht nur, wer in der Orga-Gruppe ist — sie gehören den Teilnehmern, nicht der Website. Bitte nur für Rückfragen zur Veranstaltung nutzen.": "Contact details are visible to the organiser group only — they belong to the participants, not to the website. Please use them for questions about the event only.",
}
