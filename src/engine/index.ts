/**
 * Motor matemático. Sin dependencias de interfaz ni de Electron (ver D10 en PLAN.md).
 */
export const ENGINE_VERSION = '0.2.0'

export interface EngineInfo {
  version: string
  decimalSeparator: '.' | ','
}

export function engineInfo(): EngineInfo {
  // D12: el motor usa siempre punto; la coma del modo calculadora se traduce en la interfaz.
  return { version: ENGINE_VERSION, decimalSeparator: '.' }
}

export { latexToMath, LatexError } from './parser/latex'
export { Calculator, CalcError, spanishError, primeFactors } from './core/calculator'
export type { AngleMode, CalcResult } from './core/calculator'
export type { Exact } from './core/exact'
export { fromCommaLatex, toCommaLatex, toCommaText } from './core/decimal-comma'
export {
  exactNumber,
  formatNumber,
  getDecimals,
  setDecimals,
  formatValue,
  numberToPlain,
  toFractionApprox,
  FactorResult,
  type Formatted,
} from './core/format'
export {
  findRoots,
  findExtrema,
  findIntersections,
  yIntercept,
  tangentAt,
  valueTable,
  sampleForPlot,
  limitAt,
  absoluteExtrema,
  sampleParametric,
  type LimitResult,
  type Point,
  type Extremum,
  type TangentInfo,
  type TableRow,
} from './analysis/functions'
export { derivative, integrate, NumericError, clean, type RealFn } from './analysis/numeric'
export { prettyExpr } from './core/pretty'
export { polynomialRoots, distinctRealRoots, evalPoly, type Cx } from './algebra/polynomial'
export {
  rref,
  solveLinearSystem,
  Q,
  type RrefResult,
  type RrefStep,
  type LinearSolution,
} from './algebra/linear'
export {
  solveEquation,
  solveFormula,
  solveInequality,
  splitRelation,
  formatIntervals,
  type EquationResult,
  type InequalityResult,
  type Interval,
} from './algebra/equations'
export * as basen from './algebra/basen'
export {
  analyzeConic,
  conicCoefficients,
  CONIC_NAMES,
  type ConicResult,
  type ConicType,
} from './algebra/conics'
export {
  arithmetic,
  geometric,
  explicitSequence,
  recursiveSequence,
  type SequenceTerm,
} from './algebra/sequences'
export * as stats from './stats'
export * as finance from './tools/finance'
export {
  CONSTANTS,
  MATH_CONSTANTS,
  constByName,
  constCommand,
  expandConstants,
  type PhysConstant,
} from './tools/constants'
export {
  UNIT_CATEGORIES,
  convertUnit,
  UnitError,
  type UnitCategory,
  type UnitDef,
} from './tools/units'
export {
  Sheet,
  addr,
  parseAddr,
  indexToCol,
  colToIndex,
  displayValue,
  isError,
  shiftFormula,
  toExcelSyntax,
  type Computed,
} from './tools/sheet'
export * as space3d from './geometry/space3d'
export {
  Construction,
  sanitizeConstruction,
  lineRelation,
  polygonArea,
  lineEquation,
  dist,
  type GeoDef,
  type GeoValue,
  type GeoObject,
  type P2,
} from './geometry/plane'
export {
  symDerivative,
  symSimplify,
  symExpand,
  symSolveFor,
  symIntegral,
  type SymResult,
} from './core/symbolic'
