<sub>[Dokumentation](../README.md) / [Betrieb](README.md)</sub>

# Vor dem ersten Einsatz

HeimatRadar läuft nach der Installation sofort. Bevor sich echte Menschen anmelden,
solltest du diese Punkte durchgehen.

## Empfehlungen

### Impressum und Datenschutz _Pflicht_

Trag deine Angaben unter **Flohmärkte → Betreiber und Impressum** ein. Sie stehen dann
auf jeder Seite.

Der Datenschutztext ist vorbereitet und nennt dich und die Organisation des Flohmarkts.
**Lass ihn vorher von einer fachkundigen Person prüfen!**

### Vertrag mit fremden Veranstaltern _bei Hosting für andere_

Verantwortlich für die Daten ist, wer den Flohmarkt veranstaltet. Betreibst du
HeimatRadar für andere, braucht ihr in der Regel einen Vertrag zur Auftragsverarbeitung
(Art. 28 DSGVO).

### Mailversand _sehr empfohlen_

Ohne SMTP bekommt niemand eine Bestätigung. Trag ihn mit `heimatradar setup` ein, schick
eine Testmail und sieh auch im Spam nach.

> Mail-Anbieter begrenzen die Zahl der Mails je Stunde und Tag. Prüf die Grenze vor der
> ersten Rundmail.

### Sicherung außerhalb des Servers _sehr empfohlen_

Jede Nacht um 3 Uhr entsteht eine Sicherung, sieben werden behalten. Sie liegen auf
demselben Server: **Fällt er aus, sind auch sie weg!**

Lade deshalb regelmäßig eine herunter, in der Verwaltung unter *Settings → Backups*.
Dort lässt sie sich auch wiederherstellen.

### Probelauf _sehr empfohlen_

1. Einen Stand anmelden.
2. Ihn freigeben und auf der Karte suchen.
3. Ihn wieder löschen.

### Überwachung _empfohlen_

GitHub kann deine Installation alle halbe Stunde prüfen und dir bei einer Störung eine
Mail schicken:

1. Das HeimatRadar-Repository forken.
2. Im Fork unter *Settings → Secrets and variables → Actions → Variables* die Variable
   `MONITOR_URL` mit deiner Adresse anlegen.
3. Im Reiter *Actions* die Workflows einschalten. In Forks sind sie anfangs aus.

> GitHub schaltet solche Zeitpläne ab, wenn im Repository 60 Tage lang nichts passiert.

Von Hand prüfst du mit `node tools/monitor.mjs https://<deine-domain>`.

### Eigene Domain für einen Ort _freiwillig_

Ein Flohmarkt kann zusätzlich unter `flohmarkt.musterdorf.de` erreichbar sein:
[Anleitung](flohmaerkte-verwalten.md#eine-eigene-domain-für-einen-ort).

<!-- nav -->

---

Zurück: [Flohmärkte verwalten](flohmaerkte-verwalten.md) · Weiter: **[Wartung und Fehlersuche](wartung.md)**
