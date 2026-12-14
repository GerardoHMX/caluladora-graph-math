/**
 * Exporta el cuaderno a Excel (.xlsx): cada tabla y gráfica en su hoja, con fórmulas reales
 * (D5) que se recalculan al cambiar los datos; gráficas como imagen + datos listos (D6).
 */
import ExcelJS from 'exceljs'
import { Calculator } from '../engine/core/calculator'
import { prettyExpr } from '../engine/core/pretty'
import type {
  AngleMode,
  CalcBlock,
  GraphBlock,
  Notebook,
  SheetBlock,
  SolutionBlock,
  TableBlock,
  TableColumn,
} from '../notebook/model'
import { toExcelFormula } from './excel-formula'
import { parseAddr, toExcelSyntax } from '../engine/tools/sheet'

const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFEEF1F4' },
}
const THIN: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFBFC5CC' } },
  bottom: { style: 'thin', color: { argb: 'FFBFC5CC' } },
  left: { style: 'thin', color: { argb: 'FFBFC5CC' } },
  right: { style: 'thin', color: { argb: 'FFBFC5CC' } },
}
const NUM_FMT = '0.##########;-0.##########;0'

function colLetter(i: number): string {
  let s = ''
  let n = i + 1
  while (n > 0) {
    const m = (n - 1) % 26
    s = String.fromCharCode(65 + m) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

/** Nombres de hoja únicos y válidos (≤ 31 caracteres, sin : \ / ? * [ ]). */
function sheetNamer() {
  const used = new Set<string>()
  return (base: string): string => {
    const clean =
      base
        .replace(/[:\\/?*[\]]/g, ' ')
        .slice(0, 28)
        .trim() || 'Hoja'
    let name = clean
    for (let k = 2; used.has(name.toLowerCase()); k++) name = `${clean} ${k}`
    used.add(name.toLowerCase())
    return name
  }
}

interface ColumnSpec {
  header: string
  expr: string | null
}

/**
 * Escribe una tabla con encabezado en (startRow, startCol). La primera columna es x (valores);
 * las demás llevan fórmulas en función de la celda de x, con el resultado ya calculado.
 */
function writeTable(
  ws: ExcelJS.Worksheet,
  startRow: number,
  startCol: number,
  columns: ColumnSpec[],
  rows: number[][],
  angle: AngleMode,
  values: Record<string, number>,
): { formulas: number; fallbacks: number } {
  let formulas = 0
  let fallbacks = 0
  columns.forEach((c, j) => {
    const cell = ws.getCell(startRow, startCol + j)
    cell.value = c.header
    cell.font = { bold: true }
    cell.fill = HEADER_FILL
    cell.border = THIN
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
  })
  const xCol = colLetter(startCol - 1)
  rows.forEach((r, i) => {
    const rowNum = startRow + 1 + i
    columns.forEach((c, j) => {
      const cell = ws.getCell(rowNum, startCol + j)
      const v = r[j] ?? NaN
      const result = Number.isFinite(v) ? v : undefined
      if (c.expr) {
        const f = toExcelFormula(c.expr, { cells: { x: `${xCol}${rowNum}` }, values, angle })
        if (f) {
          cell.value = {
            formula: f,
            result: result ?? { error: '#NUM!' },
          } as ExcelJS.CellFormulaValue
          formulas++
        } else {
          cell.value = result ?? 'ERROR'
          fallbacks++
        }
      } else {
        cell.value = result ?? 'ERROR'
      }
      cell.numFmt = NUM_FMT
      cell.border = THIN
    })
  })
  return { formulas, fallbacks }
}

function tableSheet(
  wb: ExcelJS.Workbook,
  name: string,
  b: TableBlock,
  values: Record<string, number>,
): void {
  const ws = wb.addWorksheet(name)
  ws.getCell('A1').value = b.title
  ws.getCell('A1').font = { bold: true, size: 13 }
  const { fallbacks } = writeTable(ws, 3, 1, b.columns as TableColumn[], b.rows, b.angle, values)
  b.columns.forEach((c, j) => {
    ws.getColumn(j + 1).width = Math.max(10, Math.min(40, c.header.length + 2))
  })
  if (fallbacks) {
    ws.getCell(b.rows.length + 5, 1).value =
      'Nota: algunas columnas usan funciones que Excel no tiene; se exportaron como valores.'
    ws.getCell(b.rows.length + 5, 1).font = { italic: true, color: { argb: 'FF6E7781' } }
  }
  ws.views = [{ state: 'frozen', ySplit: 3 }]
}

function graphSheet(
  wb: ExcelJS.Workbook,
  name: string,
  b: GraphBlock,
  globalValues: Record<string, number>,
): void {
  // Los parámetros de los deslizadores se exportan como valores fijos.
  const values = { ...globalValues, ...(b.params ?? {}) }
  const ws = wb.addWorksheet(name)
  ws.getCell('A1').value = b.title
  ws.getCell('A1').font = { bold: true, size: 13 }
  const imgId = wb.addImage({
    base64: b.png.replace(/^data:image\/png;base64,/, ''),
    extension: 'png',
  })
  const w = 640
  ws.addImage(imgId, {
    tl: { col: 0, row: 2 },
    ext: { width: w, height: Math.round((w * b.height) / b.width) },
  })

  // Datos listos para hacer la gráfica en Excel: 41 puntos en la ventana de x.
  const n = 40
  const { xmin, xmax } = b.window
  const xs = Array.from({ length: n + 1 }, (_, i) =>
    Number((xmin + ((xmax - xmin) * i) / n).toPrecision(12)),
  )
  const columns: ColumnSpec[] = [
    { header: 'x', expr: null },
    ...b.functions.map((f) => ({ header: f.label, expr: f.expr })),
  ]
  // Resultado ya calculado (lo ven también visores que no recalculan, como Vista Previa).
  const calc = new Calculator({ angle: b.angle })
  for (const [k, v] of Object.entries(values)) calc.vars.set(k, v)
  const fns = b.functions.map((f) => {
    try {
      return calc.compileFunction(f.latex)
    } catch {
      return () => NaN
    }
  })
  const rows = xs.map((x) => [x, ...fns.map((f) => f(x))])
  const startCol = 12 // columna L
  writeTable(ws, 3, startCol, columns, rows, b.angle, values)
  columns.forEach((_, j) => (ws.getColumn(startCol + j).width = 12))

  let row = 3 + Math.round((w * b.height) / b.width / 20) + 2
  ws.getCell(row, 1).value = 'Funciones'
  ws.getCell(row, 1).font = { bold: true }
  for (const f of b.functions) ws.getCell(++row, 1).value = `${f.label} = ${prettyExpr(f.expr)}`
  if (b.results.length) {
    row += 2
    ws.getCell(row, 1).value = 'Resultados'
    ws.getCell(row, 1).font = { bold: true }
    for (const r of b.results) {
      ws.getCell(++row, 1).value = r.label
      ws.getCell(row, 2).value = r.text
    }
  }
  ws.getColumn(1).width = 34
  ws.getColumn(2).width = 18
}

function calcSheet(
  wb: ExcelJS.Workbook,
  blocks: CalcBlock[],
  values: Record<string, number>,
): void {
  const ws = wb.addWorksheet('Cálculos')
  const headers = ['Nº', 'Expresión', 'Resultado', 'Resultado mostrado']
  headers.forEach((t, j) => {
    const c = ws.getCell(1, j + 1)
    c.value = t
    c.font = { bold: true }
    c.fill = HEADER_FILL
    c.border = THIN
  })
  blocks.forEach((b, i) => {
    const r = i + 2
    ws.getCell(r, 1).value = i + 1
    ws.getCell(r, 2).value = prettyExpr(b.expr)
    const res = ws.getCell(r, 3)
    const f =
      b.resultValue !== null
        ? toExcelFormula(b.expr.replace(/^[A-Za-z_]\w* = /, ''), {
            cells: {},
            values,
            angle: b.angle,
          })
        : null
    if (f && b.resultValue !== null)
      res.value = { formula: f, result: b.resultValue } as ExcelJS.CellFormulaValue
    else res.value = b.resultValue ?? b.resultText
    res.numFmt = NUM_FMT
    ws.getCell(r, 4).value = b.resultText
    for (let j = 1; j <= 4; j++) ws.getCell(r, j).border = THIN
  })
  ws.getColumn(1).width = 5
  ws.getColumn(2).width = 44
  ws.getColumn(3).width = 18
  ws.getColumn(4).width = 22
}

/** Hoja «Álgebra»: cada problema con su planteamiento y resultado (texto). */
function solutionSheet(wb: ExcelJS.Workbook, blocks: SolutionBlock[]): void {
  const ws = wb.addWorksheet('Álgebra')
  let r = 1
  for (const b of blocks) {
    const t = ws.getCell(r, 1)
    t.value = b.title
    t.font = { bold: true, size: 12 }
    t.fill = HEADER_FILL
    r++
    for (const l of b.problem) ws.getCell(r++, 1).value = l.text
    for (const l of b.lines) {
      // «x₁ = 3» → columna A: nombre, columna B: valor numérico si lo es.
      const m = /^(.+?) = (.+)$/.exec(l.text)
      const num = m ? Number(m[2]!.replace('−', '-')) : NaN
      if (m && Number.isFinite(num) && !/\//.test(m[2]!)) {
        ws.getCell(r, 1).value = m[1]!
        ws.getCell(r, 2).value = num
        ws.getCell(r, 2).numFmt = NUM_FMT
      } else ws.getCell(r, 1).value = l.text
      ws.getCell(r, 1).font = { bold: true }
      r++
    }
    if (b.note) {
      ws.getCell(r, 1).value = b.note
      ws.getCell(r++, 1).font = { italic: true, color: { argb: 'FF6E7781' } }
    }
    r++
  }
  ws.getColumn(1).width = 48
  ws.getColumn(2).width = 18
}

/** Hoja de cálculo con las mismas celdas y fórmulas (en sintaxis de Excel) y su resultado. */
function sheetSheet(wb: ExcelJS.Workbook, name: string, b: SheetBlock): void {
  const ws = wb.addWorksheet(name)
  for (const [a, input] of Object.entries(b.cells)) {
    if (!parseAddr(a)) continue
    const cell = ws.getCell(a)
    const v = b.values[a]
    if (input.startsWith('=')) {
      const result =
        typeof v === 'string' && v.startsWith('#')
          ? { error: v as ExcelJS.CellErrorValue['error'] }
          : v
      cell.value = { formula: toExcelSyntax(input.slice(1)), result } as ExcelJS.CellFormulaValue
    } else {
      cell.value = typeof v === 'number' || typeof v === 'boolean' ? v : input.replace(/^'/, '')
    }
  }
  // Encabezados en negrita si la primera fila es texto.
  const first = Object.keys(b.cells).filter((a) => /^[A-Z]+1$/.test(a))
  if (first.length && first.every((a) => typeof b.values[a] === 'string')) {
    for (const a of first) ws.getCell(a).font = { bold: true }
  }
  for (let c = 0; c < b.cols; c++) ws.getColumn(c + 1).width = 14
}

export async function buildXlsx(nb: Notebook): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = nb.meta.author || 'Calculadora Gráfica'
  wb.title = nb.meta.title
  wb.created = new Date()
  // Que Excel recalcule al abrir.
  wb.calcProperties = { fullCalcOnLoad: true }
  const name = sheetNamer()
  const values = nb.variables ?? {}

  const calcs = nb.blocks.filter((b): b is CalcBlock => b.type === 'calc')
  if (calcs.length) calcSheet(wb, calcs, values)
  name('Cálculos')

  const sols = nb.blocks.filter((b): b is SolutionBlock => b.type === 'solution')
  if (sols.length) solutionSheet(wb, sols)
  name('Álgebra')

  let t = 0
  let g = 0
  let h = 0
  for (const b of nb.blocks) {
    if (b.type === 'table') tableSheet(wb, name(`Tabla ${++t}`), b, values)
    else if (b.type === 'graph') graphSheet(wb, name(`Gráfica ${++g}`), b, values)
    else if (b.type === 'sheet') sheetSheet(wb, name(b.title || `Hoja ${++h}`), b)
  }
  if (wb.worksheets.length === 0) {
    const ws = wb.addWorksheet('Cuaderno')
    ws.getCell('A1').value = 'Este cuaderno no tiene cálculos, tablas ni gráficas para Excel.'
  }
  const buf = await wb.xlsx.writeBuffer()
  return Buffer.from(buf as ArrayBuffer)
}
