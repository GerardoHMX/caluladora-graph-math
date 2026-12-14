/**
 * Aplicación «Gráficas»: lista de funciones, ventana, herramientas de análisis y tabla de valores.
 */
import { MathfieldElement } from 'mathlive'
import {
  CalcError,
  findExtrema,
  findIntersections,
  findRoots,
  integrate,
  NumericError,
  derivative,
  tangentAt,
  valueTable,
  yIntercept,
  type RealFn,
} from '@engine/index'
import {
  newId,
  type GraphBlock,
  type PlotWindow,
  type ResultLine,
  type TableBlock,
} from '../../../notebook/model'
import { h, svgToPng, toast } from '../dom'
import { setupMathfield } from '../keypad'
import {
  InteractivePlot,
  renderSvg,
  type LineItem,
  type Marker,
  type Scene,
  type Shade,
} from '../plot/plotter'
import { fmt, fmtLine, fmtPoint, prettyExpr } from '../pretty'
import { state } from '../state'

const COLORS = ['#0969da', '#cf222e', '#1a7f37', '#bc4c00', '#8250df', '#0a7d8c']
const MAX_FUNCTIONS = 6
const EXPORT_W = 960
const EXPORT_H = 600

interface FnRow {
  id: string
  color: string
  enabled: boolean
  field: MathfieldElement
  error: HTMLElement
  f: RealFn | null
  expr: string
}

interface AnalysisResult extends ResultLine {
  markers: Marker[]
  lines: LineItem[]
  shade: Shade | null
}

export class GraphView {
  readonly el: HTMLElement
  private rows: FnRow[] = []
  private win: PlotWindow = { xmin: -10, xmax: 10, ymin: -10, ymax: 10 }
  private results: AnalysisResult[] = []
  private readonly plot: InteractivePlot
  private readonly fnList: HTMLElement
  private readonly winInputs: Record<keyof PlotWindow, HTMLInputElement>
  private readonly selA: HTMLSelectElement
  private readonly selB: HTMLSelectElement
  private readonly x0: MathfieldElement
  private readonly ia: MathfieldElement
  private readonly ib: MathfieldElement
  private readonly resultList: HTMLElement
  private readonly tablePanel: HTMLElement
  private readonly tableInputs: {
    start: HTMLInputElement
    end: HTMLInputElement
    step: HTMLInputElement
  }
  private readonly tableBody: HTMLElement
  private timer = 0

