// mail-store.mjs — was eine Organisation zu ihren Mails hinterlegt: Texte, Dateien
// und Bilder. Ohne PocketBase (tools/mail-store.test.mjs).
//
// NICHT IN `settings`: Den Flohmarkt-Datensatz kann jeder lesen, und auch
// Einträge mit public=false sieht jedes angemeldete Konto. In den Mails kann aber
// etwas stehen, das nur Teilnehmende angeht. Alles liegt deshalb als Dateien in
// pb_data; PocketBases Sicherung nimmt es von dort mit:
//   <slug>.json              Texte und Dateiliste, nur was vom Standard abweicht
//   <slug>/dateien/<id>      Inhalt einer Datei
//   <slug>/bilder/<id>.jpg   Bild aus einem Mailtext
//
// IM SEITENORDNER liegen Kopien: Bilder, damit der Editor sie zeigen kann, und
// Dateien, die als Link verschickt werden. Ihre Kennung ist nicht zu erraten.

import { readFileSync, existsSync, writeFileSync, mkdirSync, rmSync, copyFileSync, readdirSync, statSync, chmodSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import { withFilePlaceholder, confirmedWithNote, imagesIn } from './mail-templates.mjs'
import { textToHtml, safeName, isAllowedFile, imageExtension, FILES_MAX, FILES_MAX_BYTES } from './mail-files.mjs'

const DAY_MS = 24 * 3600 * 1000
const newId = () => randomBytes(10).toString('hex')

/** Erst daneben schreiben, dann umbenennen: Ein Absturz hinterlässt keine halbe Datei. */
export function writeJson(path, data) {
  writeFileSync(path + '.neu', JSON.stringify(data, null, 2) + '\n', { mode: 0o640 })
  renameSync(path + '.neu', path)
}

export function createMailStore({ dataDir, publicDir }) {
  const settings = new Map()   // slug → { templates: { <mail>: { subject, html } }, files: { <mail>: { mode, list: [{ id, name, size }] } } }
  const jsonPath = (slug) => resolve(dataDir, slug + '.json')
  const filePath = (slug, id) => resolve(dataDir, slug, 'dateien', id)
  const imagePath = (slug, name) => resolve(dataDir, slug, 'bilder', name)
  const of = (slug) => settings.get(slug) || { templates: {}, files: {} }
  const filesOf = (slug, key) => of(slug).files[key] || { mode: 'attach', list: [] }

  function publishImage(slug, name) {
    const dir = resolve(publicDir, slug, 'bilder')
    mkdirSync(dir, { recursive: true, mode: 0o755 })
    copyFileSync(imagePath(slug, name), resolve(dir, name))
    chmodSync(resolve(dir, name), 0o644)
  }

  /** Kopien im Seitenordner neu anlegen. */
  function publish(slug) {
    for (const part of ['dateien', 'bilder']) rmSync(resolve(publicDir, slug, part), { recursive: true, force: true })
    for (const { mode, list } of Object.values(of(slug).files)) {
      if (mode !== 'link') continue
      for (const { id, name } of list) {
        if (!existsSync(filePath(slug, id))) continue
        const dir = resolve(publicDir, slug, 'dateien', id)
        mkdirSync(dir, { recursive: true, mode: 0o755 })
        copyFileSync(filePath(slug, id), resolve(dir, name))
        chmodSync(resolve(dir, name), 0o644)
      }
    }
    if (existsSync(resolve(dataDir, slug, 'bilder'))) for (const name of readdirSync(resolve(dataDir, slug, 'bilder'))) publishImage(slug, name)
  }

  /** Entfernt, was in keiner Mail mehr vorkommt. Bilder erst nach einem Tag: Ihre Mail ist vielleicht noch nicht gespeichert. */
  function sweep(slug) {
    const { templates, files } = of(slug)
    const usedFiles = new Set(Object.values(files).flatMap(f => f.list.map(x => x.id)))
    const usedImages = new Set(Object.values(templates).flatMap(t => imagesIn(t.html)))
    for (const [part, used, minAge] of [['dateien', usedFiles, 0], ['bilder', usedImages, DAY_MS]]) {
      const dir = resolve(dataDir, slug, part)
      if (!existsSync(dir)) continue
      for (const name of readdirSync(dir)) {
        if (!used.has(name) && Date.now() - statSync(resolve(dir, name)).mtimeMs >= minAge) rmSync(resolve(dir, name), { force: true })
      }
    }
  }

  function save(slug, info) {
    mkdirSync(dataDir, { recursive: true, mode: 0o750 })
    writeJson(jsonPath(slug), info)
    settings.set(slug, info)
    sweep(slug)
    publish(slug)
  }

  function load(slug) {
    if (!existsSync(jsonPath(slug))) return publish(slug)
    const { text, pdf, pdf_mode: pdfMode, templates = {}, files = {} } = JSON.parse(readFileSync(jsonPath(slug), 'utf8'))
    const oldPdf = resolve(dataDir, slug + '.pdf'), old = text || pdf !== undefined || pdfMode !== undefined
    settings.set(slug, { templates, files })
    if (!old) return publish(slug)
    // Frühere Fassungen (31.12.2026): ein Zusatztext, dann ein einzelnes PDF zur Bestätigung.
    if (text && !templates.confirmed) templates.confirmed = confirmedWithNote(textToHtml(text))
    for (const t of Object.values(templates)) t.html = withFilePlaceholder(t.html)
    if (pdf && existsSync(oldPdf)) {
      const id = newId()
      mkdirSync(resolve(dataDir, slug, 'dateien'), { recursive: true, mode: 0o750 })
      copyFileSync(oldPdf, filePath(slug, id))
      files.confirmed = { mode: pdfMode === 'attach' ? 'attach' : 'link', list: [{ id, name: safeName(pdf.name), size: pdf.size }] }
    }
    save(slug, { templates, files })
    rmSync(oldPdf, { force: true })
    rmSync(resolve(publicDir, slug, 'informationen.pdf'), { force: true })
  }

  /**
   * Text und Dateien einer Mail speichern. `template` null = Standardtext.
   * `keep`: Kennungen der bisherigen Dateien, die bleiben. `added`: [{ name, buf }].
   * @returns {string|null} Fehlercode zu den Dateien
   */
  function saveMail(slug, key, { template, mode, keep, added }) {
    const before = filesOf(slug, key).list
    const names = added.map(f => safeName(f.name))
    if (added.some((f, i) => !f.buf || !isAllowedFile(names[i], f.buf))) return 'file'
    // Gleicher Name = neue Fassung. Sie behält die Kennung, damit Links aus älteren Mails weiter gehen.
    const list = before.filter(f => keep.includes(f.id) && !names.includes(f.name))
    const fresh = new Map(added.map((f, i) => [names[i], { id: before.find(b => b.name === names[i])?.id || newId(), name: names[i], size: f.buf.length, buf: f.buf }]))
    if (list.length + fresh.size > FILES_MAX) return 'files'
    if ([...list, ...fresh.values()].reduce((sum, f) => sum + f.size, 0) > FILES_MAX_BYTES) return 'files'
    if (fresh.size) mkdirSync(resolve(dataDir, slug, 'dateien'), { recursive: true, mode: 0o750 })
    for (const { buf, ...file } of fresh.values()) {
      writeFileSync(filePath(slug, file.id), buf, { mode: 0o640 })
      list.push(file)
    }
    const info = of(slug), templates = { ...info.templates, [key]: template }, files = { ...info.files, [key]: { mode: mode === 'link' ? 'link' : 'attach', list } }
    // Den Standardtext nicht festschreiben: So wirken spätere Verbesserungen.
    if (!template) delete templates[key]
    if (!list.length) delete files[key]
    save(slug, { templates, files })
    return null
  }

  return {
    of, filesOf, filePath, imagePath, load, saveMail,
    /** Bild für einen Mailtext ablegen. @returns {string|null} Adresse für das Bild, null = kein erlaubtes Bild */
    addImage(slug, buf) {
      const ext = imageExtension(buf)
      if (!ext) return null
      const name = `${newId()}.${ext}`
      mkdirSync(resolve(dataDir, slug, 'bilder'), { recursive: true, mode: 0o750 })
      writeFileSync(imagePath(slug, name), buf, { mode: 0o640 })
      publishImage(slug, name)
      return 'bilder/' + name
    },
    remove(slug) {
      settings.delete(slug)
      rmSync(jsonPath(slug), { force: true })
      rmSync(resolve(dataDir, slug), { recursive: true, force: true })
    },
  }
}
