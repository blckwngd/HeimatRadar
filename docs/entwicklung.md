# Für Entwickler:innen

## Aufbau

```
frontend/            Vorlagen der Seiten (Deutsch, mit Übersetzungsmarkern) → erzeugt pocketbase/pb_public/*.html
pocketbase/
  pb_public/         die Website (statisch); inc/heimatradar/ = eigener Code, Ajna-Browser-Port, Sprachdateien
  pb_hooks/          Ajnas Server-Hooks (erzeugte Kopien) + frontend.pb.js (Weiterleitungen) + config.js
  pb_migrations/     Ajna-Schema als Abzug + HeimatRadars eigene Migrationen (Eigenbetrieb)
agents/              der Agent (Node), Einrichtungsassistent, Ajna-Bibliothek (erzeugte Kopie)
tools/               Generatoren: Seiten, Ajna-Sync, Schema-Abzug, Legacy-Übernahme, Server-Installer
deploy/              Vorlagen für Dienste, Caddy und den heimatradar-Befehl
docs/                diese Dokumente
```

HeimatRadar hat **keinen eigenen Server-Code**: Alles, was serverseitig
passiert, ist Ajna (PocketBase + Ajnas Hooks). Die Anwendung besteht aus einer
statischen Website und einem Agenten, der als Superuser an der Instanz hängt.
Wie Ajna Objekte, Rechte, Realtime und Agenten denkt:
[github.com/blckwngd/Ajna](https://github.com/blckwngd/Ajna).

## Wie die Seiten entstehen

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
andere Sprache wählt, und holt sich dafür `lang/<code>.js`. Der Generator setzt
Bausteine ein, wendet `lang/de.js` an (falls vorhanden) und warnt, welche
Sätze der Seiten in den Sprachdateien fehlen. Ein kaputter Baustein lässt ihn
abbrechen, **ohne** etwas zu schreiben — halb aktualisierte Seiten gibt es
also nicht.

In den Vorlagen:

| Schreibweise | Wirkung |
|---|---|
| `<h1 data-i18n>Willkommen …</h1>` | Inhalt übersetzbar; Schlüssel = sichtbarer Text |
| `<input placeholder="Nr." data-i18n-attr="placeholder">` | Attribut übersetzbar; Schlüssel = deutscher Wert; mehrere mit Leerzeichen trennen |
| `<th data-i18n="Spalte: Stände">Stände</th>` | ausdrücklicher Schlüssel, wenn derselbe Text an anderer Stelle anders übersetzt wird |
| `<!--#include nav-->` | Baustein aus `frontend/_partials/nav.html` |

Enthält eine Übersetzung HTML-Auszeichnung, wird sie als HTML eingesetzt;
reiner Text wird escaped. Im Browser listet `ajnaFehlendeTexte()` auf, was
unübersetzt angezeigt wurde — auch JS-gebaute Texte, die der Generator nicht
sieht; `ajnaSprache('en')` schaltet um.

**Neue Sprache:** `lang/en.js` als `lang/<code>.js` kopieren, die Werte
übersetzen, den Code in `config.js` unter `languages` eintragen und die Seiten
neu erzeugen. Kennt die Sprache mehrere Mehrzahlformen, bekommt jede einen
Eintrag: `Stände (few)`, `Stände (many)`, `Stände (other)`.
`tools/lang.test.mjs` vergleicht jede Sprachdatei mit `lang/en.js`: gleiche
Sätze, gleiche Platzhalter, gleiche Links.

## Ajna-Bibliothek und Hooks aktualisieren

HeimatRadar hält Kopien von Ajnas Client-Bibliothek und Server-Hooks — alle
**erzeugt, nicht gepflegt**:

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

## Lokal ausprobieren

Eine Wegwerf-Instanz aus dem Leeren (PocketBase-Binary in `pocketbase/`):

```bash
cd pocketbase
./pocketbase superuser upsert du@example.org geheim --dir ../tmp/pb_data --migrationsDir ./pb_migrations --hooksDir ./pb_hooks
./pocketbase serve --http=127.0.0.1:8090 --dir ../tmp/pb_data --migrationsDir ./pb_migrations --hooksDir ./pb_hooks --publicDir ./pb_public
```

Dann `cd agents && npm install && npm run setup && npm start`. Ohne Google-Key
und SMTP läuft alles, nur ohne Pins und mit Mails im Protokoll.

Der Server-Installer lässt sich in einem Container mit systemd durchspielen
(Debian 12, `--privileged`, Repos per Bind-Mount, Antworten aus
`HR_ANTWORTEN`); die Umgebungsvariablen stehen im Kopf von `install.sh`.

## Ajnas Tests

Änderungen an Ajnas Hooks werden im Ajna-Repo geprüft (`npm run test`,
Suiten für Quests, Privatsphäre, UI …), am besten gegen eine Kopie der
Datenbank — Ajna: [betrieb.md, „Gegen eine Kopie prüfen“](https://github.com/blckwngd/Ajna/blob/main/docs/betrieb.md).
