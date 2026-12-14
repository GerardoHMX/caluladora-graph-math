import { describe, expect, it } from 'vitest'
import { evaluate } from 'mathjs'
import { latexToMath, LatexError } from '../src/engine/parser/latex'

const tr = (l: string, angle: 'deg' | 'rad' = 'rad') => latexToMath(l, { angle })
const ev = (l: string) => evaluate(tr(l)) as number

describe('latexToMath — aritmética', () => {
  it.each([
    ['1+2\\cdot3', 7],
    ['2\\times3', 6],
    ['8\\div2', 4],
    ['\\frac{1}{2}+\\frac{1}{4}', 0.75],
    ['2^{10}', 1024],
    ['2^3', 8],
    ['-2^{2}', -4],
    ['\\sqrt{16}', 4],
    ['\\sqrt[3]{27}', 3],
    ['\\sqrt[3]{-8}', -2],
    ['5!', 120],
    ['\\left(2+3\\right)!', 120],
    ['200\\times15\\%', 30],
    ['\\left|-3\\right|', 3],
    ['|-3|+1', 4],
    ['.5+1', 1.5],
    ['2\\left(3+1\\right)', 8],
    ['\\left(1+1\\right)\\left(2+1\\right)', 6],
    ['3\\times10^{5}', 300000],
    ['\\log100', 2],
    ['\\log\\left(1000\\right)', 3],
    ['\\log_{2}8', 3],
    ['\\ln\\left(e\\right)', 1],
    ['\\ln\\exponentialE', 1],
    ['\\operatorname{mcd}\\left(12,18\\right)', 6],
    ['\\operatorname{mcm}\\left(4,6\\right)', 12],
    ['\\operatorname{nCr}\\left(5,2\\right)', 10],
    ['\\operatorname{nPr}\\left(5,2\\right)', 20],
  ])('%s = %d', (latex, expected) => {
    expect(ev(latex)).toBeCloseTo(expected, 10)
  })
})

describe('latexToMath — multiplicación implícita y variables', () => {
  it('2x → 2 * x', () => expect(tr('2x')).toBe('2 * x'))
  it('2\\pi', () => expect(tr('2\\pi')).toBe('2 * pi'))
  it('AB = A·B', () => expect(tr('AB')).toBe('A * B'))
  it('x(x+1) con \\left', () => expect(tr('x\\left(x+1\\right)')).toBe('x * (x + 1)'))
  it('subíndices', () => expect(tr('x_{1}+x_2')).toBe('x_1 + x_2'))
  it('Ans', () => expect(tr('\\mathrm{Ans}+1')).toBe('ans + 1'))
  it('Ans escrito con letras', () => expect(tr('2Ans')).toBe('2 * ans'))
  it('pi escrito con letras', () => expect(tr('2pi')).toBe('2 * pi'))
  it('operatorname anidado de MathLive', () =>
    expect(tr('\\operatorname{\\mathrm{sen}}\\left(30\\right)')).toBe('sin(30)'))
})

describe('latexToMath — funciones en español', () => {
  it('sen como palabra', () => expect(tr('sen\\left(x\\right)')).toBe('sin(x)'))
  it('\\operatorname{sen}', () => expect(tr('\\operatorname{sen}x')).toBe('sin(x)'))
  it('tg', () => expect(tr('tg\\left(x\\right)')).toBe('tan(x)'))
  it('\\sin sin paréntesis toma el término', () => expect(tr('\\sin2x+1')).toBe('sin(2 * x) + 1'))
  it('inversa \\sin^{-1}', () => expect(tr('\\sin^{-1}\\left(1\\right)')).toBe('asin(1)'))
  it('potencia \\sin^{2}x', () => expect(tr('\\sin^{2}x')).toBe('(sin(x))^(2)'))
  it('\\sin x\\cos x = sin(x)·cos(x)', () => expect(tr('\\sin x\\cos x')).toBe('sin(x) * cos(x)'))
  it('2xsen(x)', () => expect(tr('2xsen\\left(x\\right)')).toBe('2 * x * sin(x)'))
})

describe('latexToMath — grados', () => {
  it('modo DEG: 30° se deja tal cual', () =>
    expect(tr('\\sin\\left(30^{\\circ}\\right)', 'deg')).toBe('sin(30)'))
  it('modo RAD: 30° se convierte', () =>
    expect(evaluate(tr('\\sin\\left(30^{\\circ}\\right)', 'rad'))).toBeCloseTo(0.5, 12))
  it('\\degree', () => expect(tr('90\\degree', 'deg')).toBe('90'))
})

describe('latexToMath — plantillas de análisis', () => {
  it('integral definida', () =>
    expect(tr('\\int_{0}^{3}x^{2}\\,\\mathrm{d}x')).toBe('integral(x^(2), x, 0, 3)'))
  it('integral con \\differentialD', () =>
    expect(tr('\\int_{0}^{1}x\\differentialD x')).toBe('integral(x, x, 0, 1)'))
  it('integral con dx simple', () => expect(tr('\\int_{0}^{1}x dx')).toBe('integral(x, x, 0, 1)'))
  it('sumatorio', () => expect(tr('\\sum_{i=1}^{10}i^{2}')).toBe('sumatorio(i^(2), i, 1, 10)'))
  it('sumatorio termina en +', () =>
    expect(tr('\\sum_{i=1}^{3}i+1')).toBe('sumatorio(i, i, 1, 3) + 1'))
  it('derivada en un punto', () =>
    expect(tr('\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(x^{3}\\right)\\Bigr|_{x=2}')).toBe(
      'derivada(x^(3), x, 2)',
    ))
  it('segunda derivada', () =>
    expect(tr('\\frac{\\mathrm{d}^2}{\\mathrm{d}x^2}\\left(x^{3}\\right)\\Bigr|_{x=2}')).toBe(
      'derivada2(x^(3), x, 2)',
    ))
  it('d/dx con d simple', () =>
    expect(tr('\\frac{d}{dx}\\left(x\\right)|_{x=1}')).toBe('derivada(x, x, 1)'))
  it('una fracción normal no es derivada', () => expect(tr('\\frac{d}{x}')).toBe('(d)/(x)'))
})

describe('latexToMath — asignación y errores', () => {
  it('5 → A', () => expect(tr('5\\to A')).toBe('A = (5)'))
  it('2+3 → B', () => expect(tr('2+3\\rightarrow B')).toBe('B = (2 + 3)'))
  it.each([
    ['\\placeholder{}+1', /completar/],
    ['\\frac{1}{', /llave/],
    ['\\left(1+2', /paréntesis/],
    ['5\\to 3', /variable/],
    ['\\int x dx', /límites/],
    ['\\unknowncmd', /no reconocido/],
    ['1,5', /punto decimal/],
    ['', /vacía/],
  ])('%s lanza error', (latex, msg) => {
    expect(() => tr(latex)).toThrow(LatexError)
    expect(() => tr(latex)).toThrow(msg)
  })
})
