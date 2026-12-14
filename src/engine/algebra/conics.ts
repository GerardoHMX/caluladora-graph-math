/**
 * Secciones cónicas (spec §14): clasificación y elementos a partir de la ecuación general
 * A·x² + B·xy + C·y² + D·x + E·y + F = 0.
 *
 * Si hay término xy (cónica rotada) se giran los ejes un ángulo θ con tan 2θ = B / (A − C),
 * se analiza la cónica en los ejes girados x′, y′ (sin término x′y′) y los resultados se
 * devuelven al sistema original.
 */
import { CalcError, type Calculator } from '../core/calculator'
import { formatNumber, toFractionApprox } from '../core/format'
import { splitRelation } from './equations'

export type ConicType = 'circle' | 'ellipse' | 'hyperbola' | 'parabola'

export const CONIC_NAMES: Record<ConicType, string> = {
  circle: 'Circunferencia',
  ellipse: 'Elipse',
  hyperbola: 'Hipérbola',
  parabola: 'Parábola',
}

export interface ConicElement {
  label: string
  latex: string
  text: string
}

/** Curva paramétrica para graficar: t ↦ (x, y) en [t0, t1]. */
export interface ParamCurve {
  x: (t: number) => number
  y: (t: number) => number
  t0: number
  t1: number
}

/** Recta para graficar: y = m·x + b, o vertical x = x0 si m es null. */
export interface ConicLine {
  m: number | null
  b: number
  x0?: number
  kind: 'asymptote' | 'directrix' | 'axis'
}

export interface ConicResult {
  type: ConicType
  name: string
  /** Coeficientes A, B, C, D, E, F de la ecuación general. */
  coef: [number, number, number, number, number, number]
  /** Ángulo de giro de los ejes en grados (null si no hay término xy). */
  rotation: number | null
  /** Ecuación canónica (en x′, y′ si la cónica está rotada). */
  canonical: { latex: string; text: string }
  elements: ConicElement[]
  curves: ParamCurve[]
  lines: ConicLine[]
  points: Array<{ x: number; y: number; label: string }>
}

type P = [number, number]
/** Recta como punto + dirección. */
interface Line2 {
  p: P
  d: P
}

// ---------------------------------------------------------------- formato

const num = (v: number) => {
  const r = Math.abs(v) < 1e-10 ? 0 : v
  if (!Number.isInteger(r)) {
    const f = toFractionApprox(r, 100)
    if (f && f[1] === 1) return formatNumber(f[0], 8)
    if (f) {
      const s = f[0] < 0 ? '-' : ''
      return {
        latex: `${s}\\frac{${Math.abs(f[0])}}{${f[1]}}`,
        text: `${s}${Math.abs(f[0])}/${f[1]}`,
      }
    }
  }
  return formatNumber(r, 8)
}
const pt = ([x, y]: P) => ({
  latex: `\\left(${num(x).latex},\\ ${num(y).latex}\\right)`,
  text: `(${num(x).text}, ${num(y).text})`,
})
const pts = (list: P[]) => ({
  latex: list.map((p) => pt(p).latex).join(',\\ '),
  text: list.map((p) => pt(p).text).join(', '),
})
/** «(x − 2)» o «x» si h = 0. */
const shift = (v: { latex: string; text: string }, h: number) => {
  if (Math.abs(h) < 1e-10) return v
  const n = num(Math.abs(h))
  return h > 0
    ? { latex: `\\left(${v.latex}-${n.latex}\\right)`, text: `(${v.text} − ${n.text})` }
    : { latex: `\\left(${v.latex}+${n.latex}\\right)`, text: `(${v.text} + ${n.text})` }
}

/** Ecuación de una recta en el sistema original: «x = c», «y = c» o «y = mx + b». */
function lineEq(l: Line2): { latex: string; text: string } {
  const [x0, y0] = l.p
  const [dx, dy] = l.d
  const len = Math.hypot(dx, dy)
  if (Math.abs(dx) < 1e-10 * len)
    return { latex: `x=${num(x0).latex}`, text: `x = ${num(x0).text}` }
  const m = dy / dx
  const b = y0 - m * x0
  if (Math.abs(m) < 1e-10) return { latex: `y=${num(b).latex}`, text: `y = ${num(b).text}` }
  const mm = num(Math.abs(m))
  const coefL = mm.latex === '1' ? '' : mm.latex
  const coefT = mm.text === '1' ? '' : mm.text
  const bAbs = num(Math.abs(b))
  const tailL = Math.abs(b) < 1e-10 ? '' : b > 0 ? `+${bAbs.latex}` : `-${bAbs.latex}`
  const tailT = Math.abs(b) < 1e-10 ? '' : b > 0 ? ` + ${bAbs.text}` : ` − ${bAbs.text}`
  return {
    latex: `y=${m < 0 ? '-' : ''}${coefL}x${tailL}`,
    text: `y = ${m < 0 ? '−' : ''}${coefT}x${tailT}`,
  }
}

