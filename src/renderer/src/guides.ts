/**
 * Guías para quien empieza: textos, pasos del recorrido y ejemplos de cada sección. Solo datos,
 * sin interfaz: para añadir otra sección basta con otra entrada en GUIDES.
 */

export type GuideId =
  | 'calc'
  | 'basic'
  | 'keypad'
  | 'graph'
  | 'algebra'
  | 'stats'
  | 'space3d'
  | 'plane'
  | 'sheet'
  | 'tools'
  | 'notebook'
export type Kind3D = 'surface' | 'plane' | 'sphere' | 'cylinder' | 'cone' | 'line'

export interface TourStep {
  /** Selector de los elementos que se señalan (si hay varios, se enmarcan juntos). */
  target: string
  /** Apartado que debe estar abierto para ver esos elementos (véase tourViews). */
  view?: string
  title: string
  text: string
}

export interface Guide {
  title: string
  /** Para qué sirve, en una o dos frases. */
  purpose: string
  steps: string[]
  tip: string
  tour: TourStep[]
  /** Guía con capturas en la página web. */
  web: string
}

const WEB = 'https://gerardohmx.github.io/caluladora-graph-math/aprende.html'

export const GUIDES: Record<GuideId, Guide> = {
  calc: {
    title: 'Cómo usar la calculadora',
    purpose:
      'Escribe la operación como la ves en tu libro, con fracciones, raíces e integrales, y obtén el resultado exacto.',
    steps: [
      'Escribe con el teclado de la pantalla o con el de tu Mac: «/» hace una fracción y «^», un exponente.',
      'Para salir de la fracción o del exponente, pulsa la flecha derecha de tu Mac o ▶ en la pantalla.',
      'Pulsa EXE (o Enter). El resultado conserva fracciones, raíces y π; la tecla S⇔D, a su lado, o un clic en él lo pasan a decimal.',
      'SHIFT activa las funciones en naranja de cada tecla y ALPHA, las letras en rojo.',
    ],
    tip: '¿El seno o el coseno no te dan lo esperado? Revisa DEG/RAD arriba: grados o radianes.',
    tour: [
      {
        target: '.calc-field-wrap',
        title: 'Escribe la operación',
        text: 'Usa «/» para fracciones, «^» para exponentes y la flecha derecha para salir de ellos. Enter calcula.',
      },
      {
        target: '.keypad',
        title: 'Usa el teclado',
        text: 'Las pestañas tienen más funciones. ¿Es tu primera calculadora científica? Pulsa «¿Cómo se usa?».',
      },
      {
        target: '.angle-seg',
        title: 'Grados o radianes',
        text: 'Elige DEG o RAD antes de usar sen, cos o tan: cambia el resultado.',
      },
      {
        target: '.calc-view .history',
        title: 'Tus resultados',
        text: 'Aquí quedan las operaciones. En cada una puedes copiar, cambiar a decimal o añadir al cuaderno.',
      },
    ],
    web: `${WEB}#calculo`,
  },
  basic: {
    title: 'Cómo usar la calculadora',
    purpose: 'Una calculadora sencilla para sumar, restar, multiplicar, dividir y usar fracciones.',
    steps: [
      'Escribe la operación, por ejemplo 25 + 17, y pulsa =.',
      'Para una fracción, pulsa la tecla de fracción, escribe el número de arriba, pulsa ▶ y escribe el de abajo.',
      'Pulsa ▶ otra vez para salir de la fracción y seguir escribiendo.',
      'Si te equivocas, DEL borra un número y AC borra todo para empezar de nuevo.',
    ],
    tip: 'La tecla ½⇔0.5 cambia el resultado entre fracción y número con punto.',
    tour: [
      {
        target: '.calc-field-wrap',
        title: 'Aquí escribes',
        text: 'Escribe tu operación con las teclas. El resultado aparece arriba.',
      },
      {
        target: '.keypad.basic .k-op',
        title: 'Elige qué hacer',
        text: 'Dividir, multiplicar, restar o sumar.',
      },
      {
        target: '.keypad.basic .k-exe',
        title: 'Pide el resultado',
        text: 'Cuando termines de escribir, pulsa la tecla =.',
      },
      {
        target: '.keypad.basic .k-del',
        title: '¿Te equivocaste?',
        text: 'DEL borra lo último. AC borra todo lo que escribiste.',
      },
    ],
    web: `${WEB}#primaria`,
  },
  keypad: {
    title: 'Cómo usar el teclado',
    purpose:
      'Cada tecla de una calculadora científica puede hacer hasta tres cosas. SHIFT y ALPHA sirven para elegir cuál.',
    steps: [
      'Pulsa una tecla sola para usar lo que tiene escrito en grande, como «sen».',
      'Pulsa SHIFT y después la tecla para usar lo naranja, arriba a la izquierda, como sen⁻¹. No la mantengas pulsada.',
      'Pulsa ALPHA y después la tecla para escribir la letra roja, arriba a la derecha: A, B, C…',
      '◀ y ▶ mueven el cursor. DEL borra lo último que escribiste y AC borra toda la operación.',
    ],
    tip: 'No confundas ▶ con «→»: ▶ mueve el cursor y «→» guarda un número en una letra, como 5 → A.',
    tour: [
      {
        target: '.keypad [data-key="SHIFT"]',
        view: 'calc',
        title: 'SHIFT: la función naranja',
        text: 'Púlsala y suéltala: la tecla se enciende. La siguiente tecla hará lo naranja, arriba a la izquierda. Para cancelar, púlsala otra vez.',
      },
      {
        target: '.keypad [data-key="ALPHA"]',
        view: 'calc',
        title: 'ALPHA: las letras rojas',
        text: 'La tecla se enciende y la siguiente tecla escribe su letra, arriba a la derecha. Sirven para guardar números.',
      },
      {
        target: '.keypad [data-key="◀"], .keypad [data-key="▶"]',
        view: 'calc',
        title: '◀ ▶: mover el cursor',
        text: 'Úsalas para corregir algo en medio, o ▶ para salir de una fracción, raíz o exponente.',
      },
      {
        target: '.keypad [data-key="DEL"], .keypad [data-key="AC"]',
        view: 'calc',
        title: 'DEL y AC: borrar',
        text: 'DEL borra lo que está antes del cursor. AC borra toda la operación, pero no tus resultados anteriores.',
      },
    ],
    web: `${WEB}#teclado`,
  },
  graph: {
    title: 'Cómo usar las gráficas',
    purpose:
      'Dibuja hasta 6 funciones a la vez y encuentra sus raíces, máximos, intersecciones y áreas.',
    steps: [
      'Escribe la función en «y1 =», por ejemplo x² − 4. La gráfica se dibuja sola.',
      'Arrastra para moverte y usa la rueda para acercarte. «Estándar» vuelve a la vista inicial.',
      'En «Análisis» elige la función y pulsa Raíces, Máx / Mín, Intersección o ∫ dx.',
      'Si escribes una letra sin valor (a, b, c…) aparece un deslizador para cambiarla.',
    ],
    tip: '¿No se ve tu función? Pulsa «Ajustar Y». Para sen, cos o tan, pulsa «Trig».',
    tour: [
      {
        target: '.graph-side .fn-list, .graph-side .add-row',
        title: 'Escribe tus funciones',
        text: 'Cada una tiene su color. Añade más con los botones de abajo, también paramétricas y polares.',
      },
      {
        target: '.graph-view .plot',
        title: 'Explora la gráfica',
        text: 'Arrastra para moverte, usa la rueda para acercarte y pasa el ratón para ver las coordenadas.',
      },
      {
        target: '.graph-side .tool-buttons',
        title: 'Analiza',
        text: 'Encuentra raíces, máximos, mínimos e intersecciones. Los puntos se marcan en la gráfica.',
      },
      {
        target: '[data-tour="graph-save"]',
        title: 'Guárdala',
        text: 'Llévala a tu cuaderno con sus resultados, o cópiala como imagen.',
      },
    ],
    web: `${WEB}#graficas`,
  },
  algebra: {
    title: 'Cómo usar el álgebra',
    purpose: 'Resuelve ecuaciones, sistemas, inecuaciones, matrices, derivadas e integrales.',
    steps: [
      'Elige arriba qué necesitas: Ecuación, Sistema, Matrices…',
      'Escribe tu problema. Si quieres resolver una fórmula con datos, usa «Solver».',
      'Pulsa el botón azul. Si hay «Ver pasos», ábrelo para ver el procedimiento.',
      'Pulsa «+ Cuaderno» para añadir la solución a tu reporte.',
    ],
    tip: 'Las derivadas e integrales con letras están en «Simbólico». Para el valor en un punto, usa Cálculo.',
    tour: [
      {
        target: '.alg-nav .alg-tab',
        view: 'eq',
        title: 'Elige el tipo de problema',
        text: 'Ecuación para una incógnita, Sistema para varias, Simbólico para derivar e integrar.',
      },
      {
        target: '.alg-field',
        view: 'eq',
        title: 'Escribe el problema',
        text: 'Como en tu cuaderno, con el signo «=»: x² − 5x + 6 = 0.',
      },
      {
        target: '.alg-panel .btn.primary',
        view: 'eq',
        title: 'Resuelve',
        text: 'El resultado sale debajo, con el botón «+ Cuaderno».',
      },
      {
        target: '.sys-grid',
        view: 'sys',
        title: 'Sistemas con pasos',
        text: 'Escribe solo los números. Al resolver puedes abrir «Ver pasos».',
      },
    ],
    web: `${WEB}#algebra`,
  },
  plane: {
    title: 'Cómo usar la geometría en el plano',
    purpose:
      'Dibuja puntos, rectas, triángulos y circunferencias, y mide longitudes, ángulos y áreas. Al mover un punto todo se actualiza.',
    steps: [
      'Elige una herramienta, por ejemplo Segmento, y haz clic en la cuadrícula para poner los puntos.',
      'La línea bajo las herramientas te dice qué elegir en cada paso.',
      'Con «Mover», arrastra un punto y mira cómo cambian las medidas.',
      'Las medidas y ecuaciones aparecen en «Medidas y ecuaciones».',
    ],
    tip: 'Para cerrar un polígono, vuelve a pulsar su primer punto.',
    tour: [
      {
        target: '.geo-tools',
        title: 'Elige una herramienta',
        text: 'Punto, Segmento, Recta, Circunferencia… La línea de abajo explica cómo usar cada una.',
      },
      {
        target: '.geo-board',
        title: 'Dibuja',
        text: 'Haz clic para poner puntos. Con «Mover» arrastras puntos o la vista.',
      },
      {
        target: '.geo-measures',
        title: 'Mira las medidas',
        text: 'Longitudes, áreas, ángulos y ecuaciones se actualizan al mover los puntos.',
      },
      {
        target: '[data-tour="plane-save"]',
        title: 'Guárdala',
        text: 'Copia la imagen o añádela a tu cuaderno.',
      },
    ],
    web: `${WEB}#plano`,
  },
  notebook: {
    title: 'Cómo usar el cuaderno',
    purpose:
      'El cuaderno es tu reporte: junta cálculos, gráficas, tablas y notas, y los convierte en un documento de Word, Excel o PDF listo para entregar.',
    steps: [
      'Haz un cálculo o una gráfica en su sección y pulsa «+ Cuaderno»: se copia aquí.',
      'Añade títulos y notas para explicar tu procedimiento.',
      'Pasa el ratón sobre un bloque para moverlo con ↑ ↓ o quitarlo con ✕.',
      'Escribe el título y tu nombre, y pulsa Word, Excel o PDF.',
    ],
    tip: '«Guardar» crea un archivo .calcnb para seguir después; para entregar, usa Word, Excel o PDF.',
    tour: [
      {
        target: '.tab[data-view="calc"], .tab[data-view="graph"]',
        title: 'Trae tus resultados',
        text: 'Trabaja en Cálculo, Gráficas u otra sección y pulsa «+ Cuaderno». El resultado aparece aquí.',
      },
      {
        target: '[data-tour="nb-add"]',
        title: 'Explica tu trabajo',
        text: 'Añade títulos y notas entre los resultados. Cada bloque se puede subir, bajar o eliminar.',
      },
      {
        target: '.nb-header',
        title: 'Pon tus datos',
        text: 'Escribe el título, tu nombre y tu escuela. Salen en el encabezado del documento.',
      },
      {
        target: '[data-tour="nb-export"]',
        title: 'Entrégalo',
        text: 'Crea el documento de Word con ecuaciones editables, el Excel con fórmulas o el PDF.',
      },
    ],
    web: `${WEB}#cuaderno`,
  },
  space3d: {
    title: 'Cómo usar las gráficas 3D',
    purpose:
      'Dibuja funciones de dos variables, z = f(x, y), y cuerpos como esferas, conos o planos. Puedes girarlos y ver sus áreas, volúmenes y ecuaciones.',
    steps: [
      'Pulsa «+ Superficie» y escribe una fórmula con x e y, por ejemplo x² + y².',
      'O añade una esfera, un plano, un cono… y cambia sus números.',
      'Arrastra la gráfica para girarla y usa la rueda para acercarte.',
      'Cambia el rango de x e y para ver una zona más grande o más pequeña.',
    ],
    tip: 'Si usas sen o cos, revisa DEG/RAD arriba: en grados necesitas un rango grande (−360 a 360); en radianes basta con −6 a 6.',
    tour: [
      {
        target: '.geo3d .add-grid',
        title: 'Añade un objeto',
        text: 'Una superficie se define con una fórmula; los demás cuerpos, con números. Caben hasta 6 a la vez.',
      },
      {
        target: '.geo3d .obj3d-list',
        title: 'Cámbialo',
        text: 'Escribe tu fórmula con x e y, o cambia el radio, la altura o el centro. El dibujo se actualiza solo.',
      },
      {
        target: '[data-tour="plot3d"]',
        title: 'Gíralo',
        text: 'Arrastra para girar y usa la rueda para acercarte. El color de una superficie indica la altura.',
      },
      {
        target: '[data-tour="views3d"]',
        title: 'Elige la vista y guárdala',
        text: 'Mírala desde arriba, de frente o de lado, y pulsa «+ Cuaderno» para llevarla a tu reporte.',
      },
    ],
    web: `${WEB}#graficas-3d`,
  },
  tools: {
    title: 'Cómo usar las herramientas',
    purpose:
      'Tres ayudas para tus cálculos: constantes de matemáticas, física y química, matemáticas financieras y conversión de unidades.',
    steps: [
      'Constantes: insértalas en la calculadora como valor (3.1416…) o como símbolo (π).',
      'Finanzas: elige el tema, escribe tus datos y pulsa «Calcular».',
      'Unidades: elige la magnitud, escribe la cantidad y las unidades. El resultado sale al momento.',
      'Con «+ Cuaderno» llevas los resultados de Finanzas y Unidades a tu reporte.',
    ],
    tip: '¿Valor o símbolo? El resultado es el mismo. Con el símbolo, la fórmula se lee como en tu libro y el resultado lo conserva hasta que pulses S⇔D; con el valor se ven todos los números.',
    tour: [
      {
        target: '.tools-view .alg-nav .alg-tab',
        view: 'const',
        title: 'Elige la herramienta',
        text: 'Constantes, Finanzas y Unidades están en estas pestañas.',
      },
      {
        target: '[data-tour="const-insert"]',
        view: 'const',
        title: 'Constantes',
        text: '«Valor» inserta el número y «Símbolo» inserta la letra. Las dos dan el mismo resultado.',
      },
      {
        target: '.fin-nav',
        view: 'fin',
        title: 'Finanzas',
        text: 'Interés, préstamos, ahorro, VPN y TIR. Elige un tema, cambia los datos y pulsa «Calcular».',
      },
      {
        target: '[data-tour="units"]',
        view: 'units',
        title: 'Unidades',
        text: 'Elige la magnitud, escribe la cantidad y las unidades de origen y destino. ⇄ las intercambia.',
      },
    ],
    web: `${WEB}#herramientas`,
  },
  sheet: {
    title: 'Cómo usar la hoja de cálculo',
    purpose:
      'Sirve para tablas de datos que se calculan solas, como en Excel: cambias un número y los resultados se actualizan.',
    steps: [
      'Haz clic en una celda, escribe un dato y pulsa Enter para bajar o Tab para avanzar.',
      'Para calcular, empieza con «=» y usa el nombre de las celdas: =A2*B2.',
      'Con «Rellenar ↓» copias la fórmula a las filas de abajo; las celdas se ajustan solas.',
      'Pulsa «Excel» para descargarla con sus fórmulas, o «+ Cuaderno» para añadirla a tu reporte.',
    ],
    tip: 'Para que una celda no cambie al rellenar, escríbela con $: =A2*$B$1. Funciones útiles: SUMA, PROMEDIO, SI y RAIZ.',
    tour: [
      {
        target: '.sheet-grid td[data-r="0"][data-c="0"], .sheet-grid td[data-r="3"][data-c="2"]',
        title: 'Escribe tus datos',
        text: 'Haz clic en una celda y escribe. Cada una se llama por su columna y su fila: A1, B2…',
      },
      {
        target: '.formula-row',
        title: 'Escribe fórmulas',
        text: 'Empieza con «=», por ejemplo =A2*B2 o =SUMA(A2:A6). Aquí ves la fórmula de la celda elegida.',
      },
      {
        target: '[data-tour="sheet-fill"]',
        title: 'No repitas trabajo',
        text: '«Rellenar ↓» copia la celda elegida hacia abajo. «Serie» escribe números seguidos: 5, 10, 15…',
      },
      {
        target: '[data-tour="sheet-export"]',
        title: 'Entrégala',
        text: 'Descárgala en Excel con sus fórmulas o añádela a tu cuaderno.',
      },
    ],
    web: `${WEB}#hoja`,
  },
  stats: {
    title: 'Cómo usar la estadística',
    purpose:
      'Resume tus datos, busca la relación entre dos variables, calcula probabilidades y hace los gráficos.',
    steps: [
      'Escribe tus datos en la columna X, uno por línea, o pégalos desde Excel. Usa Y si comparas dos variables.',
      'Elige qué necesitas: «Descriptiva» da media y desviación; «Regresión», la ecuación que relaciona X con Y.',
      '«Gráficos» hace histograma, caja y dispersión; «Distribuciones» calcula probabilidades.',
      'Pulsa el botón azul de la opción para calcular y «+ Cuaderno» para guardar el resultado.',
    ],
    tip: '¿Datos repetidos? Escribe cada valor una vez en X y cuántas veces aparece en Frec. «Distribuciones» y «Simulación» no necesitan datos.',
    tour: [
      {
        target: '.data-cols',
        view: 'desc',
        title: 'Escribe tus datos',
        text: 'Un valor por línea en X. Usa Y para comparar dos variables y Frec. si hay valores repetidos.',
      },
      {
        target: '.stats-view .alg-nav .alg-tab',
        view: 'desc',
        title: 'Elige qué calcular',
        text: 'Para empezar, usa Descriptiva: media, mediana, moda y desviación de tus datos.',
      },
      {
        target: '.stats-controls',
        view: 'desc',
        title: 'Calcula',
        text: 'Los botones azules hacen el cálculo. El resultado y su gráfico salen debajo.',
      },
      {
        target: '[data-tour="stats-plot"]',
        view: 'desc',
        title: 'Guarda la gráfica',
        text: 'Cópiala como imagen o llévala a tu cuaderno.',
      },
    ],
    web: `${WEB}#estadistica`,
  },
}

