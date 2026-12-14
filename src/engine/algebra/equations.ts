/**
 * Ecuaciones, inecuaciones y solver de fórmulas (spec §4, §6).
 */
import { findRoots } from '../analysis/functions'
import { clean, type RealFn } from '../analysis/numeric'
import { CalcError, type Calculator } from '../core/calculator'
import { formatNumber } from '../core/format'
import { distinctRealRoots, polynomialRoots, trimCoefficients, type Cx } from './polynomial'

type Relation = '=' | '<' | '>' | '<=' | '>='

/** Divide «lhs op rhs» al nivel superior (fuera de paréntesis). */
export function splitRelation(expr: string): { lhs: string; op: Relation; rhs: string } | null {
  let depth = 0
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i]!
    if (c === '(' || c === '[') depth++
    else if (c === ')' || c === ']') depth--
    else if (depth === 0 && (c === '=' || c === '<' || c === '>')) {
      if (c === '=' && (expr[i - 1] === '<' || expr[i - 1] === '>' || expr[i - 1] === '!')) continue
      let op: Relation = c as Relation
      let len = 1
      if ((c === '<' || c === '>') && expr[i + 1] === '=') {
        op = `${c}=` as Relation
        len = 2
      }
      const lhs = expr.slice(0, i).trim()
      const rhs = expr.slice(i + len).trim()
      if (!lhs || !rhs) throw new CalcError('Falta un lado de la ecuación')
      return { lhs, op, rhs }
    }
  }
  return null
}

function difference(lhs: string, rhs: string): string {
  return rhs === '0' ? lhs : `(${lhs}) - (${rhs})`
}

export type EquationResult =
  | { kind: 'polynomial'; degree: number; coefficients: number[]; roots: Cx[] }
  | { kind: 'identity' }
  | { kind: 'none' }
  | { kind: 'numeric'; roots: number[]; interval: [number, number] }

/**
 * Resuelve f(x) = g(x). Si es polinómica da todas las raíces (reales y complejas); si no,
 * busca numéricamente las raíces reales en el intervalo (puede no encontrarlas todas).
 */
export function solveEquation(
  calc: Calculator,
  latex: string,
  variable = 'x',
  interval: [number, number] = [-100, 100],
): EquationResult {
  const expr = calc.translate(latex)
  const rel = splitRelation(expr)
  if (rel && rel.op !== '=')
    throw new CalcError('Esto es una inecuación: usa la pestaña Inecuación')
  const diff = rel ? difference(rel.lhs, rel.rhs) : expr
  const coefs = calc.polynomialCoefficients(diff, variable)
  if (coefs) {
    const c = trimCoefficients(coefs)
    if (c.length === 1) return c[0] === 0 ? { kind: 'identity' } : { kind: 'none' }
    return { kind: 'polynomial', degree: c.length - 1, coefficients: c, roots: polynomialRoots(c) }
  }
  const f = calc.compileExpression(diff, variable)
  const [a, b] = interval
  if (!(b > a)) throw new CalcError('El intervalo de búsqueda no es válido')
  const roots = findRoots(f, a, b, 4000)
  return { kind: 'numeric', roots, interval }
}

/**
 * Solver de fórmulas: despeja numéricamente `unknown` con los demás valores conocidos.
 * Ej.: Ec = m·v²/2 con Ec = 100, m = 2 → v = −10 y v = 10.
 */
export function solveFormula(
  calc: Calculator,
  latex: string,
  unknown: string,
  known: Record<string, number>,
  guess?: number,
): number[] {
  const expr = calc.translate(latex)
  const rel = splitRelation(expr)
  if (!rel || rel.op !== '=')
    throw new CalcError('Escribe una fórmula con «=», por ejemplo E = m·c²')
  const diff = difference(rel.lhs, rel.rhs)
  const missing = calc
    .symbols(diff)
    .filter((s) => s !== unknown && !(s in known) && !calc.vars.has(s))
  if (missing.length) throw new CalcError(`Falta el valor de: ${missing.join(', ')}`)
  const f: RealFn = calc.compileExpression(diff, unknown, known)

  const found: number[] = []
  const push = (r: number) => {
    if (!Number.isFinite(r)) return
    if (!found.some((x) => Math.abs(x - r) <= 1e-9 * Math.max(1, Math.abs(x)))) found.push(r)
  }
  if (guess !== undefined && Number.isFinite(guess)) {
    const g = newtonFrom(f, guess)
    if (g !== null) push(g)
  }
  for (const R of [10, 1e3, 1e6]) {
    for (const r of findRoots(f, -R, R, 4000)) push(r)
  }
  if (!found.length)
    throw new CalcError('No se encontró solución. Prueba con un valor inicial distinto.')
  return found.map((r) => clean(r, 1)).sort((p, q) => p - q)
}

