# HeimatRadar

Ein Werkzeug zur Organisation **dezentraler Hof- und Gartenflohmärkte**:
Anwohner:innen melden ihren Stand an, die Organisator:innen geben ihn frei,
und Besucher:innen finden alle Stände auf einer interaktiven Karte.

## Funktionen

- **Anmeldung** von Ständen (Adresse, Angebot, Kontaktdaten) – ohne Konto; der
  Bearbeiten-Link aus der Bestätigungsmail ist der Schlüssel
- **Interaktive Karte** mit allen freigegebenen Ständen – aktualisiert sich
  live, ohne Neuladen
- **Freigabe per E-Mail**: Organisator:innen erhalten zu jedem neuen Eintrag
  eine Mail mit einem *Annehmen*- und einem *Ablehnen*-Link
- **Automatische Kartenpins** durch Geocodierung der Adressen
- **Mehrsprachig** (Deutsch/Englisch), **Druckansicht** mit QR-Code
- Teilnehmende sehen ihre Stände unter **Konto**, können sie **selbst bearbeiten**,
  zurückziehen und das Konto samt Ständen löschen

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

## Installation auf einem eigenen Server (empfohlen)

Für einen Linux-Server (Debian oder Ubuntu, z. B. ein kleiner VPS) gibt es einen
Installer, der alles in einem Durchgang einrichtet. Auf dem Server als root:

```bash
curl -fsSL https://raw.githubusercontent.com/blckwngd/HeimatRadar/main/install.sh | sudo bash
```

Der Installer besorgt Node.js, Caddy (Webserver mit automatischem HTTPS) und
PocketBase, legt den Code unter `/opt/heimatradar` ab und startet dann einen
**Einrichtungsassistenten** mit fünf Fragen: Domain, E-Mail-Adresse der
Verwaltung, Veranstaltungsort, Google-Maps-Schlüssel (optional), Mailversand
(optional). Jeder Schritt erklärt, wozu die Angabe dient und was ohne sie
fehlt. Danach laufen PocketBase, der Agent und Caddy als Dienste, die beim
Neustart des Servers von selbst wieder starten.

Was du vorher brauchst:

- eine **Domain**, die auf den Server zeigt (A-Eintrag beim Domain-Anbieter);
  Ports 80 und 443 müssen erreichbar sein. Ohne Domain läuft alles nur über
  die IP-Adresse und ohne HTTPS — zum Ausprobieren in Ordnung, für den Betrieb
  nicht (die Freigabe-Links funktionieren im Browser nur über HTTPS).
- optional eine zweite Subdomain (Vorgabe `ajna.<deine Domain>`) für **Ajnas
  eigenen Web-Client**. Er ist nur für die Verwaltung gedacht und deshalb
  standardmäßig nur nach Anmeldung als Superuser erreichbar (Instanz-
  Einstellung `client.access`, siehe Ajnas `docs/betrieb.md`).

Am Ende zeigt der Assistent die **Zugangsdaten** für die Verwaltung
(`https://<Domain>/_/`): Anmeldename ist deine E-Mail-Adresse, das Passwort
wird zufällig erzeugt und liegt zusätzlich in `/root/heimatradar-zugangsdaten.txt`.
Du kannst es in der Verwaltung ändern; trage es dann auch in `agents/.env` ein.

Danach gibt es den Befehl `heimatradar`:

| Befehl | Wirkung |
|---|---|
| `heimatradar status` | Dienste, Erreichbarkeit, Adressen |
| `heimatradar logs [pocketbase\|agent\|ajna-api\|caddy]` | Protokoll live |
| `heimatradar update` | neue Version holen, bauen, Dienste neu starten |
| `heimatradar setup` | Einrichtung erneut durchlaufen (z. B. SMTP nachtragen) |
| `heimatradar neustart` | alle Dienste neu starten |
| `heimatradar zugangsdaten` | Superuser-Zugang anzeigen |

Der Installer lässt sich gefahrlos wiederholen: Vorhandenes wird aktualisiert,
die bisherigen Antworten stehen als Vorgabe. Für Tests und automatisierte
Installationen nimmt er Antworten aus einer Datei (`HR_ANTWORTEN=antworten.json`,
Schlüssel siehe Kopf von `tools/installer.mjs`) und den Code aus einem
lokalen Pfad (`HR_QUELLE`, `AJNA_QUELLE`).

---

## Installation von Hand – Schritt für Schritt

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
- `event_plz`, `event_ort`, `event_land` – Ort der Veranstaltung
- `initial_coords`, `initial_zoom` – Startausschnitt der Karte
- `requireEntryValidation` – müssen Einträge erst freigegeben werden, bevor sie
  öffentlich erscheinen? (`true`/`false`)