function toConicLine(l: Line2, kind: ConicLine['kind']): ConicLine {
  const [x0, y0] = l.p
  const [dx, dy] = l.d
  if (Math.abs(dx) < 1e-10 * Math.hypot(dx, dy)) return { m: null, b: 0, x0, kind }
  const m = dy / dx
  return { m, b: y0 - m * x0, kind }
}

// ---------------------------------------------------------------- coeficientes

/**
 * Obtiene A..F evaluando p(x, y) = lhs − rhs en varios puntos (p es cuadrático en x, y).
 * Rechaza las ecuaciones que no son de segundo grado.
 */
export function conicCoefficients(
  calc: Calculator,
  latex: string,
): [number, number, number, number, number, number] {
  const expr = calc.translate(latex)
  const rel = splitRelation(expr)
  if (!rel || rel.op !== '=') throw new CalcError('Escribe la ecuación de la cónica con «=»')
  const p = calc.compileWith(`(${rel.lhs}) - (${rel.rhs})`)
  const Pf = (x: number, y: number) => p({ x, y })
  const F = Pf(0, 0)
  const A = (Pf(1, 0) + Pf(-1, 0)) / 2 - F
  const D = (Pf(1, 0) - Pf(-1, 0)) / 2
  const C = (Pf(0, 1) + Pf(0, -1)) / 2 - F
  const E = (Pf(0, 1) - Pf(0, -1)) / 2
  const B = Pf(1, 1) - A - C - D - E - F
  const scale = Math.max(1, ...[A, B, C, D, E, F].map(Math.abs))
  const q = (x: number, y: number) => A * x * x + B * x * y + C * y * y + D * x + E * y + F
  for (const [x, y] of [
    [2.3, -1.7],
    [-3.1, 0.9],
    [0.4, 2.8],
  ] as const) {
    if (Math.abs(Pf(x, y) - q(x, y)) > 1e-8 * scale * 10) {
      throw new CalcError('No es una ecuación de segundo grado en x e y')
    }
  }
  const clean = (v: number) => (Math.abs(v) < 1e-12 * scale ? 0 : v)
  return [clean(A), clean(B), clean(C), clean(D), clean(E), clean(F)]
}

// ---------------------------------------------------------------- geometría en ejes alineados

/** Geometría de una cónica sin término xy, en sus propias coordenadas (u, v). */
interface AlignedGeom {
  type: ConicType
  /** Ecuación canónica escrita con las variables dadas. */
  canonical: (
    u: { latex: string; text: string },
    v: { latex: string; text: string },
  ) => { latex: string; text: string }
  center?: P
  vertex?: P
  foci: P[]
  vertices: P[]
  scalars: Array<{ label: string; value: number }>
  /** Eje (mayor, real o de simetría). */
  axis: Line2
  axisLabel: string
  directrices: Line2[]
  asymptotes: Line2[]
  /** Dirección en la que abre una parábola (desde el vértice hacia el foco). */
  opening?: P
  curves: ParamCurve[]
  points: Array<{ p: P; label: string }>
}

