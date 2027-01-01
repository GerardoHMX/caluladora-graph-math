/** Factorización prima por división de prueba (suficiente hasta ~1e15). */
export function primeFactors(n: number): Array<[number, number]> {
  const out: Array<[number, number]> = []
  let m = n
  for (const p of [2, 3]) {
    let e = 0
    while (m % p === 0) {
      m /= p
      e++
    }
    if (e) out.push([p, e])
  }
  for (let p = 5; p * p <= m; p += 6) {
    for (const q of [p, p + 2]) {
      let e = 0
      while (m % q === 0) {
        m /= q
        e++
      }
      if (e) out.push([q, e])
    }
  }
  if (m > 1) out.push([m, 1])
  return out
}
