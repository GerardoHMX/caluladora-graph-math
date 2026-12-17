/**
 * Aplicación «Geometría»: representación 3D (spec §12) y geometría interactiva en el plano (§13).
 */
import { MathfieldElement } from 'mathlive'
import {
  Construction,
  sanitizeConstruction,
  prettyExpr,
  lineRelation,
  space3d,
  type GeoDef,
  type GeoValue,
  type P2,
} from '@engine/index'
import { newId, type GraphBlock, type ResultLine } from '../../../notebook/model'
import { confirmLoss, h, svgToPng, toast } from '../dom'
import { errorText } from '../error-text'
import { casesButton, helpButton, openGuide } from '../guide-ui'
import { EXAMPLES_3D, type Example3D, type Kind3D } from '../guides'
import { setupMathfield } from '../keypad'
import { Interactive3D, render3d } from '../plot/plot3d'
import { renderSvg, type Scene } from '../plot/plotter'
import { fmt } from '../pretty'
import { onThemeChange, screenPalette } from '../theme'
import { state } from '../state'

const COLORS = ['#0969da', '#cf222e', '#1a7f37', '#bc4c00', '#8250df', '#0a7d8c']
const EXPORT_W = 960
const EXPORT_H = 640

type BoardWindow = { xmin: number; xmax: number; ymin: number; ymax: number }

const KIND_NAMES: Record<Kind3D, string> = {
  surface: 'Superficie z = f(x, y)',
  plane: 'Plano',
  sphere: 'Esfera',
  cylinder: 'Cilindro',
  cone: 'Cono',
  line: 'Recta',
}

/** Parámetros numéricos de cada tipo de objeto 3D: [clave, etiqueta, valor inicial]. */
const PARAMS: Record<Exclude<Kind3D, 'surface'>, Array<[string, string, string]>> = {
  plane: [
    ['a', 'a', '1'],
    ['b', 'b', '1'],
    ['c', 'c', '1'],
    ['d', 'd', '2'],
  ],
  sphere: [
    ['x0', 'centro x', '0'],
    ['y0', 'centro y', '0'],
    ['z0', 'centro z', '0'],
    ['r', 'radio', '2'],
  ],
  cylinder: [
    ['x0', 'base x', '0'],
    ['y0', 'base y', '0'],
    ['z0', 'base z', '-1'],
    ['r', 'radio', '1.5'],
    ['h', 'altura', '3'],
  ],
  cone: [
    ['x0', 'base x', '0'],
    ['y0', 'base y', '0'],
    ['z0', 'base z', '-1'],
    ['r', 'radio', '2'],
    ['h', 'altura', '3'],
  ],
  line: [
    ['px', 'P x', '0'],
    ['py', 'P y', '0'],
    ['pz', 'P z', '0'],
    ['vx', 'v x', '1'],
    ['vy', 'v y', '1'],
    ['vz', 'v z', '1'],
  ],
}

interface Obj3DRow {
  id: string
  kind: Kind3D
  color: string
  field?: MathfieldElement
  inputs: Map<string, HTMLInputElement>
  error: HTMLElement
  result: space3d.Object3DResult | null
}

type Tool =
  | 'move'
  | 'point'
  | 'segment'
  | 'line'
  | 'parallel'
  | 'perpendicular'
  | 'midpoint'
  | 'circle'
  | 'polygon'
  | 'angle'
  | 'intersection'
  | 'relation'
  | 'delete'

const TOOLS: Array<[Tool, string, string]> = [
  ['move', 'Mover', 'Arrastra puntos libres o el fondo para desplazar la vista'],
  ['point', 'Punto', 'Clic para crear un punto'],
  ['segment', 'Segmento', 'Elige dos puntos'],
  ['line', 'Recta', 'Elige dos puntos'],
  ['parallel', 'Paralela', 'Elige una recta y luego un punto'],
  ['perpendicular', 'Perpendicular', 'Elige una recta y luego un punto'],
  ['midpoint', 'Punto medio', 'Elige dos puntos'],
  ['circle', 'Circunferencia', 'Elige el centro y un punto de la circunferencia'],
  ['polygon', 'Polígono', 'Elige los vértices y vuelve a pulsar el primero para cerrar'],
  ['angle', 'Ángulo', 'Elige tres puntos: extremo, vértice y extremo'],
  ['intersection', 'Intersección', 'Elige dos rectas o circunferencias'],
  [
    'relation',
    'Relación',
    'Elige dos rectas o segmentos para saber si son paralelas o perpendiculares',
  ],
  ['delete', 'Borrar', 'Elige un objeto (se borran también los que dependen de él)'],
]

export class GeometryView {
  readonly el: HTMLElement
  private readonly nav: HTMLElement
  private readonly body: HTMLElement
  private section: '3d' | 'plane' = '3d'
  private readonly panel3d: HTMLElement
  private readonly panelPlane: HTMLElement

