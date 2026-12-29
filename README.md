<p align="center">
  <img src="docs/screenshots/karte.jpg" alt="HeimatRadar: Live-Karte mit allen angemeldeten Ständen" width="900">
</p>

# HeimatRadar

**Der Hof- und Gartenflohmarkt für den ganzen Ort — Anmeldung, Freigabe und
Live-Karte in einem Stück.**

Einmal im Jahr wird das Dorf zum Flohmarkt: Jeder Hof, jede Garage, jeder
Vorgarten ein Stand. HeimatRadar nimmt der Orga die Zettelwirtschaft ab.
Anwohner:innen melden ihren Stand in einer Minute an, die Organisator:innen
geben ihn mit einem Klick frei, und Besucher:innen finden alle Stände auf einer
Karte, die sich von selbst aktualisiert — auf dem Handy unterwegs oder als
Aushang mit QR-Code am Bäcker.

## Was HeimatRadar kann

- **Anmeldung ohne Konto.** Straße, Hausnummer, was es gibt — fertig. Ein
  Gastkonto entsteht im Hintergrund; wer mag, vergibt später per Mail ein
  Passwort und verwaltet seine Stände selbst.
- **Freigabe per Klick.** Zu jedem neuen Stand bekommt die Orga eine Mail mit
  *Annehmen* und *Ablehnen*. Erst danach ist der Stand öffentlich.
- **Live-Karte.** Alle freigegebenen Stände mit Angebot und Anzahl. Neue Stände
  erscheinen ohne Neuladen; Standortknopf für „was ist in meiner Nähe“.
- **Kartenpins von selbst.** Adressen werden automatisch in Koordinaten
  umgerechnet.
- **Aushang zum Ausdrucken.** Karte mit nummerierten Pins, Liste und QR-Code
  zur Online-Karte — A4, druckfertig.
- **Konto für Teilnehmende.** Eigene Stände sehen, bearbeiten, zurückziehen;
  Konto samt Ständen löschen. Kein Anruf bei der Orga nötig.
- **Datensparsam.** Öffentlich sind nur Straße, Hausnummer, Angebot und
  Anzahl. Name, E-Mail und Telefon sieht nur die Organisation. Sieben Tage nach
  dem Termin wird gelöscht.
- **Beliebig viele Orte.** Ein Assistent im Browser legt Flohmärkte an, jeder mit
  eigener Organisation und getrennten Teilnehmerdaten, auf Wunsch unter eigener
  Domain.
- **Mehrsprachig.** Deutsch, Englisch, Türkisch, Polnisch und Ukrainisch.
- **Ein Server, ein Befehl.** Installer für Debian/Ubuntu mit automatischem
  HTTPS, Diensten, täglicher Sicherung und Zugangsdaten.

## So sieht es aus

<table>
  <tr>
    <td align="center" width="28%"><img src="docs/screenshots/registrierung.png" alt="Anmeldeformular auf dem Handy" width="260"><br><sub>Anmeldung — auf dem Handy in einer Minute</sub></td>
    <td align="center" width="72%"><img src="docs/screenshots/konto.png" alt="Konto mit eigenen Ständen und Status"><br><sub>Konto: eigene Stände, Status, Bearbeiten</sub></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/druck.png" alt="Druckansicht mit nummerierter Karte, Liste und QR-Code" width="760"><br><sub>Aushang: nummerierte Karte, Liste, QR-Code — druckfertig auf A4</sub></td>
  </tr>
</table>

## So läuft ein Flohmarkt mit HeimatRadar

1. **Anlegen.** Im Browser Ort, Termin und Organisation eintragen. Die Seiten
   sind sofort da.
2. **Anmelden.** Teilnehmende füllen das Formular aus. Die Orga bekommt eine
   Mail mit *Annehmen* / *Ablehnen*.
