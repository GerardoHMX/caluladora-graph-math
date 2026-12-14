/**
 * Secciones cónicas (spec §14): clasificación y elementos a partir de la ecuación
 * A·x² + C·y² + D·x + E·y + F = 0 (ejes paralelos a los coordenados).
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
  /** Coeficientes A, C, D, E, F. */
  coef: [number, number, number, number, number]
  /** Ecuación canónica (LaTeX y texto). */
  canonical: { latex: string; text: string }
  elements: ConicElement[]
  curves: ParamCurve[]
  lines: ConicLine[]
  points: Array<{ x: number; y: number; label: string }>
}

const num = (v: number) => {
  const r = Math.abs(v) < 1e-12 ? 0 : v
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
/** √ de un valor: entero si es cuadrado perfecto, si no decimal. */
const root = (v: number) => num(Math.sqrt(v))
const pt = (x: number, y: number) => ({
  latex: `\\left(${num(x).latex},\\ ${num(y).latex}\\right)`,
  text: `(${num(x).text}, ${num(y).text})`,
})
/** «(x − 2)» o «x» si h = 0. */
const shift = (v: string, h: number) => {
  if (Math.abs(h) < 1e-12) return { latex: v, text: v }
  const n = num(Math.abs(h))
  return h > 0
    ? { latex: `\\left(${v}-${n.latex}\\right)`, text: `(${v} − ${n.text})` }
    : { latex: `\\left(${v}+${n.latex}\\right)`, text: `(${v} + ${n.text})` }
}

/**
 * Obtiene A..F evaluando p(x, y) = lhs − rhs en varios puntos (p es cuadrático en x, y).
 * Rechaza el término x·y y las ecuaciones que no son de segundo grado.
 */
export function conicCoefficients(
  calc: Calculator,
  latex: string,
): [number, number, number, number, number] {
  const expr = calc.translate(latex)
  const rel = splitRelation(expr)
  if (!rel || rel.op !== '=') throw new CalcError('Escribe la ecuación de la cónica con «=»')
  const p = calc.compileWith(`(${rel.lhs}) - (${rel.rhs})`)
  const P = (x: number, y: number) => p({ x, y })
  const F = P(0, 0)
  const A = (P(1, 0) + P(-1, 0)) / 2 - F
  const D = (P(1, 0) - P(-1, 0)) / 2
  const C = (P(0, 1) + P(0, -1)) / 2 - F
  const E = (P(0, 1) - P(0, -1)) / 2
  const B = P(1, 1) - A - C - D - E - F
  const scale = Math.max(1, ...[A, B, C, D, E, F].map(Math.abs))
  const q = (x: number, y: number) => A * x * x + B * x * y + C * y * y + D * x + E * y + F
  for (const [x, y] of [
    [2.3, -1.7],
    [-3.1, 0.9],
    [0.4, 2.8],
  ] as const) {
    if (Math.abs(P(x, y) - q(x, y)) > 1e-8 * scale * 10) {
      throw new CalcError('No es una ecuación de segundo grado en x e y')
    }
  }
  if (Math.abs(B) > 1e-10 * scale) {
    throw new CalcError('Las cónicas con término x·y (rotadas) no están disponibles todavía')
  }
  const clean = (v: number) => (Math.abs(v) < 1e-12 * scale ? 0 : v)
  return [clean(A), clean(C), clean(D), clean(E), clean(F)]
}

export function analyzeConic(calc: Calculator, latex: string): ConicResult {
  const [A, C, D, E, F] = conicCoefficients(calc, latex)
  if (A === 0 && C === 0)
    throw new CalcError('No hay términos en x² ni y²: es una recta, no una cónica')

  // ---------------------------------------------------------------- parábola
  if (A === 0 || C === 0) {
    const vertical = C === 0 // A·x² + D·x + E·y + F = 0 → abre hacia arriba/abajo
    const a2 = vertical ? A : C
    const lin = vertical ? E : D
    const other = vertical ? D : E
    if (lin === 0) throw new CalcError('Cónica degenerada (dos rectas paralelas o vacía)')
    const k = -other / (2 * a2) // coordenada del vértice en la variable al cuadrado
    const h = (a2 * k * k - F) / lin // en la variable lineal
    const p4 = -lin / a2 // (u − k)² = 4p·(v − h)
    const p = p4 / 4
    const [vx, vy] = vertical ? [k, h] : [h, k]
    const focus = vertical ? [k, h + p] : [h + p, k]
    const sq = vertical ? shift('x', k) : shift('y', k)
    const lv = vertical ? shift('y', h) : shift('x', h)
    const coefL = num(p4)
    return {
      type: 'parabola',
      name: CONIC_NAMES.parabola,
      coef: [A, C, D, E, F],
      canonical: {
        latex: `${sq.latex}^{2}=${coefL.latex}${lv.latex}`,
        text: `${sq.text}² = ${coefL.text}·${lv.text}`,
      },
      elements: [
        { label: 'Vértice', ...pt(vx, vy) },
        { label: 'Foco', ...pt(focus[0]!, focus[1]!) },
        {
          label: 'Directriz',
          latex: vertical ? `y=${num(h - p).latex}` : `x=${num(h - p).latex}`,
          text: vertical ? `y = ${num(h - p).text}` : `x = ${num(h - p).text}`,
        },
        {
          label: 'Eje',
          latex: vertical ? `x=${num(k).latex}` : `y=${num(k).latex}`,
          text: vertical ? `x = ${num(k).text}` : `y = ${num(k).text}`,
        },
        { label: 'Parámetro p', latex: num(p).latex, text: num(p).text },
        { label: 'Excentricidad', latex: '1', text: '1' },
        {
          label: 'Abre hacia',
          latex: `\\text{${vertical ? (p > 0 ? 'arriba' : 'abajo') : p > 0 ? 'la derecha' : 'la izquierda'}}`,
          text: vertical ? (p > 0 ? 'arriba' : 'abajo') : p > 0 ? 'la derecha' : 'la izquierda',
        },
      ],
      curves: [
        vertical
          ? { x: (t) => k + t, y: (t) => h + (t * t) / p4, t0: -60, t1: 60 }
          : { x: (t) => h + (t * t) / p4, y: (t) => k + t, t0: -60, t1: 60 },
      ],
      lines: [
        vertical
          ? { m: 0, b: h - p, kind: 'directrix' }
          : { m: null, b: 0, x0: h - p, kind: 'directrix' },
      ],
      points: [
        { x: vx, y: vy, label: 'V' },
        { x: focus[0]!, y: focus[1]!, label: 'F' },
      ],
    }
  }

  // ---------------------------------------------------------------- centradas
  const h = -D / (2 * A)
  const k = -E / (2 * C)
  const K = (D * D) / (4 * A) + (E * E) / (4 * C) - F // A(x−h)² + C(y−k)² = K
  if (Math.abs(K) < 1e-12 * Math.max(1, Math.abs(F))) {
    throw new CalcError(
      A * C > 0
        ? 'Cónica degenerada: un solo punto'
        : 'Cónica degenerada: dos rectas que se cortan',
    )
  }
  const X2 = K / A // denominador de (x − h)²
  const Y2 = K / C // denominador de (y − k)²
  const xs = shift('x', h)
  const ys = shift('y', k)
  const canon = (dx: number, dy: number, minus: boolean) => ({
    latex: `\\frac{${xs.latex}^{2}}{${num(Math.abs(dx)).latex}}${minus ? '-' : '+'}\\frac{${ys.latex}^{2}}{${num(Math.abs(dy)).latex}}=1`,
    text: `${xs.text}²/${num(Math.abs(dx)).text} ${minus ? '−' : '+'} ${ys.text}²/${num(Math.abs(dy)).text} = 1`,
  })

  if (A * C > 0) {
    if (X2 < 0) throw new CalcError('La ecuación no tiene puntos reales (elipse imaginaria)')
    if (Math.abs(A - C) < 1e-12 * Math.max(Math.abs(A), Math.abs(C))) {
      const r = Math.sqrt(X2)
      return {
        type: 'circle',
        name: CONIC_NAMES.circle,
        coef: [A, C, D, E, F],
        canonical: {
          latex: `${xs.latex}^{2}+${ys.latex}^{2}=${num(X2).latex}`,
          text: `${xs.text}² + ${ys.text}² = ${num(X2).text}`,
        },
        elements: [
          { label: 'Centro', ...pt(h, k) },
          { label: 'Radio', ...root(X2) },
          { label: 'Excentricidad', latex: '0', text: '0' },
        ],
        curves: [
          { x: (t) => h + r * Math.cos(t), y: (t) => k + r * Math.sin(t), t0: 0, t1: 2 * Math.PI },
        ],
        lines: [],
        points: [{ x: h, y: k, label: 'C' }],
      }
    }
    const horizontal = X2 > Y2
    const a = Math.sqrt(Math.max(X2, Y2))
    const b = Math.sqrt(Math.min(X2, Y2))
    const c = Math.sqrt(a * a - b * b)
    const e = c / a
    const f1 = horizontal ? [h - c, k] : [h, k - c]
    const f2 = horizontal ? [h + c, k] : [h, k + c]
    const v1 = horizontal ? [h - a, k] : [h, k - a]
    const v2 = horizontal ? [h + a, k] : [h, k + a]
    const dir = a / e
    return {
      type: 'ellipse',
      name: CONIC_NAMES.ellipse,
      coef: [A, C, D, E, F],
      canonical: canon(X2, Y2, false),
      elements: [
        { label: 'Centro', ...pt(h, k) },
        { label: 'Semieje mayor a', ...num(a) },
        { label: 'Semieje menor b', ...num(b) },
        { label: 'Semidistancia focal c', ...num(c) },
        {
          label: 'Focos',
          latex: `${pt(f1[0]!, f1[1]!).latex},\\ ${pt(f2[0]!, f2[1]!).latex}`,
          text: `${pt(f1[0]!, f1[1]!).text}, ${pt(f2[0]!, f2[1]!).text}`,
        },
        {
          label: 'Vértices',
          latex: `${pt(v1[0]!, v1[1]!).latex},\\ ${pt(v2[0]!, v2[1]!).latex}`,
          text: `${pt(v1[0]!, v1[1]!).text}, ${pt(v2[0]!, v2[1]!).text}`,
        },
        {
          label: 'Eje mayor',
          latex: horizontal ? `y=${num(k).latex}` : `x=${num(h).latex}`,
          text: horizontal ? `y = ${num(k).text}` : `x = ${num(h).text}`,
        },
        { label: 'Excentricidad', ...num(e) },
        {
          label: 'Directrices',
          latex: horizontal
            ? `x=${num(h - dir).latex},\\ x=${num(h + dir).latex}`
            : `y=${num(k - dir).latex},\\ y=${num(k + dir).latex}`,
          text: horizontal
            ? `x = ${num(h - dir).text}, x = ${num(h + dir).text}`
            : `y = ${num(k - dir).text}, y = ${num(k + dir).text}`,
        },
      ],
      curves: [
        {
          x: (t) => h + Math.sqrt(X2) * Math.cos(t),
          y: (t) => k + Math.sqrt(Y2) * Math.sin(t),
          t0: 0,
          t1: 2 * Math.PI,
        },
      ],
      lines: horizontal
        ? [
            { m: null, b: 0, x0: h - dir, kind: 'directrix' },
            { m: null, b: 0, x0: h + dir, kind: 'directrix' },
          ]
        : [
            { m: 0, b: k - dir, kind: 'directrix' },
            { m: 0, b: k + dir, kind: 'directrix' },
          ],
      points: [
        { x: h, y: k, label: 'C' },
        { x: f1[0]!, y: f1[1]!, label: 'F₁' },
        { x: f2[0]!, y: f2[1]!, label: 'F₂' },
      ],
    }
  }

  // ---------------------------------------------------------------- hipérbola
  const horizontal = X2 > 0 // (x−h)²/a² − (y−k)²/b² = 1
  const a = Math.sqrt(Math.abs(horizontal ? X2 : Y2))
  const b = Math.sqrt(Math.abs(horizontal ? Y2 : X2))
  const c = Math.sqrt(a * a + b * b)
  const e = c / a
  const slope = horizontal ? b / a : a / b
  const f1 = horizontal ? [h - c, k] : [h, k - c]
  const f2 = horizontal ? [h + c, k] : [h, k + c]
  const v1 = horizontal ? [h - a, k] : [h, k - a]
  const v2 = horizontal ? [h + a, k] : [h, k + a]
  const dir = a / e
  const sL = num(slope)
  const asym = (sign: 1 | -1) => {
    const bb = k - sign * slope * h
    return {
      latex: `y=${sign < 0 ? '-' : ''}${sL.latex}x${bb === 0 ? '' : bb > 0 ? `+${num(bb).latex}` : `-${num(-bb).latex}`}`,
      text: `y = ${sign < 0 ? '−' : ''}${sL.text}x${bb === 0 ? '' : bb > 0 ? ` + ${num(bb).text}` : ` − ${num(-bb).text}`}`,
    }
  }
  const T = 4
  const curves: ParamCurve[] = horizontal
    ? [
        { x: (t) => h + a * Math.cosh(t), y: (t) => k + b * Math.sinh(t), t0: -T, t1: T },
        { x: (t) => h - a * Math.cosh(t), y: (t) => k + b * Math.sinh(t), t0: -T, t1: T },
      ]
    : [
        { x: (t) => h + b * Math.sinh(t), y: (t) => k + a * Math.cosh(t), t0: -T, t1: T },
        { x: (t) => h + b * Math.sinh(t), y: (t) => k - a * Math.cosh(t), t0: -T, t1: T },
      ]
  return {
    type: 'hyperbola',
    name: CONIC_NAMES.hyperbola,
    coef: [A, C, D, E, F],
    canonical: horizontal
      ? canon(X2, Y2, true)
      : {
          latex: `\\frac{${ys.latex}^{2}}{${num(Math.abs(Y2)).latex}}-\\frac{${xs.latex}^{2}}{${num(Math.abs(X2)).latex}}=1`,
          text: `${ys.text}²/${num(Math.abs(Y2)).text} − ${xs.text}²/${num(Math.abs(X2)).text} = 1`,
        },
    elements: [
      { label: 'Centro', ...pt(h, k) },
      { label: 'Semieje real a', ...num(a) },
      { label: 'Semieje imaginario b', ...num(b) },
      { label: 'Semidistancia focal c', ...num(c) },
      {
        label: 'Focos',
        latex: `${pt(f1[0]!, f1[1]!).latex},\\ ${pt(f2[0]!, f2[1]!).latex}`,
        text: `${pt(f1[0]!, f1[1]!).text}, ${pt(f2[0]!, f2[1]!).text}`,
      },
      {
        label: 'Vértices',
        latex: `${pt(v1[0]!, v1[1]!).latex},\\ ${pt(v2[0]!, v2[1]!).latex}`,
        text: `${pt(v1[0]!, v1[1]!).text}, ${pt(v2[0]!, v2[1]!).text}`,
      },
      {
        label: 'Asíntotas',
        latex: `${asym(1).latex},\\ ${asym(-1).latex}`,
        text: `${asym(1).text}; ${asym(-1).text}`,
      },
      { label: 'Excentricidad', ...num(e) },
      {
        label: 'Directrices',
        latex: horizontal
          ? `x=${num(h - dir).latex},\\ x=${num(h + dir).latex}`
          : `y=${num(k - dir).latex},\\ y=${num(k + dir).latex}`,
        text: horizontal
          ? `x = ${num(h - dir).text}, x = ${num(h + dir).text}`
          : `y = ${num(k - dir).text}, y = ${num(k + dir).text}`,
      },
    ],
    curves,
    lines: [
      { m: slope, b: k - slope * h, kind: 'asymptote' },
      { m: -slope, b: k + slope * h, kind: 'asymptote' },
      ...(horizontal
        ? ([
            { m: null, b: 0, x0: h - dir, kind: 'directrix' },
            { m: null, b: 0, x0: h + dir, kind: 'directrix' },
          ] as ConicLine[])
        : ([
            { m: 0, b: k - dir, kind: 'directrix' },
            { m: 0, b: k + dir, kind: 'directrix' },
          ] as ConicLine[])),
    ],
    points: [
      { x: h, y: k, label: 'C' },
      { x: f1[0]!, y: f1[1]!, label: 'F₁' },
      { x: f2[0]!, y: f2[1]!, label: 'F₂' },
    ],
  }
}
