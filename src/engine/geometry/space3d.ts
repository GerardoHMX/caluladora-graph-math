/**
 * Geometría 3D (spec §12): mallas para superficies z = f(x, y), planos, esferas, cilindros,
 * conos y rectas, con sus elementos (área, volumen, ecuaciones).
 */
import { formatNumber } from '../core/format'

export type Vec3 = [number, number, number]

export interface Mesh3D {
  /** Polígonos (cuadriláteros o triángulos) en coordenadas del mundo. */
  faces: Vec3[][]
  color: string
  label: string
  /** Colorear por altura (superficies z = f(x, y)). */
  heightColor?: boolean
}

export interface Polyline3D {
  points: Vec3[]
  color: string
  label: string
}

export interface Object3DResult {
  meshes: Mesh3D[]
  lines: Polyline3D[]
  points: Array<{ p: Vec3; label: string; color: string }>
  /** Elementos para mostrar y exportar. */
  info: Array<{ label: string; text: string }>
}

export interface Box3 {
  min: Vec3
  max: Vec3
}

export class Geo3DError extends Error {
  override name = 'Geo3DError'
}

const f = (v: number) => formatNumber(Math.abs(v) < 1e-12 ? 0 : v, 8).text
const pt = (p: Vec3) => `(${f(p[0])}, ${f(p[1])}, ${f(p[2])})`
/** «x», «(x − 2)» o «(x + 2)». */
const sh = (v: string, h: number) =>
  Math.abs(h) < 1e-12 ? v : h > 0 ? `(${v} − ${f(h)})` : `(${v} + ${f(-h)})`
/** «x + y − 2z» a partir de coeficientes. */
export function linearCombo(coefs: number[], vars: string[]): string {
  let out = ''
  coefs.forEach((cf, i) => {
    if (Math.abs(cf) < 1e-12) return
    const abs = Math.abs(cf)
    const term = `${abs === 1 ? '' : f(abs)}${vars[i]}`
    out += out ? (cf < 0 ? ` − ${term}` : ` + ${term}`) : cf < 0 ? `−${term}` : term
  })
  return out || '0'
}

/** Superficie z = f(x, y) sobre una rejilla n × n. Las celdas con valores no finitos se omiten. */
export function surface(
  fn: (x: number, y: number) => number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  color: string,
  label: string,
  n = 36,
): Object3DResult {
  if (!(x1 > x0) || !(y1 > y0)) throw new Geo3DError('Los rangos de x e y deben cumplir mín < máx')
  const grid: number[][] = []
  for (let i = 0; i <= n; i++) {
    grid.push([])
    for (let j = 0; j <= n; j++) {
      const x = x0 + ((x1 - x0) * i) / n
      const y = y0 + ((y1 - y0) * j) / n
      grid[i]!.push(fn(x, y))
    }
  }
  const faces: Vec3[][] = []
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const zs = [grid[i]![j]!, grid[i + 1]![j]!, grid[i + 1]![j + 1]!, grid[i]![j + 1]!]
      if (!zs.every(Number.isFinite)) continue
      const X = (k: number) => x0 + ((x1 - x0) * k) / n
      const Y = (k: number) => y0 + ((y1 - y0) * k) / n
      faces.push([
        [X(i), Y(j), zs[0]!],
        [X(i + 1), Y(j), zs[1]!],
        [X(i + 1), Y(j + 1), zs[2]!],
        [X(i), Y(j + 1), zs[3]!],
      ])
    }
  }
  if (!faces.length) throw new Geo3DError('La función no está definida en el rango indicado')
  const zsAll = grid.flat().filter(Number.isFinite)
  return {
    meshes: [{ faces, color, label, heightColor: true }],
    lines: [],
    points: [],
    info: [
      { label: 'Superficie', text: label },
      { label: 'Dominio', text: `x ∈ [${f(x0)}, ${f(x1)}], y ∈ [${f(y0)}, ${f(y1)}]` },
      {
        label: 'z mínima / máxima en la rejilla',
        text: `${f(Math.min(...zsAll))} / ${f(Math.max(...zsAll))}`,
      },
    ],
  }
}

