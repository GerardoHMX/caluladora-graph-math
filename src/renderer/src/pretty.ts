import { exactNumber, formatNumber } from '@engine/index'

/** Número para mostrar en texto (signo menos tipográfico). */
export function fmt(n: number, digits = 10): string {
  return formatNumber(n, digits).text.replace(/^-/, '−').replace('^-', '^−')
}

/** Igual, pero sin el redondeo de Ajustes: datos escritos por la persona y campos. */
export function fmtExact(n: number, digits = 10): string {
  return exactNumber(n, digits).text.replace(/^-/, '−').replace('^-', '^−')
}

export function fmtPoint(x: number, y: number): string {
  return `(${fmt(x)}, ${fmt(y)})`
}

/** y = m·x + b en texto legible. */
export function fmtLine(m: number, b: number): string {
  const slope = m === 0 ? '' : m === 1 ? 'x' : m === -1 ? '−x' : `${fmt(m)}x`
  if (!slope) return `y = ${fmt(b)}`
  if (b === 0) return `y = ${slope}`
  return `y = ${slope} ${b < 0 ? '−' : '+'} ${fmt(Math.abs(b))}`
}

export { prettyExpr } from '@engine/index'
