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
| `languages`, `initial_page` | angebotene Sprachen (mitgeliefert: `de`, `en`, `tr`, `pl`, `uk`; Türkisch, Polnisch und Ukrainisch sind maschinell übersetzt und noch nicht gegengelesen); Startseite (`karte` oder `registrierung`) |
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
3. **Agent neu starten.** Er sucht die Gruppe, trägt ihr auf jedem Stand
   `view` + `edit` und die Interaktion `contact` ein (auch rückwirkend für den
   Bestand; eine bestehende Berechtigung wird ergänzt, nicht ersetzt) und
   veröffentlicht die Gruppenkennung als Einstellung
   `heimatradar.orga_gruppe`.

Der Gruppenname steht **nur** in der `.env`. Die Website erfährt die Kennung
über die Instanz-Einstellung — stünde der Name zusätzlich in `config.js`,
könnten die beiden auseinanderlaufen, und der Fehler wäre still: Organisatoren
sähen eine leere Seite, während der Agent Rechte an eine Gruppe verteilt, in
der niemand ist.

### Wer hat den Stand eingetragen?

Die Spalte „Eingetragen von" zeigt Name, Mailadresse, Telefonnummer und den
Kommentar aus der Anmeldung. Das geht **nicht** über die `users`-Collection —
dort gilt weiterhin `id = @request.auth.id`, niemand sieht ein fremdes Konto.
Ajna hat dafür einen eigenen, engen Zugang:

```
GET /api/objects/{id}/owner?app=heimatradar
```

Freigeschaltet ist er für den Besitzer selbst und für jeden, dem eine
Berechtigung die Interaktion `contact` zuspricht — das trägt der Agent der
Orga-Gruppe ein. **Nur benannte Subjekte zählen:** eine Berechtigung für
`everyone` oder `authenticated` gibt keine Kontaktdaten frei, auch wenn
`contact` darin steht. Sonst würde ein Haken an der falschen Stelle die
Adressen aller Teilnehmer öffentlich machen.

`?app=heimatradar` liefert zusätzlich nur den HeimatRadar-Abschnitt aus
`app_data`, nicht das ganze Feld — dort stehen die Daten aller Anwendungen
über diesen Menschen.

Die Namen werden **nach** der Tabelle nachgeladen, höchstens vier Abrufe
gleichzeitig. Die Liste steht also sofort, die Spalte füllt sich tröpfchenweise.
Wer nicht in der Gruppe ist, bekommt 403 und sieht einen Strich — die Seite
funktioniert weiter.

### Superuser-Logins für Verwalter? Nicht nötig