  constructor() {
    this.plot = new InteractivePlot(this.scene(), (w) => {
      this.win = w
      this.syncWindowInputs()
    })

    this.fnList = h('div', { class: 'fn-list' })
    const mkNum = (key: keyof PlotWindow) =>
      h('input', {
        class: 'num',
        type: 'text',
        inputmode: 'decimal',
        'aria-label': key,
        onchange: () => this.readWindowInputs(),
      })
    this.winInputs = {
      xmin: mkNum('xmin'),
      xmax: mkNum('xmax'),
      ymin: mkNum('ymin'),
      ymax: mkNum('ymax'),
    }

    this.selA = h('select', { 'aria-label': 'Función' })
    this.selB = h('select', { 'aria-label': 'Segunda función' })
    const small = (label: string) => {
      const mf = new MathfieldElement()
      mf.className = 'small-field'
      mf.setAttribute('aria-label', label)
      setupMathfield(mf)
      return mf
    }
    this.x0 = small('x₀')
    this.x0.value = '1'
    this.ia = small('a')
    this.ia.value = '0'
    this.ib = small('b')
    this.ib.value = '3'
    this.resultList = h('ul', { class: 'results' })

    this.tableInputs = {
      start: h('input', { class: 'num', type: 'text', value: '-5', 'aria-label': 'Inicio' }),
      end: h('input', { class: 'num', type: 'text', value: '5', 'aria-label': 'Fin' }),
      step: h('input', { class: 'num', type: 'text', value: '1', 'aria-label': 'Paso' }),
    }
    this.tableBody = h('div', { class: 'table-wrap' })
    this.tablePanel = h(
      'div',
      { class: 'table-panel hidden' },
      h(
        'div',
        { class: 'table-controls' },
        h('strong', {}, 'Tabla de valores'),
        h('label', {}, 'Inicio ', this.tableInputs.start),
        h('label', {}, 'Fin ', this.tableInputs.end),
        h('label', {}, 'Paso ', this.tableInputs.step),
        h('button', { class: 'btn', onclick: () => this.renderTable() }, 'Calcular'),
        h('button', { class: 'btn', onclick: () => this.copyTable() }, 'Copiar'),
        h('button', { class: 'btn', onclick: () => this.tableToNotebook() }, '+ Cuaderno'),
      ),
      this.tableBody,
    )

    const sidebar = h(
      'div',
      { class: 'graph-side' },
      h('h3', {}, 'Funciones'),
      this.fnList,
      h('button', { class: 'btn ghost', onclick: () => this.addRow('') }, '+ Añadir función'),

      h('h3', {}, 'Ventana'),
      h(
        'div',
        { class: 'win-grid' },
        h('label', {}, 'x mín', this.winInputs.xmin),
        h('label', {}, 'x máx', this.winInputs.xmax),
        h('label', {}, 'y mín', this.winInputs.ymin),
        h('label', {}, 'y máx', this.winInputs.ymax),
      ),
      h(
        'div',
        { class: 'row-buttons' },
        h(
          'button',
          {
            class: 'btn',
            onclick: () => this.setWindow({ xmin: -10, xmax: 10, ymin: -10, ymax: 10 }),
          },
          'Estándar',
        ),
        h('button', { class: 'btn', onclick: () => this.trigWindow() }, 'Trig'),
        h('button', { class: 'btn', onclick: () => this.fitY() }, 'Ajustar Y'),
      ),

      h('h3', {}, 'Análisis'),
      h(
        'div',
        { class: 'tool-row' },
        h('label', {}, 'Función ', this.selA),
        h('label', {}, 'y ', this.selB),
      ),
      h(
        'div',
        { class: 'tool-buttons' },
        h('button', { class: 'btn', onclick: () => this.run('roots') }, 'Raíces'),
        h('button', { class: 'btn', onclick: () => this.run('extrema') }, 'Máx / Mín'),
        h('button', { class: 'btn', onclick: () => this.run('yint') }, 'Corte eje Y'),
        h('button', { class: 'btn', onclick: () => this.run('intersect') }, 'Intersección'),
      ),
      h(
        'div',
        { class: 'tool-row' },
        h('span', { class: 'lbl' }, 'en x₀ ='),
        this.x0,
        h('button', { class: 'btn', onclick: () => this.run('deriv') }, 'dy/dx'),
        h('button', { class: 'btn', onclick: () => this.run('tangent') }, 'Tangente'),
      ),
      h(
        'div',
        { class: 'tool-row' },
        h('span', { class: 'lbl' }, '∫ de'),
        this.ia,
        h('span', { class: 'lbl' }, 'a'),
        this.ib,
        h('button', { class: 'btn', onclick: () => this.run('integral') }, '∫ dx'),
      ),
      this.resultList,
      h('button', { class: 'btn ghost', onclick: () => this.clearResults() }, 'Borrar resultados'),
    )

    const toolbar = h(
      'div',
      { class: 'graph-toolbar' },
      h(
        'button',
        { class: 'btn', onclick: () => this.tablePanel.classList.toggle('hidden') },
        'Tabla',
      ),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn', onclick: () => void this.copyImage() }, 'Copiar imagen'),
      h('button', { class: 'btn', onclick: () => void this.saveImage('png') }, 'PNG'),
      h('button', { class: 'btn', onclick: () => void this.saveImage('svg') }, 'SVG'),
      h(
        'button',
        { class: 'btn primary', onclick: () => void this.graphToNotebook() },
        '+ Cuaderno',
      ),
    )

    this.el = h(
      'section',
      { class: 'view graph-view' },
      sidebar,
      h('div', { class: 'graph-main' }, toolbar, this.plot.el, this.tablePanel),
    )

    // Ejemplo de la especificación: y = x² − 4 e y = x + 2.
    this.addRow('x^{2}-4')
    this.addRow('x+2')
    this.syncWindowInputs()
    state.on('angle', () => this.recompileAll())
  }

