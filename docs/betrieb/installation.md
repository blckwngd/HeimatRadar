# Installation mit einem Befehl

Vom leeren Linux-Server zur fertigen Installation. Der Installer richtet beides ein:
**Ajna** (das Fundament mit Datenbank, Konten und Rechten) und darauf
**HeimatRadar** (Website, Karte, Mails). Eine Ajna-Instanz musst du nicht vorher
haben. Flohmärkte legst du danach im Browser an.

Die Begriffe in Ruhe: [So hängt alles zusammen](../aufbau.md). Andere Wege:
[Übersicht für Betreiber](README.md#der-passende-weg).

## Was du brauchst

| | wofür | Hinweis |
|---|---|---|
| **Linux-Server** mit Debian 12 oder Ubuntu 22.04+ | alles läuft dort | root-Zugang (SSH), 1 GB RAM genügt |
| **Domain**, die auf den Server zeigt | HTTPS, Freigabe-Links, Standortabfrage | A-Eintrag beim Domain-Anbieter auf die IP des Servers; Ports 80 und 443 offen |
| **deine E-Mail-Adresse** | Anmeldename | |
| optional: **Google-Maps-API-Schlüssel** | Kartenpins aus Adressen | „Geocoding API“ aktivieren, siehe [Einstellungen](konfiguration.md) |
| optional: **SMTP-Zugang** | Mailversand | Server, Port, Benutzer, Passwort deines Mail-Anbieters |

Ohne Domain läuft alles über die IP-Adresse und ohne HTTPS — zum Ausprobieren
in Ordnung. Für den Betrieb nicht: Die Annehmen/Ablehnen-Links aus der
Benachrichtigungs-Mail funktionieren im Browser nur über HTTPS.

## Installation

Auf dem Server als root:

```bash
curl -fsSL https://raw.githubusercontent.com/blckwngd/HeimatRadar/main/install.sh | sudo bash
```

Das Skript erledigt vier Dinge und sagt bei jedem, was es tut:

1. **Grundpakete**: git, Node.js 22, Caddy (Webserver mit automatischem HTTPS).
2. **Nutzer und Code**: Systemnutzer `heimatradar`, HeimatRadar nach
   `/opt/heimatradar`, Ajnas Web-Client nach `/opt/heimatradar/ajna`.
3. **PocketBase** (Datenbank + API, eine einzige Datei) und die Abhängigkeiten
   des Agenten und des Ajna-Clients.
4. **Einrichtungsassistent** — vier Fragen mit Erklärtext:

| Schritt | Frage | Was passiert damit |
|---|---|---|
| 1 | Domain (und Subdomain für den Ajna-Client, Vorgabe `ajna.<Domain>`) | Caddy holt die Zertifikate, PocketBase kennt seine öffentliche Adresse |
| 2 | deine E-Mail-Adresse | dein Zugang, um Flohmärkte anzulegen und die Datenbank zu verwalten (Passwort wird erzeugt) |
| 3 | Google-Maps-Schlüssel (optional) | Kartenpins; wird mit einer echten Abfrage geprüft |
| 4 | SMTP (optional) | Benachrichtigung, Bestätigung, Passwort-Mail; Verbindung wird geprüft |

Nach Ort und Termin fragt er nicht: Das gibst du danach im Browser ein.

Nach einer Zusammenfassung richtet der Assistent alles ein:

| Ebene | Was | Dienst |
|---|---|---|
| **Ajna** | Datenbank mit Schema, Rechten, Verwaltungszugang und täglicher Sicherung | `heimatradar-pocketbase` |
| | Ajnas Web-Client, nur für die Verwaltung (freiwillig) | `heimatradar-ajna-api` |
| **HeimatRadar** | Website und Agent | `heimatradar-agent` |
| **beide** | Webserver mit HTTPS, Befehl `heimatradar` | `caddy` |

Alle Dienste heißen `heimatradar-…`, auch die von Ajna, damit sie auf dem Server
leicht zu finden sind.

Am Ende stehen die **Zugangsdaten** auf dem Bildschirm und in
`/root/heimatradar-zugangsdaten.txt` (nur für root lesbar).

## Der erste Flohmarkt

`https://<Domain>/flohmaerkte.html` öffnen, mit den Zugangsdaten anmelden und dem
Assistenten folgen. Alles Weitere:
[Flohmärkte verwalten](flohmaerkte-verwalten.md).

## Nach der Installation

### Impressum und Datenschutz

Jede Seite hat unten Links zu beidem. Die Angaben für das Impressum trägst du
einmal ein: **Flohmärkte → Betreiber und Impressum**. Der Datenschutztext
beschreibt, was die Software tut, und nennt dich und die Organisation des
Flohmarkts. Lass ihn vor dem ersten Einsatz von einer fachkundigen Person prüfen.

Deine Website lädt nichts von fremden Servern. Auch die Kartenbilder holt dein
Server ab (`MAP_PROXY=true` in `agents/.env`, Block `kartenbilder` im
Caddyfile). Installationen von vor Januar 2027 brauchen dafür einmal
`heimatradar update` und danach `heimatradar setup`.

### Überwachung

Der Agent schreibt alle fünf Minuten ein Lebenszeichen nach `status.json`. Prüfen
lässt sich alles zusammen mit `node tools/monitor.mjs https://<Domain>`.

GitHub kann das alle halbe Stunde übernehmen und dir bei einer Störung eine Mail
schicken. In deinem Fork unter *Settings → Secrets and variables → Actions →
Variables* die Variable `MONITOR_URL` mit deiner Adresse anlegen. GitHub schaltet
solche Zeitpläne ab, wenn im Repository 60 Tage lang nichts passiert.

### Passwörter

Die Zugangsdaten gelten für zwei getrennte Konten:

| Konto | wofür | Passwort ändern |
|---|---|---|
| Website | Flohmärkte anlegen | auf der Login-Seite *Link per Mail schicken* |
| Verwaltung (`https://<Domain>/_/`) | Datenbank, Sicherungen | dort oben rechts. **Danach** auch in `/opt/heimatradar/agents/.env` bei `HR_SU_PASSWORD` eintragen und `heimatradar neustart` ausführen, sonst kann sich der Agent nicht mehr anmelden |

### Eigene Domains für einzelne Orte

Ein Flohmarkt kann zusätzlich eine eigene Adresse bekommen, etwa
`flohmarkt.bendorf.de`. Der Webserver ist darauf vorbereitet, siehe
[Anleitung](flohmaerkte-verwalten.md#eine-eigene-domain-für-einen-ort). Installationen von
vor Januar 2027 brauchen dafür einmal `heimatradar update` und danach
`heimatradar setup`.

### Der Befehl `heimatradar`

| Befehl | Wirkung |
|---|---|
| `heimatradar status` | Dienste, Erreichbarkeit, Adressen |
| `heimatradar logs [pocketbase\|agent\|ajna-api\|caddy]` | Protokoll live (Strg+C beendet) |
| `heimatradar update` | neue Version holen, bauen, Dienste neu starten. Vorher eine Sicherung anlegen |
| `heimatradar setup` | Einrichtung erneut durchlaufen — zum Nachtragen von SMTP oder Google-Schlüssel |
| `heimatradar neustart` | alle Dienste neu starten |
| `heimatradar zugangsdaten` | Superuser-Zugang anzeigen (root) |

Ohne SMTP stehen die Annehmen/Ablehnen-Links im Protokoll des Agenten:
`heimatradar logs agent`.

## Was wo liegt

| Pfad | Inhalt |
|---|---|
| `/opt/heimatradar` | HeimatRadar (Git-Klon); Website unter `pocketbase/pb_public`, Agent unter `agents/` |
| `/opt/heimatradar/pocketbase/pb_data` | Datenbank, Sicherungen (`backups/`), hochgeladene Dateien |
| `/opt/heimatradar/pocketbase/pb_public/<ort>/` | Seiten der einzelnen Flohmärkte; erzeugt der Agent |
| `/opt/heimatradar/agents/.env` | Zugangsdaten des Agenten (Superuser, Google, SMTP); nur für `heimatradar` lesbar |
| `/opt/heimatradar/ajna` | Ajna (Git-Klon): nur Web-Client und Backend für `ajna.<Domain>`. Ajnas Schema und Regeln liegen unter `pocketbase/` |
| `/etc/caddy/Caddyfile` | Webserver; erzeugt aus `deploy/Caddyfile.template` |
| `/etc/systemd/system/heimatradar-*.service` | die Dienste; erzeugt aus `deploy/*.service` |
| `/root/heimatradar-zugangsdaten.txt` | Superuser-Zugang |

PocketBase und das Ajna-Backend binden nur an `127.0.0.1`; nach außen spricht
allein Caddy. Die tägliche Sicherung (3 Uhr, sieben Stück) liegt in
`pb_data/backups` und lässt sich in der Verwaltung unter *Settings → Backups*
wiederherstellen oder herunterladen. Lade regelmäßig eine herunter: Fällt der Server
aus, sind auch die Sicherungen darauf weg.

## Der Ajna-Client

Unter `ajna.<Domain>` liegt Ajnas eigener Web-Client (Karte, Editor, AR). Er
ist für die Verwaltung gedacht: Wer die Adresse aufruft, landet auf einer
Anmeldeseite und kommt nur als Superuser hinein. Das regelt die Instanz-
Einstellung `client.access` (Ajna: [docs/betrieb.md](https://github.com/blckwngd/Ajna/blob/main/docs/betrieb.md),
„Zugang zum Web-Client“). Wer den Client nicht braucht, lässt die Subdomain im
Assistenten leer oder setzt `HR_OHNE_AJNA=1` vor dem Installer — dann entfallen
Klon, Build und ein Dienst.

## Ohne Rückfragen (Automatisierung, Tests)

Der Assistent nimmt Antworten aus einer JSON-Datei; fehlende Werte sind
Vorgaben:

```bash
cat > antworten.json <<'EOF'
{ "domain": "flohmarkt.example.org", "ajnaDomain": "ajna.flohmarkt.example.org",
  "adminEmail": "du@example.org",
  "googleKey": "", "smtpHost": "", "los": true }
EOF
HR_ANTWORTEN=$PWD/antworten.json bash install.sh
```

Weitere Umgebungsvariablen: `HR_QUELLE` / `AJNA_QUELLE` (Git-URL oder lokaler
Pfad), `HR_ZWEIG` (Branch), `POCKETBASE_VERSION`. Alle Schlüssel der
Antwortdatei stehen im Kopf von `tools/installer.mjs`.

## Wenn etwas nicht klappt

- **Kein Zertifikat, Seite nicht erreichbar:** `heimatradar logs caddy`. Meist
  zeigt die Domain noch nicht auf den Server oder Port 80/443 ist zu.
- **Stände ohne Kartenpin:** kein oder ungültiger Google-Schlüssel —
  `heimatradar setup` und Schritt 3 nachtragen; der Agent holt fehlende
  Koordinaten beim nächsten Start nach.
- **Keine Mails:** `heimatradar logs agent` zeigt „DRY-RUN“, wenn kein SMTP
  gesetzt ist. Die Passwort-Mail an Teilnehmende verschickt PocketBase selbst —
  dessen SMTP steht in der Verwaltung unter *Settings → Mail settings* (der
  Assistent trägt beide gleich ein).
- **Agent meldet sich nicht an:** Passwort der Verwaltung geändert? Siehe
  [Passwörter](#passwörter).
- **„Dafür fehlt dir die Berechtigung“ beim Anlegen:** Das Konto gehört nicht zu
  den Betreibern. `heimatradar logs agent` zeigt beim Start, ob es welche gibt.
- **Alles auf Anfang:** Dienste stoppen, `/opt/heimatradar/pocketbase/pb_data`
  wegkopieren oder löschen, Installer erneut ausführen.