  // 3D
  private rows: Obj3DRow[] = []
  private readonly list3d: HTMLElement
  private readonly info3d: HTMLElement
  private readonly view3d: Interactive3D
  private readonly range: Record<'x0' | 'x1' | 'y0' | 'y1', HTMLInputElement>
  private timer = 0
  /** null = automático (1:1:1 si no hay superficies). */
  private equal: boolean | null = null
  private readonly equalBtn: HTMLButtonElement
  /** Hay objetos o rangos puestos por la persona (se pregunta antes de reemplazarlos). */
  private edited3d = false
  /** Aviso al cambiar entre Espacio 3D y plano (lo define main.ts). */
  onSection: (() => void) | null = null

  // Plano
  private readonly geo = new Construction()
  private tool: Tool = 'point'
  private pending: string[] = []
  private board: HTMLElement
  private boardWin: BoardWindow = { xmin: -8, xmax: 8, ymin: -6, ymax: 6 }
  private readonly toolBar: HTMLElement
  private readonly hint: HTMLElement
  private readonly measures: HTMLElement
  private relationText = ''
  private dragging: { id: string | null; x: number; y: number; win: BoardWindow } | null = null
  private raf = 0
  /** Última construcción guardada en el cuaderno (para no marcar cambios falsos). */
  private lastSaved = '[]'

