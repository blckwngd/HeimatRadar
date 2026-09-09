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

## Daten ansehen und ändern

Alles liegt in der Verwaltung unter `…/_/`: Stände in `objects` (Typ
`hofflohmarkt-stand`, Adresse und Angebot in `state`), Konten in `users`,
Freigaben als Rechte in `object_permissions`. Wer Ajnas Datenmodell verstehen
will: [world-objects.md](https://github.com/blckwngd/Ajna/blob/main/docs/world-objects.md)
und [permissions.md](https://github.com/blckwngd/Ajna/blob/main/docs/permissions.md).
