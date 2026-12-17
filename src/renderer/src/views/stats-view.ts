/**
 * Aplicación «Estadística»: datos (lista X, Y y frecuencias; importar CSV/Excel), descriptiva,
 * regresión, gráficos, distribuciones, inferencia y simulación (spec §17, §18, §23).
 */
import { formatNumber, stats } from '@engine/index'
import {
  newId,
  type GraphBlock,
  type MathLine,
  type SolutionBlock,
  type TableBlock,
} from '../../../notebook/model'
import { confirmLoss, h, svgToPng, tex, toast } from '../dom'
import { errorText } from '../error-text'
import { casesButton, helpButton, openGuide, tourViews } from '../guide-ui'
import type { StatsLoad } from '../cases'
import { InteractivePlot, renderSvg, type Scene } from '../plot/plotter'
import { fmt, fmtExact } from '../pretty'
import { state } from '../state'

type Section = 'desc' | 'reg' | 'charts' | 'dist' | 'inf' | 'sim'

const SECTIONS: Array<[Section, string]> = [
  ['desc', 'Descriptiva'],
  ['reg', 'Regresión'],
  ['charts', 'Gráficos'],
  ['dist', 'Distribuciones'],
  ['inf', 'Inferencia'],
  ['sim', 'Simulación'],
]

const BLUE = '#0969da'
const RED = '#cf222e'

/** Número de un texto: admite coma decimal («2,5») si no hay punto. */
export function parseLoose(s: string): number {
  const t = s.trim().replace(/\s/g, '')
  if (!t) return NaN
  const norm = !t.includes('.') && /^-?\d+,\d+$/.test(t) ? t.replace(',', '.') : t
  const v = Number(norm)
  return Number.isFinite(v) ? v : NaN
}

function parseList(text: string): number[] {
  return text
    .split(/[\n;]+|(?<=\d)\s+(?=-?\d)/)
    .map((v) => v.trim())
    .filter((v) => v !== '')
    .map(parseLoose)
}

const N = (v: number, d = 10) => formatNumber(v, d)

/** Ventana que encierra unos valores con margen. */
function fitRange(values: number[], pad = 0.08): [number, number] {
  const fin = values.filter(Number.isFinite)
  let lo = Math.min(...fin)
  let hi = Math.max(...fin)
  if (!fin.length) return [-1, 1]
  if (hi - lo < 1e-12) {
    lo -= 1
    hi += 1
  }
  const p = (hi - lo) * pad
  return [lo - p, hi + p]
}

export class StatsView {
  readonly el: HTMLElement
  private section: Section = 'desc'
  private readonly nav: HTMLElement
  private readonly body: HTMLElement
  private readonly out: HTMLElement
  private readonly panels: Record<Section, HTMLElement>
  private readonly xs: HTMLTextAreaElement
  private readonly ys: HTMLTextAreaElement
  private readonly fs: HTMLTextAreaElement
  private readonly countEl: HTMLElement
  private readonly plot: InteractivePlot
  private scene: Scene = {
    window: { xmin: -1, xmax: 1, ymin: -1, ymax: 1 },
    functions: [],
    markers: [],
    lines: [],
    shade: null,
  }
  private plotTitle = ''
  private last: SolutionBlock | null = null
  private lastTable: TableBlock | null = null
  /** Datos del último ejemplo: si no han cambiado, se reemplazan sin preguntar. */
  private exampleData = ''
  /** Ejemplos de la ayuda (los definen los paneles). */
  private oneVarExample = () => {}
  private regExample: (predict: string) => void = () => {}
  private normalExample: (c: { mean: string; sd: string; from?: string; to: string }) => void =
    () => {}

  constructor() {
    const ta = (label: string, value: string) => {
      const t = h('textarea', {
        class: 'data-col',
        spellcheck: 'false',
        'aria-label': label,
        rows: 16,
      })
      t.value = value
      t.addEventListener('input', () => this.updateCount())
      t.addEventListener('paste', (e) => this.onPaste(e as ClipboardEvent, t))
      return t
    }
    // Ejemplo: tiempos de reacción (s) frente a horas de sueño.
    this.xs = ta('Lista X', ['4', '5', '5', '6', '6', '6', '7', '7', '8', '8', '9'].join('\n'))
    this.ys = ta(
      'Lista Y',
      ['0.62', '0.55', '0.57', '0.49', '0.50', '0.47', '0.42', '0.44', '0.38', '0.39', '0.33'].join(
        '\n',
      ),
    )
    this.fs = ta('Frecuencias', '')
    this.countEl = h('div', { class: 'muted data-count' })

    const dataPanel = h(
      'aside',
      { class: 'data-panel' },
      h('h3', {}, 'Datos'),
      h(
        'div',
        { class: 'data-cols' },
        h('label', {}, h('span', {}, 'X'), this.xs),
        h('label', {}, h('span', {}, 'Y'), this.ys),
        h('label', {}, h('span', {}, 'Frec.'), this.fs),
      ),
      this.countEl,
      h(
        'p',
        { class: 'muted small' },
        'Un valor por línea. Puedes pegar columnas desde Excel: se reparten en X, Y y Frec.',
      ),
      h(
        'div',
        { class: 'row-buttons' },
        h('button', { class: 'btn', onclick: () => void this.importData() }, 'Importar CSV/Excel…'),
        h(
          'button',
          {
            class: 'btn',
            onclick: () => {
              if (
                (this.xs.value + this.ys.value + this.fs.value).trim() &&
                !confirmLoss('¿Vaciar los datos?', 'lo que tienes en las columnas X, Y y Frec')
              )
                return
              this.xs.value = ''
              this.ys.value = ''
              this.fs.value = ''
              this.updateCount()
            },
          },
          'Vaciar',
        ),
        h('button', { class: 'btn', onclick: () => this.dataToNotebook() }, '+ Datos al cuaderno'),
      ),
    )

    this.nav = h('nav', { class: 'alg-nav', role: 'tablist' })
    this.body = h('div', { class: 'stats-controls' })
    this.out = h('div', { class: 'alg-out' })
    this.plot = new InteractivePlot(this.scene, (w) => {
      this.scene = { ...this.scene, window: w }
    })
    this.panels = {
      desc: this.descPanel(),
      reg: this.regPanel(),
      charts: this.chartsPanel(),
      dist: this.distPanel(),
      inf: this.infPanel(),
      sim: this.simPanel(),
    }
    const plotBar = h(
      'div',
      { class: 'graph-toolbar' },
      h('span', { class: 'spacer' }),
      h(
        'button',
        { class: 'btn', 'data-tour': 'stats-plot', onclick: () => void this.copyImage() },
        'Copiar imagen',
      ),
      h(
        'button',
        {
          class: 'btn primary',
          'data-tour': 'stats-plot',
          onclick: () => void this.graphToNotebook(),
        },
        '+ Gráfica al cuaderno',
      ),
    )
    this.el = h(
      'section',
      { class: 'view stats-view' },
      dataPanel,
      h(
        'div',
        { class: 'stats-main' },
        this.nav,
        h(
          'div',
          { class: 'stats-scroll' },
          this.body,
          h(
            'div',
            { class: 'stats-split' },
            this.out,
            h('div', { class: 'stats-plot' }, plotBar, this.plot.el),
          ),
        ),
      ),
    )
    this.updateCount()
    this.exampleData = this.dataKey()
    this.show('desc')
    tourViews.stats = (view) => this.show(view as Section)
  }

