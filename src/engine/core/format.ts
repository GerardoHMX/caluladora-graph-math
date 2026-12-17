/**
 * Formato de resultados para pantalla (LaTeX) y para texto plano (copiar, Excel, Word).
 * Regla general (como el modo «Norm» de las calculadoras): 10 cifras significativas, notación
 * científica fuera de [1e-9, 1e10). En Ajustes se puede fijar el número de decimales («Fix»).
 */
import type { Complex, Fraction, Matrix } from 'mathjs'

export const SIG_DIGITS = 10

/** Decimales elegidos en Ajustes (0 a 9) o null = automático. Solo afecta a lo que se muestra. */
let decimals: number | null = null

export function setDecimals(d: number | null): void {
  decimals = d === null ? null : Math.max(0, Math.min(9, Math.round(d)))
}

export function getDecimals(): number | null {
  return decimals
}

export class FactorResult {
  constructor(
    readonly n: number,
    readonly factors: ReadonlyArray<readonly [prime: number, exponent: number]>,
  ) {}
}

export interface Formatted {
  latex: string
  text: string
}

/** Mantisa y exponente con `digits` cifras significativas, sin ceros sobrantes. */
function splitNumber(x: number, digits: number): { mantissa: string; exp: number | null } {
  if (x === 0) return { mantissa: '0', exp: null }
  const abs = Math.abs(x)
  if (abs >= 1e10 || abs < 1e-9) {
    const [m, e] = x.toExponential(digits - 1).split('e') as [string, string]
    return { mantissa: stripZeros(m), exp: Number(e) }
  }
  let s = x.toPrecision(digits)
  if (s.includes('e')) {
    // toPrecision puede devolver notación exponencial para valores cercanos a los límites.
    s = Number(s).toString()
  }
  return { mantissa: stripZeros(s), exp: null }
}

function stripZeros(s: string): string {
  if (!s.includes('.')) return s
  return s.replace(/\.?0+$/, '')
}

/**
 * Con `d` decimales fijos. Los enteros quedan igual (5, no 5.00), y un número que se vería como
 * 0.00 sin serlo pasa a notación científica.
 */
function fixedNumber(x: number, d: number): { mantissa: string; exp: number | null } {
  const abs = Math.abs(x)
  // Redondeo decimal (1.005 → 1.01): se desplaza el exponente del texto, no se multiplica.
  const round = (v: number) => {
    const [m, e] = v.toExponential(14).split('e') as [string, string]
    return Number(`${Math.round(Number(`${m}e${Number(e) + d}`))}e-${d}`)
  }
  const rounded = round(abs)
  if (abs >= 1e10 || (rounded === 0 && d > 0)) {
    const [m, e] = x.toExponential(d).split('e') as [string, string]
    return { mantissa: m, exp: Number(e) }
  }
  return { mantissa: `${x < 0 && rounded !== 0 ? '-' : ''}${rounded.toFixed(d)}`, exp: null }
}

/** Número para mostrar, con los decimales elegidos en Ajustes. */
export function formatNumber(x: number, digits = SIG_DIGITS): Formatted {
  return format(x, digits, decimals)
}

/** Número sin el redondeo de Ajustes: datos que escribió la persona, constantes y campos. */
export function exactNumber(x: number, digits = SIG_DIGITS): Formatted {
  return format(x, digits, null)
}

function format(x: number, digits: number, fixed: number | null): Formatted {
  if (Number.isNaN(x)) return { latex: '\\text{indefinido}', text: 'indefinido' }
  if (!Number.isFinite(x))
    return { latex: x > 0 ? '\\infty' : '-\\infty', text: x > 0 ? '∞' : '-∞' }
  const { mantissa, exp } =
    fixed === null || Number.isInteger(x) ? splitNumber(x, digits) : fixedNumber(x, fixed)
  if (exp === null) return { latex: mantissa, text: mantissa }
  return {
    latex: `${mantissa}\\times10^{${exp}}`,
    text: `${mantissa}×10^${exp}`,
  }
}

/** Número en texto plano apto para Excel/CSV (punto decimal, «E» para exponentes). */
export function numberToPlain(x: number, digits = 15): string {
  if (!Number.isFinite(x)) return ''
  return Number(x.toPrecision(digits)).toString()
}

export function formatFraction(f: Fraction): Formatted {
  const s = Number(f.s)
  const n = f.n.toString()
  const d = f.d.toString()
  const sign = s < 0 ? '-' : ''
  if (d === '1') return { latex: `${sign}${n}`, text: `${sign}${n}` }
  return { latex: `${sign}\\frac{${n}}{${d}}`, text: `${sign}${n}/${d}` }
}

export function formatComplex(c: Complex): Formatted {
  const re = Math.abs(c.re) < 1e-14 * Math.max(1, Math.abs(c.im)) ? 0 : c.re
  const im = Math.abs(c.im) < 1e-14 * Math.max(1, Math.abs(c.re)) ? 0 : c.im
  if (im === 0) return formatNumber(re)
  const fi = formatNumber(Math.abs(im))
  const imPart = (s: string) => (s === '1' ? 'i' : `${s}i`)
  const sign = im < 0 ? '-' : '+'
  if (re === 0) {
    const lead = im < 0 ? '-' : ''
    return { latex: `${lead}${imPart(fi.latex)}`, text: `${lead}${imPart(fi.text)}` }
  }
  const fr = formatNumber(re)
  return {
    latex: `${fr.latex}${sign}${imPart(fi.latex)}`,
    text: `${fr.text} ${sign} ${imPart(fi.text)}`,
  }
}