  constructor() {
    this.nav = h('nav', { class: 'alg-nav', role: 'tablist' })
    this.body = h('div', { class: 'geo-body' })

    // ----- 3D
    this.list3d = h('div', { class: 'obj3d-list' })
    this.info3d = h('div', { class: 'obj3d-info' })
    const num = (v: string, label: string) =>
      h('input', { class: 'num tiny', value: v, 'aria-label': label })
    this.range = {
      x0: num('-3', 'x mín'),
      x1: num('3', 'x máx'),
      y0: num('-3', 'y mín'),
      y1: num('3', 'y máx'),
    }
    for (const inp of Object.values(this.range))
      inp.addEventListener('change', () => {
        this.edited3d = true
        this.recompute3d()
      })
    this.equalBtn = h('button', {
      class: 'btn',
      title: 'Misma escala en los tres ejes (formas reales) o ejes ajustados a un cubo',
      onclick: () => {
        this.equal = !this.isEqual()
        this.recompute3d()
      },
    })
    this.view3d = new Interactive3D({
      objects: [],
      box: { min: [-3, -3, -3], max: [3, 3, 3] },
      view: { az: -35, el: 25, zoom: 1 },
    })
    const addBtns = (Object.keys(KIND_NAMES) as Kind3D[]).map((k) =>
      h(
        'button',
        {
          class: 'btn ghost small',
          onclick: () => {
            this.edited3d = true
            this.add3d(k)
          },
        },
        `+ ${KIND_NAMES[k].split(' ')[0]}`,
      ),
    )
    const views: Array<[string, number, number]> = [
      ['Isométrica', -35, 25],
      ['Superior', 0, 89],
      ['Frontal', 0, 0],
      ['Lateral', -90, 0],
    ]
    this.panel3d = h(
      'div',
      { class: 'geo3d' },
      h(
        'aside',
        { class: 'geo-side' },
        h('h3', {}, 'Objetos'),
        this.list3d,
        h('div', { class: 'add-grid' }, ...addBtns),
        h('h3', {}, 'Rango de las superficies'),
        h('div', { class: 'range-row' }, 'x de ', this.range.x0, ' a ', this.range.x1),
        h('div', { class: 'range-row' }, 'y de ', this.range.y0, ' a ', this.range.y1),
        h('h3', {}, 'Elementos'),
        this.info3d,
      ),
      h(
        'div',
        { class: 'geo-main' },
        h(
          'div',
          { class: 'graph-toolbar' },
          ...views.map(([label, az, el]) =>
            h(
              'button',
              {
                class: 'btn',
                'data-tour': 'views3d',
                onclick: () => this.view3d.setView({ az, el, zoom: 1 }),
              },
              label,
            ),
          ),
          this.equalBtn,
          h('span', { class: 'spacer' }),
          h('button', { class: 'btn', onclick: () => void this.copy3d() }, 'Copiar imagen'),
          h(
            'button',
            {
              class: 'btn primary',
              'data-tour': 'views3d',
              onclick: () => void this.notebook3d(),
            },
            '+ Cuaderno',
          ),
        ),
        this.view3d.el,
      ),
    )
    this.view3d.el.dataset['tour'] = 'plot3d'
    this.add3d('surface', 'x^{2}-y^{2}')
    // sen y cos dependen de DEG/RAD.
    state.on('angle', () => this.recompute3d())
    state.on('format', () => {
      this.recompute3d()
      this.draw()
    })

    // ----- Plano
    this.toolBar = h('div', { class: 'geo-tools' })
    this.hint = h('div', { class: 'geo-hint muted' })
    this.measures = h('div', { class: 'geo-measures' })
    this.board = h('div', { class: 'plot geo-board' })
    new ResizeObserver(() => this.draw()).observe(this.board)
    onThemeChange(() => this.draw())
    this.board.addEventListener('pointerdown', (e) => this.onDown(e))
    this.board.addEventListener('pointermove', (e) => this.onMove(e))
    this.board.addEventListener('pointerup', () => {
      if (this.dragging?.id) this.persist()
      this.dragging = null
    })
    // Al abrir un cuaderno (o empezar uno nuevo) se carga su construcción.
    state.on('loaded', () => {
      this.geo.load(sanitizeConstruction(state.notebook.geometry))
      this.pending = []
      this.relationText = ''
      this.lastSaved = JSON.stringify(this.geo.toJSON())
      this.draw()
    })
    this.board.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        const p = this.toWorld(e)
        const k = Math.exp(e.deltaY * 0.0015)
        const w = this.boardWin
        this.boardWin = {
          xmin: p.x - (p.x - w.xmin) * k,
          xmax: p.x + (w.xmax - p.x) * k,
          ymin: p.y - (p.y - w.ymin) * k,
          ymax: p.y + (w.ymax - p.y) * k,
        }
        this.draw()
      },
      { passive: false },
    )
    this.panelPlane = h(
      'div',
      { class: 'geo-plane' },
      h('div', { class: 'geo-main' }, this.toolBar, this.hint, this.board),
      h(
        'aside',
        { class: 'geo-side right' },
        h('h3', {}, 'Medidas y ecuaciones'),
        this.measures,
        h(
          'div',
          { class: 'row-buttons' },
          h('button', { class: 'btn', onclick: () => this.helpPlane() }, 'Ejemplos'),
          h('button', { class: 'btn', onclick: () => this.clear2d() }, 'Vaciar'),
          h(
            'button',
            { class: 'btn', 'data-tour': 'plane-save', onclick: () => void this.copy2d() },
            'Copiar imagen',
          ),
          h(
            'button',
            {
              class: 'btn primary',
              'data-tour': 'plane-save',
              onclick: () => void this.notebook2d(),
            },
            '+ Cuaderno',
          ),
        ),
      ),
    )
    this.setTool('point')
    this.el = h('section', { class: 'view geometry-view' }, this.nav, this.body)
    this.show('3d')
  }

  get is3D(): boolean {
    return this.section === '3d'
  }

  show(s: '3d' | 'plane'): void {
    this.section = s
    this.nav.replaceChildren(
      h(
        'button',
        { class: `alg-tab ${s === '3d' ? 'active' : ''}`, onclick: () => this.show('3d') },
        'Espacio 3D',
      ),
      h(
        'button',
        { class: `alg-tab ${s === 'plane' ? 'active' : ''}`, onclick: () => this.show('plane') },
        'Geometría en el plano',
      ),
      h('span', { class: 'spacer' }),
      h(
        'span',
        { class: 'help-group' },
        s === '3d'
          ? casesButton('space3d', (c) => this.loadExample3d(c))
          : casesButton('plane', (c) => this.loadExample2d(c)),
        helpButton(s === '3d' ? 'space3d' : 'plane', () =>
          s === '3d' ? this.help3d() : this.helpPlane(),
        ),
      ),
    )
    this.body.replaceChildren(s === '3d' ? this.panel3d : this.panelPlane)
    if (s === 'plane') requestAnimationFrame(() => this.draw())
    this.onSection?.()
  }

  // ================================================================ 3D

  private help3d(): void {
    openGuide(
      'space3d',
      EXAMPLES_3D.map((ex) => ({
        title: ex.title,
        hint: ex.hint,
        run: () => this.loadExample3d(ex),
      })),
    )
  }

  loadExample3d(ex: Omit<Example3D, 'title' | 'hint'>): boolean {
    if (
      this.edited3d &&
      this.rows.length &&
      !confirmLoss('¿Reemplazar los objetos 3D con el ejemplo?', 'lo que tienes en Espacio 3D')
    )
      return false
    const r = state.angle === 'deg' ? (ex.rangeDeg ?? ex.range) : ex.range
    this.range.x0.value = this.range.y0.value = String(-r)
    this.range.x1.value = this.range.y1.value = String(r)
    this.rows = []
    this.equal = null
    for (const o of ex.objects) this.add3d(o.kind, o.latex, o.params)
    this.view3d.setView({ az: -35, el: 25, zoom: 1 })
    this.edited3d = false
    return true
  }

  private add3d(kind: Kind3D, latex?: string, params: Record<string, string> = {}): void {
    if (this.rows.length >= 6) return toast('Máximo 6 objetos', 'error')
    const used = new Set(this.rows.map((r) => r.color))
    const row: Obj3DRow = {
      id: newId(),
      kind,
      color: COLORS.find((c) => !used.has(c)) ?? COLORS[0]!,
      inputs: new Map(),
      error: h('div', { class: 'fn-error' }),
      result: null,
    }
    const schedule = () => {
      this.edited3d = true
      clearTimeout(this.timer)
      this.timer = window.setTimeout(() => this.recompute3d(), 200)
    }
    if (kind === 'surface') {
      const mf = new MathfieldElement()
      mf.className = 'fn-field'
      mf.setAttribute('aria-label', 'z = f(x, y)')
      setupMathfield(mf)
      mf.value = latex ?? '\\sin\\left(x\\right)\\cos\\left(y\\right)'
      mf.addEventListener('input', schedule)
      row.field = mf
    } else {
      for (const [k, label, def] of PARAMS[kind]) {
        const inp = h('input', {
          class: 'num tiny',
          value: params[k] ?? def,
          'aria-label': label,
          title: label,
        })
        inp.addEventListener('input', schedule)
        row.inputs.set(k, inp)
      }
    }
    this.rows.push(row)
    this.render3dList()
    this.recompute3d()
  }

  private render3dList(): void {
    this.list3d.replaceChildren(
      ...this.rows.map((row, i) => {
        const del = h(
          'button',
          {
            class: 'icon-btn',
            title: 'Eliminar',
            onclick: () => (
              (this.rows = this.rows.filter((r) => r !== row)),
              this.render3dList(),
              this.recompute3d()
            ),
          },
          '✕',
        )
        const head = h(
          'div',
          { class: 'obj3d-head' },
          h('span', { class: 'swatch', style: `--c: ${row.color}` }),
          h('strong', {}, `${i + 1}. ${KIND_NAMES[row.kind]}`),
          del,
        )
        const body =
          row.kind === 'surface'
            ? h('div', { class: 'fn-row' }, h('span', { class: 'fn-label' }, 'z ='), row.field!)
            : h(
                'div',
                { class: 'param-grid' },
                ...[...row.inputs].map(([, inp]) =>
                  h('label', {}, inp.getAttribute('aria-label') ?? '', inp),
                ),
              )
        const hint =
          row.kind === 'plane'
            ? h('div', { class: 'muted small' }, 'a·x + b·y + c·z = d')
            : row.kind === 'line'
              ? h('div', { class: 'muted small' }, 'P + t·v, t ∈ [−3, 3]')
              : null
        return h('div', { class: 'obj3d' }, head, body, hint, row.error)
      }),
    )
  }

  private recompute3d(): void {
    const v = (inp: HTMLInputElement | undefined) =>
      inp ? state.calc.evaluateNumber(inp.value || '0') : 0
    let x0: number
    let x1: number
    let y0: number
    let y1: number
    try {
      x0 = v(this.range.x0)
      x1 = v(this.range.x1)
      y0 = v(this.range.y0)
      y1 = v(this.range.y1)
    } catch {
      return toast('Rango no válido', 'error')
    }
    // Primero todo menos los planos (que se recortan a la caja de los demás).
    for (const row of this.rows) {
      row.error.textContent = ''
      row.result = null
      if (row.kind === 'plane') continue
      try {
        const g = (k: string) => v(row.inputs.get(k))
        switch (row.kind) {
          case 'surface': {
            const expr = state.calc.translate(row.field!.value.replace(/^\s*z\s*=/, ''))
            const fxy = state.calc.compileWith(expr)
            const label = `z = ${prettyExpr(expr)}`
            row.result = space3d.surface(
              (x, y) => {
                try {
                  return fxy({ x, y })
                } catch {
                  return NaN
                }
              },
              x0,
              x1,
              y0,
              y1,
              row.color,
              label,
            )
            break
          }
          case 'sphere':
            row.result = space3d.sphere([g('x0'), g('y0'), g('z0')], g('r'), row.color, 'Esfera')
            break
          case 'cylinder':
            row.result = space3d.cylinder(
              [g('x0'), g('y0'), g('z0')],
              g('r'),
              g('h'),
              row.color,
              'Cilindro',
            )
            break
          case 'cone':
            row.result = space3d.cone(
              [g('x0'), g('y0'), g('z0')],
              g('r'),
              g('h'),
              row.color,
              'Cono',
            )
            break
          case 'line':
            row.result = space3d.line3(
              [g('px'), g('py'), g('pz')],
              [g('vx'), g('vy'), g('vz')],
              -3,
              3,
              row.color,
              'Recta',
            )
            break
        }
      } catch (err) {
        row.error.textContent = errorText(err instanceof Error ? err.message : '')
      }
    }
    const solid = this.rows.filter((r) => r.result).map((r) => r.result!)
    let box = solid.length ? space3d.boundingBox(solid) : { min: [x0, y0, -3], max: [x1, y1, 3] }
    if (!solid.length)
      box = {
        min: [Math.min(x0, -3), Math.min(y0, -3), -3],
        max: [Math.max(x1, 3), Math.max(y1, 3), 3],
      } as space3d.Box3
    for (const row of this.rows.filter((r) => r.kind === 'plane')) {
      try {
        const g = (k: string) => v(row.inputs.get(k))
        const [a, b, c, d] = [g('a'), g('b'), g('c'), g('d')]
        row.result = space3d.plane(
          a,
          b,
          c,
          d,
          box as space3d.Box3,
          row.color,
          `Plano ${space3d.linearCombo([a, b, c], ['x', 'y', 'z'])} = ${d}`,
        )
      } catch (err) {
        row.error.textContent = errorText(err instanceof Error ? err.message : '')
      }
    }
    const objects = this.rows.filter((r) => r.result).map((r) => r.result!)
    const equal = this.isEqual()
    this.equalBtn.textContent = equal ? 'Ejes 1:1:1 ✓' : 'Ejes 1:1:1'
    this.view3d.update({
      ...this.view3d.current,
      objects,
      box: box as space3d.Box3,
      view: { ...this.view3d.current.view, equal },
    })
    this.info3d.replaceChildren(
      ...objects.flatMap((o) =>
        o.info.map((i) =>
          h('div', { class: 'info-line' }, h('span', { class: 'muted' }, `${i.label}: `), i.text),
        ),
      ),
    )
  }

  private isEqual(): boolean {
    return this.equal ?? !this.rows.some((r) => r.kind === 'surface')
  }

  private async png3d(): Promise<{ svg: string; png: string }> {
    const svg = render3d(this.view3d.current, EXPORT_W, EXPORT_H, { legend: true })
    return { svg, png: await svgToPng(svg, EXPORT_W, EXPORT_H, 2.5) }
  }

  private async copy3d(): Promise<void> {
    await window.calc.copyImage((await this.png3d()).png)
    toast('Imagen copiada')
  }

  private async notebook3d(): Promise<void> {
    const objs = this.rows.filter((r) => r.result)
    if (!objs.length) return toast('No hay objetos', 'error')
    const { svg, png } = await this.png3d()
    const b = this.view3d.current.box
    const block: GraphBlock = {
      id: newId(),
      type: 'graph',
      title: `Representación 3D: ${objs.map((r) => KIND_NAMES[r.kind].split(' ')[0]).join(', ')}`,
      functions: [],
      window: { xmin: b.min[0], xmax: b.max[0], ymin: b.min[1], ymax: b.max[1] },
      svg,
      png,
      width: EXPORT_W,
      height: EXPORT_H,
      results: objs.flatMap((r) => r.result!.info.map((i) => ({ label: i.label, text: i.text }))),
      angle: state.angle,
    }
    state.addBlock(block)
    toast('Gráfica 3D añadida al cuaderno')
  }

  // ================================================================ plano

  private setTool(t: Tool): void {
    this.tool = t
    this.pending = []
    this.relationText = ''
    this.toolBar.replaceChildren(
      ...TOOLS.map(([id, label, tip]) =>
        h(
          'button',
          {
            class: `alg-tab ${id === t ? 'active' : ''}`,
            title: tip,
            onclick: () => this.setTool(id),
          },
          label,
        ),
      ),
    )
    this.hint.textContent = TOOLS.find(([id]) => id === t)![2]
    this.board.style.cursor = t === 'move' ? 'grab' : 'crosshair'
    this.draw()
  }

  private boardSize(): { W: number; H: number } {
    const r = this.board.getBoundingClientRect()
    return { W: Math.max(100, r.width), H: Math.max(100, r.height) }
  }

  /** Mantiene la misma escala en x e y (las circunferencias deben verse redondas). */
  private fixAspect(): void {
    const { W, H } = this.boardSize()
    const w = this.boardWin
    const cy = (w.ymin + w.ymax) / 2
    const half = ((w.xmax - w.xmin) * H) / W / 2
    this.boardWin = { ...w, ymin: cy - half, ymax: cy + half }
  }

  private toWorld(e: { clientX: number; clientY: number }): P2 {
    const r = this.board.getBoundingClientRect()
    const w = this.boardWin
    return {
      x: w.xmin + ((e.clientX - r.left) / r.width) * (w.xmax - w.xmin),
      y: w.ymax - ((e.clientY - r.top) / r.height) * (w.ymax - w.ymin),
    }
  }

  private pxPerUnit(): number {
    return this.boardSize().W / (this.boardWin.xmax - this.boardWin.xmin)
  }

  /** Objeto bajo el cursor (prioridad a los puntos). */
  private hit(p: P2, filter?: (v: GeoValue) => boolean): string | null {
    const tol = 9 / this.pxPerUnit()
    let best: { id: string; d: number } | null = null
    const consider = (id: string, d: number) => {
      if (d <= tol && (!best || d < best.d)) best = { id, d }
    }
    for (const o of this.geo.objects) {
      const v = this.geo.value(o.def.id)
      if (v.type === 'point' && (!filter || filter(v)))
        consider(o.def.id, Math.hypot(v.p.x - p.x, v.p.y - p.y) * 0.6)
    }
    if (best) return (best as { id: string }).id
    for (const o of this.geo.objects) {
      const v = this.geo.value(o.def.id)
      if (filter && !filter(v)) continue
      if (v.type === 'line') {
        const dl = Math.hypot(v.d.x, v.d.y)
        let t = ((p.x - v.p.x) * v.d.x + (p.y - v.p.y) * v.d.y) / (dl * dl)
        if (v.segment) t = Math.max(0, Math.min(1, t))
        consider(o.def.id, Math.hypot(v.p.x + t * v.d.x - p.x, v.p.y + t * v.d.y - p.y))
      } else if (v.type === 'circle') {
        consider(o.def.id, Math.abs(Math.hypot(p.x - v.c.x, p.y - v.c.y) - v.r))
      }
    }
    return best ? (best as { id: string }).id : null
  }

  /** Punto existente bajo el cursor o uno nuevo (con ajuste a la cuadrícula de 0.5). */
  private pointAt(p: P2): string {
    const existing = this.hit(p, (v) => v.type === 'point')
    if (existing && this.geo.value(existing).type === 'point') return existing
    const snap = (v: number) =>
      Math.abs(v * 2 - Math.round(v * 2)) * this.pxPerUnit() < 12
        ? Math.round(v * 2) / 2
        : Number(v.toFixed(2))
    const id = newId()
    this.geo.add({ id, kind: 'point', x: snap(p.x), y: snap(p.y) })
    return id
  }

  private onDown(e: PointerEvent): void {
    const p = this.toWorld(e)
    try {
      this.board.setPointerCapture(e.pointerId)
    } catch {
      /* puntero no capturable (p. ej. eventos sintéticos) */
    }
    const add = (def: GeoDef) => {
      try {
        this.geo.add(def)
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Error', 'error')
      }
    }
    const isLine = (v: GeoValue) => v.type === 'line'
    const isCurve = (v: GeoValue) => v.type === 'line' || v.type === 'circle'
    switch (this.tool) {
      case 'move': {
        const id = this.hit(p, (v) => v.type === 'point')
        const free = id && this.geo.get(id)?.def.kind === 'point' ? id : null
        this.dragging = { id: free, x: e.clientX, y: e.clientY, win: { ...this.boardWin } }
        break
      }
      case 'point':
        this.pointAt(p)
        break
      case 'segment':
      case 'line':
      case 'midpoint':
      case 'circle':
      case 'angle': {
        this.pending.push(this.pointAt(p))
        const need = this.tool === 'angle' ? 3 : 2
        if (this.pending.length === need) {
          const [a, b, c] = this.pending as [string, string, string]
          if (this.tool === 'angle') add({ id: newId(), kind: 'angle', a, vertex: b, b: c })
          else if (this.tool === 'circle')
            add({ id: newId(), kind: 'circle', center: a, through: b })
          else add({ id: newId(), kind: this.tool, a, b } as GeoDef)
          this.pending = []
        }
        break
      }
      case 'polygon': {
        const id = this.pointAt(p)
        if (this.pending.length >= 3 && id === this.pending[0]) {
          add({ id: newId(), kind: 'polygon', pts: [...this.pending] })
          this.pending = []
        } else if (!this.pending.includes(id)) this.pending.push(id)
        break
      }
      case 'parallel':
      case 'perpendicular': {
        if (!this.pending.length) {
          const l = this.hit(p, isLine)
          if (l && this.geo.value(l).type === 'line') this.pending.push(l)
          else toast('Elige primero una recta o un segmento', 'error')
        } else {
          add({ id: newId(), kind: this.tool, line: this.pending[0]!, through: this.pointAt(p) })
          this.pending = []
        }
        break
      }
      case 'intersection':
      case 'relation': {
        const o = this.hit(p, this.tool === 'relation' ? isLine : isCurve)
        if (!o || this.geo.value(o).type === 'point')
          return toast('Elige una recta, segmento o circunferencia', 'error')
        if (!this.pending.includes(o)) this.pending.push(o)
        if (this.pending.length === 2) {
          const [a, b] = this.pending as [string, string]
          if (this.tool === 'relation') {
            const la = this.geo.get(a)!.label
            const lb = this.geo.get(b)!.label
            this.relationText = `${la} y ${lb}: ${lineRelation(this.geo.value(a), this.geo.value(b))}`
          } else {
            const both = this.geo.value(a).type === 'circle' || this.geo.value(b).type === 'circle'
            add({ id: newId(), kind: 'intersection', a, b, which: 0 })
            if (both) add({ id: newId(), kind: 'intersection', a, b, which: 1 })
          }
          this.pending = []
        }
        break
      }
      case 'delete': {
        const o = this.hit(p)
        if (o) this.geo.remove(o)
        break
      }
    }
    if (this.tool !== 'move') this.persist()
    this.draw()
  }

  /** Guarda la construcción en el cuaderno si cambió. */
  private persist(): void {
    const json = JSON.stringify(this.geo.toJSON())
    if (json === this.lastSaved) return
    this.lastSaved = json
    state.notebook.geometry = this.geo.toJSON() as NonNullable<typeof state.notebook.geometry>
    state.dirty = true
    state.emit('view')
  }

  private onMove(e: PointerEvent): void {
    if (!this.dragging) return
    if (this.dragging.id) {
      const p = this.toWorld(e)
      const snap = (v: number) =>
        Math.abs(v * 2 - Math.round(v * 2)) * this.pxPerUnit() < 8
          ? Math.round(v * 2) / 2
          : Number(v.toFixed(2))
      this.geo.move(this.dragging.id, snap(p.x), snap(p.y))
    } else {
      const { W, H } = this.boardSize()
      const w = this.dragging.win
      const dx = ((e.clientX - this.dragging.x) / W) * (w.xmax - w.xmin)
      const dy = ((e.clientY - this.dragging.y) / H) * (w.ymax - w.ymin)
      this.boardWin = { xmin: w.xmin - dx, xmax: w.xmax - dx, ymin: w.ymin + dy, ymax: w.ymax + dy }
    }
    this.draw()
  }

  private scene2d(): Scene {
    const scene: Scene = {
      window: this.boardWin,
      functions: [],
      markers: [],
      lines: [],
      shade: null,
      curves: [],
      segs: [],
      polys: [],
      dots: [],
    }
    const color = (i: number) => COLORS[i % COLORS.length]!
    this.geo.objects.forEach((o, i) => {
      const v = this.geo.value(o.def.id)
      const sel = this.pending.includes(o.def.id)
      switch (v.type) {
        case 'line':
          if (v.segment)
            scene.segs!.push({
              x1: v.segment[0].x,
              y1: v.segment[0].y,
              x2: v.segment[1].x,
              y2: v.segment[1].y,
              color: sel ? '#d29922' : color(i),
              width: sel ? 3.5 : 2.2,
            })
          else if (Math.abs(v.d.x) < 1e-12)
            scene.lines.push({
              slope: null,
              intercept: 0,
              x0: v.p.x,
              color: sel ? '#d29922' : color(i),
              dashed: false,
            })
          else {
            const m = v.d.y / v.d.x
            scene.lines.push({
              slope: m,
              intercept: v.p.y - m * v.p.x,
              color: sel ? '#d29922' : color(i),
              dashed: false,
            })
          }
          break
        case 'circle': {
          const pts = Array.from({ length: 181 }, (_, k) => ({
            x: v.c.x + v.r * Math.cos((2 * Math.PI * k) / 180),
            y: v.c.y + v.r * Math.sin((2 * Math.PI * k) / 180),
          }))
          scene.curves!.push({ segments: [pts], color: sel ? '#d29922' : color(i), label: '' })
          break
        }
        case 'polygon':
          scene.polys!.push({ pts: v.pts, color: color(i) })
          break
        case 'angle': {
          const r = 0.6 * (12 / this.pxPerUnit()) * 3
          const a0 = Math.atan2(v.a.y - v.v.y, v.a.x - v.v.x)
          let a1 = Math.atan2(v.b.y - v.v.y, v.b.x - v.v.x)
          let sweep = a1 - a0
          while (sweep <= -Math.PI) sweep += 2 * Math.PI
          while (sweep > Math.PI) sweep -= 2 * Math.PI
          a1 = a0 + sweep
          const pts = Array.from({ length: 31 }, (_, k) => {
            const t = a0 + ((a1 - a0) * k) / 30
            return { x: v.v.x + r * Math.cos(t), y: v.v.y + r * Math.sin(t) }
          })
          scene.curves!.push({ segments: [pts], color: '#8250df', label: '' })
          const mid = (a0 + a1) / 2
          scene.markers.push({
            x: v.v.x + r * 1.6 * Math.cos(mid),
            y: v.v.y + r * 1.6 * Math.sin(mid),
            label: `${o.label} = ${fmt(v.deg, 5)}°`,
            color: '#8250df',
          })
          break
        }
      }
    })
    for (const o of this.geo.objects) {
      const v = this.geo.value(o.def.id)
      if (v.type !== 'point') continue
      const free = o.def.kind === 'point'
      scene.markers.push({
        x: v.p.x,
        y: v.p.y,
        label: o.label,
        color: this.pending.includes(o.def.id) ? '#d29922' : free ? '#0969da' : '#24292f',
      })
    }
    return scene
  }

  private draw(): void {
    if (this.section !== 'plane') return
    cancelAnimationFrame(this.raf)
    this.raf = requestAnimationFrame(() => {
      this.fixAspect()
      const { W, H } = this.boardSize()
      this.board.innerHTML = renderSvg(this.scene2d(), Math.round(W), Math.round(H), {
        legend: false,
        palette: screenPalette(),
      })
      const ms = this.geo.measurements()
      this.measures.replaceChildren(
        ...(this.relationText ? [h('div', { class: 'relation' }, this.relationText)] : []),
        ...(ms.length
          ? ms.map((m) => h('div', { class: 'info-line' }, h('strong', {}, `${m.label}: `), m.text))
          : [h('p', { class: 'muted' }, 'Elige una herramienta y haz clic en la cuadrícula.')]),
      )
    })
  }

  private helpPlane(): void {
    openGuide('plane', [
      {
        title: 'Triángulo rectángulo',
        hint: 'Con su circunferencia y su ángulo recto. Mueve el punto C y mira las medidas.',
        run: () =>
          this.loadExample2d([
            { id: 'A', kind: 'point', x: -3, y: -2 },
            { id: 'B', kind: 'point', x: 3, y: -2 },
            { id: 'C', kind: 'point', x: -3, y: 2.5 },
            { id: 'T', kind: 'polygon', pts: ['A', 'B', 'C'] },
            { id: 'h', kind: 'segment', a: 'B', b: 'C' },
            { id: 'M', kind: 'midpoint', a: 'B', b: 'C' },
            { id: 'cc', kind: 'circle', center: 'M', through: 'A' },
            { id: 'ang', kind: 'angle', a: 'B', vertex: 'A', b: 'C' },
          ]),
      },
      {
        title: 'Rectas paralelas y perpendiculares',
        hint: 'Mueve A o B: la paralela y la perpendicular por C se ajustan solas.',
        run: () =>
          this.loadExample2d([
            { id: 'A', kind: 'point', x: -4, y: -2 },
            { id: 'B', kind: 'point', x: 3, y: 0 },
            { id: 'C', kind: 'point', x: 1, y: 3 },
            { id: 'r', kind: 'line', a: 'A', b: 'B' },
            { id: 'p', kind: 'parallel', line: 'r', through: 'C' },
            { id: 'q', kind: 'perpendicular', line: 'r', through: 'C' },
          ]),
      },
    ])
  }

  private loadExample2d(defs: GeoDef[]): boolean {
    if (
      this.geo.objects.length &&
      !confirmLoss('¿Reemplazar la construcción con el ejemplo?', 'tu construcción')
    )
      return false
    this.geo.load([])
    for (const d of defs) this.geo.add(d)
    this.boardWin = { xmin: -8, xmax: 8, ymin: -6, ymax: 6 }
    this.setTool('move')
    this.persist()
    this.draw()
    return true
  }

  private clear2d(): void {
    if (
      this.geo.objects.length &&
      !confirmLoss('¿Vaciar la construcción?', 'todo lo que has dibujado')
    )
      return
    this.geo.load([])
    this.pending = []
    this.relationText = ''
    this.persist()
    this.draw()
  }

  private async png2d(): Promise<{ svg: string; png: string }> {
    // Exportar con la misma escala en ambos ejes.
    const w = this.boardWin
    const cy = (w.ymin + w.ymax) / 2
    const half = ((w.xmax - w.xmin) * EXPORT_H) / EXPORT_W / 2
    const scene = { ...this.scene2d(), window: { ...w, ymin: cy - half, ymax: cy + half } }
    const svg = renderSvg(scene, EXPORT_W, EXPORT_H, { legend: false })
    return { svg, png: await svgToPng(svg, EXPORT_W, EXPORT_H, 2.5) }
  }

  private async copy2d(): Promise<void> {
    await window.calc.copyImage((await this.png2d()).png)
    toast('Imagen copiada')
  }

  private async notebook2d(): Promise<void> {
    if (!this.geo.objects.length) return toast('No hay construcciones', 'error')
    const { svg, png } = await this.png2d()
    const results: ResultLine[] = this.geo
      .measurements()
      .map((m) => ({ label: m.label, text: m.text }))
    if (this.relationText) results.unshift({ label: 'Relación', text: this.relationText })
    state.addBlock({
      id: newId(),
      type: 'graph',
      title: 'Construcción geométrica',
      functions: [],
      window: { ...this.boardWin },
      svg,
      png,
      width: EXPORT_W,
      height: EXPORT_H,
      results,
      angle: state.angle,
    })
    toast('Construcción añadida al cuaderno')
  }
}
