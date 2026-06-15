# HeimatRadar

Ein Werkzeug zur Organisation **dezentraler Hof- und Gartenflohmärkte**:
Anwohner:innen melden ihren Stand an, die Organisator:innen geben ihn frei,
und Besucher:innen finden alle Stände auf einer interaktiven Karte.

## Funktionen

- **Anmeldung** von Ständen (Adresse, Angebot, Kontaktdaten)
- **Interaktive Karte** mit allen freigegebenen Ständen – aktualisiert sich
  live, ohne Neuladen
- **Freigabe per E-Mail**: Organisator:innen erhalten zu jedem neuen Eintrag
  eine Mail mit einem *Annehmen*- und einem *Ablehnen*-Link
- **Automatische Kartenpins** durch Geocodierung der Adressen
- **Mehrsprachig** (Deutsch/Englisch), **Druckansicht** mit QR-Code
- Teilnehmende können ihren Eintrag später **selbst bearbeiten** (Login)

---

## Was du brauchst

| | wofür | woher |
|---|---|---|
| **PocketBase 0.36.x** | Datenbank + Webserver (eine einzige Datei) | https://pocketbase.io/docs/ |
| **Node.js 18+** | für den Hintergrund-Dienst („Agent") | https://nodejs.org/ |
| **Google-Maps-API-Key** | Geocodierung (Kartenpins) – „Geocoding API" aktivieren | https://console.cloud.google.com/ |
| **SMTP-Zugang** | Mailversand (Benachrichtigung & Bestätigung) | dein Mail-Anbieter |

> Google-Key und SMTP sind nur für den vollen Betrieb nötig. Zum **Ausprobieren**
> kannst du beide weglassen – dann entfallen die Kartenpins, und Mails werden
> nur in der Konsole angezeigt (siehe Schritt 4).

---

## Installation – Schritt für Schritt

### 1. PocketBase besorgen
Lade die passende PocketBase-Datei herunter und lege sie in den Ordner `pocketbase/`:
- **Windows:** `pocketbase/pocketbase.exe`
- **Linux/macOS:** `pocketbase/pocketbase`

### 2. PocketBase starten
```bash
cd pocketbase
./pocketbase serve            # Windows:  pocketbase.exe serve
```
Beim ersten Start legt PocketBase die Datenbank samt aller Tabellen automatisch
an. Öffne die angezeigte Admin-Adresse (z. B. `http://127.0.0.1:8090/_/`) und
erstelle ein **Administrator-Konto**.

### 3. Konfiguration anlegen
Kopiere die Beispiel-Konfiguration und passe sie an:
```bash
# im Ordner pocketbase/pb_hooks/
copy config.example.js config.js      # Linux/macOS:  cp config.example.js config.js
```
Wichtige Werte in `config.js`:
- `admin_token` – ein selbst gewähltes Geheimwort (schützt die Freigabe-Links)
- `event_plz`, `event_ort`, `event_land` – Ort der Veranstaltung
- `initial_coords`, `initial_zoom` – Startausschnitt der Karte
- `allowAnonymousEntries` – dürfen Stände ohne Login angemeldet werden? (`true`/`false`)
- `requireEntryValidation` – müssen Einträge erst freigegeben werden, bevor sie
  öffentlich erscheinen? (`true`/`false`)

> Nach Änderungen an `config.js` PocketBase einmal neu starten.

### 4. Agent einrichten (Geocodierung + Mails)
Der Agent ist ein kleiner Dienst, der neue Einträge geocodiert, die Organisator:innen
benachrichtigt und freigegebene Stände öffentlich schaltet.
```bash
cd agents
copy .env.example .env                # Linux/macOS:  cp .env.example .env
npm install
```
Trage in `agents/.env` ein:
- `HR_SU_EMAIL`, `HR_SU_PASSWORD` – dein Administrator-Konto aus Schritt 2
- `GOOGLE_MAPS_API_KEY` – dein Google-Key (leer = keine Kartenpins)
- `ADMIN_EMAIL` – Empfänger der Benachrichtigung über neue Stände
- `ADMIN_TOKEN` – **dasselbe Geheimwort** wie `admin_token` in `config.js`
- `SMTP_*` – dein Mailserver (leer = Mails werden nur in der Konsole angezeigt)

Starten:
```bash
npm start
```
> Ohne SMTP erscheinen die *Annehmen*/*Ablehnen*-Links direkt in der Agent-Konsole –
> praktisch zum Testen ohne Mailversand.

### 5. Fertig
- **Karte:** `http://127.0.0.1:8090/karte`
- **Anmeldung:** `http://127.0.0.1:8090/registrierung`
- **Administration:** `http://127.0.0.1:8090/_/`

---

## So läuft ein Eintrag durch

1. Teilnehmende füllen das **Anmeldeformular** aus.
2. Der **Agent** geocodiert die Adresse und schickt den Organisator:innen eine
   Mail mit **Annehmen** / **Ablehnen**.
3. Bei **Annehmen** erscheint der Stand auf der Karte; die teilnehmende Person
   erhält eine Bestätigungsmail mit einem Link zum **späteren Bearbeiten**.
4. Bei **Ablehnen** wird der Eintrag gelöscht.

---

## Anpassen

- **Oberflächentexte / Übersetzungen:** `pocketbase/pb_public/i18n/de.json` und `en.json`
- **Mail-Texte:** derzeit im Agent (`agents/heimatradar-bridge.mjs`)
- **Eigene Daten löschen/bearbeiten:** jederzeit im Admin-Dashboard unter `…/_/`

---

## Lizenz
MIT – siehe [LICENSE](LICENSE).
