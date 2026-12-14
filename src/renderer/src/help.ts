/**
 * Ayuda: muestra el manual (docs/MANUAL.md) dentro de la app. Conversor Markdown mínimo
 * para los elementos que usa el manual: títulos, párrafos, listas, tablas, negritas y código.
 */
import manual from '../../../docs/MANUAL.md?raw'
import { h } from './dom'
import { markdownToHtml } from './markdown'

export function openManual(): void {
  document.querySelector('.manual-backdrop')?.remove()
  const close = () => backdrop.remove()
  const backdrop = h(
    'div',
    {
      class: 'modal-backdrop manual-backdrop',
      onclick: (e: Event) => e.target === backdrop && close(),
    },
    h(
      'div',
      { class: 'modal manual', role: 'dialog', 'aria-label': 'Manual de usuario' },
      h('button', { class: 'icon-btn manual-close', title: 'Cerrar (Esc)', onclick: close }, '✕'),
      h('div', { class: 'manual-body', html: markdownToHtml(manual) }),
    ),
  )
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      close()
      document.removeEventListener('keydown', onKey)
    }
  }
  document.addEventListener('keydown', onKey)
  document.body.append(backdrop)
}