  private dataKey(): string {
    return JSON.stringify([this.xs.value, this.ys.value, this.fs.value])
  }

  /** Si hay datos propios, avisa de que se borrarán. */
  private confirmReplace(question: string): boolean {
    const own =
      (this.xs.value + this.ys.value + this.fs.value).trim() !== '' &&
      this.dataKey() !== this.exampleData
    return !own || confirmLoss(question, 'lo que tienes en las columnas X, Y y Frec')
  }

  /** Pone los datos de un ejemplo; pregunta si hay datos propios. */
  private useData(x: string[], y: string[] = []): boolean {
    if (!this.confirmReplace('¿Reemplazar tus datos con los del ejemplo?')) return false
    this.xs.value = x.join('\n')
    this.ys.value = y.join('\n')
    this.fs.value = ''
    this.exampleData = this.dataKey()
    this.updateCount()
    return true
  }

  private loadCase(c: StatsLoad): boolean {
    if (c.kind === 'normal') {
      this.show('dist')
      this.normalExample({ mean: c.mean, sd: c.sd, to: c.below })
      return true
    }
    if (!this.useData(c.x, c.kind === 'regression' ? c.y : [])) return false
    if (c.kind === 'regression') {
      this.show('reg')
      this.regExample(c.predict)
    } else {
      this.show('desc')
      this.oneVarExample()
    }
    return true
  }

  private help(): void {
    openGuide('stats', [
      {
        title: 'Promedio y desviación de un grupo',
        hint: 'Las calificaciones de 12 estudiantes: media, mediana, moda y más.',
        run: () => {
          if (!this.useData(['8', '7', '9', '6', '8', '10', '7', '8', '5', '9', '8', '7']))
            return false
          this.show('desc')
          this.oneVarExample()
          return true
        },
      },
      {
        title: 'Predecir con una regresión',
        hint: 'Horas de estudio (X) y calificación (Y): ¿cuánto sacaría con 9 horas?',
        run: () => {
          if (
            !this.useData(
              ['1', '2', '3', '4', '5', '6', '7', '8'],
              ['5.1', '5.6', '6.4', '6.9', '7.3', '8.2', '8.6', '9.1'],
            )
          )
            return false
          this.show('reg')
          this.regExample('9')
          return true
        },
      },
      {
        title: 'Probabilidad con la normal',
        hint: 'Estaturas con media 170 cm y desviación 10: ¿cuántas hay entre 160 y 180?',
        run: () => {
          this.show('dist')
          this.normalExample({ mean: '170', sd: '10', from: '160', to: '180' })
          return true
        },
      },
    ])
  }

  show(s: Section): void {
    this.section = s
    this.nav.replaceChildren(
      ...SECTIONS.map(([id, label]) =>
        h(
          'button',
          {
            class: `alg-tab ${id === s ? 'active' : ''}`,
            role: 'tab',
            onclick: () => this.show(id),
          },
          label,
        ),
      ),
      h('span', { class: 'spacer' }),
      h(
        'span',
        { class: 'help-group' },
        casesButton('stats', (c) => this.loadCase(c)),
        helpButton('stats', () => this.help()),
      ),
    )
    this.body.replaceChildren(this.panels[s])
    this.out.replaceChildren()
  }

  // ---------------------------------------------------------------- datos

  private updateCount(): void {
    const x = parseList(this.xs.value)
    const y = parseList(this.ys.value)
    const bad = [...x, ...y].filter((v) => Number.isNaN(v)).length
    this.countEl.textContent = `X: ${x.length} datos · Y: ${y.length} datos${bad ? ` · ${bad} valores no numéricos` : ''}`
    this.countEl.classList.toggle('warn', bad > 0)
  }

  private onPaste(e: ClipboardEvent, target: HTMLTextAreaElement): void {
    const text = e.clipboardData?.getData('text/plain') ?? ''
    if (!text.includes('\t')) return
    // Varias columnas pegadas desde Excel: repartirlas a partir de la columna destino.
    e.preventDefault()
    const rows = text
      .replace(/\r/g, '')
      .split('\n')
      .filter((r) => r.trim() !== '')
    const cols = [this.xs, this.ys, this.fs]
    const start = cols.indexOf(target)
    const width = Math.max(...rows.map((r) => r.split('\t').length))
    const skipHeader =
      rows.length > 1 && rows[0]!.split('\t').some((c) => c.trim() && Number.isNaN(parseLoose(c)))
    for (let j = 0; j < width && start + j < cols.length; j++) {
      cols[start + j]!.value = rows
        .slice(skipHeader ? 1 : 0)
        .map((r) => r.split('\t')[j] ?? '')
        .join('\n')
    }
    this.updateCount()
    toast(`Pegadas ${Math.min(width, cols.length - start)} columnas`)
  }

  private data(needY = false): { x: number[]; y: number[]; f?: number[] } {
    const x = parseList(this.xs.value)
    if (x.some(Number.isNaN)) throw new stats.StatsError('Hay valores no numéricos en X')
    if (!x.length) throw new stats.StatsError('La lista X está vacía')
    const y = parseList(this.ys.value)
    if (needY) {
      if (y.some(Number.isNaN)) throw new stats.StatsError('Hay valores no numéricos en Y')
      if (y.length !== x.length)
        throw new stats.StatsError(
          `X tiene ${x.length} datos e Y tiene ${y.length}: deben coincidir`,
        )
    }
    const fText = this.fs.value.trim()
    const f = fText ? parseList(fText) : undefined
    if (f && f.length !== x.length)
      throw new stats.StatsError('Las frecuencias deben tener tantos datos como X')
    return { x, y, f }
  }

  private async importData(): Promise<void> {
    const t = await window.calc.importTable()
    if (!t) return
    if (!t.rows.length) return toast('El archivo no tiene filas de datos', 'error')
    // Elegir columnas: las dos primeras numéricas por defecto.
    const numeric = t.headers.map(
      (_, j) =>
        t.rows.filter((r) => Number.isFinite(parseLoose(r[j] ?? ''))).length / t.rows.length,
    )
    const order = t.headers.map((_, j) => j).filter((j) => numeric[j]! > 0.8)
    const sel = (label: string, def: number | undefined) =>
      h(
        'select',
        { 'aria-label': label },
        h('option', { value: '' }, '— ninguna —'),
        ...t.headers.map((hd, j) => h('option', { value: String(j), selected: j === def }, hd)),
      )
    const sx = sel('Columna para X', order[0])
    const sy = sel('Columna para Y', order[1])
    const sf = sel('Columna para frecuencias', undefined)
    const dialog = h(
      'div',
      { class: 'modal-backdrop' },
      h(
        'div',
        { class: 'modal', role: 'dialog', 'aria-label': 'Importar datos' },
        h('h3', {}, `Importar «${t.name}»`),
        h('p', { class: 'muted' }, `${t.rows.length} filas · ${t.headers.length} columnas`),
        h(
          'div',
          { class: 'win-grid' },
          h('label', {}, 'X', sx),
          h('label', {}, 'Y', sy),
          h('label', {}, 'Frecuencias', sf),
        ),
        h(
          'div',
          { class: 'row-buttons' },
          h('button', { class: 'btn', onclick: () => dialog.remove() }, 'Cancelar'),
          h(
            'button',
            {
              class: 'btn primary',
              onclick: () => {
                if (!this.confirmReplace('¿Reemplazar tus datos con los del archivo?')) return
                const col = (s: HTMLSelectElement) =>
                  s.value === '' ? '' : t.rows.map((r) => r[Number(s.value)] ?? '').join('\n')
                this.xs.value = col(sx)
                this.ys.value = col(sy)
                this.fs.value = col(sf)
                this.updateCount()
                dialog.remove()
                toast('Datos importados')
              },
            },
            'Importar',
          ),
        ),
      ),
    )
    document.body.append(dialog)
  }

