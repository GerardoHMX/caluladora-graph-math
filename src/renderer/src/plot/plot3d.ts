/**
 * Renderizador 3D en SVG: proyección ortográfica con rotación (acimut, elevación), algoritmo del
 * pintor (de atrás hacia adelante) y sombreado según la orientación de cada cara.
 * La misma salida se usa en pantalla y al exportar (vectorial).
 */
import type { space3d } from '@engine/index'
import { LIGHT_PALETTE, onThemeChange, screenPalette, type PlotPalette } from '../theme'

type Vec3 = space3d.Vec3

export interface View3D {
  /** Acimut y elevación en grados. */
  az: number
  el: number
  zoom: number
  /** true: misma escala en x, y, z (formas reales); false: cada eje se ajusta a un cubo. */
  equal?: boolean
}

export interface Scene3D {
  objects: space3d.Object3DResult[]
  box: space3d.Box3
  view: View3D
}

const FONT = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

/** Mapa de color por altura (azul → verde → amarillo → rojo). */
function heatColor(t: number): [number, number, number] {
  const stops: Array<[number, [number, number, number]]> = [
    [0, [49, 54, 149]],
    [0.25, [69, 117, 180]],
    [0.5, [116, 196, 118]],
    [0.75, [254, 224, 139]],
    [1, [215, 48, 39]],
  ]
  const x = Math.max(0, Math.min(1, t))
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i]!
    const [t0, c0] = stops[i - 1]!
    if (x <= t1) {
      const k = (x - t0) / (t1 - t0)
      return [0, 1, 2].map((j) => Math.round(c0[j]! + (c1[j]! - c0[j]!) * k)) as [
        number,
        number,
        number,
      ]
    }
  }
  return stops[stops.length - 1]![1]
}

function fmtTick(v: number): string {
  const r = Math.abs(v) < 1e-10 ? 0 : v
  return String(Number(r.toPrecision(3))).replace('-', '−')
}