/** Plano a·x + b·y + c·z = d recortado a la caja. */
export function plane(
  a: number,
  b: number,
  c: number,
  d: number,
  box: Box3,
  color: string,
  label: string,
): Object3DResult {
  const norm = Math.hypot(a, b, c)
  if (norm === 0) throw new Geo3DError('El vector normal no puede ser nulo')
  const n = 12
  const faces: Vec3[][] = []
  const [xa, ya, za] = box.min
  const [xb, yb, zb] = box.max
  const lerp = (lo: number, hi: number, k: number) => lo + ((hi - lo) * k) / n
  // Se despeja la coordenada con mayor coeficiente (más estable).
  const axis =
    Math.abs(c) >= Math.abs(a) && Math.abs(c) >= Math.abs(b)
      ? 2
      : Math.abs(b) >= Math.abs(a)
        ? 1
        : 0
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const quad: Vec3[] = []
      for (const [di, dj] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ] as const) {
        if (axis === 2) {
          const x = lerp(xa, xb, i + di)
          const y = lerp(ya, yb, j + dj)
          quad.push([x, y, (d - a * x - b * y) / c])
        } else if (axis === 1) {
          const x = lerp(xa, xb, i + di)
          const z = lerp(za, zb, j + dj)
          quad.push([x, (d - a * x - c * z) / b, z])
        } else {
          const y = lerp(ya, yb, i + di)
          const z = lerp(za, zb, j + dj)
          quad.push([(d - b * y - c * z) / a, y, z])
        }
      }
      // Recorte simple: se omiten las celdas que salen de la caja.
      const inside = quad.every(
        ([x, y, z]) =>
          x >= xa - 1e-9 &&
          x <= xb + 1e-9 &&
          y >= ya - 1e-9 &&
          y <= yb + 1e-9 &&
          z >= za - 1e-9 &&
          z <= zb + 1e-9,
      )
      if (inside) faces.push(quad)
    }
  }
  const dist = Math.abs(d) / norm
  return {
    meshes: faces.length ? [{ faces, color, label }] : [],
    lines: [],
    points: [],
    info: [
      { label: 'Plano', text: label },
      { label: 'Vector normal', text: `(${f(a)}, ${f(b)}, ${f(c)})` },
      { label: 'Distancia al origen', text: f(dist) },
      ...(c !== 0 ? [{ label: 'Corte con el eje z', text: f(d / c) }] : []),
    ],
  }
}

/** Esfera de centro c y radio r. */
export function sphere(c: Vec3, r: number, color: string, label: string, n = 28): Object3DResult {
  if (!(r > 0)) throw new Geo3DError('El radio debe ser positivo')
  const faces: Vec3[][] = []
  const P = (i: number, j: number): Vec3 => {
    const th = (Math.PI * i) / n
    const ph = (2 * Math.PI * j) / n
    return [
      c[0] + r * Math.sin(th) * Math.cos(ph),
      c[1] + r * Math.sin(th) * Math.sin(ph),
      c[2] + r * Math.cos(th),
    ]
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) faces.push([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)])
  return {
    meshes: [{ faces, color, label }],
    lines: [],
    points: [{ p: c, label: 'C', color: '#24292f' }],
    info: [
      { label: 'Esfera', text: `centro ${pt(c)}, radio ${f(r)}` },
      {
        label: 'Ecuación',
        text: `${sh('x', c[0])}² + ${sh('y', c[1])}² + ${sh('z', c[2])}² = ${f(r * r)}`,
      },
      { label: 'Área', text: `4πr² = ${f(4 * Math.PI * r * r)}` },
      { label: 'Volumen', text: `4/3·πr³ = ${f((4 / 3) * Math.PI * r ** 3)}` },
    ],
  }
}

/** Cilindro de eje vertical: base centrada en c, radio r y altura h. */
export function cylinder(
  c: Vec3,
  r: number,
  h: number,
  color: string,
  label: string,
  n = 36,
): Object3DResult {
  if (!(r > 0) || !(h > 0)) throw new Geo3DError('Radio y altura deben ser positivos')
  const faces: Vec3[][] = []
  const ring = (z: number, j: number): Vec3 => [
    c[0] + r * Math.cos((2 * Math.PI * j) / n),
    c[1] + r * Math.sin((2 * Math.PI * j) / n),
    z,
  ]
  for (let j = 0; j < n; j++)
    faces.push([ring(c[2], j), ring(c[2], j + 1), ring(c[2] + h, j + 1), ring(c[2] + h, j)])
  // Tapas
  faces.push(Array.from({ length: n }, (_, j) => ring(c[2], j)))
  faces.push(Array.from({ length: n }, (_, j) => ring(c[2] + h, j)))
  return {
    meshes: [{ faces, color, label }],
    lines: [],
    points: [],
    info: [
      { label: 'Cilindro', text: `base centrada en ${pt(c)}, r = ${f(r)}, h = ${f(h)}` },
      { label: 'Área lateral', text: `2πrh = ${f(2 * Math.PI * r * h)}` },
      { label: 'Área total', text: `2πr(r + h) = ${f(2 * Math.PI * r * (r + h))}` },
      { label: 'Volumen', text: `πr²h = ${f(Math.PI * r * r * h)}` },
    ],
  }
}