Naheliegend, aber die schlechtere Lösung: Ein Superuser-Konto umgeht **jede**
Regel, kann Collections umbauen und Daten jeder Art löschen, und es ist im
Protokoll nicht von der Wartung zu unterscheiden. Ein versehentlicher Klick ist
dort nicht mehr einzufangen. Die Orga-Gruppe reicht für alles, was die
Verwaltung braucht: durchsehen, freigeben, ablehnen, bearbeiten, Marker
verschieben, Kontaktdaten sehen. Für den Blick in die Rohdaten bleibt ein
Superuser-Login für **eine** Person sinnvoll (siehe „Daten ansehen und
ändern"), nicht für jeden Helfer.

### Was die Orga-Sicht bewusst NICHT kann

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

### Stände verfallen von selbst

Der Agent trägt in jeden Stand ein `state.expires_at` ein, und Ajnas Cron
`object_expiry` löscht ihn, sobald der Zeitpunkt vorbei ist. Gerechnet wird aus
`event_datum` + `event_aufraeumen_tage` (Vorgabe 7) auf das **Ende** des
letzten Tages — der Datenschutzhinweis sagt „innerhalb von 7 Tagen", nicht „am
siebten Tag um null Uhr".

Der Termin steht dabei **nur** in `pb_hooks/config.js` — derselben Datei, aus
der die Website ihn nimmt. Nicht in `agents/.env`: sonst zeigte die Karte bei
einem Tippfehler ein anderes Datum als das, nach dem aufgeräumt wird.

**Ein bereits abgelaufenes Datum wird nicht geschrieben.** Das ist am
20.10.2026 teuer gelernt worden: in der Testumgebung stand noch
`event_datum: 30.05.2026`, der Agent trug die längst verstrichene Frist in alle
Stände ein, und der nächste Cron-Lauf löschte den ganzen Bestand — völlig
regelkonform und trotzdem das Gegenteil von gewollt. Ein Stand, der jetzt
angelegt wird, kann nicht schon verfallen sein; ist der Termin vorbei, ist
nicht der Stand alt, sondern die Konfiguration. Der Agent warnt dann und
schreibt nichts.

Der Agent prüft beim Start ausserdem **zwei** Dinge, die beide nötig sind:

| | |
|---|---|
| `objects.expiry` steht auf `true` | Migration `1792510000_object_expiry_an.js` setzt das für den Eigenbetrieb |
| der Cron `object_expiry` ist geladen | kommt mit Ajnas Hooks; fehlt er, ist die Kopie zu alt → `npm run sync-ajna` |

Die zweite Prüfung fehlte zuerst, und genau sie wäre nötig gewesen: der
Schalter stand auf `true`, die Daten waren geschrieben, und `/api/crons` kannte
den Job nicht — die Hook-Kopie war einen Commit zurück. Eine Prüfung, die nur
den Schalter ansieht, hätte dazu geschwiegen.

### Marker verschieben (Organisation)

Hat der Geocoder eine Adresse falsch getroffen, zieht ein Mitglied der
Orga-Gruppe die Nadel auf der Karte an die richtige Stelle. **Vor dem Speichern
kommt eine Rückfrage** mit den neuen Koordinaten — auf einem Touchscreen ist
ein Ziehen schnell versehentlich passiert, und bei „Abbrechen" springt die Nadel
an ihren alten Platz zurück.

Dabei verschwindet der Hinweis „Adresse prüfen" aus der Orga-Liste und
`state.position_manuell` wird gesetzt: ein Mensch hat entschieden. Der Stand
wird vor dem Schreiben **frisch geholt** — `updateObject` ersetzt das ganze
`state`-Feld, und eine Kopie vom Seitenaufbau würde die Geocoder-Rückmeldung
des Agenten verlieren.

### Fremde Stände bearbeiten

Jede Zeile der Orga-Liste hat einen Bearbeiten-Knopf; er öffnet
`registrierung.html?stand=…` mit dem fremden Stand. Die Seite sagt dazu, dass
er jemand anderem gehört, und ersetzt die **Personenfelder** durch den Block
„Angemeldet von" — Name, Mail, Telefon und Kommentar zum Lesen, mit Mail- und
Telefonverweis. Sie gehören zum Konto des Teilnehmers, und schreiben darf das
nur er selbst (`users.updateRule`); als Eingabefelder wären sie ein
Versprechen, das beim Speichern bricht. Geändert werden also nur Adresse,
Angebot und Anzahl.

„Teilnahme zurückziehen" fehlt bei einem fremden Stand: Löschen verlangt das
Recht `owner` oder Besitz, die Orga-Gruppe hat `view` + `edit` — gemessen, ein
Mitglied bekommt 404. Die Organisation lehnt stattdessen in der
Anmeldungsliste ab; das übernimmt der Agent, mit Mail an den Teilnehmer.

Zwei Fallen stecken darin, beide behoben:

* Ausgeblendete Felder dürfen nicht `required` bleiben. Der Browser kann ein
  unsichtbares Feld nicht anmahnen und verweigert stattdessen das Absenden
  („not focusable") — ohne eine Meldung, die jemandem weiterhilft. Die Seite
  nimmt das Pflichtmerkmal mit dem Ausblenden weg.
* Beim Speichern wird der Stand **frisch geholt** und das `state`-Feld darauf
  gemischt. `updateObject` ersetzt `state` vollständig; eine Kopie vom
  Seitenaufbau hätte `verifiziert`, `source`, `icon`, `geo_adresse` und das
  Verfallsdatum stillschweigend gelöscht — der Stand wäre von der Karte
  verschwunden. Ebenso schreibt die Seite bei einem fremden Stand **nichts**
  in das eigene Konto.

Erlaubt wird das nicht von der Seite, sondern von Ajnas Rechten: `edit` auf dem
Objekt, das der Agent der Gruppe einträgt. Wer nicht in der Gruppe ist, bekommt
vom Server 404 — unabhängig davon, was die Seite anzeigt.

> **Für Instanzen, die vor dem 20. Oktober 2026 eingerichtet wurden:** Dieser
> Weg war durch einen Fehler in Ajnas `objects.updateRule` blockiert (404 trotz
> korrekter Rechte — ein `=`, wo `?=` stehen muss). Behoben durch die Ajna-
> Migration `1792600000_update_rule_any_match.js`, die auch hier unter
> `pocketbase/pb_migrations/` liegt; sie läuft beim nächsten Start von selbst.
> Erkennen lässt sich der alte Stand daran, dass das Freigeben **eigener**
> Stände klappt und das Freigeben fremder nicht.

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
