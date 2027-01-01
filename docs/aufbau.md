<sub>[Dokumentation](README.md) / Erste Schritte</sub>

# So hängt alles zusammen

Drei Namen tauchen überall auf: **Ajna**, **HeimatRadar** und **Flohmarkt**. Sie
bauen aufeinander auf wie Grundstück, Haus und Wohnung.

```mermaid
flowchart TB
  subgraph server["Ein Server"]
    subgraph ajna["Ebene 1: Ajna, das Fundament"]
      subgraph hr["Ebene 2: HeimatRadar, die Anwendung"]
        m1["Flohmarkt<br>Musterdorf"]
        m2["Flohmarkt<br>Beispielstadt"]
        m3["Flohmarkt …"]
      end
    end
  end
```

| | Ajna | HeimatRadar | Flohmarkt |
|---|---|---|---|
| **Vergleich** | Grundstück mit Strom und Wasser | das Haus darauf | eine Wohnung darin |
| **Aufgabe** | speichert Daten, verwaltet Konten und Rechte, meldet Änderungen live | Website, Anmeldung, Karte, Freigabe, Mails | Ort, Termin, Team und Stände |
| **Entsteht durch** | Installation | Installation | einen Assistenten im Browser |
| **Wie oft** | einmal je Server | einmal je Server | beliebig viele |
| **Zuständig** | Betreiber | Betreiber | Organisation |
| **Adresse** | `https://<deine-domain>/_/` (Verwaltung) | `https://<deine-domain>/` | `https://<deine-domain>/<ort>/` |

## Was das praktisch heißt

- **Für einen weiteren Flohmarkt wird nichts installiert.** Ein Server trägt viele
  Orte, jeder mit eigenem Team. Die Teams sehen gegenseitig keine Kontaktdaten.
- **Ajna musst du nicht vorher haben.** Der Installer bringt beides mit. Wer schon
  einen Ajna-Server betreibt, setzt nur HeimatRadar darauf.
- **HeimatRadar ersetzt Ajna nicht.** Ajna kann auch ganz andere Anwendungen tragen.
  HeimatRadar ist eine davon.

## Wer macht was?

| Rolle | Aufgabe | Anleitung |
|---|---|---|
| **Betreiber** | Server, Installation, Updates, Sicherung; legt Flohmärkte an und lädt die Organisation ein | [Betrieb](betrieb/README.md) |
| **Organisation** | führt einen Flohmarkt: Anmeldungen, Mails, Termin | [Organisation](organisation/README.md) |
| **Teilnehmende** | melden einen Stand an | keine nötig |

Betreiber und Organisation dürfen dieselbe Person sein.

## Was auf dem Server läuft

| Teil | gehört zu | Aufgabe |
|---|---|---|
| **PocketBase** mit Ajnas Schema und Regeln | Ajna | Datenbank, Anmeldung, Rechte |
| **Ajna-Client** mit Backend (freiwillig) | Ajna | Ajnas eigene Oberfläche, für Flohmärkte nicht nötig |
| **Website** | HeimatRadar | Seiten für Karte, Anmeldung und Organisation |
| **Agent** | HeimatRadar | Hintergrund-Dienst: verschickt Mails, führt Freigaben aus, sucht Adressen, legt Flohmärkte an |
| **Caddy** | beide | Webserver, kümmert sich um HTTPS |

<!-- nav -->

---

Zurück: [Einführung](README.md) · Weiter: **[Häufige Fragen](faq.md)**
