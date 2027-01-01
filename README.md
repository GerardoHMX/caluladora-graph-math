<p align="center">
  <img src="build/icon.png" alt="Ícono de Calculadora Gráfica" width="120" />
</p>

<h1 align="center">Calculadora Gráfica</h1>

<p align="center">
  Calculadora científica y graficadora para macOS, en español, con un teclado como el de una CASIO
  y pensada para entregar el trabajo en <b>Word</b>, <b>Excel</b> o <b>PDF</b>.
</p>

<p align="center">
  <a href="https://gerardohmx.github.io/caluladora-graph-math/"><b>Página del proyecto y descarga</b></a> ·
  <a href="https://github.com/GerardoHMX/caluladora-graph-math/releases/latest">Última versión</a> ·
  <a href="docs/MANUAL.md">Manual de usuario</a>
</p>

![Gráficas: dos funciones con su intersección, deslizadores y el teclado](site/img/graph-light.jpg)

## De qué trata

Las calculadoras graficadoras de mano son caras y sus resultados no se pueden pasar a un reporte
sin volver a escribirlos. Esta app reúne en la Mac lo que hace una calculadora científica y
graficadora (cálculo, gráficas, álgebra, estadística y geometría) y añade un **cuaderno de
trabajo**: cada cálculo, gráfica o tabla se puede agregar al cuaderno y exportarlo como documento
listo para entregar.

- **Gratuita y de código abierto** (licencia MIT).
- **En español**, con la notación habitual en México (`sen` en lugar de `sin`).
- **Sin conexión**: todo se calcula en la Mac; solo usa internet para avisar de versiones nuevas.

## Qué incluye

| Sección              | Qué hace                                                                                                                                                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cálculo**          | Escritura natural de fórmulas, resultados exactos con π, raíces, fracciones y letras (S⇔D los pasa a decimal), variables, Ans, matrices, vectores, complejos, probabilidad, integrales y derivadas. |
| **Modo calculadora** | Ventana compacta (⇧⌘K) con pantalla alta y teclado, historial lateral opcional y opción de **mantener encima** de Word o Excel.                                                                     |
| **Gráficas**         | Funciones, paramétricas y polares, deslizadores, raíces, extremos, intersecciones, derivadas, áreas bajo la curva y límites.                                                                        |
| **Álgebra**          | Ecuaciones de cualquier grado, sistemas **con pasos**, inecuaciones, solver de fórmulas, matrices, sucesiones, cónicas, cálculo simbólico y bases numéricas.                                        |
| **Estadística**      | Descriptiva, regresiones, gráficos, distribuciones, intervalos de confianza, contrastes, simulación e importación de CSV/Excel.                                                                     |
| **Geometría**        | Superficies y curvas en 3D, y construcciones interactivas en el plano.                                                                                                                              |
| **Hoja de cálculo**  | Celdas con fórmulas que se exportan a Excel como fórmulas reales.                                                                                                                                   |
| **Herramientas**     | Constantes matemáticas, físicas y químicas, finanzas y conversión de unidades.                                                                                                                      |
| **Cuaderno**         | Reúne cálculos, gráficas, tablas y notas; se guarda como `.calcnb` y se exporta a **Word** (ecuaciones editables), **Excel** (fórmulas reales) y **PDF**.                                           |

