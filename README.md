<p align="center">
  <img src="docs/screenshots/logo.svg" alt="" width="84">
</p>

<h1 align="center">HeimatRadar</h1>

<p align="center">
  <b>Hof- und Gartenflohmärkte für den ganzen Ort</b>
</p>

<p align="center">
  <a href="docs/README.md">Dokumentation</a> ·
  <a href="docs/faq.md">Häufige Fragen</a> ·
  <a href="mailto:info@rethink-ev.de">Kontakt</a>
</p>

<p align="center">
  <img src="docs/screenshots/karte.webp" alt="Karte eines Hof- und Gartenflohmarkts mit allen Ständen" width="900"><br>
  <sub>Beispielansicht: die Karte im Browser</sub>
</p>

Ein Tag, ein Ort, lauter offene Höfe: Beim Hof- und Gartenflohmarkt verkauft jede
und jeder vor der eigenen Haustür, und der Ort wird zum Marktplatz.
HeimatRadar ist die Open-Source-Anwendung dafür. Sie bringt mit:

- **Anmeldung** in einer Minute, ohne Konto und ohne Passwort
- gemeinsame **Karte** aller Stände, live aktualisiert, dazu ein **Aushang** für A4
- **Verwaltung** für die Organisation: freigeben, berichtigen, Mails verschicken
- fünf **Sprachen**: Deutsch, Englisch, Türkisch, Polnisch und Ukrainisch

**Anleitungen für Organisation und Betrieb stehen in der [Dokumentation](docs/README.md).**

> [!WARNING]
> HeimatRadar ist noch in der Entwicklung. Bis zur ersten festen Version können
> sich Funktionen und Einstellungen ändern.

## Einen Flohmarkt veranstalten

Am einfachsten auf unserem Server. Ihr müsst nichts installieren und braucht nur
einen Browser.

1. Schreibt an **[info@rethink-ev.de](mailto:info@rethink-ev.de)**: Ort, Termin und
   ungefähre Zahl der Stände.
2. Wir besprechen die Bedingungen persönlich und richten den Flohmarkt ein.
3. Ihr bekommt euren Zugang per Mail und könnt loslegen.

_Wie es weitergeht, zeigt die [Anleitung für die Organisation](docs/organisation/README.md)._

## Überblick

### Für alle, die mitmachen

Straße, Hausnummer und Angebot eintragen, fertig. Über den persönlichen Link aus der
Mail lässt sich der Stand jederzeit ändern oder zurückziehen.

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/registrierung.webp" alt="Anmeldeformular auf dem Handy" width="240"><br><sub>Beispiel: Stand anmelden</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/karte-handy.webp" alt="Karte auf dem Handy" width="240"><br><sub>Beispiel: Stände finden</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/konto.webp" alt="Eigene Stände auf dem Handy" width="240"><br><sub>Beispiel: eigenen Stand ändern</sub></td>
  </tr>
</table>

### Für die Organisation

Jede Anmeldung kommt per Mail und lässt sich mit einem Klick annehmen oder ablehnen,
in der Liste auch viele auf einmal. Zweifelhafte Adressen werden markiert, alle Mails
an Teilnehmende lassen sich anpassen.

<p align="center">
  <img src="docs/screenshots/anmeldungen.webp" alt="Liste der Anmeldungen mit Sammelauswahl" width="760"><br>
  <sub>Beispielansicht: Anmeldungen prüfen und freigeben</sub>
</p>

### Für den Datenschutz

Öffentlich sind nur Adresse, Angebot und Anzahl der Stände, und das erst nach der
Freigabe. Sieben Tage nach dem Termin wird gelöscht. Die Website lädt nichts von
fremden Servern.

_Mehr dazu unter [Daten und Datenschutz](docs/organisation/daten.md)._

## Selbst betreiben

HeimatRadar baut auf [Ajna](https://github.com/blckwngd/Ajna) auf. Der Installer
richtet beides zusammen ein, Ajna muss nicht vorher da sein:

| Ebene | Was es ist | Entsteht durch |
|---|---|---|
| **1. Ajna** | das Fundament: Datenbank, Konten, Rechte | Installation |
| **2. HeimatRadar** | die Anwendung: Website, Karte, Mails | dieselbe Installation |
| **3. Flohmarkt** | ein Ort mit Termin und Team, beliebig viele | Assistent im Browser |

Du brauchst einen Server mit Debian oder Ubuntu und eine Domain, die auf ihn zeigt.

1. Auf dem Server als root starten und vier Fragen beantworten:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/blckwngd/HeimatRadar/main/install.sh | sudo bash
   ```
2. `https://<deine-domain>/flohmaerkte.html` öffnen und anmelden.
3. Den ersten Flohmarkt anlegen.

_Ausführlich: [Installation](docs/betrieb/installation.md). Andere Wege, auch mit
vorhandenem Ajna-Server: [Betrieb](docs/betrieb/README.md)._

## Sicherheit

Du hast eine Sicherheitslücke gefunden? Bitte schreib an
**[info@rethink-ev.de](mailto:info@rethink-ev.de)**, nicht in ein öffentliches Issue.

## Mitmachen

HeimatRadar entsteht beim [ReThink e. V.](https://www.rethink-ev.de) und ist freie
Software unter der [LGPL 2.1](LICENSE). Du kannst helfen:

- [Fehler melden und Ideen vorschlagen](https://github.com/blckwngd/HeimatRadar/issues)
- Übersetzungen gegenlesen, vor allem Türkisch, Polnisch und Ukrainisch
- [am Code mitarbeiten](docs/entwicklung/README.md)

Größere Änderungen sprich bitte vorher mit uns ab.

<sub>Alle Bilder zeigen erfundene Stände und Personen.</sub>
