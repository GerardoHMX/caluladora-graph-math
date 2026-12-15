/** Diálogos de «Buscar actualizaciones» (manual desde el menú o automático al abrir). */
import { app, dialog, shell, type BrowserWindow } from 'electron'
import { checkForUpdates, RELEASES_PAGE, type UpdateResult } from './updates'

/**
 * Consulta GitHub y muestra el resultado. En modo automático (interactive = false) solo
 * avisa si hay una versión nueva.
 */
export async function reportUpdates(
  win: BrowserWindow | null,
  interactive: boolean,
): Promise<UpdateResult> {
  const r = await checkForUpdates(app.getVersion())
  const show = (opts: Electron.MessageBoxOptions) =>
    win ? dialog.showMessageBox(win, opts) : dialog.showMessageBox(opts)
  if (r.status === 'available') {
    const { response } = await show({
      type: 'info',
      buttons: ['Descargar', 'Ver novedades', 'Más tarde'],
      defaultId: 0,
      cancelId: 2,
      message: `Hay una versión nueva: ${r.latest}`,
      detail:
        `Tienes la versión ${r.current}.\n\n` +
        (r.notes ? `Novedades:\n${r.notes}\n\n` : '') +
        'Descarga el archivo .dmg, ábrelo y arrastra la app a Aplicaciones para reemplazar la anterior. ' +
        'Tus cuadernos no se modifican.',
    })
    if (response === 0) void shell.openExternal(r.downloadUrl ?? r.url)
    if (response === 1) void shell.openExternal(r.url)
    return r
  }
  if (!interactive) return r
  if (r.status === 'up-to-date') {
    await show({
      type: 'info',
      message: 'Tienes la versión más reciente.',
      detail: `Versión ${r.current}.`,
    })
  } else if (r.status === 'no-releases') {
    await show({
      type: 'info',
      message: 'Todavía no hay versiones publicadas.',
      detail: `Tienes la versión ${r.current}. Las nuevas versiones aparecerán en:\n${RELEASES_PAGE}`,
    })
  } else {
    await show({
      type: 'warning',
      message: 'No se pudo buscar actualizaciones.',
      detail: r.message,
    })
  }
  return r
}
