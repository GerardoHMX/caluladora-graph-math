/**
 * Geometría interactiva en el plano (spec §13): construcciones con dependencias.
 * Puntos libres, punto medio, intersección; segmentos, rectas, paralelas, perpendiculares,
 * circunferencias y polígonos; medidas de distancias, ángulos, áreas y relaciones.
 */
import { formatNumber, getDecimals } from '../core/format'

export interface P2 {
  x: number
  y: number
}

export type GeoDef =
  | { id: string; kind: 'point'; x: number; y: number }
  | { id: string; kind: 'midpoint'; a: string; b: string }
  | { id: string; kind: 'intersection'; a: string; b: string; which: 0 | 1 }
  | { id: string; kind: 'segment'; a: string; b: string }
  | { id: string; kind: 'line'; a: string; b: string }
  | { id: string; kind: 'parallel'; line: string; through: string }
  | { id: string; kind: 'perpendicular'; line: string; through: string }
  | { id: string; kind: 'circle'; center: string; through: string }
  | { id: string; kind: 'polygon'; pts: string[] }
  | { id: string; kind: 'angle'; a: string; vertex: string; b: string }

export type GeoKind = GeoDef['kind']

/** Resultado calculado de un objeto. */
export type GeoValue =
  | { type: 'point'; p: P2 }
  | { type: 'line'; p: P2; d: P2; segment?: [P2, P2] }
  | { type: 'circle'; c: P2; r: number }
  | { type: 'polygon'; pts: P2[] }
  | { type: 'angle'; a: P2; v: P2; b: P2; deg: number }
  | { type: 'undefined' }

export interface GeoObject {
  def: GeoDef
  label: string
}

export interface Measurement {
  id: string
  label: string
  text: string
}

const EPS = 1e-10

const sub = (a: P2, b: P2): P2 => ({ x: a.x - b.x, y: a.y - b.y })
const dot = (a: P2, b: P2) => a.x * b.x + a.y * b.y
const cross = (a: P2, b: P2) => a.x * b.y - a.y * b.x
const len = (a: P2) => Math.hypot(a.x, a.y)
export const dist = (a: P2, b: P2) => len(sub(a, b))

const n = (v: number, d = 6) => {
  const r = Math.abs(v) < 1e-10 ? 0 : v
  if (getDecimals() !== null) return formatNumber(r, d).text.replace(/^-/, '−')
  return String(Number(r.toPrecision(d))).replace('-', '−')
}

/** Intersecciones recta-recta, recta-circunferencia o circunferencia-circunferencia. */
function intersect(A: GeoValue, B: GeoValue): P2[] {
  if (A.type === 'line' && B.type === 'line') {
    const den = cross(A.d, B.d)
    if (Math.abs(den) < EPS) return []
    const t = cross(sub(B.p, A.p), B.d) / den
    return [{ x: A.p.x + t * A.d.x, y: A.p.y + t * A.d.y }]
  }
  if (A.type === 'circle' && B.type === 'line') return intersect(B, A)
  if (A.type === 'line' && B.type === 'circle') {
    const f = sub(A.p, B.c)
    const a = dot(A.d, A.d)
    const b = 2 * dot(f, A.d)
    const c = dot(f, f) - B.r * B.r
    const disc = b * b - 4 * a * c
    if (disc < -EPS) return []
    const s = Math.sqrt(Math.max(0, disc))
    return [(-b - s) / (2 * a), (-b + s) / (2 * a)].map((t) => ({
      x: A.p.x + t * A.d.x,
      y: A.p.y + t * A.d.y,
    }))
  }
  if (A.type === 'circle' && B.type === 'circle') {
    const d = dist(A.c, B.c)
    if (d < EPS || d > A.r + B.r + EPS || d < Math.abs(A.r - B.r) - EPS) return []
    const a = (A.r * A.r - B.r * B.r + d * d) / (2 * d)
    const h = Math.sqrt(Math.max(0, A.r * A.r - a * a))
    const m = { x: A.c.x + (a * (B.c.x - A.c.x)) / d, y: A.c.y + (a * (B.c.y - A.c.y)) / d }
    const off = { x: (-h * (B.c.y - A.c.y)) / d, y: (h * (B.c.x - A.c.x)) / d }
    return [
      { x: m.x + off.x, y: m.y + off.y },
      { x: m.x - off.x, y: m.y - off.y },
    ]
  }
  return []
}

