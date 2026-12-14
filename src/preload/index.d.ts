import type { CalcApi } from './index'

declare global {
  interface Window {
    calc: CalcApi
  }
}
