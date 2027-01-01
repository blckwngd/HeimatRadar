# Flohmärkte verwalten

Für Betreiber. Alles geschieht im Browser, installiert wird hier nichts mehr. Die
tägliche Arbeit mit Anmeldungen steht in der
[Anleitung für Organisator:innen](../organisation/README.md).

## Einen Flohmarkt anlegen

1. `https://<deine-domain>/flohmaerkte.html` öffnen und anmelden.
2. **Neuen Flohmarkt anlegen** wählen und die Fragen beantworten: Ort, Termin,
   Kontakt, Organisation.
3. Fertig. Die Seiten sind sofort erreichbar, und die Organisation bekommt eine
   Mail mit ihrem Zugang.

<p align="center"><img src="../screenshots/assistent.png" alt="Assistent für einen neuen Flohmarkt" width="640"></p>

Jeder Flohmarkt hat seine eigene Adresse, zum Beispiel
`https://flohmarkt.example.org/musterdorf/`, und sein eigenes Team. Gibt es nur
einen, führt die Startseite direkt dorthin. Bei mehreren zeigt sie eine Auswahl.

**Was die Organisation von dir braucht:** die Adresse ihres Flohmarkts und den Link
zur [Anleitung](../organisation/README.md). Den Zugang bekommt sie per Mail.

## Weitere Betreiber

Unter **Betreiber und Impressum** aufnehmen. Halte die Gruppe klein: Betreiber
können sich in jede Organisation selbst aufnehmen.

## Einen Flohmarkt entfernen

In der Übersicht auf *entfernen*. Das geht, sobald keine Stände und Kontaktdaten
mehr da sind. Findet er nächstes Jahr wieder statt, trägt die Organisation einfach
den neuen Termin ein.

## Datenschutz bei fremden Veranstaltern

Verantwortlich ist, wer den Flohmarkt veranstaltet. So steht es auch im
Datenschutzhinweis auf der Anmeldeseite. Betreibst du HeimatRadar für andere, braucht
ihr dafür in der Regel einen Vertrag zur Auftragsverarbeitung (Art. 28 DSGVO).

Die Organisationen sehen gegenseitig nichts voneinander. Wer den Server verwaltet,
kann technisch alles sehen.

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
[Eigene Domains im Webserver](bestehendes-ajna.md#eigene-domains-im-webserver).
