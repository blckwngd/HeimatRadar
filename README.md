<p align="center">
  <img src="docs/screenshots/karte.jpg" alt="Karte eines Hof- und Gartenflohmarkts mit allen Ständen" width="900">
</p>

# HeimatRadar

**Ein Tag, ein Ort, lauter offene Höfe.**

Beim Hof- und Gartenflohmarkt wird der ganze Ort zum Marktplatz. Niemand mietet
einen Standplatz oder schleppt Kisten auf die Festwiese: Jede und jeder verkauft
vor der eigenen Haustür, im Hof, in der Garage, im Vorgarten. Besucher:innen
spazieren von Stand zu Stand und entdecken dabei Ecken, an denen sie sonst nie
vorbeikommen. Nachbarn kommen ins Gespräch, alte Schätze finden ein neues
Zuhause, und nebenbei gibt es Kaffee und Kuchen.

Zwei Fragen muss so ein Tag beantworten: **Wer macht mit? Und wo finde ich die
Stände?** Dafür gibt es HeimatRadar. Die Anmeldung dauert eine Minute, die
Organisation gibt Stände mit einem Klick frei, und alle sehen sie auf einer
gemeinsamen Karte, auf dem Handy oder als Aushang beim Bäcker.

## Ihr wollt einen Flohmarkt bei euch im Ort?

**Schreibt uns: [info@rethink-ev.de](mailto:info@rethink-ev.de).**

Wir richten euren Flohmarkt auf unserem Server ein, ihr müsst nichts
installieren. Wie das genau aussieht und zu welchen Bedingungen, besprechen wir
mit euch persönlich. HeimatRadar ist noch in der Entwicklung, wir begleiten
deshalb wenige Orte und die dafür richtig. Ein Satz zu Ort, Termin und ungefährer
Zahl der Stände genügt für den Anfang.

Ihr betreibt lieber selbst einen Server? HeimatRadar ist Open Source, die
[Anleitung für Betreiber](docs/betrieb/README.md) führt vom leeren Server bis zum
ersten Flohmarkt.

## Was HeimatRadar euch abnimmt

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/registrierung.png" alt="Anmeldeformular auf dem Handy" width="240"><br><sub>Anmelden: ohne Konto, in einer Minute</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/karte-handy.png" alt="Karte auf dem Handy" width="240"><br><sub>Finden: die Karte für unterwegs</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/konto.png" alt="Eigene Stände auf dem Handy" width="240"><br><sub>Ändern: jede Person für sich, ohne Anruf</sub></td>
  </tr>
</table>

**Für alle, die mitmachen**

- Straße, Hausnummer, Angebot, fertig. Ein Passwort braucht niemand, der
  persönliche Link aus der Mail genügt.
- Den eigenen Stand jederzeit ändern oder zurückziehen.
- Deutsch, Englisch, Türkisch, Polnisch und Ukrainisch.

**Für Besucher:innen**

- Alle Stände auf einer Karte, mit Angebot und eigenem Standort. Neue Stände
  erscheinen von selbst.
- Ein Aushang auf Papier mit Karte, Nummern, Liste und QR-Code.

**Für die Organisation**

- Jede Anmeldung kommt per Mail und lässt sich mit einem Klick annehmen oder
  ablehnen, in der Liste auch viele auf einmal.
- Straßennamen werden vereinheitlicht, zweifelhafte Adressen markiert.
- Alle Mails lassen sich anpassen, mit Bildern und Dateien. Rundmails gehen an
  alle Teilnehmenden.

<p align="center">
  <img src="docs/screenshots/anmeldungen.png" alt="Liste der Anmeldungen mit Sammelauswahl" width="760"><br>
  <sub>Die Anmeldungen im Blick: prüfen, freigeben, anschreiben</sub>
</p>

<p align="center">
  <img src="docs/screenshots/druck.png" alt="Aushang mit nummerierter Karte, Liste und QR-Code" width="520"><br>
  <sub>Der Aushang, druckfertig auf A4</sub>
</p>

**Und der Datenschutz?** Öffentlich sind nur Adresse, Angebot und Anzahl der
Stände, und das erst nach der Freigabe. Name, E-Mail und Telefon sieht nur die
Organisation dieses Flohmarkts. Sieben Tage nach dem Termin wird gelöscht. Die
Website lädt nichts von fremden Servern.

<sub>Alle Bilder zeigen erfundene Stände und Personen.</sub>

## Ajna, HeimatRadar, Flohmarkt: was ist was?

Drei Ebenen, die aufeinander aufbauen:

| Ebene | Was es ist | Wie oft | Wer sich kümmert |
|---|---|---|---|
| **1. Ajna** | das Fundament: Datenbank, Konten, Rechte, Live-Aktualisierung | einmal je Server | Betreiber |
| **2. HeimatRadar** | die Anwendung: Website, Anmeldung, Karte, Mails | einmal je Server | Betreiber |
| **3. Flohmarkt** | ein Ort mit Termin und eigenem Team, zum Beispiel `…/musterdorf/` | beliebig viele | Betreiber legt an, Organisation führt |

Ebene 1 und 2 werden **installiert**, und zwar zusammen mit einem Befehl. Ein
Flohmarkt wird danach im Browser **angelegt**, ohne Installation. Ausführlich:
[So hängt alles zusammen](docs/aufbau.md).

## Welche Anleitung brauche ich?

| Ich … | Anleitung |
|---|---|
| organisiere einen Flohmarkt | **[Für Organisator:innen](docs/organisation/README.md)** |
| möchte einen Server betreiben | **[Für Betreiber](docs/betrieb/README.md)** |
| möchte mitentwickeln | [Für Entwickler:innen](docs/entwicklung/README.md) |

## Wer dahintersteckt

HeimatRadar entsteht beim [ReThink e. V.](https://www.rethink-ev.de) und baut auf
[Ajna](https://github.com/blckwngd/Ajna) und
[PocketBase](https://pocketbase.io/) auf. Fragen, Ideen und Anfragen:
[info@rethink-ev.de](mailto:info@rethink-ev.de).

Lizenz: GNU Lesser General Public License 2.1, siehe [LICENSE](LICENSE).
