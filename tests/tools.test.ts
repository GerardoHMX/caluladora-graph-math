import { describe, expect, it } from 'vitest'
import { CONSTANTS } from '../src/engine/tools/constants'
import { convertUnit } from '../src/engine/tools/units'
import {
  amortization,
  compoundInterest,
  effectiveRate,
  irr,
  nominalRate,
  npv,
  payback,
  simpleInterest,
  solveTvm,
} from '../src/engine/tools/finance'
import { displayValue, shiftFormula, Sheet, toExcelSyntax } from '../src/engine/tools/sheet'

describe('Constantes (spec §22)', () => {
  it('incluye las de la especificación', () => {
    for (const id of ['c', 'G', 'h', 'e', 'me', 'NA', 'kB', 'R'])
      expect(CONSTANTS.some((c) => c.id === id)).toBe(true)
  })
  it('valores exactos del SI', () => {
    expect(CONSTANTS.find((c) => c.id === 'c')!.value).toBe(299792458)
    expect(CONSTANTS.find((c) => c.id === 'NA')!.value).toBe(6.02214076e23)
  })
})

describe('Unidades (spec §22)', () => {
  it.each([
    [1, 'length', 'in', 'cm', 2.54],
    [1, 'length', 'mi', 'km', 1.609344],
    [1, 'mass', 'lb', 'kg', 0.45359237],
    [100, 'temp', 'C', 'F', 212],
    [32, 'temp', 'F', 'C', 0],
    [0, 'temp', 'C', 'K', 273.15],
    [1, 'pressure', 'atm', 'kPa', 101.325],
    [760, 'pressure', 'mmHg', 'atm', 1.0000001425],
    [760, 'pressure', 'torr', 'atm', 1],
    [1, 'pressure', 'bar', 'psi', 14.503773773],
    [1, 'energy', 'kWh', 'MJ', 3.6],
    [1, 'energy', 'kcal', 'J', 4184],
    [1, 'power', 'hp', 'W', 745.69987158],
    [90, 'speed', 'kmh', 'ms', 25],
    [180, 'angle', 'deg', 'rad', Math.PI],
  ])('%d %s: %s → %s', (v, cat, from, to, expected) => {
    expect(convertUnit(v, cat, from, to)).toBeCloseTo(expected, 7)
  })
  it('no permite temperaturas bajo el cero absoluto', () => {
    expect(() => convertUnit(-300, 'temp', 'C', 'K')).toThrow(/cero absoluto/)
  })
})

describe('Finanzas (spec §21)', () => {
  it('interés simple', () =>
    expect(simpleInterest(10000, 0.05, 3)).toEqual({ interest: 1500, future: 11500 }))
  it('interés compuesto mensual', () => {
    expect(compoundInterest(10000, 0.12, 2, 12).future).toBeCloseTo(12697.346485, 5)
  })
  it('compuesto continuo', () =>
    expect(compoundInterest(1000, 0.05, 10, Infinity).future).toBeCloseTo(1648.7212707, 6))
  it('tasa efectiva y nominal', () => {
    expect(effectiveRate(0.12, 12)).toBeCloseTo(0.12682503, 8)
    expect(nominalRate(effectiveRate(0.12, 12), 12)).toBeCloseTo(0.12, 12)
  })
  it('TVM: pago de un préstamo de 100 000 a 12 meses al 1% mensual', () => {
    const pmt = solveTvm('pmt', { n: 12, i: 0.01, pv: 100000, fv: 0 })
    expect(pmt).toBeCloseTo(-8884.878867, 5)
  })
  it('TVM: tasa, plazo, valor presente y futuro (ida y vuelta)', () => {
    const base = { n: 12, i: 0.01, pv: 100000, pmt: -8884.878867, fv: 0 }
    expect(solveTvm('i', base)).toBeCloseTo(0.01, 8)
    expect(solveTvm('n', base)).toBeCloseTo(12, 6)
    expect(solveTvm('pv', base)).toBeCloseTo(100000, 2)
    expect(solveTvm('fv', { n: 10, i: 0.05, pv: -1000, pmt: 0 })).toBeCloseTo(1628.894627, 5)
  })
  it('anualidad anticipada', () => {
    expect(solveTvm('fv', { n: 5, i: 0.1, pv: 0, pmt: -100, due: 1 })).toBeCloseTo(671.561, 3)
  })
  it('amortización francesa', () => {
    const a = amortization(100000, 0.01, 12)
    expect(a.firstPayment).toBeCloseTo(8884.878867, 5)
    expect(a.rows[0]!.interest).toBeCloseTo(1000, 8)
    expect(a.rows[11]!.balance).toBe(0)
    expect(a.totalInterest).toBeCloseTo(6618.546404, 4)
  })
  it('amortización alemana', () => {
    const a = amortization(12000, 0.01, 12, 'aleman')
    expect(a.rows[0]!.payment).toBeCloseTo(1120, 8)
    expect(a.rows[11]!.payment).toBeCloseTo(1010, 8)
  })
  it('VPN, TIR y recuperación', () => {
    const flows = [-1000, 300, 400, 500]
    expect(npv(0.1, flows)).toBeCloseTo(-21.036814, 5)
    expect(irr(flows)).toBeCloseTo(0.0889633947, 8)
    expect(payback(flows)).toBeCloseTo(2.6, 10)
  })
})

