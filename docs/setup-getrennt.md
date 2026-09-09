# Website getrennt vom Ajna-Server hosten

Die Website von HeimatRadar ist **statisch** — HTML, CSS, JavaScript, kein
Server-Rendering. Sie kann deshalb auf jedem Webspace, einem CDN oder GitHub
Pages liegen, während die Daten auf einer Ajna-Instanz anderswo bleiben. Der
Agent läuft an einem dritten Ort oder auf einem der beiden.

```
Browser ──── Website (statisch, z. B. Webspace)
   │
   └──────── Ajna-Instanz (PocketBase: Konten, Stände, Rechte, Realtime)
                  ▲
   Agent ─────────┘  (Geocoding, Mails, Freigaben; Node, irgendwo)
```

## Website

1. Konfiguration anlegen und Seiten erzeugen:
   ```bash
   cp pocketbase/pb_hooks/config.example.js pocketbase/pb_hooks/config.js
   # in config.js: pocketbase_uri auf die öffentliche Adresse der Ajna-Instanz setzen,
   # z. B. "https://ajna.example.org" — sonst sucht die Seite die Daten bei sich selbst
   cd agents && npm install && npm run build
   ```
2. Den Ordner `pocketbase/pb_public/` hochladen. Darin liegt `config.json` mit
   dem `pocketbase_uri`; es ist die einzige Stelle, an der die Website weiß,
   wo ihre Instanz ist.
3. **HTTPS** einschalten (jeder Anbieter hat das). Ohne HTTPS funktionieren die
   Annehmen/Ablehnen-Links und die Standortabfrage der Karte nicht — der
   Browser gibt WebCrypto und Geolocation nur auf sicheren Seiten frei.

PocketBase erlaubt Aufrufe von fremden Adressen (CORS `*` in der Vorgabe);
Cookies sind nicht im Spiel, die Anmeldung läuft über Token im Browser-Speicher.

## Ajna-Instanz

Wie in [HeimatRadar auf einem bestehenden Ajna-Server](setup-bestehendes-ajna.md)
beschrieben: Stand ab September 2026 mit Gastkonten und öffentlichen
Einstellungen, SMTP und `meta.appURL` gesetzt. `meta.appURL` sollte auf die
**Instanz** zeigen, nicht auf die Website — die Passwort-Mail verlinkt
PocketBases eigene Seite dafür.

## Agent

```bash
cd agents
npm install
npm run setup
```

Entscheidend: `HR_PB_URL` = Ajna-Instanz, `PUBLIC_BASE_URL` = Adresse der
**Website** (dorthin zeigen die Links in den Mails: Freigabe, Karte). Der Rest
wie in der Doku zum bestehenden Ajna-Server.

## Alte Adressen

Ohne PocketBase als Webserver gibt es die Weiterleitungen aus
`pb_hooks/frontend.pb.js` (`/karte` → `/karte.html`, `/de/karte`, `/karte?print`)
nicht. Wer gedruckte Flyer mit alten Adressen hat, richtet die Weiterleitungen
beim Webspace-Anbieter ein oder verwendet von Anfang an die `.html`-Adressen.
