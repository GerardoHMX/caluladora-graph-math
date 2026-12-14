import { describe, expect, it } from 'vitest'
import {
  Calculator,
  Construction,
  sanitizeConstruction,
  lineRelation,
  space3d,
  symDerivative,
  symExpand,
  symIntegral,
  symSimplify,
  symSolveFor,
} from '../src/engine'

const info = (r: space3d.Object3DResult, label: string) =>
  r.info.find((i) => i.label === label)?.text

describe('Geometría 3D (spec §12)', () => {
  it('superficie z = x² + y²', () => {
    const r = space3d.surface((x, y) => x * x + y * y, -2, 2, -2, 2, '#000', 'z', 10)
    expect(r.meshes[0]!.faces).toHaveLength(100)
    expect(info(r, 'z mínima / máxima en la rejilla')).toBe('0 / 8')
  })
  it('esfera: área y volumen', () => {
    const r = space3d.sphere([0, 0, 0], 3, '#000', 'S')
    expect(info(r, 'Volumen')).toBe('4/3·πr³ = 113.09734')
    expect(info(r, 'Ecuación')).toBe('x² + y² + z² = 9')
    expect(space3d.linearCombo([1, -2, 0.5], ['x', 'y', 'z'])).toBe('x − 2y + 0.5z')
  })
  it('cilindro y cono', () => {
    expect(info(space3d.cylinder([0, 0, 0], 2, 5, '#000', 'C'), 'Volumen')).toBe('πr²h = 62.831853')
    expect(info(space3d.cone([0, 0, 0], 3, 4, '#000', 'K'), 'Generatriz')).toBe(
      'g = √(r² + h²) = 5',
    )
  })
  it('plano x + y + z = 3: distancia al origen', () => {
    const r = space3d.plane(1, 1, 1, 3, { min: [-5, -5, -5], max: [5, 5, 5] }, '#000', 'P')
    expect(info(r, 'Distancia al origen')).toBe('1.7320508')
    expect(r.meshes[0]!.faces.length).toBeGreaterThan(0)
  })
  it('recta y caja contenedora', () => {
    const l = space3d.line3([0, 0, 0], [1, 2, 3], -1, 1, '#000', 'r')
    expect(space3d.boundingBox([l])).toEqual({ min: [-1, -2, -3], max: [1, 2, 3] })
  })
  it('errores', () => {
    expect(() => space3d.sphere([0, 0, 0], 0, '#', 's')).toThrow(/positivo/)
    expect(() => space3d.plane(0, 0, 0, 1, { min: [0, 0, 0], max: [1, 1, 1] }, '#', 'p')).toThrow(
      /normal/,
    )
  })
})