describe('Hoja de cálculo (spec §19)', () => {
  it('energía cinética (ejemplo de la especificación)', () => {
    const s = new Sheet()
    s.set('A1', 'Masa (kg)')
    s.set('B1', 'Velocidad (m/s)')
    s.set('C1', 'Energía (J)')
    s.fillSeries('B2', 5, 5, 5)
    for (let r = 2; r <= 6; r++) s.set(`A${r}`, '2')
    s.set('C2', '=A2*B2^2/2')
    s.fillDown('C2', 4)
    expect([2, 3, 4, 5, 6].map((r) => s.get(`C${r}`))).toEqual([25, 100, 225, 400, 625])
    expect(s.input('C6')).toBe('=A6*B6^2/2')
  })
  it('funciones en español e inglés, rangos y separador ;', () => {
    const s = new Sheet()
    ;['1', '2', '3', '4'].forEach((v, i) => s.set(`A${i + 1}`, v))
    s.set('B1', '=SUMA(A1:A4)')
    s.set('B2', '=AVERAGE(A1:A4)')
    s.set('B3', '=SI(B1>5;"grande";"pequeño")')
    s.set('B4', '=REDONDEAR(PI();3)')
    s.set('B5', '=RAIZ(A4)+MAX(A1:A4)')
    s.set('B6', '=A1<=A2')
    expect([s.get('B1'), s.get('B2'), s.get('B3'), s.get('B4'), s.get('B5'), s.get('B6')]).toEqual([
      10,
      2.5,
      'grande',
      3.142,
      6,
      true,
    ])
  })
  it('errores como en Excel', () => {
    const s = new Sheet()
    s.set('A1', '=1/0')
    s.set('A2', '=NOEXISTE(3)')
    s.set('A3', '=A4+1')
    s.set('A4', '=A3+1')
    s.set('A5', '=A1+1')
    expect(displayValue(s.get('A1'))).toBe('#DIV/0!')
    expect(displayValue(s.get('A2'))).toBe('#NOMBRE?')
    expect(displayValue(s.get('A3'))).toBe('#CICLO!')
    expect(displayValue(s.get('A5'))).toBe('#DIV/0!')
  })
  it('referencias absolutas y relativas al copiar', () => {
    expect(shiftFormula('=A1*$B$1+$C2+D$3', 2, 1)).toBe('=B3*$B$1+$C4+E$3')
    expect(shiftFormula('=LOG10(A1)', 1, 0)).toBe('=LOG10(A2)')
    expect(shiftFormula('="A1"&B1', 1, 0)).toBe('="A1"&B2')
  })
  it('recalcula al cambiar un dato', () => {
    const s = new Sheet()
    s.set('A1', '3')
    s.set('B1', '=A1^2')
    s.set('A1', '4')
    expect(s.get('B1')).toBe(16)
  })
  it('sintaxis de Excel para exportar', () => {
    expect(toExcelSyntax('SUMA(A1:A3;2)+PROMEDIO(B1:B2)')).toBe('SUM(A1:A3,2)+AVERAGE(B1:B2)')
  })
})
