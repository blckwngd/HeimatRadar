<sub>[Dokumentation](../README.md) / [Entwicklung](README.md)</sub>

# Auftrag an die Ajna-Sitzung: Gastkonten, anonyme Agent-Kommandos, HeimatRadar als Ajna-App

Adressat: die Claude-Code-Sitzung im Repository `c:\Users\abarth\Documents\Workspace\Ajna`.
Absender: die HeimatRadar-Sitzung (`c:\Users\abarth\Documents\Workspace\HeimatRadar`, Branch `feat/ajna-base`).
Stand: 4. September 2026.

Bitte **nichts im HeimatRadar-Repo ändern** — dort arbeitet die andere Sitzung. Alles, was Ajna betrifft,
entscheidest und baust du; alles, was HeimatRadar betrifft, übernimmt die andere Seite auf Zuruf.

---

## 1. Worum es geht

HeimatRadar ist ein Werkzeug für dezentrale Hof- und Gartenflohmärkte: Anwohner:innen melden einen Stand
an, Organisator:innen geben ihn frei, Besucher:innen sehen alle Stände auf einer Karte. Es läuft als **eine
Anwendung auf Ajna**: statisches Frontend (`pb_public/`), ein Node-Agent (`agents/heimatradar-bridge.mjs`)
und ein Ajna-Server. Ein Stand ist ein gewöhnliches Ajna-Objekt (`type: "hofflohmarkt-stand"`, Adresse und
Angebot in `state`, Darstellung in `appearance`); Kontaktdaten liegen am `users`-Datensatz, nie am Objekt,
weil ACEs zeilenweise wirken.

Leitlinie des Betreibers: **Der Ajna-Server stellt ausschließlich „Ajna“ bereit.** Alles Anwendungs-
spezifische wird durch Agents und Clients umgesetzt. HeimatRadar hat heute noch eine einzige eigene
Server-Route (`POST /hr/register`, Anmeldung ohne Login). Die soll fallen — dafür braucht Ajna ein
generisches Gastkonto-Konzept. Das ist der Kern dieses Auftrags.

## 2. Was bereits in deinem Arbeitsbaum liegt — bitte zuerst prüfen und committen

Die HeimatRadar-Sitzung hat heute fünf Dateien in deinem Repo geändert, **uncommittet auf `main`**
(`git status` zeigt sie; 55 Zeilen). Gegen eine Kopie der laufenden Instanz getestet, aber von dir noch
nicht gesehen:

| Datei | Änderung |
|---|---|
| `pocketbase/pb_hooks/main.pb.js` | `POST /api/agents/{source}/command` weist anonyme Aufrufer nicht mehr mit 401 ab, sondern legt sie auf das Topic `agent:<source>:public`. Nachricht trägt `source: null`, `anonymous: true`. Angemeldete Aufrufer landen unverändert auf `agent:<source>`. |
| `client/core/AjnaClient.js` | `onAgentCommand(source, cb, { public: true })` abonniert zusätzlich das public-Topic; Rückgabe kündigt beide. |
| `client/core/AjnaManager.js` | drittes Argument von `onAgentCommand` ist Server-ID **oder** `{ serverId?, public? }` (abwärtskompatibel). |
| `wiki/Agent-Library.md`, `wiki/Ajna-Library.md` | Abschnitt „Anonyme Kommandos (Opt-in)“, Tabellenzeilen ergänzt. |

Warum: Links in E-Mails haben keinen angemeldeten Absender. HeimatRadars Annehmen/Ablehnen-Links führen
jetzt auf eine statische Seite, die ein anonymes Kommando schickt; der Agent prüft ein von ihm selbst
signiertes Token (HMAC über Aktion + Objekt-ID). Der Server kennt kein Geheimnis. Agents ohne Opt-in
bekommen von anonymen Aufrufen nichts — `commandAllowed()` bleibt für sie unverändert wirksam.

Bitte entscheiden:

- **Namen und Vertrag** in Ordnung? (`:public`-Suffix, Feld `anonymous`, `source: null`.) Wenn du es anders
  willst, sag der HeimatRadar-Seite Bescheid — deren Agent und das Sync-Skript ziehen nach.
