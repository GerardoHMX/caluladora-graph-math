import { describe, expect, it } from 'vitest'
import { engineInfo, ENGINE_VERSION } from '../src/engine/index'

describe('engine', () => {
  it('reports its version', () => {
    expect(engineInfo().version).toBe(ENGINE_VERSION)
  })

  it('uses a decimal point by default (D12)', () => {
    expect(engineInfo().decimalSeparator).toBe('.')
  })
})
