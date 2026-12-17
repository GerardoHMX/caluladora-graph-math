import { describe, expect, it } from 'vitest'
import { Calculator, displayValue, Sheet, space3d } from '@engine/index'
import { exampleBlocks } from '../src/renderer/src/example-notebook'
import { EXAMPLES_3D, GUIDES, SHEET_EXAMPLES } from '../src/renderer/src/guides'
import { emptyNotebook, parseNotebook, serializeNotebook } from '../src/notebook/model'

describe('Guías', () => {
  it.each(Object.entries(GUIDES))('%s: pasos y recorrido cortos', (_id, g) => {
    expect(g.steps.length).toBeLessThanOrEqual(4)
    expect(g.tour.length).toBeLessThanOrEqual(4)
  })

  const surfaces = EXAMPLES_3D.flatMap((ex) =>
    ex.objects.filter((o) => o.kind === 'surface').map((o) => ({ ...ex, latex: o.latex! })),
  )
  it.each(surfaces)('$title se dibuja con relieve en DEG y en RAD', (ex) => {
    for (const angle of ['deg', 'rad'] as const) {
      const calc = new Calculator({ angle })
      const f = calc.compileWith(calc.translate(ex.latex))
      const r = angle === 'deg' ? (ex.rangeDeg ?? ex.range) : ex.range
      const s = space3d.surface((x, y) => f({ x, y }), -r, r, -r, r, '#000', 'z')
      const z = s.meshes[0]!.faces.flat().map((p) => p[2])
      expect(s.meshes[0]!.faces).toHaveLength(36 * 36)
      expect(Math.max(...z) - Math.min(...z)).toBeGreaterThan(1)
    }
  })
})

describe('Cuaderno de ejemplo', () => {
  const PNG = 'data:image/png;base64,'

  it('tiene los valores correctos, y se puede guardar', async () => {
    const blocks = await exampleBlocks(() => Promise.resolve(PNG))
    const table = blocks.find((b) => b.type === 'table')!
    expect(table.rows).toEqual([
      [0, 0],
      [1, 15],
      [2, 20],
      [3, 15],
      [4, 0],
    ])
    expect(blocks.find((b) => b.type === 'calc')!.resultValue).toBe(20)
    const nb = { ...emptyNotebook(), blocks }
    expect(parseNotebook(serializeNotebook(nb)).blocks).toHaveLength(blocks.length)
  })
})

describe('Ejemplos de la hoja', () => {
  const load = (i: number) => {
    const ex = SHEET_EXAMPLES[i]!
    const sheet = new Sheet()
    for (const [a, v] of Object.entries(ex.cells)) sheet.set(a, v)
    for (const [a, n] of ex.fill) sheet.fillDown(a, n)
    return (a: string) => displayValue(sheet.get(a))
  }
  it('calificaciones', () => {
    const v = load(0)
    expect(['E2', 'E3', 'E4', 'E5', 'E7'].map(v)).toEqual(['9', '7', '5', '9', '7.5'])
    expect(['F2', 'F3', 'F4', 'F5'].map(v)).toEqual([
      'Aprobada',
      'Aprobada',
      'Reprobada',
      'Aprobada',
    ])
  })
  it('energía cinética', () => {
    const v = load(1)
    expect(['C2', 'C3', 'C4', 'C5', 'C6', 'C8'].map(v)).toEqual([
      '25',
      '100',
      '225',
      '400',
      '625',
      '1375',
    ])
  })
})
