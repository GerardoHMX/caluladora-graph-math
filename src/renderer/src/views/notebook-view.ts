/**
 * Aplicación «Cuaderno»: bloques de títulos, notas, cálculos, gráficas y tablas,
 * con guardar/abrir y exportación a Word, Excel, PDF e impresión.
 */
import {
  emptyNotebook,
  newId,
  parseNotebook,
  serializeNotebook,
  type Block,
  type PageSize,
} from '../../../notebook/model'
import { h, svgToPng, tex, toast } from '../dom'
import { EXAMPLE_TITLE, exampleBlocks } from '../example-notebook'
import { openGuide } from '../guide-ui'
import { fmt } from '../pretty'
import { indexToCol } from '@engine/index'
import { state } from '../state'

export class NotebookView {
  readonly el: HTMLElement
  private readonly doc: HTMLElement
  private readonly logoBox: HTMLElement
  private readonly org: HTMLInputElement
  private readonly meta: {
    title: HTMLInputElement
    author: HTMLInputElement
    date: HTMLInputElement
    page: HTMLSelectElement
  }

  constructor() {
    this.meta = {
      title: h('input', {
        class: 'meta-title',
        type: 'text',
        'aria-label': 'Título del cuaderno',
        oninput: (e: Event) => this.setMeta('title', (e.target as HTMLInputElement).value),
      }),
      author: h('input', {
        type: 'text',
        placeholder: 'Autor',
        'aria-label': 'Autor',
        oninput: (e: Event) => this.setMeta('author', (e.target as HTMLInputElement).value),
      }),
      date: h('input', {
        type: 'date',
        'aria-label': 'Fecha',
        oninput: (e: Event) => this.setMeta('date', (e.target as HTMLInputElement).value),
      }),
      page: h(
        'select',
        {
          'aria-label': 'Tamaño de página',
          onchange: (e: Event) =>
            this.setMeta('pageSize', (e.target as HTMLSelectElement).value as PageSize),
        },
        h('option', { value: 'Letter' }, 'Carta'),
        h('option', { value: 'A4' }, 'A4'),
      ),
    }
    this.org = h('input', {
      class: 'nb-org',
      type: 'text',
      placeholder: 'Empresa, escuela o departamento',
      'aria-label': 'Organización',
      oninput: (e: Event) => this.setMeta('organization', (e.target as HTMLInputElement).value),
    })
    this.logoBox = h('div', { class: 'nb-logo' })
    this.doc = h('div', { class: 'nb-blocks' })

    const toolbar = h(
      'div',
      { class: 'nb-toolbar' },
      h(
        'button',
        {
          class: 'btn',
          'data-tour': 'nb-add',
          onclick: () => this.add({ id: newId(), type: 'heading', text: 'Nuevo apartado' }),
        },
        '+ Título',
      ),
      h(
        'button',
        {
          class: 'btn',
          'data-tour': 'nb-add',
          onclick: () => this.add({ id: newId(), type: 'note', text: '' }),
        },
        '+ Nota',
      ),
      h('span', { class: 'sep' }),
      h('button', { class: 'btn', onclick: () => void this.open() }, 'Abrir…'),
      h('button', { class: 'btn', onclick: () => void this.save(false) }, 'Guardar'),
      h('span', { class: 'spacer' }),
      h(
        'button',
        {
          class: 'btn primary',
          'data-tour': 'nb-export',
          onclick: () => void this.exportAs('docx'),
        },
        'Word',
      ),
      h(
        'button',
        {
          class: 'btn primary',
          'data-tour': 'nb-export',
          onclick: () => void this.exportAs('xlsx'),
        },
        'Excel',
      ),
      h(
        'button',
        { class: 'btn', 'data-tour': 'nb-export', onclick: () => void this.exportAs('pdf') },
        'PDF',
      ),
      h('button', { class: 'btn', onclick: () => void this.print() }, 'Imprimir'),
      h(
        'button',
        {
          class: 'btn help-q',
          title: 'Cómo usar el cuaderno',
          'aria-label': 'Cómo usar el cuaderno',
          onclick: () => this.help(),
        },
        '?',
      ),
    )

    this.el = h(
      'section',
      { class: 'view notebook-view' },
      toolbar,
      h(
        'div',
        { class: 'nb-scroll' },
        h(
          'article',
          { class: 'nb-page' },
          h(
            'header',
            { class: 'nb-header' },
            h('div', { class: 'nb-brand' }, this.org, this.logoBox),
            this.meta.title,
            h('div', { class: 'nb-meta' }, this.meta.author, this.meta.date, this.meta.page),
          ),
          this.doc,
        ),
      ),
    )
    state.on('notebook', () => this.render())
    this.render()
  }