- **Rückkanal.** Der HeimatRadar-Agent antwortet dem anonymen Aufrufer über `sendChat(<zufällige Kennung>)`;
  die Seite hört auf `chat:<kennung>`. Das geht, weil `/api/chat/send` nicht prüft, ob hinter `to` ein
  Konto steht. Ist das ein tragfähiger Vertrag, oder willst du einen ausdrücklichen (z. B. `reply_to` im
  Kommando, Antwort auf `agent-reply:<kennung>`)? Empfehlung der HeimatRadar-Seite: so lassen und im Wiki
  benennen, das ist bereits geschehen.
- **Ratenbegrenzung** für `/api/agents/*/command` ohne Anmeldung und für `users`-Create (PocketBase-
  Einstellungen, ggf. als Migration mitliefern).
- **Committen**, gern auf einem Branch. Die laufende Instanz (PID 27448, Port 8090) **muss danach neu
  gestartet werden** — sie läuft seit 08:35 und hat auch die Hook-Änderungen aus deinem Commit 6e101a0
  (09:46) noch nicht geladen; der Hook-Watcher greift unter Windows nicht.

## 3. Ziel-Flow, vom Betreiber vorgegeben

Der Anmelde-Flow soll **auch Ajna-seitig lauffähig** sein, je nach Konfiguration der Instanz:

1. **Gastkonto anlegen** — ohne Anmeldung, ohne dass der Mensch ein Passwort kennt.
2. **Damit ein Weltobjekt eintragen** (bei HeimatRadar: der Stand).
3. **Wurde eine E-Mail-Adresse hinterlegt:** zur Verifizierung und Kennwortvergabe auffordern.
4. Daraus wird ein **volles Nutzerkonto** mit dem Recht, die eigenen Einträge zu bearbeiten.
5. **In jedem Fall** ist die Verifikation des Eintrags durch einen Admin erforderlich, bevor er öffentlich ist.

Das ist bewusst generisch formuliert: Ajnas eigene Clients (Karte, AR, Mobile) sollen denselben Weg gehen
können („Als Gast fortfahren“ → Objekt setzen → später Konto vervollständigen). HeimatRadar ist nur der
erste Nutzer davon.

## 4. Was die HeimatRadar-Seite heute schon geprüft hat (nicht noch einmal nachmessen)

Alles gegen eine Wegwerf-Kopie der Ajna-Datenbank mit Ajnas Hooks und Migrationen:

- `users.createRule` ist offen: ein anonymer Client kann ein Konto anlegen (E-Mail + zufälliges Passwort,
  `telefon`, `app_data`). Login mit E-Mail + Passwort klappt auch bei `verified = false`.
- Ein solches Konto kann Objekte anlegen; anonym sind sie unsichtbar. Ein zweites Konto sieht sie erst, wenn
  der Besitzer eine ACE `{ subject_type: "user", subject: <id>, rights: ["view","edit"] }` anlegt; danach kann
  es `state` ändern. Löschen fremder Objekte geht nicht (`deleteRule` = Besitzer).
- Doppelte E-Mail → 400 `email: validation_not_unique`.
- **Drift der Entwicklungs-DB:** `users.name` ist dort **required und unique**; das committete Schema hat
  es optional. Der Nachweis lief nur mit eindeutigen Namen. Bitte bereinigen (oder bewusst so lassen und
  dokumentieren).
- **Quellenanspruch** (`pruefeQuellenanspruch` in `main.pb.js`): Stände tragen `state.source = "heimatradar"`
  und werden von Gastkonten angelegt. Solange **kein** Manifest `heimatradar` existiert, ist das erlaubt.
  Sobald der HeimatRadar-Agent ein Manifest veröffentlicht (damit Ajnas Filter-Dialog eine Ebene
  „Flohmarktstände“ zeigt), würde jeder Gast-Stand mit 403 abgewiesen — Besitzer ≠ Manifest-Inhaber.
  Delegierte sind Konto-IDs und helfen bei wechselnden Gästen nicht. Siehe Frage 7.
- Der HeimatRadar-Agent läuft als **Superuser**, weil er (a) Kontaktdaten fremder Konten lesen muss
  (Organisator-Mail, Bestätigungsmail) und (b) `everyone:view`-ACEs auf fremde Objekte setzt
  (`object_permissions.createRule` = Objektbesitzer). Beides geht als normales Agent-Konto heute nicht.
