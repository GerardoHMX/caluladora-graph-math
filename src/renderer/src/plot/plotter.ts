/**
 * Graficador SVG. La misma función genera la vista en pantalla y el SVG para exportar,
 * así lo que se ve es exactamente lo que va al cuaderno, Word o Excel.
 */
import { formatNumber, sampleForPlot, type RealFn } from '@engine/index'
import type { PlotWindow } from '../../../notebook/model'
import { LIGHT_PALETTE, onThemeChange, screenPalette, type PlotPalette } from '../theme'

export interface PlotItem {
  f: RealFn
  color: string
  label: string
}

export interface Marker {
  x: number
  y: number
  label: string
  color: string
}

/** Recta y = slope·x + intercept, o vertical x = x0 si slope es null. */
export interface LineItem {
  slope: number | null
  intercept: number
  x0?: number
  color: string
  dashed: boolean
}

export interface Shade {
  f: RealFn
  a: number
  b: number
  color: string
}

/** Curva ya muestreada (paramétricas, polares, cónicas, regresiones). */
export interface CurveItem {
  segments: Array<Array<{ x: number; y: number }>>
  color: string
  label: string
  dashed?: boolean
}

/** Rectángulo en coordenadas del gráfico (barras de histograma, cajas). */
export interface RectItem {
  x0: number
  x1: number
  y0: number
  y1: number
  color: string
  opacity?: number
}

/** Segmento (bigotes y mediana del diagrama de caja). */
export interface SegItem {
  x1: number
  y1: number
  x2: number
  y2: number
  color: string
  width?: number
}

/** Punto de datos (dispersión). */
export interface DotItem {
  x: number
  y: number
  color: string
}

export interface Scene {
  window: PlotWindow
  functions: PlotItem[]
  markers: Marker[]
  lines: LineItem[]
  shade: Shade | null
  curves?: CurveItem[]
  rects?: RectItem[]
  segs?: SegItem[]
  dots?: DotItem[]
  /** Polígonos rellenos (geometría). */
  polys?: Array<{ pts: Array<{ x: number; y: number }>; color: string; opacity?: number }>
  /** Ocultar el eje/etiquetas Y (p. ej. diagrama de caja). */
  hideY?: boolean
}

const FONT = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'

/** Paso «bonito» (1, 2, 5 × 10ⁿ) para unas `target` divisiones. */
export function niceStep(range: number, target = 8): number {
  const raw = range / target
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = raw / mag
  const nice = norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10
  return nice * mag
}

function tickLabel(v: number, step: number): string {
  const decimals = Math.max(
    0,
    -Math.floor(Math.log10(step)) +
      (step / Math.pow(10, Math.floor(Math.log10(step))) === 2.5 ? 1 : 0),
  )
  const r = Number(v.toFixed(Math.min(10, decimals)))
  if (Math.abs(r) >= 1e6 || (Math.abs(r) < 1e-4 && r !== 0)) return formatNumber(r, 3).text
  return r.toString().replace('-', '−')
}

function esc(s: string): string {
  return s.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!,
  )
}