export function render3d(
  scene: Scene3D,
  width: number,
  height: number,
  opts: { legend: boolean; palette?: PlotPalette },
): string {
  const pal = opts.palette ?? LIGHT_PALETTE
  const { box, view } = scene
  const c = [0, 1, 2].map((k) => (box.min[k]! + box.max[k]!) / 2) as Vec3
  const halves = [0, 1, 2].map((k) => (box.max[k]! - box.min[k]!) / 2 || 1)
  const halfMax = Math.max(...halves)
  const sk = [0, 1, 2].map((k) => (view.equal === false ? 1 / halves[k]! : 1 / halfMax))
  const az = (view.az * Math.PI) / 180
  const el = (view.el * Math.PI) / 180
  const ca = Math.cos(az)
  const sa = Math.sin(az)
  const ce = Math.cos(el)
  const se = Math.sin(el)
  const R = Math.min(width, height) * 0.3 * view.zoom
  const cx = width / 2
  const cy = height / 2 + R * 0.05

  /** Mundo → (pantalla x, pantalla y, profundidad). Mayor profundidad = más lejos. */
  const proj = (p: Vec3): [number, number, number] => {
    const x = (p[0] - c[0]) * sk[0]!
    const y = (p[1] - c[1]) * sk[1]!
    const z = (p[2] - c[2]) * sk[2]!
    const x1 = x * ca - y * sa
    const y1 = x * sa + y * ca
    const depth = y1 * ce + z * se
    const up = -y1 * se + z * ce
    return [cx + x1 * R, cy - up * R, depth]
  }
  const f2 = (v: number) => v.toFixed(1)
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family='${FONT}'>`,
    `<rect width="${width}" height="${height}" fill="${pal.bg}"/>`,
  ]

  // Caja y ejes
  const [x0, y0, z0] = box.min
  const [x1, y1, z1] = box.max
  const corners: Vec3[] = [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y1, z0],
    [x0, y1, z0],
    [x0, y0, z1],
    [x1, y0, z1],
    [x1, y1, z1],
    [x0, y1, z1],
  ]
  const edges = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 0],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 4],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ]
  const pc = corners.map(proj)
  parts.push(
    `<path d="${edges.map(([a, b]) => `M${f2(pc[a!]![0])} ${f2(pc[a!]![1])}L${f2(pc[b!]![0])} ${f2(pc[b!]![1])}`).join('')}" stroke="${pal.grid}" stroke-width="1" fill="none"/>`,
  )
  // Ejes por el origen si está dentro de la caja.
  const inBox = (k: number) => box.min[k]! <= 0 && box.max[k]! >= 0
  const o: Vec3 = [inBox(0) ? 0 : x0, inBox(1) ? 0 : y0, inBox(2) ? 0 : z0]
  const axisEnds: Array<[Vec3, Vec3, string]> = [
    [[x0, o[1], o[2]], [x1, o[1], o[2]], 'x'],
    [[o[0], y0, o[2]], [o[0], y1, o[2]], 'y'],
    [[o[0], o[1], z0], [o[0], o[1], z1], 'z'],
  ]
  const halo = `paint-order="stroke" stroke="${pal.halo}" stroke-width="3" stroke-linejoin="round"`
  const labels: string[] = []
  for (const [a, b, name] of axisEnds) {
    const pa = proj(a)
    const pb = proj(b)
    parts.push(
      `<path d="M${f2(pa[0])} ${f2(pa[1])}L${f2(pb[0])} ${f2(pb[1])}" stroke="${pal.axis}" stroke-width="1.2"/>`,
    )
    labels.push(
      `<text x="${f2(pb[0] + 6)}" y="${f2(pb[1] - 4)}" font-size="14" font-weight="700" fill="${pal.text}" ${halo}>${name}</text>`,
    )
  }
  // Marcas en los extremos de la caja
  labels.push(
    `<text x="${f2(pc[0]![0] < 130 ? Math.max(4, pc[0]![0]) : pc[0]![0] - 4)}" y="${f2(pc[0]![1] + 14)}" font-size="10.5" fill="${pal.label}" text-anchor="${pc[0]![0] < 130 ? 'start' : 'end'}" ${halo}>(${fmtTick(x0)}, ${fmtTick(y0)}, ${fmtTick(z0)})</text>`,
    `<text x="${f2(pc[6]![0] + 4)}" y="${f2(pc[6]![1] - 6)}" font-size="10.5" fill="${pal.label}" ${halo}>(${fmtTick(x1)}, ${fmtTick(y1)}, ${fmtTick(z1)})</text>`,
  )

  // Caras de todas las mallas, ordenadas por profundidad.
  type Face = { pts: Array<[number, number, number]>; fill: string; stroke: string; depth: number }
  const faces: Face[] = []
  const zRange = z1 - z0 || 1
  for (const obj of scene.objects) {
    for (const mesh of obj.meshes) {
      const base = hexToRgb(mesh.color)
      for (const fc of mesh.faces) {
        const p = fc.map(proj)
        const depth = p.reduce((a, q) => a + q[2], 0) / p.length
        // Normal en el espacio de vista para el sombreado.
        const v = fc.map((q) => {
          const x = (q[0] - c[0]) * sk[0]!
          const y = (q[1] - c[1]) * sk[1]!
          const z = (q[2] - c[2]) * sk[2]!
          const xr = x * ca - y * sa
          const yr = x * sa + y * ca
          return [xr, yr * ce + z * se, -yr * se + z * ce] as Vec3
        })
        const a = v[0]!
        const b = v[1]!
        const d = v[v.length - 1]!
        const u1: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
        const u2: Vec3 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
        const nrm: Vec3 = [
          u1[1] * u2[2] - u1[2] * u2[1],
          u1[2] * u2[0] - u1[0] * u2[2],
          u1[0] * u2[1] - u1[1] * u2[0],
        ]
        const nl = Math.hypot(...nrm) || 1
        const facing = Math.abs(nrm[1]) / nl // hacia el observador
        const light = 0.45 + 0.55 * facing
        let rgb = base
        if (mesh.heightColor) {
          const zAvg = fc.reduce((acc, q) => acc + q[2], 0) / fc.length
          rgb = heatColor((zAvg - z0) / zRange)
        }
        const col = rgb.map((ch) => Math.round(ch * light)) as [number, number, number]
        faces.push({
          pts: p,
          fill: `rgb(${col[0]},${col[1]},${col[2]})`,
          stroke: `rgba(${Math.round(col[0] * 0.7)},${Math.round(col[1] * 0.7)},${Math.round(col[2] * 0.7)},0.55)`,
          depth,
        })
      }
    }
  }
  faces.sort((p, q) => q.depth - p.depth)
  for (const fc of faces) {
    parts.push(
      `<polygon points="${fc.pts.map((q) => `${f2(q[0])},${f2(q[1])}`).join(' ')}" fill="${fc.fill}" stroke="${fc.stroke}" stroke-width="0.5"/>`,
    )
  }

  // Rectas y puntos encima
  for (const obj of scene.objects) {
    for (const l of obj.lines) {
      const p = l.points.map(proj)
      parts.push(
        `<path d="${p.map((q, i) => `${i ? 'L' : 'M'}${f2(q[0])} ${f2(q[1])}`).join('')}" stroke="${l.color}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
      )
    }
    for (const pt of obj.points) {
      const q = proj(pt.p)
      parts.push(
        `<circle cx="${f2(q[0])}" cy="${f2(q[1])}" r="4" fill="${pt.color}" stroke="${pal.halo}" stroke-width="1.5"/>`,
      )
      labels.push(
        `<text x="${f2(q[0] + 7)}" y="${f2(q[1] - 6)}" font-size="12" font-weight="600" fill="${pal.text}" ${halo}>${pt.label}</text>`,
      )
    }
  }
  parts.push(...labels)

  if (opts.legend) {
    const items = scene.objects.flatMap((o) => [
      ...o.meshes.map((m) => ({ label: m.label, color: m.heightColor ? '#74c476' : m.color })),
      ...o.lines.map((l) => ({ label: l.label, color: l.color })),
    ])
    if (items.length) {
      const lineH = 18
      const w = Math.min(width - 20, 40 + Math.max(...items.map((i) => i.label.length)) * 7.2)
      parts.push(
        `<g transform="translate(10,10)"><rect width="${f2(w)}" height="${10 + items.length * lineH}" rx="6" fill="${pal.legendBg}" fill-opacity="0.92" stroke="${pal.border}"/>`,
      )
      items.forEach((it, i) => {
        const y = 5 + i * lineH + lineH / 2
        parts.push(
          `<rect x="10" y="${y - 6}" width="16" height="12" rx="2" fill="${it.color}"/><text x="34" y="${y + 4}" font-size="12.5" fill="${pal.text}">${it.label.replace(/[<>&]/g, '')}</text>`,
        )
      })
      parts.push('</g>')
    }
  }
  parts.push(`<rect width="${width}" height="${height}" fill="none" stroke="${pal.border}"/></svg>`)
  return parts.join('')
}

