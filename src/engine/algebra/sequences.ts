/**
 * Sucesiones y progresiones (spec §16): aritméticas, geométricas, término general y recurrentes.
 */
import { CalcError, type Calculator } from '../core/calculator'

export interface SequenceTerm {
  n: number
  value: number
  /** Suma parcial S_n. */
  sum: number
}

function table(values: number[], start: number): SequenceTerm[] {
  let s = 0
  return values.map((v, i) => {
    s += v
    return { n: start + i, value: v, sum: s }
  })
}

function checkCount(count: number): void {
  if (!Number.isInteger(count) || count < 1 || count > 1000)
    throw new CalcError('Número de términos entre 1 y 1000')
}

/** aₙ = a₁ + (n − 1)·d */
export function arithmetic(a1: number, d: number, count: number): SequenceTerm[] {
  checkCount(count)
  return table(
    Array.from({ length: count }, (_, i) => a1 + i * d),
    1,
  )
}

/** aₙ = a₁·r^(n − 1) */
export function geometric(a1: number, r: number, count: number): SequenceTerm[] {
  checkCount(count)
  return table(
    Array.from({ length: count }, (_, i) => a1 * r ** i),
    1,
  )
}

/** Término general aₙ = f(n) escrito en LaTeX con la variable n. */
export function explicitSequence(
  calc: Calculator,
  latex: string,
  count: number,
  start = 1,
): SequenceTerm[] {
  checkCount(count)
  const f = calc.compileExpression(calc.translate(latex), 'n')
  return table(
    Array.from({ length: count }, (_, i) => f(start + i)),
    start,
  )
}

/**
 * Recurrente: a_{n} en función de a_{n−1} (escrito «a») y a_{n−2} (escrito «b») y de n.
 * Ej.: Fibonacci → a + b con a₁ = 1, a₂ = 1.
 */
export function recursiveSequence(
  calc: Calculator,
  latex: string,
  initial: number[],
  count: number,
): SequenceTerm[] {
  checkCount(count)
  if (initial.length < 1 || initial.length > 2)
    throw new CalcError('Indica uno o dos términos iniciales')
  const f = calc.compileWith(calc.translate(latex))
  const values = initial.slice(0, count)
  for (let n = values.length + 1; values.length < count; n++) {
    const a = values[values.length - 1]!
    const b = values.length >= 2 ? values[values.length - 2]! : NaN
    const v = f({ n, a, b })
    if (!Number.isFinite(v)) throw new CalcError(`El término ${n} no es un número real`)
    values.push(v)
  }
  return table(values, 1)
}
