import { beforeEach, describe, expect, it } from 'vitest'
import { Calculator, CalcError } from '../src/engine'

let calc: Calculator
beforeEach(() => {
  calc = new Calculator({ angle: 'deg' })
})
const show = (l: string) => calc.evaluate(l).display.text
const num = (l: string) => calc.evaluate(l).value as number

describe('Calculator — cálculo científico (spec §2)', () => {
  it.each([
    ['1+2\\times3', '7'],
    ['\\frac{1}{3}+\\frac{1}{6}', '1/2'],
    ['0.75', '3/4'],
    ['2^{-2}', '1/4'],
    ['\\sqrt{2}', '1.414213562'],
    ['5!', '120'],
    ['200\\times15\\%', '30'],
    ['100+10\\%', '110'],
    ['\\left|-7.5\\right|', '7.5'],
    ['3\\times10^{12}', '3×10^12'],
    ['1\\div3\\times10^{-12}', '3.333333333×10^-13'],
    ['\\log100', '2'],
    ['\\ln\\exponentialE', '1'],
    ['\\operatorname{mcd}\\left(12,18\\right)', '6'],
    ['\\operatorname{mcm}\\left(4,6\\right)', '12'],
    ['\\operatorname{nCr}\\left(5,2\\right)', '10'],
    ['\\operatorname{nPr}\\left(5,2\\right)', '20'],
    ['\\operatorname{factorizar}\\left(360\\right)', '2^3 × 3^2 × 5'],
    ['\\operatorname{factorizar}\\left(97\\right)', '97'],
  ])('%s → %s', (latex, expected) => {
    expect(show(latex)).toBe(expected)
  })

  it('S⇔D: fracción con alternativa decimal', () => {
    const r = calc.evaluate('\\frac{1}{3}')
    expect(r.display.text).toBe('1/3')
    expect(r.alternate?.text).toBe('0.3333333333')
  })

  it('S⇔D: decimal con alternativa fracción', () => {
    const r = calc.evaluate('0.1+0.2')
    expect(r.display.text).toBe('3/10')
    expect(r.alternate?.text).toBe('0.3')
  })

  it('irracional sin fracción exacta', () => {
    expect(calc.evaluate('\\pi').alternate).toBeNull()
  })
})

describe('Calculator — variables y Ans', () => {
  it('asigna con → y reutiliza', () => {
    const r = calc.evaluate('5\\to A')
    expect(r.assigned).toBe('A')
    expect(num('2A')).toBe(10)
  })
  it('Ans guarda el último resultado', () => {
    calc.evaluate('6\\times7')
    expect(num('\\mathrm{Ans}+1')).toBe(43)
  })
  it('variable sin valor da error en español', () => {
    expect(() => calc.evaluate('Q+1')).toThrow('Variable sin valor: Q')
  })
  it('no permite asignar a pi', () => {
    expect(() => calc.evaluate('3\\to\\pi')).toThrow(CalcError)
  })
})

describe('Calculator — trigonometría (spec §10)', () => {
  it.each([
    ['\\sin\\left(30\\right)', 0.5],
    ['\\sin\\left(180\\right)', 0],
    ['\\cos\\left(90\\right)', 0],
    ['\\tan\\left(45\\right)', 1],
    ['sen\\left(90\\right)', 1],
    ['\\sin^{-1}\\left(1\\right)', 90],
    ['\\cosh\\left(0\\right)', 1],
  ])('DEG %s = %d', (latex, v) => expect(num(latex)).toBeCloseTo(v, 12))

  it('sin(180°) es exactamente 0', () => expect(show('\\sin\\left(180\\right)')).toBe('0'))
  it('tan(90°) da error matemático', () =>
    expect(() => calc.evaluate('\\tan\\left(90\\right)')).toThrow(/tangente/))

  it('RAD: sin(π) = 0 exacto', () => {
    calc.angle = 'rad'
    expect(show('\\sin\\left(\\pi\\right)')).toBe('0')
    expect(num('\\cos\\left(\\frac{\\pi}{3}\\right)')).toBeCloseTo(0.5, 14)
  })
  it('RAD: 30° se convierte', () => {
    calc.angle = 'rad'
    expect(num('\\sin\\left(30^{\\circ}\\right)')).toBeCloseTo(0.5, 14)
  })
})

