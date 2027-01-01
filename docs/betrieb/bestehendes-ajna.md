<sub>[Dokumentation](../README.md) / [Betrieb](README.md)</sub>

# Bestehender Ajna-Server

Betreibst du schon eine Ajna-Instanz, setzt du HeimatRadar einfach darauf. Der Server
braucht dafür **keinen eigenen Code**, nur zwei kleine Migrationen für Dateien in Mails.

> [!TIP]
> Noch kein Ajna? Dann nimm die [Installation](installation.md), sie richtet beides ein.

Ajnas Begriffe (Objekte, Rechte, Gastkonten) erklärt das
[Ajna-Repository](https://github.com/blckwngd/Ajna).

## Was die Ajna-Instanz mitbringen muss

Ajna-Stand ab **September 2026** (Hauptzweig). Konkret:

| Bestandteil | wofür | Ajna-Doku |
|---|---|---|
| Migration `1788100000_users_guest.js` + Hooks `gastkonten.js` | Gastkonten: Anmeldung ohne Passwort, spätere Passwortvergabe per Mail | [gastkonten.md](https://github.com/blckwngd/Ajna/blob/main/docs/gastkonten.md) |
| Migration `1788200000_settings_public.js` | öffentliche Einstellungen (`signup.*`), die das Anmeldeformular vor dem Login liest | [betrieb.md](https://github.com/blckwngd/Ajna/blob/main/docs/betrieb.md) |
| Migrationen `1792700000_fleamarket_uploads.js` und `1792800000_fleamarket_uploads_any_file.js` aus HeimatRadars `pocketbase/pb_migrations/` | Dateien und Bilder für Mails hochladen (ohne sie geht alles andere) | [Mails](../organisation/mails.md#mails-anpassen) |
| anonyme Agent-Kommandos (`/api/agents/{source}/command`) | Annehmen/Ablehnen-Links aus der Mail | [agents.md](https://github.com/blckwngd/Ajna/blob/main/docs/agents.md) |
| SMTP und `meta.appURL` in den PocketBase-Einstellungen | Passwort-Mail an Teilnehmende | *Settings → Mail settings / Application* |

Die Instanz-Einstellungen für die Anmeldung (`signup.guests`,
`signup.require_email`) legt die Migration an; Vorgabe ist „Anmeldung ohne
Login erlaubt, E-Mail-Adresse Pflicht“. Siehe [Einstellungen](konfiguration.md).

## 1. Website ausliefern

Die Website ist statisch (`pocketbase/pb_public/`). Drei Möglichkeiten:

- **PocketBase liefert sie mit aus:** die Instanz mit
  `--publicDir=/pfad/zu/HeimatRadar/pocketbase/pb_public` starten. Dann ist
  HeimatRadar unter der Adresse der Instanz erreichbar, Ajnas eigener Client
  bleibt dort, wo er ist (meist hinter Caddy). Einfachster Weg, wenn die
  Instanz sonst keine Website auf `/` hat.
- **Caddy liefert sie unter einer eigenen Domain aus:** ein Site-Block mit
  `root * /pfad/zu/pb_public`, `file_server`, und `/api/*` sowie `/_/*` als
  Reverse-Proxy auf PocketBase — genau wie Ajnas eigener Block in dessen
  `Caddyfile`. Vorlage: `deploy/Caddyfile.template` in diesem Repo.
- **Ganz woanders** (Webspace, CDN): siehe
  [Website getrennt hosten](website-getrennt.md).

Eine Konfigurationsdatei ist nicht nötig. Der Agent schreibt für jeden Flohmarkt
einen Ordner nach `pocketbase/pb_public/`. Er muss deshalb auf demselben Rechner
laufen und dort schreiben dürfen, und der Webserver muss die Dateien lesen können.

### Eigene Domains im Webserver

Nur nötig, wenn einzelne Flohmärkte eine eigene Domain bekommen sollen, etwa
`flohmarkt.bendorf.de`. Einmal einrichten, danach genügt der Eintrag im Browser:

1. `deploy/Caddyfile.domains.template` ans Ende des `Caddyfile` kopieren und
   `{{ROOT}}` durch den Pfad zu HeimatRadar ersetzen.
2. Den dort im Kopf genannten Teil `on_demand_tls` in den globalen Block ganz oben
   übernehmen.
3. Caddy neu starten.

Caddy holt nur für Domains ein Zertifikat, die in HeimatRadar eingetragen sind.

## 2. Agent einrichten

Der Agent geocodiert Adressen, benachrichtigt die Verwaltung und schaltet
freigegebene Stände öffentlich. Er braucht Node 20 oder neuer:

```bash
cd agents
npm install
npm run setup     # fragt: Instanz, Superuser, Website, Google-Key, Mailversand — und prüft alles
npm start
```

Beim ersten Start legt der Agent die Gruppe `HeimatRadar-Betreiber` an und nimmt
die angegebene E-Mail-Adresse auf. Sie bekommt eine Mail mit dem Zugang. Ohne
Mailversand: in der Verwaltung unter *Collections → users* ein Passwort setzen und
`verified` anhaken.

Für den Dauerbetrieb den Agenten als Dienst starten; eine
systemd-Vorlage ist `deploy/heimatradar-agent.service`, bei Ajna-Servern mit
PM2 passt ein Eintrag wie für Ajnas eigene Agents
([deployment.md](https://github.com/blckwngd/Ajna/blob/main/docs/deployment.md)).

Der Agent meldet sich als **Superuser** an: Er muss unbestätigte Stände sehen,
Kontaktdaten lesen und Freigaben setzen. Ein eigener Kurator-Agent mit engeren
Rechten ist vorgesehen (Ajna: Manifest-Delegation), aber noch nicht gebaut.

## 3. Prüfen

1. `https://<Website>/flohmaerkte.html` — einen Flohmarkt anlegen.
2. Dort einen Stand anmelden. Im Agent-Protokoll erscheint der Eintrag; ohne
   SMTP stehen dort die Annehmen/Ablehnen-Links.
3. Annehmen → der Stand ist auf der Karte, die Bestätigungsmail geht raus.

## Was der Ajna-Server NICHT braucht

- keine HeimatRadar-Hooks und keine eigenen Routen
- keine Schema-Änderung außer den beiden Migrationen für Dateien in Mails

`pocketbase/pb_hooks/` und `pocketbase/pb_migrations/` in diesem Repo sind für
den **Eigenbetrieb** (eigene PocketBase ohne Ajna-Klon) da. Bis auf diese beiden
Migrationen wird hier nichts davon gebraucht.

<!-- nav -->

---

Zurück: [Installation von Hand](installation-von-hand.md) · Weiter: **[Website getrennt hosten](website-getrennt.md)**
