#!/usr/bin/env node
// monitor.mjs — prüft von außen, ob eine Installation läuft.
//
// Aufruf: node tools/monitor.mjs https://flohmarkt.example.org
// Exit 1, wenn etwas nicht stimmt. GitHub ruft das regelmäßig auf
// (.github/workflows/monitor.yml) und schickt bei Exit 1 eine Mail.

const base = String(process.argv[2] || '').replace(/\/?$/, '/')
if (!/^https?:\/\//.test(base)) { console.error('Aufruf: node tools/monitor.mjs <Adresse>'); process.exit(2) }
const ATTEMPTS = 3, PAUSE_MS = Number(process.env.MONITOR_PAUSE_MS || 20000), MAX_AGE_MIN = 15

async function get(path) {
  const r = await fetch(base + path, { signal: AbortSignal.timeout(15000), headers: { 'cache-control': 'no-cache' } })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r
}
const CHECKS = {
  'Startseite': async () => { if (!(await (await get('')).text()).includes('HeimatRadar')) throw new Error('unerwarteter Inhalt') },
  'Datenbank': async () => { await get('api/health') },
  'Hintergrund-Dienst': async () => {
    const s = await (await get('status.json')).json(), age = (Date.now() - Date.parse(s.time)) / 60000
    if (!(age < MAX_AGE_MIN)) throw new Error(`letztes Lebenszeichen vor ${Math.round(age)} Minuten`)
  },
  'Mailversand': async () => { if ((await (await get('status.json')).json()).mail_ok === false) throw new Error('die letzte Mail ging nicht raus') },
}

let failed = []
for (let i = 1; i <= ATTEMPTS; i++) {
  failed = []
  for (const [name, check] of Object.entries(CHECKS)) {
    try { await check() } catch (err) { failed.push(`${name}: ${err.message}`) }
  }
  if (!failed.length) break
  if (i < ATTEMPTS) await new Promise(r => setTimeout(r, PAUSE_MS))
}
if (failed.length) { console.error('✗ ' + base + '\n  ' + failed.join('\n  ')); process.exit(1) }
console.log('✓ ' + base + ' läuft')