/** Genera el SVG completo de la escena. */
export function renderSvg(
  scene: Scene,
  width: number,
  height: number,
  opts: { legend: boolean; palette?: PlotPalette },
): string {
  const pal = opts.palette ?? LIGHT_PALETTE
  /** Los grises/negros neutros de la paleta clara se adaptan al tema; los colores de datos no. */
  const neutral: Record<string, string> = {
    '#24292f': pal.text,
    '#57606a': pal.axis,
    '#8c959f': pal.axis,
  }
  const col = (c: string) => neutral[c.toLowerCase()] ?? pal.dataColors?.[c.toLowerCase()] ?? c
  const { xmin, xmax, ymin, ymax } = scene.window
  const W = width
  const H = height
  const px = (x: number) => ((x - xmin) / (xmax - xmin)) * W
  const py = (y: number) => H - ((y - ymin) / (ymax - ymin)) * H
  const f2 = (n: number) => n.toFixed(2)
  const parts: string[] = []

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family='${FONT}'>`,
    `<rect width="${W}" height="${H}" fill="${pal.bg}"/>`,
    `<clipPath id="clip"><rect width="${W}" height="${H}"/></clipPath>`,
  )

  // Cuadrícula
  const sx = niceStep(xmax - xmin, Math.max(4, Math.round(W / 90)))
  const sy = niceStep(ymax - ymin, Math.max(4, Math.round(H / 70)))
  const grid: string[] = []
  const minor: string[] = []
  for (let x = Math.ceil(xmin / sx) * sx; x <= xmax; x += sx) {
    grid.push(`M${f2(px(x))} 0V${H}`)
    minor.push(`M${f2(px(x + sx / 2))} 0V${H}`)
  }
  for (let y = Math.ceil(ymin / sy) * sy; y <= ymax; y += sy) {
    grid.push(`M0 ${f2(py(y))}H${W}`)
    minor.push(`M0 ${f2(py(y + sy / 2))}H${W}`)
  }
  parts.push(`<path d="${minor.join('')}" stroke="${pal.gridMinor}" stroke-width="1"/>`)
  parts.push(`<path d="${grid.join('')}" stroke="${pal.grid}" stroke-width="1"/>`)

  // Ejes
  const ax = Math.min(Math.max(py(0), 0), H)
  const ay = Math.min(Math.max(px(0), 0), W)
  parts.push(
    scene.hideY
      ? `<path d="M0 ${f2(H - 1)}H${W}" stroke="${pal.axis}" stroke-width="1.3"/>`
      : `<path d="M0 ${f2(ax)}H${W}M${f2(ay)} 0V${H}" stroke="${pal.axis}" stroke-width="1.3"/>`,
  )

  // Etiquetas de los ejes
  const labels: string[] = []
  const halo = `paint-order="stroke" stroke="${pal.halo}" stroke-width="3" stroke-linejoin="round"`
  const xLabelY = scene.hideY ? H - 6 : ax > H - 18 ? ax - 6 : ax + 14
  for (let x = Math.ceil(xmin / sx) * sx; x <= xmax; x += sx) {
    if (Math.abs(x) < sx / 2 || px(x) < 12 || px(x) > W - 12) continue
    labels.push(
      `<text x="${f2(px(x))}" y="${f2(xLabelY)}" text-anchor="middle" ${halo}>${tickLabel(x, sx)}</text>`,
    )
  }
  const yLabelLeft = ay > W - 40
  for (let y = Math.ceil(ymin / sy) * sy; y <= ymax && !scene.hideY; y += sy) {
    if (Math.abs(y) < sy / 2 || py(y) < 10 || py(y) > H - 8) continue
    const lx = yLabelLeft ? ay - 5 : ay + 5
    labels.push(
      `<text x="${f2(lx)}" y="${f2(py(y) + 4)}" text-anchor="${yLabelLeft ? 'end' : 'start'}" ${halo}>${tickLabel(y, sy)}</text>`,
    )
  }
  if (px(0) >= 0 && px(0) <= W && py(0) >= 0 && py(0) <= H) {
    labels.push(
      `<text x="${f2(px(0) - 5)}" y="${f2(py(0) + 14)}" text-anchor="end" ${halo}>0</text>`,
    )
  }
  parts.push(`<g font-size="11" fill="${pal.label}">${labels.join('')}</g>`)

  parts.push('<g clip-path="url(#clip)">')

  // Área sombreada (integral)
  if (scene.shade) {
    const { f, a, b, color } = scene.shade
    const n = 200
    const pts: string[] = [`${f2(px(a))},${f2(py(0))}`]
    for (let i = 0; i <= n; i++) {
      const x = a + ((b - a) * i) / n
      const y = f(x)
      if (Number.isFinite(y))
        pts.push(
          `${f2(px(x))},${f2(py(Math.max(ymin - (ymax - ymin), Math.min(ymax + (ymax - ymin), y))))}`,
        )
    }
    pts.push(`${f2(px(b))},${f2(py(0))}`)
    parts.push(
      `<polygon points="${pts.join(' ')}" fill="${col(color)}" fill-opacity="0.22" stroke="none"/>`,
    )
  }

  // Barras y cajas
  for (const r of scene.rects ?? []) {
    const x = Math.min(px(r.x0), px(r.x1))
    const y = Math.min(py(r.y0), py(r.y1))
    const w = Math.abs(px(r.x1) - px(r.x0))
    const hgt = Math.abs(py(r.y1) - py(r.y0))
    parts.push(
      `<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(hgt)}" fill="${col(r.color)}" fill-opacity="${r.opacity ?? 0.55}" stroke="${col(r.color)}" stroke-width="1.2"/>`,
    )
  }

  // Polígonos
  for (const pg of scene.polys ?? []) {
    parts.push(
      `<polygon points="${pg.pts.map((p) => `${f2(px(p.x))},${f2(py(p.y))}`).join(' ')}" fill="${col(pg.color)}" fill-opacity="${pg.opacity ?? 0.18}" stroke="${col(pg.color)}" stroke-width="1.8"/>`,
    )
  }

  // Rectas (tangente, normal)
  for (const l of scene.lines) {
    const dash = l.dashed ? ' stroke-dasharray="6 4"' : ''
    if (l.slope === null) {
      const x = px(l.x0 ?? 0)
      parts.push(`<path d="M${f2(x)} 0V${H}" stroke="${col(l.color)}" stroke-width="1.6"${dash}/>`)
    } else {
      const y1 = l.slope * xmin + l.intercept
      const y2 = l.slope * xmax + l.intercept
      parts.push(
        `<path d="M0 ${f2(py(y1))}L${W} ${f2(py(y2))}" stroke="${col(l.color)}" stroke-width="1.6"${dash}/>`,
      )
    }
  }

  // Funciones
  const samples = Math.max(200, Math.min(1600, Math.round(W)))
  for (const item of scene.functions) {
    const segs = sampleForPlot(item.f, xmin, xmax, ymin, ymax, samples)
    const d = segs
      .map((seg) =>
        seg.map((p, i) => `${i === 0 ? 'M' : 'L'}${f2(px(p.x))} ${f2(py(p.y))}`).join(''),
      )
      .join('')
    if (d)
      parts.push(
        `<path d="${d}" fill="none" stroke="${col(item.color)}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`,
      )
  }

  // Curvas muestreadas
  for (const c of scene.curves ?? []) {
    const d = c.segments
      .map((seg) =>
        seg.map((p, i) => `${i === 0 ? 'M' : 'L'}${f2(px(p.x))} ${f2(py(p.y))}`).join(''),
      )
      .join('')
    if (d) {
      const dash = c.dashed ? ' stroke-dasharray="6 4"' : ''
      parts.push(
        `<path d="${d}" fill="none" stroke="${col(c.color)}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"${dash}/>`,
      )
    }
  }

  // Segmentos
  for (const sg of scene.segs ?? []) {
    parts.push(
      `<path d="M${f2(px(sg.x1))} ${f2(py(sg.y1))}L${f2(px(sg.x2))} ${f2(py(sg.y2))}" stroke="${col(sg.color)}" stroke-width="${sg.width ?? 1.6}"/>`,
    )
  }

  // Puntos de datos
  for (const d of scene.dots ?? []) {
    parts.push(
      `<circle cx="${f2(px(d.x))}" cy="${f2(py(d.y))}" r="3.6" fill="${col(d.color)}" fill-opacity="0.85" stroke="${pal.halo}" stroke-width="1"/>`,
    )
  }

  // Puntos destacados
  for (const m of scene.markers) {
    const x = px(m.x)
    const y = py(m.y)
    if (x < -10 || x > W + 10 || y < -10 || y > H + 10) continue
    parts.push(
      `<circle cx="${f2(x)}" cy="${f2(y)}" r="4.5" fill="${col(m.color)}" stroke="${pal.halo}" stroke-width="1.5"/>`,
    )
    const anchor = x > W - 120 ? 'end' : 'start'
    const tx = anchor === 'end' ? x - 8 : x + 8
    const ty = y < 20 ? y + 18 : y - 8
    parts.push(
      `<text x="${f2(tx)}" y="${f2(ty)}" font-size="12" font-weight="600" fill="${pal.text}" text-anchor="${anchor}" ${halo}>${esc(m.label)}</text>`,
    )
  }
  parts.push('</g>')

  // Leyenda
  const legendItems = [
    ...scene.functions.map((f) => ({ label: f.label, color: f.color })),
    ...(scene.curves ?? []).filter((c) => c.label).map((c) => ({ label: c.label, color: c.color })),
  ]
  if (opts.legend && legendItems.length) {
    const lineH = 18
    const boxW = Math.min(
      W - 20,
      16 + Math.max(...legendItems.map((f) => f.label.length)) * 7.2 + 26,
    )
    const boxH = 10 + legendItems.length * lineH
    parts.push(`<g transform="translate(10,10)">`)
    parts.push(
      `<rect width="${f2(boxW)}" height="${boxH}" rx="6" fill="${pal.legendBg}" fill-opacity="0.92" stroke="${pal.border}"/>`,
    )
    legendItems.forEach((f, i) => {
      const y = 5 + i * lineH + lineH / 2
      parts.push(
        `<path d="M10 ${y}H28" stroke="${col(f.color)}" stroke-width="3" stroke-linecap="round"/>`,
      )
      parts.push(
        `<text x="36" y="${y + 4}" font-size="12.5" fill="${pal.text}">${esc(f.label)}</text>`,
      )
    })
    parts.push('</g>')
  }

  parts.push(`<rect width="${W}" height="${H}" fill="none" stroke="${pal.border}"/>`)
  parts.push('</svg>')
  return parts.join('')
}

