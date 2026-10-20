# Konfiguration und Anpassung

Drei Orte, drei Arten von Einstellungen:

| Ort | was | wer ändert es |
|---|---|---|
| `pocketbase/pb_hooks/config.js` | Veranstaltung, Kartenmitte, Sprachen, Darstellung | Betreiber:in; danach `npm run build` in `agents/` (der Installer und `heimatradar setup` tun das selbst) |
| `agents/.env` | Zugangsdaten des Agenten: Instanz, Superuser, Google, SMTP, Admin-Token | `npm run setup` bzw. der Installer |
| Ajna-Instanz, Collection `settings` | Regeln, die der **Server** durchsetzt: Anmeldung ohne Login, E-Mail-Pflicht, Zugang zum Ajna-Client | Verwaltung → Collections → settings |

## config.js

Vorlage ist `config.example.js`; jeder Schlüssel ist dort erklärt. Die
wichtigsten:

| Schlüssel | Bedeutung |
|---|---|
| `event_plz`, `event_ort`, `event_land` | Ort der Veranstaltung — Teilnehmende geben nur Straße und Hausnummer an |
| `initial_coords`, `initial_zoom` | Startausschnitt der Karte (die Karte passt sich an die Stände an, sobald welche da sind) |
| `languages`, `initial_page` | angebotene Sprachen; Startseite (`karte` oder `registrierung`) |
| `requireEntryValidation` | müssen Einträge erst freigegeben werden? (`true` — sonst sind sie sofort öffentlich) |
| `enable_entry_edit` | dürfen Teilnehmende ihre Stände nach Login bearbeiten? |
| `enable_clustering`, `cluster_radius`, `cluster_max_zoom` | Pins bei dichter Lage gruppieren |
| `pocketbase_uri` | nur, wenn die Website getrennt gehostet wird: Adresse der Instanz |

> Nach Änderungen an `config.js`: `npm run build` im Ordner `agents/`
> (erzeugt `config.json` und die Seiten neu). Läuft PocketBase mit den
> Hooks aus diesem Repo, außerdem PocketBase neu starten.

## Instanz-Einstellungen (Ajna `settings`)