export interface Object3DExample {
  kind: Kind3D
  /** Fórmula de la superficie. */
  latex?: string
  /** Valores distintos de los iniciales (radio, centro…). */
  params?: Record<string, string>
}

export interface Example3D {
  title: string
  /** Qué observar o qué probar a cambiar. */
  hint: string
  objects: Object3DExample[]
  /** x e y van de −range a range. */
  range: number
  /** Rango cuando los ángulos están en grados (ejemplos con sen o cos). */
  rangeDeg?: number
}

export const EXAMPLES_3D: Example3D[] = [
  {
    title: 'Paraboloide: z = x² + y²',
    hint: 'Tiene un mínimo en el origen. Cambia un + por − y mira qué pasa.',
    objects: [{ kind: 'surface', latex: 'x^{2}+y^{2}' }],
    range: 3,
  },
  {
    title: 'Silla de montar: z = x² − y²',
    hint: 'Sube en x y baja en y: el origen no es máximo ni mínimo.',
    objects: [{ kind: 'surface', latex: 'x^{2}-y^{2}' }],
    range: 3,
  },
  {
    title: 'Ondas: z = sen(x) · cos(y)',
    hint: 'Multiplica x por 2 para ver más ondas.',
    objects: [
      { kind: 'surface', latex: '\\operatorname{sen}\\left(x\\right)\\cos\\left(y\\right)' },
    ],
    range: 6,
    rangeDeg: 360,
  },
  {
    title: 'Esfera cortada por un plano',
    hint: 'Cambia d en el plano para cortar la esfera a otra altura.',
    objects: [
      { kind: 'sphere', params: { r: '2' } },
      { kind: 'plane', params: { a: '0', b: '0', c: '1', d: '1' } },
    ],
    range: 3,
  },
]

