import { all, create } from 'mathjs'
import { describe, expect, it } from 'vitest'
import { ExactError, symbol, toExact, type Exact, type Lookup } from '../src/engine/core/exact'
import { formatExact, toExpr } from '../src/engine/core/exact-format'

const mathjs = create(all!, {})

const lookup: Lookup = (n) => {
  if (n === 'pi' || n === 'e' || n.startsWith('cte_')) return symbol(n)
  if (n === 'phi') return symbol('cte_phi')
  return n === 'i' ? null : 'free'
}

const exact = (expr: string, angle: 'deg' | 'rad' = 'deg'): Exact | null =>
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
const show = (expr: string) => shown(exact(expr))?.text ?? null
const latex = (expr: string) => shown(exact(expr))?.latex ?? null

describe('Forma exacta', () => {
  it.each([
    ['2*pi+3*pi', '5π'],
    ['pi/2+pi/3', '5π/6'],
    ['2*pi+3*e', '2π + 3e'],
    ['pi/2+1', '(π + 2)/2'],
    ['sqrt(8)+sqrt(2)', '3√2'],
    ['1/sqrt(2)', '√2/2'],
    ['sqrt(2)*sqrt(3)', '√6'],
    ['pi*sqrt(2)', 'π√2'],
    ['1+sqrt(2)', '√2 + 1'],
    ['sqrt(1/2)', '√2/2'],
    ['sqrt(2)^2', '2'],
    ['2*cte_c+3*cte_c', '5c'],
    ['2*k+3*k', '5k'],
    ['k^2*k', 'k^3'],
    ['2.5*pi', '5π/2'],
    ['k/k', '1'],
    ['k-k', '0'],
    ['(k+1)^2', 'k^2 + 2k + 1'],
    ['1/(2*k)', '1/(2k)'],
    ['k/(k+1)', 'k/(k + 1)'],
    ['phi^2-phi', '1'],
    ['1/phi', 'φ - 1'],
    ['-pi', '-π'],
    ['1/(1+sqrt(2))', '1/(√2 + 1)'],
    ['3!*pi', '6π'],
    ['20%*pi', 'π/5'],
    ['b+a+pi', 'π + a + b'],
  ])('%s → %s', (expr, text) => expect(show(expr)).toBe(text))

  it.each(['sin(20)', 'e^pi', 'sin(k)', 'log(k)', 'sqrt(-2)', 'i*pi'])(
    '%s: sin forma exacta',
    (e) => expect(exact(e)).toBeNull(),
  )

  it('LaTeX', () => {
    expect(latex('pi/2+pi/3')).toBe('\\frac{5\\pi}{6}')
    expect(latex('3*sqrt(2)')).toBe('3\\sqrt{2}')
    expect(latex('x_1+theta')).toBe('\\theta+x_{1}')
  })

  it('división entre cero', () => expect(() => exact('pi/(k-k)')).toThrow('división entre cero'))

  it('más de 8 términos no se muestra', () => expect(show('(k+1)^8')).toBeNull())

  it('coeficiente largo con letras: decimal', () =>
    expect(show('k/3000000')).toBe('3.333333333×10^-7·k'))

  it('exponentes enormes: no se congela', () => {
    const t = performance.now()
    for (const e of ['pi*2^(10^9)', 'k^(10^9)', '(k+1)^(10^9)'])
      expect(() => exact(e)).toThrow(ExactError)
    expect(performance.now() - t).toBeLessThan(500)
  })

  it('toExpr conserva el valor', () => {
    for (const e of ['5*pi/6', '1/(1+sqrt(2))', '2*pi+3*e'])
      expect(mathjs.evaluate(toExpr(exact(e)!))).toBeCloseTo(mathjs.evaluate(e) as number, 12)
  })
})
