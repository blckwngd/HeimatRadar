// theme.js — helle oder dunkle Ansicht.
//
// Ohne eigene Wahl gilt die Einstellung des Geräts. Läuft als Erstes im <head>,
// damit die Seite nicht erst hell aufblitzt. Schließt außerdem das Menü.
;(function () {
  const root = document.documentElement
  if (root.hasAttribute('data-theme-fixed')) return      // Druckansicht: immer hell
  const KEY = 'hr-theme', dark = matchMedia('(prefers-color-scheme: dark)')
  const stored = () => { try { return localStorage.getItem(KEY) } catch (_) { return null } }

  function apply() {
    const s = stored()
    root.dataset.theme = s === 'dark' || s === 'light' ? s : (dark.matches ? 'dark' : 'light')
    showButton()
  }
  function showButton() {
    const b = document.getElementById('themeToggle')
    if (!b) return
    const text = root.dataset.theme === 'dark' ? 'Helle Ansicht' : 'Dunkle Ansicht'
    const label = window.HR_I18N ? HR_I18N.t(text) : text
    const span = b.querySelector('span')
    if (span) span.textContent = label
    // Auf breiten Bildschirmen steht nur das Symbol da.
    b.title = label; b.setAttribute('aria-label', label)
  }

  apply()
  dark.addEventListener('change', apply)
  window.addEventListener('hr:languagechange', showButton)
  document.addEventListener('DOMContentLoaded', () => {
    showButton()
    document.getElementById('themeToggle')?.addEventListener('click', () => {
      try { localStorage.setItem(KEY, root.dataset.theme === 'dark' ? 'light' : 'dark') } catch (_) { /* gilt dann nur nicht dauerhaft */ }
      if (stored() === null) root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
      else apply()
      showButton()
    })

    // Aufgeklapptes Menü: Tippen daneben oder Escape schließt es.
    const menu = document.getElementById('navToggle')
    if (!menu) return
    document.addEventListener('click', (e) => {
      if (menu.checked && !e.target.closest('.hr-navlinks, .hr-burger, .hr-burger-input')) menu.checked = false
    }, true)
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menu.checked) { menu.checked = false; menu.focus() }
    })
  })
})()