  // ---------------------------------------------------------------- funciones

  private addRow(latex: string): void {
    if (this.rows.length >= MAX_FUNCTIONS) {
      toast(`Máximo ${MAX_FUNCTIONS} funciones`, 'error')
      return
    }
    const used = new Set(this.rows.map((r) => r.color))
    const color = COLORS.find((c) => !used.has(c)) ?? COLORS[0]!
    const field = new MathfieldElement()
    field.className = 'fn-field'
    setupMathfield(field)
    field.value = latex
    const row: FnRow = {
      id: newId(),
      color,
      enabled: true,
      field,
      error: h('div', { class: 'fn-error' }),
      f: null,
      expr: '',
    }
    field.addEventListener('input', () => {
      clearTimeout(this.timer)
      this.timer = window.setTimeout(() => {
        this.compile(row)
        this.refresh()
      }, 150)
    })
    this.rows.push(row)
    this.compile(row)
    this.renderRows()
    this.refresh()
  }

  private compile(row: FnRow): void {
    const latex = row.field.value.trim()
    row.error.textContent = ''
    row.f = null
    row.expr = ''
    if (!latex) return
    try {
      row.f = state.calc.compileFunction(latex)
      row.expr = state.calc.translate(latex.replace(/^\s*[yY]\s*=/, ''))
    } catch (err) {
      row.error.textContent = err instanceof CalcError ? err.message : 'Expresión no válida'
    }
  }

  private recompileAll(): void {
    this.rows.forEach((r) => this.compile(r))
    this.refresh()
  }

  private labelOf(row: FnRow): string {
    return `y${this.rows.indexOf(row) + 1}`
  }

  private renderRows(): void {
    this.fnList.replaceChildren(
      ...this.rows.map((row) => {
        const toggle = h('button', {
          class: `swatch ${row.enabled ? '' : 'off'}`,
          style: `--c: ${row.color}`,
          title: row.enabled ? 'Ocultar' : 'Mostrar',
          'aria-pressed': row.enabled ? 'true' : 'false',
          onclick: () => {
            row.enabled = !row.enabled
            this.renderRows()
            this.refresh()
          },
        })
        return h(
          'div',
          { class: 'fn-row' },
          toggle,
          h('span', { class: 'fn-label' }, `${this.labelOf(row)} =`),
          row.field,
          h(
            'button',
            {
              class: 'icon-btn',
              title: 'Eliminar',
              onclick: () => {
                this.rows = this.rows.filter((r) => r !== row)
                this.renderRows()
                this.refresh()
              },
            },
            '✕',
          ),
          row.error,
        )
      }),
    )
    const opts = () => this.rows.map((r, i) => h('option', { value: String(i) }, this.labelOf(r)))
    const a = this.selA.value
    const b = this.selB.value
    this.selA.replaceChildren(...opts())
    this.selB.replaceChildren(...opts())
    const n = this.rows.length
    this.selA.value = a && Number(a) < n ? a : '0'
    // La segunda función debe ser distinta de la primera siempre que haya al menos dos.
    let bv = b && Number(b) < n ? b : '1'
    if (n > 1 && bv === this.selA.value) bv = this.selA.value === '0' ? '1' : '0'
    this.selB.value = n > 1 ? bv : '0'
  }

  // ---------------------------------------------------------------- ventana

  private syncWindowInputs(): void {
    for (const k of Object.keys(this.winInputs) as (keyof PlotWindow)[]) {
      this.winInputs[k].value = fmt(this.win[k], 6).replace('−', '-')
    }
  }

  private readWindowInputs(): void {
    const v = (k: keyof PlotWindow) => Number(this.winInputs[k].value.replace('−', '-'))
    const w = { xmin: v('xmin'), xmax: v('xmax'), ymin: v('ymin'), ymax: v('ymax') }
    if (Object.values(w).some((n) => !Number.isFinite(n)) || w.xmin >= w.xmax || w.ymin >= w.ymax) {
      toast('Ventana no válida: revisa que mín < máx', 'error')
      this.syncWindowInputs()
      return
    }
    this.setWindow(w)
  }

