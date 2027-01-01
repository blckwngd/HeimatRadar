<sub>[Dokumentation](../README.md) / [Betrieb](README.md)</sub>

# Installation

Ein Befehl macht aus einem leeren Linux-Server eine fertige Installation mit
**Ajna** und **HeimatRadar**.

## Was du brauchst

- einen **Server** mit Debian 12 oder Ubuntu 22.04 und neuer, root-Zugang, 1 GB RAM
- eine **Domain**, deren A-Eintrag auf den Server zeigt; Ports 80 und 443 offen
- deine **E-Mail-Adresse** als Anmeldename
- einen **SMTP-Zugang** deines Mail-Anbieters _empfohlen_
- einen **Google-Maps-Schlüssel** für die Kartenpins _empfohlen_
  (_siehe [Einstellungen](konfiguration.md#zugangsdaten)_)

> [!NOTE]
> Ohne Domain läuft alles über die IP-Adresse und ohne HTTPS. Das reicht nur zum
> Ausprobieren: Die Links *Annehmen* und *Ablehnen* aus den Mails brauchen HTTPS.

## Installieren

1. Auf dem Server als root starten:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/blckwngd/HeimatRadar/main/install.sh | sudo bash
   ```
2. Vier Fragen beantworten: Domain, E-Mail-Adresse, Google-Schlüssel, Mailversand. Die
   letzten beiden darfst du überspringen und später nachtragen.
3. Die Zusammenfassung bestätigen.
4. Die **Zugangsdaten** notieren. Sie stehen auch in
   `/root/heimatradar-zugangsdaten.txt`, nur für root lesbar.
5. `https://<deine-domain>/flohmaerkte.html` öffnen, anmelden und den
   [ersten Flohmarkt anlegen](flohmaerkte-verwalten.md).

**Das war's!** Bevor sich echte Teilnehmende anmelden, geh bitte die
[Empfehlungen für den ersten Einsatz](produktivbetrieb.md) durch.

## Was der Installer tut

1. Er installiert git, Node.js 22 und den Webserver Caddy.
2. Er legt den Systemnutzer `heimatradar` an und lädt den Code nach `/opt/heimatradar`.
3. Er lädt PocketBase, die Datenbank hinter Ajna.
4. Er richtet HTTPS, tägliche Sicherungen und diese Dienste ein:

| Dienst | gehört zu | Aufgabe |
|---|---|---|
| `heimatradar-pocketbase` | Ajna | Datenbank, Konten, Rechte; liefert auch die Website aus |
| `heimatradar-ajna-api` | Ajna | Ajnas Web-Client, freiwillig |
| `heimatradar-agent` | HeimatRadar | Mails, Freigaben, Adressen |
| `caddy` | beide | Webserver mit HTTPS |

Noch einmal ausführen ist ungefährlich: Vorhandenes wird aktualisiert, die bisherigen
Werte sind vorausgefüllt.

## Der Ajna-Client

Unter `ajna.<deine-domain>` liegt Ajnas eigene Oberfläche. Für Flohmärkte brauchst du
sie nicht, und nur Superuser kommen hinein.

Lass die Subdomain im Assistenten leer, wenn du sie nicht möchtest. Mit `HR_OHNE_AJNA=1`
vor dem Installer entfallen auch Download und Dienst. Das Fundament Ajna bleibt davon
unberührt.

## Ohne Rückfragen

Für automatische Installationen nimmt der Assistent die Antworten aus einer Datei.
Fehlende Werte sind Vorgaben.

<details>
<summary>Beispiel</summary>

```bash
cat > antworten.json <<'EOF'
{ "domain": "flohmarkt.example.org", "ajnaDomain": "ajna.flohmarkt.example.org",
  "adminEmail": "du@example.org",
  "googleKey": "", "smtpHost": "", "los": true }
EOF
HR_ANTWORTEN=$PWD/antworten.json bash install.sh
```

Weitere Umgebungsvariablen: `HR_QUELLE` und `AJNA_QUELLE` (Git-URL oder lokaler Pfad),
`HR_ZWEIG` (Branch), `POCKETBASE_VERSION`. Alle Schlüssel der Antwortdatei stehen im Kopf
von `tools/installer.mjs`.

</details>

<!-- nav -->

---

Zurück: [Überblick](README.md) · Weiter: **[Flohmärkte verwalten](flohmaerkte-verwalten.md)**