/** Vista interactiva: arrastrar para girar, rueda para acercar. */
export class Interactive3D {
  readonly el: HTMLElement
  private scene: Scene3D
  private raf = 0
  private drag: { x: number; y: number; az: number; el: number } | null = null

  constructor(scene: Scene3D) {
    this.scene = scene
    this.el = document.createElement('div')
    this.el.className = 'plot plot3d'
    this.el.title = 'Arrastra para girar · rueda para acercar'
    new ResizeObserver(() => this.schedule()).observe(this.el)
    onThemeChange(() => this.schedule())
    this.el.addEventListener('pointerdown', (e) => {
      this.el.setPointerCapture(e.pointerId)
      this.drag = { x: e.clientX, y: e.clientY, az: this.scene.view.az, el: this.scene.view.el }
      this.el.classList.add('dragging')
    })
    this.el.addEventListener('pointerup', () => {
      this.drag = null
      this.el.classList.remove('dragging')
    })
    this.el.addEventListener('pointermove', (e) => {
      if (!this.drag) return
      const az = this.drag.az - (e.clientX - this.drag.x) * 0.5
      const el = Math.max(-89, Math.min(89, this.drag.el + (e.clientY - this.drag.y) * 0.4))
      this.scene = { ...this.scene, view: { ...this.scene.view, az, el } }
      this.schedule()
    })
    this.el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        const zoom = Math.max(0.3, Math.min(5, this.scene.view.zoom * Math.exp(-e.deltaY * 0.0015)))
        this.scene = { ...this.scene, view: { ...this.scene.view, zoom } }
        this.schedule()
      },
      { passive: false },
    )
  }

  get current(): Scene3D {
    return this.scene
  }

  update(scene: Scene3D): void {
    this.scene = scene
    this.schedule()
  }

  setView(view: Partial<View3D>): void {
    this.scene = { ...this.scene, view: { ...this.scene.view, ...view } }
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
      this.el.innerHTML = render3d(this.scene, width, height, {
        legend: false,
        palette: screenPalette(),
      })
    })
  }
}