  private dataToNotebook(): void {
    try {
      const { x, y, f } = this.data()
      const hasY = y.length === x.length && !y.some(Number.isNaN)
      const cols = [
        { header: 'X', expr: null },
        ...(hasY ? [{ header: 'Y', expr: null }] : []),
        ...(f ? [{ header: 'Frecuencia', expr: null }] : []),
      ]
      state.addBlock({
        id: newId(),
        type: 'table',
        title: 'Datos',
        columns: cols,
        rows: x.map((v, i) => [v, ...(hasY ? [y[i]!] : []), ...(f ? [f[i]!] : [])]),
        angle: state.angle,
      })
      toast('Datos añadidos al cuaderno')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error')
    }
  }

  // ---------------------------------------------------------------- resultados

  private show_result(
    block: Omit<SolutionBlock, 'id' | 'type' | 'angle'>,
    extra?: HTMLElement,
  ): void {
    const sol: SolutionBlock = { ...block, id: newId(), type: 'solution', angle: state.angle }
    this.last = sol
    this.out.replaceChildren(
      h(
        'div',
        { class: 'alg-result' },
        h('div', { class: 'res-title' }, sol.title),
        ...sol.problem.map((l) => h('div', { class: 'res-problem', html: tex(l.latex) })),
        ...sol.lines.map((l) => h('div', { class: 'res-line small', html: tex(l.latex, true) })),
        sol.note ? h('p', { class: 'muted' }, sol.note) : null,
        extra ?? null,
        h(
          'div',
          { class: 'row-buttons' },
          h(
            'button',
            {
              class: 'btn',
              onclick: () => {
                void navigator.clipboard.writeText(
                  [
                    sol.title,
                    ...sol.problem.map((l) => l.text),
                    ...sol.lines.map((l) => l.text),
                  ].join('\n'),
                )
                toast('Resultado copiado')
              },
            },
            'Copiar',
          ),
          h(
            'button',
            {
              class: 'btn primary',
              onclick: () => {
                state.addBlock({ ...sol, id: newId() })
                if (this.lastTable) state.addBlock({ ...this.lastTable, id: newId() })
                toast('Añadido al cuaderno')
              },
            },
            '+ Cuaderno',
          ),
        ),
      ),
    )
  }

  private fail(err: unknown): void {
    this.out.replaceChildren(
      h('p', { class: 'calc-error' }, errorText(err instanceof Error ? err.message : '')),
    )
  }

  private setPlot(scene: Scene, title: string): void {
    this.scene = scene
    this.plotTitle = title
    this.plot.update(scene)
  }

  private async graphToNotebook(): Promise<void> {
    const W = 960
    const H = 600
    const svg = renderSvg(this.scene, W, H, { legend: true })
    const png = await svgToPng(svg, W, H, 2.5)
    const block: GraphBlock = {
      id: newId(),
      type: 'graph',
      title: this.plotTitle || 'Gráfico estadístico',
      functions: [],
      window: { ...this.scene.window },
      svg,
      png,
      width: W,
      height: H,
      results: [],
      angle: state.angle,
    }
    state.addBlock(block)
    toast('Gráfica añadida al cuaderno')
  }

  private async copyImage(): Promise<void> {
    const png = await svgToPng(renderSvg(this.scene, 960, 600, { legend: true }), 960, 600, 2.5)
    await window.calc.copyImage(png)
    toast('Imagen copiada')
  }

  private num(label: string, value: string): HTMLInputElement {
    return h('input', { class: 'num', type: 'text', value, 'aria-label': label })
  }

  private val(inp: HTMLInputElement): number {
    const v = state.calc.evaluateNumber(inp.value || '0')
    return v
  }

  // ---------------------------------------------------------------- gráficos auxiliares

  private boxScene(xs: number[], s: stats.OneVarStats, title: string): Scene {
    const [lo, hi] = fitRange([s.min, s.max], 0.12)
    const iqr = s.q3 - s.q1
    const lowFence = s.q1 - 1.5 * iqr
    const highFence = s.q3 + 1.5 * iqr
    const inside = xs.filter((v) => v >= lowFence && v <= highFence)
    const wLo = Math.min(...inside)
    const wHi = Math.max(...inside)
    const outliers = xs.filter((v) => v < lowFence || v > highFence)
    this.plotTitle = title
    return {
      window: { xmin: lo, xmax: hi, ymin: 0, ymax: 4 },
      functions: [],
      markers: [],
      lines: [],
      shade: null,
      hideY: true,
      rects: [{ x0: s.q1, x1: s.q3, y0: 1.3, y1: 2.7, color: BLUE, opacity: 0.25 }],
      segs: [
        { x1: s.median, y1: 1.3, x2: s.median, y2: 2.7, color: BLUE, width: 2.5 },
        { x1: wLo, y1: 2, x2: s.q1, y2: 2, color: BLUE },
        { x1: s.q3, y1: 2, x2: wHi, y2: 2, color: BLUE },
        { x1: wLo, y1: 1.6, x2: wLo, y2: 2.4, color: BLUE },
        { x1: wHi, y1: 1.6, x2: wHi, y2: 2.4, color: BLUE },
      ],
      dots: outliers.map((v) => ({ x: v, y: 2, color: RED })),
    }
  }

  private histScene(xs: number[], width?: number, start?: number): Scene {
    const bins = stats.histogramBins(xs, width, start)
    const maxC = Math.max(...bins.map((b) => b.count))
    return {
      window: {
        xmin: bins[0]!.lo - (bins[0]!.hi - bins[0]!.lo) * 0.5,
        xmax: bins[bins.length - 1]!.hi + (bins[0]!.hi - bins[0]!.lo) * 0.5,
        ymin: -maxC * 0.06,
        ymax: maxC * 1.15,
      },
      functions: [],
      markers: [],
      lines: [],
      shade: null,
      rects: bins.map((b) => ({ x0: b.lo, x1: b.hi, y0: 0, y1: b.count, color: BLUE })),
    }
  }

