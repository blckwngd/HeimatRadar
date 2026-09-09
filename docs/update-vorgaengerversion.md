# Update von der Vorgängerversion (Stand bis Juni 2026)

Die Vorgängerversion hatte ein eigenes Schema (`dorfflohmarkt`, Sicht `staende`),
serverseitig gerenderte Seiten und PocketBase 0.23. Ein Update ist möglich, ohne
dass Teilnehmende etwas merken: Die alten Adressen (auch auf Flyern und
QR-Codes) und die Bearbeiten-Links (E-Mail + Schlüssel) funktionieren weiter.
Der alte Stand bleibt als Tag `legacy-ssr-2026-06` erreichbar.

1. **Sicherung:** den Ordner `pocketbase/pb_data` kopieren.
2. **PocketBase 0.36.x** besorgen (die Datei liegt nicht mehr im Repo) und in
   `pocketbase/` ablegen. PocketBase hebt die Datenbank beim ersten Start
   selbst auf den neuen Stand.
3. `git pull`, dann PocketBase starten. Drei Migrationen laufen: Die erste
   macht Kontonamen eindeutig (leere bekommen `gast-…`, doppelte einen
   Zusatz), die zweite legt Ajnas Collections an, die dritte die öffentlichen
   Anmelde-Einstellungen. Die alten Collections bleiben unangetastet, es geht
   nichts verloren.
4. Agent einrichten und starten (`cd agents && npm install && npm run setup
   && npm start`). Google-Key, Empfänger der Benachrichtigung und SMTP gehören
   jetzt in `agents/.env`; die alten `config.js`-Schlüssel
   `google_maps_api_key`, `admin_token`, `mail_*`, `allowAnonymousEntries` und
   `require_email` werden nicht mehr gelesen (die letzten beiden sind jetzt
   Einstellungen der Instanz, siehe [Konfiguration](konfiguration.md)).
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
Übersetzungen nach `lang/en.js` (siehe [Konfiguration](konfiguration.md)).
Die Mail-Texte stehen im Agenten.

Wer stattdessen auf einen frischen Server umziehen will: dort den
[Installer](installation.md) laufen lassen, dann `pb_data` **nicht** kopieren,
sondern die alten Stände mit `tools/migrate-legacy.mjs` gegen die neue Instanz
übernehmen (das Werkzeug liest die alte Datenbank, siehe Kopf der Datei).
