# Plan de desarrollo — Calculadora científica y graficadora para macOS

> **Para retomar después de una pausa:** lee la sección [Estado actual](#estado-actual), luego busca la primera tarea sin marcar `[ ]` en la fase en curso. Registra lo que hagas en la [Bitácora](#bitácora).

- Especificación funcional completa: [`calculadora_grafica.md`](calculadora_grafica.md)
- Fecha de inicio del plan: 2026-12-14
- Repositorio: https://github.com/GerardoHMX/caluladora-graph-math (público, licencia MIT, rama `main`)

---

## Estado actual

| Campo                   | Valor                                                                          |
| ----------------------- | ------------------------------------------------------------------------------ |
| Fase en curso           | Fase 7 terminada: 0.4.1 publicada; 7.34 sin publicar                           |
| Última tarea completada | Fase 7 (7.1–7.34): resultados con símbolos y S⇔D al final                      |
| Siguiente tarea         | Observaciones de quienes la usen; comprobar con estudiantes                    |
| Bloqueos                | Ninguno. Pendiente de decisión: licencia de `buffers` (ver Notas de licencias) |

---

## 1. Decisiones tomadas

| #   | Decisión                                                                                                                                | Motivo                                                                                                                                                                       |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Electron + TypeScript** (no SwiftUI, no Tauri)                                                                                        | Ecosistema de librerías matemáticas maduro; Electron tiene `printToPDF` e impresión fiables. Tauri es menos fiable imprimiendo en macOS.                                     |
| D2  | **Concepto de "cuaderno de trabajo"**                                                                                                   | Cálculos, gráficas, tablas y notas como bloques ordenados, guardables y exportables como reporte.                                                                            |
| D3  | **Exportación prioritaria: Word (.docx) y Excel (.xlsx)**                                                                               | El usuario entrega su trabajo en Word/Excel. PDF queda como extra.                                                                                                           |
| D4  | Ecuaciones en Word como **ecuaciones nativas (OMML)**, editables                                                                        | Presentación profesional y editable después.                                                                                                                                 |
| D5  | Excel con **fórmulas reales**, no solo valores                                                                                          | Que las tablas se recalculen al modificarlas en Excel.                                                                                                                       |
| D6  | Gráficas en Excel como **imagen** + datos listos                                                                                        | Gráficos nativos de Excel no tienen buen soporte en librerías JS.                                                                                                            |
| D7  | Tamaño de página: siempre **A4**, sin opción visible                                                                                    | Decisión del usuario (2026-12-17); antes era Carta, configurable a A4                                                                                                        |
| D8  | **Costo $0**: solo librerías MIT / Apache-2.0                                                                                           | Uso personal; sin firma de Apple (99 USD/año) salvo que se distribuya a terceros.                                                                                            |
| D9  | Sección 23 (sensores externos) → **importar CSV** en su lugar                                                                           | Requiere hardware específico.                                                                                                                                                |
| D10 | Motor matemático **separado de la interfaz** y con pruebas                                                                              | Proyecto grande; facilita mantenimiento y verificación.                                                                                                                      |
| D11 | **Teclado en pantalla propio** + teclado físico de la Mac, usables a la vez                                                             | El usuario viene de una calculadora gráfica de bolsillo; flujo familiar (SHIFT/ALPHA, plantillas) con diseño propio, sin copiar la marca ni el aspecto de ningún fabricante. |
| D12 | **Interfaz en español**; acepta `sen` y `sin`, `tg` y `tan`; separador decimal: punto; coma opcional solo en el modo calculadora (7.32) | Costumbre del usuario con calculadora en español.                                                                                                                            |

## 2. Stack tecnológico (versiones verificadas 2026-12-14)

| Área                       | Librería                                                | Licencia         |
| -------------------------- | ------------------------------------------------------- | ---------------- |
| App de escritorio          | electron 45, electron-builder 26, vite 8                | MIT              |
| Lenguaje                   | typescript 6.0                                          | Apache-2.0       |
| Motor de cálculo           | mathjs 15                                               | Apache-2.0       |
| Entrada matemática natural | mathlive 0.111                                          | MIT              |
| Render de fórmulas         | katex 0.19                                              | MIT              |
| Gráficas 2D                | function-plot 1.26 / jsxgraph 1.14 (geometría, cónicas) | MIT / MIT o LGPL |
| Gráficas 3D                | renderizador SVG propio (`plot3d.ts`), sin three.js     | —                |
| Estadística y probabilidad | implementación propia (`src/engine/stats`), sin jstat   | —                |
| Exportar Word              | docx 9                                                  | MIT              |
| Exportar Excel             | exceljs 4                                               | MIT              |
| CAS opcional               | nerdamer 2 / algebrite 1                                | Apache-2.0 / MIT |
| Pruebas                    | vitest                                                  | MIT              |

Entorno: macOS 15 (Apple Silicon), **Node 24 vía nvm** (`.nvmrc`; el global del usuario sigue en Node 20), sin Xcode (no hace falta).

Notas de versiones (2026-12-14):

- TypeScript **6.0**, no 7: `typescript-eslint` aún exige TS < 6.1.
- Electron 45 requiere Node ≥ 22.12 para instalarse; descarga su binario la primera vez que se usa.
- El `.app` sin firma pesa ~259 MB (Electron + Chromium).
- **No usar acentos en `productName`**: con «Gráfica» la app empaquetada se cierra al abrir (SIGTRAP). Se usa `Calculadora Grafica` y el nombre con acento va en `CFBundleDisplayName`.
- `npm audit`: 0 vulnerabilidades en producción; las reportadas son de herramientas de empaquetado (dev).
- MathLive: configurar el editor solo cuando está montado (evento `mount`); `smartSuperscript = false`; el atajo «log» se redefine a `\log` (por defecto abría el subíndice de la base). MathLive reescribe `\operatorname{sen}` como `\operatorname{\mathrm{sen}}`.
- Electron 45: portapapeles con `clipboard.write([new ClipboardItem({...})])` (API estilo W3C); márgenes de `printToPDF` sin `marginType`.
- Tamaño del `.app`: 261 MB. El proceso principal se empaqueta con sus librerías (`build.externalizeDeps: false` en `electron.vite.config.ts`), `node_modules` se excluye del paquete y solo se incluyen los idiomas es/en de Chromium. `app.asar` pasó de 75 MB a 9.7 MB.

Notas de licencias (D8):

- Aceptadas tras revisión: `Unlicense`/`CC0` (dominio público), `MIT/X11`, `(MIT OR GPL-3.0)` → se usa MIT, `(MIT AND Zlib)`.
- **`buffers@0.1.1`**: sin licencia declarada y su repositorio original ya no existe. Llega como dependencia indirecta de exceljs (unzipper → binary) y solo sirve para _leer_ .xlsx, cosa que la app no hace. Registrada como excepción revisada en `scripts/third-party-notices.mjs`. **Decisión pendiente del usuario** si se distribuye la app a terceros.

## 3. Arquitectura

```
caluladora-graph-math/
├── PLAN.md                     ← este archivo
├── calculadora_grafica.md      ← especificación
├── src/
│   ├── main/                   ← proceso principal Electron (ventanas, menús, archivos, impresión)
│   ├── preload/                ← puente seguro main ↔ interfaz
│   ├── engine/                 ← motor matemático puro (sin UI), con pruebas
│   │   ├── parser/             ← evaluación, variables, exacto ↔ decimal
│   │   ├── analysis/           ← raíces, extremos, intersecciones, derivadas, integrales
│   │   ├── solver/             ← ecuaciones, sistemas, inecuaciones
│   │   ├── linalg/             ← matrices y vectores
│   │   ├── stats/              ← estadística, regresiones, distribuciones
│   │   ├── finance/            ← matemáticas financieras
│   │   └── units/              ← constantes y conversiones
│   ├── notebook/               ← modelo del cuaderno (bloques, guardar/abrir .json)
│   ├── export/                 ← docx, xlsx, pdf, svg/png, portapapeles
│   └── renderer/               ← interfaz (módulos por "aplicación")
└── tests/                      ← pruebas, incluidos los ejemplos de la especificación
```

Reglas:

- `engine/` no importa nada de `renderer/` ni de Electron.
- Cada bloque del cuaderno guarda la **expresión fuente** (no solo el resultado), para poder recalcular y exportar ecuaciones.
- Formato de archivo del cuaderno: `.calcnb` (JSON versionado).

## 4. Fases

Leyenda: `[ ]` pendiente · `[x]` hecho · `[~]` en curso · `[-]` descartado

### Fase 0 — Preparación

- [x] 0.1 Inicializar git y `.gitignore`
- [x] 0.2 Proyecto Electron + Vite + TypeScript que abre una ventana
- [x] 0.3 Configurar vitest, lint y formato
- [x] 0.4 Script para empaquetar `.app` (electron-builder, sin firma)
- [x] 0.5 Archivo de avisos de licencias de terceros

**Criterio de cierre:** `npm run dev` abre la app; `npm test` pasa; `npm run dist` genera un `.app` que abre en la Mac. ✅ Cumplido 2026-12-14.

**Comandos (usar siempre Node 24: `nvm use`, lee `.nvmrc`):**

| Comando                                                 | Qué hace                                                                                |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `npm run dev`                                           | Abre la app en modo desarrollo (recarga al guardar)                                     |
| `npm test`                                              | Pruebas automáticas (vitest)                                                            |
| `npm run typecheck` / `npm run lint` / `npm run format` | Revisión de tipos, lint, formato                                                        |
| `npm run dist`                                          | Genera `release/mac-arm64/Calculadora Grafica.app` (firma ad-hoc) + avisos de licencias |
| `npm run dist:share`                                    | Genera `release/Calculadora-Grafica-<versión>-arm64.dmg` y `.zip` para compartir        |
| `CALC_SMOKE_SCREENSHOT=/ruta.png npx electron .`        | Prueba de humo: abre, guarda captura de la ventana y cierra                             |

### Fase 1 — Calculadora, gráficas, cuaderno y exportación (MVP)

Cálculo científico (spec §2)

- [x] 1.1 Evaluador con math.js: aritmética, potencias, raíces, log, exp, %, abs, notación científica
- [x] 1.2 Fracciones exactas ↔ decimal (S⇔D; fracción solo si es «legible»: denominador ≤ 10⁶)
- [x] 1.3 Factorización prima (`factorizar`/FACT), MCD, MCM, factorial, nPr, nCr
- [x] 1.4 Variables almacenadas (`5 → A`) y respuesta anterior (`Ans`)
- [x] 1.5 Modo grados/radianes con valores exactos en ángulos notables (sen 180° = 0); hiperbólicas
- [x] 1.6 Entrada natural con MathLive y resultado renderizado con KaTeX
- [x] 1.6a Teclado en pantalla **propio** (no el de MathLive): capas SHIFT y ALPHA de un solo uso, EXE, DEL, AC, ◀ ▶
- [x] 1.6b Pestañas del teclado: Cálculo · f(x) · Matriz · ℂ · Estad.
- [x] 1.6c Teclado físico: `/` fracción, `^` potencia (sin salto automático: 2^10 = 1024), `sqrt`, `pi`, `sen`, `tg`, `log`, flechas, Enter = EXE, Esc = AC. ⌘Z es nativo de MathLive (no probado automáticamente)
- [x] 1.6d Español: `sen`/`tg`/`mcd`/`mcm`, menús y mensajes en español. Separador decimal: **punto** (decisión del usuario); la coma configurable se descartó entonces y se añadió en 7.32
- [x] 1.6e Mostrar/ocultar teclado y tamaño pequeño/normal/grande (hecho en la Fase 6)

Gráficas (spec §3, §7)

- [x] 1.7 Hasta 6 funciones con colores, zoom (rueda/pellizco), desplazamiento (arrastrar), coordenadas al pasar el ratón, ventana Estándar/Trig/Ajustar Y
- [x] 1.8 Discontinuidades (tan x, 1/x): el trazo se corta en asíntotas; raíces/extremos falsos descartados
- [x] 1.9 Tabla de valores (inicio, fin, paso)
- [x] 1.10 Raíces, máximos, mínimos, corte con eje Y, intersecciones (marcadas en la gráfica)
- [x] 1.11 Derivada en un punto, tangente y normal (gráfica); 1ª y 2ª derivada en la calculadora
- [x] 1.12 Integral definida con área sombreada; Σ y Π en la calculadora

Cuaderno

- [x] 1.13 Bloques: título, nota, cálculo, gráfica (con resultados), tabla
- [x] 1.14 Reordenar (↑ ↓) y eliminar bloques
- [x] 1.15 Guardar / abrir `.calcnb` (⌘S, ⇧⌘S, ⌘O); aviso al cerrar con cambios sin guardar. Abrir por diálogo no está probado automáticamente

Exportación

- [x] 1.16 **Word**: título, autor y fecha, títulos, notas, ecuaciones nativas de Word (vía `latexToMath` de docx), gráfica PNG en alta resolución, tablas, Carta/A4, pie «Página X de Y»
- [x] 1.17 **Excel**: hoja «Cálculos», una hoja por tabla y por gráfica, fórmulas reales con resultado ya calculado (=(A4^2)-4, SIN(RADIANS()) en modo DEG); lo que Excel no tiene (∫, d/dx, Σ) va como valor
- [x] 1.18 Gráfica a PNG (2880×1800) y SVG
- [x] 1.19 Copiar: gráfica como imagen y tabla como HTML + texto con tabuladores (verificado en el portapapeles de macOS)
- [x] 1.20 PDF (verificado) e Imprimir (diálogo del sistema; no probado automáticamente)

Pruebas con ejemplos de la especificación

- [x] 1.21 Intersección de y = x² − 4 y y = x + 2 → (−2, 0) y (3, 5) (motor, interfaz, Word y Excel)
- [x] 1.22 ∫₀³ x² dx = 9
- [x] 1.23 Tabla de energía cinética (m = 2; v = 5…25 → 25, 100, 225, 400, 625) con fórmulas en Excel

**Criterio de cierre:** puedo hacer un cálculo, graficar dos funciones, hallar sus intersecciones, agregarlo todo a un cuaderno y entregarlo como .docx y .xlsx presentables. ✅ Cumplido (2026-12-14): verificado automáticamente y **validado por el usuario abriendo los .docx/.xlsx en Word y Excel**.

**Pruebas de humo (verificación en la app real):**

| Variable                          | Uso                                                            |
| --------------------------------- | -------------------------------------------------------------- |
| `CALC_SMOKE_SCREENSHOT=/ruta.png` | Captura de la ventana y cierre                                 |
| `CALC_SMOKE_SCRIPT=/ruta.js`      | JS que se ejecuta en la ventana (acceso a `window.__app`)      |
| `CALC_SMOKE_TYPE='["1/3›+1/6"]'`  | Teclea con eventos reales y pulsa Enter (`›` = flecha derecha) |
| `CALC_SMOKE_OUT=/carpeta`         | Los diálogos de guardar escriben ahí sin preguntar             |

### Fase 2 — Álgebra (spec §4, §5, §6, §8, §9, §11, §20)

Nueva pestaña **Álgebra** con secciones Ecuación · Sistema · Inecuación · Solver · Matrices · Base N, y pestañas de teclado **Matrices** y **Complejos**.

- [x] 2.1 Ecuaciones polinómicas de cualquier grado: todas las raíces reales y complejas (Aberth + tratamiento de raíces múltiples); identidad / sin solución
- [x] 2.2 Ecuaciones no polinómicas (exp, log, trig) por búsqueda numérica en un intervalo, con aviso de que puede haber otras soluciones
- [x] 2.3 Solver de fórmulas: detecta las variables, eliges la incógnita y llenas los datos (Ec = ½mv² → v = ±10); valor inicial opcional
- [x] 2.4 Sistemas lineales de 2 a 6 incógnitas con fracciones exactas: única / incompatible / infinitas (con parámetros t₁, t₂…)
- [x] 2.5 Inecuaciones polinómicas → intervalos (x² − 5x + 6 > 0 → (−∞, 2) ∪ (3, +∞)), ℝ, ∅ y puntos aislados
- [x] 2.6 Matrices MatA–MatF (editor de hasta 6×6), +, −, ×, potencias, det, inversa, transpuesta, escalonada con **pasos por filas**; matrices escritas en el editor (plantillas 2×2, 3×3, + fila, + columna)
- [x] 2.7 Vectores `[a, b, c]` 2D/3D: suma, escalar, producto escalar y vectorial, módulo, ángulo (en el modo angular), unitario
- [x] 2.8 Complejos: aritmética, √ de negativos, |z|, arg, conjugado, Re, Im, forma polar r∠θ (entrada y S⇔D)
- [x] 2.9 Base N de 32 bits: DEC/HEX/BIN/OCT, AND/OR/XOR/XNOR/NOT, aritmética entera. (Va en su sección de Álgebra; no hay pestaña de teclado Base-N)
- [x] 2.10 Bloque «solución» en el cuaderno: planteamiento, resultado, nota y pasos → Word (ecuaciones nativas) y Excel (hoja «Álgebra» con valores numéricos)

**Criterio de cierre:** resolver los ejemplos de la especificación (x² − 5x + 6 > 0, Ec = mv²/2) y un sistema de circuito, y llevarlos al cuaderno. ✅ Verificado automáticamente y **validado por el usuario** (2026-12-14).

### Fase 3 — Análisis, estadística y gráficas avanzadas (spec §3, §7, §14–§18, §23)

Nueva pestaña **Estadística**; en Gráficas, funciones paramétricas/polares, parámetros y herramientas nuevas; en Álgebra, secciones **Sucesiones** y **Cónicas**; pestaña de teclado **Estad.**

- [x] 3.1 Gráficas paramétricas x(t), y(t) y polares r(θ) con rango del parámetro (respetan DEG/RAD); botón **1:1** de escala igual
- [x] 3.2 Deslizadores automáticos: cada letra sin valor (a, b, c…) se vuelve un parámetro con rango editable (y = ax² + bx + c)
- [x] 3.3 Límite en x → a por tabla de valores (detecta laterales distintos y divergencia); máximo y mínimo absolutos en [a, b] (optimización). La tabla de aproximación se calcula pero solo se muestra el resultado
- [x] 3.4 Cónicas desde la ecuación general o canónica: tipo, ecuación canónica, centro, radios/semiejes, focos, vértices, ejes, directrices, asíntotas, excentricidad y gráfica. Cónicas rotadas (término xy) añadidas después de la Fase 6
- [x] 3.5 Sucesiones aritméticas, geométricas, término general y recurrentes (Fibonacci) con tabla, Sₙ y gráfica
- [x] 3.6 Descriptiva de 1 variable (con frecuencias): media, σ/s, varianzas, cuartiles (método de calculadora), rango, RIC, moda, tabla de frecuencias
- [x] 3.7 Dos variables: covarianza, correlación; regresiones lineal, polinómica (grado 2–6, QR), exponencial, logarítmica y potencial con r, R² y predicción ŷ
- [x] 3.8 Histograma (ancho/inicio automáticos o manuales), diagrama de caja con atípicos, dispersión con curva de regresión
- [x] 3.9 Normal, binomial, Poisson, t, χ² y F: P(X = x)/densidad, P(X ≤ x), P(X ≥ x), P(a ≤ X ≤ b), inversa, con gráfica sombreada; también como funciones de la calculadora (normcd, invnorm, binompdf…). Funciones especiales propias (sin jStat)
- [x] 3.10 Intervalos z, t y de proporción; contrastes z, t, t de dos muestras (Welch), proporción y bondad de ajuste χ², con p-valor, conclusión y gráfica de la región
- [x] 3.11 Simulaciones con semilla reproducible: dados, moneda, enteros, muestra normal (los datos pasan a la lista X)
- [x] 3.12 Importar CSV/TXT (coma, punto y coma o tabulador; coma decimal) y Excel (.xlsx, primera hoja), eligiendo columnas para X, Y y frecuencias; pegar columnas desde Excel

**Criterio de cierre:** estadística, regresión, distribución e inferencia con resultados correctos frente a valores de tablas y exportables al cuaderno. ✅ Verificado automáticamente; el usuario aprobó subirla y continuar (2026-12-14).

### Fase 4 — Herramientas de trabajo (spec §19, §21, §22)

Nuevas pestañas **Hoja** y **Herramientas** (Finanzas · Constantes · Unidades).

- [x] 4.1 Hoja de cálculo 26 × 100: fórmulas estilo Excel en español o inglés (SUMA/SUM, PROMEDIO, SI, RAIZ, REDONDEAR…; separador «,» o «;»), rangos, referencias $A$1, barra de fórmulas, navegación con teclado, rellenar hacia abajo con ajuste de referencias, series, errores #DIV/0!, #NOMBRE?, #CICLO!; ejemplo de energía cinética; se guarda dentro del .calcnb
- [x] 4.2 Exportar la hoja a Excel con las mismas celdas y fórmulas (nombres en inglés como los guarda Excel) y su resultado; bloque «hoja» en el cuaderno (Word: tabla de valores)
- [x] 4.3 Finanzas: interés simple y compuesto (incl. continuo), solver TVM (N, I%, VP, PAGO, VF; vencida/anticipada), amortización francesa y alemana con tabla, VPN, TIR, recuperación, conversión de tasas nominal/efectiva
- [x] 4.4 22 constantes CODATA 2018 (c, G, h, e, mₑ, Nₐ, k_B, R…) con «Insertar» en la calculadora
- [x] 4.5 Conversión de unidades en 12 magnitudes (longitud, masa, temperatura, presión, energía, potencia, fuerza, área, volumen, velocidad, tiempo, ángulo), con tabla en todas las unidades

**Criterio de cierre:** la tabla de energía cinética de la especificación en la hoja con fórmulas exportadas a Excel, y los cálculos financieros contra valores de referencia. ✅ Verificado automáticamente; aprobada por el usuario (2026-12-14).

### Fase 5 — Avanzado (spec §12, §13, §25)

Nueva pestaña **Geometría** (Espacio 3D · Geometría en el plano) y sección **Simbólico** en Álgebra.

- [x] 5.1 3D con renderizador SVG propio (sin three.js): superficies z = f(x, y) coloreadas por altura, planos a·x + b·y + c·z = d, esferas, cilindros, conos y rectas P + t·v; girar arrastrando, zoom, vistas isométrica/superior/frontal/lateral, ejes 1:1:1 o ajustados; áreas, volúmenes y ecuaciones; exportable al cuaderno (vectorial)
- [x] 5.2 Geometría interactiva: herramientas Mover, Punto, Segmento, Recta, Paralela, Perpendicular, Punto medio, Circunferencia, Polígono, Ángulo, Intersección, Relación y Borrar; construcciones con dependencias (se actualizan al mover); longitudes, áreas, perímetros, ecuaciones, ángulos y relación paralelas/perpendiculares/secantes
- [x] 5.3 Simbólico (opcional): derivar, simplificar, desarrollar, despejar (lineal y a·x² + b = 0) e integrar por tabla de reglas (polinomios, sen, cos, exp, 1/x con argumento lineal), con comprobación por derivación; fuera de la tabla avisa en lugar de dar un resultado erróneo

Limitaciones conocidas: el 3D usa el algoritmo del pintor (posibles artefactos donde se cruzan superficies); la integración por partes y por sustitución se añadieron después de la Fase 6; las integrales sin primitiva elemental no se resuelven. (La construcción geométrica se guarda en el .calcnb desde la mejora posterior a la Fase 6.)

**Criterio de cierre:** ✅ Verificado automáticamente; aprobada por el usuario (2026-12-14).

### Fase 6 — Pulido

- [x] 6.1 Plantilla de reporte: organización y logo en el encabezado del cuaderno; en Word, logo + organización sobre el título y encabezado «organización · título» en cada página; también en PDF/impresión
- [x] 6.2 Menús nativos de macOS en español (Archivo, Edición, Ver, Ventana, Ayuda) con atajos ⌘N, ⌘O, ⌘S, ⇧⌘S, ⌘E, ⇧⌘E, ⌘P, ⌘1–⌘8, ⌘D, ⌘K, ⌘?; panel «Acerca de»; abrir .calcnb con doble clic en Finder (asociación de archivos)
- [x] 6.3 Temas claro y oscuro completos (teclado, gráficas 2D/3D y geometría con su paleta) más modo automático; botón en la barra y Ver → Apariencia; preferencias recordadas. Exportaciones siempre en claro
- [x] 6.4 Ícono propio (`build/icon.svg` → `npm run icon` genera PNG e ICNS)
- [x] 6.5 Manual de usuario (`docs/MANUAL.md`), visible en Ayuda → Manual de usuario (⌘?); README del repositorio
- [x] 1.6e (pendiente de la Fase 1) Tamaño del teclado: pequeño, normal o grande

**Criterio de cierre:** ✅ Verificado automáticamente (2026-12-14); pendiente revisión del usuario.

### Fase 7 — Ayuda para estudiantes

Motivo: la mayoría de quienes usan la app son estudiantes y no saben usar algunas opciones. Alcance: **Cuaderno y Espacio 3D, y después Herramientas**, no todas las secciones; el diseño permite añadir otras después.

- [x] 7.1 Contenido de las guías en un solo archivo de datos (`src/renderer/src/guides.ts`): para qué sirve, pasos y ejemplos, con pruebas de que los ejemplos 3D se calculan sin error
- [x] 7.2 Botón **?** en la barra del Cuaderno y en la de Espacio 3D: abre un panel corto con «para qué sirve», 3–4 pasos y ejemplos con botón **Probar**
- [x] 7.3 Ejemplos de 3D: paraboloide z = x² + y², silla z = x² − y², ondas z = sen(x)·cos(y), esfera cortada por un plano. Si ya hay objetos del usuario, preguntar antes de reemplazarlos
- [x] 7.4 Ejemplo de Cuaderno: reporte corto ya armado (título, nota, cálculo, gráfica y tabla) para editarlo y exportarlo a Word. Nunca reemplaza un cuaderno con contenido sin preguntar. El cuaderno vacío muestra «Ver un ejemplo» y «Cómo se usa»
- [x] 7.5 Recorrido guiado de 3–4 pasos que señala los botones reales, ofrecido la primera vez que se entra a cada una de las dos secciones; se puede saltar y repetir desde **?**. Se recuerda en las preferencias
- [x] 7.6 Acceso a 3D desde **Gráficas** (botón «3D»): hoy está dentro de Geometría y es difícil de encontrar
- [x] 7.7 Página web: `site/aprende.html` con las dos guías paso a paso, capturas y los mismos ejemplos; enlaces desde la portada y desde el panel **?**
- [x] 7.8 Manual actualizado, pruebas, revisión en la app real (claro y oscuro) y versión 0.4.0

Orden: 7.1–7.4 y 7.6 (lo más útil), luego 7.5, luego 7.7 y 7.8.

- [x] 7.9 Guía **?** en Herramientas (Finanzas, Constantes y Unidades), con ejemplos, recorrido y sección en la página web
- [x] 7.10 Constantes: insertar como **Valor** o como **Símbolo**. El símbolo usa un comando LaTeX propio (`\ctec`) y un nombre interno (`cte_c`) para no chocar con variables ni con el número e; en el cuaderno se guarda con LaTeX estándar
- [x] 7.11 Icono de descarga en el botón Excel de la Hoja
- [x] 7.12 Ventana pequeña: las opciones de Estadística, Álgebra y demás secciones pasan a otra línea y el panel lateral se coloca debajo (consultas de contenedor sobre `.views`)
- [x] 7.13 Un solo estilo de botón para todas las opciones elegibles y acciones (`.btn`, `.chip`, `.alg-tab`, `.seg`, `.keypad-tab`); la opción elegida usa `.active`
- [x] 7.15 Cuaderno: la fecha se ve con la ventana pequeña, sin selector de tamaño de página (siempre A4) y las notas ajustan su alto
- [x] 7.16 Guía **?** en la Hoja de cálculo con dos ejemplos (calificaciones y energía cinética), recorrido y sección en la página web
- [x] 7.17 Guía **?** en Estadística con tres ejemplos (calificaciones, regresión y distribución normal), recorrido y sección en la página web
- [x] 7.18 Guía **?** también en Cálculo, Gráficas, Álgebra y Geometría en el plano (todas las secciones)
- [x] 7.19 Aviso antes de vaciar, reemplazar o reiniciar (`confirmLoss` en `dom.ts`); cerrar, abrir o crear un cuaderno también avisa si solo hay cambios en la hoja o la geometría
- [x] 7.20 **¿Cómo se usa?** en el teclado para quien usa una calculadora científica por primera vez: SHIFT, ALPHA, ◀ ▶, DEL y AC, con demostraciones que pulsan las teclas; también en el modo calculadora
- [x] 7.21 Botón **En la vida real** en todas las secciones menos Cálculo y Cuaderno: 21 casos de distintas profesiones (`cases.ts`) que se cargan y explican su resultado
- [x] 7.22 Teclado: las teclas se encogen con la ventana baja para que EXE siempre quede a la vista (tamaño grande, también en el modo calculadora)
- [x] 7.23 Tecla **S⇔D** junto a EXE en el teclado (antes solo con SHIFT o al pasar el ratón); avisa si el resultado no se puede cambiar
- [x] 7.24 Tabla de valores de Gráficas y sistemas de 3 incógnitas completos en ventanas pequeñas; al abrir la tabla se lleva a la vista
- [x] 7.25 Ajustes → **Decimales** (automático o 0–9) para toda la app: `formatNumber` redondea lo que se muestra y `exactNumber` se usa para datos escritos, constantes y campos
- [x] 7.26 La ✕ de Ajustes, del manual y de las ayudas queda fija al desplazarse
- [x] 7.27 Sin los indicadores «S» y «A» apagados: al activar SHIFT o ALPHA se enciende la tecla y un aviso dice qué pulsar
- [x] 7.28 Teclado **Primaria** en Cálculo: calculadora simple de cuatro columnas, con su propia ayuda y demostraciones; se elige arriba del teclado o en Ajustes
- [x] 7.29 Los errores dicen «Error:» con una explicación sencilla, en un recuadro con símbolo (`error-text.ts`), en todas las secciones; el mensaje ya no desaparece al teclear rápido
- [x] 7.30 Herramientas: **Constantes** es la primera opción y la que se abre por defecto
- [x] 7.31 Constantes matemáticas en Herramientas: π, e, i, √2, φ y γ, en el primer grupo
- [x] 7.32 Ajustes → **Separador decimal** (punto por defecto, o coma) solo en el modo calculadora, con el aviso «0,0» junto a DEG/RAD. Al elegir la coma en la vista completa, un aviso recuerda dónde se aplica. `decimal-comma.ts` traduce lo escrito y lo mostrado; motor, historial y cuaderno siguen con punto. Con coma, los argumentos se separan con «;»
- [x] 7.33 Herramientas: «2,5» ya no se calcula como 25; solo se quitan las comas de miles bien puestas (10,000)
- [x] 7.34 Cálculo: los resultados conservan símbolos (π, e, constantes físicas, raíces y letras sin valor) y pasan a decimal con una sola tecla **S⇔D** o con un clic en el resultado; `Ans` y las variables guardan la forma exacta. Ángulos notables, cocientes de polinomios y FACT con polinomios. Motor propio: `exact-terms.ts`, `exact.ts`, `exact-poly.ts` y `exact-format.ts`; solo se activa con `evaluate(…, { symbolic: true })`
- [x] 7.14 Capturas de `site/img/` con el estilo nuevo y portada con la sección «Hecha para aprender»

**Criterio de cierre:** alguien que nunca usó la app logra, sin ayuda externa, girar una superficie 3D propia y exportar a Word un cuaderno con un cálculo y una gráfica. Pendiente de comprobar con estudiantes.

Para añadir otra sección: una entrada en `GUIDES` (`src/renderer/src/guides.ts`) y un botón **?** que llame a `openGuide`.

## Pendientes y mejoras opcionales

- [x] Licencia de `buffers`: ya no se incluye en la app (`unzipper` se sustituye por un stub en el empaquetado; 2026-12-14).
- Distribución directa (no App Store): `npm run dist:share` genera `.dmg` (con LEEME de instalación) y `.zip`, con firma ad-hoc de todo el paquete. Versión universal (chip Apple e Intel; .dmg ≈ 216 MB). Decisión del usuario (2026-12-14): sin Developer ID por ahora; quien la reciba la autoriza una vez siguiendo el LEEME.
- [x] Reducir el tamaño del `.app`: de 334 MB a 261 MB (hecho 2026-12-14). El resto es el propio Electron/Chromium (~250 MB), que no se puede quitar.
- [x] Integración por partes: polinomio × sen/cos/exp (repetida), ln y polinomio × ln, exp × sen/cos (hecho 2026-12-14).
- [x] Integración por sustitución u = g(x) cuando el integrando contiene g′(x) (hecho 2026-12-14).
- [x] Cónicas rotadas (término xy) por giro de ejes (hecho 2026-12-14).
- [x] Guardar las construcciones geométricas en el .calcnb (hecho 2026-12-14).

## Página de presentación

`site/` (HTML, CSS y JS sin dependencias) se publica en GitHub Pages con `.github/workflows/pages.yml`
al subir cambios de `site/`. El botón de descarga toma el .dmg de la última release automáticamente.
Las capturas (`site/img/`) se generan con la app en modo smoke.

## Publicar una versión nueva (actualizaciones)

La app busca actualizaciones en GitHub Releases (`src/main/updates.ts`). Para publicar una versión:

1. Subir el número en `package.json` (`version`, p. ej. 0.2.0).
2. `npm run dist:share` → `release/Calculadora-Grafica-<versión>-universal.dmg` y `.zip`.
3. Crear la release con la etiqueta `v<versión>` y adjuntar el .dmg y el .zip
   (`gh release create v0.2.0 release/*.dmg release/*.zip --title "0.2.0" --notes "…"`).

Las apps instaladas la detectan al abrirse (una vez al día) o con «Buscar actualizaciones…».

## 5. Riesgos y mitigación

| Riesgo                                       | Mitigación                                                                          |
| -------------------------------------------- | ----------------------------------------------------------------------------------- |
| Ecuaciones OMML en Word difíciles de generar | Convertir de LaTeX/MathML a OMML; si falla un caso, insertar como imagen y marcarlo |
| Gráficas con asíntotas mal dibujadas         | Detectar saltos grandes / valores no finitos y cortar el trazo                      |
| Solver no encuentra todas las soluciones     | Multi-arranque en intervalo + avisar al usuario (como indica la spec)               |
| Proyecto grande, pausas largas               | Este archivo + bitácora + pruebas automáticas por módulo                            |
| Gráficos nativos de Excel                    | Imagen + datos listos (D6)                                                          |

## 6. Cómo retomar el trabajo

1. Leer **Estado actual** y la **Bitácora**.
2. `npm install` y `npm test` para verificar que todo sigue funcionando.
3. Continuar con la primera tarea `[ ]` de la fase en curso.
4. Al terminar una sesión: marcar tareas, actualizar **Estado actual** y añadir una línea a la **Bitácora**.

## 7. Bitácora

| Fecha      | Qué se hizo                                                                                                                                                                                                                                                               | Siguiente paso                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 2026-12-14 | Análisis de viabilidad, decisiones (D1–D10), verificación de licencias y redacción de este plan                                                                                                                                                                           | Fase 0.1                                                               |
| 2026-12-14 | Añadidas D11–D12 (teclado en pantalla, español) y tareas 1.6a–1.6e                                                                                                                                                                                                        | Fase 0.1                                                               |
| 2026-12-14 | Fase 0 completa: git, Electron 45 + Vite 8 + TS 6, vitest/eslint/prettier, empaquetado .app verificado, script de licencias. Separador decimal: punto (confirmado)                                                                                                        | 1.1                                                                    |
| 2026-12-14 | Fase 1: motor (traductor LaTeX, calculadora, análisis numérico), interfaz (Cálculo, Gráficas, Cuaderno, teclado propio), exportación Word/Excel/PDF/PNG/SVG/portapapeles. 165 pruebas + pruebas de humo en la app real y empaquetada                                      | Validar .docx/.xlsx en Office; Fase 2                                  |
| 2026-12-14 | Historial reescrito sin `Co-Authored-By` y subido. Usuario validó Word/Excel: Fase 1 cerrada                                                                                                                                                                              | 2.1                                                                    |
| 2026-12-14 | Fase 2: motor de álgebra (polinomios, sistemas con fracciones y pasos, inecuaciones, solver, matrices, vectores, complejos, base N), vista Álgebra, teclado Matrices/Complejos, bloque «solución» exportable. 234 pruebas                                                 | Revisión del usuario; Fase 3                                           |
| 2026-12-14 | Usuario validó la Fase 2; cambios subidos a GitHub                                                                                                                                                                                                                        | 3.1                                                                    |
| 2026-12-14 | Fase 3: estadística, regresiones, distribuciones, inferencia, simulación, importar CSV/Excel (pestaña Estadística); paramétricas, polares, deslizadores, límites (Gráficas); sucesiones y cónicas (Álgebra). 291 pruebas                                                  | Revisión del usuario; Fase 4                                           |
| 2026-12-14 | Fase 3 aprobada por el usuario y subida a GitHub                                                                                                                                                                                                                          | Fase 4                                                                 |
| 2026-12-14 | Fase 4: hoja de cálculo con fórmulas y exportación a Excel, finanzas (TVM, amortización, VPN/TIR), constantes y unidades. 328 pruebas                                                                                                                                     | Revisión del usuario; Fase 5                                           |
| 2026-12-14 | Fase 4 aprobada y subida a GitHub                                                                                                                                                                                                                                         | Fase 5                                                                 |
| 2026-12-14 | Fase 5: pestaña Geometría (3D y plano interactivo) y Álgebra simbólica. 346 pruebas                                                                                                                                                                                       | Revisión del usuario; Fase 6                                           |
| 2026-12-14 | Fase 5 aprobada y subida a GitHub                                                                                                                                                                                                                                         | Fase 6                                                                 |
| 2026-12-14 | Fase 6: menús nativos, preferencias, apariencia, plantilla de reporte con logo, ícono, manual y README. 362 pruebas                                                                                                                                                       | Revisión del usuario                                                   |
| 2026-12-14 | Mejora: las construcciones de geometría en el plano se guardan en el .calcnb (validación al abrir, etiquetas sin repetir). 366 pruebas                                                                                                                                    | Siguiente mejora opcional                                              |
| 2026-12-14 | Mejora: cónicas rotadas (término xy) por giro de ejes, con elementos en coordenadas originales. 371 pruebas                                                                                                                                                               | Siguiente mejora opcional                                              |
| 2026-12-14 | Mejora: integración por partes en Álgebra > Simbólico, con comprobación por derivación. 387 pruebas                                                                                                                                                                       | Siguiente mejora opcional: reducir el tamaño de la app                 |
| 2026-12-14 | Mejora: integración por sustitución u = g(x) (x·e^(x²), sen x·cos x, 2x/(x²+1)…); prueba de polinomio estructural (más rápida); verificación más estricta. 400 pruebas                                                                                                    | Siguiente mejora opcional: reducir el tamaño de la app                 |
| 2026-12-14 | Mejora: tamaño de la app de 334 MB a 261 MB (proceso principal empaquetado, sin node_modules, solo idiomas es/en). Exportaciones idénticas a las de antes                                                                                                                 | Sin mejoras pendientes de programación                                 |
| 2026-12-14 | Distribución directa: DMG + ZIP con firma ad-hoc completa y LEEME de instalación; `buffers` fuera de la app                                                                                                                                                               | Decidir Developer ID/notarización y soporte Intel                      |
| 2026-12-14 | Paquete universal (chip Apple e Intel), probado en arm64 y en x86_64 con Rosetta; sin notarización por decisión del usuario                                                                                                                                               | —                                                                      |
| 2026-12-15 | Teclado con texto más grande (y en tamaños pequeño/grande); temas claro y oscuro completos: teclado, gráficas 2D/3D y geometría con paleta propia, botón de tema en la barra; exportaciones siempre en claro                                                              | —                                                                      |
| 2026-12-15 | Ajustes (⌘,) con tema, ángulos, teclado, actualizaciones y desinstalar; búsqueda de actualizaciones en GitHub Releases; desinstalar a la Papelera (sin tocar cuadernos)                                                                                                   | Publicar la primera release para que las actualizaciones funcionen     |
| 2026-12-15 | Publicada la release v0.1.0 en GitHub con el .dmg y el .zip universales; la búsqueda de actualizaciones la detecta                                                                                                                                                        | Próxima versión: subir `version` y seguir «Publicar una versión nueva» |
| 2026-12-15 | Rediseño con estilo nativo de macOS: barra lateral translúcida con iconos (solo iconos en ventanas estrechas), barra de herramientas con título, DEG/RAD segmentado e iconos; colores del sistema de Apple, controles y teclado renovados; nuevo ícono                    | Verificar la translucidez de la barra lateral en pantalla              |
| 2026-12-15 | Opción «Abrir al iniciar sesión» en Ajustes (solo app instalada); hoja del cuaderno en gris suave en claro y oscuro (al imprimir/exportar sale blanca)                                                                                                                    | —                                                                      |
| 2026-12-15 | Barra lateral contraíble (solo iconos) con botón en la barra de herramientas y ⌃⌘S; se recuerda; ya no se contrae sola                                                                                                                                                    | —                                                                      |
| 2026-12-15 | Versión 0.2.0 publicada en GitHub Releases (rediseño macOS, ajustes, abrir al iniciar sesión, hoja gris, barra contraíble)                                                                                                                                                | —                                                                      |
| 2026-12-15 | Teclado: etiquetas que no se cortan en ningún tamaño (columnas fijas y ajuste automático de la letra), teclado más ancho (330/380/450 px); barra lateral: sin color-scheme en la raíz para permitir la translucidez                                                       | — (translucidez confirmada)                                            |
| 2026-12-15 | Versión 0.2.1 publicada (teclado sin botones cortados, teclado más ancho, barra lateral translúcida)                                                                                                                                                                      | —                                                                      |
| 2026-12-15 | Página de presentación en `site/` (parallax, gráfica interactiva, recorrido con scroll, instrucciones de instalación) y flujo de GitHub Pages; arreglo del ajuste de letra de teclas con fórmulas                                                                         | —                                                                      |
| 2026-12-15 | Versión 0.2.2 publicada (etiquetas con fórmulas del teclado a tamaño normal); página de presentación publicada en GitHub Pages                                                                                                                                            | —                                                                      |
| 2026-12-15 | Página: capturas del aviso de macOS y de Abrir igualmente en la instalación; translucidez de la barra lateral confirmada                                                                                                                                                  | —                                                                      |
| 2026-12-15 | Modo calculadora (⇧⌘K): ventana compacta con pantalla LCD alta y teclado, historial lateral opcional (oculto al entrar), Mantener encima (⌥⌘T), ▲▼ recuperan operaciones; posición y tamaño de cada modo guardados en `ventana.json`; sección en la página; versión 0.3.0 | —                                                                      |
| 2026-12-15 | Opción para abrir la página web desde la app (menú Ayuda y Ajustes), más «Novedades de cada versión» y «Buscar actualizaciones» en Ayuda; versión 0.3.1                                                                                                                   | —                                                                      |
| 2026-12-15 | Botón Salir (barra lateral y barra del modo calculadora); cerrar la ventana termina la app; ⌘Q ya no se queda a medias tras el aviso de cambios sin guardar                                                                                                               | —                                                                      |
| 2026-12-15 | Mantener encima confirmado por el usuario                                                                                                                                                                                                                                 | —                                                                      |
| 2026-12-15 | Página: sección Compártela (WhatsApp, Telegram, Facebook, X, LinkedIn, correo, copiar enlace, menú de compartir del sistema y código QR), botón de compartir en la barra; vista previa al compartir (Open Graph con imagen y enlace absolutos)                            | —                                                                      |
| 2026-12-15 | README completo: de qué trata, funciones, instalación, alcances, limitaciones, librerías y herramientas gratuitas con licencias, enlace a la página e imágenes                                                                                                            | —                                                                      |
| 2026-12-15 | Repositorio recreado (sin colaborador ajeno en GitHub); respaldo en `~/ReposPersonales/respaldo-caluladora-graph-math/`; página reactivada; volviendo a subir las 6 versiones con `republicar-versiones.sh` del respaldo                                                  | —                                                                      |
| 2026-12-15 | 0.3.1 publicada como última versión en el repositorio nuevo; por decisión del usuario no se vuelven a subir las versiones anteriores (0.1.0 a 0.3.0): quedan sus etiquetas en GitHub y sus archivos en el respaldo                                                        | —                                                                      |
| 2026-12-17 | Plan de la Fase 7: ayuda para estudiantes en Cuaderno y Espacio 3D (sin código todavía)                                                                                                                                                                                   | —                                                                      |
| 2026-12-17 | Fase 7: botón ? con ejemplos y recorrido en Cuaderno y Espacio 3D, botón 3D en Gráficas, `site/aprende.html`, manual y versión 0.4.0 (sin publicar); las barras de botones ya no se cortan                                                                                | —                                                                      |
| 2026-12-17 | Guía en Herramientas, constantes como valor o símbolo, icono de descarga en el botón Excel de la Hoja (sin publicar)                                                                                                                                                      | —                                                                      |
| 2026-12-17 | Ventana pequeña sin opciones cortadas y un solo estilo de botón en toda la app (rama `ayuda-estudiantes`, sin publicar)                                                                                                                                                   | —                                                                      |
| 2026-12-17 | Guías en Hoja y Estadística; cuaderno siempre en A4, sin selector de tamaño (sin commit ni publicar)                                                                                                                                                                      | —                                                                      |
| 2026-12-17 | Guía en todas las secciones y aviso antes de vaciar o reiniciar; capturas de `aprende.html` rehechas (faltan las de la portada). Sin commit ni publicar                                                                                                                   | —                                                                      |
| 2026-12-17 | Ayuda del teclado para principiantes con demostraciones (sin commit ni publicar)                                                                                                                                                                                          | —                                                                      |
| 2026-12-17 | Casos «En la vida real» de distintas profesiones en siete secciones (sin commit ni publicar)                                                                                                                                                                              | —                                                                      |
| 2026-12-17 | El teclado se ajusta al alto de la ventana: EXE siempre visible; modo calculadora con altura mínima de 690 (sin commit ni publicar)                                                                                                                                       | —                                                                      |
| 2026-12-17 | Tecla S⇔D junto a EXE en todas las pestañas del teclado (sin commit ni publicar)                                                                                                                                                                                          | —                                                                      |
| 2026-12-17 | Tabla de valores y sistemas sin opciones cortadas en ventana pequeña; revisados todos los subapartados a 1000 × 640 (sin commit ni publicar)                                                                                                                              | —                                                                      |
| 2026-12-17 | Ajustes → Decimales (automático o de 0 a 9) para toda la app (sin commit ni publicar)                                                                                                                                                                                     | —                                                                      |
| 2026-12-17 | Botón de cerrar siempre visible en Ajustes, manual y ayudas (sin commit ni publicar)                                                                                                                                                                                      | —                                                                      |
| 2026-12-17 | SHIFT y ALPHA: aviso claro en lugar de los indicadores S y A (sin commit ni publicar)                                                                                                                                                                                     | —                                                                      |
| 2026-12-17 | Teclado de primaria en Cálculo (sin commit ni publicar)                                                                                                                                                                                                                   | —                                                                      |
| 2026-12-17 | Mensajes de error explícitos y explicados (sin commit ni publicar)                                                                                                                                                                                                        | —                                                                      |
| 2026-12-17 | Constantes primero en Herramientas (sin commit ni publicar)                                                                                                                                                                                                               | —                                                                      |
| 2026-12-17 | Constantes matemáticas en Herramientas (sin commit ni publicar)                                                                                                                                                                                                           | —                                                                      |
| 2026-12-17 | Versión 0.4.0: sitio actualizado (portada, capturas y guía por sección) y publicación                                                                                                                                                                                     | —                                                                      |
| 2026-12-28 | Coma decimal opcional en el modo calculadora (Ajustes) y corrección de «2,5» en Herramientas. 508 pruebas. Versión 0.4.1 publicada                                                                                                                                        | —                                                                      |
| 2027-01-01 | Resultados con símbolos y S⇔D al final (7.34), sin publicar. 663 pruebas                                                                                                                                                                                                  | —                                                                      |