  private setWindow(w: PlotWindow): void {
    this.win = w
    this.syncWindowInputs()
    this.refresh()
  }

  private trigWindow(): void {
    const deg = state.angle === 'deg'
    this.setWindow({
      xmin: deg ? -360 : -2 * Math.PI,
      xmax: deg ? 360 : 2 * Math.PI,
      ymin: -1.6,
      ymax: 1.6,
    })
  }

  private fitY(): void {
    let lo = Infinity
    let hi = -Infinity
    for (const r of this.active()) {
      for (let i = 0; i <= 400; i++) {
        const y = r.f!(this.win.xmin + ((this.win.xmax - this.win.xmin) * i) / 400)
        if (Number.isFinite(y) && Math.abs(y) < 1e8) {
          lo = Math.min(lo, y)
          hi = Math.max(hi, y)
        }
      }
    }
    if (!Number.isFinite(lo)) return
    if (hi - lo < 1e-9) {
      lo -= 1
      hi += 1
    }
    const pad = (hi - lo) * 0.08
    this.setWindow({ ...this.win, ymin: lo - pad, ymax: hi + pad })
  }

  // ---------------------------------------------------------------- escena

  private active(): FnRow[] {
    return this.rows.filter((r) => r.enabled && r.f)
  }

  private scene(): Scene {
    return {
      window: this.win,
      functions: (this.rows ?? [])
        .filter((r) => r.enabled && r.f)
        .map((r) => ({
          f: r.f!,
          color: r.color,
          label: `${this.labelOf(r)} = ${prettyExpr(r.expr)}`,
        })),
      markers: (this.results ?? []).flatMap((r) => r.markers),
      lines: (this.results ?? []).flatMap((r) => r.lines),
      shade: [...(this.results ?? [])].reverse().find((r) => r.shade)?.shade ?? null,
    }
  }

  private refresh(): void {
    this.plot.update(this.scene())
    if (!this.tablePanel.classList.contains('hidden')) this.renderTable()
  }

  // ---------------------------------------------------------------- análisis

  private pick(sel: HTMLSelectElement): FnRow {
    const row = this.rows[Number(sel.value)]
    if (!row) throw new CalcError('Elige una función')
    if (!row.f) throw new CalcError(`${this.labelOf(row)} no tiene una expresión válida`)
    return row
  }

