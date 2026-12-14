/**
 * Conversión de unidades (spec §22): longitud, masa, temperatura, presión, energía y más.
 * Cada unidad se define por su factor al SI (y un desplazamiento para la temperatura).
 */

export interface UnitDef {
  id: string
  name: string
  symbol: string
  /** valor_SI = valor · factor + offset */
  factor: number
  offset?: number
}

export interface UnitCategory {
  id: string
  name: string
  units: UnitDef[]
}

const u = (id: string, name: string, symbol: string, factor: number, offset = 0): UnitDef => ({
  id,
  name,
  symbol,
  factor,
  offset,
})

export const UNIT_CATEGORIES: UnitCategory[] = [
  {
    id: 'length',
    name: 'Longitud',
    units: [
      u('m', 'metro', 'm', 1),
      u('km', 'kilómetro', 'km', 1e3),
      u('cm', 'centímetro', 'cm', 1e-2),
      u('mm', 'milímetro', 'mm', 1e-3),
      u('um', 'micrómetro', 'µm', 1e-6),
      u('nm', 'nanómetro', 'nm', 1e-9),
      u('A', 'ángstrom', 'Å', 1e-10),
      u('in', 'pulgada', 'in', 0.0254),
      u('ft', 'pie', 'ft', 0.3048),
      u('yd', 'yarda', 'yd', 0.9144),
      u('mi', 'milla', 'mi', 1609.344),
      u('nmi', 'milla náutica', 'nmi', 1852),
      u('ly', 'año luz', 'ly', 9.4607304725808e15),
    ],
  },
  {
    id: 'mass',
    name: 'Masa',
    units: [
      u('kg', 'kilogramo', 'kg', 1),
      u('g', 'gramo', 'g', 1e-3),
      u('mg', 'miligramo', 'mg', 1e-6),
      u('t', 'tonelada', 't', 1e3),
      u('lb', 'libra', 'lb', 0.45359237),
      u('oz', 'onza', 'oz', 0.028349523125),
      u('u', 'unidad de masa atómica', 'u', 1.6605390666e-27),
    ],
  },
  {
    id: 'temp',
    name: 'Temperatura',
    units: [
      u('K', 'kelvin', 'K', 1),
      u('C', 'grado Celsius', '°C', 1, 273.15),
      u('F', 'grado Fahrenheit', '°F', 5 / 9, 273.15 - (32 * 5) / 9),
      u('R', 'grado Rankine', '°R', 5 / 9),
    ],
  },
  {
    id: 'pressure',
    name: 'Presión',
    units: [
      u('Pa', 'pascal', 'Pa', 1),
      u('kPa', 'kilopascal', 'kPa', 1e3),
      u('MPa', 'megapascal', 'MPa', 1e6),
      u('bar', 'bar', 'bar', 1e5),
      u('mbar', 'milibar', 'mbar', 100),
      u('atm', 'atmósfera', 'atm', 101325),
      u('mmHg', 'milímetro de mercurio', 'mmHg', 133.322387415),
      u('torr', 'torr', 'Torr', 101325 / 760),
      u('psi', 'libra por pulgada²', 'psi', 6894.757293168361),
      u('kgfcm2', 'kilogramo-fuerza por cm²', 'kgf/cm²', 98066.5),
    ],
  },
  {
    id: 'energy',
    name: 'Energía',
    units: [
      u('J', 'joule', 'J', 1),
      u('kJ', 'kilojoule', 'kJ', 1e3),
      u('MJ', 'megajoule', 'MJ', 1e6),
      u('cal', 'caloría', 'cal', 4.184),
      u('kcal', 'kilocaloría', 'kcal', 4184),
      u('Wh', 'vatio-hora', 'Wh', 3600),
      u('kWh', 'kilovatio-hora', 'kWh', 3.6e6),
      u('eV', 'electronvoltio', 'eV', 1.602176634e-19),
      u('BTU', 'BTU', 'BTU', 1055.05585262),
      u('erg', 'ergio', 'erg', 1e-7),
    ],
  },
  {
    id: 'power',
    name: 'Potencia',
    units: [
      u('W', 'vatio', 'W', 1),
      u('kW', 'kilovatio', 'kW', 1e3),
      u('MW', 'megavatio', 'MW', 1e6),
      u('hp', 'caballo de fuerza (mecánico)', 'hp', 745.6998715822702),
      u('CV', 'caballo de vapor', 'CV', 735.49875),
      u('BTUh', 'BTU por hora', 'BTU/h', 0.29307107017222),
    ],
  },
  {
    id: 'force',
    name: 'Fuerza',
    units: [
      u('N', 'newton', 'N', 1),
      u('kN', 'kilonewton', 'kN', 1e3),
      u('kgf', 'kilogramo-fuerza', 'kgf', 9.80665),
      u('lbf', 'libra-fuerza', 'lbf', 4.4482216152605),
      u('dyn', 'dina', 'dyn', 1e-5),
    ],
  },
  {
    id: 'area',
    name: 'Área',
    units: [
      u('m2', 'metro cuadrado', 'm²', 1),
      u('cm2', 'centímetro cuadrado', 'cm²', 1e-4),
      u('mm2', 'milímetro cuadrado', 'mm²', 1e-6),
      u('km2', 'kilómetro cuadrado', 'km²', 1e6),
      u('ha', 'hectárea', 'ha', 1e4),
      u('in2', 'pulgada cuadrada', 'in²', 0.00064516),
      u('ft2', 'pie cuadrado', 'ft²', 0.09290304),
      u('acre', 'acre', 'acre', 4046.8564224),
    ],
  },
  {
    id: 'volume',
    name: 'Volumen',
    units: [
      u('m3', 'metro cúbico', 'm³', 1),
      u('L', 'litro', 'L', 1e-3),
      u('mL', 'mililitro', 'mL', 1e-6),
      u('cm3', 'centímetro cúbico', 'cm³', 1e-6),
      u('gal', 'galón (EE. UU.)', 'gal', 0.003785411784),
      u('ft3', 'pie cúbico', 'ft³', 0.028316846592),
      u('in3', 'pulgada cúbica', 'in³', 1.6387064e-5),
    ],
  },
  {
    id: 'speed',
    name: 'Velocidad',
    units: [
      u('ms', 'metro por segundo', 'm/s', 1),
      u('kmh', 'kilómetro por hora', 'km/h', 1 / 3.6),
      u('mph', 'milla por hora', 'mph', 0.44704),
      u('kn', 'nudo', 'kn', 1852 / 3600),
      u('fts', 'pie por segundo', 'ft/s', 0.3048),
    ],
  },
  {
    id: 'time',
    name: 'Tiempo',
    units: [
      u('s', 'segundo', 's', 1),
      u('ms', 'milisegundo', 'ms', 1e-3),
      u('min', 'minuto', 'min', 60),
      u('h', 'hora', 'h', 3600),
      u('d', 'día', 'd', 86400),
      u('wk', 'semana', 'sem', 604800),
      u('yr', 'año (365 d)', 'a', 31536000),
    ],
  },
  {
    id: 'angle',
    name: 'Ángulo',
    units: [
      u('rad', 'radián', 'rad', 1),
      u('deg', 'grado sexagesimal', '°', Math.PI / 180),
      u('grad', 'gradián', 'grad', Math.PI / 200),
      u('arcmin', 'minuto de arco', '′', Math.PI / 10800),
      u('arcsec', 'segundo de arco', '″', Math.PI / 648000),
      u('rev', 'vuelta', 'rev', 2 * Math.PI),
    ],
  },
]

export class UnitError extends Error {
  override name = 'UnitError'
}

function find(category: string, unit: string): UnitDef {
  const cat = UNIT_CATEGORIES.find((c) => c.id === category)
  if (!cat) throw new UnitError(`Categoría desconocida: ${category}`)
  const def = cat.units.find((x) => x.id === unit)
  if (!def) throw new UnitError(`Unidad desconocida: ${unit}`)
  return def
}

/** Convierte `value` de la unidad `from` a la unidad `to` dentro de una categoría. */
export function convertUnit(value: number, category: string, from: string, to: string): number {
  const a = find(category, from)
  const b = find(category, to)
  const si = value * a.factor + (a.offset ?? 0)
  if (category === 'temp' && si < -1e-9)
    throw new UnitError('Temperatura por debajo del cero absoluto')
  const r = (si - (b.offset ?? 0)) / b.factor
  // Limpia ruido de coma flotante (p. ej. 99.99999999999997 → 100).
  return Number(r.toPrecision(14))
}
