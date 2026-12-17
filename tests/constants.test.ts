import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { Calculator, CONSTANTS, constCommand, MATH_CONSTANTS, expandConstants } from '../src/engine'
import { prettyExpr } from '../src/engine/core/pretty'
import { symDerivative } from '../src/engine/core/symbolic'
import { buildDocx } from '../src/export/docx-export'
import { toExcelFormula } from '../src/export/excel-formula'
import { emptyNotebook } from '../src/notebook/model'

const cmd = (id: string) => `\\${constCommand(CONSTANTS.find((c) => c.id === id)!)}`

describe('Constantes insertadas como símbolo', () => {
  it.each(CONSTANTS)('$symbol ($name) vale lo mismo que su valor', (c) => {
    const calc = new Calculator()
    expect(calc.evaluate(cmd(c.id)).value).toBe(c.value)
    expect(Number(calc.evaluate(`${cmd(c.id)}\\cdot3`).value)).toBeCloseTo(c.value * 3, 10)
    // Un valor muy pequeño no debe mostrarse como 0.
    expect(calc.evaluate(`${cmd(c.id)}/7`).display.text).not.toBe('0')
    expect([...calc.vars.keys()]).toEqual([])
  })

  it('E = m·c² del electrón', () => {
    const r = new Calculator().evaluate(`${cmd('me')}\\cdot${cmd('c')}^{2}`)
    expect(r.value).toBeCloseTo(8.1871e-14, 17)
    expect(prettyExpr(r.expr)).toBe('mₑ·c²')
  })

  it('no choca con variables ni con el número e', () => {
    const calc = new Calculator()
    calc.evaluate('5\\to F')
    expect(calc.evaluate('F').value).toBe(5)
    expect(calc.evaluate(cmd('F')).value).toBe(96485.33212)
    expect(calc.evaluate(`${cmd('c')} F`).value).toBe(299792458 * 5)
    expect(calc.evaluate('e').value).toBeCloseTo(Math.E)
    expect(calc.evaluate(cmd('e')).value).toBe(1.602176634e-19)
    expect(() => calc.evaluate(`5\\to ${cmd('c')}`)).toThrow('No se puede asignar')
  })

  it('no aparece como parámetro de una gráfica ni incógnita', () => {
    const calc = new Calculator()
    expect(calc.symbols(calc.translate(`a x+${cmd('g')}`)).sort()).toEqual(['a', 'x'])
  })

  it('se muestra y se exporta con su símbolo', async () => {
    expect(expandConstants(`${cmd('hbar')}${cmd('c')} F`)).toMatch(/^\\hbar +c F$/)
    expect(expandConstants(`2\\cdot${cmd('c')}`)).toBe('2\\cdot c')
    expect(expandConstants(`2${cmd('me')}^{2}`)).toBe('2m_{e}^{2}')
    expect(toExcelFormula('2 * cte_c', { cells: {}, values: {}, angle: 'deg' })).toBe('2*299792458')
    const nb = emptyNotebook()
    const r = new Calculator().evaluate(`${cmd('me')}\\cdot${cmd('c')}^{2}`)
    nb.blocks.push({
      id: '1',
      type: 'calc',
      latex: r.input,
      expr: r.expr,
      resultLatex: r.display.latex,
      resultText: r.display.text,
      resultValue: Number(r.value),
      angle: 'deg',
    })
    const xml = await (
      await JSZip.loadAsync(await buildDocx(nb))
    )
      .file('word/document.xml')!
      .async('string')
    expect(xml).toContain('m:oMath')
    expect(xml).not.toMatch(/cte|cdot/)
  })

  it('en Simbólico conserva el símbolo', () => {
    const calc = new Calculator()
    const d = symDerivative(calc.translate(`${cmd('g')} x^{2}`), 'x')
    expect(d.latex + d.text).not.toContain('cte')
  })
})

describe('Constantes matemáticas', () => {
  it.each(MATH_CONSTANTS.filter((c) => c.value !== null))('$symbol vale lo que indica', (c) => {
    expect(Number(new Calculator().evaluate(c.latex).value)).toBeCloseTo(c.value!, 14)
  })
  it('i² = −1 y φ² = φ + 1', () => {
    const calc = new Calculator()
    expect(calc.evaluate('i^{2}').display.text).toBe('-1')
    expect(calc.evaluate(`${cmd('phi')}^{2}-${cmd('phi')}`).display.text).toBe('1')
  })
})