  private run(
    tool: 'roots' | 'extrema' | 'yint' | 'intersect' | 'deriv' | 'tangent' | 'integral',
  ): void {
    try {
      const row = this.pick(this.selA)
      const f = row.f!
      const name = this.labelOf(row)
      const { xmin, xmax } = this.win
      const add = (
        r: Omit<AnalysisResult, 'markers' | 'lines' | 'shade'> & Partial<AnalysisResult>,
      ) => this.results.push({ markers: [], lines: [], shade: null, ...r })

      switch (tool) {
        case 'roots': {
          const roots = findRoots(f, xmin, xmax)
          if (!roots.length) throw new CalcError(`${name} no tiene raíces en la ventana actual`)
          roots.forEach((x, i) =>
            add({
              label: `Raíz ${roots.length > 1 ? i + 1 : ''} de ${name}`.replace('  ', ' '),
              text: `x = ${fmt(x)}`,
              markers: [{ x, y: 0, label: `(${fmt(x)}, 0)`, color: row.color }],
            }),
          )
          break
        }
        case 'extrema': {
          const ex = findExtrema(f, xmin, xmax)
          if (!ex.length) throw new CalcError(`${name} no tiene máximos ni mínimos en la ventana`)
          ex.forEach((e) =>
            add({
              label: `${e.kind === 'max' ? 'Máximo' : 'Mínimo'} de ${name}`,
              text: fmtPoint(e.x, e.y),
              markers: [
                {
                  x: e.x,
                  y: e.y,
                  label: `${e.kind === 'max' ? 'Máx' : 'Mín'} ${fmtPoint(e.x, e.y)}`,
                  color: row.color,
                },
              ],
            }),
          )
          break
        }
        case 'yint': {
          const p = yIntercept(f)
          if (!p) throw new CalcError(`${name} no está definida en x = 0`)
          add({
            label: `Corte de ${name} con el eje Y`,
            text: fmtPoint(0, p.y),
            markers: [{ ...p, label: fmtPoint(0, p.y), color: row.color }],
          })
          break
        }
        case 'intersect': {
          const rowB = this.pick(this.selB)
          if (rowB === row) throw new CalcError('Elige dos funciones distintas')
          const pts = findIntersections(f, rowB.f!, xmin, xmax)
          if (!pts.length)
            throw new CalcError(`${name} y ${this.labelOf(rowB)} no se cortan en la ventana`)
          pts.forEach((p) =>
            add({
              label: `Intersección ${name} y ${this.labelOf(rowB)}`,
              text: fmtPoint(p.x, p.y),
              markers: [{ ...p, label: fmtPoint(p.x, p.y), color: '#24292f' }],
            }),
          )
          break
        }
        case 'deriv': {
          const x0 = state.calc.evaluateNumber(this.x0.value)
          const d = derivative(f, x0, 1)
          add({
            label: `Derivada de ${name} en x = ${fmt(x0)}`,
            text: `dy/dx = ${fmt(d)}`,
            markers: [{ x: x0, y: f(x0), label: `m = ${fmt(d, 6)}`, color: row.color }],
          })
          break
        }
        case 'tangent': {
          const x0 = state.calc.evaluateNumber(this.x0.value)
          const t = tangentAt(f, x0)
          add({
            label: `Tangente a ${name} en x = ${fmt(x0)}`,
            text: fmtLine(t.slope, t.intercept),
            markers: [{ x: x0, y: t.y0, label: fmtPoint(x0, t.y0), color: row.color }],
            lines: [{ slope: t.slope, intercept: t.intercept, color: '#57606a', dashed: false }],
          })
          add({
            label: `Normal a ${name} en x = ${fmt(x0)}`,
            text: t.normal ? fmtLine(t.normal.slope, t.normal.intercept) : `x = ${fmt(x0)}`,
            lines: [
              t.normal
                ? {
                    slope: t.normal.slope,
                    intercept: t.normal.intercept,
                    color: '#57606a',
                    dashed: true,
                  }
                : { slope: null, intercept: 0, x0, color: '#57606a', dashed: true },
            ],
          })
          break
        }
        case 'integral': {
          const a = state.calc.evaluateNumber(this.ia.value)
          const b = state.calc.evaluateNumber(this.ib.value)
          const v = integrate(f, a, b)
          add({
            label: `∫ de ${name} entre ${fmt(a)} y ${fmt(b)}`,
            text: `= ${fmt(v)}`,
            shade: { f, a: Math.min(a, b), b: Math.max(a, b), color: row.color },
          })
          break
        }
      }
      this.renderResults()
      this.refresh()
    } catch (err) {
      const msg =
        err instanceof CalcError || err instanceof NumericError
          ? err.message
          : 'No se pudo calcular'
      toast(msg, 'error')
    }
  }

  private renderResults(): void {
    this.resultList.replaceChildren(
      ...this.results.map((r) =>
        h(
          'li',
          {},
          h('span', { class: 'res-label' }, r.label),
          h('span', { class: 'res-value' }, r.text),
        ),
      ),
    )
  }

  private clearResults(): void {
    this.results = []
    this.renderResults()
    this.refresh()
  }

  // ---------------------------------------------------------------- tabla

  private tableData(): { rows: FnRow[]; data: ReturnType<typeof valueTable> } {
    const num = (inp: HTMLInputElement) => Number(inp.value.replace('−', '-'))
    const rows = this.active()
    if (!rows.length) throw new CalcError('No hay funciones visibles')
    const data = valueTable(
      rows.map((r) => r.f!),
      num(this.tableInputs.start),
      num(this.tableInputs.end),
      num(this.tableInputs.step),
    )
    return { rows, data }
  }