/** Forma polar r∠θ de un complejo (θ en grados o radianes según el modo). */
export function formatPolar(c: Complex, angle: 'deg' | 'rad'): Formatted {
  const r = Math.hypot(c.re, c.im)
  let t = Math.atan2(c.im, c.re)
  if (angle === 'deg') t = (t * 180) / Math.PI
  const fr = formatNumber(r)
  const ft = formatNumber(Math.abs(t) < 1e-13 ? 0 : t)
  const unitL = angle === 'deg' ? '^{\\circ}' : ''
  const unitT = angle === 'deg' ? '°' : ' rad'
  return { latex: `${fr.latex}\\angle{${ft.latex}${unitL}}`, text: `${fr.text}∠${ft.text}${unitT}` }
}

/** Número para celdas de matriz: fracción si es exacta y sencilla (denominador ≤ 1000). */
function formatCell(v: unknown): Formatted {
  if (typeof v === 'number' && Number.isFinite(v) && !Number.isInteger(v)) {
    const f = toFractionApprox(v, 1000)
    if (f) {
      const [p, q] = f
      if (q === 1) return formatNumber(p)
      const sign = p < 0 ? '-' : ''
      return { latex: `${sign}\\frac{${Math.abs(p)}}{${q}}`, text: `${sign}${Math.abs(p)}/${q}` }
    }
  }
  if (typeof v === 'number' && Math.abs(v) < 1e-13) return formatNumber(0)
  return formatValue(v)
}

export function formatFactors(r: FactorResult): Formatted {
  if (r.factors.length === 0) return { latex: String(r.n), text: String(r.n) }
  const sign = r.n < 0 ? '-' : ''
  const latex = r.factors.map(([p, e]) => (e === 1 ? `${p}` : `${p}^{${e}}`)).join('\\times')
  const text = r.factors.map(([p, e]) => (e === 1 ? `${p}` : `${p}^${e}`)).join(' × ')
  return { latex: sign + latex, text: sign + text }
}

/** Formato genérico de cualquier valor de math.js. */
export function formatValue(value: unknown): Formatted {
  if (typeof value === 'number') return formatNumber(value)
  if (typeof value === 'boolean') {
    return value
      ? { latex: '\\text{Verdadero}', text: 'Verdadero' }
      : { latex: '\\text{Falso}', text: 'Falso' }
  }
  if (value instanceof FactorResult) return formatFactors(value)
  if (isFraction(value)) return formatFraction(value)
  if (isComplex(value)) return formatComplex(value)
  if (isMatrixLike(value)) {
    const arr = (
      typeof (value as Matrix).toArray === 'function' ? (value as Matrix).toArray() : value
    ) as unknown[]
    if (!Array.isArray(arr[0])) {
      // Vector: [a, b, c]
      const items = arr.map((c) => formatCell(c))
      return {
        latex: `\\left[${items.map((c) => c.latex).join(',\\ ')}\\right]`,
        text: `[${items.map((c) => c.text).join(', ')}]`,
      }
    }
    const rows = arr as unknown[][]
    const cells = rows.map((r) => r.map((c) => formatCell(c)))
    return {
      latex: `\\begin{bmatrix}${cells.map((r) => r.map((c) => c.latex).join('&')).join('\\\\')}\\end{bmatrix}`,
      text: `[${cells.map((r) => `[${r.map((c) => c.text).join(', ')}]`).join(', ')}]`,
    }
  }
  if (typeof value === 'function')
    return { latex: '\\text{Función definida}', text: 'Función definida' }
  if (typeof value === 'string') return { latex: `\\text{${value}}`, text: value }
  return { latex: `\\text{${String(value)}}`, text: String(value) }
}

export function isFraction(v: unknown): v is Fraction {
  return typeof v === 'object' && v !== null && (v as { isFraction?: boolean }).isFraction === true
}

export function isComplex(v: unknown): v is Complex {
  return typeof v === 'object' && v !== null && (v as { isComplex?: boolean }).isComplex === true
}

function isMatrixLike(v: unknown): boolean {
  return (
    Array.isArray(v) ||
    (typeof v === 'object' && v !== null && (v as { isMatrix?: boolean }).isMatrix === true)
  )
}

/**
 * Aproxima x por una fracción p/q (fracciones continuas) si es exacta dentro de la precisión
 * de doble. Devuelve null si no hay una fracción «razonable» (q ≤ maxDen).
 */
export function toFractionApprox(x: number, maxDen = 1_000_000): [number, number] | null {
  if (!Number.isFinite(x)) return null
  if (Number.isInteger(x)) return [x, 1]
  const sign = x < 0 ? -1 : 1
  let v = Math.abs(x)
  let h0 = 0
  let h1 = 1
  let k0 = 1
  let k1 = 0
  for (let iter = 0; iter < 64; iter++) {
    const a = Math.floor(v)
    const h2 = a * h1 + h0
    const k2 = a * k1 + k0
    if (k2 > maxDen) return null
    h0 = h1
    h1 = h2
    k0 = k1
    k1 = k2
    if (Math.abs(h1 / k1 - Math.abs(x)) <= 4 * Number.EPSILON * Math.abs(x)) return [sign * h1, k1]
    const frac = v - a
    if (frac < 1e-15) break
    v = 1 / frac
  }
  return null
}
