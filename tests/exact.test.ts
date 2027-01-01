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
const showIn = (angle: 'deg' | 'rad', expr: string) => shown(exact(expr, angle))?.text ?? null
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

describe('Raíces', () => {
  it.each([
    ['nthRoot(16,3)', '2∛2'],
    ['nthRoot(-8,3)', '-2'],
    ['1/nthRoot(2,3)', '∛4/2'],
    ['sqrt(2)*nthRoot(2,3)', '⁶√32'],
    ['sqrt(pi)', '√π'],
    ['sqrt(4*pi)', '2√π'],
    ['sqrt(2*pi)', '√(2π)'],
    ['sqrt(4*k)', '2√k'],
    ['sqrt(k)*sqrt(k)', 'k'],
    ['1/sqrt(k)', '√k/k'],
    ['sqrt(k^2)', '|k|'],
    ['sqrt(k^4)', 'k^2'],
    ['sqrt(a*b)', '√(ab)'],
    ['sqrt(a*b)^2', 'ab'],
    ['sqrt(a)*sqrt(b)', '√a·√b'],
    ['sqrt(-k)', '√(-k)'],
    ['nthRoot(k^3,3)', 'k'],
    ['nthRoot(a*b,3)', '∛a·∛b'],
    ['nthRoot(8*k+8,3)', '2∛(k + 1)'],
    ['sqrt(k+1)', '√(k + 1)'],
    ['sqrt(k+1)^2', 'k + 1'],
    ['1/sqrt(k+1)', '√(k + 1)/(k + 1)'],
    ['k^(1/2)', '√k'],
    ['abs(k)', '|k|'],
    ['abs(k)^2', 'k^2'],
    ['abs(1-k)', '|k - 1|'],
    ['abs(-3*k)', '3|k|'],
    ['abs(1-pi)', 'π - 1'],
    ['sqrt(3+2*sqrt(2))', '√(2√2 + 3)'],
    ['sqrt(0*k)', '0'],
  ])('%s → %s', (expr, text) => expect(show(expr)).toBe(text))

  it.each(['sqrt(1-sqrt(2))', 'sqrt(-pi)', 'nthRoot(pi,4)', '(-8)^(1/3)'])(
    '%s: sin forma exacta',
    (e) => expect(exact(e)).toBeNull(),
  )

  it('LaTeX', () => {
    expect(latex('nthRoot(16,3)')).toBe('2\\sqrt[3]{2}')
    expect(latex('sqrt(k+1)')).toBe('\\sqrt{k+1}')
    expect(latex('abs(k)')).toBe('\\left|k\\right|')
  })

  it('toExpr conserva el valor con letras positivas y negativas', () => {
    for (const e of [
      'sqrt(k^3)',
      'sqrt(4*k^2*b)',
      'nthRoot(16*k,3)',
      '1/sqrt(k)',
      'sqrt(1/k)',
      'sqrt(b*k)',
    ])
      for (const k of [3, -3])
        for (const b of [2, -5]) {
          const d = mathjs.subtract(
            mathjs.evaluate(toExpr(exact(e)!), { k, b }),
            mathjs.evaluate(e, { k, b }),
          )
          expect(mathjs.abs(d as never) as unknown as number, `${e} k=${k} b=${b}`).toBeLessThan(
            1e-12,
          )
        }
  })
})

describe('Ángulos notables', () => {
  // grados → [seno, tangente]
  const values: Record<string, [string, string | null]> = {
    0: ['0', '0'],
    30: ['1/2', '√3/3'],
    45: ['√2/2', '1'],
    60: ['√3/2', '√3'],
    90: ['1', null],
    120: ['√3/2', '-√3'],
    135: ['√2/2', '-1'],
    210: ['-1/2', '√3/3'],
    300: ['-√3/2', '-√3'],
  }
  it.each(Object.entries(values))('%s°', (d, [sin, tan]) => {
    for (const [angle, arg] of [
      ['deg', d],
      ['rad', `${d}*pi/180`],
    ] as const) {
      expect(showIn(angle, `sin(${arg})`)).toBe(sin)
      if (tan) expect(showIn(angle, `tan(${arg})`)).toBe(tan)
      else expect(showIn(angle, `tan(${arg})`)).toBeNull()
    }
  })

  it('las demás funciones', () => {
    expect(showIn('deg', 'cos(45)')).toBe('√2/2')
    expect(showIn('deg', 'cot(30)')).toBe('√3')
    expect(showIn('deg', 'cot(90)')).toBe('0')
    expect(showIn('deg', 'sec(30)')).toBe('2√3/3')
    expect(showIn('deg', 'csc(-60)')).toBe('-2√3/3')
    expect(showIn('deg', 'csc(0)')).toBeNull()
    expect(showIn('rad', 'sin(60)')).toBeNull()
    expect(showIn('rad', 'sin(k)')).toBeNull()
  })
})
