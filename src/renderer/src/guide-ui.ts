/**
 * Interfaz de las guías: panel «?», recorrido que señala los botones reales y el aviso que lo
 * ofrece la primera vez que se entra a una sección. Los textos están en guides.ts.
 */
import { CASES, type Cases, type RealCase } from './cases'
import { h } from './dom'
import { GUIDES, type GuideId } from './guides'
import { ICONS } from './icons'

export interface GuideExample {
  title: string
  hint: string
  /** Devuelve false si no se llegó a cargar (la persona canceló). */
  run: () => boolean | Promise<boolean>
}

/** Cómo abrir los apartados de una sección durante su recorrido (lo registra cada vista). */
export const tourViews: Partial<Record<GuideId, (view: string) => void>> = {}

/** Botón «?» de una sección. */
export function helpButton(id: GuideId, open: () => void): HTMLButtonElement {
  const title = GUIDES[id].title
  return h('button', { class: 'btn help-q', title, 'aria-label': title, onclick: open }, '?')
}

let closeOpen: (() => void) | null = null

/** Cierra el panel, el recorrido o el aviso que esté abierto. */
export function closeGuide(): void {
  closeOpen?.()
}

/** Muestra un elemento de ayuda (solo uno a la vez); Esc lo cierra y el foco vuelve a su sitio. */
function present(el: HTMLElement, onClose?: () => void): () => void {
  closeGuide()
  const before = document.activeElement
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    close()
  }
  const close = () => {
    if (closeOpen !== close) return
    closeOpen = null
    el.remove()
    document.removeEventListener('keydown', onKey, true)
    onClose?.()
    if (before instanceof HTMLElement && before.isConnected) before.focus()
  }
  closeOpen = close
  document.addEventListener('keydown', onKey, true)
  document.body.append(el)
  return close
}

