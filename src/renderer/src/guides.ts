/**
 * Guías para quien empieza: textos, pasos del recorrido y ejemplos de las secciones que más
 * cuestan (Cuaderno, Espacio 3D y Herramientas). Solo datos, sin interfaz: para añadir otra sección basta
 * con otra entrada en GUIDES.
 */

export type GuideId = 'notebook' | 'space3d' | 'tools'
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
      'Tres ayudas para tus cálculos: matemáticas financieras, constantes de física y química, y conversión de unidades.',
    steps: [
      'Finanzas: elige el tema, escribe tus datos y pulsa «Calcular».',
      'Constantes: insértalas en la calculadora como valor (299792458) o como símbolo (c).',
      'Unidades: elige la magnitud, escribe la cantidad y las unidades. El resultado sale al momento.',
      'Con «+ Cuaderno» llevas los resultados de Finanzas y Unidades a tu reporte.',
    ],
    tip: '¿Valor o símbolo? El resultado es el mismo. Con el símbolo, la fórmula se lee como en tu libro; con el valor se ven todos los números.',
    tour: [
      {
        target: '.tools-view .alg-nav .alg-tab',
        view: 'fin',
        title: 'Elige la herramienta',
        text: 'Finanzas, Constantes y Unidades están en estas pestañas.',
      },
      {
        target: '.fin-nav',
        view: 'fin',
        title: 'Finanzas',
        text: 'Interés, préstamos, ahorro, VPN y TIR. Elige un tema, cambia los datos y pulsa «Calcular».',
      },
      {
        target: '[data-tour="const-insert"]',
        view: 'const',
        title: 'Constantes',
        text: '«Valor» inserta el número y «Símbolo» inserta la letra. Las dos dan el mismo resultado.',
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