/** Cono recto de eje vertical: base centrada en c, radio r, altura h (vértice arriba). */
export function cone(
  c: Vec3,
  r: number,
  h: number,
  color: string,
  label: string,
  n = 36,
): Object3DResult {
  if (!(r > 0) || !(h > 0)) throw new Geo3DError('Radio y altura deben ser positivos')
  const apex: Vec3 = [c[0], c[1], c[2] + h]
  const ring = (j: number): Vec3 => [
    c[0] + r * Math.cos((2 * Math.PI * j) / n),
    c[1] + r * Math.sin((2 * Math.PI * j) / n),
    c[2],
  ]
  const faces: Vec3[][] = []
  for (let j = 0; j < n; j++) faces.push([ring(j), ring(j + 1), apex])
  faces.push(Array.from({ length: n }, (_, j) => ring(j)))
  const g = Math.hypot(r, h)
  return {
    meshes: [{ faces, color, label }],
    lines: [],
    points: [{ p: apex, label: 'V', color: '#24292f' }],
    info: [
      { label: 'Cono', text: `base centrada en ${pt(c)}, r = ${f(r)}, h = ${f(h)}` },
      { label: 'Generatriz', text: `g = √(r² + h²) = ${f(g)}` },
      { label: 'Área lateral', text: `πrg = ${f(Math.PI * r * g)}` },
      { label: 'Área total', text: `πr(r + g) = ${f(Math.PI * r * (r + g))}` },
      { label: 'Volumen', text: `πr²h/3 = ${f((Math.PI * r * r * h) / 3)}` },
    ],
  }
}

/** Recta P + t·v con t en [t0, t1]. */
export function line3(
  P: Vec3,
  v: Vec3,
  t0: number,
  t1: number,
  color: string,
  label: string,
): Object3DResult {
  if (Math.hypot(...v) === 0) throw new Geo3DError('El vector director no puede ser nulo')
  const at = (t: number): Vec3 => [P[0] + t * v[0], P[1] + t * v[1], P[2] + t * v[2]]
  return {
    meshes: [],
    lines: [{ points: [at(t0), at(t1)], color, label }],
    points: [{ p: P, label: 'P', color }],
    info: [
      { label: 'Recta', text: `(x, y, z) = ${pt(P)} + t·(${f(v[0])}, ${f(v[1])}, ${f(v[2])})` },
      {
        label: 'Paramétricas',
        text: `x = ${f(P[0])} + ${f(v[0])}t, y = ${f(P[1])} + ${f(v[1])}t, z = ${f(P[2])} + ${f(v[2])}t`,
      },
    ],
  }
}

/** Caja que contiene todos los objetos (con margen). */
export function boundingBox(objs: Object3DResult[]): Box3 {
  const min: Vec3 = [Infinity, Infinity, Infinity]
  const max: Vec3 = [-Infinity, -Infinity, -Infinity]
  const add = (p: Vec3) => {
    for (let k = 0; k < 3; k++) {
      if (!Number.isFinite(p[k]!)) continue
      min[k] = Math.min(min[k]!, p[k]!)
      max[k] = Math.max(max[k]!, p[k]!)
    }
  }
  for (const o of objs) {
    o.meshes.forEach((m) => m.faces.forEach((fc) => fc.forEach(add)))
    o.lines.forEach((l) => l.points.forEach(add))
    o.points.forEach((p) => add(p.p))
  }
  for (let k = 0; k < 3; k++) {
    if (!Number.isFinite(min[k]!)) {
      min[k] = -5
      max[k] = 5
    }
    if (max[k]! - min[k]! < 1e-9) {
      min[k] = min[k]! - 1
      max[k] = max[k]! + 1
    }
  }
  return { min, max }
}
