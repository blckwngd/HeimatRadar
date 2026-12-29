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
  Bestätigung. Mehrere auf einmal: Haken setzen, dann *Ausgewählte freigeben*.
- **Ablehnen:** Der Eintrag wird gelöscht.
- **Bearbeiten:** Adresse, Angebot und Anzahl berichtigen.
- **Adresse prüfen:** So markierte Adressen hat der Kartendienst nur ungefähr
  gefunden, oder sie liegen weit weg von den übrigen. Oft ist es ein Tippfehler.
- **Pin verschieben:** Als Organisation kannst du Pins auf der Karte an die
  richtige Stelle ziehen. Vor dem Speichern wird nachgefragt.
- **Adressen für Rundmail:** Die E-Mail-Adressen aller freigegebenen Stände
  kommen per Mail an die Organisation. Bitte immer ins **BCC** setzen.
- **Anmeldung schließen:** Der Schalter unten auf der Seite. Er gilt nur für
  diesen Flohmarkt und lässt sich jederzeit wieder umlegen.

## Termin, Kontakt oder Team ändern

Unter **Anmeldungen → Einstellungen**. Die Seiten sind danach sofort aktuell. Wer
neu ins Team kommt, bekommt eine Mail mit dem Zugang.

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

Eine Weiterleitung genügt. Auf dem Server in der Caddy-Konfiguration:

```
flohmarkt.anderer-ort.de {
    redir https://<deine-domain>/<ort>/karte.html
}
```