  private renderTable(): void {
    try {
      const { rows, data } = this.tableData()
      this.tableBody.replaceChildren(
        h(
          'table',
          { class: 'values' },
          h(
            'thead',
            {},
            h(
              'tr',
              {},
              h('th', {}, 'x'),
              ...rows.map((r) => h('th', { style: `color:${r.color}` }, this.labelOf(r))),
            ),
          ),
          h(
            'tbody',
            {},
            ...data.map((d) =>
              h(
                'tr',
                {},
                h('td', {}, fmt(d.x)),
                ...d.y.map((y) => h('td', {}, Number.isFinite(y) ? fmt(y) : 'ERROR')),
              ),
            ),
          ),
        ),
      )
    } catch (err) {
      this.tableBody.replaceChildren(
        h('p', { class: 'calc-error' }, err instanceof Error ? err.message : 'Error'),
      )
    }
  }

  private copyTable(): void {
    try {
      const { rows, data } = this.tableData()
      const header = ['x', ...rows.map((r) => this.labelOf(r))]
      const text = [
        header.join('\t'),
        ...data.map((d) =>
          [d.x, ...d.y].map((v) => (Number.isFinite(v) ? String(v) : '')).join('\t'),
        ),
      ].join('\n')
      const html = `<table border="1" cellspacing="0" cellpadding="4"><tr>${header.map((c) => `<th>${c}</th>`).join('')}</tr>${data
        .map(
          (d) =>
            `<tr>${[d.x, ...d.y].map((v) => `<td>${Number.isFinite(v) ? fmt(v) : 'ERROR'}</td>`).join('')}</tr>`,
        )
        .join('')}</table>`
      void window.calc
        .copyRich(html, text)
        .then(() => toast('Tabla copiada: pégala en Word o Excel'))
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error')
    }
  }

  private tableToNotebook(): void {
    try {
      const { rows, data } = this.tableData()
      const block: TableBlock = {
        id: newId(),
        type: 'table',
        title: `Tabla de valores (${rows.map((r) => this.labelOf(r)).join(', ')})`,
        columns: [
          { header: 'x', expr: null },
          ...rows.map((r) => ({
            header: `${this.labelOf(r)} = ${prettyExpr(r.expr)}`,
            expr: r.expr,
          })),
        ],
        rows: data.map((d) => [d.x, ...d.y]),
        angle: state.angle,
      }
      state.addBlock(block)
      toast('Tabla añadida al cuaderno')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error')
    }
  }

  // ---------------------------------------------------------------- exportación

  private exportSvg(): string {
    return renderSvg(this.scene(), EXPORT_W, EXPORT_H, { legend: true })
  }

  private async graphToNotebook(): Promise<void> {
    const rows = this.active()
    if (!rows.length) {
      toast('No hay funciones para graficar', 'error')
      return
    }
    const svg = this.exportSvg()
    const png = await svgToPng(svg, EXPORT_W, EXPORT_H, 2.5)
    const block: GraphBlock = {
      id: newId(),
      type: 'graph',
      title: `Gráfica de ${rows.map((r) => this.labelOf(r)).join(', ')}`,
      functions: rows.map((r) => ({
        latex: r.field.value,
        expr: r.expr,
        color: r.color,
        label: this.labelOf(r),
      })),
      window: { ...this.win },
      svg,
      png,
      width: EXPORT_W,
      height: EXPORT_H,
      results: this.results.map((r) => ({ label: r.label, text: r.text })),
      angle: state.angle,
    }
    state.addBlock(block)
    toast('Gráfica añadida al cuaderno')
  }

  private async copyImage(): Promise<void> {
    const png = await svgToPng(this.exportSvg(), EXPORT_W, EXPORT_H, 2.5)
    await window.calc.copyImage(png)
    toast('Imagen copiada: pégala en Word, Excel o PowerPoint')
  }

  private async saveImage(kind: 'png' | 'svg'): Promise<void> {
    const svg = this.exportSvg()
    const data = kind === 'svg' ? svg : await svgToPng(svg, EXPORT_W, EXPORT_H, 3)
    const path = await window.calc.saveImage(kind, data, 'grafica')
    if (path) toast(`Guardado: ${path}`)
  }
}
