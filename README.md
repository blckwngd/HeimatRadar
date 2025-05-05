# HeimatRadar: Ein Verwaltungstool für dezentrale Hof- und Gartenmärkte

## Projektbeschreibung

Dieses Tool dient der Verwaltung und Organisation von dezentralen Hof- und Gartenmärkten. Es ermöglicht den Anwohnern und Anwohnerinnen, Stände auf ihren Grundstücken anzumelden, um gebrauchte Waren anzubieten. Die Software unterstützt die Organisatoren bei der Verwaltung der teilnehmenden Haushalte und erstellt eine interaktive Karte, um Besucher*innen eine einfache Orientierung zu ermöglichen.

Durch die teilautomatisierte Verwaltung reduziert das Tool den Arbeitsaufwand für die ehrenamtlichen Organisatorinnen und Organisatoren erheblich.

## STATUS

Die Software befindet sich in der Überarbeitung und Erweiterung. Der aktuelle Stand im Repository ist *nicht* ohne weiteres lauffähig.
Bis zur ersten voll lauffähigen Version dient der Code dazu, den Fortschritt des Projekts zu verfolgen und zu dokumentieren.

### FUNKTIONSUMFANG (in Entwicklung)

- **Teilnehmerregistrierung**: Einfache Registrierung für teilnehmende Haushalte.
- **Interaktive Karte**: Automatische Erstellung einer Karte mit allen teilnehmenden Ständen für Besucher.
- **Automatisierte Benachrichtigungen**: Admins werden automatisch überneue Einträge informiert.
- **Verifikation**: Admins können neue Einträge verifizieren, bevor diese in die Karte aufgenommen werden.
- **Druckansicht**: Überblick über die teilnehmenden Stände mit jeweiligem Angebot.

## INSTALLATION

> **Hinweis:** Dieses Tool befindet sich aktuell in der Entwicklung. Die nachfolgenden Schritte zur Installation und Verwendung können sich noch ändern.


1. Repository klonen: 
``git clone https://github.com/blckwngd/HeimatRadar.git``

2. Pocketbase installieren
   - Folge den Anweisungen auf https://pocketbase.io um eine lokale Pocketbase-Installation aufzusetzen.
   - Nutze als Startverzeichnis für Pocketbase das Verzeichnis "pocketbase" der Anwendung. 
   - Alternativ kannst du die mitgelieferte Pocketbase-Anwendung (Windows oder Linux) im Verzeichnis `pocketbase` nutzen:
``pocketbase.exe serve --dev --hooksWatch`` bzw.
``./pocketbase serve --dev --hooksWatch``

3. Konfiguration von Pocketbase
   - Beim ersten Start wirst du dazu aufgefordert einen Superuser anzulegen.
   - Im Backend (z.B. http://127.0.0.1:8090/_/) muss unter `Settings` -> `Mail Settings` ein SMTP-Server konfiguriert werden.
   - Passe die übrigen Einstellungen nach Bedarf an

4. Import des Datenbank-Schemas
   - Klicke unter `Settings` -> `Import Collections` auf `Load from JSON File`
   - Lade die Datei `sql\pb_schema.json` um die erforderlichen Collections zu erzeugen.

5. Anpassen der Texte und Übersetzungen
   - Alle Texte sind im Verzeichnis `pocketbase/pb_publich/i18n/` definiert. Dort können Inhalte und Übersetzungen an die jeweiligen Anforderungen angepasst werden.
   - Email-Templates sind im Verzeichnis `pocketbase/pb_hooks/templates` definiert und können direkt bearbeitet werden. Mehrsprachige Mails sind (noch) nicht möglich.

6. Anpassen der Konfiguration
   - Kopiere die Datei `pocketbase/pb_hooks/config.example.js` in `config.js`.
   - Passe darin alle benötigten Einstellungen an. Das beinhaltet unter Anderem:
     - Dein Google Maps API-Key (für GeoCoding)
     - verfügbare Sprachen für die Übersetzung
     - Ort der Veranstaltung
     - Einstellungen für den Mailversand

## NUTZUNG

Nach dem Start von Pocketbase (s. 2.) ist HeimatRadar sofort unter der angezeigten URL aufrufbar.Die Standard-Pfade sind:
   - http://127.0.0.1:8090/registrierung (Registrierung für Event-Teilnehmer*innen)
   - http://127.0.0.1:8090/karte (Für die interaktive Karte und eine Liste der Einträge)

## ADMINISTRATION

Administrative Tätigkeiten wie Löschen und Bearbeiten von Einträgen kann im Pocketbase-Backend (Standard: http://127.0.0.1:8090/_/) vorgenommen werden.
Hier kann für die einzelnen Einträge auch ein Icon definiert werden.
Die aktuell verfügbaren Icons sind:
  - store (🏪)
  - cart (🛒)
  - food (🍴)
  - coffee (☕)
  - info (ℹ️)
  - parking (🅿️)
  - restroom (🚾)

## Mitwirken
Beiträge und Verbesserungsvorschläge sind willkommen! Bitte erstelle einen Issue oder einen Pull-Request, falls du Ideen oder Bugfixes hast.

## Lizenz
Dieses Projekt steht unter der MIT-Lizenz. Weitere Informationen findest du in der Datei LICENSE.