> Nach Änderungen an `config.js` PocketBase einmal neu starten.

**Anmeldung ohne Login und E-Mail-Pflicht** stehen nicht in `config.js`, sondern
an einer Stelle: in den Einstellungen der Ajna-Instanz (Verwaltung → Collections
→ `settings`). Zwei Datensätze, beide öffentlich lesbar (`public` angehakt), das
Formular liest sie beim Aufruf:

| Schlüssel | Vorgabe | Wirkung |
|---|---|---|
| `signup.guests` | `true` | Stände dürfen ohne Login angemeldet werden |
| `signup.require_email` | `true` | E-Mail-Adresse ist Pflicht; bei `false` optional (ohne Adresse ist ein Eintrag nur auf dem Gerät der Anmeldung bearbeitbar) |

Die Datensätze legt die Migration an; fehlen sie, gelten die Vorgaben. Der
Agent zeigt die geltende Regel beim Start, `npm run setup` in Schritt 2.

### 4. Agent einrichten (Geocodierung + Mails)
Der Agent ist ein kleiner Dienst, der neue Einträge geocodiert, die Organisator:innen
benachrichtigt und freigegebene Stände öffentlich schaltet.
```bash
cd agents
npm install
npm run setup
```
Der Einrichtungsassistent fragt alles Nötige ab und **prüft es gleich mit**: ob
PocketBase erreichbar ist, ob der Superuser-Login stimmt, ob das Ajna-Schema
vorhanden ist, ob der Google-Key funktioniert (mit einer echten Testabfrage) und
ob der Mailserver eine Verbindung annimmt. Auf Wunsch verschickt er eine Testmail.

Zwei Dinge nimmt er dir dabei ab:

- Das **Admin-Token** erzeugt er auf Wunsch zufällig. Damit signiert der Agent die
  *Annehmen*/*Ablehnen*-Links in der Benachrichtigungs-Mail und prüft sie beim
  Klick selbst – der Server kennt das Geheimnis nicht.
- **PLZ/Ort** übernimmt er als Vorgabe aus `config.js`, damit Agent und Website
  nicht auseinanderlaufen.

Ein späterer Aufruf von `npm run setup` übernimmt die bisherigen Werte als
Vorgabe – zum Nachziehen einzelner Einstellungen genügt also Enter-Drücken.
Wer lieber von Hand konfiguriert, kopiert `.env.example` nach `.env`.

Starten:
```bash
npm start
```
> Ohne SMTP erscheinen die *Annehmen*/*Ablehnen*-Links direkt in der Agent-Konsole –
> praktisch zum Testen ohne Mailversand.

### 5. Fertig
- **Karte:** `http://127.0.0.1:8090/karte.html`
- **Aushang zum Ausdrucken:** `http://127.0.0.1:8090/druck.html`
- **Anmeldung:** `http://127.0.0.1:8090/registrierung.html`
- **Konto** (eigene Stände, Löschen): `http://127.0.0.1:8090/konto.html`
- **Administration:** `http://127.0.0.1:8090/_/`

Die alten Adressen ohne `.html` (auch `/de/karte` und `/karte?print`) leiten
weiter — bereits gedruckte Flyer und QR-Codes funktionieren also weiter.

---

## So läuft ein Eintrag durch

1. Teilnehmende füllen das **Anmeldeformular** aus. Dabei entsteht ein
   Gastkonto bei Ajna; die Seite zeigt einen Link zum **späteren Bearbeiten**.
   Mit E-Mail-Adresse verschickt PocketBase außerdem sofort eine Mail, mit der
   die Person ein eigenes Passwort vergibt (dafür braucht die Instanz SMTP).
2. Der **Agent** geocodiert die Adresse und schickt den Organisator:innen eine
   Mail mit **Annehmen** / **Ablehnen**.
3. Bei **Annehmen** erscheint der Stand auf der Karte; die teilnehmende Person
   erhält eine Bestätigungsmail.
4. Bei **Ablehnen** wird der Eintrag samt Gastkonto gelöscht.

---

## Update von der Vorgängerversion (Stand bis Juni 2026)

Die Vorgängerversion hatte ein eigenes Schema (`dorfflohmarkt`, Sicht `staende`),
serverseitig gerenderte Seiten und PocketBase 0.23. Ein Update ist möglich, ohne
dass Teilnehmende etwas merken: Die alten Adressen (auch auf Flyern und
QR-Codes) und die Bearbeiten-Links (E-Mail + Schlüssel) funktionieren weiter.
Der alte Stand bleibt als Tag `legacy-ssr-2026-06` erreichbar.

