// pb_hooks/config.example.js
//
// Vorlage für die lokale HeimatRadar-Konfiguration.
// Kopiere diese Datei nach `config.js` und passe die Werte an.
// (config.js ist via .gitignore lokal und wird NICHT versioniert.)
//
// Weitere Felder (Event-Ort, Google-Maps-Key, Mail-Einstellungen) kommen
// in späteren Phasen dazu (Geocoding/Mail laufen über den Agent).

module.exports = {
  // Ob Stände ohne Login angemeldet werden dürfen und ob dabei eine E-Mail-
  // Adresse Pflicht ist, steht NICHT hier, sondern an EINER Stelle: in den
  // Einstellungen der Ajna-Instanz (Collection `settings`, Schlüssel
  // `signup.guests` und `signup.require_email`, beide öffentlich lesbar).
  // Das Formular liest sie beim Aufruf. Ändern: Verwaltung → Collections →
  // settings. Siehe README, Abschnitt „Konfiguration".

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
  /**
   * Angebotene Sprachen (erste = Default). Jede außer Deutsch braucht eine
   * Datei inc/heimatradar/lang/<code>.js; nicht genannte bleiben unsichtbar.
   */
  languages: { de: "Deutsch", en: "English", tr: "Türkçe", pl: "Polski", uk: "Українська" },
  /** Startseite, auf die "/" weiterleitet ("karte" oder "registrierung"). */
  initial_page: "karte",
  /** Start-Kartenausschnitt. */
  initial_coords: [50.45, 7.543],
  initial_zoom: 15,
  /** Veranstaltungsort (für Adress-Hinweis + Karten-Links). */
  event_plz: "12345",
  event_ort: "Musterstadt",
  event_land: "Deutschland",

  // --- Der Termin ---
  //
  // WARUM DAS HIER STEHT UND NICHT IM HTML: Vorher stand „am 30.05.2026,
  // 9-16 Uhr, in ganz Heimbach-Weis" fest in karte.html UND druck.html — und
  // zwar mitten in einem übersetzbaren Satz. Eine neue Veranstaltung hiess
  // damit: zwei Vorlagen ändern, neu bauen, und weil bei uns der deutsche Satz
  // der Übersetzungsschlüssel IST, auch noch lang/en.js nachziehen. Jedes Jahr,
  // bei jedem Betreiber.
  //
  // Jetzt stehen in den Vorlagen Platzhalter (`{datum}`, `{zeit}`, `{gebiet}`),
  // der Generator setzt diese Werte beim Bauen ein — die Seite bleibt also ohne
  // JavaScript lesbar — und der Übersetzungsschlüssel bleibt der Satz MIT
  // Platzhaltern, also über Termine und Installationen hinweg derselbe.
  /** Tag der Veranstaltung, wie er dastehen soll. */
  event_datum: "30.05.2026",
  /** Uhrzeit, wie sie dastehen soll. */
  event_zeit: "9-16 Uhr",
  /** Gebiet, wie es im Begrüssungssatz steht („ganz Musterstadt", „der Altstadt"). */
  event_gebiet: "ganz Musterstadt",
  /**
   * Wie viele Tage nach der Veranstaltung verfallen die Stände?
   *
   * Der Agent trägt daraus `state.expires_at` in jeden Stand ein, und Ajnas
   * Cron `object_expiry` löscht sie, sobald der Zeitpunkt vorbei ist. Die
   * sieben Tage sind nicht gewählt, sondern die Zusage aus dem
   * Datenschutzhinweis der Anmeldeseite.
   *
   * WICHTIG: Das wirkt nur, wenn bei der Instanz `objects.expiry` auf `true`
   * steht (Verwaltung → Collections → settings). Sonst schreibt der Agent das
   * Datum, und niemand räumt auf — der Agent sagt es beim Start.
   *
   * 0 schaltet es ab: dann steht kein Verfallsdatum in den Ständen.
   */
  event_aufraeumen_tage: 7,

  // --- Wer veranstaltet ---
  //
  // Auch das stand fest in registrierung.html (eine Vereinsadresse und eine
  // Telefonnummer). Für ein Werkzeug, das andere installieren, ist das ein
  // Fehler: der erste Anruf wegen einer Standänderung ging beim falschen
  // Verein ein.
  /** Kontaktadresse für Rückfragen. */
  kontakt_mail: "info@example.org",
  /** Telefonnummer für Rückfragen. Leer lassen, wenn es keine gibt. */
  kontakt_telefon: "01234/567890",
  /** Verantwortlich im Sinne der DSGVO, mit Anschrift — steht im Datenschutzhinweis. */
  kontakt_verantwortlich: "Musterverein e.V., Musterweg 1, 12345 Musterstadt",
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
