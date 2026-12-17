import { expandConstants } from '../engine/tools/constants'

/** Ajusta el LaTeX del editor (MathLive) a LaTeX estándar para las ecuaciones de Word. */
export function normalizeLatex(latex: string): string {
  return expandConstants(latex)
    .replace(/\\differentialD/g, '\\mathrm{d}')
    .replace(/\\exponentialE/g, 'e')
    .replace(/\\imaginaryI/g, 'i')
    .replace(/\\placeholder(\[[^\]]*\])?\{[^}]*\}/g, '□')
    .replace(/\\mathrm\{Ans\}/g, '\\mathrm{Ans}')
}
