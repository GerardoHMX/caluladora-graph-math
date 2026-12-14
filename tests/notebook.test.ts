import { describe, expect, it } from 'vitest'
import { emptyNotebook, parseNotebook, serializeNotebook } from '../src/notebook/model'

describe('Cuaderno (.calcnb)', () => {
  it('guardar y abrir conserva el contenido', () => {
    const nb = emptyNotebook()
    nb.meta.title = 'Práctica'
    nb.blocks.push({ id: 'a', type: 'note', text: 'hola' })
    nb.variables = { A: 5 }
    expect(parseNotebook(serializeNotebook(nb))).toEqual(nb)
  })
  it('rechaza JSON dañado', () => {
    expect(() => parseNotebook('{')).toThrow(/dañado/)
  })
  it('rechaza otros archivos', () => {
    expect(() => parseNotebook('{"format":"otro"}')).toThrow(/no es un cuaderno/)
  })
  it('rechaza versiones futuras', () => {
    expect(() => parseNotebook('{"format":"calcnb","version":99,"meta":{},"blocks":[]}')).toThrow(
      /más nueva/,
    )
  })
  it('descarta bloques desconocidos', () => {
    const json =
      '{"format":"calcnb","version":1,"meta":{"title":"x"},"blocks":[{"id":"1","type":"note","text":"a"},{"type":"raro"}]}'
    expect(parseNotebook(json).blocks).toHaveLength(1)
  })
})

describe('Cuaderno con hoja de cálculo', () => {
  it('conserva la hoja al guardar y abrir', () => {
    const nb = emptyNotebook()
    nb.sheet = { A1: '2', B1: '=A1*3' }
    expect(parseNotebook(serializeNotebook(nb)).sheet).toEqual({ A1: '2', B1: '=A1*3' })
  })
})

describe('Cuaderno con geometría', () => {
  it('conserva la construcción al guardar y abrir', () => {
    const nb = emptyNotebook()
    nb.geometry = [{ def: { id: 'A', kind: 'point', x: 1, y: 2 }, label: 'A' }]
    expect(parseNotebook(serializeNotebook(nb)).geometry).toEqual(nb.geometry)
  })
})
