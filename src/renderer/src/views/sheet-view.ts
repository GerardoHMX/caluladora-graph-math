/**
 * Aplicación «Hoja»: hoja de cálculo con fórmulas estilo Excel (spec §19).
 * Barra de fórmulas, navegación con flechas/Enter/Tab, rellenar hacia abajo y series.
 */
import { addr, displayValue, isError, parseAddr, Sheet, type Computed } from '@engine/index'
import { newId, serializeNotebook, emptyNotebook, type SheetBlock } from '../../../notebook/model'
import { confirmLoss, h, toast } from '../dom'
import { casesButton, helpButton, openGuide } from '../guide-ui'
import { SHEET_EXAMPLES, type SheetExample } from '../guides'
import { ICONS } from '../icons'
import { state } from '../state'

const COLS = 26
const ROWS = 100

export class SheetView {
  readonly el: HTMLElement
  readonly sheet = new Sheet()
  private sel = { col: 0, row: 0 }
  private editing = false
  private readonly nameBox: HTMLInputElement
  private readonly bar: HTMLInputElement
  private readonly cells: HTMLTableCellElement[][] = []
  private readonly grid: HTMLElement
  private readonly fillCount: HTMLInputElement
  private readonly seriesStart: HTMLInputElement
  private readonly seriesStep: HTMLInputElement
  private readonly seriesCount: HTMLInputElement

