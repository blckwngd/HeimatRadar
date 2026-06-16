// pb_hooks/config.example.js
//
// Vorlage für die lokale HeimatRadar-Konfiguration.
// Kopiere diese Datei nach `config.js` und passe die Werte an.
// (config.js ist via .gitignore lokal und wird NICHT versioniert.)
//
// Weitere Felder (Event-Ort, Google-Maps-Key, Mail-Einstellungen) kommen
// in späteren Phasen dazu (Geocoding/Mail laufen über den Agent).

module.exports = {
  /** Dürfen nicht-eingeloggte Besucher Stände anmelden? */
  allowAnonymousEntries: true,

  /**
   * Müssen neue Einträge erst durch eine:n Admin verifiziert werden,
   * bevor sie öffentlich auf der Karte erscheinen?
   *   true  → Eintrag bleibt privat bis zur Verifizierung (keine everyone-ACE)
   *   false → Eintrag ist sofort öffentlich (everyone:view-ACE bei Anlage)
   */
  requireEntryValidation: true,

  /**
   * Token für die Admin-Direktlinks (Accept/Reject), die in der
   * Benachrichtigungs-Mail an die Organisator:innen verschickt werden.
   * Lange Zufallszeichenkette wählen.
   */
  admin_token: "DEIN_ADMIN_TOKEN_HIER",

  // --- Frontend (SSR-Seiten) ---
  /** Basis-URL der PocketBase-Instanz (für den Browser-Client). */
  pocketbase_uri: "http://127.0.0.1:8090",
  /** Verfügbare Sprachen (erste = Default). */
  languages: { de: "Deutsch", en: "English" },
  /** Startseite, auf die "/" weiterleitet ("karte" oder "registrierung"). */
  initial_page: "karte",
  /** Start-Kartenausschnitt. */
  initial_coords: [50.45, 7.543],
  initial_zoom: 15,
  /** Veranstaltungsort (für Adress-Hinweis + Karten-Links). */
  event_plz: "12345",
  event_ort: "Musterstadt",
  event_land: "Deutschland",
  /** Bearbeiten eigener Einträge per Login aktivieren? */
  enable_entry_edit: true,

  /** Marker bei dichten Lagen auf der Karte gruppieren (Clustering)? */
  enable_clustering: false,
}
