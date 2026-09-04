// de.example.js — Vorlage für lang/de.js: deutsche Sätze je Veranstaltung
// UMFORMULIEREN, ohne die HTML-Vorlagen anzufassen. Links der Satz, wie er in
// frontend/*.html sichtbar steht; rechts, was stattdessen erscheinen soll.
//
//   Kopie als de.js anlegen → anpassen → im Ordner agents/: npm run build
//
// Der neue Satz ist danach auch der Schlüssel für lang/en.js: Wer hier
// umformuliert, trägt die englische Fassung dort unter dem neuen Satz nach —
// der Build warnt, was fehlt. Enthält ein Wert HTML, wird er als HTML
// eingesetzt; sonst als reiner Text.
//
// de.js ist bewusst nicht im Git (config.* und lang/de.js sind je Installation).

export const texte = {
  'Willkommen beim Hof- und Gartenflohmarkt': 'Willkommen beim Hof- und Gartenflohmarkt Musterstadt',
  'am 30.05.2026, 9-16 Uhr, in ganz Heimbach-Weis': 'am 6. Juni 2027, 10-16 Uhr, in ganz Musterstadt',
  'Teilnahme am Hof- und Gartenflohmarkt am 30. Mai 2026': 'Teilnahme am Hof- und Gartenflohmarkt am 6. Juni 2027',
}