describe('Geometría interactiva (spec §13)', () => {
  const build = () => {
    const g = new Construction()
    g.add({ id: 'A', kind: 'point', x: 0, y: 0 })
    g.add({ id: 'B', kind: 'point', x: 4, y: 0 })
    g.add({ id: 'C', kind: 'point', x: 0, y: 3 })
    return g
  }
  it('triángulo 3-4-5: lados, área, perímetro y ángulo recto', () => {
    const g = build()
    g.add({ id: 's1', kind: 'segment', a: 'B', b: 'C' })
    g.add({ id: 'T', kind: 'polygon', pts: ['A', 'B', 'C'] })
    g.add({ id: 'ang', kind: 'angle', a: 'B', vertex: 'A', b: 'C' })
    const m = Object.fromEntries(g.measurements().map((x) => [x.id, x.text]))
    expect(m['s1']).toBe('longitud = 5')
    expect(m['T']).toBe('área = 6, perímetro = 12')
    expect(m['ang']).toBe('90°')
  })
  it('punto medio, paralela y perpendicular', () => {
    const g = build()
    g.add({ id: 'M', kind: 'midpoint', a: 'B', b: 'C' })
    g.add({ id: 'r', kind: 'line', a: 'A', b: 'B' })
    g.add({ id: 'p', kind: 'parallel', line: 'r', through: 'C' })
    g.add({ id: 'q', kind: 'perpendicular', line: 'r', through: 'M' })
    expect(g.value('M')).toEqual({ type: 'point', p: { x: 2, y: 1.5 } })
    expect(lineRelation(g.value('r'), g.value('p'))).toBe('Paralelas')
    expect(lineRelation(g.value('r'), g.value('q'))).toBe('Perpendiculares (90°)')
    expect(g.measurements().find((x) => x.id === 'p')!.text).toBe('y = 3; pendiente 0')
  })
  it('circunferencia e intersección con una recta', () => {
    const g = build()
    g.add({ id: 'c', kind: 'circle', center: 'A', through: 'B' })
    g.add({ id: 'r', kind: 'line', a: 'A', b: 'C' })
    g.add({ id: 'I', kind: 'intersection', a: 'r', b: 'c', which: 1 })
    expect(g.value('I')).toEqual({ type: 'point', p: { x: 0, y: 4 } })
    expect(g.measurements().find((x) => x.id === 'c')!.text).toMatch(/^x² \+ y² = 16; r = 4/)
  })
  it('las construcciones se actualizan al mover un punto', () => {
    const g = build()
    g.add({ id: 'M', kind: 'midpoint', a: 'A', b: 'B' })
    g.move('B', 10, 0)
    expect(g.value('M')).toEqual({ type: 'point', p: { x: 5, y: 0 } })
  })
  it('borrar un punto elimina sus dependientes', () => {
    const g = build()
    g.add({ id: 's', kind: 'segment', a: 'A', b: 'B' })
    g.add({ id: 'M', kind: 'midpoint', a: 'A', b: 'B' })
    g.remove('B')
    expect(g.objects.map((o) => o.def.id)).toEqual(['A', 'C'])
  })
  it('rectas secantes: ángulo', () => {
    const g = build()
    g.add({ id: 'D', kind: 'point', x: 1, y: 1 })
    g.add({ id: 'r', kind: 'line', a: 'A', b: 'B' })
    g.add({ id: 's', kind: 'line', a: 'A', b: 'D' })
    expect(lineRelation(g.value('r'), g.value('s'))).toBe('Secantes: forman un ángulo de 45°')
  })
})

