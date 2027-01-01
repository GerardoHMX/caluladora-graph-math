import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { toExcelFormula } from '../src/export/excel-formula'
import { buildDocx, imageSize } from '../src/export/docx-export'
import { buildXlsx } from '../src/export/xlsx-export'
import { emptyNotebook, parseNotebook, type Notebook } from '../src/notebook/model'

// PNG de 1×1 px.
const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

function sample(): Notebook {
  const nb = emptyNotebook()
  nb.meta.title = 'Prueba'
  nb.blocks = [
    { id: '1', type: 'heading', text: 'Cálculos' },
    { id: '2', type: 'note', text: 'Línea 1\nLínea 2' },
    {
      id: '3',
      type: 'calc',
      latex: '\\frac{1}{3}+\\frac{1}{6}',
      expr: '(1)/(3) + (1)/(6)',
      resultLatex: '\\frac{1}{2}',
      resultText: '1/2',
      resultValue: 0.5,
      angle: 'deg',
    },
    {
      id: '4',
      type: 'calc',
      latex: '\\int_{0}^{3}x^{2}\\,\\mathrm{d}x',
      expr: 'integral(x^(2), x, 0, 3)',
      resultLatex: '9',
      resultText: '9',
      resultValue: 9,
      angle: 'deg',
    },
    {
      id: '5',
      type: 'graph',
      title: 'Gráfica',
      functions: [{ latex: 'x^{2}-4', expr: 'x^(2) - 4', color: '#0969da', label: 'y1' }],
      window: { xmin: -10, xmax: 10, ymin: -10, ymax: 10 },
      svg: '<svg/>',
      png: PNG,
      width: 960,
      height: 600,
      results: [{ label: 'Raíz', text: 'x = 2' }],
      angle: 'deg',
    },
    {
      id: '6',
      type: 'table',
      title: 'Energía cinética (m = 2)',
      columns: [
        { header: 'v', expr: null },
        { header: 'Ec = ½·2·v²', expr: '0.5 * 2 * x^(2)' },
      ],
      rows: [
        [5, 25],
        [10, 100],
        [15, 225],
        [20, 400],
        [25, 625],
      ],
      angle: 'deg',
    },
  ]
  return nb
}

describe('Cálculo con letras sin valor', () => {
  it('Excel recibe texto y Word se genera', async () => {
    const nb = emptyNotebook()
    nb.blocks = [
      {
        id: '1',
        type: 'calc',
        latex: '2k+3k',
        expr: '2 * k + 3 * k',
        resultLatex: '5k',
        resultText: '5k',
        resultValue: null,
        angle: 'deg',
      },
    ]
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await buildXlsx(nb)) as never)
    expect(wb.getWorksheet('Cálculos')!.getCell('C2').value).toBe('5k')
    const zip = await JSZip.loadAsync(await buildDocx(nb))
    expect(await zip.file('word/document.xml')!.async('string')).toContain('5')
  })
})

describe('toExcelFormula', () => {
  const ctx = { cells: { x: 'A2' }, values: { A: 5 }, angle: 'deg' as const }
  it.each([
    ['x^(2) - 4', '(A2^2)-4'],
    ['-x^2', '-(A2^2)'],
    ['sin(x)', 'SIN(RADIANS(A2))'],
    ['asin(x)', 'DEGREES(ASIN(A2))'],
    [
      'log10(x) + log(x)',
      '(LOG10(A2))+(LN(A2))'.replace(/\((LOG10\(A2\))\)/, '$1').replace(/\((LN\(A2\))\)/, '$1'),
    ],
    ['sqrt(x) * pi', 'SQRT(A2)*PI()'],
    ['A * x', '(5)*A2'],
    ['nthRoot(x, 3)', 'SIGN(A2)*ABS(A2)^(1/(3))'],
    ['combinations(5, 2)', 'COMBIN(5,2)'],
  ])('%s → %s', (expr, f) => expect(toExcelFormula(expr, ctx)).toBe(f))

  it('radianes: sin sin RADIANS', () => {
    expect(toExcelFormula('sin(x)', { ...ctx, angle: 'rad' })).toBe('SIN(A2)')
  })
  it('integral no es convertible', () => {
    expect(toExcelFormula('integral(x, x, 0, 1)', ctx)).toBeNull()
  })
  it('variable desconocida no es convertible', () => {
    expect(toExcelFormula('k * x', ctx)).toBeNull()
  })
})

describe('Exportar a Word', () => {
  it('genera ecuaciones nativas, imagen, tabla y tamaño A4', async () => {
    const buf = await buildDocx(sample())
    const zip = await JSZip.loadAsync(buf)
    const xml = await zip.file('word/document.xml')!.async('string')
    expect(xml.match(/<m:oMath>/g)?.length).toBe(3) // 2 cálculos + 1 función
    expect(xml).toContain('<m:f>') // fracción
    expect(xml).toContain('<m:nary>') // integral
    expect(xml).toContain('<w:tbl>')
    expect(xml).toContain('<w:pgSz w:w="11906" w:h="16838"')
    expect(Object.keys(zip.files).some((f) => f.startsWith('word/media/'))).toBe(true)
    expect(xml).toContain('Energía cinética (m = 2)')
  })

  it('un cuaderno antiguo en Carta se abre en A4', () => {
    const old = JSON.stringify({ ...sample(), meta: { ...sample().meta, pageSize: 'Letter' } })
    expect(parseNotebook(old).meta.pageSize).toBe('A4')
  })
})

