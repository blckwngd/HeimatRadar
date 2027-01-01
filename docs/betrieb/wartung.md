<sub>[Dokumentation](../README.md) / [Betrieb](README.md)</sub>

# Wartung und Fehlersuche

Der Installer legt den Befehl `heimatradar` an. Er reicht für fast alles im Alltag.

| Befehl | Wirkung |
|---|---|
| `heimatradar status` | Dienste, Erreichbarkeit, Adressen |
| `heimatradar logs [pocketbase\|agent\|ajna-api\|caddy]` | Protokoll live, Strg+C beendet |
| `heimatradar update` | neue Version holen und neu starten |
| `heimatradar setup` | Einrichtung erneut durchlaufen |
| `heimatradar neustart` | alle Dienste neu starten |
| `heimatradar zugangsdaten` | Zugang zur Verwaltung anzeigen (root) |

## Aktualisieren

1. In der Verwaltung unter *Settings → Backups* eine Sicherung anlegen.
2. `heimatradar update` ausführen.
3. Mit `heimatradar status` prüfen.

> [!NOTE]
> Stammt die Installation von vor Januar 2027, führ danach einmal `heimatradar setup` aus.
> Erst dann gibt es eigene Domains und Kartenbilder über den eigenen Server.

## Passwörter

Du hast zwei getrennte Konten mit anfangs gleichem Passwort.

**Website**, um Flohmärkte anzulegen: auf der Login-Seite *Link per Mail schicken*.

**Verwaltung** unter `https://<deine-domain>/_/`, für Datenbank und Sicherungen:

1. In der Verwaltung oben rechts das Passwort ändern.
2. Dasselbe Passwort in `/opt/heimatradar/agents/.env` bei `HR_SU_PASSWORD` eintragen.
3. `heimatradar neustart` ausführen.

**Ohne Schritt 2 und 3 kann sich der Agent nicht mehr anmelden!** Dann gehen keine Mails
mehr raus.

## Fehlersuche

### Die Seite ist nicht erreichbar oder hat kein Zertifikat

`heimatradar logs caddy` ansehen. Meist zeigt die Domain noch nicht auf den Server, oder
Port 80 oder 443 ist zu.

### Stände haben keinen Kartenpin

Der Google-Schlüssel fehlt oder ist ungültig. Mit `heimatradar setup` nachtragen. Der
Agent holt fehlende Pins beim nächsten Start nach.

### Es kommen keine Mails an

`heimatradar logs agent` zeigt „DRY-RUN“, wenn kein SMTP eingetragen ist. Die Mails samt
Links stehen dann im Protokoll.

Fehlen nur die Passwort-Mails, prüf *Settings → Mail settings* in der Verwaltung. Die
verschickt die Datenbank selbst.

### „Dafür fehlt dir die Berechtigung“ beim Anlegen

Das Konto gehört nicht zu den Betreibern. `heimatradar logs agent` zeigt beim Start, ob
es welche gibt.

### Alles auf Anfang

Dienste stoppen, `/opt/heimatradar/pocketbase/pb_data` wegkopieren und den Installer
erneut ausführen. **Ohne die Kopie sind alle Daten weg!**

## Was wo liegt

| Pfad | Inhalt |
|---|---|
| `/opt/heimatradar/pocketbase/pb_data` | Datenbank, Sicherungen, hochgeladene Dateien |
| `/opt/heimatradar/pocketbase/pb_public` | Website; je Flohmarkt ein Ordner, den der Agent erzeugt |
| `/opt/heimatradar/agents/.env` | Zugangsdaten des Agenten |
| `/opt/heimatradar/ajna` | Ajnas Web-Client, falls eingerichtet |
| `/etc/caddy/Caddyfile` | Webserver |
| `/etc/systemd/system/heimatradar-*.service` | Dienste |
| `/root/heimatradar-zugangsdaten.txt` | Zugang zur Verwaltung |

PocketBase und der Ajna-Client sind nur auf dem Server selbst erreichbar. Nach außen
spricht allein Caddy.

<!-- nav -->

---

Zurück: [Vor dem ersten Einsatz](produktivbetrieb.md) · Weiter: **[Einstellungen](konfiguration.md)**