/** Vista interactiva: arrastrar para desplazar, rueda/pellizco para zoom, coordenadas al pasar. */
export class InteractivePlot {
  readonly el: HTMLElement
  private readonly canvas: HTMLElement
  private readonly readout: HTMLElement
  private scene: Scene
  private drag: { x: number; y: number; win: PlotWindow } | null = null
  private raf = 0

  constructor(
    scene: Scene,
    private readonly onWindowChange: (w: PlotWindow) => void,
  ) {
    this.scene = scene
    this.el = document.createElement('div')
    this.el.className = 'plot'
    this.canvas = document.createElement('div')
    this.canvas.className = 'plot-canvas'
    this.readout = document.createElement('div')
    this.readout.className = 'plot-readout'
    this.el.append(this.canvas, this.readout)

    new ResizeObserver(() => this.schedule()).observe(this.el)
    onThemeChange(() => this.schedule())

    this.el.addEventListener('pointerdown', (e) => {
      this.el.setPointerCapture(e.pointerId)
      this.drag = { x: e.clientX, y: e.clientY, win: { ...this.scene.window } }
      this.el.classList.add('dragging')
    })
    this.el.addEventListener('pointerup', () => {
      this.drag = null
      this.el.classList.remove('dragging')
    })
    this.el.addEventListener('pointermove', (e) => {
      const r = this.el.getBoundingClientRect()
      const { xmin, xmax, ymin, ymax } = this.drag ? this.drag.win : this.scene.window
      const dx = ((e.clientX - (this.drag?.x ?? 0)) / r.width) * (xmax - xmin)
      const dy = ((e.clientY - (this.drag?.y ?? 0)) / r.height) * (ymax - ymin)
      if (this.drag) {
        this.setWindow({ xmin: xmin - dx, xmax: xmax - dx, ymin: ymin + dy, ymax: ymax + dy })
      }
      const w = this.scene.window
      const x = w.xmin + ((e.clientX - r.left) / r.width) * (w.xmax - w.xmin)
      const y = w.ymax - ((e.clientY - r.top) / r.height) * (w.ymax - w.ymin)
      this.readout.textContent = `x = ${formatNumber(x, 4).text}   y = ${formatNumber(y, 4).text}`
    })
    this.el.addEventListener('pointerleave', () => {
      this.readout.textContent = ''
    })
    this.el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        const r = this.el.getBoundingClientRect()
        const w = this.scene.window
        const cx = w.xmin + ((e.clientX - r.left) / r.width) * (w.xmax - w.xmin)
        const cy = w.ymax - ((e.clientY - r.top) / r.height) * (w.ymax - w.ymin)
        const k = Math.exp(e.deltaY * 0.0015)
        this.setWindow({
          xmin: cx - (cx - w.xmin) * k,
          xmax: cx + (w.xmax - cx) * k,
          ymin: cy - (cy - w.ymin) * k,
          ymax: cy + (w.ymax - cy) * k,
        })
      },
      { passive: false },
    )
  }

  private setWindow(w: PlotWindow): void {
    if (!(w.xmax - w.xmin > 1e-9) || !(w.ymax - w.ymin > 1e-9) || w.xmax - w.xmin > 1e9) return
    this.scene = { ...this.scene, window: w }
    this.onWindowChange(w)
    this.schedule()
  }

  update(scene: Scene): void {
    this.scene = scene
    this.schedule()
  }

  get size(): { width: number; height: number } {
    const r = this.el.getBoundingClientRect()
    return {
      width: Math.max(100, Math.round(r.width)),
      height: Math.max(100, Math.round(r.height)),
    }
  }

  private schedule(): void {
    cancelAnimationFrame(this.raf)
    this.raf = requestAnimationFrame(() => {
      const { width, height } = this.size
      this.canvas.innerHTML = renderSvg(this.scene, width, height, {
        legend: false,
        palette: screenPalette(),
      })
    })
  }
}