**Para aprender**: cada sección tiene un botón **?** con pasos, ejemplos y un recorrido; **En la vida
real** resuelve 21 casos de distintas profesiones, y el teclado **Primaria** la convierte en una
calculadora simple. Hay una guía con imágenes en la
[página del proyecto](https://gerardohmx.github.io/caluladora-graph-math/aprende.html).

También tiene tema claro, oscuro o automático, tres tamaños de teclado, barra lateral contraíble,
aviso de actualizaciones y desinstalación desde la propia app.

<p align="center">
  <img src="site/img/notebook-light.jpg" alt="Cuaderno de trabajo listo para exportar a Word, Excel o PDF" width="66%" />
  <img src="site/img/compact-light.jpg" alt="Modo calculadora con pantalla alta, teclado e historial" width="30%" />
</p>

![Álgebra: sistema de ecuaciones resuelto con pasos](site/img/algebra-light.jpg)

## Instalación

1. Descarga el `.dmg` desde la [página del proyecto](https://gerardohmx.github.io/caluladora-graph-math/#instalar)
   o desde [Releases](https://github.com/GerardoHMX/caluladora-graph-math/releases/latest).
2. Ábrelo y arrastra **Calculadora Grafica** a **Aplicaciones**.
3. La primera vez macOS avisa que no pudo verificarla: pulsa **Aceptar**.
4. Ve a **Ajustes del Sistema → Privacidad y seguridad** y pulsa **Abrir igualmente**.

Funciona en Mac con chip Apple o Intel, con macOS 13 Ventura o posterior.

## Alcances

- Cubre el temario de matemáticas de bachillerato y de los primeros semestres de universidad:
  aritmética, álgebra, trigonometría, cálculo diferencial e integral, estadística y geometría.
- Pensada para **entregar trabajos**: el cuaderno exporta reportes con formato, y las ecuaciones y
  fórmulas siguen siendo editables en Word y Excel.
- Una sola app para macOS; no necesita cuenta, suscripción ni conexión.

## Limitaciones

- **Solo macOS** (13 Ventura o posterior). No hay versión para Windows, iPhone ni web.
- **No está firmada ni notarizada por Apple** (cuesta 99 USD al año): por eso la primera vez hay que
  autorizarla en Privacidad y seguridad.
- **Actualización manual**: la app avisa cuando hay una versión nueva, pero hay que descargarla y
  reemplazarla a mano.
- La búsqueda numérica de raíces puede no encontrar todas las soluciones fuera del intervalo
  elegido.
- La integración simbólica cubre los casos habituales (por partes y cambio de variable); las
  integrales sin primitiva elemental, como ∫e^(x²) dx, no se pueden expresar y la app lo avisa.
- En 3D, donde dos superficies se cruzan puede verse algún defecto de dibujo.
- No es un sistema de álgebra computacional completo (como Mathematica o Maple) ni sustituye a una
  calculadora en exámenes donde solo se permiten modelos autorizados.
- El instalador pesa unos 220 MB porque incluye el motor de Electron.

## Librerías y herramientas gratuitas

Todo el proyecto se construye con software libre y servicios gratuitos.

**Dentro de la app**

| Librería                                      | Para qué se usa                                           | Licencia   |
| --------------------------------------------- | --------------------------------------------------------- | ---------- |
| [Electron](https://www.electronjs.org/)       | App de escritorio para macOS (ventanas, menús, PDF)       | MIT        |
| [math.js](https://mathjs.org/)                | Motor de cálculo: números, fracciones, matrices, unidades | Apache-2.0 |
| [MathLive](https://cortexjs.io/mathlive/)     | Editor de fórmulas con escritura natural                  | MIT        |
| [KaTeX](https://katex.org/)                   | Mostrar fórmulas y resultados                             | MIT        |
| [docx](https://docx.js.org/)                  | Exportar a Word con ecuaciones editables                  | MIT        |
| [ExcelJS](https://github.com/exceljs/exceljs) | Exportar a Excel con fórmulas reales                      | MIT        |

**Para desarrollar y publicar**

| Herramienta                                                             | Para qué se usa                              | Licencia / costo |
| ----------------------------------------------------------------------- | -------------------------------------------- | ---------------- |
| [TypeScript](https://www.typescriptlang.org/)                           | Lenguaje del proyecto                        | Apache-2.0       |
| [Vite](https://vite.dev/) y [electron-vite](https://electron-vite.org/) | Compilación                                  | MIT              |
| [electron-builder](https://www.electron.build/)                         | Generar el `.dmg` y el `.zip`                | MIT              |
| [Vitest](https://vitest.dev/)                                           | Pruebas automáticas                          | MIT              |
| [ESLint](https://eslint.org/) y [Prettier](https://prettier.io/)        | Revisión y formato del código                | MIT              |
| [JSZip](https://stuk.github.io/jszip/)                                  | Revisar los `.docx` y `.xlsx` en las pruebas | MIT              |
| [GitHub](https://github.com/) Releases, Actions y Pages                 | Descargas, publicación y página del proyecto | Gratis           |

Las licencias completas de las dependencias se recopilan en `THIRD_PARTY_NOTICES.txt` al empaquetar
la app.

## Desarrollo

Requiere Node 24 (`nvm use`).

```bash
npm install
npm run dev        # abrir la app en modo desarrollo
npm test           # pruebas automáticas
npm run dist       # generar release/mac-arm64/Calculadora Grafica.app (para probar en esta Mac)
npm run dist:share # generar .dmg y .zip universales (chip Apple e Intel) para compartir
npm run icon       # regenerar el ícono desde build/icon.svg
```

- `src/`: código de la app (proceso principal, interfaz, motor de cálculo y exportación).
- `tests/`: pruebas automáticas.
- `site/`: página del proyecto, publicada en GitHub Pages.
- [`PLAN.md`](PLAN.md): plan, decisiones y bitácora del proyecto.

## Licencia

[MIT](LICENSE).
