/**
 * Casos «En la vida real»: cómo usan cada sección distintas profesiones. Solo datos; cada caso se
 * carga en su sección y explica qué significa el resultado. Los valores son ilustrativos.
 */
import type { GeoDef } from '@engine/index'
import type { Object3DExample, SheetExample } from './guides'

export interface RealCase<Load> {
  /** Profesión. */
  who: string
  title: string
  /** La situación, en una o dos frases. */
  problem: string
  /** Qué significa el resultado (se muestra junto a él). */
  meaning: string
  load: Load
}

export interface GraphLoad {
  functions: string[]
  window: { xmin: number; xmax: number; ymin: number; ymax: number }
  run: 'roots' | 'extrema' | 'intersect'
}
export type AlgebraLoad = { equation: string } | { system: string[][] }
export type StatsLoad =
  | { kind: 'oneVar'; x: string[] }
  | { kind: 'regression'; x: string[]; y: string[]; predict: string }
  | { kind: 'normal'; mean: string; sd: string; below: string }
export interface Space3DLoad {
  objects: Object3DExample[]
  range: number
}
export type ToolsLoad =
  | { kind: 'loan'; n: string; rate: string; amount: string }
  | { kind: 'units'; category: string; value: string; from: string; to: string }
  | { kind: 'signal'; meters: string }

export interface Cases {
  graph: RealCase<GraphLoad>[]
  algebra: RealCase<AlgebraLoad>[]
  stats: RealCase<StatsLoad>[]
  space3d: RealCase<Space3DLoad>[]
  plane: RealCase<GeoDef[]>[]
  sheet: RealCase<Omit<SheetExample, 'title' | 'hint'>>[]
  tools: RealCase<ToolsLoad>[]
}

