// Tests für die Ablage der Mails (agents/mail-store.mjs).
// Aufruf: node --test tools/mail-store.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createMailStore } from '../agents/mail-store.mjs'

const PDF = Buffer.from('%PDF-1.7 Inhalt'), PNG = Buffer.from('89504e470d0a1a0a00', 'hex')
function setup() {
  const root = mkdtempSync(join(tmpdir(), 'hr-store-')), dataDir = join(root, 'data'), publicDir = join(root, 'public')
  mkdirSync(join(publicDir, 'ort'), { recursive: true })
  return { dataDir, publicDir, store: createMailStore({ dataDir, publicDir }), again: () => createMailStore({ dataDir, publicDir }) }
}
const template = { subject: 'S', html: '<p>x</p>' }

test('Dateien je Mail: anhängen, als Link veröffentlichen, ersetzen, entfernen', () => {
  const { store, publicDir, dataDir, again } = setup()
  const save = (key, o) => store.saveMail('ort', key, { template: null, mode: 'attach', keep: [], added: [], ...o })
  assert.equal(save('upcoming', { added: [{ name: 'Flyer.pdf', buf: PDF }, { name: 'Bild.png', buf: PNG }] }), null)
  const [flyer, bild] = store.filesOf('ort', 'upcoming').list
  assert.deepEqual([flyer.name, bild.name], ['Flyer.pdf', 'Bild.png'])
  assert.ok(!existsSync(join(publicDir, 'ort/dateien')), 'Anhänge sind nicht öffentlich')
  assert.deepEqual(store.filesOf('ort', 'confirmed').list, [])

  // Neue Fassung unter gleichem Namen behält die Adresse.
  assert.equal(save('upcoming', { mode: 'link', keep: [flyer.id], added: [{ name: 'Flyer.pdf', buf: Buffer.from('%PDF-neu') }] }), null)
  const list = store.filesOf('ort', 'upcoming').list
  assert.deepEqual(list.map(f => [f.id, f.name, f.size]), [[flyer.id, 'Flyer.pdf', 8]])
  assert.equal(readFileSync(join(publicDir, 'ort/dateien', flyer.id, 'Flyer.pdf'), 'utf8'), '%PDF-neu')
  assert.deepEqual(readdirSync(join(dataDir, 'ort/dateien')), [flyer.id])

  const later = again(); later.load('ort')
  assert.deepEqual(later.filesOf('ort', 'upcoming').list, list)
  save('upcoming', {})
  assert.deepEqual(readdirSync(join(dataDir, 'ort/dateien')), [])
  assert.ok(!existsSync(join(publicDir, 'ort/dateien')))
})

test('Unerlaubtes ändert nichts', () => {
  const { store } = setup()
  const save = (added, keep = []) => store.saveMail('ort', 'message', { template, mode: 'attach', keep, added })
  assert.equal(save([{ name: 'x.html', buf: Buffer.from('<p>') }]), 'file')
  assert.equal(save([{ name: 'x.pdf', buf: null }]), 'file')
  assert.equal(save(Array.from({ length: 6 }, (_, i) => ({ name: i + '.pdf', buf: PDF }))), 'files')
  const big = Buffer.alloc(4.5 * 1024 * 1024); big.write('%PDF-')
  assert.equal(save([{ name: 'a.pdf', buf: big }, { name: 'b.pdf', buf: big }]), 'files')
  assert.deepEqual(store.of('ort'), { templates: {}, files: {} })
})

test('Bilder bleiben, solange eine Mail sie nutzt', () => {
  const { store, publicDir, dataDir } = setup()
  assert.equal(store.addImage('ort', PDF), null)
  const used = store.addImage('ort', PNG), old = store.addImage('ort', PNG), fresh = store.addImage('ort', PNG)
  assert.match(used, /^bilder\/[a-z0-9]{20}\.png$/)
  for (const src of [used, old]) utimesSync(join(dataDir, 'ort', src), new Date(0), new Date(0))
  store.saveMail('ort', 'message', { template: { subject: 'S', html: `<p><img src="${used}" alt="" width="240"></p>` }, mode: 'attach', keep: [], added: [] })
  for (const [src, there] of [[used, true], [old, false], [fresh, true]]) for (const dir of [dataDir, publicDir]) assert.equal(existsSync(join(dir, 'ort', src)), there, src)
})

test('Fassung mit einem PDF zur Bestätigung wird übernommen', () => {
  const { store, dataDir, publicDir, again } = setup()
  mkdirSync(dataDir, { recursive: true })
  writeFileSync(join(dataDir, 'ort.json'), JSON.stringify({ templates: { confirmed: { subject: 'S', html: '<p><a href="{pdf}">Infos</a></p>' } }, pdf_mode: 'link', pdf: { name: 'Info.pdf', size: PDF.length } }))
  writeFileSync(join(dataDir, 'ort.pdf'), PDF)
  writeFileSync(join(publicDir, 'ort/informationen.pdf'), PDF)
  store.load('ort')
  const { mode, list } = store.filesOf('ort', 'confirmed')
  assert.equal(mode, 'link')
  assert.equal(list[0].name, 'Info.pdf')
  assert.equal(store.of('ort').templates.confirmed.html, '<p>{dateien}</p>')
  assert.ok(existsSync(join(publicDir, 'ort/dateien', list[0].id, 'Info.pdf')))
  assert.ok(!existsSync(join(dataDir, 'ort.pdf')) && !existsSync(join(publicDir, 'ort/informationen.pdf')))
  const later = again(); later.load('ort')
  assert.deepEqual(later.of('ort'), store.of('ort'))
  later.remove('ort')
  assert.deepEqual(readdirSync(dataDir), [])
})
