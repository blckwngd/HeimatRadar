# Mehrere Flohmärkte auf einer Instanz

Eine HeimatRadar-Installation kann beliebig viele Flohmärkte tragen. Jeder hat
seine eigene Adresse, seinen Termin, seinen Kontakt, seine Organisation und
seine eigene Anmeldung. Server, Datenbank und Agent gibt es nur einmal.

| | Haupt-Flohmarkt | weitere |
|---|---|---|
| Adresse | `https://<domain>/` | `https://<domain>/<ort>/` |
| Angaben | `pb_hooks/config.js`, `agents/.env` | Assistent und Einstellungsseite |
| Organisation | `ORGA_GRUPPE` | eigene Gruppe, vom Agenten angelegt |
| Benachrichtigungen | `ADMIN_EMAIL` | alle Mitglieder der Organisation |

## Einrichten

Einmalig festlegen, wer Flohmärkte anlegen darf:

1. In der PocketBase-Verwaltung unter *Collections → groups* eine Gruppe
   anlegen, zum Beispiel `HeimatRadar-Betreiber`, und die Konten eintragen.
2. In `agents/.env` den Namen setzen: `BETREIBER_GRUPPE=HeimatRadar-Betreiber`
3. Agent neu starten.

Mitglieder sehen danach den Menüpunkt **Flohmärkte**. Der Assistent fragt Ort,
Termin, Kontakt und Organisation ab. DNS, Zertifikat und Webserver bleiben, wie
sie sind.

Der Agent muss in `pocketbase/pb_public/` schreiben dürfen und auf demselben
Rechner laufen wie die Website. Die Ordner je Ort sind erzeugt und nicht im Git;
bei jedem Start schreibt der Agent sie neu.

### Eigene Domain für einen Ort

Eine Weiterleitung genügt, in Caddy:

```
flohmarkt.anderer-ort.de {
    redir https://<domain>/<ort>/karte.html
}
```

## Was getrennt ist

* **Anmeldungen.** Eine Organisation sieht nur die Stände ihres Flohmarkts.
  Der Agent hält die Zugehörigkeit fest; ändert jemand `state.market`, setzt er
  sie zurück.
* **Kontaktdaten.** Sie liegen je Stand in einem eigenen Datensatz. Wer an zwei
  Orten teilnimmt, gibt jedem Ort seine Angaben einzeln.
* **Anmeldung öffnen und schließen, Bereinigen, Adressliste, Einstellungen.**
  Der Agent prüft bei jedem Auftrag die Mitgliedschaft in der Gruppe dieses Ortes.

Gemeinsam ist das **Konto**: Eine E-Mail-Adresse gilt für alle Orte der Instanz.
Bereinigt ein Ort, bleibt ein Konto bestehen, solange es anderswo gebraucht wird.

**Betreiber stehen darüber.** Sie können die Organisation jedes Ortes ändern und
sich damit auch selbst aufnehmen; wer Superuser ist, sieht ohnehin alles. Die
Gruppe deshalb klein halten.

## Datenschutz

Verantwortlich für die Teilnehmerdaten ist, wer den Flohmarkt veranstaltet; so
steht es auch im Datenschutzhinweis der jeweiligen Seite. Wer die Instanz für
andere betreibt, verarbeitet die Daten in deren Auftrag. Dafür ist in der Regel
ein Vertrag zur Auftragsverarbeitung nach Art. 28 DSGVO nötig.

## Entfernen

In der Übersicht über **entfernen**, sobald der Flohmarkt leer ist: erst in der
Orga-Sicht bereinigen. Solange Kontaktdaten für Erinnerungen aufbewahrt werden,
bleibt er bestehen.

## Technisch

| Was | Wo |
|---|---|
| Angaben eines Flohmarkts | `settings`, Schlüssel `heimatradar.market.<ort>` (öffentlich lesbar, nur der Agent schreibt) |
| Zugehörigkeit eines Stands | `state.market`; leer = Haupt-Flohmarkt |
| Kontaktdaten | Objekt `fleamarket-contact` |
| Aufträge der Einstellungsseiten | Objekt `fleamarket-job`, nur für Absender und Agent sichtbar |

Aufträge laufen nicht über den Kommandokanal des Agenten: Den kann jedes
angemeldete Konto mitlesen, und in Aufträgen stehen E-Mail-Adressen.
