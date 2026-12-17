/**
 * Aplicación «Gráficas»: lista de funciones, ventana, herramientas de análisis y tabla de valores.
 */
import { MathfieldElement } from 'mathlive'
import {
  absoluteExtrema,
  CalcError,
  findExtrema,
  limitAt,
  sampleParametric,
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
import { confirmLoss, h, svgToPng, tex, toast } from '../dom'
import { errorText } from '../error-text'
import { casesButton, helpButton, openGuide } from '../guide-ui'
import { setupMathfield } from '../keypad'
import {
  InteractivePlot,
  renderSvg,
  type LineItem,
  type Marker,
  type Scene,
  type Shade,
} from '../plot/plotter'
import { fmt, fmtExact, fmtLine, fmtPoint, prettyExpr } from '../pretty'
import { state } from '../state'

const COLORS = ['#0969da', '#cf222e', '#1a7f37', '#bc4c00', '#8250df', '#0a7d8c']
const MAX_FUNCTIONS = 6
const EXPORT_W = 960
const EXPORT_H = 600

type FnKind = 'y' | 'param' | 'polar'

interface FnRow {
  id: string
  kind: FnKind
  color: string
  enabled: boolean
  /** y = f(x)  ·  x(t)  ·  r(θ) */
  field: MathfieldElement
  /** y(t) en las paramétricas. */
  field2: MathfieldElement
  /** Rango del parámetro t o θ. */
  tmin: HTMLInputElement
  tmax: HTMLInputElement
  error: HTMLElement
  f: RealFn | null
  /** y(t) compilada (paramétricas). */
  g: RealFn | null
  expr: string
  expr2: string
}

interface Param {
  value: number
  min: number
  max: number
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
  /** Funciones del último ejemplo: si no han cambiado, se reemplazan sin preguntar. */
  private exampleKey = ''
  private readonly params = new Map<string, Param>()
  private readonly paramBox: HTMLElement

  constructor() {
    this.plot = new InteractivePlot(this.scene(), (w) => {
      this.win = w
      this.syncWindowInputs()
    })

    this.paramBox = h('div', { class: 'param-box' })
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
      h(
        'div',
        { class: 'add-row' },
        h('button', { class: 'btn ghost', onclick: () => this.addRow('', 'y') }, '+ y = f(x)'),
        h(
          'button',
          { class: 'btn ghost', onclick: () => this.addRow('', 'param') },
          '+ Paramétrica',
        ),
        h('button', { class: 'btn ghost', onclick: () => this.addRow('', 'polar') }, '+ Polar'),
      ),

      this.paramBox,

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
        h(
          'button',
          { class: 'btn', title: 'Misma escala en ambos ejes', onclick: () => this.equalScale() },
          '1:1',
        ),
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
        h('button', { class: 'btn', onclick: () => this.run('limit') }, 'Límite'),
      ),
      h(
        'div',
        { class: 'tool-row' },
        h('span', { class: 'lbl' }, '∫ de'),
        this.ia,
        h('span', { class: 'lbl' }, 'a'),
        this.ib,
        h('button', { class: 'btn', onclick: () => this.run('integral') }, '∫ dx'),
        h(
          'button',
          {
            class: 'btn',
            onclick: () => this.run('absext'),
            title: 'Máximo y mínimo absolutos en [a, b]',
          },
          'Abs.',
        ),
      ),
      this.resultList,
      h(
        'button',
        { class: 'btn ghost', onclick: () => this.askClearResults() },
        'Borrar resultados',
      ),
    )

    const toolbar = h(
      'div',
      { class: 'graph-toolbar' },
      h('button', { class: 'btn', onclick: () => this.toggleTable() }, 'Tabla'),
      h(
        'button',
        {
          class: 'btn',
          title: 'Gráficas en tres dimensiones: z = f(x, y), esferas, planos…',
          onclick: () => state.openSpace3D?.(),
        },
        '3D',
      ),
      h('span', { class: 'spacer' }),
      h(
        'button',
        { class: 'btn', 'data-tour': 'graph-save', onclick: () => void this.copyImage() },
        'Copiar imagen',
      ),
      h('button', { class: 'btn', onclick: () => void this.saveImage('png') }, 'PNG'),
      h('button', { class: 'btn', onclick: () => void this.saveImage('svg') }, 'SVG'),
      h(
        'button',
        {
          class: 'btn primary',
          'data-tour': 'graph-save',
          onclick: () => void this.graphToNotebook(),
        },
        '+ Cuaderno',
      ),
      h(
        'span',
        { class: 'help-group' },
        casesButton('graph', (c) => this.loadExample(c.functions, () => this.run(c.run), c.window)),
        helpButton('graph', () => this.help()),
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
    this.exampleKey = this.rowsKey()
    this.syncWindowInputs()
    state.on('angle', () => this.recompileAll())
    state.on('format', () => {
      if (!this.tablePanel.classList.contains('hidden')) this.renderTable()
    })
  }

  // ---------------------------------------------------------------- funciones

  private rowsKey(): string {
    return JSON.stringify(this.rows.map((r) => [r.kind, r.field.value, r.field2.value]))
  }

  private help(): void {
    openGuide('graph', [
      {
        title: 'Dónde se cortan dos funciones',
        hint: 'Una parábola y una recta, con sus intersecciones marcadas.',
        run: () => this.loadExample(['x^{2}-4', 'x+2'], () => this.run('intersect')),
      },
      {
        title: 'Cómo cambia una parábola: a·x² + b·x + c',
        hint: 'Mueve los deslizadores a, b y c, y mira qué hace cada uno.',
        run: () => this.loadExample(['a x^{2}+b x+c']),
      },
      {
        title: 'Área bajo la curva y = x² de 0 a 3',
        hint: 'La integral sombrea el área. Cambia los límites y pulsa ∫ dx.',
        run: () =>
          this.loadExample(['x^{2}'], () => {
            this.ia.value = '0'
            this.ib.value = '3'
            this.run('integral')
          }),
      },
    ])
  }

  private loadExample(
    functions: string[],
    then?: () => void,
    window: PlotWindow = { xmin: -10, xmax: 10, ymin: -10, ymax: 10 },
  ): boolean {
    if (
      this.rows.some((r) => r.field.value.trim()) &&
      this.rowsKey() !== this.exampleKey &&
      !confirmLoss('¿Reemplazar tus funciones con las del ejemplo?', 'lo que tienes en Gráficas')
    )
      return false
    this.rows = []
    this.results = []
    for (const f of functions) this.addRow(f)
    this.exampleKey = this.rowsKey()
    this.setWindow({ ...window })
    this.renderResults()
    then?.()
    return true
  }

  private addRow(latex: string, kind: FnKind = 'y'): void {
    if (this.rows.length >= MAX_FUNCTIONS) {
      toast(`Máximo ${MAX_FUNCTIONS} funciones`, 'error')
      return
    }
    const used = new Set(this.rows.map((r) => r.color))
    const color = COLORS.find((c) => !used.has(c)) ?? COLORS[0]!
    const mk = (value: string, label: string) => {
      const mf = new MathfieldElement()
      mf.className = 'fn-field'
      mf.setAttribute('aria-label', label)
      setupMathfield(mf)
      mf.value = value
      return mf
    }
    const deg = state.angle === 'deg'
    const defaults: Record<FnKind, [string, string, string, string]> = {
      y: [latex, '', '0', '1'],
      param: [
        latex || '3\\cos\\left(t\\right)',
        '2\\sin\\left(t\\right)',
        '0',
        deg ? '360' : '2\\pi',
      ],
      polar: [latex || '2\\cos\\left(3\\theta\\right)', '', '0', deg ? '360' : '2\\pi'],
    }
    const [v1, v2, t0, t1] = defaults[kind]
    const rangeInput = (v: string, label: string) =>
      h('input', {
        class: 'num tiny',
        type: 'text',
        value: v.replace(/\\pi/, 'pi'),
        'aria-label': label,
      })
    const row: FnRow = {
      id: newId(),
      kind,
      color,
      enabled: true,
      field: mk(v1, kind === 'y' ? 'y' : kind === 'param' ? 'x(t)' : 'r(θ)'),
      field2: mk(v2, 'y(t)'),
      tmin: rangeInput(t0, 'mínimo'),
      tmax: rangeInput(t1, 'máximo'),
      error: h('div', { class: 'fn-error' }),
      f: null,
      g: null,
      expr: '',
      expr2: '',
    }
    const schedule = () => {
      clearTimeout(this.timer)
      this.timer = window.setTimeout(() => this.recompileAll(), 150)
    }
    row.field.addEventListener('input', schedule)
    row.field2.addEventListener('input', schedule)
    row.tmin.addEventListener('change', () => this.refresh())
    row.tmax.addEventListener('change', () => this.refresh())
    this.rows.push(row)
    this.renderRows()
    this.recompileAll()
  }

  /** Valores actuales de los parámetros (deslizadores). */
  private paramValues(): Record<string, number> {
    return Object.fromEntries([...this.params].map(([k, p]) => [k, p.value]))
  }

  /** Variable independiente de cada tipo de fila. */
  private varOf(kind: FnKind): string {
    return kind === 'y' ? 'x' : kind === 'param' ? 't' : 'theta'
  }

  /** Detecta parámetros (letras sin valor) y crea sus deslizadores. */
  private syncParams(): void {
    const needed = new Set<string>()
    for (const r of this.rows) {
      for (const field of r.kind === 'param' ? [r.field, r.field2] : [r.field]) {
        const latex = field.value.replace(/^\s*[yYr]\s*=/, '').trim()
        if (!latex) continue
        let expr: string
        try {
          expr = state.calc.translate(latex)
        } catch {
          continue
        }
        for (const sym of state.calc.symbols(expr)) {
          if (sym !== this.varOf(r.kind) && !state.calc.vars.has(sym)) needed.add(sym)
        }
      }
    }
    for (const k of [...this.params.keys()]) if (!needed.has(k)) this.params.delete(k)
    for (const k of needed)
      if (!this.params.has(k)) this.params.set(k, { value: 1, min: -10, max: 10 })
    this.renderParams()
  }

  private renderParams(): void {
    if (!this.params.size) {
      this.paramBox.replaceChildren()
      return
    }
    this.paramBox.replaceChildren(
      h('h3', {}, 'Parámetros'),
      ...[...this.params].map(([name, p]) => {
        const valueEl = h('span', { class: 'param-value' }, fmtExact(p.value, 4))
        const slider = h('input', {
          type: 'range',
          min: String(p.min),
          max: String(p.max),
          step: String((p.max - p.min) / 200),
          value: String(p.value),
          'aria-label': `Parámetro ${name}`,
          oninput: (e: Event) => {
            p.value = Number((e.target as HTMLInputElement).value)
            valueEl.textContent = fmtExact(p.value, 4)
            this.results = []
            this.renderResults()
            this.compileRows()
            this.refresh()
          },
        })
        const lim = (key: 'min' | 'max') =>
          h('input', {
            class: 'num tiny',
            type: 'text',
            value: String(p[key]),
            'aria-label': `${key} de ${name}`,
            onchange: (e: Event) => {
              const v = Number((e.target as HTMLInputElement).value)
              if (Number.isFinite(v)) p[key] = v
              if (p.min >= p.max) p.max = p.min + 1
              p.value = Math.min(p.max, Math.max(p.min, p.value))
              this.renderParams()
              this.compileRows()
              this.refresh()
            },
          })
        return h(
          'div',
          { class: 'param-row' },
          h('span', { class: 'param-name', html: tex(name.replace(/_(\w+)/, '_{$1}')) }),
          h('span', {}, '='),
          valueEl,
          slider,
          h(
            'div',
            { class: 'param-lims' },
            lim('min'),
            h('span', { class: 'muted' }, 'a'),
            lim('max'),
          ),
        )
      }),
    )
  }

  private compile(row: FnRow): void {
    row.error.textContent = ''
    row.f = null
    row.g = null
    row.expr = ''
    row.expr2 = ''
    const latex = row.field.value.replace(/^\s*[yYr]\s*=/, '').trim()
    if (!latex) return
    const v = this.varOf(row.kind)
    const values = this.paramValues()
    try {
      row.expr = state.calc.translate(latex)
      if (row.expr.includes('=')) throw new CalcError('Escribe solo la expresión (sin «=»)')
      row.f = state.calc.compileExpression(row.expr, v, values)
      if (row.kind === 'param') {
        const latex2 = row.field2.value.trim()
        if (!latex2) throw new CalcError('Falta y(t)')
        row.expr2 = state.calc.translate(latex2)
        row.g = state.calc.compileExpression(row.expr2, 't', values)
      }
    } catch (err) {
      row.f = null
      row.g = null
      row.error.textContent = errorText(
        err instanceof CalcError ? err.message : 'Expresión no válida',
      )
    }
  }

  private compileRows(): void {
    this.rows.forEach((r) => this.compile(r))
  }

  private recompileAll(): void {
    this.syncParams()
    this.compileRows()
    this.refresh()
  }

  private labelOf(row: FnRow): string {
    return `${row.kind === 'y' ? 'y' : row.kind === 'param' ? 'C' : 'r'}${this.rows.indexOf(row) + 1}`
  }

  /** Texto legible de la fila (leyenda, cuaderno). */
  private describe(row: FnRow): string {
    if (row.kind === 'y') return `${this.labelOf(row)} = ${prettyExpr(row.expr)}`
    if (row.kind === 'param')
      return `${this.labelOf(row)}: x = ${prettyExpr(row.expr)}, y = ${prettyExpr(row.expr2)}`
    return `${this.labelOf(row)} = ${prettyExpr(row.expr)}`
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
        const del = h(
          'button',
          {
            class: 'icon-btn',
            title: 'Eliminar',
            onclick: () => {
              this.rows = this.rows.filter((r) => r !== row)
              this.renderRows()
              this.recompileAll()
            },
          },
          '✕',
        )
        const n = this.rows.indexOf(row) + 1
        if (row.kind === 'y') {
          return h(
            'div',
            { class: 'fn-row' },
            toggle,
            h('span', { class: 'fn-label' }, `y${n} =`),
            row.field,
            del,
            row.error,
          )
        }
        const v = row.kind === 'param' ? 't' : 'θ'
        return h(
          'div',
          { class: 'fn-row fn-multi' },
          toggle,
          h('span', { class: 'fn-label' }, row.kind === 'param' ? `x${n}(t) =` : `r${n}(θ) =`),
          row.field,
          del,
          row.kind === 'param' ? h('span') : null,
          row.kind === 'param' ? h('span', { class: 'fn-label' }, `y${n}(t) =`) : null,
          row.kind === 'param' ? row.field2 : null,
          row.kind === 'param' ? h('span') : null,
          h('span'),
          h('div', { class: 'fn-range' }, `${v} de `, row.tmin, ' a ', row.tmax),
          row.error,
        )
      }),
    )
    const yRows = this.rows.map((r, i) => [r, i] as const).filter(([r]) => r.kind === 'y')
    const opts = () => yRows.map(([r, i]) => h('option', { value: String(i) }, this.labelOf(r)))
    const a = this.selA.value
    const b = this.selB.value
    this.selA.replaceChildren(...opts())
    this.selB.replaceChildren(...opts())
    const valid = new Set(yRows.map(([, i]) => String(i)))
    const first = yRows[0]?.[1]
    const second = yRows[1]?.[1]
    this.selA.value = valid.has(a) ? a : String(first ?? '')
    // La segunda función debe ser distinta de la primera siempre que haya al menos dos.
    let bv = valid.has(b) ? b : String(second ?? first ?? '')
    if (yRows.length > 1 && bv === this.selA.value)
      bv = String(this.selA.value === String(first) ? second : first)
    this.selB.value = bv
  }

  // ---------------------------------------------------------------- ventana

  private syncWindowInputs(): void {
    for (const k of Object.keys(this.winInputs) as (keyof PlotWindow)[]) {
      this.winInputs[k].value = fmtExact(this.win[k], 6).replace('−', '-')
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

  /** Ajusta el rango de y para que una unidad mida lo mismo en x que en y. */
  private equalScale(): void {
    const { width, height } = this.plot.size
    const cy = (this.win.ymin + this.win.ymax) / 2
    const half = ((this.win.xmax - this.win.xmin) * height) / width / 2
    this.setWindow({ ...this.win, ymin: cy - half, ymax: cy + half })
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

  /** Funciones y = f(x) visibles (las que admiten análisis y tabla). */
  private active(): FnRow[] {
    return this.rows.filter((r) => r.enabled && r.f && r.kind === 'y')
  }

  /** Rango del parámetro t/θ de una fila. */
  private tRange(row: FnRow): [number, number] {
    const val = (inp: HTMLInputElement) => {
      try {
        return state.calc.evaluateNumber(inp.value)
      } catch {
        return NaN
      }
    }
    return [val(row.tmin), val(row.tmax)]
  }

  private scene(): Scene {
    const rows = this.rows ?? []
    const deg = state.angle === 'deg'
    const curves = rows
      .filter((r) => r.enabled && r.f && r.kind !== 'y')
      .flatMap((r) => {
        const [t0, t1] = this.tRange(r)
        if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0) return []
        const f = r.f!
        let x: RealFn
        let y: RealFn
        if (r.kind === 'param') {
          x = f
          y = r.g!
        } else {
          const rad = (t: number) => (deg ? (t * Math.PI) / 180 : t)
          x = (t) => f(t) * Math.cos(rad(t))
          y = (t) => f(t) * Math.sin(rad(t))
        }
        return [
          {
            segments: sampleParametric(x, y, t0, t1, this.win, 2000),
            color: r.color,
            label: this.describe(r),
          },
        ]
      })
    return {
      window: this.win,
      functions: rows
        .filter((r) => r.enabled && r.f && r.kind === 'y')
        .map((r) => ({ f: r.f!, color: r.color, label: this.describe(r) })),
      curves,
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
    if (!row) throw new CalcError('Elige una función y = f(x)')
    if (row.kind !== 'y')
      throw new CalcError('El análisis solo está disponible para funciones y = f(x)')
    if (!row.f) throw new CalcError(`${this.labelOf(row)} no tiene una expresión válida`)
    return row
  }

  private run(
    tool:
      | 'roots'
      | 'extrema'
      | 'yint'
      | 'intersect'
      | 'deriv'
      | 'tangent'
      | 'integral'
      | 'limit'
      | 'absext',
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
            label: `Derivada de ${name} en x = ${fmtExact(x0)}`,
            text: `dy/dx = ${fmt(d)}`,
            markers: [{ x: x0, y: f(x0), label: `m = ${fmt(d, 6)}`, color: row.color }],
          })
          break
        }
        case 'tangent': {
          const x0 = state.calc.evaluateNumber(this.x0.value)
          const t = tangentAt(f, x0)
          add({
            label: `Tangente a ${name} en x = ${fmtExact(x0)}`,
            text: fmtLine(t.slope, t.intercept),
            markers: [{ x: x0, y: t.y0, label: fmtPoint(x0, t.y0), color: row.color }],
            lines: [{ slope: t.slope, intercept: t.intercept, color: '#57606a', dashed: false }],
          })
          add({
            label: `Normal a ${name} en x = ${fmtExact(x0)}`,
            text: t.normal ? fmtLine(t.normal.slope, t.normal.intercept) : `x = ${fmtExact(x0)}`,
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
        case 'limit': {
          const a = state.calc.evaluateNumber(this.x0.value)
          const L = limitAt(f, a)
          const text =
            L.status === 'exists'
              ? `= ${fmt(L.value)}`
              : L.status === 'infinite'
                ? 'diverge (tiende a ±∞)'
                : L.status === 'different'
                  ? `no existe: por la izquierda ${fmt(L.left)}, por la derecha ${fmt(L.right)}`
                  : 'no se pudo estimar'
          add({
            label: `lím ${name} cuando x → ${fmtExact(a)} (tabla de valores)`,
            text,
            markers:
              L.status === 'exists'
                ? [{ x: a, y: L.value, label: `L = ${fmt(L.value, 6)}`, color: row.color }]
                : [],
          })
          break
        }
        case 'absext': {
          const a = state.calc.evaluateNumber(this.ia.value)
          const b = state.calc.evaluateNumber(this.ib.value)
          if (!(b > a)) throw new CalcError('El intervalo debe cumplir a < b')
          const r = absoluteExtrema(f, a, b)
          if (!r.max || !r.min)
            throw new CalcError(`${name} no está definida en [${fmtExact(a)}, ${fmtExact(b)}]`)
          add({
            label: `Máximo absoluto de ${name} en [${fmtExact(a)}, ${fmtExact(b)}]`,
            text: fmtPoint(r.max.x, r.max.y),
            markers: [
              { ...r.max, label: `Máx abs ${fmtPoint(r.max.x, r.max.y)}`, color: row.color },
            ],
          })
          add({
            label: `Mínimo absoluto de ${name} en [${fmtExact(a)}, ${fmtExact(b)}]`,
            text: fmtPoint(r.min.x, r.min.y),
            markers: [
              { ...r.min, label: `Mín abs ${fmtPoint(r.min.x, r.min.y)}`, color: row.color },
            ],
          })
          break
        }
        case 'integral': {
          const a = state.calc.evaluateNumber(this.ia.value)
          const b = state.calc.evaluateNumber(this.ib.value)
          const v = integrate(f, a, b)
          add({
            label: `∫ de ${name} entre ${fmtExact(a)} y ${fmtExact(b)}`,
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

  private askClearResults(): void {
    if (
      this.results.length &&
      !confirmLoss('¿Borrar los resultados?', 'la lista de resultados y sus marcas en la gráfica')
    )
      return
    this.clearResults()
  }

  private toggleTable(): void {
    const hidden = this.tablePanel.classList.toggle('hidden')
    // En ventanas pequeñas la tabla queda más abajo: se lleva a la vista al abrirla.
    if (!hidden) this.tablePanel.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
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
                h('td', {}, fmtExact(d.x)),
                ...d.y.map((y) => h('td', {}, Number.isFinite(y) ? fmt(y) : 'ERROR')),
              ),
            ),
          ),
        ),
      )
    } catch (err) {
      this.tableBody.replaceChildren(
        h('p', { class: 'calc-error' }, errorText(err instanceof Error ? err.message : '')),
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
    const visible = this.rows.filter((r) => r.enabled && r.f)
    if (!visible.length) {
      toast('No hay funciones para graficar', 'error')
      return
    }
    const yRows = visible.filter((r) => r.kind === 'y')
    const curveRows = visible.filter((r) => r.kind !== 'y')
    const params = this.paramValues()
    const svg = this.exportSvg()
    const png = await svgToPng(svg, EXPORT_W, EXPORT_H, 2.5)
    const extra: ResultLine[] = [
      ...curveRows.map((r) => {
        const [t0, t1] = this.tRange(r)
        const v = r.kind === 'param' ? 't' : 'θ'
        return {
          label: r.kind === 'param' ? 'Curva paramétrica' : 'Curva polar',
          text: `${this.describe(r)}, ${v} ∈ [${fmtExact(t0)}, ${fmtExact(t1)}]`,
        }
      }),
      ...(Object.keys(params).length
        ? [
            {
              label: 'Parámetros',
              text: Object.entries(params)
                .map(([k, v]) => `${k} = ${fmtExact(v)}`)
                .join(', '),
            },
          ]
        : []),
    ]
    const block: GraphBlock = {
      id: newId(),
      type: 'graph',
      title: `Gráfica de ${visible.map((r) => this.labelOf(r)).join(', ')}`,
      functions: yRows.map((r) => ({
        latex: r.field.value.replace(/^\s*[yY]\s*=/, ''),
        expr: r.expr,
        color: r.color,
        label: this.labelOf(r),
      })),
      window: { ...this.win },
      svg,
      png,
      width: EXPORT_W,
      height: EXPORT_H,
      results: [...extra, ...this.results.map((r) => ({ label: r.label, text: r.text }))],
      params,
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
