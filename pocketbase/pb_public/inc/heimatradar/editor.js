// editor.js — kleiner Texteditor für die Mails eines Flohmarkts (einstellungen.html).
//
// Eigenbau statt Bibliothek: Gebraucht werden fett, kursiv, Überschrift, Liste,
// Link und Platzhalter, das kann der Browser selbst. `document.execCommand` gilt
// als veraltet, ein Ersatz fehlt aber, und alle Browser führen es aus.
//
// SICHERHEIT LIEGT NICHT HIER: Was gespeichert und verschickt wird, baut der
// Agent aus erlaubten Tags neu auf (agents/mail-templates.mjs).
//
// Das Markup mit den Knöpfen steht in der Seite, damit der Generator seine Texte
// für die Übersetzung findet:
//   [data-cmd]      Knopf: bold | italic | heading | list | link
//   [data-insert]   Auswahl: fügt ihren Wert an der Schreibmarke ein
//   [data-linkform] Eingabe für ein Linkziel

function createEditor(root, onChange) {
  const area = root.querySelector('[contenteditable]')
  const linkForm = root.querySelector('[data-linkform]')
  const target = linkForm.querySelector('select'), url = linkForm.querySelector('input')
  const insert = root.querySelector('[data-insert]')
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
  }
  for (const b of root.querySelectorAll('[data-cmd]')) {
    b.addEventListener('mousedown', (e) => e.preventDefault())   // Auswahl im Text behalten
    b.addEventListener('click', () => {
      if (!selection()) restore()
      commands[b.dataset.cmd]()
      if (b.dataset.cmd !== 'link') { onChange(); showState() }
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

  area.addEventListener('focus', () => { try { run('styleWithCSS', false); run('defaultParagraphSeparator', 'p') } catch (_) {} })
  area.addEventListener('blur', remember)
  area.addEventListener('input', onChange)
  document.addEventListener('selectionchange', () => { if (selection()) { remember(); showState() } })
  // Nur Text übernehmen: Aus Word und Webseiten käme sonst deren Gestaltung mit.
  area.addEventListener('paste', (e) => {
    e.preventDefault()
    run('insertText', e.clipboardData.getData('text/plain'))
  })
  area.addEventListener('drop', (e) => e.preventDefault())
  // Links im Text sind zum Bearbeiten da, nicht zum Öffnen.
  area.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault() })

  return {
    get: () => area.innerHTML,
    set(html) { area.innerHTML = html; saved = null; linkForm.hidden = true },
    /** Nur anbieten, was es in dieser Mail gibt. */
    allowLinks(names) {
      for (const o of [...target.options, ...insert.options]) {
        const name = (o.value.match(/^\{(karte|standlink|pdf)\}$/) || [])[1]
        if (name) { o.hidden = !names.includes(name); o.disabled = o.hidden }
      }
    },
  }
}
