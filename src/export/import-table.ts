/**
 * Importación de datos (spec §23 sustituido por D9): CSV/TXT y Excel (.xlsx).
 * Devuelve una tabla de texto; la interpretación numérica se hace en la interfaz.
 */
import ExcelJS from 'exceljs'

export interface ImportedTable {
  name: string
  headers: string[]
  rows: string[][]
}

/** Detecta el separador más probable en las primeras líneas. */
function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).slice(0, 10).join('\n')
  const counts = ['\t', ';', ','].map((d) => [d, sample.split(d).length - 1] as const)
  counts.sort((a, b) => b[1] - a[1])
  return counts[0]![1] > 0 ? counts[0]![0] : ','
}

/** Analizador CSV (RFC 4180): comillas, comillas dobles escapadas y saltos de línea en campos. */
export function parseCsv(text: string, delimiter = detectDelimiter(text)): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += c
    } else if (c === '"') quoted = true
    else if (c === delimiter) {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += c
  }
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((v) => v.trim() !== ''))
}

/** ¿La primera fila parece un encabezado (no numérica)? */
function hasHeader(rows: string[][]): boolean {
  const first = rows[0] ?? []
  return first.some((v) => v.trim() !== '' && !Number.isFinite(Number(v.replace(',', '.'))))
}

function toTable(name: string, rows: string[][]): ImportedTable {
  if (!rows.length) throw new Error('El archivo no tiene datos')
  const width = Math.max(...rows.map((r) => r.length))
  const norm = rows.map((r) => Array.from({ length: width }, (_, i) => (r[i] ?? '').trim()))
  const header = hasHeader(norm)
  const headers = header
    ? norm[0]!.map((h, i) => h || `Columna ${i + 1}`)
    : Array.from({ length: width }, (_, i) => `Columna ${i + 1}`)
  return { name, headers, rows: header ? norm.slice(1) : norm }
}

export function importCsv(name: string, text: string): ImportedTable {
  return toTable(name, parseCsv(text.replace(/^\uFEFF/, '')))
}

export async function importXlsx(name: string, data: Buffer): Promise<ImportedTable> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(data as unknown as ArrayBuffer)
  const ws = wb.worksheets[0]
  if (!ws) throw new Error('El libro no tiene hojas')
  const rows: string[][] = []
  ws.eachRow({ includeEmpty: false }, (row) => {
    const values: string[] = []
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      const v = cell.value as unknown
      let s: string
      if (v === null || v === undefined) s = ''
      else if (typeof v === 'object' && v !== null && 'result' in v)
        s = String((v as { result: unknown }).result ?? '')
      else if (typeof v === 'object' && v !== null && 'richText' in v)
        s = (v as { richText: Array<{ text: string }> }).richText.map((t) => t.text).join('')
      else if (v instanceof Date) s = v.toISOString().slice(0, 10)
      else s = String(v)
      values[col - 1] = s
    })
    rows.push(Array.from(values, (v) => v ?? ''))
  })
  return toTable(`${name} — ${ws.name}`, rows)
}
