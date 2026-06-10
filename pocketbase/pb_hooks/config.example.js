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
}