  private renderLogo(): void {
    const logo = state.notebook.meta.logo
    this.logoBox.replaceChildren(
      logo
        ? h(
            'div',
            { class: 'logo-wrap' },
            h('img', { src: logo, alt: 'Logo' }),
            h(
              'button',
              {
                class: 'icon-btn danger logo-remove',
                title: 'Quitar logo',
                onclick: () => ((state.notebook.meta.logo = undefined), state.markDirty()),
              },
              '✕',
            ),
          )
        : h(
            'button',
            {
              class: 'btn ghost logo-add',
              onclick: async () => {
                try {
                  const data = await window.calc.pickImage()
                  if (!data) return
                  state.notebook.meta.logo = data
                  state.markDirty()
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'No se pudo leer la imagen', 'error')
                }
              },
            },
            '+ Logo',
          ),
    )
  }

  private setMeta<K extends keyof typeof state.notebook.meta>(
    key: K,
    value: (typeof state.notebook.meta)[K],
  ): void {
    state.notebook.meta[key] = value
    state.dirty = true
    state.emit('view')
  }

  private add(block: Block): void {
    state.addBlock(block)
    requestAnimationFrame(() => {
      const el = this.doc.querySelector<HTMLElement>(
        `[data-id="${block.id}"] input, [data-id="${block.id}"] textarea`,
      )
      el?.focus()
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
  }

  render(): void {
    const { meta, blocks } = state.notebook
    this.meta.title.value = meta.title
    this.meta.author.value = meta.author
    this.meta.date.value = meta.date
    this.meta.page.value = meta.pageSize
    this.org.value = meta.organization ?? ''
    this.renderLogo()
    if (!blocks.length) {
      this.doc.replaceChildren(
        h(
          'div',
          { class: 'nb-empty' },
          h('p', {}, 'El cuaderno está vacío.'),
          h(
            'p',
            { class: 'muted' },
            'Usa «+ Cuaderno» en Cálculo o Gráficas para traer resultados aquí, y añade títulos y notas para armar tu reporte.',
          ),
          h(
            'div',
            { class: 'nb-empty-actions' },
            h('button', { class: 'btn', onclick: () => void this.loadExample() }, 'Ver un ejemplo'),
            h('button', { class: 'btn', onclick: () => this.help() }, 'Cómo se usa'),
          ),
        ),
      )
      return
    }
    this.doc.replaceChildren(...blocks.map((b, i) => this.blockEl(b, i)))
  }

  private help(): void {
    openGuide('notebook', [
      {
        title: 'Lanzamiento de una pelota',
        hint: 'Un reporte corto ya armado: cámbialo y expórtalo a Word.',
        run: () => this.loadExample(),
      },
    ])
  }

  /**
   * Carga el reporte de ejemplo. Conserva la hoja, la geometría y los datos del encabezado, y se
   * desliga del archivo abierto para que «Guardar» no escriba el ejemplo encima.
   */
  async loadExample(): Promise<boolean> {
    if (
      state.notebook.blocks.length &&
      !window.confirm(
        'El ejemplo reemplaza el contenido del cuaderno. Si quieres conservarlo, cancela y guárdalo antes. ¿Continuar?',
      )
    )
      return false
    try {
      const blocks = await exampleBlocks(svgToPng)
      const nb = state.notebook
      state.notebook = { ...nb, meta: { ...nb.meta, title: EXAMPLE_TITLE }, blocks }
      state.notebookPath = null
      state.emit('notebook')
      state.emit('view')
      toast('Ejemplo cargado: cámbialo como quieras')
      return true
    } catch (err) {
      toast(err instanceof Error ? err.message : 'No se pudo cargar el ejemplo', 'error')
      return false
    }
  }

  private move(i: number, delta: number): void {
    const blocks = state.notebook.blocks
    const j = i + delta
    if (j < 0 || j >= blocks.length) return
    ;[blocks[i], blocks[j]] = [blocks[j]!, blocks[i]!]
    state.markDirty()
  }

  private remove(i: number): void {
    state.notebook.blocks.splice(i, 1)
    state.markDirty()
  }

  private blockEl(b: Block, i: number): HTMLElement {
    const controls = h(
      'div',
      { class: 'blk-controls' },
      h('button', { class: 'icon-btn', title: 'Subir', onclick: () => this.move(i, -1) }, '↑'),
      h('button', { class: 'icon-btn', title: 'Bajar', onclick: () => this.move(i, 1) }, '↓'),
      h(
        'button',
        { class: 'icon-btn danger', title: 'Eliminar', onclick: () => this.remove(i) },
        '✕',
      ),
    )
    let body: HTMLElement
    switch (b.type) {
      case 'heading':
        body = h('input', {
          class: 'blk-heading',
          type: 'text',
          value: b.text,
          'aria-label': 'Título del apartado',
          oninput: (e: Event) => {
            b.text = (e.target as HTMLInputElement).value
            state.dirty = true
          },
        })
        break
      case 'note': {
        const ta = h('textarea', {
          class: 'blk-note',
          rows: 2,
          placeholder: 'Escribe una nota o explicación…',
          'aria-label': 'Nota',
          oninput: (e: Event) => {
            const t = e.target as HTMLTextAreaElement
            b.text = t.value
            state.dirty = true
            t.style.height = 'auto'
            t.style.height = `${t.scrollHeight}px`
          },
        })
        ta.value = b.text
        requestAnimationFrame(() => {
          ta.style.height = 'auto'
          ta.style.height = `${ta.scrollHeight}px`
        })
        body = ta
        break
      }
      case 'calc':
        body = h('div', { class: 'blk-calc', html: tex(`${b.latex} = ${b.resultLatex}`, true) })
        break
      case 'graph':
        body = h(
          'figure',
          { class: 'blk-graph' },
          h('img', { src: b.png, alt: b.title, width: b.width, height: b.height }),
          h(
            'figcaption',
            {},
            h('strong', {}, b.title),
            b.results.length
              ? h(
                  'ul',
                  {},
                  ...b.results.map((r) => h('li', {}, `${r.label}: `, h('strong', {}, r.text))),
                )
              : null,
          ),
        )
        break
      case 'solution':
        body = h(
          'div',
          { class: 'blk-solution' },
          h('div', { class: 'blk-table-title' }, b.title),
          ...b.problem.map((l) => h('div', { class: 'sol-line', html: tex(l.latex, true) })),
          b.lines.length ? h('div', { class: 'sol-label' }, 'Resultado:') : null,
          ...b.lines.map((l) =>
            h('div', { class: 'sol-line sol-result', html: tex(l.latex, true) }),
          ),
          b.note ? h('p', { class: 'sol-note' }, b.note) : null,
          b.steps?.length
            ? h(
                'details',
                { class: 'steps' },
                h('summary', {}, `Pasos (${b.steps.length})`),
                h(
                  'ol',
                  {},
                  ...b.steps.map((st) =>
                    h(
                      'li',
                      {},
                      h('div', { class: 'step-op' }, st.op),
                      h('div', { html: tex(st.latex, true) }),
                    ),
                  ),
                ),
              )
            : null,
        )
        break
      case 'sheet': {
        const show = (v: number | string | boolean | undefined) =>
          v === undefined
            ? ''
            : typeof v === 'number'
              ? fmt(v)
              : typeof v === 'boolean'
                ? v
                  ? 'VERDADERO'
                  : 'FALSO'
                : v
        body = h(
          'div',
          { class: 'blk-table' },
          h('div', { class: 'blk-table-title' }, b.title),
          h(
            'table',
            { class: 'values sheet-snapshot' },
            h(
              'thead',
              {},
              h(
                'tr',
                {},
                h('th', {}),
                ...Array.from({ length: b.cols }, (_, c) => h('th', {}, indexToCol(c))),
              ),
            ),
            h(
              'tbody',
              {},
              ...Array.from({ length: b.rows }, (_, r) =>
                h(
                  'tr',
                  {},
                  h('th', {}, String(r + 1)),
                  ...Array.from({ length: b.cols }, (_, c) => {
                    const a = `${indexToCol(c)}${r + 1}`
                    const f = b.cells[a]?.startsWith('=') ? b.cells[a] : undefined
                    return h(
                      'td',
                      {
                        title: f ?? '',
                        class:
                          typeof b.values[a] === 'string' && !String(b.values[a]).startsWith('#')
                            ? 'txt'
                            : '',
                      },
                      show(b.values[a]),
                    )
                  }),
                ),
              ),
            ),
          ),
        )
        break
      }
      case 'table':
        body = h(
          'div',
          { class: 'blk-table' },
          h('div', { class: 'blk-table-title' }, b.title),
          h(
            'table',
            { class: 'values' },
            h('thead', {}, h('tr', {}, ...b.columns.map((c) => h('th', {}, c.header)))),
            h(
              'tbody',
              {},
              ...b.rows.map((r) =>
                h('tr', {}, ...r.map((v) => h('td', {}, Number.isFinite(v) ? fmt(v) : 'ERROR'))),
              ),
            ),
          ),
        )
        break
    }
    return h('div', { class: `blk blk-${b.type}`, 'data-id': b.id }, body, controls)
  }

  // ---------------------------------------------------------------- archivos

  async save(saveAs: boolean): Promise<void> {
    state.notebook.variables = state.numericVariables()
    const res = await window.calc.saveNotebook(
      serializeNotebook(state.notebook),
      saveAs ? null : state.notebookPath,
      state.notebook.meta.title,
    )
    if (!res) return
    state.notebookPath = res
    state.dirty = false
    state.emit('view')
    toast('Cuaderno guardado')
  }

  private confirmDiscard(question: string): boolean {
    return !(state.dirty && state.notebook.blocks.length) || window.confirm(question)
  }

  async open(): Promise<void> {
    if (!this.confirmDiscard('Hay cambios sin guardar. ¿Abrir otro cuaderno de todas formas?'))
      return
    const res = await window.calc.openNotebook()
    if (res) this.load(res.json, res.path)
  }

  /** Carga un cuaderno (desde el diálogo o desde Finder). */
  load(json: string, path: string | null): void {
    try {
      state.notebook = parseNotebook(json)
      state.notebookPath = path
      for (const [k, v] of Object.entries(state.notebook.variables)) state.calc.vars.set(k, v)
      state.dirty = false
      state.emit('notebook')
      state.emit('sheet')
      state.emit('loaded')
      state.emit('view')
      toast('Cuaderno abierto')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'No se pudo abrir', 'error')
    }
  }

  /** Abre un cuaderno recibido desde Finder, preguntando si hay cambios sin guardar. */
  openFromFinder(json: string, path: string): void {
    if (!this.confirmDiscard('Hay cambios sin guardar. ¿Abrir el cuaderno de todas formas?')) return
    this.load(json, path)
  }

  newNotebook(): void {
    if (
      !this.confirmDiscard('Hay cambios sin guardar. ¿Empezar un cuaderno nuevo de todas formas?')
    )
      return
    state.notebook = emptyNotebook()
    state.notebookPath = null
    state.dirty = false
    state.emit('notebook')
    state.emit('sheet')
    state.emit('loaded')
    state.emit('view')
  }

  async exportAs(kind: 'docx' | 'xlsx' | 'pdf'): Promise<void> {
    if (!state.notebook.blocks.length) {
      toast('El cuaderno está vacío', 'error')
      return
    }
    try {
      let path: string | null
      if (kind === 'pdf') {
        document.body.classList.add('printing')
        try {
          path = await window.calc.exportPdf(
            state.notebook.meta.pageSize,
            state.notebook.meta.title,
          )
        } finally {
          document.body.classList.remove('printing')
        }
      } else {
        path = await window.calc.exportNotebook(kind, serializeNotebook(state.notebook))
      }
      if (path) toast(`Exportado: ${path}`)
    } catch (err) {
      toast(
        err instanceof Error
          ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
          : 'No se pudo exportar',
        'error',
      )
    }
  }

  async print(): Promise<void> {
    if (!state.notebook.blocks.length) {
      toast('El cuaderno está vacío', 'error')
      return
    }
    document.body.classList.add('printing')
    try {
      await window.calc.print(state.notebook.meta.pageSize)
    } finally {
      document.body.classList.remove('printing')
    }
  }
}