describe('Calculator — análisis (spec §7)', () => {
  it('∫₀³ x² dx = 9 (ejemplo de la especificación)', () => {
    expect(show('\\int_{0}^{3}x^{2}\\,\\mathrm{d}x')).toBe('9')
  })
  it('d/dx(x³)|x=2 = 12', () => {
    expect(show('\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(x^{3}\\right)\\Bigr|_{x=2}')).toBe('12')
  })
  it('d²/dx²(x³)|x=2 = 12', () => {
    expect(show('\\frac{\\mathrm{d}^2}{\\mathrm{d}x^2}\\left(x^{3}\\right)\\Bigr|_{x=2}')).toBe(
      '12',
    )
  })
  it('Σ i² de 1 a 10 = 385', () => expect(show('\\sum_{i=1}^{10}i^{2}')).toBe('385'))
  it('Π i de 1 a 5 = 120', () => expect(show('\\prod_{i=1}^{5}i')).toBe('120'))
  it('∫ con trigonometría en radianes', () => {
    calc.angle = 'rad'
    expect(num('\\int_{0}^{\\pi}\\sin\\left(x\\right)\\,\\mathrm{d}x')).toBeCloseTo(2, 12)
  })
  it('las variables de la integral no se filtran al scope', () => {
    calc.evaluate('\\int_{0}^{1}x\\,\\mathrm{d}x')
    expect(calc.vars.has('x')).toBe(false)
  })
})

describe('Calculator — compileFunction', () => {
  it('compila y = x² − 4', () => {
    const f = calc.compileFunction('x^{2}-4')
    expect(f(3)).toBe(5)
  })
  it('acepta el prefijo y=', () => {
    expect(calc.compileFunction('y=2x')(4)).toBe(8)
  })
  it('usa variables guardadas', () => {
    calc.evaluate('3\\to a')
    expect(calc.compileFunction('ax')(2)).toBe(6)
  })
  it('valores fuera de dominio → NaN', () => {
    expect(calc.compileFunction('\\sqrt{x}')(-1)).toBeNaN()
  })
  it('variable sin valor → error', () => {
    expect(() => calc.compileFunction('kx')).toThrow('Variable sin valor: k')
  })
})

describe('Calculator — evaluateNumber', () => {
  it('no altera Ans', () => {
    calc.evaluate('7')
    expect(calc.evaluateNumber('\\frac{\\pi}{2}')).toBeCloseTo(Math.PI / 2, 14)
    expect(calc.ans).toBe(7)
  })
  it('rechaza asignaciones', () => {
    expect(() => calc.evaluateNumber('3\\to A')).toThrow(/solo se admite/)
  })
})

describe('Calculator — estadística y probabilidad', () => {
  it('media, mediana y desviación de una lista', () => {
    expect(show('\\operatorname{media}\\left(\\left[2,4,4,4,5,5,7,9\\right]\\right)')).toBe('5')
    expect(show('\\operatorname{mediana}\\left(\\left[1,3,2\\right]\\right)')).toBe('2')
  })
  it('normcd entre −1.96 y 1.96', () => {
    expect(num('\\operatorname{normcd}\\left(-1.96,1.96,0,1\\right)')).toBeCloseTo(0.9500042097, 9)
  })
  it('invnorm', () =>
    expect(num('\\operatorname{invnorm}\\left(0.975\\right)')).toBeCloseTo(1.959963985, 8))
  it('binompdf', () =>
    expect(num('\\operatorname{binompdf}\\left(3,10,0.5\\right)')).toBeCloseTo(0.1171875, 12))
  it('error de parámetros en español', () => {
    expect(() => calc.evaluate('\\operatorname{normpdf}\\left(0,0,-1\\right)')).toThrow(
      'σ debe ser positiva',
    )
  })
})
