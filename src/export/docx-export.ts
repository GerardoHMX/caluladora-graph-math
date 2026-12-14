/**
 * Exporta el cuaderno a Word (.docx): títulos, notas, ecuaciones nativas de Word (editables),
 * gráficas en alta resolución y tablas reales (D3, D4, D7).
 */
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Math as DocxMath,
  MathRun,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
  type ParagraphChild,
} from 'docx'
import { latexToMath } from 'docx/math'
import { formatNumber } from '../engine/core/format'
import type {
  Block,
  GraphBlock,
  Notebook,
  SheetBlock,
  SolutionBlock,
  TableBlock,
} from '../notebook/model'
import { indexToCol } from '../engine/tools/sheet'
import { normalizeLatex } from './latex'

/** Tamaños de página en twips (1/1440 in) y ancho útil en píxeles a 96 ppp. */
const PAGES = {
  Letter: { width: 12240, height: 15840 },
  A4: { width: 11906, height: 16838 },
} as const
const MARGIN = 1440 // 1 pulgada

function equation(latex: string): DocxMath {
  try {
    return new DocxMath({ children: [...latexToMath(normalizeLatex(latex))] })
  } catch {
    // Si Word no puede representar algo, se escribe como texto dentro de la ecuación.
    return new DocxMath({ children: [new MathRun(latex)] })
  }
}

function fmtCell(v: number): string {
  return Number.isFinite(v) ? formatNumber(v).text.replace(/^-/, '−') : 'ERROR'
}

function pngData(dataUrl: string): Buffer {
  const b64 = dataUrl.replace(/^data:image\/png;base64,/, '')
  return Buffer.from(b64, 'base64')
}

function caption(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: 120, after: 60 },
    children: [new TextRun({ text, bold: true })],
  })
}

function graphParagraphs(b: GraphBlock, contentWidthPx: number): Paragraph[] {
  const width = Math.min(contentWidthPx, b.width)
  const height = Math.round((width * b.height) / b.width)
  const out: Paragraph[] = [
    caption(b.title),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new ImageRun({ type: 'png', data: pngData(b.png), transformation: { width, height } }),
      ],
    }),
  ]
  for (const fn of b.functions) {
    const sub = fn.label.replace(/^y(\d+)$/, 'y_{$1}')
    out.push(new Paragraph({ spacing: { after: 40 }, children: [equation(`${sub}=${fn.latex}`)] }))
  }
  for (const r of b.results) {
    out.push(
      new Paragraph({
        bullet: { level: 0 },
        children: [new TextRun(`${r.label}: `), new TextRun({ text: r.text, bold: true })],
      }),
    )
  }
  return out
}

function tableBlock(b: TableBlock, contentTwips: number): (Paragraph | Table)[] {
  const border = { style: BorderStyle.SINGLE, size: 4, color: 'BFC5CC' }
  const borders = { top: border, bottom: border, left: border, right: border }
  const header = new TableRow({
    tableHeader: true,
    children: b.columns.map(
      (c) =>
        new TableCell({
          borders,
          shading: { type: ShadingType.CLEAR, fill: 'EEF1F4', color: 'auto' },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: c.header, bold: true })],
            }),
          ],
        }),
    ),
  })
  const rows = b.rows.map(
    (r) =>
      new TableRow({
        children: r.map(
          (v) =>
            new TableCell({
              borders,
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  children: [new TextRun(fmtCell(v))],
                }),
              ],
            }),
        ),
      }),
  )
  return [
    caption(b.title),
    new Table({
      width: { size: contentTwips, type: WidthType.DXA },
      columnWidths: b.columns.map(() => Math.floor(contentTwips / b.columns.length)),
      layout: TableLayoutType.FIXED,
      rows: [header, ...rows],
    }),
    new Paragraph({ children: [] }),
  ]
}

function solutionParagraphs(b: SolutionBlock): Paragraph[] {
  const eq = (latex: string) =>
    new Paragraph({ spacing: { after: 60 }, indent: { left: 360 }, children: [equation(latex)] })
  const out: Paragraph[] = [caption(b.title)]
  for (const l of b.problem) out.push(eq(l.latex))
  if (b.lines.length) {
    out.push(
      new Paragraph({
        spacing: { before: 80 },
        children: [new TextRun({ text: 'Resultado:', italics: true })],
      }),
    )
    for (const l of b.lines) out.push(eq(l.latex))
  }
  if (b.note)
    out.push(
      new Paragraph({ children: [new TextRun({ text: b.note, italics: true, color: '57606A' })] }),
    )
  if (b.steps?.length) {
    out.push(
      new Paragraph({
        spacing: { before: 80 },
        children: [new TextRun({ text: 'Pasos (reducción por filas):', italics: true })],
      }),
    )
    b.steps.forEach((st, i) => {
      out.push(
        new Paragraph({ children: [new TextRun({ text: `${i + 1}. ${st.op}`, bold: true })] }),
      )
      out.push(eq(st.latex))
    })
  }
  return out
}

/** Hoja de cálculo → tabla de valores (la primera fila de texto actúa como encabezado). */
function sheetBlock(b: SheetBlock, contentTwips: number): (Paragraph | Table)[] {
  const value = (c: number, r: number) => b.values[`${indexToCol(c)}${r + 1}`]
  const firstRowIsHeader = Array.from({ length: b.cols }, (_, c) => value(c, 0)).every(
    (v) => v === undefined || typeof v === 'string',
  )
  const show = (v: number | string | boolean | undefined) =>
    v === undefined
      ? ''
      : typeof v === 'number'
        ? fmtCell(v)
        : typeof v === 'boolean'
          ? v
            ? 'VERDADERO'
            : 'FALSO'
          : v
  const columns = Array.from({ length: b.cols }, (_, c) => ({
    header: firstRowIsHeader ? show(value(c, 0)) || indexToCol(c) : indexToCol(c),
  }))
  const start = firstRowIsHeader ? 1 : 0
  const rows = Array.from({ length: b.rows - start }, (_, r) =>
    Array.from({ length: b.cols }, (_, c) => show(value(c, r + start))),
  )
  return [
    caption(b.title),
    tableFromStrings(
      columns.map((c) => c.header),
      rows,
      contentTwips,
    ),
    new Paragraph({ children: [] }),
  ]
}