export class Construction {
  objects: GeoObject[] = []
  private values = new Map<string, GeoValue>()
  private counters = { point: 0, other: 0 }

  /** Siguiente etiqueta libre: A, B, C… para puntos; s1, r2, c3… para el resto. Nunca repite. */
  private nextLabel(kind: GeoKind): string {
    const used = new Set(this.objects.map((o) => o.label))
    if (kind === 'point' || kind === 'midpoint' || kind === 'intersection') {
      for (;;) {
        const k = this.counters.point++
        const letter = String.fromCharCode(65 + (k % 26))
        const label = k >= 26 ? `${letter}${Math.floor(k / 26)}` : letter
        if (!used.has(label)) return label
      }
    }
    const prefix: Record<string, string> = {
      segment: 's',
      line: 'r',
      parallel: 'r',
      perpendicular: 'r',
      circle: 'c',
      polygon: 'pol',
      angle: 'α',
    }
    for (;;) {
      const label = `${prefix[kind] ?? 'o'}${++this.counters.other}`
      if (!used.has(label)) return label
    }
  }

  add(def: GeoDef, label?: string): GeoObject {
    if (this.objects.some((o) => o.def.id === def.id)) throw new Error(`Id duplicado: ${def.id}`)
    const obj = { def, label: label ?? this.nextLabel(def.kind) }
    this.objects.push(obj)
    this.compute()
    return obj
  }

  get(id: string): GeoObject | undefined {
    return this.objects.find((o) => o.def.id === id)
  }

  value(id: string): GeoValue {
    return this.values.get(id) ?? { type: 'undefined' }
  }

  /** Ids de los objetos que dependen (directa o indirectamente) de `id`. */
  dependents(id: string): string[] {
    const out = new Set<string>([id])
    let grew = true
    while (grew) {
      grew = false
      for (const o of this.objects) {
        if (out.has(o.def.id)) continue
        if (refs(o.def).some((r) => out.has(r))) {
          out.add(o.def.id)
          grew = true
        }
      }
    }
    return [...out]
  }

  remove(id: string): void {
    const gone = new Set(this.dependents(id))
    this.objects = this.objects.filter((o) => !gone.has(o.def.id))
    this.compute()
  }

  /** Mueve un punto libre. */
  move(id: string, x: number, y: number): void {
    const o = this.get(id)
    if (o?.def.kind !== 'point') return
    o.def.x = x
    o.def.y = y
    this.compute()
  }

  compute(): void {
    this.values.clear()
    for (const o of this.objects) this.values.set(o.def.id, this.evaluate(o.def))
  }

  private pointOf(id: string): P2 | null {
    const v = this.values.get(id)
    return v?.type === 'point' ? v.p : null
  }

