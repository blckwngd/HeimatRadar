// pb_hooks/config.example.js
//
// Vorlage für die lokale HeimatRadar-Konfiguration.
// Kopiere diese Datei nach `config.js` und passe die Werte an.
// (config.js ist via .gitignore lokal und wird NICHT versioniert.)
//
// Weitere Felder (Event-Ort, Google-Maps-Key, Mail-Einstellungen) kommen
// in späteren Phasen dazu (Geocoding/Mail laufen über den Agent).

module.exports = {
  /**
   * Dürfen nicht-eingeloggte Besucher Stände anmelden?
   * Bestimmt, was das Formular anbietet. Ob der SERVER Konten ohne Login
   * annimmt, entscheidet die Ajna-Instanz (Collection `settings`, Schlüssel
   * `signup.guests`, Vorgabe true). Agent und `npm run setup` melden, wenn
   * beides nicht zusammenpasst.
   */
  allowAnonymousEntries: true,

  /**
   * Muss bei der Anmeldung eine E-Mail-Adresse angegeben werden?
   *   true  → Pflichtfeld (Bestätigungsmail, Passwort-Mail, Bearbeiten-Link)
   *   false → optional; ohne Adresse ist der Eintrag nur auf dem Gerät der
   *           Anmeldung bearbeitbar. Wirkt nur, wenn auch die Ajna-Instanz
   *           Gäste ohne Adresse zulässt: `settings`-Datensatz mit
   *           key = signup.require_email, value = false (Vorgabe true) —
   *           sonst weist der Server ab (403 guest_email_required).
   *           `npm run setup` prüft das und bietet an, es zu setzen.
   */
  require_email: true,

  /**
   * Müssen neue Einträge erst durch eine:n Admin verifiziert werden,
   * bevor sie öffentlich auf der Karte erscheinen?
   *   true  → Eintrag bleibt privat bis zur Verifizierung (keine everyone-ACE)
   *   false → Eintrag ist sofort öffentlich (everyone:view-ACE bei Anlage)
   */
  requireEntryValidation: true,

  // Ein Admin-Token gibt es hier nicht mehr: Die Annehmen/Ablehnen-Links
  // signiert und prüft der Agent selbst (ADMIN_TOKEN in agents/.env).

  // --- Website ---
  /**
   * Basis-URL der PocketBase-Instanz, die der Browser anspricht.
   *
   * LEER LASSEN, wenn PocketBase die Website selbst ausliefert (Normalfall) —
   * dann nimmt sie automatisch dieselbe Adresse, unter der sie geöffnet wurde.
   * Ein fest eingetragenes "http://127.0.0.1:8090" wäre unter einer echten
   * Domain der Rechner des BESUCHERS und die Karte bliebe leer.
   *
   * Nur ausfüllen, wenn die Website getrennt gehostet wird (eigener Webspace,
   * CDN) — dann hier die öffentliche Adresse der PocketBase eintragen.
   */
  pocketbase_uri: "",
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
  /**
   * Wie stark wird gruppiert? Radius in BILDSCHIRMPUNKTEN — Nadeln, die enger
   * beieinander liegen, wandern in eine Gruppe. Klein = viele Einzelnadeln
   * (in dichten Straßen unübersichtlich), groß = wenige dicke Gruppen (man
   * muss weit hineinzoomen). Leaflets Vorgabe ist 80; für ein Dorf sind 40–60
   * meist angenehm.
   *
   * Zum Ausprobieren OHNE Neubau: `?cluster=30` an die Karten-Adresse hängen,
   * `?cluster=off` schaltet das Gruppieren ganz ab.
   */
  cluster_radius: 45,
  /**
   * Ab dieser Zoomstufe wird nicht mehr gruppiert, egal wie eng es ist —
   * beim Heranzoomen auf eine Straße erscheint dann jeder Stand einzeln.
   * 0 = immer gruppieren.
   */
  cluster_max_zoom: 18,
}