  private scatterScene(x: number[], y: number[]): Scene {
    const [x0, x1] = fitRange(x)
    const [y0, y1] = fitRange(y)
    return {
      window: { xmin: x0, xmax: x1, ymin: y0, ymax: y1 },
      functions: [],
      markers: [],
      lines: [],
      shade: null,
      dots: x.map((v, i) => ({ x: v, y: y[i]!, color: BLUE })),
    }
  }

  // ---------------------------------------------------------------- descriptiva

  private descPanel(): HTMLElement {
    const one = () => {
      try {
        const { x, f } = this.data()
        const s = stats.oneVar(x, f)
        const rows: Array<[string, string, number | string]> = [
          ['n', 'Número de datos', s.n],
          ['\\bar{x}', 'Media', s.mean],
          ['\\Sigma x', 'Suma', s.sum],
          ['\\Sigma x^{2}', 'Suma de cuadrados', s.sumSq],
          ['\\sigma_{x}', 'Desviación típica poblacional', s.sdPop],
          ['s_{x}', 'Desviación típica muestral', s.sdSample],
          ['\\sigma^{2}', 'Varianza poblacional', s.varPop],
          ['s^{2}', 'Varianza muestral', s.varSample],
          ['\\min', 'Mínimo', s.min],
          ['Q_{1}', 'Primer cuartil', s.q1],
          ['\\mathrm{Me}', 'Mediana', s.median],
          ['Q_{3}', 'Tercer cuartil', s.q3],
          ['\\max', 'Máximo', s.max],
          ['\\mathrm{R}', 'Rango', s.range],
          ['\\mathrm{RIC}', 'Rango intercuartílico', s.iqr],
          [
            '\\mathrm{Mo}',
            'Moda',
            s.modes.length ? s.modes.map((m) => N(m).text).join(', ') : 'sin moda',
          ],
        ]
        const lines: MathLine[] = rows.map(([sym, name, v]) => ({
          latex: `${sym}=${typeof v === 'number' ? N(v).latex : `\\text{${v}}`}\\quad\\text{(${name})}`,
          text: `${name}: ${typeof v === 'number' ? N(v).text : v}`,
        }))
        const fixed = stats.frequencyTable(
          f ? x.flatMap((v, i) => Array<number>(f[i]!).fill(v)) : x,
        )
        this.lastTable =
          fixed.length <= 40
            ? {
                id: newId(),
                type: 'table',
                title: 'Tabla de frecuencias',
                columns: [
                  { header: 'Valor', expr: null },
                  { header: 'Frec. absoluta', expr: null },
                  { header: 'Frec. relativa', expr: null },
                  { header: 'Frec. acumulada', expr: null },
                ],
                rows: fixed.map((r) => [r.value, r.abs, r.rel, r.cumAbs]),
                angle: state.angle,
              }
            : null
        const table = h(
          'table',
          { class: 'values stat-table' },
          h(
            'tbody',
            {},
            ...rows.map(([sym, name, v]) =>
              h(
                'tr',
                {},
                h('td', { html: tex(sym) }),
                h('td', {}, name),
                h('td', {}, typeof v === 'number' ? fmt(v) : v),
              ),
            ),
          ),
        )
        this.show_result({ title: 'Estadística de una variable (X)', problem: [], lines }, table)
        this.out.querySelectorAll('.res-line').forEach((e) => e.remove())
        this.setPlot(
          this.boxScene(
            f ? x.flatMap((v, i) => Array<number>(f[i]!).fill(v)) : x,
            s,
            'Diagrama de caja de X',
          ),
          'Diagrama de caja de X',
        )
      } catch (err) {
        this.fail(err)
      }
    }
    const two = () => {
      try {
        const { x, y } = this.data(true)
        const t = stats.twoVar(x, y)
        const rows: Array<[string, string, number]> = [
          ['n', 'Número de pares', t.n],
          ['\\bar{x}', 'Media de X', t.meanX],
          ['\\bar{y}', 'Media de Y', t.meanY],
          ['\\sigma_{x}', 'Desviación típica de X', t.sdX],
          ['\\sigma_{y}', 'Desviación típica de Y', t.sdY],
          ['\\sigma_{xy}', 'Covarianza (poblacional)', t.covPop],
          ['s_{xy}', 'Covarianza (muestral)', t.covSample],
          ['r', 'Correlación de Pearson', t.r],
          ['\\Sigma xy', 'Suma de productos', t.sumXY],
        ]
        this.lastTable = null
        const strength =
          Math.abs(t.r) >= 0.9
            ? 'muy fuerte'
            : Math.abs(t.r) >= 0.7
              ? 'fuerte'
              : Math.abs(t.r) >= 0.4
                ? 'moderada'
                : 'débil'
        const table = h(
          'table',
          { class: 'values stat-table' },
          h(
            'tbody',
            {},
            ...rows.map(([sym, name, v]) =>
              h('tr', {}, h('td', { html: tex(sym) }), h('td', {}, name), h('td', {}, fmt(v))),
            ),
          ),
        )
        this.show_result(
          {
            title: 'Estadística de dos variables (X, Y)',
            problem: [],
            lines: rows.map(([sym, name, v]) => ({
              latex: `${sym}=${N(v).latex}\\quad\\text{(${name})}`,
              text: `${name}: ${N(v).text}`,
            })),
            note: `Correlación ${t.r >= 0 ? 'positiva' : 'negativa'} ${strength} (r = ${fmt(t.r, 4)}).`,
          },
          table,
        )
        this.out.querySelectorAll('.res-line').forEach((e) => e.remove())
        this.setPlot(this.scatterScene(x, y), 'Diagrama de dispersión')
      } catch (err) {
        this.fail(err)
      }
    }
    this.oneVarExample = one
    return h(
      'div',
      { class: 'alg-options' },
      h('button', { class: 'btn primary', onclick: one }, '1 variable (X)'),
      h('button', { class: 'btn primary', onclick: two }, '2 variables (X, Y)'),
      h('span', { class: 'muted' }, 'Con frecuencias si la columna Frec. tiene datos.'),
    )
  }

  // ---------------------------------------------------------------- regresión

