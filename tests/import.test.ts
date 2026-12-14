import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { importCsv, importXlsx, parseCsv } from '../src/export/import-table'

describe('Importar datos', () => {
  it('CSV con comas y encabezado', () => {
    const t = importCsv('a.csv', 'masa,velocidad\n2,5\n2,10\n')
    expect(t.headers).toEqual(['masa', 'velocidad'])
    expect(t.rows).toEqual([
      ['2', '5'],
      ['2', '10'],
    ])
  })
  it('CSV con punto y coma (Excel en español) y sin encabezado', () => {
    const t = importCsv('b.csv', '1;2,5\n3;4,5\n')
    expect(t.headers).toEqual(['Columna 1', 'Columna 2'])
    expect(t.rows[0]).toEqual(['1', '2,5'])
  })
  it('comillas y BOM', () => {
    expect(parseCsv('"a,b",c\n"x ""y""",z', ',')).toEqual([
      ['a,b', 'c'],
      ['x "y"', 'z'],
    ])
    expect(importCsv('c.csv', '﻿t\n1\n').headers).toEqual(['t'])
  })
  it('tabuladores (pegado desde Excel)', () => {
    expect(importCsv('d.txt', 'x\ty\n1\t2\n').rows).toEqual([['1', '2']])
  })
  it('Excel: primera hoja, fórmulas por su resultado', async () => {
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('Datos')
    ws.addRow(['t', 'T'])
    ws.addRow([0, 20])
    ws.addRow([1, { formula: 'B2+5', result: 25 }])
    const buf = Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer)
    const t = await importXlsx('e.xlsx', buf)
    expect(t.headers).toEqual(['t', 'T'])
    expect(t.rows).toEqual([
      ['0', '20'],
      ['1', '25'],
    ])
  })
})
