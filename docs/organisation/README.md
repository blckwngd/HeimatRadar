# Für Organisator:innen

Du veranstaltest einen Hof- und Gartenflohmarkt? Dann ist das deine Anleitung. Du
brauchst nur einen Browser. Um Server und Technik kümmert sich der Betreiber.

> **Noch kein Flohmarkt angelegt?** Schreib uns Ort, Termin und ungefähre Zahl der
> Stände an [info@rethink-ev.de](mailto:info@rethink-ev.de). Wir klären die
> Bedingungen persönlich und richten ihn ein. Betreibst du selbst einen Server,
> steht das Anlegen unter [Flohmärkte verwalten](../betrieb/flohmaerkte-verwalten.md).

## Der Ablauf im Überblick

| Wann | Was zu tun ist |
|---|---|
| **Zum Start** | Zugang aus der Mail einrichten, Termin und Kontakt prüfen, [Mails ansehen](#mails-anpassen) |
| | Einen Teststand anmelden, freigeben und wieder löschen |
| | Bei der Gemeinde nachfragen, ob sie etwas braucht oder vorgibt |
| **Während der Anmeldung** | Werben: Link und QR-Code in Ortsblatt, Gruppen und Aushänge |
| | [Anmeldungen prüfen](#anmeldungen-bearbeiten), am besten alle paar Tage |
| **In der Woche davor** | [Anmeldung schließen](#anmeldungen-bearbeiten), *Bald geht es los* [verschicken](#mails-verschicken) |
| | [Aushang drucken](#der-aushang) und verteilen |
| **Am Tag selbst** | Karte nutzen. Änderungen an Ständen erscheinen sofort |
| **Danach** | Nichts. Nach sieben Tagen [wird gelöscht](#nach-dem-flohmarkt) |

## Die Seiten deines Flohmarkts

Dein Flohmarkt hat eine eigene Adresse, zum Beispiel
`https://flohmarkt.example.org/musterdorf/`.

| Seite | für wen |
|---|---|
| `karte.html` | alle: Karte und Liste der Stände |
| `registrierung.html` | Teilnehmende: Stand anmelden |
| `druck.html` | alle: Aushang für A4 |
| `orga.html` | dein Team: Anmeldungen, Mails, Einstellungen |

Zum Team gehört, wessen E-Mail-Adresse beim Anlegen oder in den Einstellungen
eingetragen wurde.

## Anmeldungen bearbeiten

<p align="center"><img src="../screenshots/anmeldungen.png" alt="Liste der Anmeldungen, drei Stände ausgewählt" width="720"></p>

Zu jeder neuen Anmeldung bekommt die Organisation eine Mail mit den Links
*Annehmen* und *Ablehnen*. Alle Anmeldungen auf einen Blick zeigt der Menüpunkt
**Anmeldungen**.

- **Freigeben:** Der Stand erscheint auf der Karte, die Person bekommt eine
  Bestätigung. Mehrere auf einmal: siehe unten.
- **Ablehnen** und **Löschen:** Der Eintrag wird entfernt. Die Person bekommt eine
  kurze Mail mit deiner Kontaktadresse für Rückfragen.
- **Filtern:** Auf *offen*, *Adresse prüfen* oder *freigegeben* tippen, noch einmal
  tippen zeigt wieder alle. Das Suchfeld findet Straßen, Namen und Angebote.
- **Bearbeiten:** Adresse, Angebot und Anzahl berichtigen.
- **Straßennamen** werden automatisch vereinheitlicht: Aus *Engersgaustr.* und
  *Engersgaustrasse* wird *Engersgaustraße*. Es gilt die Schreibweise des
  Kartendienstes. Tippfehler bleiben stehen und erscheinen unter *Adresse prüfen*.
- **Adresse prüfen:** So markierte Adressen hat der Kartendienst nur ungefähr
  gefunden, oder sie liegen weit weg von den übrigen. Oft ist es ein Tippfehler.
  *Auf der Karte zeigen* führt direkt zur Nadel.
- **Pin verschieben:** Als Organisation kannst du Pins auf der Karte an die
  richtige Stelle ziehen. Vor dem Speichern wird nachgefragt.
- **Mehrere auf einmal:** Haken setzen oder *Alle auswählen*. Unten erscheint eine Leiste
  zum Freigeben, Ablehnen, Löschen und Mailsenden. Die Zahl am Knopf sagt, wie viele der
  gewählten Stände er betrifft. Suche und Filter grenzen vorher ein und heben die Auswahl auf.
- **Mail senden:** Eine Mail an diese eine Person, siehe [Mails verschicken](#mails-verschicken).
- **Rundmail an alle Teilnehmenden:** ebenso, an alle freigegebenen Stände.
- **Adressen für Rundmail**, falls du lieber mit deinem eigenen Mailprogramm schreibst:
  Die E-Mail-Adressen aller freigegebenen Stände kommen per Mail an die Organisation. Bitte immer ins **BCC** setzen.
- **Anmeldung schließen:** Der Schalter oben auf der Seite. Er gilt nur für
  diesen Flohmarkt und lässt sich jederzeit wieder umlegen.

## Was Teilnehmende bekommen

Nach der Anmeldung kommt eine Mail mit einem **persönlichen Link**. Damit lässt sich
der Stand ansehen, ändern und löschen, ohne Passwort. Wer den Link verloren hat,
holt sich auf der Login-Seite mit *Link per Mail schicken* einen neuen. Ein Passwort
ist freiwillig.

Wer zur Organisation gehört, meldet sich immer mit Passwort an.

## Termin, Kontakt oder Team ändern

Unter **Anmeldungen → Einstellungen**. Die Seiten sind danach sofort aktuell. Wer
neu ins Team kommt, bekommt eine Mail mit dem Zugang.

## Mails anpassen

<p align="center"><img src="../screenshots/mails.png" alt="Editor für die Mails an Teilnehmende" width="640"></p>

Unter **Anmeldungen → Einstellungen → Mails an Teilnehmende**. Anpassen lassen sich
Betreff, Text und Dateien dieser Mails, für jeden Flohmarkt einzeln:

| Mail | geht raus |
|---|---|
| Anmeldung eingegangen, Teilnahme bestätigt, Stand nicht aufgenommen, Stand entfernt | automatisch |
| Bald geht es los, Freie Nachricht | wenn du sie verschickst |

- **Platzhalter** wie `{name}` oder `{adresse}` füllt der Versand aus. Einfügen lassen
  sie sich über die Auswahl in der Werkzeugleiste, im Betreff von Hand.
- **Links:** Text markieren und *Link* wählen. Ziel ist eine Webadresse, die Karte, die
  Druckansicht oder der persönliche Link zum Stand. Gibt es ein Ziel nicht, entfällt der
  ganze Absatz.
- **Bilder:** *Bild* wählen, Datei aussuchen. Große Fotos werden verkleinert, der
  Aufnahmeort wird dabei entfernt. Ein Klick auf das Bild ändert Größe und Beschreibung.
- **Einfügen** aus einer vorhandenen Mail oder aus Word übernimmt Absätze, Fettes, Listen
  und Links, aber keine Bilder, Farben und Schriften.
- **Persönlicher Link:** Bitte in *Anmeldung eingegangen* stehen lassen. Er ist der Weg
  zum eigenen Stand ohne Passwort.
- **Standard-Text verwenden** setzt den mitgelieferten Text ein. Danach speichern.
- **Dateien:** bis zu fünf je Mail, einzeln höchstens 5 MB, zusammen 8 MB. Möglich sind
  PDF, JPG, PNG, Word, Excel, PowerPoint, LibreOffice, Text, CSV und Kalender (ICS).
  *Anhang* steckt in der Mail, große Anhänge landen eher im Spam. Einen *Link* kann jeder
  öffnen, der ihn kennt; eine neue Datei mit gleichem Namen behält ihn. `{dateien}`
  bestimmt, wo die Links stehen, sonst kommen sie ans Ende.

Wer schon eine Mail hat, bekommt nach einer Änderung keine neue. Mails mit Passwort-
oder Zugangslink sind fest, damit sich niemand aussperrt.

## Mails verschicken

Auf der Seite *Anmeldungen*. Vor dem Senden siehst du die fertige Mail.

- **Zum Testen** zuerst *Mail senden* bei deinem eigenen Stand.
- **Rundmail an alle Teilnehmenden:** *Bald geht es los* oder *Freie Nachricht*. Sie geht
  an alle freigegebenen Stände. Jede Person bekommt eine eigene Mail, auch wenn sie
  mehrere Stände hat, und sieht keine fremden Adressen.
- **Nur an Personen, die diese Mail noch nicht bekommen haben:** für Nachzügler.
- Der Versand dauert einige Minuten und läuft weiter, wenn du die Seite schließt.
  *Anhalten* und *Fortsetzen* gehen jederzeit. Gibt es eine Störung beim Mail-Anbieter,
  hält er von selbst an.
- **Nicht zugestellt** nennt Adressen, die der Mailserver sofort abgelehnt hat. Kommt eine
  Mail erst später zurück, steht das nur im Postfach des Absenders.

Mail-Anbieter begrenzen, wie viele Mails am Tag oder in der Stunde rausgehen dürfen.
Vor der ersten großen Rundmail lohnt ein Blick in deren Bedingungen.

## Der Aushang

<p align="center"><img src="../screenshots/druck.png" alt="Aushang mit Karte, Liste und QR-Code" width="420"></p>

Auf der Kartenseite **Druckansicht / Aushang** wählen, dann *Drucken*. Der Knopf wird
aktiv, sobald die Karte fertig geladen ist.

- Die Nummern auf der Karte stehen auch in der Liste. Liegen Stände dicht beieinander,
  teilen sie sich eine Nummer.
- Straßen mit Ständen sind fett beschriftet. Sehr große oder weit verstreute Flohmärkte
  passen nicht ganz auf A4, dort fehlen einzelne Namen. Auf A3 vergrößert liest es sich leichter.
- Der QR-Code führt zur Karte im Netz. Die ist immer aktuell, das Papier nicht: also
  erst kurz vorher drucken.

## Nach dem Flohmarkt

Sieben Tage nach dem Termin werden Stände und Kontaktdaten automatisch gelöscht.
Wer es früher möchte, nutzt auf der Seite *Anmeldungen* den Abschnitt **Nach der
Veranstaltung bereinigen**. Er zeigt erst, was gelöscht würde.

Wer bei der Anmeldung eine Erinnerung fürs nächste Mal gewünscht hat, bleibt mit
Name und E-Mail-Adresse gespeichert, höchstens fünf Jahre.

**Nächstes Jahr wieder?** In den Einstellungen den neuen Termin eintragen.
**Kein weiteres Mal?** Dann kann der Betreiber den Flohmarkt entfernen.

## Wer sieht welche Daten?

| Daten | sichtbar für |
|---|---|
| Straße, Hausnummer, Angebot, Anzahl | alle, aber erst nach der Freigabe |
| Name, E-Mail, Telefon, Kommentar | die Person selbst und die Organisation **dieses** Flohmarkts |

Die Organisationen sehen gegenseitig nichts voneinander. Wer an zwei Orten
teilnimmt, macht für jeden Ort eigene Angaben. Gemeinsam ist nur das Konto mit
E-Mail-Adresse und Passwort. Wer den Server verwaltet, kann technisch alles sehen.

### Datenschutz

Verantwortlich ist, wer den Flohmarkt veranstaltet, also deine Organisation. So steht es auch im
Datenschutzhinweis auf der Anmeldeseite. Läuft HeimatRadar bei jemand anderem, zum
Beispiel bei uns, braucht ihr dafür in der Regel einen Vertrag zur
Auftragsverarbeitung (Art. 28 DSGVO). Sprich den Betreiber darauf an.

## Eine eigene Adresse

Statt `flohmarkt.example.org/musterdorf/` kann dein Flohmarkt auch unter
`flohmarkt.musterdorf.de` erreichbar sein. Das richtet der Betreiber zusammen mit der
Person ein, die eure Domain verwaltet:
[Eine eigene Domain für einen Ort](../betrieb/flohmaerkte-verwalten.md#eine-eigene-domain-für-einen-ort).

## Wenn etwas hakt

- **Keine Mail bekommen:** im Spam nachsehen. Fehlt sie dort auch, beim Betreiber melden.
- **Stand fehlt auf der Karte:** Ist er freigegeben? Steht er unter *Adresse prüfen*?
- **Etwas anderes:** unten auf jeder Seite *Problem melden* wählen. Die Mail enthält
  schon, was zum Nachstellen gebraucht wird.