  constructor() {
    this.nameBox = h('input', { class: 'name-box', 'aria-label': 'Celda', spellcheck: 'false' })
    this.bar = h('input', {
      class: 'formula-bar',
      'aria-label': 'Contenido o fórmula',
      spellcheck: 'false',
      placeholder: 'Escribe un valor o una fórmula: =A2*B2^2/2',
    })
    this.fillCount = h('input', { class: 'num tiny', value: '9', 'aria-label': 'Filas a rellenar' })
    this.seriesStart = h('input', {
      class: 'num tiny',
      value: '1',
      'aria-label': 'Inicio de la serie',
    })
    this.seriesStep = h('input', {
      class: 'num tiny',
      value: '1',
      'aria-label': 'Paso de la serie',
    })
    this.seriesCount = h('input', {
      class: 'num tiny',
      value: '10',
      'aria-label': 'Valores de la serie',
    })

    // Tabla
    const head = h(
      'tr',
      {},
      h('th', { class: 'corner' }),
      ...Array.from({ length: COLS }, (_, c) => h('th', {}, addr(c, 0).replace(/\d+$/, ''))),
    )
    const body = h('tbody', {})
    for (let r = 0; r < ROWS; r++) {
      const tr = h('tr', {}, h('th', {}, String(r + 1)))
      const row: HTMLTableCellElement[] = []
      for (let c = 0; c < COLS; c++) {
        const td = h('td', { 'data-c': c, 'data-r': r })
        row.push(td)
        tr.append(td)
      }
      this.cells.push(row)
      body.append(tr)
    }
    const table = h('table', { class: 'sheet-grid' }, h('thead', {}, head), body)
    this.grid = h(
      'div',
      { class: 'sheet-scroll', tabindex: '0', 'aria-label': 'Hoja de cálculo' },
      table,
    )

    table.addEventListener('mousedown', (e) => {
      const td = (e.target as HTMLElement).closest('td')
      if (!td) return
      this.commitIfEditing()
      this.select(Number(td.dataset['c']), Number(td.dataset['r']))
      e.preventDefault()
      this.grid.focus()
    })
    table.addEventListener('dblclick', (e) => {
      if ((e.target as HTMLElement).closest('td')) this.startEdit()
    })
    this.grid.addEventListener('keydown', (e) => this.onGridKey(e))
    this.bar.addEventListener('focus', () => (this.editing = true))
    this.bar.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        this.commit()
        this.move(e.key === 'Tab' ? 1 : 0, e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : 0)
        this.grid.focus()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        this.editing = false
        this.bar.value = this.sheet.input(this.current())
        this.grid.focus()
      }
    })
    this.nameBox.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return
      const p = parseAddr(this.nameBox.value.trim())
      if (p && p.col < COLS && p.row < ROWS) this.select(p.col, p.row)
      else toast('Celda no válida', 'error')
      this.grid.focus()
    })

    const toolbar = h(
      'div',
      { class: 'sheet-toolbar' },
      h('button', { class: 'btn', onclick: () => this.help() }, 'Ejemplos'),
      h('span', { class: 'sep' }),
      h(
        'label',
        { class: 'tb-group' },
        h(
          'button',
          { class: 'btn', 'data-tour': 'sheet-fill', onclick: () => this.fillDown() },
          'Rellenar ↓',
        ),
        this.fillCount,
        'filas',
      ),
      h('span', { class: 'sep' }),
      h(
        'label',
        { class: 'tb-group' },
        h(
          'button',
          { class: 'btn', 'data-tour': 'sheet-fill', onclick: () => this.series() },
          'Serie',
        ),
        'desde',
        this.seriesStart,
        'paso',
        this.seriesStep,
        'valores',
        this.seriesCount,
      ),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn', onclick: () => this.clearAll() }, 'Vaciar'),
      h(
        'button',
        {
          class: 'btn primary with-icon',
          'data-tour': 'sheet-export',
          title: 'Descargar la hoja como archivo de Excel (.xlsx)',
          'aria-label': 'Descargar en Excel',
          onclick: () => void this.exportXlsx(),
        },
        h('span', { class: 'btn-icon', html: ICONS.download }),
        'Excel',
      ),
      h(
        'button',
        {
          class: 'btn primary',
          'data-tour': 'sheet-export',
          onclick: () => this.toNotebook(),
        },
        '+ Cuaderno',
      ),
      h(
        'span',
        { class: 'help-group' },
        casesButton('sheet', (c) => this.loadExample(c)),
        helpButton('sheet', () => this.help()),
      ),
    )

    this.el = h(
      'section',
      { class: 'view sheet-view' },
      toolbar,
      h('div', { class: 'formula-row' }, this.nameBox, h('span', { class: 'fx' }, 'fx'), this.bar),
      this.grid,
      h(
        'p',
        { class: 'muted sheet-help' },
        'Fórmulas como en Excel: =SUMA(A2:A6), =PROMEDIO(…), =SI(A1>0;"sí";"no"), =RAIZ(…), =A2*$B$1. Enter baja, Tab avanza, Supr borra; al rellenar, las referencias se ajustan.',
      ),
    )
    state.on('sheet', () => this.loadFromState())
    state.on('format', () => this.render())
    this.render()
    this.select(0, 0)
  }

  focus(): void {
    requestAnimationFrame(() => this.grid.focus())
  }

  private current(): string {
    return addr(this.sel.col, this.sel.row)
  }

  private select(col: number, row: number): void {
    const prev = this.cells[this.sel.row]?.[this.sel.col]
    prev?.classList.remove('sel')
    this.sel = {
      col: Math.max(0, Math.min(COLS - 1, col)),
      row: Math.max(0, Math.min(ROWS - 1, row)),
    }
    const td = this.cells[this.sel.row]![this.sel.col]!
    td.classList.add('sel')
    td.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    this.nameBox.value = this.current()
    this.bar.value = this.sheet.input(this.current())
    this.editing = false
  }

  private move(dc: number, dr: number): void {
    this.select(this.sel.col + dc, this.sel.row + dr)
  }

  private startEdit(initial?: string): void {
    this.editing = true
    if (initial !== undefined) this.bar.value = initial
    this.bar.focus()
    const n = this.bar.value.length
    this.bar.setSelectionRange(n, n)
  }

  private commitIfEditing(): void {
    if (this.editing) this.commit()
  }

  private commit(): void {
    this.editing = false
    const a = this.current()
    if (this.bar.value === this.sheet.input(a)) return
    this.sheet.set(a, this.bar.value)
    this.changed()
  }

  private changed(): void {
    state.notebook.sheet = this.sheet.toJSON()
    state.dirty = true
    state.emit('view')
    this.render()
  }

  private onGridKey(e: KeyboardEvent): void {
    if (e.metaKey || e.ctrlKey) {
      if (e.key.toLowerCase() === 'c') {
        void navigator.clipboard.writeText(displayValue(this.sheet.get(this.current()), true))
        e.preventDefault()
      }
      return
    }
    const moves: Record<string, [number, number]> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      Enter: [0, 1],
      Tab: [1, 0],
    }
    if (e.key in moves) {
      e.preventDefault()
      const [dc, dr] = moves[e.key]!
      this.move(
        e.shiftKey && (e.key === 'Enter' || e.key === 'Tab') ? -dc : dc,
        e.shiftKey && e.key === 'Enter' ? -dr : dr,
      )
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      this.sheet.set(this.current(), '')
      this.bar.value = ''
      this.changed()
    } else if (e.key === 'F2') {
      e.preventDefault()
      this.startEdit()
    } else if (e.key.length === 1 && !e.altKey) {
      e.preventDefault()
      this.startEdit(e.key)
    }
  }

  render(): void {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const a = addr(c, r)
        const td = this.cells[r]![c]!
        const v: Computed = this.sheet.get(a)
        const text = displayValue(v)
        if (td.textContent !== text) td.textContent = text
        td.className = [
          this.sel.col === c && this.sel.row === r ? 'sel' : '',
          isError(v) ? 'err' : '',
          typeof v === 'number' ? 'num' : '',
          this.sheet.isFormula(a) ? 'fml' : '',
        ]
          .filter(Boolean)
          .join(' ')
        td.title = this.sheet.isFormula(a) ? this.sheet.input(a) : ''
      }
    }
  }

  private loadFromState(): void {
    this.sheet.load(state.notebook.sheet ?? {})
    this.render()
    this.select(this.sel.col, this.sel.row)
  }

  private fillDown(): void {
    const n = Math.round(Number(this.fillCount.value))
    if (!(n >= 1 && n <= 999)) return toast('Número de filas entre 1 y 999', 'error')
    if (!this.sheet.input(this.current())) return toast('La celda seleccionada está vacía', 'error')
    this.sheet.fillDown(this.current(), Math.min(n, ROWS - 1 - this.sel.row))
    this.changed()
    toast(`Rellenadas ${n} filas desde ${this.current()}`)
  }

  private series(): void {
    const start = Number(this.seriesStart.value)
    const step = Number(this.seriesStep.value)
    const count = Math.round(Number(this.seriesCount.value))
    if (![start, step, count].every(Number.isFinite) || count < 1)
      return toast('Revisa inicio, paso y número de valores', 'error')
    this.sheet.fillSeries(this.current(), start, step, Math.min(count, ROWS - this.sel.row))
    this.changed()
  }

  private help(): void {
    openGuide(
      'sheet',
      SHEET_EXAMPLES.map((ex) => ({
        title: ex.title,
        hint: ex.hint,
        run: () => this.loadExample(ex),
      })),
    )
  }

  private loadExample(ex: Omit<SheetExample, 'title' | 'hint'>): boolean {
    if (
      this.sheet.inputs.size &&
      !confirmLoss('¿Reemplazar la hoja con el ejemplo?', 'todo el contenido de la hoja')
    )
      return false
    this.sheet.clear()
    for (const [a, v] of Object.entries(ex.cells)) this.sheet.set(a, v)
    for (const [a, n] of ex.fill) this.sheet.fillDown(a, n)
    this.changed()
    const p = parseAddr(ex.select)!
    this.select(p.col, p.row)
    return true
  }

  private clearAll(): void {
    if (this.sheet.inputs.size && !confirmLoss('¿Vaciar la hoja?', 'todo su contenido')) return
    this.sheet.clear()
    this.changed()
    this.select(0, 0)
  }

  /** Instantánea del rango usado. */
  snapshot(title = 'Hoja de cálculo'): SheetBlock | null {
    const { cols, rows } = this.sheet.usedRange()
    if (!cols) return null
    const values: SheetBlock['values'] = {}
    for (const a of this.sheet.inputs.keys()) {
      const v = this.sheet.get(a)
      values[a] = isError(v) ? v.error : (v ?? '')
    }
    return { id: newId(), type: 'sheet', title, cells: this.sheet.toJSON(), values, cols, rows }
  }

  private toNotebook(): void {
    this.commitIfEditing()
    const snap = this.snapshot()
    if (!snap) return toast('La hoja está vacía', 'error')
    state.addBlock(snap)
    toast('Hoja añadida al cuaderno')
  }

  private async exportXlsx(): Promise<void> {
    this.commitIfEditing()
    const snap = this.snapshot('Hoja')
    if (!snap) return toast('La hoja está vacía', 'error')
    const nb = emptyNotebook()
    nb.meta.title = `${state.notebook.meta.title} — hoja`
    nb.blocks = [snap]
    const path = await window.calc.exportNotebook('xlsx', serializeNotebook(nb))
    if (path) toast(`Exportado: ${path}`)
  }
}
