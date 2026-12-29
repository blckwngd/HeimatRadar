// config.example.js — Vorlage für config.js.
//
// DIESE DATEI BRAUCHST DU NUR, WENN DU ETWAS ÄNDERN WILLST. Ohne config.js gelten
// die Werte, die hier stehen. Termin, Ort und Kontakt gehören nicht hierher,
// sondern zum einzelnen Flohmarkt (Assistent auf flohmaerkte.html).
//
// Kopie als config.js anlegen, ändern, danach in agents/: npm run build
// und den Agenten neu starten. config.js liegt nicht im Git.

module.exports = {
  /** Müssen Stände freigegeben werden, bevor sie auf der Karte erscheinen? */
  requireEntryValidation: true,

  /** Dürfen Teilnehmende ihre Stände selbst bearbeiten? */
  enable_entry_edit: true,

  /** Angebotene Sprachen. Jede außer Deutsch braucht inc/heimatradar/lang/<code>.js. */
  languages: { de: "Deutsch", en: "English", tr: "Türkçe", pl: "Polski", uk: "Українська" },

  /** Startzoom der Karte. */
  initial_zoom: 15,

  /** Eng beieinander liegende Pins zusammenfassen? */
  enable_clustering: true,
  /** Wie eng, in Bildschirmpunkten. Ausprobieren: ?cluster=30 an die Karten-Adresse hängen. */
  cluster_radius: 45,
  /** Ab dieser Zoomstufe steht jeder Pin einzeln. 0 = nie. */
  cluster_max_zoom: 18,

  /** Nur, wenn die Website getrennt gehostet wird: Adresse der PocketBase-Instanz. */
  pocketbase_uri: "",
}