function analyzeAligned(A: number, C: number, D: number, E: number, F: number): AlignedGeom {
  if (A === 0 && C === 0)
    throw new CalcError('No hay términos en x² ni y²: es una recta, no una cónica')

  // ---------------------------------------------------------------- parábola
  if (A === 0 || C === 0) {
    const vertical = C === 0 // A·u² + D·u + E·v + F = 0 → abre en la dirección de v
    const a2 = vertical ? A : C
    const lin = vertical ? E : D
    const other = vertical ? D : E
    if (lin === 0) throw new CalcError('Cónica degenerada (dos rectas paralelas o vacía)')
    const k = -other / (2 * a2) // coordenada del vértice en la variable al cuadrado
    const h = (a2 * k * k - F) / lin // en la variable lineal
    const p4 = -lin / a2 // (w − k)² = 4p·(z − h)
    const p = p4 / 4
    const vertex: P = vertical ? [k, h] : [h, k]
    const focus: P = vertical ? [k, h + p] : [h + p, k]
    return {
      type: 'parabola',
      canonical: (u, v) => {
        const sq = vertical ? shift(u, k) : shift(v, k)
        const lv = vertical ? shift(v, h) : shift(u, h)
        const c = num(p4)
        return {
          latex: `${sq.latex}^{2}=${c.latex}${lv.latex}`,
          text: `${sq.text}² = ${c.text}·${lv.text}`,
        }
      },
      vertex,
      foci: [focus],
      vertices: [vertex],
      scalars: [
        { label: 'Parámetro p', value: p },
        { label: 'Excentricidad', value: 1 },
      ],
      axis: { p: vertex, d: vertical ? [0, 1] : [1, 0] },
      axisLabel: 'Eje',
      directrices: [{ p: vertical ? [k, h - p] : [h - p, k], d: vertical ? [1, 0] : [0, 1] }],
      asymptotes: [],
      opening: vertical ? [0, Math.sign(p)] : [Math.sign(p), 0],
      curves: [
        vertical
          ? { x: (t) => k + t, y: (t) => h + (t * t) / p4, t0: -60, t1: 60 }
          : { x: (t) => h + (t * t) / p4, y: (t) => k + t, t0: -60, t1: 60 },
      ],
      points: [
        { p: vertex, label: 'V' },
        { p: focus, label: 'F' },
      ],
    }
  }

  // ---------------------------------------------------------------- centradas
  const h = -D / (2 * A)
  const k = -E / (2 * C)
  const K = (D * D) / (4 * A) + (E * E) / (4 * C) - F // A(u−h)² + C(v−k)² = K
  if (Math.abs(K) < 1e-10 * Math.max(1, Math.abs(F), Math.abs(A * h * h), Math.abs(C * k * k))) {
    throw new CalcError(
      A * C > 0
        ? 'Cónica degenerada: un solo punto'
        : 'Cónica degenerada: dos rectas que se cortan',
    )
  }
  const X2 = K / A // denominador de (u − h)²
  const Y2 = K / C // denominador de (v − k)²
  const center: P = [h, k]
  const frac = (u: { latex: string; text: string }, c0: number, den: number) => ({
    latex: `\\frac{${shift(u, c0).latex}^{2}}{${num(Math.abs(den)).latex}}`,
    text: `${shift(u, c0).text}²/${num(Math.abs(den)).text}`,
  })

  if (A * C > 0) {
    if (X2 < 0) throw new CalcError('La ecuación no tiene puntos reales (elipse imaginaria)')
    if (Math.abs(A - C) < 1e-12 * Math.max(Math.abs(A), Math.abs(C))) {
      const r = Math.sqrt(X2)
      return {
        type: 'circle',
        canonical: (u, v) => ({
          latex: `${shift(u, h).latex}^{2}+${shift(v, k).latex}^{2}=${num(X2).latex}`,
          text: `${shift(u, h).text}² + ${shift(v, k).text}² = ${num(X2).text}`,
        }),
        center,
        foci: [],
        vertices: [],
        scalars: [
          { label: 'Radio', value: r },
          { label: 'Excentricidad', value: 0 },
        ],
        axis: { p: center, d: [1, 0] },
        axisLabel: '',
        directrices: [],
        asymptotes: [],
        curves: [
          { x: (t) => h + r * Math.cos(t), y: (t) => k + r * Math.sin(t), t0: 0, t1: 2 * Math.PI },
        ],
        points: [{ p: center, label: 'C' }],
      }
    }
    const horizontal = X2 > Y2
    const a = Math.sqrt(Math.max(X2, Y2))
    const b = Math.sqrt(Math.min(X2, Y2))
    const c = Math.sqrt(a * a - b * b)
    const e = c / a
    const dir: P = horizontal ? [1, 0] : [0, 1]
    const at = (s: number): P => [h + s * dir[0], k + s * dir[1]]
    const perp: P = [-dir[1], dir[0]]
    return {
      type: 'ellipse',
      canonical: (u, v) => {
        const fu = frac(u, h, X2)
        const fv = frac(v, k, Y2)
        return { latex: `${fu.latex}+${fv.latex}=1`, text: `${fu.text} + ${fv.text} = 1` }
      },
      center,
      foci: [at(-c), at(c)],
      vertices: [at(-a), at(a)],
      scalars: [
        { label: 'Semieje mayor a', value: a },
        { label: 'Semieje menor b', value: b },
        { label: 'Semidistancia focal c', value: c },
        { label: 'Excentricidad', value: e },
      ],
      axis: { p: center, d: dir },
      axisLabel: 'Eje mayor',
      directrices: [
        { p: at(-a / e), d: perp },
        { p: at(a / e), d: perp },
      ],
      asymptotes: [],
      curves: [
        {
          x: (t) => h + Math.sqrt(X2) * Math.cos(t),
          y: (t) => k + Math.sqrt(Y2) * Math.sin(t),
          t0: 0,
          t1: 2 * Math.PI,
        },
      ],
      points: [
        { p: center, label: 'C' },
        { p: at(-c), label: 'F₁' },
        { p: at(c), label: 'F₂' },
      ],
    }
  }

  // ---------------------------------------------------------------- hipérbola
  const horizontal = X2 > 0 // (u−h)²/a² − (v−k)²/b² = 1
  const a = Math.sqrt(Math.abs(horizontal ? X2 : Y2))
  const b = Math.sqrt(Math.abs(horizontal ? Y2 : X2))
  const c = Math.sqrt(a * a + b * b)
  const e = c / a
  const dir: P = horizontal ? [1, 0] : [0, 1]
  const perp: P = [-dir[1], dir[0]]
  const at = (s: number): P => [h + s * dir[0], k + s * dir[1]]
  const T = 4
  return {
    type: 'hyperbola',
    canonical: (u, v) => {
      const fu = frac(u, h, X2)
      const fv = frac(v, k, Y2)
      return horizontal
        ? { latex: `${fu.latex}-${fv.latex}=1`, text: `${fu.text} − ${fv.text} = 1` }
        : { latex: `${fv.latex}-${fu.latex}=1`, text: `${fv.text} − ${fu.text} = 1` }
    },
    center,
    foci: [at(-c), at(c)],
    vertices: [at(-a), at(a)],
    scalars: [
      { label: 'Semieje real a', value: a },
      { label: 'Semieje imaginario b', value: b },
      { label: 'Semidistancia focal c', value: c },
      { label: 'Excentricidad', value: e },
    ],
    axis: { p: center, d: dir },
    axisLabel: 'Eje real',
    directrices: [
      { p: at(-a / e), d: perp },
      { p: at(a / e), d: perp },
    ],
    // Direcciones de las asíntotas: a·dir ± b·perp
    asymptotes: [
      { p: center, d: [a * dir[0] + b * perp[0], a * dir[1] + b * perp[1]] },
      { p: center, d: [a * dir[0] - b * perp[0], a * dir[1] - b * perp[1]] },
    ],
    curves: horizontal
      ? [
          { x: (t) => h + a * Math.cosh(t), y: (t) => k + b * Math.sinh(t), t0: -T, t1: T },
          { x: (t) => h - a * Math.cosh(t), y: (t) => k + b * Math.sinh(t), t0: -T, t1: T },
        ]
      : [
          { x: (t) => h + b * Math.sinh(t), y: (t) => k + a * Math.cosh(t), t0: -T, t1: T },
          { x: (t) => h + b * Math.sinh(t), y: (t) => k - a * Math.cosh(t), t0: -T, t1: T },
        ],
    points: [
      { p: center, label: 'C' },
      { p: at(-c), label: 'F₁' },
      { p: at(c), label: 'F₂' },
    ],
  }
}

