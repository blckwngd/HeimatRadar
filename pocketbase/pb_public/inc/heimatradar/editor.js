// editor.js — kleiner Texteditor für die Mails eines Flohmarkts (einstellungen.html).
//
// Eigenbau statt Bibliothek: Gebraucht werden fett, kursiv, Überschrift, Liste,
// Link, Bild und Platzhalter, das kann der Browser selbst. `document.execCommand` gilt
// als veraltet, ein Ersatz fehlt aber, und alle Browser führen es aus.
//
// SICHERHEIT LIEGT NICHT HIER: Was gespeichert und verschickt wird, baut der
// Agent aus erlaubten Tags neu auf (agents/mail-templates.mjs).
//
// Das Markup mit den Knöpfen steht in der Seite, damit der Generator seine Texte
// für die Übersetzung findet:
//   [data-cmd]      Knopf: bold | italic | heading | list | link | image
//   [data-insert]   Auswahl: fügt ihren Wert an der Schreibmarke ein
//   [data-linkform] Eingabe für ein Linkziel
//   [data-imageform] Datei, Beschreibung und Größe eines Bilds

const PASTE_TAGS = { P: 'p', DIV: 'p', TD: 'p', BLOCKQUOTE: 'p', H1: 'h2', H2: 'h2', H3: 'h2', H4: 'h2', H5: 'h2', H6: 'h2',
  UL: 'ul', OL: 'ol', LI: 'li', B: 'b', STRONG: 'b', I: 'i', EM: 'i', A: 'a', BR: 'br' }

/** Eingefügtes HTML auf die Auszeichnungen des Editors kürzen. Farben, Schriften und Bilder bleiben weg. */
function cleanPaste(html) {
  const esc = (s) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const walk = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return esc(node.data.replace(/\s+/g, ' '))
    if (node.nodeType !== Node.ELEMENT_NODE || /^(SCRIPT|STYLE|TITLE|TEMPLATE|SVG)$/i.test(node.nodeName)) return ''
    const inner = [...node.childNodes].map(walk).join(''), weight = node.style?.fontWeight || ''
    let tag = PASTE_TAGS[node.nodeName]
    if (tag === 'br') return '<br>'
    if (!inner.trim()) return tag === 'p' || tag === 'li' ? '' : inner
    if (tag === 'b' && /^(normal|[1-4]00)$/.test(weight)) tag = null                     // Google Docs umschließt alles mit <b>
    else if (node.nodeName === 'SPAN' && /^(bold|[6-9]00)$/.test(weight)) tag = 'b'
    if (!tag) return inner
    if (tag === 'a') {
      const href = node.getAttribute('href') || ''
      return /^(https?:|mailto:)/i.test(href) ? `<a href="${esc(href)}">${inner}</a>` : inner
    }
    if (tag === 'li') return `<li>${inner.replace(/<\/p>\s*<p>/g, '<br>').replace(/<\/?(p|h2)>/g, '')}</li>`
    if ((tag === 'p' || tag === 'h2' || tag === 'b' || tag === 'i') && /<(p|h2|ul|ol)>/.test(inner)) return inner
    return `<${tag}>${inner}</${tag}>`
  }
  return walk(new DOMParser().parseFromString(html, 'text/html').body).trim()
}

/** Foto auf Mailgröße bringen. Aufnahmeort und Kameradaten gehen dabei verloren, das ist gewollt. */
async function shrinkImage(file, maxWidth = 1120, maxBytes = 700 * 1024) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')
  const toBlob = (type, quality) => new Promise(r => canvas.toBlob(r, type, quality))
  for (let width = Math.min(maxWidth, bitmap.width); ; width = Math.round(width * 0.7)) {
    canvas.width = width
    canvas.height = Math.max(1, Math.round(bitmap.height * width / bitmap.width))
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    // Logos bleiben PNG, damit durchsichtige Flächen durchsichtig bleiben.
    const png = file.type === 'image/png' ? await toBlob('image/png') : null
    if (png && png.size <= maxBytes) return new File([png], 'bild.png', { type: 'image/png' })
    ctx.globalCompositeOperation = 'destination-over'
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.globalCompositeOperation = 'source-over'
    const jpg = await toBlob('image/jpeg', 0.85)
    if (jpg.size <= maxBytes || width < 200) return new File([jpg], 'bild.jpg', { type: 'image/jpeg' })
  }
}