export interface SheetExample {
  title: string
  hint: string
  cells: Record<string, string>
  /** Fórmulas que se copian hacia abajo: celda y número de filas. */
  fill: Array<[string, number]>
  /** Celda que queda elegida, para ver su fórmula. */
  select: string
}

export const SHEET_EXAMPLES: SheetExample[] = [
  {
    title: 'Promedio de calificaciones',
    hint: 'Usa PROMEDIO y SI para saber qué materias están aprobadas. Cambia una calificación.',
    cells: {
      A1: 'Materia',
      B1: 'Parcial 1',
      C1: 'Parcial 2',
      D1: 'Parcial 3',
      E1: 'Promedio',
      F1: 'Resultado',
      A2: 'Matemáticas',
      B2: '8',
      C2: '9',
      D2: '10',
      A3: 'Física',
      B3: '7',
      C3: '5',
      D3: '9',
      A4: 'Química',
      B4: '5',
      C4: '6',
      D4: '4',
      A5: 'Historia',
      B5: '9',
      C5: '8',
      D5: '10',
      E2: '=PROMEDIO(B2:D2)',
      F2: '=SI(E2>=6;"Aprobada";"Reprobada")',
      D7: 'General',
      E7: '=PROMEDIO(E2:E5)',
    },
    fill: [
      ['E2', 3],
      ['F2', 3],
    ],
    select: 'E2',
  },
  {
    title: 'Energía cinética: Ec = m·v²/2',
    hint: 'La misma fórmula para varias velocidades, con el total al final.',
    cells: {
      A1: 'Masa (kg)',
      B1: 'Velocidad (m/s)',
      C1: 'Energía (J)',
      A2: '2',
      A3: '2',
      A4: '2',
      A5: '2',
      A6: '2',
      B2: '5',
      B3: '10',
      B4: '15',
      B5: '20',
      B6: '25',
      C2: '=A2*B2^2/2',
      B8: 'Total',
      C8: '=SUMA(C2:C6)',
    },
    fill: [['C2', 4]],
    select: 'C2',
  },
]

