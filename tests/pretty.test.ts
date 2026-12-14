import { describe, expect, it } from 'vitest'
import { Calculator, prettyExpr } from '../src/engine'

const c = new Calculator()
const p = (latex: string) => prettyExpr(c.translate(latex))

describe('prettyExpr', () => {
  it.each([
    ['x^{2}-4', 'x² − 4'],
    ['\\frac{1}{3}+\\frac{1}{6}', '1/3 + 1/6'],
    ['2\\times\\operatorname{sen}\\left(30\\right)+\\sqrt{16}', '2sen(30) + √(16)'],
    ['\\int_{0}^{3}x^{2}\\,\\mathrm{d}x', '∫[0, 3] x² dx'],
    ['\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(x^{3}\\right)\\Bigr|_{x=2}', 'd/dx(x³) en x=2'],
    ['\\sum_{i=1}^{10}i^{2}', 'Σ[i=1..10] i²'],
    ['\\sqrt[3]{27}', '³√(27)'],
    ['2\\pi x', '2π·x'],
    ['\\frac{1}{2}mv^{2}', '1/2·m·v²'],
    ['10x+0.5y', '10x + 0.5y'],
    ['x+-1', 'x − 1'],
    ['\\ln\\left(x\\right)+\\log\\left(x\\right)', 'ln(x) + log(x)'],
  ])('%s → %s', (latex, expected) => expect(p(latex)).toBe(expected))
})
