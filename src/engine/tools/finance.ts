/**
 * Matemáticas financieras (spec §21): interés simple y compuesto, valor del dinero en el
 * tiempo (TVM), préstamos y amortización, anualidades, VPN y TIR, conversión de tasas.
 *
 * Convención de signos del TVM (como en las calculadoras financieras): el dinero que se recibe
 * es positivo y el que se paga negativo. Ej.: préstamo de 100 000 → VP = 100 000, PAGO < 0.
 */

export class FinanceError extends Error {
  override name = 'FinanceError'
}

/** Interés simple: I = P·r·t, F = P·(1 + r·t). r anual en tanto por uno, t en años. */
export function simpleInterest(
  P: number,
  r: number,
  t: number,
): { interest: number; future: number } {
  const interest = P * r * t
  return { interest, future: P + interest }
}

/**
 * Interés compuesto: F = P·(1 + r/m)^(m·t). m = capitalizaciones por año; m = Infinity →
 * continuo (F = P·e^(r·t)).
 */
export function compoundInterest(
  P: number,
  r: number,
  t: number,
  m: number,
): { future: number; interest: number } {
  if (!(m > 0)) throw new FinanceError('Las capitalizaciones por año deben ser positivas')
  const future = m === Infinity ? P * Math.exp(r * t) : P * (1 + r / m) ** (m * t)
  return { future, interest: future - P }
}

/** Tasa efectiva anual a partir de una nominal capitalizable m veces al año. */
export function effectiveRate(nominal: number, m: number): number {
  return m === Infinity ? Math.exp(nominal) - 1 : (1 + nominal / m) ** m - 1
}

/** Tasa nominal (capitalizable m veces) equivalente a una efectiva anual. */
export function nominalRate(effective: number, m: number): number {
  return m * ((1 + effective) ** (1 / m) - 1)
}

// ---------------------------------------------------------------- TVM

export interface TvmInput {
  /** Número de periodos. */
  n?: number
  /** Tasa por periodo (tanto por uno). */
  i?: number
  pv?: number
  pmt?: number
  fv?: number
  /** Pagos al final (0, vencida) o al inicio (1, anticipada) del periodo. */
  due?: 0 | 1
}

export type TvmUnknown = 'n' | 'i' | 'pv' | 'pmt' | 'fv'

/** Ecuación TVM: VP·(1+i)^n + PAGO·(1 + i·due)·((1+i)^n − 1)/i + VF = 0 */
function tvmEquation(
  n: number,
  i: number,
  pv: number,
  pmt: number,
  fv: number,
  due: number,
): number {
  if (Math.abs(i) < 1e-12) return pv + pmt * n + fv
  const g = (1 + i) ** n
  return pv * g + pmt * (1 + i * due) * ((g - 1) / i) + fv
}

/** Resuelve la incógnita del TVM a partir de las otras cuatro. */
export function solveTvm(unknown: TvmUnknown, input: TvmInput): number {
  const due = input.due ?? 0
  const need = (k: keyof TvmInput) => {
    const v = input[k]
    if (v === undefined || !Number.isFinite(v))
      throw new FinanceError(`Falta el valor de ${k.toUpperCase()}`)
    return v as number
  }
  switch (unknown) {
    case 'fv': {
      const n = need('n')
      const i = need('i')
      return (
        -(input.pv ?? 0) * (Math.abs(i) < 1e-12 ? 1 : (1 + i) ** n) -
        tvmEquation(n, i, 0, input.pmt ?? 0, 0, due)
      )
    }
    case 'pv': {
      const n = need('n')
      const i = need('i')
      const g = Math.abs(i) < 1e-12 ? 1 : (1 + i) ** n
      return -tvmEquation(n, i, 0, input.pmt ?? 0, input.fv ?? 0, due) / g
    }
    case 'pmt': {
      const n = need('n')
      const i = need('i')
      const pv = input.pv ?? 0
      const fv = input.fv ?? 0
      if (n <= 0) throw new FinanceError('N debe ser positivo')
      if (Math.abs(i) < 1e-12) return -(pv + fv) / n
      const g = (1 + i) ** n
      return -(pv * g + fv) / ((1 + i * due) * ((g - 1) / i))
    }
    case 'n': {
      const i = need('i')
      const pv = input.pv ?? 0
      const pmt = input.pmt ?? 0
      const fv = input.fv ?? 0
      if (Math.abs(i) < 1e-12) {
        if (pmt === 0) throw new FinanceError('Con tasa 0 se necesita un pago distinto de 0')
        return -(pv + fv) / pmt
      }
      const a = pmt * (1 + i * due)
      const num = a - fv * i
      const den = a + pv * i
      if (num / den <= 0)
        throw new FinanceError('No hay solución para N con estos datos (revisa los signos)')
      return Math.log(num / den) / Math.log(1 + i)
    }
    case 'i': {
      const n = need('n')
      const pv = input.pv ?? 0
      const pmt = input.pmt ?? 0
      const fv = input.fv ?? 0
      const f = (i: number) => tvmEquation(n, i, pv, pmt, fv, due)
      return findRate(f)
    }
  }
}