1. **Sicherung:** den Ordner `pocketbase/pb_data` kopieren.
2. **PocketBase 0.36.x** besorgen (die Datei liegt nicht mehr im Repo) und in
   `pocketbase/` ablegen. PocketBase hebt die Datenbank beim ersten Start
   selbst auf den neuen Stand.
3. `git pull`, dann PocketBase starten. Zwei Migrationen laufen: Die erste
   macht Kontonamen eindeutig (leere bekommen `gast-…`, doppelte einen
   Zusatz), die zweite legt Ajnas Collections an. Die alten Collections
   bleiben unangetastet, es geht nichts verloren.
4. Agent einrichten und starten (Schritt 4 oben). Google-Key, Empfänger der
   Benachrichtigung und SMTP gehören jetzt in `agents/.env`; die alten
   `config.js`-Schlüssel `google_maps_api_key`, `admin_token`, `mail_*`,
   `allowAnonymousEntries` und `require_email` werden nicht mehr gelesen (die
   letzten beiden sind jetzt Einstellungen der Instanz, siehe „Konfiguration").
5. Alte Stände übernehmen:
   ```bash
   node tools/migrate-legacy.mjs            # Probelauf: zeigt, was passieren würde
   node tools/migrate-legacy.mjs --apply    # übernehmen
   ```
   Je Stand entsteht ein Ajna-Objekt mit dem alten Konto als Besitzer:in,
   Kontaktdaten wandern ans Konto, bereits freigegebene Stände sind sofort
   wieder auf der Karte. Das Werkzeug meldet sich dafür als jedes Konto mit
   dem alten Schlüssel an; wo das nicht klappt, meldet es den Stand als
   „manuell“ und lässt ihn stehen. Ein zweiter Lauf überspringt Übernommenes.
6. Karte prüfen. Danach dürfen `dorfflohmarkt` und `staende` in der
   Verwaltung gelöscht werden.

Was sich außerdem ändert: `i18n/de.json` und `en.json` gibt es nicht mehr —
eigene Formulierungen gehören nach `lang/de.js` (Vorlage `de.example.js`),
Übersetzungen nach `lang/en.js` (siehe „Anpassen“). Die Mail-Texte stehen
im Agenten.

---

## Anpassen

- **Deutsche Texte umformulieren** (Datum im Titel, eigener Datenschutzhinweis …):
  `pocketbase/pb_public/inc/heimatradar/lang/de.js` anlegen — Original-Satz →
  neuer Satz, Vorlage ist `lang/de.example.js`. Das HTML bleibt unberührt.
  Danach im Ordner `agents/` einmal `npm run build` aufrufen (oder den Agenten
  neu starten, der macht es von selbst).
- **Übersetzungen:** `pocketbase/pb_public/inc/heimatradar/lang/en.js` — der
  deutsche Satz ist der Schlüssel. Ein fehlender Eintrag ist kein Fehler, dann
  steht dort Deutsch; `npm run build` warnt, was noch fehlt.
- **Aussehen der Veranstaltung** (Ort, Startausschnitt, Sprachen, Clustering):
  `pocketbase/pb_hooks/config.js`. Auch hier erzeugt `npm run build` die
  Website-Konfiguration daraus neu.
- **Mail-Texte:** derzeit im Agent (`agents/heimatradar-bridge.mjs`)
- **Eigene Daten löschen/bearbeiten:** jederzeit im Admin-Dashboard unter `…/_/`

---

## Die Website getrennt hosten (optional)

Das Frontend ist eine **statische Website** — HTML, CSS und JavaScript, kein
Server-Rendering. Normalerweise liefert PocketBase sie einfach mit aus, es gibt
also nichts zu tun. Du kannst den Ordner `pocketbase/pb_public/` aber auch auf
jeden beliebigen Webspace, ein CDN oder GitHub Pages kopieren:

1. Ordner hochladen.
2. Dort in `config.json` bei `pocketbase_uri` die öffentliche Adresse deiner
   PocketBase eintragen (leer = dieselbe Adresse wie die Website).

Damit laufen Website und Datenhaltung getrennt. Der Ajna-Server braucht dafür
**keine HeimatRadar-Routen**: Die Anmeldung legt über die normale Ajna-API ein
Konto und den Stand an; *Annehmen*/*Ablehnen* schickt `freigabe.html` als
Kommando über Ajnas generische Agent-Route (`/api/agents/heimatradar/command`)
an den Agenten, der den signierten Link selbst prüft. HeimatRadar läuft damit
auf jeder Ajna-Instanz ab Stand September 2026 – eigene Hooks sind nur noch
für die Weiterleitungen alter Adressen da.

---

## Für Entwickler:innen: Wie die Seiten entstehen

`pocketbase/pb_public/*.html` ist **erzeugt**, nicht gepflegt. Quelle sind die
Vorlagen in `frontend/`:

```bash
node tools/build-pages.mjs           # Seiten + config.json erzeugen
node tools/build-pages.mjs --check   # nur prüfen (Exit 1 = veraltet)
```

Die Vorlagen enthalten fertiges **Deutsch**, und der deutsche Satz ist zugleich
der Übersetzungsschlüssel — Ajnas i18n-Modell (`client/core/i18n.js`, per
Sync-Skript wortgleich als `inc/heimatradar/vendor/i18n.js` übernommen).
Deshalb stehen die Seiten ohne JavaScript sauber auf Deutsch da und flackern
beim Laden nicht; `inc/heimatradar/i18n.js` tauscht nur, wenn jemand eine
andere Sprache wählt, und holt sich dafür `lang/en.js`. Der Generator setzt
Bausteine ein, wendet `lang/de.js` an (falls vorhanden) und warnt, welche
Sätze der Seiten in `lang/en.js` fehlen. Ein kaputter Baustein lässt ihn
abbrechen, **ohne** etwas zu schreiben — halb aktualisierte Seiten gibt es
also nicht.

In den Vorlagen:

| Schreibweise | Wirkung |
|---|---|
| `<h1 data-i18n>Willkommen …</h1>` | Inhalt übersetzbar; Schlüssel = sichtbarer Text |
| `<input placeholder="Nr." data-i18n-attr="placeholder">` | Attribut übersetzbar; Schlüssel = deutscher Wert |
| `<th data-i18n="Spalte: Stände">Stände</th>` | ausdrücklicher Schlüssel, wenn derselbe Text an anderer Stelle anders übersetzt wird |
| `<!--#include nav-->` | Baustein aus `frontend/_partials/nav.html` |

Enthält eine Übersetzung HTML-Auszeichnung, wird sie als HTML eingesetzt;
reiner Text wird escaped. Im Browser listet `ajnaFehlendeTexte()` auf, was
unübersetzt angezeigt wurde — auch JS-gebaute Texte, die der Generator nicht
sieht; `ajnaSprache('en')` schaltet um.

---

## Für Entwickler:innen: Ajna-Bibliothek aktualisieren

HeimatRadar baut auf [Ajna](https://github.com/blckwngd/Ajna) auf und hält
Kopien von dessen Client-Bibliothek und Server-Hooks — alle **erzeugt, nicht
gepflegt**:

| Kopie | Wofür |
|---|---|
| `agents/vendor/ajna/` | ESM für den Node-Agenten, wortgleich zur Quelle |
| `pocketbase/pb_public/inc/heimatradar/AjnaClient.js` | Browser-Port; nutzt das globale `PocketBase` aus `pocketbase.umd.js`, damit die Seiten ohne Build-Schritt auskommen |
| `pocketbase/pb_public/inc/heimatradar/vendor/i18n.js` | Ajnas i18n-Modul, wortgleich (ESM für `<script type="module">`) |
| `pocketbase/pb_hooks/*.js` (außer `frontend.pb.js`, `config*.js`) | Ajnas Server-Hooks für den Eigenbetrieb, wortgleich |

Aktualisiert werden sie mit dem Ajna-Repo als Nachbarordner:

```bash
node tools/sync-ajna-lib.mjs           # übernehmen
node tools/sync-ajna-lib.mjs --check   # nur prüfen (Exit 1 = veraltet)
AJNA_SRC=../anderer-pfad node tools/sync-ajna-lib.mjs
```

Jede erzeugte Datei nennt im Kopf den Ajna-Commit, aus dem sie stammt. Ändert
Ajna eine der wenigen Stellen, die der Browser-Port anpassen muss, bricht das
Skript mit einer Erklärung ab — statt still eine kaputte Datei zu schreiben.
Änderungen gehören deshalb in die Ajna-Quelle, nicht in die Kopien.

**Schema für den Eigenbetrieb:** Ajnas Migrationskette ist nicht aus dem Leeren
abspielbar. Deshalb liegt in `pocketbase/pb_migrations/` ein **Abzug** des
fertigen Ajna-Schemas als eine einzige Migration, erzeugt von einer laufenden
Ajna-Instanz mit dem Zugang aus `agents/.env`:

```bash
node tools/snapshot-ajna-schema.mjs
```

Hooks und Abzug gehören zusammen nachgezogen, wenn Ajna sich ändert. Wer
HeimatRadar gegen eine fremde Ajna-Instanz betreibt, braucht beides nicht —
dann zählt nur `pocketbase_uri` in `config.js`.

---

## Lizenz
MIT – siehe [LICENSE](LICENSE).
