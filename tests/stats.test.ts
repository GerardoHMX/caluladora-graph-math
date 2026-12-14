import { describe, expect, it } from 'vitest'
import { stats } from '../src/engine'

const {
  oneVar,
  twoVar,
  frequencyTable,
  histogramBins,
  regression,
  normalCdf,
  normalInv,
  normalPdf,
  binomialPmf,
  binomialCdf,
  poissonPmf,
  poissonCdf,
  tCdf,
  tInv,
  chi2Cdf,
  chi2Inv,
  fCdf,
  fInv,
  lnGamma,
  tInterval,
  zInterval,
  propInterval,
  zTest,
  tTest,
  tTest2,
  propTest,
  chi2Gof,
  rollDice,
  flipCoins,
  normalSample,
} = stats

describe('Estadística descriptiva (spec §17)', () => {
  it('una variable, n par', () => {
    const s = oneVar([2, 4, 4, 4, 5, 5, 7, 9])
    expect(s.n).toBe(8)
    expect(s.mean).toBe(5)
    expect(s.sdPop).toBe(2)
    expect(s.sdSample).toBeCloseTo(2.138089935299395, 14)
    expect([s.min, s.q1, s.median, s.q3, s.max]).toEqual([2, 4, 4.5, 6, 9])
    expect(s.modes).toEqual([4])
  })
  it('n impar: Q1 y Q3 sin la mediana', () => {
    const s = oneVar([1, 2, 3, 4, 5, 6, 7])
    expect([s.q1, s.median, s.q3]).toEqual([2, 4, 6])
    expect(s.modes).toEqual([])
  })
  it('con frecuencias', () => {
    expect(oneVar([1, 2, 3], [2, 3, 5]).mean).toBeCloseTo(2.3, 14)
  })
  it('tabla de frecuencias', () => {
    expect(frequencyTable([3, 1, 3, 2, 3]).map((r) => [r.value, r.abs, r.cumAbs])).toEqual([
      [1, 1, 1],
      [2, 1, 2],
      [3, 3, 5],
    ])
  })
  it('histograma con ancho dado', () => {
    expect(histogramBins([1, 2, 2, 3, 7, 9], 2, 0).map((b) => b.count)).toEqual([1, 3, 0, 1, 1])
  })
  it('dos variables: covarianza y correlación', () => {
    const t = twoVar([1, 2, 3, 4, 5], [2, 4, 6, 8, 10])
    expect(t.r).toBeCloseTo(1, 14)
    expect(t.covPop).toBe(4)
    expect(t.covSample).toBe(5)
  })
})

describe('Regresiones', () => {
  const xs = [1, 2, 3, 4, 5]
  it('lineal', () => {
    const r = regression('linear', xs, [2.2, 4.1, 6.2, 7.9, 10.1])
    expect(r.coef[0]).toBeCloseTo(0.22, 12)
    expect(r.coef[1]).toBeCloseTo(1.96, 12)
    expect(r.r).toBeGreaterThan(0.999)
    expect(r.text).toBe('y = 0.22 + 1.96x')
  })
  it('polinómica exacta x² − 2x + 1', () => {
    const r = regression(
      'poly',
      xs,
      xs.map((x) => x * x - 2 * x + 1),
      2,
    )
    r.coef.forEach((c, i) => expect(c).toBeCloseTo([1, -2, 1][i]!, 10))
    expect(r.r2).toBeCloseTo(1, 12)
  })
  it('exponencial 3·e^(0.5x)', () => {
    const r = regression(
      'exp',
      xs,
      xs.map((x) => 3 * Math.exp(0.5 * x)),
    )
    expect(r.coef[0]).toBeCloseTo(3, 10)
    expect(r.coef[1]).toBeCloseTo(0.5, 10)
  })
  it('logarítmica 1 + 2·ln x', () => {
    const r = regression(
      'log',
      xs,
      xs.map((x) => 1 + 2 * Math.log(x)),
    )
    expect(r.coef[0]).toBeCloseTo(1, 10)
    expect(r.coef[1]).toBeCloseTo(2, 10)
  })
  it('potencial 2·x^1.5', () => {
    const r = regression(
      'power',
      xs,
      xs.map((x) => 2 * x ** 1.5),
    )
    expect(r.coef[1]).toBeCloseTo(1.5, 10)
  })
  it('exponencial con y ≤ 0 da error', () => {
    expect(() => regression('exp', [1, 2], [1, -1])).toThrow(/positivos/)
  })
})

