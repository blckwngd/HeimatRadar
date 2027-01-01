// signup.js — nimmt ein Flohmarkt noch Anmeldungen an?
//
// Die Regel gilt auf den Seiten UND im Agenten; deshalb eine Datei ohne
// import/export wie address.js. Sie legt nur HR_SIGNUP an.
//
// GERECHNET WIRD IN DEUTSCHER ZEIT, nicht in der des Geräts: Der Server läuft
// meist in UTC und schlösse sonst erst um ein oder zwei Uhr nachts.
;(function () {
  const ZONE = 'Europe/Berlin'

  /** „05.06.2027“ → „2027-06-05“, zum Vergleichen. Leer bei allem anderen. */
  const isoDay = (text) => {
    const m = String(text || '').match(/^(\d{2})\.(\d{2})\.(\d{4})$/)
    return m ? `${m[3]}-${m[2]}-${m[1]}` : ''
  }
  const dayOf = (time) => new Date(time).toLocaleDateString('sv-SE', { timeZone: ZONE })

  /**
   * @param market  Datensatz des Flohmarkts (date, signup_until, signup_open)
   * @returns {{open: boolean, reason: null|'switch'|'deadline'|'over', until: string}}
   *   `until`: letzter Tag als TT.MM.JJJJ, leer ohne eigenen Anmeldeschluss.
   *   Der letzte Tag zählt noch mit.
   */
  function signupState(market, now = Date.now()) {
    const today = dayOf(now), day = isoDay(market?.date), last = isoDay(market?.signup_until)
    const reason = day && today > day ? 'over'
      : last && today > last ? 'deadline'
        : market?.signup_open === false ? 'switch' : null
    return { open: !reason, reason, until: last ? market.signup_until : '' }
  }

  globalThis.HR_SIGNUP = { signupState, dayOf, isoDay }
})()
