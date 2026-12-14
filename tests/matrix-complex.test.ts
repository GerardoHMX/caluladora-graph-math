import { beforeEach, describe, expect, it } from 'vitest'
import { Calculator } from '../src/engine'

let calc: Calculator
beforeEach(() => {
  calc = new Calculator({ angle: 'deg' })
})
const show = (l: string) => calc.evaluate(l).display.text
const M = '\\begin{pmatrix}1 & 2\\\\ 3 & 4\\end{pmatrix}'

describe('Matrices (spec §8)', () => {
  it('suma', () => expect(show(`${M}+${M}`)).toBe('[[2, 4], [6, 8]]'))
  it('producto', () => expect(show(`${M}\\times${M}`)).toBe('[[7, 10], [15, 22]]'))
  it('potencia', () => expect(show(`${M}^{2}`)).toBe('[[7, 10], [15, 22]]'))
  it('determinante', () => expect(show(`\\det\\left(${M}\\right)`)).toBe('-2'))
  it('determinante con barras (vmatrix)', () =>
    expect(show('\\begin{vmatrix}1 & 2\\\\ 3 & 4\\end{vmatrix}')).toBe('-2'))
  it('inversa con fracciones', () => expect(show(`${M}^{-1}`)).toBe('[[-2, 1], [3/2, -1/2]]'))
  it('inversa por nombre', () =>
    expect(show(`\\operatorname{inv}\\left(${M}\\right)`)).toBe('[[-2, 1], [3/2, -1/2]]'))
  it('transpuesta', () => expect(show(`${M}^{T}`)).toBe('[[1, 3], [2, 4]]'))
  it('escalonada reducida', () =>
    expect(
      show(
        '\\operatorname{escalonada}\\left(\\begin{pmatrix}1 & 2 & 3\\\\ 4 & 5 & 6\\end{pmatrix}\\right)',
      ),
    ).toBe('[[1, 0, -1], [0, 1, 2]]'))
  it('inversa 3×3 con resultado entero (sin «4/1»)', () => {
    calc.vars.set('MatA', [
      [2, 1, -1],
      [-3, -1, 2],
      [-2, 1, 2],
    ])
    expect(calc.evaluateValue('\\mathrm{MatA}^{-1}').text).toBe(
      '[[4, 3, -1], [-2, -2, 1], [5, 4, -1]]',
    )
  })
  it('variables de matriz', () => {
    calc.evaluate(`${M}\\to\\mathrm{MatA}`)
    expect(show('\\det\\left(\\mathrm{MatA}\\right)')).toBe('-2')
  })
  it('matriz singular sin inversa', () => {
    expect(() => calc.evaluate('\\begin{pmatrix}1 & 2\\\\ 2 & 4\\end{pmatrix}^{-1}')).toThrow()
  })
})

describe('Vectores (spec §9)', () => {
  const u = '\\left[1,2,3\\right]'
  const v = '\\left[4,5,6\\right]'
  it('suma y escalar', () => expect(show(`2${u}+${v}`)).toBe('[6, 9, 12]'))
  it('producto escalar', () =>
    expect(show(`\\operatorname{dot}\\left(${u},${v}\\right)`)).toBe('32'))
  it('producto vectorial', () =>
    expect(show(`\\operatorname{cruz}\\left(${u},${v}\\right)`)).toBe('[-3, 6, -3]'))
  it('módulo', () =>
    expect(show(`\\operatorname{norma}\\left(\\left[3,4\\right]\\right)`)).toBe('5'))
  it('ángulo entre vectores (grados)', () =>
    expect(show('\\operatorname{angulo}\\left(\\left[1,0\\right],\\left[0,1\\right]\\right)')).toBe(
      '90',
    ))
  it('vector unitario', () =>
    expect(show('\\operatorname{unitario}\\left(\\left[3,4\\right]\\right)')).toBe('[3/5, 4/5]'))
  it('vector columna desde pmatrix', () =>
    expect(show('\\begin{pmatrix}1\\\\ 2\\end{pmatrix}+\\left[1,1\\right]')).toBe('[2, 3]'))
})

describe('Números complejos (spec §11)', () => {
  it('aritmética', () => expect(show('\\left(2+3i\\right)\\left(1-i\\right)')).toBe('5 + i'))
  it('raíz de negativo', () => expect(show('\\sqrt{-4}')).toBe('2i'))
  it('módulo', () => expect(show('\\left|3+4i\\right|')).toBe('5'))
  it('argumento en grados', () => expect(show('\\arg\\left(1+i\\right)')).toBe('45'))
  it('conjugado', () => expect(show('\\operatorname{conj}\\left(2+3i\\right)')).toBe('2 - 3i'))
  it('partes real e imaginaria', () => {
    expect(show('\\operatorname{Re}\\left(2+3i\\right)')).toBe('2')
    expect(show('\\operatorname{Im}\\left(2+3i\\right)')).toBe('3')
  })
  it('forma polar como alternativa (S⇔D)', () => {
    const r = calc.evaluate('1+i')
    expect(r.alternate?.text).toBe('1.414213562∠45°')
  })
  it('entrada polar r∠θ', () => expect(show('2\\angle30')).toBe('1.732050808 + i'))
  it('polar en radianes', () => {
    calc.angle = 'rad'
    expect(calc.evaluate('2i').alternate?.text).toBe('2∠1.570796327 rad')
  })
  it('corriente alterna: Z = R + jX, I = V/Z', () => {
    calc.evaluate('3+4i\\to Z')
    const r = calc.evaluate('\\frac{100}{Z}')
    expect(r.display.text).toBe('12 - 16i')
    expect(r.alternate?.text).toBe('20∠-53.13010235°')
  })
})