3. **Freigeben.** Ein Klick — der Stand ist auf der Karte, die Person bekommt
   eine Bestätigung mit ihrem Bearbeiten-Link.
4. **Ändern.** Bis zum Tag X passen Teilnehmende ihr Angebot selbst an oder
   ziehen zurück. Die Karte bleibt aktuell.
5. **Losgehen.** Besucher:innen öffnen die Karte am Handy oder nehmen den
   Aushang mit.

Schritt für Schritt: **[Flohmärkte anlegen und organisieren](docs/flohmaerkte.md)**.

## In fünf Minuten auf dem eigenen Server

Du brauchst einen kleinen Linux-Server (Debian oder Ubuntu, ein VPS für ein
paar Euro), eine Domain, die auf ihn zeigt, und root-Zugang. Dann:

```bash
curl -fsSL https://raw.githubusercontent.com/blckwngd/HeimatRadar/main/install.sh | sudo bash
```

Der Installer besorgt alles Nötige und stellt vier Fragen: Domain, deine
E-Mail-Adresse und, beides optional, Google-Maps-Schlüssel und Mailversand. Am
Ende stehen die Zugangsdaten auf dem Bildschirm. Damit meldest du dich unter
`https://<deine-domain>/flohmaerkte.html` an und legst den ersten Flohmarkt an.

Danach: `heimatradar status`, `heimatradar update`, `heimatradar setup`.
Alles Weitere — Voraussetzungen, was wo liegt, Fehlersuche — in
**[docs/installation.md](docs/installation.md)**.

## Weitere Betriebsarten

| Du hast … | dann |
|---|---|
| schon einen **Ajna-Server** | [HeimatRadar auf einem bestehenden Ajna-Server](docs/setup-bestehendes-ajna.md) — nur Website und Agent dazu, der Server bleibt, wie er ist |
| **Webspace** und willst die Daten woanders | [Website getrennt hosten](docs/setup-getrennt.md) — statische Seiten überall, Daten auf einer Ajna-Instanz |
| die **Vorgängerversion** (bis Juni 2026) im Einsatz | [Update von der Vorgängerversion](docs/update-vorgaengerversion.md) — Stände und alte Links bleiben erhalten |

Texte, Sprachen, Mailversand und weitere Einstellungen:
[docs/konfiguration.md](docs/konfiguration.md).

## Unter der Haube

HeimatRadar ist eine Anwendung auf **[Ajna](https://github.com/blckwngd/Ajna)**,
einer Plattform für ortsbezogene, persistente Objekte mit Rechten und Realtime
auf Basis von [PocketBase](https://pocketbase.io/). Ein Stand ist ein
Ajna-Objekt, die Freigabe ein Recht, die Live-Karte eine Realtime-Subscription.
HeimatRadar selbst besteht nur aus einer statischen Website und einem kleinen
Agenten — der Server bleibt reines Ajna, ohne anwendungsspezifischen Code.

Wer die Konzepte dahinter verstehen will:

- [Weltobjekte](https://github.com/blckwngd/Ajna/blob/main/docs/world-objects.md) — was ein Objekt ist und wie es sich verhält
- [Rechte](https://github.com/blckwngd/Ajna/blob/main/docs/permissions.md) — wer was sehen und ändern darf
- [Gastkonten](https://github.com/blckwngd/Ajna/blob/main/docs/gastkonten.md) — Anmeldung ohne Passwort, später volles Konto
- [Agents](https://github.com/blckwngd/Ajna/blob/main/docs/agents.md) — Dienste, die an einer Instanz arbeiten
- [Betrieb](https://github.com/blckwngd/Ajna/blob/main/docs/betrieb.md) — Einstellungen zur Laufzeit, Zugang zum Web-Client, Aufräumen

Für alle, die mitbauen wollen: [docs/entwicklung.md](docs/entwicklung.md).

## Lizenz

GNU Lesser General Public License 2.1 — siehe [LICENSE](LICENSE).
