/**
 * Motor matemático. Sin dependencias de interfaz ni de Electron (ver D10 en PLAN.md).
 * Los módulos (parser, analysis, solver, linalg, stats, finance, units) se añaden en la Fase 1+.
 */
export const ENGINE_VERSION = '0.1.0'

export interface EngineInfo {
  version: string
  decimalSeparator: '.' | ','
}

export function engineInfo(): EngineInfo {
  // D12: punto decimal por defecto (preferencia del usuario).
  return { version: ENGINE_VERSION, decimalSeparator: '.' }
}
