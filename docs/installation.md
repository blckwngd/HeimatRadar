# Installation auf einem eigenen Server

Der schnellste Weg zu einer laufenden HeimatRadar-Installation: ein kleiner
Linux-Server (Debian oder Ubuntu, etwa ein VPS für wenige Euro im Monat), eine
Domain, ein Befehl. Alles andere macht der Installer.

## Was du brauchst

| | wofür | Hinweis |
|---|---|---|
| **Linux-Server** mit Debian 12 oder Ubuntu 22.04+ | alles läuft dort | root-Zugang (SSH), 1 GB RAM genügt |
| **Domain**, die auf den Server zeigt | HTTPS, Freigabe-Links, Standortabfrage | A-Eintrag beim Domain-Anbieter auf die IP des Servers; Ports 80 und 443 offen |
| **E-Mail-Adresse** der Verwaltung | Anmeldename, Benachrichtigungen | |
| optional: **Google-Maps-API-Schlüssel** | Kartenpins aus Adressen | „Geocoding API“ aktivieren, siehe [Konfiguration](konfiguration.md) |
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
   `/opt/heimatradar`, Ajna nach `/opt/heimatradar/ajna`.
3. **PocketBase** (Datenbank + API, eine einzige Datei) und die Abhängigkeiten
   des Agenten und des Ajna-Clients.
4. **Einrichtungsassistent** — fünf Fragen mit Erklärtext:

| Schritt | Frage | Was passiert damit |
|---|---|---|
| 1 | Domain (und Subdomain für den Ajna-Client, Vorgabe `ajna.<Domain>`) | Caddy holt die Zertifikate, PocketBase kennt seine öffentliche Adresse |
| 2 | E-Mail-Adresse der Verwaltung | Superuser-Login (Passwort wird erzeugt), Empfänger der Benachrichtigungen |
| 3 | Postleitzahl, Ort, Land | Adressvervollständigung bei der Anmeldung; die Kartenmitte wird daraus bestimmt |
| 4 | Google-Maps-Schlüssel (optional) | Kartenpins; wird mit einer echten Abfrage geprüft |
| 5 | SMTP (optional) | Benachrichtigung, Bestätigung, Passwort-Mail; Verbindung wird geprüft |

Nach einer Zusammenfassung richtet der Assistent alles ein: Konfiguration,
Datenbank mit Superuser, drei Dienste (`heimatradar-pocketbase`,
`heimatradar-agent`, `heimatradar-ajna-api`), Caddy, den Befehl `heimatradar`
und die Instanz-Einstellungen (Adresse, Mailversand, Proxy-Vertrauen, tägliche
Sicherung, Ajna-Client nur für Superuser).

Am Ende stehen die **Zugangsdaten** auf dem Bildschirm und in
`/root/heimatradar-zugangsdaten.txt` (nur für root lesbar). Anmeldename ist
die E-Mail-Adresse, das Passwort ist zufällig erzeugt. Du kannst es in der
Verwaltung (`https://<Domain>/_/`) ändern — trage es dann auch in
`/opt/heimatradar/agents/.env` bei `HR_SU_PASSWORD` ein und starte den
Agenten neu (`heimatradar neustart`), sonst kann er sich nicht mehr anmelden.

## Danach: der Befehl `heimatradar`

| Befehl | Wirkung |
|---|---|
| `heimatradar status` | Dienste, Erreichbarkeit, Adressen |
| `heimatradar logs [pocketbase\|agent\|ajna-api\|caddy]` | Protokoll live (Strg+C beendet) |
| `heimatradar update` | neue Version holen, bauen, Dienste neu starten |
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
| `/opt/heimatradar/pocketbase/pb_hooks/config.js` | Veranstaltung, Kartenmitte, Sprachen — siehe [Konfiguration](konfiguration.md) |
| `/opt/heimatradar/agents/.env` | Zugangsdaten des Agenten (Superuser, Google, SMTP); nur für `heimatradar` lesbar |
| `/opt/heimatradar/ajna` | Ajna (Git-Klon): Web-Client und Backend für `ajna.<Domain>` |
| `/etc/caddy/Caddyfile` | Webserver; erzeugt aus `deploy/Caddyfile.template` |
| `/etc/systemd/system/heimatradar-*.service` | die Dienste; erzeugt aus `deploy/*.service` |
| `/root/heimatradar-zugangsdaten.txt` | Superuser-Zugang |

PocketBase und das Ajna-Backend binden nur an `127.0.0.1`; nach außen spricht
allein Caddy. Die tägliche Sicherung (3 Uhr, sieben Stück) liegt in
`pb_data/backups` und lässt sich in der Verwaltung unter *Settings → Backups*
wiederherstellen oder herunterladen.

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
  "adminEmail": "orga@example.org", "plz": "56567", "ort": "Neuwied", "land": "Deutschland",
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
  `heimatradar setup` und Schritt 4 nachtragen; der Agent holt fehlende
  Koordinaten beim nächsten Start nach.
- **Keine Mails:** `heimatradar logs agent` zeigt „DRY-RUN“, wenn kein SMTP
  gesetzt ist. Die Passwort-Mail an Teilnehmende verschickt PocketBase selbst —
  dessen SMTP steht in der Verwaltung unter *Settings → Mail settings* (der
  Assistent trägt beide gleich ein).
- **Agent meldet sich nicht an:** Passwort in der Verwaltung geändert? Siehe
  oben, `agents/.env` nachziehen.
- **Alles auf Anfang:** Dienste stoppen, `/opt/heimatradar/pocketbase/pb_data`
  wegkopieren oder löschen, Installer erneut ausführen.
