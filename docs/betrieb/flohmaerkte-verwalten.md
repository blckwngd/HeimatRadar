<sub>[Dokumentation](../README.md) / [Betrieb](README.md)</sub>

# Flohmärkte verwalten

Flohmärkte legst du im Browser an. Installiert wird dafür nichts.

## Einen Flohmarkt anlegen

1. `https://<deine-domain>/flohmaerkte.html` öffnen und anmelden.
2. **Neuen Flohmarkt anlegen** wählen.
3. Ort, Termin, Kontakt und Organisation eingeben, auf Wunsch auch einen
   [Anmeldeschluss](../organisation/anmeldungen.md#anmeldeschluss).

<p align="center"><img src="../screenshots/assistent.webp" alt="Assistent für einen neuen Flohmarkt" width="640"></p>

**Das war's!** Die Seiten sind sofort erreichbar, zum Beispiel unter
`https://flohmarkt.example.org/musterdorf/`. Die Organisation bekommt ihren Zugang per
Mail. Schick ihr am besten noch den Link zur [Anleitung](../organisation/README.md).

Gibt es nur einen Flohmarkt, führt die Startseite direkt dorthin. Bei mehreren zeigt sie
eine Auswahl.

## Einen Flohmarkt entfernen

In der Übersicht auf *entfernen*. Das geht, sobald keine Stände und Kontaktdaten mehr da
sind.

> Findet er nächstes Jahr wieder statt, trägt die Organisation einfach den neuen Termin ein.

## Weitere Betreiber

Unter **Betreiber und Impressum** aufnehmen.

> [!WARNING]
> Halte die Gruppe klein. Betreiber können sich in jede Organisation selbst aufnehmen und
> dort Kontaktdaten sehen.

## Eine eigene Domain für einen Ort

Ein Flohmarkt kann zusätzlich unter einer eigenen Adresse erreichbar sein, zum Beispiel
`flohmarkt.musterdorf.de`. Das geht auch nachträglich.

1. **In HeimatRadar** die Adresse bei *Eigene Domain* eintragen, im Assistenten oder in den
   Einstellungen des Flohmarkts. Das dürfen nur Betreiber.
2. **Beim Anbieter der Domain** einen CNAME-Eintrag anlegen. Das macht, wer
   `musterdorf.de` verwaltet:

   | Name | Typ | Ziel |
   |---|---|---|
   | `flohmarkt` | CNAME | `<deine-domain>` |

3. **Warten.** Das kann einige Stunden dauern. In den Einstellungen steht, ob die Adresse
   schon erreichbar ist. Um HTTPS musst du dich nicht kümmern.

Danach steht die neue Adresse in den Mails und im QR-Code. Die bisherige funktioniert
weiter. Anmelden muss man sich an jeder der beiden einzeln, mit demselben Passwort.

> [!NOTE]
> Bleibt es bei „noch nicht erreichbar“, ist meist der CNAME-Eintrag falsch geschrieben.
> Ohne Installer eingerichtet? Dann fehlt vielleicht der
> [passende Teil im Webserver](bestehendes-ajna.md#eigene-domains-im-webserver).

<!-- nav -->

---

Zurück: [Installation](installation.md) · Weiter: **[Vor dem ersten Einsatz](produktivbetrieb.md)**
