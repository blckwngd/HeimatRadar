<sub>[Dokumentation](../README.md) / [Entwicklung](README.md)</sub>

# Arbeitspakete

Was bei HeimatRadar offen ist. Reihenfolge = Priorität. Ein Paket verschwindet
erst, wenn es erledigt und geprüft ist.

## Kleineres

- Türkische, polnische und ukrainische Texte gegenlesen lassen, den
  Datenschutzhinweis zuerst.
- Mails gibt es nur auf Deutsch.
- Noch nie im Ernstfall gelaufen: der Installer auf einem frischen Linux-Server,
  ein Zertifikat für die eigene Domain eines Orts.

- PocketBase 0.36.4 auf die aktuelle Version heben. HeimatRadars Prüfungen laufen mit
  0.40.6 durch (Januar 2027), Ajna selbst ist damit noch nicht geprüft.
  `heimatradar update` tauscht PocketBase bisher nicht aus.
- PocketBase ist umgezogen: Das GitHub-Projekt ist seit Oktober 2026 archiviert und endet
  bei 0.40.6. Neuere Versionen (0.44.0 im Januar 2027) gibt es nur unter ganigeorgiev.com,
  0.36.4 dagegen nur bei GitHub. Beim Update die Adresse in `install.sh` mit umstellen.

## Später: fertiges Docker-Image

**Wozu.** Ajna und HeimatRadar ohne Linux-Kenntnisse starten, auch auf einem NAS, und
mit einem Befehl aktualisieren oder zur vorigen Version zurück.

**Zuschnitt**

- Ein Image für beides: PocketBase mit Ajnas Schema und Regeln, Website, Agent. Die
  Teile passen nur in bestimmten Versionen zusammen, getrennte Images ließen sich
  falsch mischen. Caddy als eigener, unveränderter Container.
- `docker compose` mit zwei Diensten aus demselben Image (Datenbank, Agent).
- Ein Datenordner außerhalb des Images: Datenbank, Mail-Dateien, Zugangsdaten und die
  erzeugten Seiten der Flohmärkte.

**Updates**

- Feste Versionsnummern mit Änderungsliste, nicht nur `latest`.
- Vor jeder Migration legt das Image selbst eine Sicherung an. Zurück auf eine ältere
  Version geht nur zusammen mit dieser Sicherung.
- Neue Images auch ohne eigene Änderungen bauen, wenn Node, PocketBase oder das
  Grundsystem Lücken schließen.

**Vorher nötig**

- Veröffentlichungen mit Versionsnummern.
- Ersteinrichtung im Browser oder über Umgebungsvariablen statt im Terminal.
- Die erzeugten Seiten vom mitgelieferten Teil der Website trennen: Beides liegt heute
  in `pb_public/`.

## Später: Standgebühr

**Wozu.** Orte sollen sagen können: „Wir wollen einen Flohmarkt veranstalten und
eure Software nutzen, aber nichts selbst hosten oder installieren.“ Wer die
Installation betreibt, bekommt dafür eine Entschädigung.

Außerdem sagen viele Teilnehmende bei Regen erst am Tag selbst ab. Eine Gebühr,
die dann nicht mehr erstattet wird, macht die Zusage verbindlicher.

### Stufe 1: ohne Zahlungsanbieter

**Gebühr**

- Freiwillig je Flohmarkt. Ohne Gebühr bleibt alles wie heute, und es fällt auch
  keine Aufwandsgebühr an.
- Die Organisation trägt Betrag und Zahlungsinfos ein. Der Betrag gilt **pro
  Stand**, nicht pro Anmeldung: Wer drei Stände anmeldet, zahlt dreimal.
- Wer sich anmeldet, bekommt Gesamtbetrag und Zahlungsinfos per Mail.
- Ist die Gebühr bezahlt, schaltet die Organisation den Eintrag von Hand frei.

**Absage und Erstattung**

- Einstellbar je Flohmarkt: Bis **x Tage vor der Veranstaltung** lässt sich die
  Anmeldung mit Erstattung zurückziehen. Danach bleibt die Gebühr beim
  Veranstalter.
- Die Frist steht bei der Anmeldung, in der Mail mit den Zahlungsinfos und beim
  Zurückziehen.
- Um die Erstattung selbst kümmert sich die Organisation. HeimatRadar meldet ihr,
  wer rechtzeitig abgesagt und schon bezahlt hat.

**Aufwandsgebühr des Betreibers**

- Ein Anteil der Einnahmen, zum Beispiel 20 %. Es zählen alle Stände, deren Gebühr
  bezahlt und nicht erstattet wurde.
- Der Satz ist je Installation einstellbar, damit andere Initiativen ein Hosting
  zu eigenen Bedingungen anbieten können.
- Beispiel: 40 bezahlte Stände zu 5 € sind 200 € Einnahmen, bei 20 % gehen davon
  40 € an den Betreiber.

### Stufe 2: PayPal

- Denkbar ist, dass Teilnehmende direkt mit PayPal bezahlen.

### Vor dem Bau zu klären

- Wann und wie rechnet der Betreiber mit der Organisation ab?
- Was gilt, wenn der Veranstalter selbst absagt?
- Was gilt, wenn jemand nach der Zahlung die Zahl der Stände ändert?
- Steuern, Rechnungen, Erstattungsregel und Nutzungsbedingungen mit jemandem vom
  Fach klären.

### Technisch zu beachten

- Der Datensatz eines Flohmarkts ist öffentlich lesbar. Kontodaten gehören nicht
  hinein, sondern an eine Stelle, die nur Agent und Organisation lesen.
- Ob und für wie viele Stände bezahlt wurde, darf nicht im Stand stehen: Den können
  die Teilnehmenden selbst ändern. Vorbild ist die Liste der Freigaben.
- Stände verschwinden beim Zurückziehen und sieben Tage nach dem Termin. Für die
  Abrechnung müssen Anzahl und Betrag ohne persönliche Daten erhalten bleiben.

<!-- nav -->

---

Zurück: [Für Entwickler:innen](README.md) · Weiter: **[Auftrag an die Ajna-Sitzung: Gastkonten, anonyme Agent-Kommandos, HeimatRadar als Ajna-App](ajna-auftrag-gastkonten.md)**
