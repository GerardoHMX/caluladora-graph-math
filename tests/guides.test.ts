import { describe, expect, it } from 'vitest'
import { Calculator, space3d } from '@engine/index'
import { exampleBlocks } from '../src/renderer/src/example-notebook'
import { EXAMPLES_3D, GUIDES } from '../src/renderer/src/guides'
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