export interface KeypadExample {
  title: string
  hint: string
  /** Etiquetas de las teclas de la pestaña «Cálculo», en orden. */
  keys: string[]
}

/** Etiqueta de la tecla de fracción. */
export const FRACTION_KEY = '$\\frac{\\blacksquare }{\\square }'

export const KEYPAD_EXAMPLES: KeypadExample[] = [
  {
    title: 'SHIFT: ¿qué ángulo tiene seno 0.5?',
    hint: 'SHIFT y sen dan sen⁻¹. En grados (DEG) el resultado es 30.',
    keys: ['SHIFT', 'sen', '0', '.', '5', 'EXE'],
  },
  {
    title: 'S⇔D: pasar de fracción a decimal',
    hint: 'Calcula 3/4 y lo cambia a 0.75. Vuelve a pulsarla para regresar a la fracción.',
    keys: [FRACTION_KEY, '3', '▶', '4', 'EXE', 'S⇔D'],
  },
  {
    title: 'S⇔D: dejar π hasta el final',
    hint: '2π + 3π da 5π. S⇔D lo pasa a 15.70796327.',
    keys: ['2', '$\\pi', '+', '3', '$\\pi', 'EXE', 'S⇔D'],
  },
  {
    title: 'ALPHA: guardar 5 en la letra A',
    hint: 'Después puedes usar A en otras operaciones.',
    keys: ['5', '→', 'ALPHA', FRACTION_KEY, 'EXE'],
  },
  {
    title: '▶: salir de una fracción',
    hint: 'Escribe 1/2 + 3: ▶ baja al denominador y luego sale de la fracción.',
    keys: [FRACTION_KEY, '1', '▶', '2', '▶', '+', '3', 'EXE'],
  },
  {
    title: 'DEL y AC: corregir y borrar',
    hint: 'DEL quita solo el último número; AC borra la operación.',
    keys: ['1', '2', '3', 'DEL', 'DEL', 'AC'],
  },
]

/** Demostraciones del teclado de primaria. */
export const BASIC_EXAMPLES: KeypadExample[] = [
  {
    title: 'Una suma: 25 + 17',
    hint: 'Escribe el primer número, +, el segundo y =.',
    keys: ['2', '5', '+', '1', '7', '='],
  },
  {
    title: 'Sumar fracciones: 1/2 + 1/4',
    hint: 'Fíjate en la tecla ▶: baja al número de abajo y luego sale de la fracción.',
    keys: [FRACTION_KEY, '1', '▶', '2', '▶', '+', FRACTION_KEY, '1', '▶', '4', '='],
  },
  {
    title: 'Dividir: 7 ÷ 2',
    hint: 'Da 3.5. Con ½⇔0.5 lo ves como fracción.',
    keys: ['7', '÷', '2', '=', '½⇔0.5'],
  },
  {
    title: 'Porcentaje: el 20 % de 50',
    hint: '«De» se escribe con ×: 20 % × 50.',
    keys: ['2', '0', '%', '×', '5', '0', '='],
  },
]
