import { expandConstants } from '@engine/index'
import katex from 'katex'

type Attrs = Record<string, string | number | boolean | EventListener | undefined | null>
type Child = Node | string | null | undefined | false

/** Crea un elemento HTML: h('button', { class: 'x', onclick: fn }, 'Texto'). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue
    if (k.startsWith('on') && typeof v === 'function') {
      el.addEventListener(k.slice(2), v)
    } else if (k === 'html') {
      el.innerHTML = String(v)
    } else if (v === true) {
      el.setAttribute(k, '')
    } else {
      el.setAttribute(k, String(v))
    }
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue
    el.append(typeof c === 'string' ? document.createTextNode(c) : c)
  }
  return el
}

/** LaTeX → HTML con KaTeX (sin lanzar errores). */
export function tex(latex: string, display = false): string {
  return katex.renderToString(expandConstants(latex), {
    throwOnError: false,
    output: 'html',
    displayMode: display,
  })
}

export function texEl(latex: string, cls = ''): HTMLSpanElement {
  return h('span', { class: `tex ${cls}`.trim(), html: tex(latex) })
}

/**
 * Pregunta antes de vaciar, reemplazar o reiniciar algo. `lost` completa la frase «perderás…».
 * Devuelve true si la persona decide continuar.
 */
export function confirmLoss(question: string, lost: string): boolean {
  return window.confirm(`${question}\n\nSi continúas, perderás ${lost}. No se puede deshacer.`)
}

/** Mensaje breve flotante. */
export function toast(message: string, kind: 'ok' | 'error' = 'ok'): void {
  document.querySelectorAll('.toast').forEach((t) => t.remove())
  const el = h('div', { class: `toast toast-${kind}`, role: 'status' }, message)
  document.body.append(el)
  requestAnimationFrame(() => el.classList.add('show'))
  setTimeout(() => {
    el.classList.remove('show')
    setTimeout(() => el.remove(), 300)
  }, 2600)
}

/** Convierte un SVG (texto) en PNG data URL con la escala indicada. */
export async function svgToPng(
  svg: string,
  width: number,
  height: number,
  scale = 3,
): Promise<string> {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('No se pudo convertir la gráfica a imagen'))
      img.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas no disponible')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  )
}