describe('Exportar a Excel', () => {
  it('tabla de energía cinética con fórmulas reales (spec §19)', async () => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await buildXlsx(sample())) as unknown as ArrayBuffer)
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Cálculos', 'Gráfica 1', 'Tabla 1'])
    const t = wb.getWorksheet('Tabla 1')!
    expect(t.getCell('A4').value).toBe(5)
    const b4 = t.getCell('B4').value as ExcelJS.CellFormulaValue
    expect(b4.formula).toBe('(0.5*2)*(A4^2)')
    expect(b4.result).toBe(25)
    expect((t.getCell('B8').value as ExcelJS.CellFormulaValue).result).toBe(625)
  })

  it('cálculos: fórmula si es posible, valor si no', async () => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await buildXlsx(sample())) as unknown as ArrayBuffer)
    const c = wb.getWorksheet('Cálculos')!
    expect((c.getCell('C2').value as ExcelJS.CellFormulaValue).formula).toBe('(1/3)+(1/6)')
    expect(c.getCell('C3').value).toBe(9)
    expect(c.getCell('B3').value).toBe('∫[0, 3] x² dx')
  })

  it('gráfica: datos con fórmulas y resultados ya calculados', async () => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await buildXlsx(sample())) as unknown as ArrayBuffer)
    const g = wb.getWorksheet('Gráfica 1')!
    expect(g.getCell('L4').value).toBe(-10)
    const m4 = g.getCell('M4').value as ExcelJS.CellFormulaValue
    expect(m4.formula).toBe('(L4^2)-4')
    expect(m4.result).toBe(96)
  })
})

describe('Exportar la hoja de cálculo', () => {
  const sheetNb = (): Notebook => {
    const nb = emptyNotebook()
    nb.blocks = [
      {
        id: 's',
        type: 'sheet',
        title: 'Energía',
        cells: { A1: 'v', B1: 'E', A2: '5', B2: '=A2^2', B3: '=SUMA(B2:B2;1)', A3: "'007" },
        values: { A1: 'v', B1: 'E', A2: 5, B2: 25, B3: 26, A3: '007' },
        cols: 2,
        rows: 3,
      },
    ]
    return nb
  }
  it('Excel conserva celdas y fórmulas (en sintaxis de Excel)', async () => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await buildXlsx(sheetNb())) as unknown as ArrayBuffer)
    const ws = wb.getWorksheet('Energía')!
    expect(ws.getCell('A2').value).toBe(5)
    expect(ws.getCell('B2').value).toEqual({ formula: 'A2^2', result: 25 })
    expect((ws.getCell('B3').value as ExcelJS.CellFormulaValue).formula).toBe('SUM(B2:B2,1)')
    expect(ws.getCell('A3').value).toBe('007')
    expect(ws.getCell('A1').font?.bold).toBe(true)
  })
  it('Word muestra los valores en una tabla con encabezados', async () => {
    const zip = await JSZip.loadAsync(await buildDocx(sheetNb()))
    const xml = await zip.file('word/document.xml')!.async('string')
    expect(xml).toContain('<w:tbl>')
    expect(xml).toContain('>26<')
    expect(xml).not.toContain('=A2')
  })
})

describe('Plantilla de reporte', () => {
  it('Word lleva organización, logo y encabezado en cada página', async () => {
    const nb = sample()
    nb.meta.organization = 'Ingeniería ACME'
    nb.meta.logo = PNG
    const zip = await JSZip.loadAsync(await buildDocx(nb))
    const doc = await zip.file('word/document.xml')!.async('string')
    expect(doc).toContain('Ingeniería ACME')
    const header = Object.keys(zip.files).find((f) => /^word\/header\d*\.xml$/.test(f))!
    expect(await zip.file(header)!.async('string')).toContain('Ingeniería ACME · Prueba')
    // logo + gráfica dibujados (docx guarda una sola vez las imágenes idénticas)
    expect(doc.match(/<w:drawing>/g)).toHaveLength(2)
  })
  it('tamaño de imagen PNG y JPEG', () => {
    const png = Buffer.from(PNG.split(',')[1]!, 'base64')
    expect(imageSize(png, 'png')).toEqual({ width: 1, height: 1 })
    const jpg = Buffer.from([
      0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x30, 0x00, 0x40, 0, 0, 0, 0, 0,
    ])
    expect(imageSize(jpg, 'jpg')).toEqual({ width: 64, height: 48 })
  })
})
