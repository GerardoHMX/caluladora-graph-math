/** Ayudas para probar las formas exactas a partir de expresiones de math.js. */
import { all, create } from 'mathjs'
import { symbol, toExact, type Exact, type Lookup } from '../../src/engine/core/exact'
import { formatExact } from '../../src/engine/core/exact-format'

export const mathjs = create(all!, {})

const lookup: Lookup = (n) => {
  if (n === 'pi' || n === 'e' || n.startsWith('cte_')) return symbol(n)
  if (n === 'phi') return symbol('cte_phi')
  return n === 'i' ? null : 'free'
}

export const exact = (expr: string, angle: 'deg' | 'rad' = 'deg'): Exact | null =>
  toExact(mathjs.parse(expr), {
    lookup,
    angle,
    numeric: (node) => {
      try {
        const v: unknown = node.compile().evaluate({})
        return typeof v === 'number' ? v : null
      } catch {
        return null
      }
    },
  })
const shown = (x: Exact | null) => (x ? formatExact(x) : null)
export const show = (expr: string) => shown(exact(expr))?.text ?? null
export const showIn = (angle: 'deg' | 'rad', expr: string) =>
  shown(exact(expr, angle))?.text ?? null
export const latex = (expr: string) => shown(exact(expr))?.latex ?? null