  private regPanel(): HTMLElement {
    const kind = h(
      'select',
      { 'aria-label': 'Tipo de regresión' },
      ...(Object.entries(stats.REGRESSION_NAMES) as Array<[stats.RegressionKind, string]>).map(
        ([k, n]) => h('option', { value: k }, n),
      ),
    )
    const degree = h(
      'select',
      { 'aria-label': 'Grado' },
      ...[2, 3, 4, 5, 6].map((d) => h('option', { value: String(d) }, `grado ${d}`)),
    )
    const xPred = this.num('x para predecir', '')
    let model: stats.RegressionResult | null = null
    const predOut = h('span', { class: 'res-value' })
    const run = () => {
      try {
        const { x, y } = this.data(true)
        model = stats.regression(kind.value as stats.RegressionKind, x, y, Number(degree.value))
        const m = model
        const coefLines: MathLine[] =
          m.kind === 'poly'
            ? m.coef.map((c, k) => ({
                latex: `c_{${k}}=${N(c, 8).latex}`,
                text: `c${k} = ${N(c, 8).text}`,
              }))
            : [
                { latex: `a=${N(m.coef[0]!, 8).latex}`, text: `a = ${N(m.coef[0]!, 8).text}` },
                { latex: `b=${N(m.coef[1]!, 8).latex}`, text: `b = ${N(m.coef[1]!, 8).text}` },
              ]
        this.lastTable = null
        this.show_result({
          title: `Regresión ${stats.REGRESSION_NAMES[m.kind].split(' ')[0]!.toLowerCase()}`,
          problem: [],
          lines: [
            { latex: m.latex, text: m.text },
            ...coefLines,
            ...(Number.isFinite(m.r)
              ? [{ latex: `r=${N(m.r, 8).latex}`, text: `r = ${N(m.r, 8).text}` }]
              : []),
            { latex: `R^{2}=${N(m.r2, 8).latex}`, text: `R² = ${N(m.r2, 8).text}` },
          ],
          note:
            m.kind === 'linear' || m.kind === 'poly'
              ? undefined
              : 'Ajuste por linealización (r corresponde al modelo linealizado).',
        })
        const sc = this.scatterScene(x, y)
        const { xmin, xmax } = sc.window
        const pts = Array.from({ length: 300 }, (_, i) => {
          const xv = xmin + ((xmax - xmin) * i) / 299
          return { x: xv, y: m.predict(xv) }
        }).filter((p) => Number.isFinite(p.y))
        sc.curves = [{ segments: [pts], color: RED, label: m.text }]
        this.setPlot(sc, `Regresión: ${m.text}`)
        predOut.textContent = ''
      } catch (err) {
        this.fail(err)
      }
    }
    const predict = () => {
      if (!model) return toast('Calcula primero la regresión', 'error')
      try {
        const xv = this.val(xPred)
        predOut.textContent = `ŷ(${fmtExact(xv)}) = ${fmt(model.predict(xv))}`
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Error', 'error')
      }
    }
    kind.addEventListener(
      'change',
      () => (degree.style.display = kind.value === 'poly' ? '' : 'none'),
    )
    degree.style.display = 'none'
    this.regExample = (predictAt) => {
      kind.value = 'linear'
      degree.style.display = 'none'
      run()
      xPred.value = predictAt
      predict()
    }
    return h(
      'div',
      { class: 'alg-panel' },
      h(
        'div',
        { class: 'alg-options' },
        kind,
        degree,
        h('button', { class: 'btn primary', onclick: run }, 'Calcular'),
      ),
      h(
        'div',
        { class: 'alg-options' },
        h('label', {}, 'Predecir en x = ', xPred),
        h('button', { class: 'btn', onclick: predict }, 'ŷ'),
        predOut,
      ),
    )
  }

  // ---------------------------------------------------------------- gráficos

