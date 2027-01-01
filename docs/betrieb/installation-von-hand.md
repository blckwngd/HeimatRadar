<sub>[Dokumentation](../README.md) / [Betrieb](README.md)</sub>

# Installation von Hand

Für alle, die jeden Schritt selbst machen wollen oder kein Debian/Ubuntu nutzen. Der
[Installer](installation.md) erledigt dasselbe mit einem Befehl und ist der
empfohlene Weg.

**Teil A** richtet Ajna ein, **Teil B** setzt HeimatRadar darauf. Eine laufende
Ajna-Instanz brauchst du nicht. Hast du schon eine, geht es
[hier weiter](bestehendes-ajna.md).

## Voraussetzungen

- Linux mit systemd und root-Zugang, 1 GB RAM
- git, [Node.js](https://nodejs.org/) 20 oder neuer, [Caddy](https://caddyserver.com/docs/install)
- eine Domain, die auf den Server zeigt; Ports 80 und 443 offen

Alle Befehle als root. Die Beispiele verwenden `flohmarkt.example.org` und
`du@example.org`.

```bash
useradd --system --no-create-home --home-dir /opt/heimatradar --shell /usr/sbin/nologin heimatradar
git clone https://github.com/blckwngd/HeimatRadar.git /opt/heimatradar
cd /opt/heimatradar
```

## Teil A: Ajna

HeimatRadar bringt Ajnas Datenbank-Schema und Regeln mit, sie liegen in
`pocketbase/pb_migrations/` und `pocketbase/pb_hooks/`. Du brauchst dafür keinen
eigenen Ajna-Klon.

**1. PocketBase laden.** Version 0.36.4 für dein System von der
[Download-Seite](https://github.com/pocketbase/pocketbase/releases/tag/v0.36.4), die
Datei `pocketbase` nach `/opt/heimatradar/pocketbase/` entpacken.

**2. Datenbank anlegen.** Der Befehl legt das Ajna-Schema und deinen
Verwaltungszugang an. Das Passwort denkst du dir aus:

```bash
mkdir -p pocketbase/pb_data && chmod 700 pocketbase/pb_data
chown -R heimatradar:heimatradar /opt/heimatradar
sudo -u heimatradar pocketbase/pocketbase superuser upsert du@example.org 'DEIN-PASSWORT' \
  --dir pocketbase/pb_data --migrationsDir pocketbase/pb_migrations --hooksDir pocketbase/pb_hooks
```

**3. Als Dienst starten.**

```bash
sed "s#{{ROOT}}#/opt/heimatradar#g" deploy/heimatradar-pocketbase.service > /etc/systemd/system/heimatradar-pocketbase.service
systemctl daemon-reload && systemctl enable --now heimatradar-pocketbase
curl http://127.0.0.1:8090/api/health
```

Die letzte Zeile muss `API is healthy` melden.

**4. HTTPS einrichten.** In `/etc/caddy/Caddyfile`:

```caddyfile
flohmarkt.example.org {
    encode gzip

    # Live-Aktualisierung: Verbindungen offen halten, nichts puffern.
    handle /api/* {
        reverse_proxy 127.0.0.1:8090 {
            flush_interval -1
            transport http {
                read_timeout 24h
            }
        }
    }

    # Kartenbilder holt der Server ab, damit der Kartendienst keine Besucher sieht.
    handle_path /karten/* {
        reverse_proxy https://tiles.openfreemap.org {
            header_up Host tiles.openfreemap.org
            header_up -X-Forwarded-For
            header_up -X-Forwarded-Host
            header_up -Referer
            header_up -Origin
            header_up -Cookie
            header_up -Authorization
            header_down -Set-Cookie
        }
    }

    handle {
        reverse_proxy 127.0.0.1:8090
    }
}
```

Danach `systemctl restart caddy`.

**5. Grundeinstellungen.** `https://flohmarkt.example.org/_/` öffnen, anmelden und
unter *Settings* eintragen:

| Bereich | Eintrag |
|---|---|
| Application | *Application URL*: `https://flohmarkt.example.org` |
| Application, *User IP proxy headers* | `X-Forwarded-For`, sonst hält der Anmeldeschutz alle für eine Person |
| Mail settings | SMTP-Zugang; verschickt die Passwort-Mails |
| Backups | tägliche Sicherung, zum Beispiel `0 3 * * *`, sieben behalten |

**Damit steht das Fundament!**

## Teil B: HeimatRadar

**1. Agent einrichten.** Der Assistent fragt Datenbank, Website, Kartenschlüssel und
Mailversand ab und prüft jede Angabe:

```bash
cd /opt/heimatradar/agents
sudo -u heimatradar -H env npm_config_cache=/tmp/hr-npm npm ci --omit=dev
sudo -u heimatradar -H npm run setup
```

Als Datenbank-Adresse `http://127.0.0.1:8090` angeben, als Website
`https://flohmarkt.example.org`. Die Frage nach den Kartenbildern mit Ja beantworten,
der nötige Block steht schon im Caddyfile.

**2. Als Dienst starten.**

```bash
cd /opt/heimatradar
sed "s#{{ROOT}}#/opt/heimatradar#g; s#{{NODE}}#$(command -v node)#g" deploy/heimatradar-agent.service > /etc/systemd/system/heimatradar-agent.service
systemctl daemon-reload && systemctl enable --now heimatradar-agent
journalctl -u heimatradar-agent -n 20
```

Im Protokoll muss „läuft — warte auf Events“ stehen.

**3. Ersten Flohmarkt anlegen.** Die Person aus `BETREIBER_EMAIL` hat eine Mail mit
ihrem Zugang bekommen. Ohne Mailversand: in der Verwaltung unter *Collections →
users* ein Passwort setzen und `verified` anhaken. Dann weiter mit
[Flohmärkte verwalten](flohmaerkte-verwalten.md) und den
[Empfehlungen vor dem ersten Einsatz](produktivbetrieb.md).

## Freiwillig

- **Eigene Domains für einzelne Orte:** [Eigene Domains im Webserver](bestehendes-ajna.md#eigene-domains-im-webserver)
- **Ajnas eigener Web-Client:** Für Flohmärkte nicht nötig. Wie er gebaut und
  betrieben wird, steht im [Ajna-Repository](https://github.com/blckwngd/Ajna).

## Aktualisieren

Vorher in der Verwaltung eine Sicherung anlegen. Dann:

```bash
cd /opt/heimatradar
sudo -u heimatradar git pull --ff-only
(cd agents && sudo -u heimatradar -H env npm_config_cache=/tmp/hr-npm npm ci --omit=dev)
sudo -u heimatradar node tools/build-pages.mjs
systemctl restart heimatradar-pocketbase heimatradar-agent
```

<!-- nav -->

---

Zurück: [Einstellungen](konfiguration.md) · Weiter: **[Bestehender Ajna-Server](bestehendes-ajna.md)**
