# Fremde Bibliotheken

Liegen hier statt auf fremden Servern: Kein Besuch der Website soll bei Dritten
auftauchen, und die Karte soll nicht leer bleiben, wenn dort etwas hakt.

| Ordner | Paket | Version |
|---|---|---|
| `pico` | @picocss/pico | 2.1.1 |
| `leaflet` | leaflet | 1.9.4 |
| `maplibre` | maplibre-gl | 4.7.1 |
| `maplibre` | @maplibre/maplibre-gl-leaflet | 0.0.22 |
| `markercluster` | leaflet.markercluster | 1.5.3 |
| `gesture-handling` | leaflet-gesture-handling | 1.2.2 |
| `fullscreen` | leaflet-fullscreen | 1.0.1 |

Aktualisieren: `npm pack <paket>@<version>`, die Dateien aus `dist/` hierher
kopieren, Zeilen mit `sourceMappingURL` entfernen, Version hier eintragen.