  private evaluate(d: GeoDef): GeoValue {
    const P = (id: string) => this.pointOf(id)
    switch (d.kind) {
      case 'point':
        return { type: 'point', p: { x: d.x, y: d.y } }
      case 'midpoint': {
        const a = P(d.a)
        const b = P(d.b)
        return a && b
          ? { type: 'point', p: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
          : { type: 'undefined' }
      }
      case 'intersection': {
        const A = this.values.get(d.a)
        const B = this.values.get(d.b)
        if (!A || !B) return { type: 'undefined' }
        const pts = intersect(A, B)
        const p = pts[Math.min(d.which, pts.length - 1)]
        return p ? { type: 'point', p } : { type: 'undefined' }
      }
      case 'segment':
      case 'line': {
        const a = P(d.a)
        const b = P(d.b)
        if (!a || !b || dist(a, b) < EPS) return { type: 'undefined' }
        return {
          type: 'line',
          p: a,
          d: sub(b, a),
          segment: d.kind === 'segment' ? [a, b] : undefined,
        }
      }
      case 'parallel':
      case 'perpendicular': {
        const L = this.values.get(d.line)
        const p = P(d.through)
        if (L?.type !== 'line' || !p) return { type: 'undefined' }
        const dir = d.kind === 'parallel' ? L.d : { x: -L.d.y, y: L.d.x }
        return { type: 'line', p, d: dir }
      }
      case 'circle': {
        const c = P(d.center)
        const t = P(d.through)
        if (!c || !t) return { type: 'undefined' }
        return { type: 'circle', c, r: dist(c, t) }
      }
      case 'polygon': {
        const pts = d.pts.map(P)
        return pts.every((p): p is P2 => p !== null)
          ? { type: 'polygon', pts }
          : { type: 'undefined' }
      }
      case 'angle': {
        const a = P(d.a)
        const v = P(d.vertex)
        const b = P(d.b)
        if (!a || !v || !b || dist(a, v) < EPS || dist(b, v) < EPS) return { type: 'undefined' }
        // Ángulo de a a b en sentido antihorario (0–360°), como en los programas de geometría.
        let deg =
          ((Math.atan2(cross(sub(a, v), sub(b, v)), dot(sub(a, v), sub(b, v))) * 180) / Math.PI +
            360) %
          360
        if (deg > 180) deg = 360 - deg
        return { type: 'angle', a, v, b, deg }
      }
    }
  }

  /** Medidas y ecuaciones de cada objeto, en español. */
  measurements(): Measurement[] {
    const out: Measurement[] = []
    for (const o of this.objects) {
      const v = this.value(o.def.id)
      const L = o.label
      if (v.type === 'undefined') {
        out.push({ id: o.def.id, label: L, text: 'no definido' })
        continue
      }
      switch (v.type) {
        case 'point':
          out.push({ id: o.def.id, label: L, text: `(${n(v.p.x)}, ${n(v.p.y)})` })
          break
        case 'line': {
          if (v.segment) {
            out.push({
              id: o.def.id,
              label: L,
              text: `longitud = ${n(dist(v.segment[0], v.segment[1]))}`,
            })
          } else {
            out.push({ id: o.def.id, label: L, text: lineEquation(v.p, v.d) })
          }
          break
        }
        case 'circle':
          out.push({
            id: o.def.id,
            label: L,
            text: `${shifted('x', v.c.x)}² + ${shifted('y', v.c.y)}² = ${n(v.r * v.r)}; r = ${n(v.r)}, área = ${n(Math.PI * v.r * v.r)}, perímetro = ${n(2 * Math.PI * v.r)}`,
          })
          break
        case 'polygon': {
          const per = v.pts.reduce((s, p, i) => s + dist(p, v.pts[(i + 1) % v.pts.length]!), 0)
          out.push({
            id: o.def.id,
            label: L,
            text: `área = ${n(polygonArea(v.pts))}, perímetro = ${n(per)}`,
          })
          break
        }
        case 'angle':
          out.push({ id: o.def.id, label: L, text: `${n(v.deg)}°` })
          break
      }
    }
    return out
  }

  toJSON(): GeoObject[] {
    return this.objects.map((o) => ({ def: { ...o.def }, label: o.label }))
  }

  load(objs: GeoObject[]): void {
    this.objects = objs.map((o) => ({ def: { ...o.def } as GeoDef, label: o.label }))
    // Los contadores se reinician; nextLabel salta las etiquetas que ya existen.
    this.counters = { point: 0, other: 0 }
    this.compute()
  }
}

const KIND_FIELDS: Record<GeoKind, string[]> = {
  point: ['x', 'y'],
  midpoint: ['a', 'b'],
  intersection: ['a', 'b', 'which'],
  segment: ['a', 'b'],
  line: ['a', 'b'],
  parallel: ['line', 'through'],
  perpendicular: ['line', 'through'],
  circle: ['center', 'through'],
  polygon: ['pts'],
  angle: ['a', 'vertex', 'b'],
}

/**
 * Valida construcciones leídas de un archivo: descarta objetos mal formados y los que
 * dependen de objetos ausentes (en orden, como se construyeron).
 */
export function sanitizeConstruction(data: unknown): GeoObject[] {
  if (!Array.isArray(data)) return []
  const out: GeoObject[] = []
  const ids = new Set<string>()
  for (const item of data) {
    const o = item as { def?: Record<string, unknown>; label?: unknown }
    const d = o?.def
    if (!d || typeof d['id'] !== 'string' || typeof o.label !== 'string' || ids.has(d['id']))
      continue
    const kind = d['kind'] as GeoKind
    const fields = KIND_FIELDS[kind]
    if (!fields || !fields.every((f) => f in d)) continue
    if (kind === 'point' && !(Number.isFinite(d['x']) && Number.isFinite(d['y']))) continue
    if (
      kind === 'polygon' &&
      !(Array.isArray(d['pts']) && d['pts'].every((p) => typeof p === 'string'))
    )
      continue
    const def = d as unknown as GeoDef
    if (!refs(def).every((r) => ids.has(r))) continue
    ids.add(d['id'])
    out.push({ def, label: o.label })
  }
  return out
}

function refs(d: GeoDef): string[] {
  switch (d.kind) {
    case 'point':
      return []
    case 'midpoint':
    case 'intersection':
    case 'segment':
    case 'line':
      return [d.a, d.b]
    case 'parallel':
    case 'perpendicular':
      return [d.line, d.through]
    case 'circle':
      return [d.center, d.through]
    case 'polygon':
      return d.pts
    case 'angle':
      return [d.a, d.vertex, d.b]
  }
}

/** «x», «(x − 2)» o «(x + 2)». */
function shifted(v: string, h: number): string {
  if (Math.abs(h) < 1e-10) return v
  return h > 0 ? `(${v} − ${n(h)})` : `(${v} + ${n(-h)})`
}

/** Ecuación de una recta: y = mx + b, o x = c si es vertical. */
export function lineEquation(p: P2, d: P2): string {
  if (Math.abs(d.x) < EPS) return `x = ${n(p.x)}`
  const m = d.y / d.x
  const b = p.y - m * p.x
  const mTxt = Math.abs(m) < 1e-10 ? '' : m === 1 ? 'x' : m === -1 ? '−x' : `${n(m)}x`
  const bTxt =
    Math.abs(b) < 1e-10
      ? ''
      : `${mTxt ? (b < 0 ? ' − ' : ' + ') : b < 0 ? '−' : ''}${n(Math.abs(b))}`
  return `y = ${mTxt}${bTxt || (mTxt ? '' : '0')}; pendiente ${n(m)}`
}

/** Área de un polígono simple (fórmula del zapato). */
export function polygonArea(pts: P2[]): number {
  let s = 0
  for (let i = 0; i < pts.length; i++) s += cross(pts[i]!, pts[(i + 1) % pts.length]!)
  return Math.abs(s) / 2
}

/** Relación entre dos rectas: paralelas, perpendiculares o secantes (con su ángulo). */
export function lineRelation(A: GeoValue, B: GeoValue): string {
  if (A.type !== 'line' || B.type !== 'line') return 'Elige dos rectas o segmentos'
  const c = cross(A.d, B.d) / (len(A.d) * len(B.d))
  const d = dot(A.d, B.d) / (len(A.d) * len(B.d))
  if (Math.abs(c) < 1e-9) {
    const coincident = Math.abs(cross(sub(B.p, A.p), A.d)) / len(A.d) < 1e-9
    return coincident ? 'Coincidentes' : 'Paralelas'
  }
  if (Math.abs(d) < 1e-9) return 'Perpendiculares (90°)'
  const ang = (Math.acos(Math.min(1, Math.abs(d))) * 180) / Math.PI
  return `Secantes: forman un ángulo de ${n(ang)}°`
}
