/**
 * Buscar actualizaciones: consulta la última versión publicada en GitHub Releases.
 * No instala nada (las actualizaciones automáticas en macOS exigen firma Developer ID);
 * si hay una versión nueva, ofrece abrir la página de descarga.
 */

export const RELEASES_API =
  'https://api.github.com/repos/GerardoHMX/caluladora-graph-math/releases/latest'
export const RELEASES_PAGE = 'https://github.com/GerardoHMX/caluladora-graph-math/releases'
/** Página de presentación: descarga, instrucciones de instalación y novedades. */
export const WEBSITE = 'https://gerardohmx.github.io/caluladora-graph-math/'

/** Compara versiones «1.2.3» (con o sin «v»). Devuelve 1, 0 o −1. */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split(/[.+-]/)
      .slice(0, 3)
      .map((p) => (/^\d+$/.test(p) ? Number(p) : 0))
  const pa = parse(a)
  const pb = parse(b)
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d > 0 ? 1 : -1
  }
  return 0
}

export type UpdateResult =
  | {
      status: 'available'
      current: string
      latest: string
      notes: string
      url: string
      downloadUrl: string | null
    }
  | { status: 'up-to-date'; current: string; latest: string }
  | { status: 'no-releases'; current: string }
  | { status: 'error'; current: string; message: string }

interface ReleaseJson {
  tag_name?: string
  html_url?: string
  body?: string | null
  draft?: boolean
  prerelease?: boolean
  assets?: Array<{ name: string; browser_download_url: string }>
}

/** Consulta GitHub. `fetcher` se puede sustituir en las pruebas. */
export async function checkForUpdates(
  current: string,
  fetcher: (
    url: string,
    init: { headers: Record<string, string> },
  ) => Promise<{ status: number; ok: boolean; json(): Promise<unknown> }> = (u, i) => fetch(u, i),
): Promise<UpdateResult> {
  let res
  try {
    res = await fetcher(RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'calculadora-grafica-app' },
    })
  } catch {
    return {
      status: 'error',
      current,
      message: 'No hay conexión a internet o GitHub no respondió.',
    }
  }
  if (res.status === 404) return { status: 'no-releases', current }
  if (!res.ok)
    return { status: 'error', current, message: `GitHub respondió con el código ${res.status}.` }
  const data = (await res.json()) as ReleaseJson
  const latest = (data.tag_name ?? '').replace(/^v/i, '')
  if (!latest || data.draft) return { status: 'no-releases', current }
  if (compareVersions(latest, current) <= 0) return { status: 'up-to-date', current, latest }
  const dmg =
    data.assets?.find((a) => /universal\.dmg$/i.test(a.name)) ??
    data.assets?.find((a) => /\.dmg$/i.test(a.name))
  return {
    status: 'available',
    current,
    latest,
    notes: (data.body ?? '').trim().slice(0, 1200),
    url: data.html_url ?? RELEASES_PAGE,
    downloadUrl: dmg?.browser_download_url ?? null,
  }
}