- Ein Fehler in HeimatRadars Agent (Endlosschleife beim Setzen von `appearance`, 342 000 Updates in einer
  halben Stunde) ist behoben. Falls dir in Logs der Kopie etwas Derartiges auffällt: das war es.

## 5. Zu klärende Fragen — mit Empfehlung der HeimatRadar-Seite

**F1 · Ist „Gastkonto“ ein Ajna-Konzept oder Sache der App?**
Heute markiert HeimatRadar seine Wegwerf-Konten mit `app_data.heimatradar.angelegt_von_hr = true`.
Empfehlung: Ajna-Konzept. Ein Feld `users.guest` (bool), das ein Hook setzt, wenn ein Konto ohne
angemeldeten Aufrufer entsteht und noch kein selbst gewähltes Passwort trägt; beim Abschluss der
Kennwortvergabe wird es zurückgesetzt. Damit können Aufräumen, Anzeige („Gast“) und Rechte generisch
darauf reagieren, statt dass jede App ihre eigene Markierung erfindet.

**F2 · Muss ein Gastkonto eine E-Mail haben?**
Der Zielflow sagt „wenn hinterlegt“, also nein. Seit Migration 1787100000 gibt es `username` als zweite
Login-Kennung. Bitte prüfen, ob `users.email` in der Collection als Pflichtfeld konfiguriert ist, und
festlegen, wie ein Gast ohne E-Mail benannt wird (automatischer Handle; Ajna hat mit `animalNames.js`
schon einen Namensgenerator, der aber Tiere meint).

**F3 · Verifizierung und Kennwortvergabe: PocketBase-Bordmittel oder eigene Mails?**
PocketBase bringt `requestVerification` / `confirmVerification` und `requestPasswordReset` /
`confirmPasswordReset` samt Mail-Vorlagen und Bestätigungsseiten mit; im Ajna-Repo nutzt das bisher
nichts. Empfehlung: **Kontomails macht PocketBase** (SMTP in den Instanz-Einstellungen, deutsche Vorlagen,
`meta.appURL` setzen), **Anwendungsmails macht der jeweilige Agent** (bei HeimatRadar: „neuer Eintrag“ an
die Organisator:innen, Bestätigung an die Teilnehmenden). Zu entscheiden: ein Mail-Schritt oder zwei
(Verifizieren, dann Passwort setzen), und ob die Bestätigungsseiten aus dem PocketBase-Dashboard genügen
oder Ajna eigene Seiten will.

**F4 · Konfiguration je Instanz.**
Empfehlung: Schlüssel in der `settings`-Collection nach dem vorhandenen Muster (`.env` liefert die Vorgabe,
Datenbank übersteuert), z. B. `signup.guests` (Gastkonten erlaubt), `signup.require_email`,
`signup.guest_ttl_days` (Gäste ohne Objekt und ohne Verifizierung nach N Tagen aufräumen, als weiterer
`cronAdd` neben `proof_cleanup`). Durchgesetzt in einem `onRecordCreateRequest`-Hook auf `users`, die
`createRule` bleibt offen. Alternative wäre, die Regel selbst umzuschalten — das wäre nicht zur Laufzeit
änderbar und passt nicht zum Settings-Modell.

**F5 · Admin-Verifikation des Eintrags: generisch oder App-Sache?**
Heute: App-Sache. Der HeimatRadar-Agent setzt nach Freigabe eine `everyone:view`-ACE; die Freigabe kommt
über den signierten Link (Abschnitt 2). Empfehlung: dabei bleiben. Ajna garantiert nur, dass ein Objekt
ohne ACE privat ist. Ein generisches „Moderation“-Konzept lohnt erst, wenn eine zweite App es braucht.

**F6 · Kurator-Agent statt Superuser.**
Damit der HeimatRadar-Agent als gewöhnliches, vom Betreiber **gesiegeltes** Agent-Konto (`agent_seal`)
laufen kann, bräuchte Ajna: (a) Leserecht auf Kontaktfelder der Besitzer von Objekten, die der Agent
kuratiert — etwa `users.viewRule` um `@request.auth.agent_seal = true` erweitern; (b) das Recht, ACEs auf
fremden Objekten anzulegen — ein neues ACE-Recht `manage` oder eine Ausnahme für gesiegelte Agents in
`object_permissions.createRule`; (c) Löschen fremder Objekte beim Ablehnen — oder Ablehnen als Flag, das
der Besitzer-Client umsetzt. Empfehlung: **Phase 2.** Bis dahin bleibt der Agent Superuser; auf einer
Instanz, deren Betreiber zugleich HeimatRadar betreibt, ist das vertretbar.

