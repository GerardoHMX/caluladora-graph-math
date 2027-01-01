import { describe, expect, it } from 'vitest'
import { formatFactored, toExpr } from '../src/engine/core/exact-format'
import { factorExact } from '../src/engine/core/exact-poly'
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
    ['(sqrt(2)*k+sqrt(2))/(k+1)', '√2'],
    ['1/abs((a-b)/(k+3))', '|a - b||k + 3|/(a^2 - 2ab + b^2)'],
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

describe('Factorizar polinomios', () => {
  const fact = (expr: string) => formatFactored(factorExact(exact(expr)!)!)!.text
  it.each([
    ['k^2-1', '(k - 1)(k + 1)'],
    ['k^2+2*k+1', '(k + 1)^2'],
    ['2*k^2-2', '2(k - 1)(k + 1)'],
    ['1-k^2', '-(k - 1)(k + 1)'],
    ['-k^2-1', '-(k^2 + 1)'],
    ['k^3-k', 'k(k - 1)(k + 1)'],
    ['3*k^2', '3k^2'],
    ['k^2/4-1', '(k - 2)(k + 2)/4'],
    ['6*k^2+5*k+1', '(2k + 1)(3k + 1)'],
    ['a^2-b^2', '(a - b)(a + b)'],
    ['a^2+2*a*b+b^2', '(a + b)^2'],
    ['a*b+a*c', 'a(b + c)'],
    ['a*c+a*d+b*c+b*d', '(a + b)(c + d)'],
    ['k^4-16', '(k - 2)(k + 2)(k^2 + 4)'],
    ['k^2-2', 'k^2 - 2'],
    ['k^2+1', 'k^2 + 1'],
    ['(k+1)^10', '(k + 1)^10'],
    ['(k-1)^2*(k+2)^3', '(k - 1)^2(k + 2)^3'],
  ])('factorizar %s → %s', (expr, text) => expect(fact(expr)).toBe(text))

  it.each(['1/k', 'sqrt(k)', 'k^11', 'sqrt(2)*k'])('%s no es un polinomio admitido', (e) =>
    expect(factorExact(exact(e)!)).toBeNull(),
  )

  it('LaTeX', () =>
    expect(formatFactored(factorExact(exact('k^2/4-1')!)!)!.latex).toBe(
      '\\frac{\\left(k-2\\right)\\left(k+2\\right)}{4}',
    ))

  it('en la calculadora', () => {
    const calc = new Calculator()
    const ev = (l: string) => calc.evaluate(l, { symbolic: true })
    const F = (l: string) => `\\operatorname{factorizar}\\left(${l}\\right)`
    const r = ev(F('k^2-1'))
    expect([r.display.text, r.unset]).toEqual(['(k - 1)(k + 1)', ['k']])
    expect(ev('\\mathrm{Ans}').display.text).toBe('k^2 - 1')
    expect(ev(`${F('k^2-1')}\\to P`).display.text).toBe('(k - 1)(k + 1)')
    expect(ev('P+1').display.text).toBe('k^2')
    expect(ev(F('\\pi^2-1')).alternate!.text).toBe('8.869604401')
    expect(ev(F('360')).display.text).toBe(calc.evaluate(F('360')).display.text)
    for (const l of ['\\frac{1}{k}', '\\sqrt{k}'])
      expect(() => ev(F(l))).toThrow('Factorizar requiere un entero o un polinomio')
    expect(() => ev(F('0.5'))).toThrow('Factorizar requiere un entero distinto de 0')
    ev('3\\to k')
    expect(calc.resolve(r).formatted.text).toBe('8')
  })
})