/** @param uploadImage async (file) => Adresse des Bilds; wirft, wenn es nicht geht. */
function createEditor(root, onChange, uploadImage) {
  const area = root.querySelector('[contenteditable]')
  const linkForm = root.querySelector('[data-linkform]')
  const target = linkForm.querySelector('select'), url = linkForm.querySelector('input')
  const insert = root.querySelector('[data-insert]')
  const imageForm = root.querySelector('[data-imageform]'), imageError = root.querySelector('[data-imageerror]')
  const imageFile = imageForm.querySelector('[type=file]'), imageAlt = imageForm.querySelector('[type=text]'), imageSize = imageForm.querySelector('select')
  const imageApply = imageForm.querySelector('[data-apply]'), imageDelete = imageForm.querySelector('[data-delete]')
  let image = null      // das Bild, das gerade bearbeitet wird
  let saved = null      // Auswahl, bevor der Fokus in ein anderes Feld wandert

  const run = (cmd, value) => document.execCommand(cmd, false, value)
  const selection = () => {
    const s = window.getSelection()
    return s.rangeCount && area.contains(s.getRangeAt(0).commonAncestorContainer) ? s.getRangeAt(0) : null
  }
  const remember = () => { const r = selection(); if (r) saved = r.cloneRange() }
  function restore() {
    remember()          // `selectionchange` kommt verzögert, die gemerkte Stelle kann veraltet sein
    area.focus()
    const s = window.getSelection()
    s.removeAllRanges()
    if (!saved || !area.contains(saved.commonAncestorContainer)) {
      saved = document.createRange()
      saved.selectNodeContents(area)
      saved.collapse(false)
    }
    s.addRange(saved)
  }
  const parentTag = (tag) => {
    let node = (selection() || saved)?.commonAncestorContainer
    for (; node && node !== area; node = node.parentNode) if (node.nodeName === tag) return node
    return null
  }

  function showState() {
    if (!selection()) return
    const on = { bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic'),
      list: document.queryCommandState('insertUnorderedList'), heading: !!parentTag('H2'), link: !!parentTag('A') }
    for (const b of root.querySelectorAll('[data-cmd]')) b.setAttribute('aria-pressed', String(!!on[b.dataset.cmd]))
  }

  function openLink() {
    remember()
    closeImage()
    const href = parentTag('A')?.getAttribute('href') || ''
    const known = [...target.options].some(o => o.value && o.value === href && !o.hidden)
    target.value = known ? href : ''
    url.value = known ? '' : href
    url.hidden = known
    linkForm.hidden = false
    ;(known ? target : url).focus()
  }
  function applyLink() {
    let href = target.value || url.value.trim()
    if (!target.value && href && !/^(https?:|mailto:)/i.test(href)) href = (href.includes('@') ? 'mailto:' : 'https://') + href
    restore()
    const a = parentTag('A')
    if (!href) { if (a) a.replaceWith(...a.childNodes) }
    else if (a) a.setAttribute('href', href)
    else if (window.getSelection().isCollapsed) {
      const link = document.createElement('a')
      link.setAttribute('href', href)
      // Kein t(): Der Text landet in der Mail, und die ist deutsch.
      link.textContent = target.value ? target.selectedOptions[0].dataset.text : href.replace(/^mailto:/i, '')
      run('insertHTML', link.outerHTML)
    } else run('createLink', href)
    linkForm.hidden = true
    onChange()
    showState()
  }

  function closeImage() { imageForm.hidden = true; imageError.hidden = true; image = null }
  function openImage(img = null) {
    remember()
    linkForm.hidden = true
    image = img
    imageFile.value = ''
    imageAlt.value = img ? img.alt : ''
    const width = Number(img?.getAttribute('width')) || 320
    imageSize.value = [...imageSize.options].map(o => o.value).sort((a, b) => Math.abs(a - width) - Math.abs(b - width))[0]
    imageDelete.hidden = !img
    imageError.hidden = true
    imageForm.hidden = false
    ;(img ? imageAlt : imageFile).focus()
  }
  async function applyImage() {
    const file = imageFile.files[0], target = image
    if (!file && !target) { imageFile.focus(); return }
    imageError.hidden = true
    imageApply.disabled = true; imageApply.ariaBusy = 'true'
    let src = target?.getAttribute('src')
    try { if (file) src = await uploadImage(await shrinkImage(file)) }
    catch (e) { console.error('[bild]', e); imageError.hidden = false; return }
    finally { imageApply.disabled = false; imageApply.ariaBusy = 'false' }
    if (imageForm.hidden || image !== target) return      // inzwischen abgebrochen oder andere Mail gewählt
    const img = target || document.createElement('img')
    img.setAttribute('src', src)
    img.setAttribute('alt', imageAlt.value.trim())
    img.setAttribute('width', imageSize.value)
    restore()
    if (!target) run('insertHTML', img.outerHTML)
    closeImage()
    onChange()
  }

  /** Browser setzen die Liste IN den Absatz; daraus führt Enter dann nicht mehr heraus. */
  function unwrapLists() {
    const s = window.getSelection(), at = [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset]
    const wrapped = area.querySelectorAll('p > ul, h2 > ul')
    if (!wrapped.length) return
    for (const ul of wrapped) if (area.contains(ul.parentNode) && /^(P|H2)$/.test(ul.parentNode.nodeName)) ul.parentNode.replaceWith(...ul.parentNode.childNodes)
    if (at[0] && area.contains(at[0]) && area.contains(at[2])) s.setBaseAndExtent(...at)
  }

  const commands = {
    bold: () => run('bold'),
    italic: () => run('italic'),
    heading: () => run('formatBlock', parentTag('H2') ? 'p' : 'h2'),
    list: () => { run('insertUnorderedList'); unwrapLists() },
    link: openLink,
    image: () => openImage(),
  }
  for (const b of root.querySelectorAll('[data-cmd]')) {
    b.addEventListener('mousedown', (e) => e.preventDefault())   // Auswahl im Text behalten
    b.addEventListener('click', () => {
      if (!selection()) restore()
      commands[b.dataset.cmd]()
      if (b.dataset.cmd !== 'link' && b.dataset.cmd !== 'image') { onChange(); showState() }
    })
  }
  insert.addEventListener('change', () => {
    const value = insert.value
    insert.value = ''
    if (!value) return
    restore()
    run('insertText', value)
    remember()
    onChange()
  })
  target.addEventListener('change', () => { url.hidden = !!target.value; if (!target.value) url.focus() })
  linkForm.querySelector('[data-apply]').addEventListener('click', applyLink)
  linkForm.querySelector('[data-cancel]').addEventListener('click', () => { linkForm.hidden = true; restore() })
  linkForm.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); applyLink() }
    if (e.key === 'Escape') { linkForm.hidden = true; restore() }
  })

  imageApply.addEventListener('click', applyImage)
  imageDelete.addEventListener('click', () => { image?.remove(); closeImage(); restore(); onChange() })
  imageForm.querySelector('[data-cancel]').addEventListener('click', () => { closeImage(); restore() })
  imageForm.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target === imageAlt) { e.preventDefault(); applyImage() }
    if (e.key === 'Escape') { closeImage(); restore() }
  })

  area.addEventListener('focus', () => { try { run('styleWithCSS', false); run('defaultParagraphSeparator', 'p') } catch (_) {} })
  area.addEventListener('blur', remember)
  area.addEventListener('input', onChange)
  document.addEventListener('selectionchange', () => { if (selection()) { remember(); showState() } })
  // Nur einfache Auszeichnungen: Aus Word und Webseiten käme sonst deren Gestaltung mit.
  area.addEventListener('paste', (e) => {
    e.preventDefault()
    const html = cleanPaste(e.clipboardData.getData('text/html'))
    if (html) { run('insertHTML', html); unwrapLists() }
    else run('insertText', e.clipboardData.getData('text/plain'))
    onChange()
  })
  area.addEventListener('drop', (e) => e.preventDefault())
  // Links im Text sind zum Bearbeiten da, nicht zum Öffnen.
  area.addEventListener('click', (e) => {
    if (e.target.closest('a')) e.preventDefault()
    if (e.target.nodeName === 'IMG') openImage(e.target)
  })

  return {
    get: () => area.innerHTML,
    set(html) { area.innerHTML = html; saved = null; linkForm.hidden = true; closeImage() },
    /** Nur anbieten, was es in dieser Mail gibt. */
    allowLinks(names) {
      for (const o of [...target.options, ...insert.options]) {
        const name = (o.value.match(/^\{(karte|druck|standlink)\}$/) || [])[1]
        if (name) { o.hidden = !names.includes(name); o.disabled = o.hidden }
      }
    },
  }
}