describe('Álgebra simbólica (spec §25, opcional)', () => {
  const calc = new Calculator({ angle: 'rad' })
  const T = (latex: string) => calc.translate(latex)
  it('derivadas', () => {
    expect(symDerivative(T('x^{3}+2x'), 'x').text).toBe('3x² + 2')
    // d/dx (x·sen x) = x·cos x + sen x  (se compara numéricamente: el orden de factores puede variar)
    const d = calc.compileWith(symDerivative(T('\\sin\\left(x\\right)\\cdot x'), 'x').expr)
    expect(d({ x: 1.3 })).toBeCloseTo(1.3 * Math.cos(1.3) + Math.sin(1.3), 12)
    expect(symDerivative(T('\\ln\\left(x\\right)'), 'x').expr).toBe('1 / x')
  })
  it('simplificar y expandir', () => {
    expect(symSimplify(T('2x+3x-x')).expr).toBe('4 * x')
    expect(symExpand(T('\\left(x+1\\right)^{2}')).expr).toBe('x ^ 2 + 2 * x + 1')
  })
  it('despejar lineal: v = (E − b)/a', () => {
    const r = symSolveFor(T('y'), T('mx+b'), 'x')
    expect(r).toHaveLength(1)
    // comprobación numérica: y=7, m=2, b=1 → x=3
    expect(calc.compileWith(r[0]!.expr)({ y: 7, m: 2, b: 1 })).toBeCloseTo(3, 12)
  })
  it('despejar cuadrático: Ec = m·v²/2 → v = ±√(2Ec/m)', () => {
    const r = symSolveFor(T('E_{c}'), T('\\frac{mv^{2}}{2}'), 'v')
    expect(r).toHaveLength(2)
    const f = calc.compileWith(r[0]!.expr)
    expect(Math.abs(f({ E_c: 100, m: 2 }))).toBeCloseTo(10, 12)
  })
  it('integrales indefinidas', () => {
    const check = (latex: string, at: number, expected: number) => {
      const r = symIntegral(T(latex), 'x')
      expect(calc.compileWith(r.expr)({ x: at })).toBeCloseTo(expected, 10)
    }
    check('x^{2}', 3, 9) // x³/3
    check('3x^{2}+2x+1', 1, 3) // x³ + x² + x
    check('\\cos\\left(2x\\right)', Math.PI / 4, 0.5) // sen(2x)/2
    check('e^{3x}', 0, 1 / 3)
    check('\\frac{1}{x}', Math.E, 1) // ln|x|
    check('\\left(2x+1\\right)^{3}', 0, 1 / 8)
  })
  it('integral sin regla conocida: avisa en lugar de inventar', () => {
    expect(() => symIntegral(T('\\sin\\left(x^{2}\\right)'), 'x')).toThrow(
      /No se encontró la integral/,
    )
  })

  describe('por partes', () => {
    /** Comprueba F' = f numéricamente en varios puntos (independiente de cómo se escriba F). */
    const checkDerivative = (latex: string) => {
      const f = calc.compileWith(T(latex))
      const r = symIntegral(T(latex), 'x')
      const F = calc.compileWith(r.expr)
      let checked = 0
      for (const t of [0.4, 0.7, 1.3, 2.7]) {
        if (!Number.isFinite(f({ x: t }))) continue // fuera del dominio (p. ej. √(1 − x²) con x > 1)
        checked++
        const h = 1e-5
        const dF = (F({ x: t + h }) - F({ x: t - h })) / (2 * h)
        const expected = f({ x: t })
        // Tolerancia relativa: la derivada numérica pierde cifras con valores grandes.
        expect(Math.abs(dF - expected)).toBeLessThan(1e-6 * Math.max(1, Math.abs(expected)))
      }
      expect(checked).toBeGreaterThan(0)
      return r
    }
    it.each([
      ['x\\sin\\left(x\\right)'],
      ['x\\cdot e^{x}'],
      ['x^{2}\\cos\\left(x\\right)'],
      ['x^{3}e^{2x}'],
      ['\\left(2x+1\\right)\\sin\\left(3x\\right)'],
      ['\\ln\\left(x\\right)'],
      ['x\\ln\\left(x\\right)'],
      ['x^{2}\\ln\\left(x\\right)'],
      ['\\ln\\left(2x+1\\right)'],
      ['e^{x}\\sin\\left(x\\right)'],
      ['e^{2x}\\cos\\left(3x\\right)'],
      ['5x\\cos\\left(x\\right)'],
    ])('∫ %s dx', (latex) => {
      checkDerivative(latex)
    })
    describe('por sustitución u = g(x)', () => {
      it.each([
        ['x\\cdot e^{x^{2}}'], // u = x²
        ['\\sin\\left(x\\right)\\cos\\left(x\\right)'], // u = sen x
        ['\\frac{2x}{x^{2}+1}'], // u = x² + 1
        ['x\\sqrt{x^{2}+1}'],
        ['\\frac{\\ln\\left(x\\right)}{x}'], // u = ln x
        ['\\sin^{2}\\left(x\\right)\\cos\\left(x\\right)'],
        ['\\frac{\\cos\\left(x\\right)}{\\sin\\left(x\\right)}'],
        ['x\\cos\\left(x^{2}\\right)'],
        ['\\frac{e^{x}}{1+e^{x}}'],
        ['3x^{2}\\left(x^{3}+1\\right)^{4}'],
        ['\\frac{x}{\\sqrt{1-x^{2}}}'],
      ])('∫ %s dx', (latex) => {
        checkDerivative(latex)
      })
      it('tus ejemplos con su forma conocida', () => {
        const F1 = calc.compileWith(symIntegral(T('x\\cdot e^{x^{2}}'), 'x').expr)
        expect(F1({ x: 1 }) - F1({ x: 0 })).toBeCloseTo((Math.E - 1) / 2, 12) // e^(x²)/2
        const F2 = calc.compileWith(
          symIntegral(T('\\sin\\left(x\\right)\\cos\\left(x\\right)'), 'x').expr,
        )
        expect(F2({ x: Math.PI / 2 }) - F2({ x: 0 })).toBeCloseTo(0.5, 12) // sen²x/2
      })
      it('no inventa cuando falta g′(x): ∫e^(x²) dx', () => {
        expect(() => symIntegral(T('e^{x^{2}}'), 'x')).toThrow(/No se encontró la integral/)
      })
    })
    it('resultado conocido: ∫x·sen x dx = sen x − x·cos x', () => {
      const F = calc.compileWith(symIntegral(T('x\\sin\\left(x\\right)'), 'x').expr)
      expect(F({ x: 1 }) - F({ x: 0 })).toBeCloseTo(Math.sin(1) - Math.cos(1), 12)
    })
    it('notación limpia: sin «+ −»', () => {
      const r = symIntegral(T('x\\ln\\left(x\\right)'), 'x')
      expect(r.latex).not.toMatch(/\+\s*(\\frac\{)?-/)
      expect(r.text).not.toMatch(/\+ -|\+ −/)
    })
    it('resultado conocido: ∫ln x dx = x·ln x − x', () => {
      const F = calc.compileWith(symIntegral(T('\\ln\\left(x\\right)'), 'x').expr)
      expect(F({ x: Math.E }) - F({ x: 1 })).toBeCloseTo(1, 12)
    })
  })
})

describe('Guardar construcciones en el cuaderno', () => {
  it('ida y vuelta: se recupera la construcción con sus dependencias', () => {
    const g = new Construction()
    g.add({ id: 'A', kind: 'point', x: 0, y: 0 })
    g.add({ id: 'B', kind: 'point', x: 4, y: 0 })
    g.add({ id: 'M', kind: 'midpoint', a: 'A', b: 'B' })
    const json = JSON.parse(JSON.stringify(g.toJSON()))
    const h = new Construction()
    h.load(sanitizeConstruction(json))
    expect(h.measurements().map((m) => `${m.label}: ${m.text}`)).toEqual([
      'A: (0, 0)',
      'B: (4, 0)',
      'C: (2, 0)',
    ])
    h.move('B', 10, 0)
    expect(h.value('M')).toEqual({ type: 'point', p: { x: 5, y: 0 } })
  })

  it('las etiquetas nuevas no repiten las existentes', () => {
    const g = new Construction()
    g.add({ id: 'a', kind: 'point', x: 0, y: 0 }) // A
    g.add({ id: 'b', kind: 'point', x: 1, y: 0 }) // B
    g.add({ id: 'c', kind: 'point', x: 2, y: 0 }) // C
    g.add({ id: 's', kind: 'segment', a: 'a', b: 'c' }) // s1
    g.remove('b')
    const h = new Construction()
    h.load(g.toJSON())
    h.add({ id: 'd', kind: 'point', x: 3, y: 0 })
    h.add({ id: 't', kind: 'segment', a: 'a', b: 'd' })
    const labels = h.objects.map((o) => o.label)
    expect(new Set(labels).size).toBe(labels.length)
    expect(labels).toEqual(['A', 'C', 's1', 'B', 's2'])
  })

  it('descarta objetos dañados o con dependencias que faltan', () => {
    const data = [
      { def: { id: 'A', kind: 'point', x: 0, y: 0 }, label: 'A' },
      { def: { id: 'X', kind: 'point', x: 'no', y: 0 }, label: 'X' },
      { def: { id: 's', kind: 'segment', a: 'A', b: 'Z' }, label: 's1' },
      { def: { id: 'q', kind: 'raro' }, label: 'q' },
      { def: { id: 'A', kind: 'point', x: 1, y: 1 }, label: 'A2' },
      'basura',
    ]
    expect(sanitizeConstruction(data).map((o) => o.def.id)).toEqual(['A'])
    expect(sanitizeConstruction('no es una lista')).toEqual([])
  })
})