export const CASES: Cases = {
  graph: [
    {
      who: 'Ingeniería civil',
      title: 'El arco de un puente',
      problem:
        'Un arco sigue la curva y = 8 − 0.02x², en metros. ¿Qué distancia libre queda entre sus apoyos?',
      meaning:
        'El arco toca el suelo en x = −20 y x = 20: hay 40 m entre los apoyos. En el centro mide 8 m de alto, y eso limita la altura de los vehículos que pasan.',
      load: {
        functions: ['8-0.02x^{2}'],
        window: { xmin: -26, xmax: 26, ymin: -3, ymax: 12 },
        run: 'roots',
      },
    },
    {
      who: 'Administración de negocios',
      title: 'Cuánto vender para no perder',
      problem:
        'Un taller gasta $2,000 fijos más $30 por pieza y vende cada una en $50. ¿Cuántas debe vender para recuperar lo gastado?',
      meaning:
        'Las rectas se cruzan en x = 100: con 100 piezas el gasto y la venta son $5,000. Es el punto de equilibrio; a partir de ahí hay ganancia.',
      load: {
        functions: ['2000+30x', '50x'],
        window: { xmin: -20, xmax: 200, ymin: -800, ymax: 10000 },
        run: 'intersect',
      },
    },
    {
      who: 'Farmacología',
      title: 'Cuándo hace más efecto un medicamento',
      problem:
        'La cantidad de un medicamento en la sangre sigue y = 12x·e^(−0.5x), en mg/L, con x en horas. ¿Cuándo llega a su máximo?',
      meaning:
        'El máximo está en x = 2: dos horas después de tomarlo, con unos 8.8 mg/L. Curvas así ayudan a decidir cada cuánto se toma una dosis.',
      load: {
        functions: ['12x\\cdot e^{-0.5x}'],
        window: { xmin: -1, xmax: 14, ymin: -1.5, ymax: 11 },
        run: 'extrema',
      },
    },
  ],
  algebra: [
    {
      who: 'Ingeniería eléctrica',
      title: 'Corrientes en un circuito',
      problem:
        'Una fuente de 24 V alimenta una resistencia de 4 Ω y después dos en paralelo, de 6 Ω y 12 Ω. ¿Qué corriente pasa por cada una?',
      meaning:
        'x = 3 A pasan por la de 4 Ω, y = 2 A por la de 6 Ω y z = 1 A por la de 12 Ω. Con esto se eligen cables y fusibles que aguanten esa corriente.',
      load: {
        system: [
          ['1', '-1', '-1', '0'],
          ['4', '6', '0', '24'],
          ['0', '6', '-12', '0'],
        ],
      },
    },
    {
      who: 'Química',
      title: 'Preparar una mezcla',
      problem:
        'Hacen falta 30 litros de una solución al 40 %, y solo hay al 20 % y al 50 %. ¿Cuánto se usa de cada una?',
      meaning:
        'x = 10 litros de la solución al 20 % y y = 20 litros de la solución al 50 %. La primera ecuación suma los litros y la segunda, la sustancia pura.',
      load: {
        system: [
          ['1', '1', '30'],
          ['0.2', '0.5', '12'],
        ],
      },
    },
    {
      who: 'Arquitectura',
      title: 'Medidas de un terreno',
      problem:
        'Un terreno de 150 m² mide 5 m más de largo que de ancho. ¿Cuáles son sus medidas? Con ancho x: x² + 5x = 150.',
      meaning:
        'Salen dos soluciones, 10 y −15, pero una medida no puede ser negativa: el terreno mide 10 m de ancho y 15 m de largo.',
      load: { equation: 'x^{2}+5x=150' },
    },
  ],
  stats: [
    {
      who: 'Ingeniería industrial',
      title: 'Control de calidad de tornillos',
      problem:
        'Una máquina debe hacer tornillos de 10 mm. Se miden 10 piezas. ¿La máquina está bien ajustada?',
      meaning:
        'La media es 10 mm, justo lo pedido, y la desviación es de solo 0.02 mm: las piezas salen casi iguales. Si la desviación creciera, habría que revisar la máquina.',
      load: {
        kind: 'oneVar',
        x: ['10.02', '9.98', '10.01', '9.99', '10.03', '9.97', '10', '10.02', '9.98', '10'],
      },
    },
    {
      who: 'Agronomía',
      title: 'Cuánto fertilizante usar',
      problem:
        'Se anotan los kilos de fertilizante por hectárea (X) y las toneladas cosechadas (Y). ¿Cuánto se cosecharía con 180 kg?',
      meaning:
        'Se esperan unas 5.6 toneladas. La recta dice que cada kilo añade cerca de 0.02 toneladas, pero solo es fiable cerca de los datos medidos, de 50 a 250 kg.',
      load: {
        kind: 'regression',
        x: ['50', '100', '150', '200', '250'],
        y: ['3.1', '3.9', '5.1', '5.9', '7'],
        predict: '180',
      },
    },
    {
      who: 'Medicina',
      title: 'Bebés con bajo peso al nacer',
      problem:
        'En un hospital, el peso al nacer tiene media de 3.3 kg y desviación de 0.5 kg. ¿Qué parte pesa 2.5 kg o menos?',
      meaning:
        'La probabilidad es 0.055: unos 5 o 6 de cada 100 bebés. Con ese dato el hospital calcula cuántas incubadoras necesita.',
      load: { kind: 'normal', mean: '3.3', sd: '0.5', below: '2.5' },
    },
  ],
  space3d: [
    {
      who: 'Arquitectura',
      title: 'Un techo con forma de silla de montar',
      problem:
        'Algunos techos de concreto muy delgados siguen la superficie z = (x² − y²)/8. ¿Por qué esa forma?',
      meaning:
        'Se curva hacia arriba en un sentido y hacia abajo en el otro, y eso la hace muy resistente con poco material. El arquitecto Félix Candela la usó en muchas obras en México.',
      load: {
        objects: [{ kind: 'surface', latex: '\\frac{x^{2}-y^{2}}{8}' }],
        range: 4,
      },
    },
    {
      who: 'Telecomunicaciones',
      title: 'Una antena parabólica',
      problem:
        'El plato de una antena sigue z = (x² + y²)/8, en metros. ¿Dónde se coloca el receptor?',
      meaning:
        'Toda la señal que llega de frente rebota hacia un mismo punto, el foco. En esta forma está a 2 m sobre el fondo, y ahí va el receptor.',
      load: {
        objects: [{ kind: 'surface', latex: '\\frac{x^{2}+y^{2}}{8}' }],
        range: 4,
      },
    },
    {
      who: 'Ingeniería agrícola',
      title: 'Capacidad de un silo',
      problem:
        'Un silo es un cilindro de 2 m de radio y 4 m de alto, con un techo en cono de 1.5 m. ¿Cuánto grano cabe?',
      meaning:
        'Suma los dos volúmenes de «Elementos»: 50.27 + 6.28 = 56.55 m³. Cambia el radio y verás que influye mucho más que la altura.',
      load: {
        objects: [
          { kind: 'cylinder', params: { x0: '0', y0: '0', z0: '0', r: '2', h: '4' } },
          { kind: 'cone', params: { x0: '0', y0: '0', z0: '4', r: '2', h: '1.5' } },
        ],
        range: 3,
      },
    },
  ],
  plane: [
    {
      who: 'Topografía',
      title: 'Superficie de un terreno irregular',
      problem:
        'Se miden las cuatro esquinas de un terreno y se dibujan a escala: cada cuadro de 1 × 1 son 10 × 10 metros. ¿Qué superficie tiene?',
      meaning:
        'El área del polígono es 27.5 cuadros. Cada uno son 100 m², así que el terreno tiene 2,750 m². Mueve una esquina y el área se recalcula.',
      load: [
        { id: 'A', kind: 'point', x: -4, y: -2 },
        { id: 'B', kind: 'point', x: 2, y: -2 },
        { id: 'C', kind: 'point', x: 3, y: 2 },
        { id: 'D', kind: 'point', x: -3, y: 3 },
        { id: 'T', kind: 'polygon', pts: ['A', 'B', 'C', 'D'] },
      ],
    },
    {
      who: 'Arquitectura',
      title: 'Una rampa accesible',
      problem:
        'Una rampa sube 1 m a lo largo de 12 m. ¿Qué inclinación tiene y cuánto mide la superficie por la que se camina?',
      meaning:
        'El ángulo es de unos 4.8° y la rampa mide 12.04 m. Sube el punto C y verás que el ángulo crece: una rampa muy inclinada es difícil en silla de ruedas.',
      load: [
        { id: 'A', kind: 'point', x: -6, y: -1 },
        { id: 'B', kind: 'point', x: 6, y: -1 },
        { id: 'C', kind: 'point', x: 6, y: 0 },
        { id: 's', kind: 'segment', a: 'A', b: 'B' },
        { id: 'h', kind: 'segment', a: 'B', b: 'C' },
        { id: 'r', kind: 'segment', a: 'A', b: 'C' },
        { id: 'ang', kind: 'angle', a: 'B', vertex: 'A', b: 'C' },
      ],
    },
    {
      who: 'Telecomunicaciones',
      title: 'Cobertura de dos antenas',
      problem:
        'Dos antenas de celular, en A y B, llegan a 4 km cada una. ¿Qué zona cubren las dos a la vez?',
      meaning:
        'Es la parte donde se enciman las circunferencias, entre los dos puntos de intersección. Ahí una llamada pasa de una antena a otra sin cortarse. Mueve B para alejarla.',
      load: [
        { id: 'A', kind: 'point', x: -2.5, y: 0 },
        { id: 'P', kind: 'point', x: -6.5, y: 0 },
        { id: 'B', kind: 'point', x: 2.5, y: 0 },
        { id: 'Q', kind: 'point', x: 6.5, y: 0 },
        { id: 'c1', kind: 'circle', center: 'A', through: 'P' },
        { id: 'c2', kind: 'circle', center: 'B', through: 'Q' },
        { id: 'i0', kind: 'intersection', a: 'c1', b: 'c2', which: 0 },
        { id: 'i1', kind: 'intersection', a: 'c1', b: 'c2', which: 1 },
      ],
    },
  ],
  sheet: [
    {
      who: 'Ingeniería civil',
      title: 'Presupuesto de una obra',
      problem:
        'Con la cantidad y el precio de cada material, ¿cuánto cuesta la obra con IVA del 16 %?',
      meaning:
        'El total es $26,390. Si cambia un precio o una cantidad, todo se recalcula. Descárgalo en Excel para enviárselo al cliente.',
      load: {
        cells: {
          A1: 'Material',
          B1: 'Cantidad',
          C1: 'Precio',
          D1: 'Importe',
          A2: 'Cemento',
          B2: '40',
          C2: '220',
          A3: 'Varilla',
          B3: '60',
          C3: '180',
          A4: 'Arena (m³)',
          B4: '7',
          C4: '450',
          D2: '=B2*C2',
          C6: 'Subtotal',
          D6: '=SUMA(D2:D4)',
          C7: 'IVA 16 %',
          D7: '=D6*0.16',
          C8: 'Total',
          D8: '=D6+D7',
        },
        fill: [['D2', 2]],
        select: 'D8',
      },
    },
    {
      who: 'Nutrición',
      title: 'Índice de masa corporal',
      problem:
        'Con el peso y la estatura de cada paciente adulto, ¿quién está fuera del rango habitual, de 18.5 a 25?',
      meaning:
        'La fórmula es peso entre estatura al cuadrado. Solo el paciente 2 queda para revisión. Es un primer filtro: el diagnóstico lo hace un profesional.',
      load: {
        cells: {
          A1: 'Paciente',
          B1: 'Peso (kg)',
          C1: 'Estatura (m)',
          D1: 'IMC',
          E1: 'Resultado',
          A2: 'Paciente 1',
          B2: '62',
          C2: '1.65',
          A3: 'Paciente 2',
          B3: '88',
          C3: '1.7',
          A4: 'Paciente 3',
          B4: '70',
          C4: '1.78',
          D2: '=REDONDEAR(B2/C2^2;1)',
          E2: '=SI(D2<18.5;"Revisar";SI(D2>=25;"Revisar";"En rango"))',
        },
        fill: [
          ['D2', 2],
          ['E2', 2],
        ],
        select: 'D2',
      },
    },
    {
      who: 'Comercio',
      title: 'Qué productos hay que comprar',
      problem:
        'Una tienda anota lo que tiene y el mínimo que necesita de cada producto. ¿Qué falta comprar?',
      meaning:
        'SI compara las dos columnas y escribe «Comprar» donde hay menos del mínimo: leche y pan. Al cambiar las existencias, la lista se actualiza.',
      load: {
        cells: {
          A1: 'Producto',
          B1: 'Existencias',
          C1: 'Mínimo',
          D1: 'Acción',
          A2: 'Leche',
          B2: '8',
          C2: '20',
          A3: 'Arroz',
          B3: '45',
          C3: '15',
          A4: 'Pan',
          B4: '5',
          C4: '12',
          A5: 'Jabón',
          B5: '30',
          C5: '10',
          D2: '=SI(B2<C2;"Comprar";"Bien")',
        },
        fill: [['D2', 3]],
        select: 'D2',
      },
    },
  ],
  tools: [
    {
      who: 'Contaduría y finanzas',
      title: 'El pago mensual de un auto',
      problem:
        'Un crédito de $200,000 a 48 meses cobra 1 % de interés al mes. ¿Cuánto se paga cada mes?',
      meaning:
        'Son $5,266.77 al mes; sale negativo porque es dinero que pagas. En 48 meses se pagan unos $252,800: casi $52,800 son intereses.',
      load: { kind: 'loan', n: '48', rate: '1', amount: '200000' },
    },
    {
      who: 'Aviación',
      title: 'De pies a metros',
      problem: 'Un avión vuela a 35,000 pies. ¿A cuántos metros está?',
      meaning:
        'Está a 10,668 m, más alto que el Everest (unos 8,849 m). En aviación la altura suele darse en pies, y confundir las unidades es peligroso.',
      load: { kind: 'units', category: 'length', value: '35000', from: 'ft', to: 'm' },
    },
    {
      who: 'Ingeniería espacial',
      title: 'El retraso de una señal de satélite',
      problem:
        'Un satélite de televisión está a 35,786 km. La señal viaja a la velocidad de la luz, c. ¿Cuánto tarda en llegar?',
      meaning:
        'Pulsa EXE: tarda 0.12 segundos en bajar y casi 0.24 en subir y bajar. Por eso se nota un retraso en las llamadas por satélite.',
      load: { kind: 'signal', meters: '35786000' },
    },
  ],
}
