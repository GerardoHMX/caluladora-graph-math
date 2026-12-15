import { describe, expect, it } from 'vitest'
import { checkForUpdates, compareVersions } from '../src/main/updates'

const fake = (status: number, body: unknown) => async () => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => body,
})

describe('Comparar versiones', () => {
  it.each([
    ['0.2.0', '0.1.9', 1],
    ['v1.0.0', '0.9.9', 1],
    ['0.1.0', '0.1.0', 0],
    ['0.1', '0.1.0', 0],
    ['0.1.0', '0.1.1', -1],
    ['1.10.0', '1.9.0', 1],
  ])('%s vs %s → %d', (a, b, r) => expect(compareVersions(a, b)).toBe(r))
})

describe('Buscar actualizaciones', () => {
  it('hay una versión nueva con su .dmg universal', async () => {
    const r = await checkForUpdates(
      '0.1.0',
      fake(200, {
        tag_name: 'v0.2.0',
        html_url: 'https://github.com/x/y/releases/tag/v0.2.0',
        body: 'Novedades',
        assets: [
          {
            name: 'Calculadora-Grafica-0.2.0-universal-mac.zip',
            browser_download_url: 'https://a/zip',
          },
          {
            name: 'Calculadora-Grafica-0.2.0-universal.dmg',
            browser_download_url: 'https://a/dmg',
          },
        ],
      }),
    )
    expect(r).toMatchObject({
      status: 'available',
      latest: '0.2.0',
      downloadUrl: 'https://a/dmg',
      notes: 'Novedades',
    })
  })
  it('ya está al día', async () => {
    expect(await checkForUpdates('0.2.0', fake(200, { tag_name: 'v0.2.0' }))).toMatchObject({
      status: 'up-to-date',
    })
  })
  it('sin versiones publicadas (404)', async () => {
    expect(await checkForUpdates('0.1.0', fake(404, {}))).toMatchObject({ status: 'no-releases' })
  })
  it('sin conexión', async () => {
    const r = await checkForUpdates('0.1.0', async () => {
      throw new Error('offline')
    })
    expect(r).toMatchObject({ status: 'error' })
  })
  it('error del servidor', async () => {
    expect(await checkForUpdates('0.1.0', fake(500, {}))).toMatchObject({ status: 'error' })
  })
})

describe('Desinstalar: ruta segura', async () => {
  // uninstall.ts importa electron; solo se prueban las funciones puras con una carga aislada.
  const { isSafeBundle, appBundlePath } = await import('../src/main/uninstall')
  it('localiza el paquete .app desde el ejecutable', () => {
    expect(
      appBundlePath('/Applications/Calculadora Grafica.app/Contents/MacOS/Calculadora Grafica'),
    ).toBe('/Applications/Calculadora Grafica.app')
  })
  it.each([
    ['/Applications/Calculadora Grafica.app', true],
    ['/Users/x/Downloads/Calculadora Gráfica.app', true],
    ['/Applications', false],
    ['/', false],
    ['/Applications/Otra App.app', false],
    ['/Users/x/Calculadora Grafica', false],
  ])('%s → %s', (p, ok) => expect(isSafeBundle(p)).toBe(ok))
})
