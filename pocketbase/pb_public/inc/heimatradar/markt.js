// markt.js — Formular eines Flohmarkts, gemeinsam für den Assistenten
// (flohmaerkte.html) und die Einstellungen (einstellungen.html).
//
// Geprüft wird im AGENTEN (agents/markets.mjs); hier werden seine Codes nur an
// die Felder geschrieben. So gibt es die Regeln genau einmal.

const MARKT_FELDER = ['name', 'zip', 'city', 'country', 'area', 'date', 'time_from', 'time_to', 'signup_until',
  'contact_email', 'contact_phone', 'controller', 'domain']

const MARKT_FEHLER = {
  missing: 'Bitte ausfüllen.',
  invalid: 'Bitte die Eingabe prüfen.',
  past: 'Dieser Termin liegt in der Vergangenheit.',
  after_event: 'Der Anmeldeschluss liegt nach dem Flohmarkt.',
  taken: 'Diese Adresse ist schon vergeben.',
  reserved: 'Diese Adresse ist nicht möglich.',
  placeholder: 'Diesen Platzhalter gibt es hier nicht. Bitte die geschweiften Klammern prüfen.',
  file: 'Diese Datei geht nicht. Möglich sind PDF, Bilder, Office-, Text- und Kalenderdateien bis 5 MB.',
  files: 'Höchstens fünf Dateien und zusammen höchstens 8 MB.',
  format: 'Nur Kleinbuchstaben, Ziffern und Bindestriche, mindestens zwei Zeichen.',
}

/** Meldung zu einem Auftrag, der nicht geklappt hat. */
const AUFTRAG_FEHLER = {
  denied: 'Dafür fehlt dir die Berechtigung.',
  timeout: 'Der HeimatRadar-Dienst antwortet nicht. Bitte später erneut versuchen.',
  last_member: 'Mindestens eine Person muss in der Organisation bleiben.',
  not_empty: 'Es gibt noch Stände oder Kontaktdaten. Erst bereinigen, dann entfernen.',
  fields: 'Bitte die markierten Felder prüfen.',
  no_mailer: 'Der Mailversand ist nicht eingerichtet.',
  no_address: 'Zu diesem Stand gibt es keine E-Mail-Adresse.',
  no_text: 'Diese Mail hat noch keinen eigenen Text. Bitte zuerst in den Einstellungen schreiben.',
  not_possible: 'Diese Mail ist hier nicht möglich.',
  busy: 'Es läuft schon eine Rundmail.',
  changed: 'Die Anzahl hat sich gerade geändert. Bitte noch einmal prüfen.',
  rejected_address: 'Der Mailserver nimmt diese Adresse nicht an.',
  mail_failed: 'Die Mail ließ sich nicht verschicken. Bitte später erneut versuchen.',
}
const auftragFehler = (code) => HR_I18N.t(AUFTRAG_FEHLER[code] || 'Das hat nicht geklappt.')

const marktFeld = (form, name) => form.querySelector(`[name="${name}"]`)

function marktLesen(form) {
  return Object.fromEntries(MARKT_FELDER.map(f => [f, marktFeld(form, f).value.trim()]))
}

function marktFuellen(form, markt) {
  for (const f of MARKT_FELDER) if (markt[f] !== undefined) marktFeld(form, f).value = markt[f]
  for (const f of ['date', 'signup_until']) marktFeld(form, f).value = HR_SIGNUP.isoDay(markt[f])
}

/** Fehler an die Felder schreiben; gibt das erste betroffene Feld zurück. */
function marktFehler(form, errors = {}) {
  for (const el of form.querySelectorAll('.hr-feldfehler')) el.remove()
  for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid')
  let erstes = null
  for (const el of form.querySelectorAll('[name]')) {
    const code = errors[el.name]
    if (!code) continue
    el.setAttribute('aria-invalid', 'true')
    const small = document.createElement('small')
    small.className = 'hr-feldfehler'
    small.setAttribute('role', 'alert')
    small.textContent = HR_I18N.t(MARKT_FEHLER[code] || MARKT_FEHLER.invalid)
    el.insertAdjacentElement('afterend', small)
    erstes = erstes || el
  }
  return erstes
}

/** Prüfen lassen, ob die eigene Domain schon hierher zeigt, und das Ergebnis in `el` schreiben. */
async function domainZeigen(client, el, market) {
  el.hidden = true
  const r = await client.runJob('domain_check', market ? { market } : {}).catch(() => null)
  if (!r?.ok || !r.domain) return
  el.textContent = HR_I18N.t(r.live ? '{domain} ist erreichbar.'
    : '{domain} ist noch nicht erreichbar. Beim Anbieter der Domain einen CNAME-Eintrag auf {ziel} anlegen. Bis er wirkt, können einige Stunden vergehen.',
  { domain: r.domain, ziel: r.target })
  el.hidden = false
}

/** „Bad Hönningen" → „bad-hoenningen" (Vorschlag; maßgeblich prüft der Agent). */
function slugVorschlag(text) {
  return String(text || '').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
}