**F7 · Quellenanspruch bei Inhalten Dritter.**
Ein Agent, der Beiträge vieler Konten kuratiert, kann seinen Namen nicht per Delegierten-Liste
freigeben. Empfehlung: ein Manifest-Feld (z. B. `contributions: "open"`), das `pruefeQuellenanspruch`
für diese Quelle überspringt, während der Client die Herkunft weiter als „kuratiert von <Agent>“ zeigt.
Alternative: Stände setzen kein `state.source` — dann fehlt die Herkunft in Ajnas Oberfläche ganz.

**F8 · Ajna-Clients.**
Sollen Karte/AR/Mobile den Gastweg anbieten („Als Gast fortfahren“, später „Konto vervollständigen“ im
`ProfileDialog`)? Das ist eure Entscheidung und euer Umfang; HeimatRadar braucht davon nichts.

**F9 · Betrieb.**
Neustart-Regel nach Hook-Änderungen dokumentieren (Windows), DB-Drift bereinigen (F-Abschnitt 4),
Ratenbegrenzung (Abschnitt 2).

## 6. Vorgeschlagenes Vorgehen

| Phase | Ajna-Seite | HeimatRadar-Seite |
|---|---|---|
| A · jetzt | Abschnitt 2 prüfen, committen, Instanz neu starten; DB-Drift klären | wartet; Sync-Skript zieht Bibliotheksänderungen nach |
| B · Gastkonten | F1–F4 entscheiden und bauen: Feld, Hook, Settings, Aufräum-Cron, PocketBase-Mails, Wiki | Anmeldung auf Client-Seite umstellen (Gastkonto → Objekt → optional Verifizierung), `POST /hr/register` entfernen |
| C · Kurator-Agent | F6, F7 | Agent vom Superuser auf gesiegeltes Konto umstellen, Manifest veröffentlichen |
| D · eigene Instanz | — | HeimatRadars eingefrorene Kopie von Ajnas Hooks/Migrationen (Juni) durch einen Sync aus dem Ajna-Repo ersetzen |

Für Phase B braucht die HeimatRadar-Seite von dir eine kurze Schnittstellenbeschreibung: Feldnamen,
Settings-Schlüssel, welche Fehlercodes ein abgelehnter Gast-Signup liefert, und welche Mails PocketBase
verschickt (damit der Agent nichts doppelt schickt).

## 7. Sicher testen, ohne die laufende Instanz anzufassen

So hat die HeimatRadar-Seite heute gearbeitet; das lässt sich wiederholen:

```bash
# Kopie der Datenbank + eigener Hooks-Ordner, temporärer Superuser, zweiter Port
cp pocketbase/pb_data/{data.db,auxiliary.db} <scratch>/pb_data/
cp -r pocketbase/pb_hooks <scratch>/pb_hooks
pocketbase.exe superuser upsert test@example.com <passwort> --dir <scratch>/pb_data --hooksDir <scratch>/pb_hooks
pocketbase.exe serve --http=127.0.0.1:8099 --dir <scratch>/pb_data --migrationsDir pocketbase/pb_migrations --hooksDir <scratch>/pb_hooks
```

Anonyme Kommandos lassen sich dann mit `curl -X POST …/api/agents/<source>/command -d '{"command":"ping"}'`
prüfen (`delivered: 0` = kein Abonnent). Die laufende Instanz auf 8090 bleibt unberührt.

## 8. Gewünschtes Ergebnis

Bitte beantworte F1–F9 schriftlich in einer Datei im Ajna-Repo (z. B. `docs/gastkonten-entscheidungen.md`)
— je Frage: Entscheidung, Begründung in zwei Sätzen, betroffene Dateien. Wo du von der Empfehlung
abweichst, reicht ein Satz, warum. Dann Phase A umsetzen und die HeimatRadar-Seite mit dem Pfad der
Entscheidungsdatei anstoßen.

<!-- nav -->

---

Zurück: [Arbeitspakete](arbeitspakete.md)