// ---------------------------------------------------------------- análisis completo

const DIRECTION_WORDS: Array<[P, string]> = [
  [[0, 1], 'arriba'],
  [[0, -1], 'abajo'],
  [[1, 0], 'la derecha'],
  [[-1, 0], 'la izquierda'],
]

export function analyzeConic(calc: Calculator, latex: string): ConicResult {
  const [A, B, C, D, E, F] = conicCoefficients(calc, latex)
  const disc = B * B - 4 * A * C
  if (A === 0 && B === 0 && C === 0)
    throw new CalcError('No hay términos en x² ni y²: es una recta, no una cónica')

  // Giro de ejes: x = x′cosθ − y′senθ, y = x′senθ + y′cosθ, con tan 2θ = B / (A − C).
  const theta = B === 0 ? 0 : 0.5 * Math.atan2(B, A - C)
  const cs = Math.cos(theta)
  const sn = Math.sin(theta)
  const scale = Math.max(1, ...[A, B, C, D, E, F].map(Math.abs))
  const z = (v: number) => (Math.abs(v) < 1e-11 * scale ? 0 : v)
  const Ap = z(A * cs * cs + B * cs * sn + C * sn * sn)
  const Cp = z(A * sn * sn - B * cs * sn + C * cs * cs)
  const Dp = z(D * cs + E * sn)
  const Ep = z(-D * sn + E * cs)
  const g = analyzeAligned(Ap, Cp, Dp, Ep, F)
  // Clasificación por el discriminante (más robusta que los coeficientes girados).
  if (g.type === 'parabola' && Math.abs(disc) > 1e-9 * scale * scale) {
    throw new CalcError('Cónica degenerada')
  }

  const rotated = B !== 0
  const R = ([u, v]: P): P => [u * cs - v * sn, u * sn + v * cs]
  const RL = (l: Line2): Line2 => ({ p: R(l.p), d: R(l.d) })
  const x = rotated ? { latex: "x'", text: 'x′' } : { latex: 'x', text: 'x' }
  const y = rotated ? { latex: "y'", text: 'y′' } : { latex: 'y', text: 'y' }

  const el: ConicElement[] = []
  const add = (label: string, v: { latex: string; text: string }) => el.push({ label, ...v })
  const scalar = (label: string) => g.scalars.find((s) => s.label === label)!.value

  if (g.center) add('Centro', pt(R(g.center)))
  if (g.type === 'circle') {
    add('Radio', num(scalar('Radio')))
    add('Excentricidad', num(0))
  } else if (g.type === 'parabola') {
    add('Vértice', pt(R(g.vertex!)))
    add('Foco', pt(R(g.foci[0]!)))
    add('Directriz', lineEq(RL(g.directrices[0]!)))
    add('Eje', lineEq(RL(g.axis)))
    add('Parámetro p', num(scalar('Parámetro p')))
    add('Excentricidad', num(1))
    const o = R(g.opening!)
    const word = DIRECTION_WORDS.find(([d]) => Math.hypot(d[0] - o[0], d[1] - o[1]) < 1e-9)?.[1]
    const ang = ((Math.atan2(o[1], o[0]) * 180) / Math.PI + 360) % 360
    add(
      'Abre hacia',
      word
        ? { latex: `\\text{${word}}`, text: word }
        : {
            latex: `\\text{la dirección de }${num(ang).latex}^{\\circ}`,
            text: `la dirección de ${num(ang).text}°`,
          },
    )
  } else {
    for (const s of g.scalars.filter((s) => s.label !== 'Excentricidad')) add(s.label, num(s.value))
    add('Focos', pts(g.foci.map(R)))
    add('Vértices', pts(g.vertices.map(R)))
    if (g.type === 'hyperbola') {
      const [a1, a2] = g.asymptotes.map((l) => lineEq(RL(l)))
      add('Asíntotas', { latex: `${a1!.latex},\\ ${a2!.latex}`, text: `${a1!.text}; ${a2!.text}` })
    } else {
      add(g.axisLabel, lineEq(RL(g.axis)))
    }
    add('Excentricidad', num(scalar('Excentricidad')))
    const [d1, d2] = g.directrices.map((l) => lineEq(RL(l)))
    add('Directrices', { latex: `${d1!.latex},\\ ${d2!.latex}`, text: `${d1!.text}, ${d2!.text}` })
  }
  if (rotated) {
    const deg = (theta * 180) / Math.PI
    el.push({
      label: 'Rotación de ejes',
      latex: `\\theta=${num(deg).latex}^{\\circ}`,
      text: `θ = ${num(deg).text}°`,
    })
    el.push({
      label: 'Ejes girados',
      latex: `x'=x\\cos\\theta+y\\sin\\theta,\\ y'=-x\\sin\\theta+y\\cos\\theta`,
      text: 'x′ = x·cos θ + y·sen θ, y′ = −x·sen θ + y·cos θ',
    })
    el.push({
      label: 'Discriminante B² − 4AC',
      latex: num(disc).latex,
      text: `${num(disc).text} (${disc < 0 ? 'tipo elipse' : disc > 0 ? 'tipo hipérbola' : 'tipo parábola'})`,
    })
  }

  const curves: ParamCurve[] = g.curves.map((c) => ({
    x: (t) => c.x(t) * cs - c.y(t) * sn,
    y: (t) => c.x(t) * sn + c.y(t) * cs,
    t0: c.t0,
    t1: c.t1,
  }))
  const lines: ConicLine[] = [
    ...g.asymptotes.map((l) => toConicLine(RL(l), 'asymptote')),
    ...g.directrices.map((l) => toConicLine(RL(l), 'directrix')),
    ...(rotated && g.type !== 'circle' ? [toConicLine(RL(g.axis), 'axis')] : []),
  ]
  return {
    type: g.type,
    name: CONIC_NAMES[g.type],
    coef: [A, B, C, D, E, F],
    rotation: rotated ? (theta * 180) / Math.PI : null,
    canonical: g.canonical(x, y),
    elements: el,
    curves,
    lines,
    points: g.points.map((q) => {
      const [px, py] = R(q.p)
      return { x: px, y: py, label: q.label }
    }),
  }
}
