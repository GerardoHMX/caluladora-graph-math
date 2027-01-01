import { describe, expect, it } from 'vitest'
import { toExpr } from '../src/engine/core/exact-format'
import { Calculator } from '../src/engine/index'
import { exact, mathjs, show } from './helpers/exact'

describe('Cocientes de polinomios', () => {
  it.each([
    ['(k^2-1)/(k-1)', 'k + 1'],
    ['(a^2-b^2)/(a-b)', 'a + b'],
    ['(k+1)/(k+1)', '1'],
    ['(k^2+2*k+1)/(k^2-1)', '(k + 1)/(k - 1)'],
    ['(2*k+2)/(4*k+4)', '1/2'],
    ['(pi^2-1)/(pi+1)', 'π - 1'],
    ['1/(k-1)-1/(k+1)', '2/(k^2 - 1)'],
    ['(1-k)/(k-1)', '-1'],
    ['(k^2+1)/(k+1)', '(k^2 + 1)/(k + 1)'],
    ['(sqrt(2)*k+k)/k', '√2 + 1'],
    ['(a*c+b*c)/(a*d+b*d)', 'c/d'],
    ['(k*phi+phi)/(k+1)', 'φ'],
  ])('%s → %s', (expr, text) => expect(show(expr)).toBe(text))

  it('el valor no cambia al simplificar', () => {
    for (const e of ['(a^3-b^3)/(a-b)', '(a^2*b-b)/(a*b+b)', '(k^4-16)/(k^2-4)'])
      for (const v of [
        { a: 3, b: 5, k: 7 },
        { a: -2, b: 0.5, k: 1.5 },
      ]) {
        const x = exact(e)!
        expect(x.den).toHaveLength(1)
        expect(mathjs.evaluate(toExpr(x), { ...v })).toBeCloseTo(
          mathjs.evaluate(e, { ...v }) as number,
          9,
        )
      }
  })

  it('lo cancelado se supone distinto de cero, salvo si la letra ya tiene valor', () => {
    const calc = new Calculator()
    const ev = (l: string) => calc.evaluate(l, { symbolic: true })
    const r = ev('\\frac{k^2-1}{k-1}')
    ev('1\\to k')
    expect(calc.resolve(r).formatted.text).toBe('2')
    expect(() => ev('\\frac{k^2-1}{k-1}')).toThrow()
  })

  it('un cociente muy grande no congela la ventana', () => {
    const t = performance.now()
    show('((a+b+c+d)^5+1)/((a+b-c-d)^5+2)')
    expect(performance.now() - t).toBeLessThan(1500)
  })
})