/** Busca la tasa i > −1 que anula f (bisección sobre una malla + refinamiento). */
function findRate(f: (i: number) => number): number {
  const grid = [
    -0.99, -0.5, -0.2, -0.05, 0, 1e-6, 0.001, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10,
  ]
  let prev = grid[0]!
  let fp = f(prev)
  for (const x of grid.slice(1)) {
    const fx = f(x)
    if (Number.isFinite(fp) && Number.isFinite(fx) && fp * fx <= 0) {
      let lo = prev
      let hi = x
      let flo = fp
      for (let k = 0; k < 200; k++) {
        const mid = (lo + hi) / 2
        const fm = f(mid)
        if (flo * fm <= 0) hi = mid
        else {
          lo = mid
          flo = fm
        }
        if (hi - lo < 1e-15) break
      }
      return (lo + hi) / 2
    }
    prev = x
    fp = fx
  }
  throw new FinanceError(
    'No se encontró una tasa: revisa los signos (lo que pagas negativo, lo que recibes positivo)',
  )
}

// ---------------------------------------------------------------- amortización

export interface AmortizationRow {
  period: number
  payment: number
  interest: number
  principal: number
  balance: number
}

export interface Amortization {
  method: 'frances' | 'aleman'
  rows: AmortizationRow[]
  totalPaid: number
  totalInterest: number
  /** Cuota fija (francés) o primera cuota (alemán). */
  firstPayment: number
}

/**
 * Tabla de amortización de un préstamo P a n periodos con tasa i por periodo.
 * Francés: cuota fija. Alemán: amortización de capital constante.
 */
export function amortization(
  P: number,
  i: number,
  n: number,
  method: 'frances' | 'aleman' = 'frances',
): Amortization {
  if (!(P > 0)) throw new FinanceError('El monto del préstamo debe ser positivo')
  if (!Number.isInteger(n) || n < 1 || n > 1200)
    throw new FinanceError('El número de pagos debe ser un entero entre 1 y 1200')
  if (!(i >= 0)) throw new FinanceError('La tasa no puede ser negativa')
  const rows: AmortizationRow[] = []
  let balance = P
  const fixed = i === 0 ? P / n : (P * i) / (1 - (1 + i) ** -n)
  for (let k = 1; k <= n; k++) {
    const interest = balance * i
    let principal = method === 'frances' ? fixed - interest : P / n
    if (k === n) principal = balance // último pago: cierra el saldo exacto
    const payment = principal + interest
    balance = Math.max(0, balance - principal)
    rows.push({
      period: k,
      payment,
      interest,
      principal,
      balance: Math.abs(balance) < 1e-8 ? 0 : balance,
    })
  }
  const totalPaid = rows.reduce((a, r) => a + r.payment, 0)
  return { method, rows, totalPaid, totalInterest: totalPaid - P, firstPayment: rows[0]!.payment }
}

// ---------------------------------------------------------------- flujos de caja

/** Valor presente neto: Σ CFₖ/(1+r)^k, con CF₀ en t = 0. */
export function npv(rate: number, flows: number[]): number {
  if (!flows.length) throw new FinanceError('Escribe al menos un flujo de caja')
  return flows.reduce((acc, cf, k) => acc + cf / (1 + rate) ** k, 0)
}

/** Tasa interna de retorno: r con VPN = 0. */
export function irr(flows: number[]): number {
  if (flows.length < 2) throw new FinanceError('Se necesitan al menos dos flujos')
  if (!flows.some((f) => f < 0) || !flows.some((f) => f > 0)) {
    throw new FinanceError('Debe haber flujos negativos (inversión) y positivos (ingresos)')
  }
  return findRate((r) => npv(r, flows))
}

/** Periodo de recuperación (payback) simple, interpolado dentro del periodo. */
export function payback(flows: number[]): number | null {
  let acc = 0
  for (let k = 0; k < flows.length; k++) {
    const prev = acc
    acc += flows[k]!
    if (k > 0 && prev < 0 && acc >= 0) return k - 1 + -prev / flows[k]!
  }
  return null
}
