<sub>[Dokumentation](../README.md) / [Betrieb](README.md)</sub>

# Einstellungen

Für den normalen Betrieb musst du hier nichts tun. Ort, Termin, Kontakt und Organisation
gibst du im Browser ein (_siehe [Flohmärkte verwalten](flohmaerkte-verwalten.md)_).

Diese Seite ist für alles Übrige:

- [Zugangsdaten](#zugangsdaten): Mailversand oder Google-Schlüssel nachtragen
- [Website anpassen](#website-anpassen): Sprachen wählen, Freigabe abschalten
- [Texte und Sprachen](#texte-und-sprachen): anders formulieren oder übersetzen
- [Regeln der Instanz](#regeln-der-instanz): Anmeldung ohne E-Mail-Adresse erlauben

## Zugangsdaten

Datei `agents/.env`. Am einfachsten über den Assistenten: `heimatradar setup` auf
einem Server mit dem Installer, sonst `npm run setup` im Ordner `agents`. Danach
den Agenten neu starten. (Der *Agent* ist der Hintergrund-Dienst, der Mails
verschickt und Freigaben ausführt.)

| Angabe | Bedeutung |
|---|---|
| `HR_PB_URL`, `HR_SU_EMAIL`, `HR_SU_PASSWORD` | Datenbank und Superuser, mit dem sich der Agent anmeldet |
| `PUBLIC_BASE_URL` | Adresse der Website; steht in den Links der Mails |
| `BETREIBER_EMAIL` | wer als Erstes Flohmärkte anlegen darf. Wird nur gelesen, solange es keine Betreiber gibt |
| `ADMIN_TOKEN` | sichert die Annehmen/Ablehnen-Links; erzeugt der Assistent |
| `GOOGLE_MAPS_API_KEY` | macht aus Adressen Kartenpins |
| `SMTP_…` | Mailversand |
| `MAIL_PAUSE_MS` | optional: Pause zwischen zwei Mails einer Rundmail in Millisekunden (Vorgabe 2000) |
| `ADR_MAX_KM` | optional: ab welcher Entfernung zu den übrigen Ständen „Adresse prüfen“ erscheint (Vorgabe 15) |

**Google-Schlüssel:** [console.cloud.google.com](https://console.cloud.google.com/)
→ APIs → „Geocoding API“ aktivieren → Anmeldedaten → API-Schlüssel. Am besten auf
diese eine API einschränken. Ohne Schlüssel stehen die Stände in der Liste, aber
nicht als Pin auf der Karte. Trägst du ihn später nach, holt der Agent die Pins
beim nächsten Start nach.

**Mailversand gibt es an zwei Stellen.** Die Mails zu Anmeldungen verschickt der
Agent (`agents/.env`). Die Passwort-Mails verschickt die Datenbank
(Verwaltung → *Settings → Mail settings*). Der Installer trägt beides ein. Ohne
Mailversand stehen die Mails im Protokoll des Agenten.

## Website anpassen

Alles hat eine Voreinstellung. Nur wenn du etwas ändern willst: in
`pocketbase/pb_hooks/` die Datei `config.example.js` als `config.js` kopieren und
dort anpassen. Danach im Ordner `agents`: `npm run build`, und den Agenten neu
starten. Die Werte gelten für alle Flohmärkte der Installation.

| Schlüssel | Vorgabe | Bedeutung |
|---|---|---|
| `requireEntryValidation` | `true` | Stände erscheinen erst nach der Freigabe |
| `enable_entry_edit` | `true` | Teilnehmende dürfen ihre Stände selbst bearbeiten |
| `languages` | alle fünf | angebotene Sprachen |
| `initial_zoom` | `15` | Startzoom der Karte |
| `enable_clustering`, `cluster_radius`, `cluster_max_zoom` | an, `45`, `18` | eng liegende Pins zusammenfassen |
| `pocketbase_uri` | leer | nur bei [getrennt gehosteter Website](website-getrennt.md) |

## Texte und Sprachen

Mitgeliefert sind Deutsch, Englisch, Türkisch, Polnisch und Ukrainisch. Die
letzten drei sind maschinell übersetzt und noch nicht gegengelesen.

- **Deutschen Text ändern:** im Ordner `pocketbase/pb_public/inc/heimatradar/lang/`
  die Datei `de.example.js` als `de.js` kopieren und darin den bisherigen Satz und
  den neuen eintragen. `{datum}`, `{ort}` und die übrigen Platzhalter setzt jeder
  Flohmarkt selbst ein.
- **Übersetzung ändern:** im selben Ordner, zum Beispiel `en.js`. Links steht der
  deutsche Satz, rechts die Übersetzung.
- **Mails:** Texte an Teilnehmende passt jeder Flohmarkt selbst an, siehe
  [Mails anpassen](../organisation/mails.md#mails-anpassen). Die Standardtexte stehen in
  `agents/mail-templates.mjs`, die übrigen Mails in `agents/heimatradar-bridge.mjs`.
  Alle sind nur auf Deutsch.

Danach wieder `npm run build` und den Agenten neu starten.

## Regeln der Instanz

Diese Regeln setzt der Server durch. Sie gelten für alle Flohmärkte und stehen in
der Verwaltung (`https://<deine-domain>/_/`) unter *Collections → settings*.

| Schlüssel | Vorgabe | Bedeutung |
|---|---|---|
| `signup.guests` | `true` | Stand anmelden ohne vorheriges Konto |
| `signup.require_email` | `true` | E-Mail-Adresse ist Pflicht. Ohne Adresse lässt sich ein Stand nur über den Bearbeiten-Link ändern |
| `objects.expiry` | `true` | abgelaufene Stände und Kontaktdaten automatisch löschen. **Bitte eingeschaltet lassen**, der Datenschutzhinweis sagt es zu |
| `client.access` | Installer: `superusers` | wer Ajnas eigenen Web-Client öffnen darf |

Einträge, die mit `heimatradar.` beginnen, pflegt der Agent. Bitte nicht von Hand
ändern.

## Einen Blick in die Daten werfen

In der Verwaltung liegen Stände, Kontaktdaten und Aufträge unter `objects`, die
Konten unter `users`, die Teams unter `groups`. Was dahintersteckt, erklärt
[Für Entwickler:innen](../entwicklung/README.md#daten-und-rechte).

<!-- nav -->

---

Zurück: [Wartung und Fehlersuche](wartung.md) · Weiter: **[Installation von Hand](installation-von-hand.md)**
