// mailing.mjs — Rundmails: verschicken, Fortschritt festhalten, nach einem Neustart
// weitermachen. Ohne PocketBase und ohne SMTP (tools/mailing.test.mjs).
//
// JEDE PERSON BEKOMMT IHRE EIGENE MAIL, mit Pause dazwischen: Mail-Anbieter
// sperren, wer viele auf einmal schickt, und im BCC landet eher Spam.
//
// DER STAND LIEGT AUF DER PLATTE (<slug>.versand.json), ohne Namen und Adressen,
// nur mit Kennungen der Stände. Vor jeder Mail wird sie als „unterwegs" vermerkt.
// Bricht der Agent genau dort ab, gilt sie als ungeklärt und wird NICHT noch
// einmal verschickt: lieber eine nachsehen als allen zweimal schreiben.

import { readFileSync, existsSync, rmSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { writeJson } from './mail-store.mjs'

/** So viele Störungen hintereinander, dann anhalten. Abgelehnte Adressen können einzeln falsch sein, deshalb mehr. */
const FAILURES_IN_A_ROW = 3, REJECTIONS_IN_A_ROW = 5

/**
 * @param send async (slug, mail, stalls) => boolean; false = niemand mehr da.
 *   Wirft bei Fehlern; endgültig abgelehnt (5xx auf RCPT TO) heißt: nur diese Adresse geht nicht.
 */
export function createMailings({ dataDir, send, pauseMs = 2000, log = () => {} }) {
  const states = new Map()   // slug → { sent: { <mail>: { <stand>: Zeit } }, current: … | null }
  const running = new Set()
  const path = (slug) => resolve(dataDir, slug + '.versand.json')
  const of = (slug) => {
    if (!states.has(slug)) states.set(slug, { sent: {}, current: null })
    return states.get(slug)
  }
  const save = (slug) => { mkdirSync(dataDir, { recursive: true, mode: 0o750 }); writeJson(path(slug), of(slug)) }

  function note(slug, mail, stalls) {
    const sent = of(slug).sent[mail] ||= {}
    for (const id of stalls) sent[id] = new Date().toISOString()
  }

  function finish(slug, job) {
    job.state = 'done'; job.finished = new Date().toISOString()
    log(`[rundmail] ${slug}: fertig, ${job.sent} verschickt, ${job.failed.length} nicht`)
  }

  async function run(slug) {
    if (running.has(slug)) return
    running.add(slug)
    let failures = 0, rejections = 0
    const halted = (job) => { job.state = 'halted'; log(`[rundmail] ${slug}: angehalten`) }
    try {
      for (;;) {
        const job = states.get(slug)?.current
        if (job?.state !== 'running') return
        if (!job.pending.length) { finish(slug, job); save(slug); return }
        const stalls = job.inflight = job.pending.shift()
        save(slug)
        try {
          if (await send(slug, job.mail, stalls)) { job.sent++; note(slug, job.mail, stalls) } else job.total--
          failures = rejections = 0
        } catch (err) {
          log(`[rundmail] ${slug}: ${err?.message || err}`)
          if (err?.command === 'RCPT TO' && err.responseCode >= 500) {
            job.failed.push(stalls)
            if (++rejections >= REJECTIONS_IN_A_ROW && job.pending.length) halted(job)
          } else {
            // Störung beim Anbieter: hinten anstellen, und wenn es dabei bleibt, anhalten.
            job.pending.push(stalls)
            if (++failures >= Math.min(FAILURES_IN_A_ROW, job.pending.length)) halted(job)
          }
        }
        job.inflight = null
        // Der Flohmarkt kann inzwischen entfernt sein; dann nichts mehr anlegen.
        if (states.get(slug)?.current !== job) return
        if (!job.pending.length && job.state !== 'done') finish(slug, job)
        save(slug)
        if (job.pending.length && job.state === 'running') await new Promise(r => setTimeout(r, pauseMs))
      }
    } finally { running.delete(slug) }
  }
  const go = (slug) => { run(slug).catch(err => log('[rundmail] Fehler: ' + (err?.message || err))) }

  return {
    /** Beim Start: Stand einlesen, verschwundene Stände vergessen, Unterbrochenes fortsetzen. */
    load(slug, existing) {
      if (!existsSync(path(slug))) return
      const st = JSON.parse(readFileSync(path(slug), 'utf8'))
      for (const byStall of Object.values(st.sent)) for (const id of Object.keys(byStall)) if (!existing.has(id)) delete byStall[id]
      if (st.current?.inflight) { st.current.failed.push(st.current.inflight); st.current.inflight = null; if (!st.current.pending.length) finish(slug, st.current) }
      states.set(slug, st)
      if (st.current?.state === 'running') { log(`[rundmail] ${slug}: wird fortgesetzt`); go(slug) }
    },
    /** `recipients`: je Person die Kennungen ihrer Stände. false = es läuft schon eine. */
    start(slug, mail, recipients) {
      if (of(slug).current?.state === 'running' || running.has(slug)) return false
      of(slug).current = { mail, state: 'running', total: recipients.length, sent: 0, failed: [], pending: recipients.map(r => [...r]), inflight: null,
        started: new Date().toISOString() }
      save(slug)
      log(`[rundmail] ${slug}: "${mail}" an ${recipients.length} Personen`)
      go(slug)
      return true
    },
    halt(slug) {
      const job = of(slug).current
      if (job?.state === 'running') { job.state = 'halted'; save(slug) }
    },
    resume(slug) {
      const job = of(slug).current
      if (job?.state === 'halted' && job.pending.length + (job.inflight ? 1 : 0)) { job.state = 'running'; save(slug); go(slug) }
    },
    /** Für die Anzeige, null = es gab noch keine. */
    status(slug) {
      const job = of(slug).current
      if (!job) return null
      const { mail, state, total, sent, failed, started, finished = '' } = job
      return { mail, state, total, sent, failed: failed.flat(), started, finished }
    },
    /** Wann ging diese Mail zuletzt an einen dieser Stände? '' = noch nie. */
    lastSent: (slug, mail, stalls) => stalls.map(id => of(slug).sent[mail]?.[id] || '').sort().pop() || '',
    /** Der Text ist ein anderer: Wer die alte Fassung hat, kennt die neue nicht. */
    reset(slug, mail) { if (of(slug).sent[mail]) { delete of(slug).sent[mail]; save(slug) } },
    record(slug, mail, stalls) { note(slug, mail, stalls); save(slug) },
    forget(slug, stall) {
      let found = false
      for (const byStall of Object.values(of(slug).sent)) if (byStall[stall]) { delete byStall[stall]; found = true }
      if (found) save(slug)
    },
    remove(slug) { states.delete(slug); rmSync(path(slug), { force: true }) },
  }
}