Diese Regeln setzt der **Server** durch, deshalb stehen sie bei der Instanz
und nicht in `config.js`. Das Anmeldeformular liest die öffentlichen davon
beim Aufruf (Ajna: [betrieb.md](https://github.com/blckwngd/Ajna/blob/main/docs/betrieb.md)).

| Schlüssel | Vorgabe | Wirkung |
|---|---|---|
| `signup.guests` | `true` | Stände dürfen ohne Login angemeldet werden (Gastkonten) |
| `signup.require_email` | `true` | E-Mail-Adresse ist Pflicht; bei `false` optional — ohne Adresse ist ein Eintrag nur auf dem Gerät der Anmeldung bearbeitbar |
| `client.access` | `everyone` (Installer: `superusers`) | wer Ajnas Web-Client öffnen darf: `everyone`, `authenticated`, `superusers`, `group:<Name>` |
| `heimatradar.orga_gruppe` | — | Kennung der Orga-Gruppe. **Setzt der Agent** aus `ORGA_GRUPPE`; nicht von Hand pflegen (siehe „Orga-Sicht" unten) |

Die beiden `signup.*`-Datensätze müssen `public` angehakt haben, sonst sieht
das Formular den Wert nicht. Die Migration legt sie so an.

Details zu Gastkonten — was ein Gast darf, wann er zum vollen Konto wird, wann
er aufgeräumt wird: Ajna, [gastkonten.md](https://github.com/blckwngd/Ajna/blob/main/docs/gastkonten.md).

## Mailversand — zwei Absender

- **PocketBase** verschickt die Konten-Mails (Passwort vergeben, Adresse
  bestätigen). SMTP dafür: Verwaltung → *Settings → Mail settings*, dazu
  `meta.appURL` unter *Application*.
- **Der Agent** verschickt die Anwendungsmails (Benachrichtigung an die
  Verwaltung, Bestätigung an Teilnehmende). SMTP dafür: `agents/.env`
  (`SMTP_*`).

Der Installer trägt dieselben Zugangsdaten an beiden Stellen ein. Ohne SMTP
schreibt der Agent Mails ins Protokoll („DRY-RUN“) — die Freigabe-Links stehen
dann dort.

## Google-Maps-Schlüssel

Der Agent rechnet Adressen mit der Google Geocoding API in Koordinaten um.
Schlüssel: [console.cloud.google.com](https://console.cloud.google.com/) →
APIs → „Geocoding API“ aktivieren → Anmeldedaten → API-Schlüssel; am besten
auf diese eine API einschränken. Ohne Schlüssel bleiben Stände ohne Pin; der
Agent holt fehlende Koordinaten nach, sobald ein Schlüssel da ist.

## Texte und Übersetzungen

- **Deutsche Texte umformulieren** (Datum im Titel, eigener Datenschutzhinweis
  …): `pocketbase/pb_public/inc/heimatradar/lang/de.js` anlegen — Original-Satz
  → neuer Satz, Vorlage ist `lang/de.example.js`. Das HTML bleibt unberührt.
- **Übersetzungen:** `lang/en.js` — der deutsche Satz ist der Schlüssel. Ein
  fehlender Eintrag ist kein Fehler (dann steht dort Deutsch); `npm run build`
  warnt, was fehlt.
- **Mail-Texte:** im Agenten, `agents/heimatradar-bridge.mjs`.
- Danach `npm run build` in `agents/` (oder den Agenten neu starten — er baut
  beim Start).

## Orga-Sicht: Anmeldungen durchsehen und freigeben

Die Seite `orga.html` zeigt alle Anmeldungen mit Status — offen, freigegeben,
Adresse prüfen —, erlaubt Einzel- und Sammelfreigabe, Ablehnen, eine
Adressliste für die Rundmail und das Öffnen und Schließen der Anmeldung. Sie
ist **mobil gebaut**: Freigaben passieren zwischendurch.

### Einrichten (drei Schritte)

1. **Gruppe anlegen.** Verwaltung → Collections → `groups` → neuer Datensatz,
   `name` z. B. `Organisation`, unter `members` die Konten der Organisatoren.
2. **`ORGA_GRUPPE` setzen** in `agents/.env` (oder über `npm run setup`) — auf
   genau diesen Namen.
3. **Agent neu starten.** Er sucht die Gruppe, trägt ihr auf jedem Stand das
   Recht `view` + `edit` ein (auch rückwirkend für den Bestand) und
   veröffentlicht die Gruppenkennung als Einstellung
   `heimatradar.orga_gruppe`.

Der Gruppenname steht **nur** in der `.env`. Die Website erfährt die Kennung
über die Instanz-Einstellung — stünde der Name zusätzlich in `config.js`,
könnten die beiden auseinanderlaufen, und der Fehler wäre still: Organisatoren
sähen eine leere Seite, während der Agent Rechte an eine Gruppe verteilt, in
der niemand ist.

### Was die Orga-Sicht bewusst NICHT kann

**Keine Kontaktdaten.** Ein Standard-Ajna gibt fremde Namen, Mailadressen und
Telefonnummern nicht an die Website heraus (`users.viewRule` ist
`id = @request.auth.id`), und das soll so bleiben. Sie stehen in der
Benachrichtigungsmail zur jeweiligen Anmeldung.

**Kein Veröffentlichen und kein Löschen.** Die Gruppe hat `view` + `edit` —
nicht `owner`. Gemessen an Ajnas Regeln:

| Was | braucht |
|---|---|
| einen nicht freigegebenen Stand sehen | `view` |
| ein Flag im `state` setzen | `edit` |
| eine Freigabe (everyone-ACE) anlegen | `owner` |
| einen Stand löschen | Besitz |

„Freigeben" heißt für die Seite deshalb: `state.verifiziert = true` setzen.
Die **Wirkung** — everyone-ACE, Bestätigungsmail, Löschen beim Ablehnen —
macht weiterhin der Agent. Damit bleibt alles Nebenwirkende an einer Stelle,
und ein Helferkonto kann keine fremden Rechte verteilen.

### Adresse prüfen

Der Agent markiert einen Stand als `state.adresse_unklar`, wenn Google die
Adresse nur ungefähr getroffen hat (`partial_match`) oder wenn sie weiter als
`ADR_MAX_KM` (Vorgabe 15 km) vom **Median der übrigen Stände** entfernt liegt.
Der Median kalibriert sich selbst — es müssen keine Koordinaten konfiguriert
werden —, und unter fünf Ständen mit Koordinaten wird nicht geprüft, statt zu
raten.

Markiert heißt **nicht abgewiesen**: ein Tippfehler ist kein Grund, jemanden
auszuschließen. Der Fall steht in der Liste oben, mit der Adresse, die Google
verstanden hat, und ein Mensch entscheidet.

### Bereinigen nach der Veranstaltung

Der Knopf setzt um, was der Datenschutzhinweis bei der Anmeldung **zusagt** —
und was bis Oktober 2026 nichts ausgeführt hat:

> „Wenn du dich für eine Erinnerung entscheidest, bewahren wir deine
> Kontaktdaten bis zu 5 Jahre auf, andernfalls löschen wir sie innerhalb von
> 7 Tagen nach der Veranstaltung."

| | |
|---|---|
| Stände | werden gelöscht — die Veranstaltung ist vorbei |
| ohne Erinnerungswunsch | Wegwerf-Konto ganz weg; sonst Telefon, Name und Kommentar entfernt |
| mit Erinnerungswunsch | **Name und E-Mail bleiben** (dafür ist die Erinnerung da), Telefon und Kommentar gehen |

Die E-Mail-Adresse bleibt auch bei einem geleerten Konto stehen: sie ist die
Login-Kennung, ohne sie käme niemand mehr an sein eigenes Konto. Ein Konto wird
nur dann ganz gelöscht, wenn es ein Wegwerf-Konto ist (`users.guest` oder
`angelegt_von_hr`) **und** keine weiteren Objekte beliebigen Typs besitzt —
sonst verlöre jemand, der dieselbe Ajna-Instanz für etwas anderes nutzt, sein
Konto.

**Zwei Schritte, und der erste löscht nichts.** Ein zerstörender Knopf mit
bloßem „Sind Sie sicher?" ist keine Zusicherung: niemand weiß vorher, was
„alles" bedeutet. Der Probelauf zählt und nennt die Zahlen, und er gibt eine
Marke zurück; ohne diese Marke führt der zweite Schritt nicht aus. Sie gilt
einmal und zehn Minuten — ein versehentlich wiederholtes Kommando kann damit
nichts anrichten.

Über das Antwort-Topic gehen **ausschließlich Zahlen**: es ist für jedes
angemeldete Konto mitlesbar.

Geprüft mit 17 Fällen an einer Kopie, darunter die drei, auf die es ankommt —
der Probelauf löscht nichts, eine falsche Marke löscht nichts, und die Marke
gilt nur einmal.

### Rundmail

Der Knopf „Adressen für Rundmail" lässt den Agenten die Adressen aller
freigegebenen Stände sammeln und **an die Organisations-Adresse mailen**
(`ADMIN_EMAIL`) — als eine Zeile zum Kopieren ins **BCC**. Nicht an die
Teilnehmer: so verschickt niemand versehentlich etwas, und die Adressen gehen
nicht über den Rückkanal der Website, der für jedes angemeldete Konto mitlesbar
ist.

## Daten ansehen und ändern

Alles liegt in der Verwaltung unter `…/_/`: Stände in `objects` (Typ
`hofflohmarkt-stand`, Adresse und Angebot in `state`), Konten in `users`,
Freigaben als Rechte in `object_permissions`. Wer Ajnas Datenmodell verstehen
will: [world-objects.md](https://github.com/blckwngd/Ajna/blob/main/docs/world-objects.md)
und [permissions.md](https://github.com/blckwngd/Ajna/blob/main/docs/permissions.md).
