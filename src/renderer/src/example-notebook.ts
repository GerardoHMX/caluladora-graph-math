/** Cuaderno de ejemplo: un reporte corto ya armado para modificarlo y exportarlo. */
import { Calculator, prettyExpr } from '@engine/index'
import { newId, type Block, type PlotWindow } from '../../notebook/model'
import { renderSvg } from './plot/plotter'

export const EXAMPLE_TITLE = 'Ejemplo: lanzamiento de una pelota'

const WIDTH = 960
const HEIGHT = 640
const COLOR = '#0969da'
const FORMULA = '20x-5x^{2}'

/** El convertidor de SVG a PNG se recibe de fuera (necesita el navegador). */
export async function exampleBlocks(
  toPng: (svg: string, width: number, height: number, scale: number) => Promise<string>,
): Promise<Block[]> {
  // Calculadora aparte: no toca las variables ni Ans de quien usa la app.
  const calc = new Calculator({ angle: 'deg' })
  const expr = calc.translate(FORMULA)
  const fx = calc.compileWith(expr)
  const f = (x: number) => fx({ x })
  const max = calc.evaluate('20\\cdot2-5\\cdot2^{2}')
  const window: PlotWindow = { xmin: -0.5, xmax: 4.5, ymin: -4, ymax: 24 }
  const svg = renderSvg(
    {
      window,
      functions: [{ f, color: COLOR, label: `y₁ = ${prettyExpr(expr)}` }],
      markers: [
        { x: 2, y: 20, label: '(2, 20)', color: COLOR },
        { x: 4, y: 0, label: '(4, 0)', color: COLOR },
      ],
      lines: [],
      shade: null,
    },
    WIDTH,
    HEIGHT,
    { legend: true },
  )
  const heading = (text: string): Block => ({ id: newId(), type: 'heading', text })
  const note = (text: string): Block => ({ id: newId(), type: 'note', text })
  return [
    heading('1. Planteamiento'),
    note(
      'Una pelota se lanza hacia arriba a 20 m/s. Su altura en metros es y = 20x − 5x², donde x es el tiempo en segundos. ¿Qué altura alcanza y cuándo cae?',
    ),
    heading('2. Gráfica'),
    {
      id: newId(),
      type: 'graph',
      title: 'Altura de la pelota',
      functions: [{ latex: FORMULA, expr, color: COLOR, label: 'y₁' }],
      window,
      svg,
      png: await toPng(svg, WIDTH, HEIGHT, 2.5),
      width: WIDTH,
      height: HEIGHT,
      results: [
        { label: 'Máximo', text: '(2, 20)' },
        { label: 'Raíces', text: 'x = 0, x = 4' },
      ],
      angle: 'deg',
    },
    heading('3. Comprobación'),
    note('Altura a los 2 segundos:'),
    {
      id: newId(),
      type: 'calc',
      latex: max.input,
      expr: max.expr,
      resultLatex: max.display.latex,
      resultText: max.display.text,
      resultValue: typeof max.value === 'number' ? max.value : null,
      angle: 'deg',
    },
    {
      id: newId(),
      type: 'table',
      title: 'Altura en cada segundo',
      columns: [
        { header: 'x', expr: null },
        { header: `y₁ = ${prettyExpr(expr)}`, expr },
      ],
      rows: [0, 1, 2, 3, 4].map((x) => [x, f(x)]),
      angle: 'deg',
    },
    heading('4. Conclusión'),
    note('La pelota sube hasta 20 m a los 2 segundos y vuelve al suelo a los 4 segundos.'),
  ]
}
