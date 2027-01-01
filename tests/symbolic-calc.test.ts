import { beforeEach, describe, expect, it } from 'vitest'
import { CalcError, Calculator, setDecimals } from '../src/engine/index'

let calc: Calculator
const ev = (l: string) => calc.evaluate(l, { symbolic: true })
const show = (l: string) => ev(l).display.text

beforeEach(() => {
  calc = new Calculator()
})

describe('Calculadora con símbolos', () => {
  it('conserva el símbolo y ofrece el decimal', () => {
    const r = ev('2\\pi+3\\pi')
    expect([r.display.text, r.alternate!.text]).toEqual(['5π', '15.70796327'])
    expect(ev('2\\ctec+3\\ctec').alternate!.text).toBe('1498962290')
  })

  it('sin la opción nada cambia', () => {
    const r = calc.evaluate('2\\pi+3\\pi')
    expect([r.display.text, r.exact]).toEqual(['15.70796327', null])
    expect(() => calc.evaluate('2k')).toThrow('Variable sin valor: k')
  })

  it('lo racional queda como hoy', () => {
    const r = ev('\\frac{1}{3}+\\frac{1}{6}')
    expect([r.display.text, r.alternate!.text, r.exact]).toEqual(['1/2', '0.5', null])
    expect(show('\\sqrt{2}\\cdot\\frac{\\sqrt{2}}{4}')).toBe('1/2')
    expect(show('\\sqrt{-2}')).toBe('1.414213562i')
    expect(show('2^{100}')).toBe(calc.evaluate('2^{100}').display.text)
    expect(show('20\\%')).toBe('0.2')
  })

  it('Ans y variables encadenan', () => {
    ev('5\\pi')
    expect(show('\\mathrm{Ans}\\times2')).toBe('10π')
    ev('5\\pi\\to A')
    expect(show('\\frac{A}{5}')).toBe('π')
    expect(calc.vars.get('A')).toBeCloseTo(5 * Math.PI, 12)
  })

  it('letras sin valor', () => {
    const r = ev('2k+3k')
    expect([r.display.text, r.value, r.unset]).toEqual(['5k', null, ['k']])
    expect(() => calc.resolve(r)).toThrow('k no tiene valor: guárdalo con 4 → k')
    ev('4\\to k')
    expect(calc.missing(r)).toEqual([])
    expect(calc.resolve(r).formatted.text).toBe('20')
    expect(show('2k+3k')).toBe('20')
  })

  it('varias letras sin valor', () =>
    expect(() => calc.resolve(ev('n+s'))).toThrow(
      'n, s no tienen valor: guárdalos, por ejemplo con 4 → n',
    ))

  it('las letras griegas se nombran con su símbolo', () => {
    const r = ev('\\theta+x_1')
    expect(calc.missing(r)).toEqual(['θ', 'x_1'])
    expect(() => calc.resolve(r)).toThrow('θ, x_1 no tienen valor')
  })

  it('letras que se cancelan', () => {
    expect([show('k-k'), show('\\frac{k}{k}')]).toEqual(['0', '1'])
    expect(calc.ans).toBe(1)
  })

  it('variable con letras: usa el valor cuando llega', () => {
    ev('2k\\to A')
    expect([calc.hasVar('A'), calc.vars.has('A'), show('A+1')]).toEqual([true, false, '2k + 1'])
    expect(() => ev('\\ln\\left(A\\right)')).toThrow('Variable sin valor: k')
    ev('4\\to k')
    expect(show('A+1')).toBe('9')
    // También dentro de funciones sin forma exacta, y sin guardar A como número.
    expect(ev('\\ln\\left(A\\right)').value).toBeCloseTo(Math.log(8), 12)
    expect(calc.vars.has('A')).toBe(false)
  })

  it('guardar letras borra el número anterior', () => {
    ev('7\\to Q')
    ev('2k\\to Q')
    expect(() => calc.evaluate('Q')).toThrow('Variable sin valor: Q')
  })

  it('autorreferencia directa e indirecta', () => {
    expect(() => ev('2k\\to k')).toThrow('Variable sin valor: k')
    expect(calc.hasVar('k')).toBe(false)
    ev('2b\\to a')
    expect(() => ev('3a\\to b')).toThrow('Variable sin valor: b')
  })

  it('una escritura externa en vars manda', () => {
    ev('5\\pi\\to A')
    calc.vars.set('A', 3)
    expect(show('A')).toBe('3')
  })

  it('sin símbolos, Ans con letras nombra la letra', () => {
    ev('5k')
    expect(() => calc.evaluate('\\mathrm{Ans}+1')).toThrow('Variable sin valor: k')
  })

  it('errores', () => {
    expect(() => ev('\\ln\\left(k\\right)')).toThrow('Variable sin valor: k')
    expect(() => ev('\\left(k+1\\right)^{9}')).toThrow('Expresión demasiado larga')
    expect(() => ev('3\\to\\pi')).toThrow('No se puede asignar')
    expect(() => ev('\\frac{\\pi}{0}')).toThrow('división entre cero')
    expect(show('\\left(\\pi+1\\right)^{9}')).toBe(
      calc.evaluate('\\left(\\pi+1\\right)^{9}').display.text,
    )
  })

  it('un error no cambia Ans ni las variables', () => {
    ev('5\\pi\\to A')
    expect(() => ev('\\left(k+1\\right)^{9}\\to A')).toThrow()
    expect([show('\\mathrm{Ans}'), show('A')]).toEqual(['5π', '5π'])
  })

  it('reset y reformat', () => {
    const r = ev('5\\pi')
    setDecimals(2)
    const f = calc.reformat(r)
    setDecimals(null)
    expect([f.display.text, f.alternate!.text]).toEqual(['5π', '15.71'])
    ev('2k\\to A')
    calc.reset()
    expect([calc.hasVar('A'), show('\\mathrm{Ans}')]).toEqual([false, '0'])
  })

  it('√k con k negativo da un complejo', () => {
    const r = ev('\\sqrt{k}')
    ev('-4\\to k')
    expect(calc.resolve(r).formatted.text).toBe('2i')
  })

  it('raíces y ángulos: errores y decimales de hoy', () => {
    expect(() => ev('\\tan\\left(90\\right)')).toThrow(/tangente/)
    expect(ev('\\sqrt[3]{16}').alternate!.text).toBe('2.5198421')
    const sen60 = '\\operatorname{sen}\\left(60^{\\circ}\\right)'
    expect([show(sen60), ev(sen60).alternate!.text]).toEqual(['√3/2', '0.8660254038'])
    expect(show('\\operatorname{sen}^{2}\\left(60\\right)')).toBe('3/4')
    calc.angle = 'rad'
    expect(show(sen60)).toBe('√3/2')
    expect(show('\\operatorname{sen}\\left(\\pi\\right)')).toBe('0')
  })

  it('una variable que no se puede calcular no bloquea las demás operaciones', () => {
    ev('\\sqrt[3]{k}\\to A')
    ev('\\sqrt{-4}\\to k')
    expect(show('1+1')).toBe('2')
    expect(() => ev('A+1')).toThrow(CalcError)
    expect(ev('5\\to A').value).toBe(5)
    ev('\\mathrm{Ans}+\\sqrt{2}\\to A')
    expect(show('A')).toBe('√2 + 5')
    calc.vars.delete('k')
    ev('\\sqrt[3]{k}\\to A')
    ev('8\\to k')
    expect(show('A+1')).toBe('3')
  })

  it('las matrices sin valor no son letras', () => {
    expect(() => ev('\\mathrm{MatB}\\times\\mathrm{MatA}')).toThrow('Variable sin valor: Mat')
  })

  it('una letra que pasa a ser una matriz no se reordena', () => {
    const r = ev('nk')
    ev('n k\\to P')
    const matrix = (rows: string) => `\\begin{bmatrix}${rows}\\end{bmatrix}`
    ev(`${matrix('1&2\\\\3&4')}\\to k`)
    ev('2\\to n')
    expect(() => calc.resolve(r)).toThrow('k es una matriz: vuelve a escribir la operación')
    expect(() => ev('P+1')).toThrow('k es una matriz')
    expect(show('1+1')).toBe('2')
  })

  it('un cero exacto es 0, no el error de redondeo', () => {
    expect(show('\\sqrt{3}\\cdot\\sqrt{3}-3')).toBe('0')
    expect(calc.ans).toBe(0)
    expect(show('\\left(\\sqrt{2}+\\sqrt{3}\\right)^{2}-5-2\\sqrt{6}')).toBe('0')
    expect(() => ev('\\frac{1}{\\sqrt{3}\\cdot\\sqrt{3}-3}')).toThrow('división entre cero')
  })

  it('k^(1/3) no cambia de valor según cuándo se guarde k', () => {
    // math.js da un complejo para (−8)^(1/3); ∛ da siempre la raíz real.
    expect(() => ev('k^{\\frac{1}{3}}')).toThrow('Variable sin valor: k')
    expect(show('\\sqrt[3]{k}')).toBe('∛k')
    expect(show('\\pi^{\\frac{1}{3}}')).toBe('∛π')
  })

  it('reformat actualiza los coeficientes decimales y conserva los factores', () => {
    const r = ev('\\frac{k}{30000000}+\\frac{1}{2}')
    const f = ev('\\operatorname{factorizar}\\left(k^2-1\\right)')
    setDecimals(2)
    const fresh = ev('\\frac{k}{30000000}+\\frac{1}{2}').display.text
    const shown = [calc.reformat(r), calc.reformat(f)].map((x) => x.display.text)
    setDecimals(null)
    expect(shown).toEqual([fresh, '(k - 1)(k + 1)'])
    expect(fresh).not.toBe(r.display.text)
  })

  it('factorizar un entero en el que las letras se cancelan', () => {
    const F = (l: string) => `\\operatorname{factorizar}\\left(${l}\\right)`
    expect(show(F('k-k+6'))).toBe(show(F('6')))
    expect(ev(`${F('k-k+6')}\\to P`).assigned).toBe('P')
    expect(() => ev(F('k-k'))).toThrow('Factorizar requiere un entero distinto de 0')
  })
})
