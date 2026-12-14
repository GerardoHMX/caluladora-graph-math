import { engineInfo } from '@engine/index'

const info = engineInfo()
const app = document.querySelector<HTMLDivElement>('#app')

if (app) {
  app.innerHTML = `
    <div class="titlebar"></div>
    <main>
      <section class="card">
        <h1>Calculadora Gráfica</h1>
        <p>Fase 0 lista: la aplicación arranca correctamente.</p>
        <p>Motor v${info.version} · separador decimal «${info.decimalSeparator}»</p>
        <p>Electron ${window.calc.versions.electron} · Chromium ${window.calc.versions.chrome}</p>
      </section>
    </main>
  `
}
