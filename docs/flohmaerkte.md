# Flohmärkte anlegen und organisieren

Diese Anleitung ist für alle, die mit HeimatRadar arbeiten. Du brauchst dafür
nur einen Browser. Wie HeimatRadar auf einen Server kommt, steht in der
[Installation](installation.md).

## Wer macht was?

| Rolle | darf | Seite |
|---|---|---|
| **Betreiber** | Flohmärkte anlegen und entfernen, jede Organisation ändern | `flohmaerkte.html` |
| **Organisation** | Anmeldungen ihres Flohmarkts prüfen, Termin und Kontakt ändern | `<ort>/orga.html` |
| **Teilnehmende** | einen Stand anmelden, ändern, zurückziehen | `<ort>/registrierung.html` |

Eine Installation kann beliebig viele Flohmärkte tragen. Jeder hat seine eigene
Adresse, zum Beispiel `https://flohmarkt.example.org/musterdorf/`, und seine
eigene Organisation.

## Einen Flohmarkt anlegen

1. `https://<deine-domain>/flohmaerkte.html` öffnen und anmelden.
2. **Neuen Flohmarkt anlegen** wählen und die Fragen beantworten: Ort, Termin,
   Kontakt, Organisation.
3. Fertig. Die Seiten sind sofort erreichbar, und die Organisation bekommt eine
   Mail mit ihrem Zugang.

Gibt es nur einen Flohmarkt, führt die Startseite direkt dorthin. Bei mehreren
zeigt sie eine Auswahl.

Weitere Betreiber nimmst du unter **Betreiber verwalten** auf. Halte diese
Gruppe klein: Betreiber können sich in jede Organisation selbst aufnehmen.

## Anmeldungen bearbeiten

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
- **Adressen für Rundmail**, falls du lieber mit deinem eigenen Mailprogramm schreibst: Die E-Mail-Adressen aller freigegebenen Stände
  kommen per Mail an die Organisation. Bitte immer ins **BCC** setzen.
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

## Nach dem Flohmarkt

Sieben Tage nach dem Termin werden Stände und Kontaktdaten automatisch gelöscht.
Wer es früher möchte, nutzt auf der Seite *Anmeldungen* den Abschnitt **Nach der
Veranstaltung bereinigen**. Er zeigt erst, was gelöscht würde.

Wer bei der Anmeldung eine Erinnerung fürs nächste Mal gewünscht hat, bleibt mit
Name und E-Mail-Adresse gespeichert, höchstens fünf Jahre.

**Nächstes Jahr wieder?** In den Einstellungen den neuen Termin eintragen.
**Kein weiteres Mal?** In der Übersicht auf *entfernen*, sobald keine Stände und
Kontaktdaten mehr da sind.

## Wer sieht welche Daten?

| Daten | sichtbar für |
|---|---|
| Straße, Hausnummer, Angebot, Anzahl | alle, aber erst nach der Freigabe |
| Name, E-Mail, Telefon, Kommentar | die Person selbst und die Organisation **dieses** Flohmarkts |

Die Organisationen sehen gegenseitig nichts voneinander. Wer an zwei Orten
teilnimmt, macht für jeden Ort eigene Angaben. Gemeinsam ist nur das Konto mit
E-Mail-Adresse und Passwort. Wer den Server verwaltet, kann technisch alles sehen.

### Datenschutz

Verantwortlich ist, wer den Flohmarkt veranstaltet. So steht es auch im
Datenschutzhinweis auf der Anmeldeseite. Betreibst du HeimatRadar für andere
Veranstalter, braucht ihr dafür in der Regel einen Vertrag zur
Auftragsverarbeitung (Art. 28 DSGVO).

## Eine eigene Domain für einen Ort

Ein Flohmarkt kann zusätzlich unter einer eigenen Adresse erreichbar sein, zum
Beispiel `flohmarkt.bendorf.de`. Das ist freiwillig und geht auch nachträglich.

1. **In HeimatRadar:** die Adresse bei **Eigene Domain** eintragen, im Assistenten
   oder später in den Einstellungen des Flohmarkts. Das dürfen nur Betreiber.
2. **Beim Anbieter der Domain:** einen CNAME-Eintrag anlegen. Das macht, wer die
   Domain verwaltet, hier also `bendorf.de`.

   | Name | Typ | Ziel |
   |---|---|---|
   | `flohmarkt` | CNAME | `<deine-domain>` |

3. **Warten.** Bis der Eintrag wirkt, können einige Stunden vergehen. In den
   Einstellungen steht, ob die Adresse schon erreichbar ist. Um HTTPS musst du
   dich nicht kümmern.

Sobald die Adresse erreichbar ist, steht sie in den Mails und im QR-Code der
Druckansicht. Die normale Adresse `<deine-domain>/<ort>/` funktioniert weiter. An
jeder der beiden Adressen meldet man sich einzeln an, mit demselben Passwort.

Bleibt es bei „noch nicht erreichbar“, ist meist der CNAME-Eintrag falsch
geschrieben. Wurde HeimatRadar nicht mit dem Installer eingerichtet, fehlt
vielleicht der passende Teil im Webserver, siehe
[Eigene Domains im Webserver](setup-bestehendes-ajna.md#eigene-domains-im-webserver).