/** Newton con derivada numérica desde un valor inicial (método de la secante). */
function newtonFrom(f: RealFn, x0: number): number | null {
  let a = x0
  let b = x0 === 0 ? 1e-4 : x0 * (1 + 1e-4)
  let fa = f(a)
  let fb = f(b)
  for (let i = 0; i < 100; i++) {
    if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null
    if (fb === 0) return b
    const denom = fb - fa
    if (denom === 0) break
    const c = b - (fb * (b - a)) / denom
    a = b
    fa = fb
    b = c
    fb = f(b)
    if (Math.abs(b - a) < 1e-14 * Math.max(1, Math.abs(b))) break
  }
  return Number.isFinite(fb) && Math.abs(fb) < 1e-8 * Math.max(1, Math.abs(f(x0))) ? b : null
}

// ---------------------------------------------------------------------------
// Inecuaciones polinómicas
// ---------------------------------------------------------------------------

export interface Interval {
  lo: number
  hi: number
  loClosed: boolean
  hiClosed: boolean
}

export interface InequalityResult {
  intervals: Interval[]
  latex: string
  text: string
}

function fmtEnd(v: number, latex: boolean): string {
  if (v === -Infinity) return latex ? '-\\infty' : '−∞'
  if (v === Infinity) return latex ? '+\\infty' : '+∞'
  const f = formatNumber(v)
  return latex ? f.latex : f.text.replace(/^-/, '−')
}

export function formatIntervals(intervals: Interval[]): { latex: string; text: string } {
  if (!intervals.length) return { latex: '\\varnothing', text: '∅ (sin solución)' }
  if (intervals.length === 1 && intervals[0]!.lo === -Infinity && intervals[0]!.hi === Infinity) {
    return { latex: '\\mathbb{R}', text: 'ℝ (todos los reales)' }
  }
  const one = (iv: Interval, latex: boolean) => {
    if (iv.lo === iv.hi) return latex ? `\\{${fmtEnd(iv.lo, true)}\\}` : `{${fmtEnd(iv.lo, false)}}`
    const l = iv.loClosed ? '[' : '('
    const r = iv.hiClosed ? ']' : ')'
    return `${latex && l === '(' ? '\\left(' : latex ? '\\left[' : l}${fmtEnd(iv.lo, latex)}, ${fmtEnd(iv.hi, latex)}${latex ? (r === ')' ? '\\right)' : '\\right]') : r}`
  }
  return {
    latex: `x\\in ${intervals.map((iv) => one(iv, true)).join('\\cup ')}`,
    text: `x ∈ ${intervals.map((iv) => one(iv, false)).join(' ∪ ')}`,
  }
}

/** Resuelve p(x) op q(x) para polinomios. Ej.: x² − 5x + 6 > 0 → (−∞, 2) ∪ (3, +∞). */
export function solveInequality(calc: Calculator, latex: string, variable = 'x'): InequalityResult {
  const expr = calc.translate(latex)
  const rel = splitRelation(expr)
  if (!rel || rel.op === '=') throw new CalcError('Escribe una desigualdad: <, >, ≤ o ≥')
  const coefs = calc.polynomialCoefficients(difference(rel.lhs, rel.rhs), variable)
  if (!coefs) throw new CalcError('Solo se resuelven inecuaciones polinómicas')
  const c = trimCoefficients(coefs)
  const p = (x: number) => c.reduceRight((acc, k) => acc * x + k, 0)
  const holds = (v: number) => {
    const z = Math.abs(v) < 1e-12 ? 0 : v
    switch (rel.op) {
      case '<':
        return z < 0
      case '>':
        return z > 0
      case '<=':
        return z <= 0
      case '>=':
        return z >= 0
      default:
        return false
    }
  }
  const roots = c.length > 1 ? distinctRealRoots(c) : []
  const pts = [-Infinity, ...roots, Infinity]
  const raw: Interval[] = []
  for (let k = 0; k < pts.length - 1; k++) {
    const lo = pts[k]!
    const hi = pts[k + 1]!
    const mid =
      lo === -Infinity ? (hi === Infinity ? 0 : hi - 1) : hi === Infinity ? lo + 1 : (lo + hi) / 2
    if (holds(p(mid))) {
      raw.push({
        lo,
        hi,
        loClosed: lo !== -Infinity && holds(0),
        hiClosed: hi !== Infinity && holds(0),
      })
    }
  }
  // Raíces aisladas que cumplen (≤, ≥) aunque los intervalos vecinos no.
  for (const r of roots) {
    if (
      holds(0) &&
      !raw.some((iv) => (iv.lo === r && iv.loClosed) || (iv.hi === r && iv.hiClosed))
    ) {
      raw.push({ lo: r, hi: r, loClosed: true, hiClosed: true })
    }
  }
  raw.sort((a, b) => a.lo - b.lo || a.hi - b.hi)
  // Unir intervalos que se tocan en un extremo cerrado.
  const merged: Interval[] = []
  for (const iv of raw) {
    const last = merged[merged.length - 1]
    if (last && last.hi === iv.lo && (last.hiClosed || iv.loClosed)) {
      last.hi = iv.hi
      last.hiClosed = iv.hiClosed
    } else merged.push({ ...iv })
  }
  return { intervals: merged, ...formatIntervals(merged) }
}