  private chartsPanel(): HTMLElement {
    const width = this.num('Ancho de clase', '')
    const start = this.num('Inicio', '')
    width.placeholder = 'auto'
    start.placeholder = 'auto'
    const hist = () => {
      try {
        const { x, f } = this.data()
        const all = f ? x.flatMap((v, i) => Array<number>(f[i]!).fill(v)) : x
        const w = width.value.trim() ? this.val(width) : undefined
        const s = start.value.trim() ? this.val(start) : undefined
        const bins = stats.histogramBins(all, w, s)
        this.setPlot(this.histScene(all, w, s), 'Histograma de X')
        this.lastTable = {
          id: newId(),
          type: 'table',
          title: 'Distribución de frecuencias por clases',
          columns: [
            { header: 'Desde', expr: null },
            { header: 'Hasta', expr: null },
            { header: 'Frecuencia', expr: null },
          ],
          rows: bins.map((b) => [b.lo, b.hi, b.count]),
          angle: state.angle,
        }
        this.show_result(
          {
            title: 'Histograma',
            problem: [],
            lines: [
              {
                latex: `\\text{${bins.length} clases de ancho }${N(bins[0]!.hi - bins[0]!.lo).latex}`,
                text: `${bins.length} clases de ancho ${N(bins[0]!.hi - bins[0]!.lo).text}`,
              },
            ],
          },
          h(
            'table',
            { class: 'values' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Clase'), h('th', {}, 'Frecuencia'))),
            h(
              'tbody',
              {},
              ...bins.map((b) =>
                h(
                  'tr',
                  {},
                  h('td', {}, `[${fmt(b.lo)}, ${fmt(b.hi)})`),
                  h('td', {}, String(b.count)),
                ),
              ),
            ),
          ),
        )
      } catch (err) {
        this.fail(err)
      }
    }
    const box = () => {
      try {
        const { x, f } = this.data()
        const all = f ? x.flatMap((v, i) => Array<number>(f[i]!).fill(v)) : x
        const s = stats.oneVar(all)
        this.setPlot(this.boxScene(all, s, 'Diagrama de caja de X'), 'Diagrama de caja de X')
        this.lastTable = null
        this.show_result({
          title: 'Diagrama de caja',
          problem: [],
          lines: [
            {
              latex: `\\min=${N(s.min).latex},\\ Q_{1}=${N(s.q1).latex},\\ Me=${N(s.median).latex},\\ Q_{3}=${N(s.q3).latex},\\ \\max=${N(s.max).latex}`,
              text: `mín = ${N(s.min).text}, Q1 = ${N(s.q1).text}, Me = ${N(s.median).text}, Q3 = ${N(s.q3).text}, máx = ${N(s.max).text}`,
            },
          ],
          note: 'Los puntos rojos son valores atípicos (a más de 1.5·RIC de la caja).',
        })
      } catch (err) {
        this.fail(err)
      }
    }
    const scatter = () => {
      try {
        const { x, y } = this.data(true)
        this.setPlot(this.scatterScene(x, y), 'Diagrama de dispersión')
        this.out.replaceChildren()
      } catch (err) {
        this.fail(err)
      }
    }
    return h(
      'div',
      { class: 'alg-panel' },
      h(
        'div',
        { class: 'alg-options' },
        h('button', { class: 'btn primary', onclick: hist }, 'Histograma'),
        h('label', {}, 'Ancho ', width),
        h('label', {}, 'Inicio ', start),
      ),
      h(
        'div',
        { class: 'alg-options' },
        h('button', { class: 'btn primary', onclick: box }, 'Diagrama de caja'),
        h('button', { class: 'btn primary', onclick: scatter }, 'Dispersión (X, Y)'),
      ),
    )
  }

  // ---------------------------------------------------------------- distribuciones

  private distPanel(): HTMLElement {
    const sel = h(
      'select',
      { 'aria-label': 'Distribución' },
      ...stats.DISTRIBUTIONS.map((d) => h('option', { value: d.id }, d.name)),
    )
    const paramBox = h('div', { class: 'alg-options' })
    const op = h('select', { 'aria-label': 'Cálculo' })
    const a = this.num('a', '-1')
    const b = this.num('b', '1')
    const labelA = h('span', {})
    const labelB = h('span', {})
    const boxB = h('label', {}, labelB, b)
    let paramInputs: HTMLInputElement[] = []
    const info = () => stats.DISTRIBUTIONS.find((d) => d.id === sel.value)!
    const syncParams = () => {
      const d = info()
      paramInputs = d.params.map((p) => this.num(p.label, String(p.default)))
      paramBox.replaceChildren(
        ...d.params.map((p, i) => h('label', {}, `${p.label} `, paramInputs[i]!)),
      )
      const ops: Array<[string, string]> = [
        ['pdf', d.discrete ? 'P(X = x)' : 'Densidad f(x)'],
        ['le', 'P(X ≤ x)'],
        ['ge', 'P(X ≥ x)'],
        ['between', 'P(a ≤ X ≤ b)'],
        ['inv', 'Inversa: x con P(X ≤ x) = p'],
      ]
      op.replaceChildren(...ops.map(([v, l]) => h('option', { value: v }, l)))
      op.value = 'between'
      if (d.id === 'binomial' || d.id === 'poisson') {
        a.value = '2'
        b.value = '5'
      } else if (d.id === 'chi2' || d.id === 'f') {
        a.value = '0'
        b.value = d.id === 'f' ? '2' : '5'
      } else {
        a.value = '-1'
        b.value = '1'
      }
      syncOp()
    }
    const syncOp = () => {
      const o = op.value
      labelA.textContent = o === 'between' ? 'a ' : o === 'inv' ? 'p ' : 'x '
      labelB.textContent = 'b '
      boxB.style.display = o === 'between' ? '' : 'none'
    }
    sel.addEventListener('change', syncParams)
    op.addEventListener('change', syncOp)
    syncParams()

    const run = () => {
      try {
        const d = info()
        const p = paramInputs.map((i) => this.val(i))
        const o = op.value
        const av = this.val(a)
        const bv = this.val(b)
        let value: number
        let label: string
        let lo = -Infinity
        let hi = Infinity
        const cdfLE = (x: number) => d.cdf(x, p)
        const pLess = (x: number) => (d.discrete ? d.cdf(Math.ceil(x) - 1, p) : d.cdf(x, p))
        switch (o) {
          case 'pdf':
            value = d.pdf(av, p)
            label = d.discrete ? `P(X = ${fmtExact(av)})` : `f(${fmtExact(av)})`
            lo = hi = av
            break
          case 'le':
            value = cdfLE(av)
            label = `P(X ≤ ${fmtExact(av)})`
            hi = av
            break
          case 'ge':
            value = 1 - pLess(av)
            label = `P(X ≥ ${fmtExact(av)})`
            lo = av
            break
          case 'between':
            if (bv < av) throw new stats.StatsError('Debe cumplirse a ≤ b')
            value = cdfLE(bv) - pLess(av)
            label = `P(${fmtExact(av)} ≤ X ≤ ${fmtExact(bv)})`
            lo = av
            hi = bv
            break
          default:
            value = d.inv(av, p)
            label = `x tal que P(X ≤ x) = ${fmtExact(av)}`
            hi = value
        }
        const params = d.params
          .map((pp, i) => `${pp.label.split(' ')[0]} = ${fmtExact(p[i]!)}`)
          .join(', ')
        this.lastTable = null
        this.show_result({
          title: `Distribución ${d.name}`,
          problem: [
            {
              latex: `\\text{${d.name.replace(/[χ²]/g, (c) => (c === 'χ' ? '\\chi' : '^2'))}: }\\text{${params}}`,
              text: `${d.name}: ${params}`,
            },
          ],
          lines: [
            { latex: `\\text{${label}}=${N(value).latex}`, text: `${label} = ${N(value).text}` },
            {
              latex: `E[X]=${N(d.mean(p)).latex},\\ \\mathrm{Var}(X)=${N(d.variance(p)).latex}`,
              text: `E[X] = ${N(d.mean(p)).text}, Var(X) = ${N(d.variance(p)).text}`,
            },
          ],
        })
        // Gráfica con la región sombreada.
        const [r0, r1] = d.range(p)
        if (d.discrete) {
          const ks = Array.from(
            { length: Math.max(0, Math.floor(r1) - Math.ceil(r0) + 1) },
            (_, i) => Math.ceil(r0) + i,
          )
          const probs = ks.map((k) => d.pdf(k, p))
          const maxP = Math.max(...probs)
          this.setPlot(
            {
              window: { xmin: r0 - 0.5, xmax: r1 + 0.5, ymin: -maxP * 0.06, ymax: maxP * 1.15 },
              functions: [],
              markers: [],
              lines: [],
              shade: null,
              rects: ks.map((k, i) => ({
                x0: k - 0.4,
                x1: k + 0.4,
                y0: 0,
                y1: probs[i]!,
                color: k >= lo - 1e-9 && k <= hi + 1e-9 ? RED : BLUE,
                opacity: k >= lo - 1e-9 && k <= hi + 1e-9 ? 0.7 : 0.35,
              })),
            },
            `Distribución ${d.name} (${params})`,
          )
        } else {
          const f = (x: number) => d.pdf(x, p)
          let maxY = 0
          for (let i = 0; i <= 200; i++) maxY = Math.max(maxY, f(r0 + ((r1 - r0) * i) / 200) || 0)
          if (!Number.isFinite(maxY) || maxY === 0) maxY = 1
          maxY = Math.min(maxY, 5)
          this.setPlot(
            {
              window: { xmin: r0, xmax: r1, ymin: -maxY * 0.06, ymax: maxY * 1.15 },
              functions: [{ f, color: BLUE, label: `f(x) — ${d.name}` }],
              markers: [],
              lines: [],
              shade:
                o === 'pdf' ? null : { f, a: Math.max(lo, r0), b: Math.min(hi, r1), color: RED },
            },
            `Distribución ${d.name} (${params})`,
          )
        }
      } catch (err) {
        this.fail(err)
      }
    }
    this.normalExample = ({ mean, sd, from, to }) => {
      sel.value = 'normal'
      syncParams()
      paramInputs[0]!.value = mean
      paramInputs[1]!.value = sd
      // Sin «from»: P(X ≤ to).
      op.value = from === undefined ? 'le' : 'between'
      a.value = from ?? to
      b.value = to
      syncOp()
      run()
    }
    return h(
      'div',
      { class: 'alg-panel' },
      h('div', { class: 'alg-options' }, sel),
      paramBox,
      h(
        'div',
        { class: 'alg-options' },
        op,
        h('label', {}, labelA, a),
        boxB,
        h('button', { class: 'btn primary', onclick: run }, 'Calcular'),
      ),
    )
  }

  // ---------------------------------------------------------------- inferencia

  private infPanel(): HTMLElement {
    type Kind = 'zint' | 'tint' | 'pint' | 'ztest' | 'ttest' | 'ttest2' | 'ptest' | 'chigof'
    const kinds: Array<[Kind, string]> = [
      ['tint', 'Intervalo t para la media (σ desconocida)'],
      ['zint', 'Intervalo z para la media (σ conocida)'],
      ['pint', 'Intervalo para una proporción'],
      ['ttest', 'Contraste t para la media'],
      ['ztest', 'Contraste z para la media'],
      ['ttest2', 'Contraste t de dos muestras (Welch)'],
      ['ptest', 'Contraste para una proporción'],
      ['chigof', 'Bondad de ajuste χ² (X observados, Y esperados)'],
    ]
    const sel = h(
      'select',
      { 'aria-label': 'Procedimiento' },
      ...kinds.map(([k, l]) => h('option', { value: k }, l)),
    )
    const fieldsBox = h('div', { class: 'inf-fields' })
    const inputs = new Map<string, HTMLInputElement>()
    const tail = h(
      'select',
      { 'aria-label': 'Hipótesis alternativa' },
      ...(Object.entries(stats.TAIL_LABEL) as Array<[stats.Tail, string]>).map(([t, l]) =>
        h('option', { value: t }, `H₁ ${l}`),
      ),
    )
    const spec: Record<Kind, Array<[string, string, string]>> = {
      zint: [
        ['mean', 'x̄', '50'],
        ['sigma', 'σ', '10'],
        ['n', 'n', '25'],
        ['level', 'Nivel de confianza', '0.95'],
      ],
      tint: [
        ['mean', 'x̄', '10'],
        ['s', 's', '2'],
        ['n', 'n', '16'],
        ['level', 'Nivel de confianza', '0.95'],
      ],
      pint: [
        ['x', 'Éxitos', '60'],
        ['n', 'n', '100'],
        ['level', 'Nivel de confianza', '0.95'],
      ],
      ztest: [
        ['mean', 'x̄', '105'],
        ['mu0', 'μ₀', '100'],
        ['sigma', 'σ', '15'],
        ['n', 'n', '36'],
        ['alpha', 'α', '0.05'],
      ],
      ttest: [
        ['mean', 'x̄', '10.5'],
        ['mu0', 'μ₀', '10'],
        ['s', 's', '1'],
        ['n', 'n', '25'],
        ['alpha', 'α', '0.05'],
      ],
      ttest2: [
        ['m1', 'x̄₁', '20'],
        ['s1', 's₁', '4'],
        ['n1', 'n₁', '30'],
        ['m2', 'x̄₂', '18'],
        ['s2', 's₂', '5'],
        ['n2', 'n₂', '35'],
        ['alpha', 'α', '0.05'],
      ],
      ptest: [
        ['x', 'Éxitos', '60'],
        ['n', 'n', '100'],
        ['p0', 'p₀', '0.5'],
        ['alpha', 'α', '0.05'],
      ],
      chigof: [['alpha', 'α', '0.05']],
    }
    const sync = () => {
      inputs.clear()
      const k = sel.value as Kind
      fieldsBox.replaceChildren(
        ...spec[k].map(([key, label, def]) => {
          const inp = this.num(label, def)
          inputs.set(key, inp)
          return h('label', {}, `${label} `, inp)
        }),
      )
      tail.style.display = k.includes('test') ? '' : 'none'
    }
    sel.addEventListener('change', sync)
    sync()
    const fromData = () => {
      try {
        const { x, f } = this.data()
        const s = stats.oneVar(x, f)
        const set = (k: string, v: number) =>
          inputs.get(k) && (inputs.get(k)!.value = String(Number(v.toPrecision(10))))
        set('mean', s.mean)
        set('m1', s.mean)
        set('s', s.sdSample)
        set('s1', s.sdSample)
        set('n', s.n)
        set('n1', s.n)
        toast('Se usaron x̄, s y n de la lista X')
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Error', 'error')
      }
    }
    const run = () => {
      try {
        const k = sel.value as Kind
        const v = (key: string) => this.val(inputs.get(key)!)
        const t = tail.value as stats.Tail
        let interval: stats.IntervalResult | null = null
        let test: stats.TestResult | null = null
        switch (k) {
          case 'zint':
            interval = stats.zInterval(v('mean'), v('sigma'), v('n'), v('level'))
            break
          case 'tint':
            interval = stats.tInterval(v('mean'), v('s'), v('n'), v('level'))
            break
          case 'pint':
            interval = stats.propInterval(v('x'), v('n'), v('level'))
            break
          case 'ztest':
            test = stats.zTest(v('mean'), v('mu0'), v('sigma'), v('n'), t, v('alpha'))
            break
          case 'ttest':
            test = stats.tTest(v('mean'), v('mu0'), v('s'), v('n'), t, v('alpha'))
            break
          case 'ttest2':
            test = stats.tTest2(v('m1'), v('s1'), v('n1'), v('m2'), v('s2'), v('n2'), t, v('alpha'))
            break
          case 'ptest':
            test = stats.propTest(v('x'), v('n'), v('p0'), t, v('alpha'))
            break
          case 'chigof': {
            const { x, y } = this.data(true)
            test = stats.chi2Gof(x, y, v('alpha'))
            break
          }
        }
        const given = [...inputs]
          .map(([, inp]) => `${inp.getAttribute('aria-label')} = ${inp.value}`)
          .join(', ')
        this.lastTable = null
        if (interval) {
          const level = inputs.get('level')!.value
          this.show_result({
            title: interval.method,
            problem: [{ latex: `\\text{${given}}`, text: given }],
            lines: [
              {
                latex: `\\left(${N(interval.lower).latex},\\ ${N(interval.upper).latex}\\right)`,
                text: `IC ${Number(level) * 100}%: (${N(interval.lower).text}, ${N(interval.upper).text})`,
              },
              {
                latex: `\\text{margen de error }E=${N(interval.margin).latex}`,
                text: `Margen de error E = ${N(interval.margin).text}`,
              },
              {
                latex: `\\text{valor crítico}=${N(interval.critical, 6).latex}${interval.df ? `\\ (\\nu=${interval.df})` : ''}`,
                text: `Valor crítico = ${N(interval.critical, 6).text}${interval.df ? ` (ν = ${interval.df})` : ''}`,
              },
            ],
          })
          const [x0, x1] = fitRange([interval.lower, interval.upper], 0.4)
          this.setPlot(
            {
              window: { xmin: x0, xmax: x1, ymin: 0, ymax: 4 },
              functions: [],
              markers: [
                { x: interval.center, y: 2, label: N(interval.center, 6).text, color: BLUE },
              ],
              lines: [],
              shade: null,
              hideY: true,
              segs: [
                { x1: interval.lower, y1: 2, x2: interval.upper, y2: 2, color: BLUE, width: 3 },
                { x1: interval.lower, y1: 1.6, x2: interval.lower, y2: 2.4, color: BLUE, width: 2 },
                { x1: interval.upper, y1: 1.6, x2: interval.upper, y2: 2.4, color: BLUE, width: 2 },
              ],
            },
            interval.method,
          )
        } else if (test) {
          this.show_result({
            title: test.method,
            problem: [{ latex: `\\text{${given}}`, text: given }],
            lines: [
              {
                latex: `${test.statName === 'χ²' ? '\\chi^{2}' : test.statName}=${N(test.statistic, 8).latex}${test.df ? `\\ (\\nu=${N(test.df, 6).latex})` : ''}`,
                text: `${test.statName} = ${N(test.statistic, 8).text}${test.df ? ` (ν = ${N(test.df, 6).text})` : ''}`,
              },
              { latex: `p=${N(test.pValue, 6).latex}`, text: `p = ${N(test.pValue, 6).text}` },
            ],
            note: test.conclusion,
          })
          // Distribución del estadístico con la región del p-valor.
          const isT = test.statName === 't'
          const isChi = test.statName === 'χ²'
          const df = test.df ?? 1
          const pdf = (x: number) =>
            isChi ? stats.chi2Pdf(x, df) : isT ? stats.tPdf(x, df) : stats.normalPdf(x)
          const s = test.statistic
          const span = Math.max(4, Math.abs(s) * 1.3)
          const win = isChi
            ? {
                xmin: 0,
                xmax: Math.max(df + 4 * Math.sqrt(2 * df), s * 1.3),
                ymin: -0.02,
                ymax: 0.5,
              }
            : { xmin: -span, xmax: span, ymin: -0.02, ymax: 0.45 }
          const shadeA = test.tail === 'left' ? win.xmin : test.tail === 'right' ? s : Math.abs(s)
          const shadeB = test.tail === 'left' ? s : win.xmax
          this.setPlot(
            {
              window: win,
              functions: [
                {
                  f: pdf,
                  color: BLUE,
                  label: isChi
                    ? `χ² (ν = ${df})`
                    : isT
                      ? `t (ν = ${fmt(df, 4)})`
                      : 'Normal estándar',
                },
              ],
              markers: [{ x: s, y: pdf(s), label: `${test.statName} = ${fmt(s, 4)}`, color: RED }],
              lines: [],
              shade: { f: pdf, a: shadeA, b: shadeB, color: RED },
            },
            test.method,
          )
        }
      } catch (err) {
        this.fail(err)
      }
    }
    return h(
      'div',
      { class: 'alg-panel' },
      h('div', { class: 'alg-options' }, sel, tail),
      fieldsBox,
      h(
        'div',
        { class: 'alg-options' },
        h('button', { class: 'btn', onclick: fromData }, 'Usar datos de X'),
        h('button', { class: 'btn primary', onclick: run }, 'Calcular'),
      ),
    )
  }

  // ---------------------------------------------------------------- simulación

  private simPanel(): HTMLElement {
    const kind = h(
      'select',
      { 'aria-label': 'Experimento' },
      h('option', { value: 'dice' }, 'Lanzar dados (suma)'),
      h('option', { value: 'coin' }, 'Lanzar una moneda (1 = cara)'),
      h('option', { value: 'ints' }, 'Enteros aleatorios'),
      h('option', { value: 'normal' }, 'Muestra normal'),
    )
    const n = this.num('Repeticiones', '1000')
    const p1 = this.num('Parámetro 1', '2')
    const p2 = this.num('Parámetro 2', '6')
    const l1 = h('span', {})
    const l2 = h('span', {})
    const seedInp = this.num('Semilla', '')
    seedInp.placeholder = 'aleatoria'
    const sync = () => {
      const k = kind.value
      const labels: Record<string, [string, string, string, string]> = {
        dice: ['Dados ', 'Caras ', '2', '6'],
        coin: ['', '', '', ''],
        ints: ['Mínimo ', 'Máximo ', '1', '10'],
        normal: ['μ ', 'σ ', '100', '15'],
      }
      const [a, b, va, vb] = labels[k]!
      l1.textContent = a
      l2.textContent = b
      p1.value = va
      p2.value = vb
      for (const p of [p1, p2]) {
        if (p.parentElement) p.parentElement.style.display = k === 'coin' ? 'none' : ''
      }
    }
    kind.addEventListener('change', sync)
    const run = () => {
      try {
        const reps = Math.round(this.val(n))
        const seed = seedInp.value.trim() ? Math.round(this.val(seedInp)) : stats.newSeed()
        const k = kind.value
        let data: number[]
        let title: string
        if (k === 'dice') {
          data = stats.rollDice(reps, Math.round(this.val(p1)), Math.round(this.val(p2)), seed)
          title = `${reps} lanzamientos de ${p1.value} dado(s) de ${p2.value} caras`
        } else if (k === 'coin') {
          data = stats.flipCoins(reps, seed)
          title = `${reps} lanzamientos de una moneda`
        } else if (k === 'ints') {
          data = stats.randomInts(reps, Math.round(this.val(p1)), Math.round(this.val(p2)), seed)
          title = `${reps} enteros aleatorios entre ${p1.value} y ${p2.value}`
        } else {
          data = stats.normalSample(reps, this.val(p1), this.val(p2), seed)
          title = `Muestra normal de ${reps} datos (μ = ${p1.value}, σ = ${p2.value})`
        }
        this.xs.value = data.map((v) => String(Number(v.toPrecision(10)))).join('\n')
        this.ys.value = ''
        this.fs.value = ''
        this.updateCount()
        const s = stats.oneVar(data)
        const discrete = k !== 'normal'
        const ft = discrete ? stats.frequencyTable(data) : []
        this.lastTable =
          discrete && ft.length <= 60
            ? {
                id: newId(),
                type: 'table',
                title: `Frecuencias: ${title}`,
                columns: [
                  { header: 'Resultado', expr: null },
                  { header: 'Frecuencia', expr: null },
                  { header: 'Frec. relativa', expr: null },
                ],
                rows: ft.map((r) => [r.value, r.abs, r.rel]),
                angle: state.angle,
              }
            : null
        this.show_result({
          title: 'Simulación',
          problem: [{ latex: `\\text{${title}}`, text: title }],
          lines: [
            {
              latex: `\\bar{x}=${N(s.mean, 6).latex},\\ s=${N(s.sdSample, 6).latex}`,
              text: `x̄ = ${N(s.mean, 6).text}, s = ${N(s.sdSample, 6).text}`,
            },
          ],
          note: `Semilla ${seed}: con la misma semilla se repite exactamente la simulación. Los datos quedaron en la lista X.`,
        })
        if (discrete) {
          const maxC = Math.max(...ft.map((r) => r.abs))
          const step =
            ft.length > 1 ? Math.min(...ft.slice(1).map((r, i) => r.value - ft[i]!.value)) : 1
          this.setPlot(
            {
              window: {
                xmin: ft[0]!.value - step,
                xmax: ft[ft.length - 1]!.value + step,
                ymin: -maxC * 0.06,
                ymax: maxC * 1.15,
              },
              functions: [],
              markers: [],
              lines: [],
              shade: null,
              rects: ft.map((r) => ({
                x0: r.value - step * 0.4,
                x1: r.value + step * 0.4,
                y0: 0,
                y1: r.abs,
                color: BLUE,
              })),
            },
            `Frecuencias: ${title}`,
          )
        } else {
          this.setPlot(this.histScene(data), `Histograma: ${title}`)
        }
      } catch (err) {
        this.fail(err)
      }
    }
    const panel = h(
      'div',
      { class: 'alg-panel' },
      h('div', { class: 'alg-options' }, kind, h('label', {}, 'Repeticiones ', n)),
      h(
        'div',
        { class: 'alg-options' },
        h('label', {}, l1, p1),
        h('label', {}, l2, p2),
        h('label', {}, 'Semilla ', seedInp),
        h('button', { class: 'btn primary', onclick: run }, 'Simular'),
      ),
    )
    requestAnimationFrame(sync)
    return panel
  }
}