describe('Distribuciones (spec §18) — valores de tablas', () => {
  it('ln Γ', () => expect(lnGamma(5)).toBeCloseTo(Math.log(24), 13))
  it('normal', () => {
    expect(normalCdf(1.96)).toBeCloseTo(0.9750021048517795, 12)
    expect(normalCdf(-1.96)).toBeCloseTo(0.0249978951482205, 12)
    expect(normalInv(0.975)).toBeCloseTo(1.959963984540054, 9)
    expect(normalPdf(0)).toBeCloseTo(0.3989422804014327, 14)
    expect(normalCdf(110, 100, 15)).toBeCloseTo(0.7475074624530771, 12)
    expect(normalCdf(-8)).toBeCloseTo(6.22096057427178e-16, 25)
  })
  it('binomial', () => {
    expect(binomialPmf(3, 10, 0.5)).toBeCloseTo(0.1171875, 14)
    expect(binomialCdf(3, 10, 0.5)).toBeCloseTo(0.171875, 13)
  })
  it('Poisson', () => {
    expect(poissonPmf(2, 4)).toBeCloseTo(0.14652511110987343, 14)
    expect(poissonCdf(2, 4)).toBeCloseTo(0.23810330555354436, 13)
  })
  it('t de Student', () => {
    expect(tInv(0.975, 10)).toBeCloseTo(2.228138851986274, 8)
    expect(tCdf(2.228138851986274, 10)).toBeCloseTo(0.975, 10)
  })
  it('χ²', () => {
    expect(chi2Inv(0.95, 1)).toBeCloseTo(3.841458820694124, 8)
    expect(chi2Inv(0.95, 5)).toBeCloseTo(11.070497693516351, 8)
    expect(chi2Cdf(11.070497693516351, 5)).toBeCloseTo(0.95, 10)
  })
  it('F', () => {
    expect(fInv(0.95, 5, 10)).toBeCloseTo(3.325834530413011, 7)
    expect(fCdf(3.325834530413011, 5, 10)).toBeCloseTo(0.95, 10)
  })
})

describe('Inferencia', () => {
  it('intervalo t', () => {
    const r = tInterval(10, 2, 16, 0.95)
    expect(r.critical).toBeCloseTo(2.131449545559323, 8)
    expect(r.lower).toBeCloseTo(10 - 1.0657247727796615, 8)
  })
  it('intervalo z y proporción', () => {
    expect(zInterval(50, 10, 25, 0.95).margin).toBeCloseTo(3.919927969080108, 8)
    expect(propInterval(60, 100).center).toBe(0.6)
  })
  it('contraste z bilateral', () => {
    const r = zTest(105, 100, 15, 36)
    expect(r.statistic).toBeCloseTo(2, 12)
    expect(r.pValue).toBeCloseTo(0.04550026389635842, 10)
    expect(r.reject).toBe(true)
  })
  it('contraste t unilateral', () => {
    const r = tTest(10.5, 10, 1, 25, 'right')
    expect(r.statistic).toBeCloseTo(2.5, 12)
    expect(r.pValue).toBeCloseTo(0.009827, 5)
  })
  it('t de dos muestras', () => {
    const r = tTest2(20, 4, 30, 18, 5, 35)
    expect(r.df).toBeGreaterThan(60)
    expect(r.reject).toBe(false)
  })
  it('proporción', () => expect(propTest(60, 100, 0.5).statistic).toBeCloseTo(2, 12))
  it('bondad de ajuste χ²', () => {
    const r = chi2Gof([50, 30, 20], [40, 40, 20])
    expect(r.statistic).toBeCloseTo(5, 12)
    expect(r.pValue).toBeCloseTo(Math.exp(-2.5), 10)
  })
})

describe('Simulaciones', () => {
  it('reproducibles con semilla', () => {
    expect(rollDice(10, 2, 6, 42)).toEqual(rollDice(10, 2, 6, 42))
  })
  it('dados en rango', () => {
    expect(rollDice(1000, 2, 6, 1).every((v) => v >= 2 && v <= 12)).toBe(true)
  })
  it('moneda equilibrada (ley de los grandes números)', () => {
    const m = flipCoins(20000, 7).reduce((a, b) => a + b, 0) / 20000
    expect(Math.abs(m - 0.5)).toBeLessThan(0.02)
  })
  it('normal: media y desviación', () => {
    const s = oneVar(normalSample(20000, 100, 15, 3))
    expect(Math.abs(s.mean - 100)).toBeLessThan(0.5)
    expect(Math.abs(s.sdSample - 15)).toBeLessThan(0.5)
  })
})