/** Ventana con título y botón de cerrar, común a la ayuda y a los casos reales. */
function openPanel(title: string, build: (close: () => void) => (Node | null)[]): void {
  const closeBtn = h(
    'button',
    { class: 'icon-btn manual-close', title: 'Cerrar (Esc)', 'aria-label': 'Cerrar' },
    '✕',
  )
  const panel = h(
    'div',
    { class: 'modal guide', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    closeBtn,
    h('h2', {}, title),
  )
  const backdrop = h('div', { class: 'modal-backdrop guide-backdrop' }, panel)
  const close = present(backdrop)
  panel.append(...build(close).filter((n) => n !== null))
  closeBtn.addEventListener('click', close)
  backdrop.addEventListener('click', (e) => e.target === backdrop && close())
  closeBtn.focus()
}

export function openGuide(id: GuideId, examples: GuideExample[]): void {
  const g = GUIDES[id]
  openPanel(g.title, (close) => [
    h('p', {}, g.purpose),
    h('ol', {}, ...g.steps.map((s) => h('li', {}, s))),
    h('p', { class: 'guide-tip' }, g.tip),
    h('h3', {}, examples.length > 1 ? 'Prueba con un ejemplo' : 'Prueba con el ejemplo'),
    h(
      'ul',
      { class: 'guide-examples' },
      ...examples.map((ex) =>
        h(
          'li',
          {},
          h('div', {}, h('strong', {}, ex.title), h('span', { class: 'muted' }, ex.hint)),
          h(
            'button',
            {
              class: 'btn',
              'aria-label': `Probar: ${ex.title}`,
              onclick: async () => {
                if (await ex.run()) close()
              },
            },
            'Probar',
          ),
        ),
      ),
    ),
    h(
      'div',
      { class: 'guide-foot' },
      h('a', { href: g.web, target: '_blank', rel: 'noreferrer' }, 'Ver la guía con imágenes'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn primary', onclick: () => startTour(id) }, 'Ver el recorrido'),
    ),
  ])
}

type LoadOf<K extends keyof Cases> = Cases[K][number]['load']

/** Botón «En la vida real»: casos de distintas profesiones que se cargan en la sección. */
export function casesButton<K extends keyof Cases>(
  id: K,
  load: (data: LoadOf<K>) => boolean,
): HTMLButtonElement {
  return h(
    'button',
    {
      class: 'btn with-icon real-life',
      title: 'Cómo se usa esta sección en distintas profesiones',
      onclick: () => openCases(CASES[id] as RealCase<LoadOf<K>>[], load),
    },
    h('span', { class: 'btn-icon', html: ICONS.work }),
    'En la vida real',
  )
}

function openCases<L>(cases: RealCase<L>[], load: (data: L) => boolean): void {
  openPanel('En la vida real', (close) => [
    h('p', {}, 'Así usan esta sección en distintas profesiones. Los datos son ilustrativos.'),
    h(
      'ul',
      { class: 'guide-examples' },
      ...cases.map((c) =>
        h(
          'li',
          {},
          h(
            'div',
            {},
            h('span', { class: 'case-who' }, c.who),
            h('strong', {}, c.title),
            h('span', { class: 'muted' }, c.problem),
          ),
          h(
            'button',
            {
              class: 'btn',
              'aria-label': `Resolver: ${c.title}`,
              onclick: () => {
                if (!load(c.load)) return
                close()
                showMeaning(c)
              },
            },
            'Resolver',
          ),
        ),
      ),
    ),
  ])
}

/** Tarjeta con la explicación del resultado; se queda a la vista sin bloquear la sección. */
function showMeaning(c: RealCase<unknown>): void {
  const closeBtn = h('button', { class: 'btn primary' }, 'Entendido')
  const close = present(
    h(
      'div',
      { class: 'tour-card tour-offer', role: 'status' },
      h('span', { class: 'case-who' }, c.who),
      h('strong', {}, c.title),
      h('p', {}, c.meaning),
      h('div', { class: 'guide-foot' }, h('span', { class: 'spacer' }), closeBtn),
    ),
  )
  closeBtn.addEventListener('click', close)
}

/** Rectángulo que abarca todos los elementos visibles del selector. */
function targetRect(selector: string): DOMRect | null {
  const rects = [...document.querySelectorAll(selector)]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0)
  if (!rects.length) return null
  const x = Math.min(...rects.map((r) => r.left))
  const y = Math.min(...rects.map((r) => r.top))
  return new DOMRect(
    x,
    y,
    Math.max(...rects.map((r) => r.right)) - x,
    Math.max(...rects.map((r) => r.bottom)) - y,
  )
}

export function startTour(id: GuideId): void {
  const steps = GUIDES[id].tour
  let i = 0
  const spot = h('div', { class: 'tour-spot' })
  const card = h('div', { class: 'tour-card', role: 'dialog', 'aria-modal': 'true' })
  const layer = h('div', { class: 'tour-layer' }, spot, card)

  const place = () => {
    const GAP = 12
    const t = targetRect(steps[i]!.target)
    const c = card.getBoundingClientRect()
    const clamp = (v: number, max: number) => Math.max(GAP, Math.min(v, max - GAP))
    spot.classList.toggle('no-target', !t)
    if (!t) {
      card.style.left = `${(innerWidth - c.width) / 2}px`
      card.style.top = `${(innerHeight - c.height) / 2}px`
      return
    }
    const pad = 6
    Object.assign(spot.style, {
      left: `${t.left - pad}px`,
      top: `${t.top - pad}px`,
      width: `${t.width + pad * 2}px`,
      height: `${t.height + pad * 2}px`,
    })
    // Debajo si cabe; si no, encima; si el elemento es muy alto, al lado; y si no, dentro.
    let left = t.left + t.width / 2 - c.width / 2
    let top = t.bottom + pad + GAP
    if (top + c.height > innerHeight - GAP) {
      top = t.top - pad - GAP - c.height
      if (top < GAP) {
        top = t.top + GAP
        if (t.right + pad + GAP + c.width < innerWidth) left = t.right + pad + GAP
        else if (t.left - pad - GAP - c.width > 0) left = t.left - pad - GAP - c.width
      }
    }
    card.style.left = `${clamp(left, innerWidth - c.width)}px`
    card.style.top = `${clamp(top, innerHeight - c.height)}px`
  }

  const go = (n: number) => {
    i = n
    const s = steps[i]!
    const last = i === steps.length - 1
    if (s.view) tourViews[id]?.(s.view)
    const next = h(
      'button',
      { class: 'btn primary', onclick: () => (last ? close() : go(i + 1)) },
      last ? 'Terminar' : 'Siguiente',
    )
    card.setAttribute('aria-label', s.title)
    card.replaceChildren(
      h('div', { class: 'muted small' }, `Paso ${i + 1} de ${steps.length}`),
      h('strong', {}, s.title),
      h('p', {}, s.text),
      h(
        'div',
        { class: 'guide-foot' },
        last ? null : h('button', { class: 'btn', onclick: () => close() }, 'Saltar'),
        h('span', { class: 'spacer' }),
        i ? h('button', { class: 'btn', onclick: () => go(i - 1) }, 'Atrás') : null,
        next,
      ),
    )
    // En ventanas pequeñas el elemento puede estar más abajo.
    document.querySelector(s.target)?.scrollIntoView({ block: 'nearest' })
    place()
    next.focus()
  }

  addEventListener('resize', place)
  const close = present(layer, () => removeEventListener('resize', place))
  go(0)
}

/** Aviso discreto que ofrece el recorrido; no bloquea la sección. */
export function offerTour(id: GuideId, onAnswered: () => void): void {
  const answer = (start: boolean) => {
    close()
    onAnswered()
    if (start) startTour(id)
  }
  const close = present(
    h(
      'div',
      { class: 'tour-card tour-offer', role: 'status' },
      h('strong', {}, '¿Primera vez aquí?'),
      h('p', {}, `${GUIDES[id].title}, en ${GUIDES[id].tour.length} pasos.`),
      h(
        'div',
        { class: 'guide-foot' },
        h('button', { class: 'btn', onclick: () => answer(false) }, 'Ahora no'),
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn primary', onclick: () => answer(true) }, 'Ver el recorrido'),
      ),
    ),
  )
}