function tableFromStrings(headers: string[], rows: string[][], contentTwips: number): Table {
  const border = { style: BorderStyle.SINGLE, size: 4, color: 'BFC5CC' }
  const borders = { top: border, bottom: border, left: border, right: border }
  const cell = (text: string, header: boolean) =>
    new TableCell({
      borders,
      shading: header ? { type: ShadingType.CLEAR, fill: 'EEF1F4', color: 'auto' } : undefined,
      children: [
        new Paragraph({
          alignment: header
            ? AlignmentType.CENTER
            : /^[−-]?[\d.]+(×10\^[−-]?\d+)?$/.test(text)
              ? AlignmentType.RIGHT
              : AlignmentType.LEFT,
          children: [new TextRun({ text, bold: header })],
        }),
      ],
    })
  return new Table({
    width: { size: contentTwips, type: WidthType.DXA },
    columnWidths: headers.map(() => Math.floor(contentTwips / headers.length)),
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({ tableHeader: true, children: headers.map((h) => cell(h, true)) }),
      ...rows.map((r) => new TableRow({ children: r.map((v) => cell(v, false)) })),
    ],
  })
}

function blockToDocx(
  b: Block,
  contentWidthPx: number,
  contentTwips: number,
): (Paragraph | Table)[] {
  switch (b.type) {
    case 'heading':
      return [new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(b.text)] })]
    case 'note':
      return b.text
        .split(/\n/)
        .map((line) => new Paragraph({ spacing: { after: 80 }, children: [new TextRun(line)] }))
    case 'calc': {
      const children: ParagraphChild[] = [equation(`${b.latex}=${b.resultLatex}`)]
      return [
        new Paragraph({ spacing: { before: 80, after: 80 }, indent: { left: 360 }, children }),
      ]
    }
    case 'graph':
      return graphParagraphs(b, contentWidthPx)
    case 'table':
      return tableBlock(b, contentTwips)
    case 'solution':
      return solutionParagraphs(b)
    case 'sheet':
      return sheetBlock(b, contentTwips)
  }
}

function formatDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** Logo y organización arriba del título (plantilla de reporte). */
function brandParagraphs(nb: Notebook): Paragraph[] {
  const children: ParagraphChild[] = []
  const logo = nb.meta.logo
  if (logo && /^data:image\/(png|jpe?g);base64,/.test(logo)) {
    const type = /^data:image\/png/.test(logo) ? 'png' : 'jpg'
    const data = Buffer.from(logo.replace(/^data:image\/[a-z]+;base64,/, ''), 'base64')
    const { width, height } = imageSize(data, type)
    const h = 56
    children.push(
      new ImageRun({
        type,
        data,
        transformation: { width: Math.round((width * h) / height), height: h },
      }),
    )
  }
  if (nb.meta.organization) {
    if (children.length) children.push(new TextRun({ text: '   ' }))
    children.push(
      new TextRun({ text: nb.meta.organization, bold: true, size: 26, color: '57606A' }),
    )
  }
  return children.length ? [new Paragraph({ spacing: { after: 120 }, children })] : []
}

/** Dimensiones de un PNG o JPEG a partir de sus bytes (sin dependencias). */
export function imageSize(data: Buffer, type: 'png' | 'jpg'): { width: number; height: number } {
  if (type === 'png' && data.length > 24)
    return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) }
  // JPEG: buscar el marcador SOF0/SOF2.
  let i = 2
  while (i + 9 < data.length) {
    if (data[i] !== 0xff) break
    const marker = data[i + 1]!
    const len = data.readUInt16BE(i + 2)
    if (marker >= 0xc0 && marker <= 0xc3)
      return { height: data.readUInt16BE(i + 5), width: data.readUInt16BE(i + 7) }
    i += 2 + len
  }
  return { width: 160, height: 56 }
}

export async function buildDocx(nb: Notebook): Promise<Buffer> {
  const page = PAGES[nb.meta.pageSize] ?? PAGES.Letter
  const contentWidthPx = Math.floor(((page.width - 2 * MARGIN) / 1440) * 96)
  const metaLine = [nb.meta.author, formatDate(nb.meta.date)].filter(Boolean).join(' · ')

  const doc = new Document({
    creator: nb.meta.author || 'Calculadora Gráfica',
    title: nb.meta.title,
    styles: {
      default: { document: { run: { font: 'Calibri', size: 22 } } },
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: page.width, height: page.height },
            margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: [nb.meta.organization, nb.meta.title].filter(Boolean).join(' · '),
                    size: 16,
                    color: '8C959F',
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    children: ['Página ', PageNumber.CURRENT, ' de ', PageNumber.TOTAL_PAGES],
                    size: 18,
                    color: '6E7781',
                  }),
                ],
              }),
            ],
          }),
        },
        children: [
          ...brandParagraphs(nb),
          new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(nb.meta.title)] }),
          ...(metaLine
            ? [
                new Paragraph({
                  spacing: { after: 240 },
                  children: [new TextRun({ text: metaLine, color: '57606A' })],
                }),
              ]
            : []),
          ...nb.blocks.flatMap((b) => blockToDocx(b, contentWidthPx, page.width - 2 * MARGIN)),
        ],
      },
    ],
  })
  return Packer.toBuffer(doc)
}
