import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { markdownToHtml } from '../src/renderer/src/markdown'

describe('Manual de usuario', () => {
  const md = readFileSync('docs/MANUAL.md', 'utf8')
  it.each([
    'Primeros pasos',
    'Escribir fórmulas',
    'Cálculo',
    'Gráficas',
    'Álgebra',
    'Estadística',
    'Geometría',
    'Hoja',
    'Herramientas',
    'Cuaderno y entrega',
    'Ajustes, actualizaciones y desinstalar',
    'Atajos de teclado',
    'Límites conocidos',
  ])('tiene la sección «%s»', (t) => expect(md).toContain(`\n## ${t}\n`))

  it('convierte títulos, listas, tablas, negritas y código', () => {
    const html = markdownToHtml(
      '# T\n\nUn **texto** con `x<1`.\n\n- a\n- b\n\n| A | B |\n|---|---|\n| 1 | 2 |\n',
    )
    expect(html).toBe(
      '<h1>T</h1>\n<p>Un <strong>texto</strong> con <code>x&lt;1</code>.</p>\n<ul><li>a</li><li>b</li></ul>\n<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>',
    )
  })

  it('el manual completo se convierte sin restos de Markdown', () => {
    const html = markdownToHtml(md)
    expect(html).not.toMatch(/\*\*|^#|\|---/m)
    expect((html.match(/<h2>/g) ?? []).length).toBe(13)
  })
})
