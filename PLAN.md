# Plan de desarrollo — Calculadora científica y graficadora para macOS

> **Para retomar después de una pausa:** lee la sección [Estado actual](#estado-actual), luego busca la primera tarea sin marcar `[ ]` en la fase en curso. Registra lo que hagas en la [Bitácora](#bitácora).

- Especificación funcional completa: [`calculadora_grafica.md`](calculadora_grafica.md)
- Fecha de inicio del plan: 2026-12-14
- Repositorio: https://github.com/GerardoHMX/caluladora-graph-math (público, licencia MIT, rama `main`)

---

## Estado actual

| Campo                   | Valor                                                  |
| ----------------------- | ------------------------------------------------------ |
| Fase en curso           | Fase 1 — Calculadora, gráficas, cuaderno y exportación |
| Última tarea completada | Fase 0 completa (0.1–0.5)                              |
| Siguiente tarea         | 1.1 Evaluador con math.js                              |
| Bloqueos                | Ninguno                                                |

---

## 1. Decisiones tomadas

| #   | Decisión                                                                                                 | Motivo                                                                                                                                                                       |
| --- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Electron + TypeScript** (no SwiftUI, no Tauri)                                                         | Ecosistema de librerías matemáticas maduro; Electron tiene `printToPDF` e impresión fiables. Tauri es menos fiable imprimiendo en macOS.                                     |
| D2  | **Concepto de "cuaderno de trabajo"**                                                                    | Cálculos, gráficas, tablas y notas como bloques ordenados, guardables y exportables como reporte.                                                                            |
| D3  | **Exportación prioritaria: Word (.docx) y Excel (.xlsx)**                                                | El usuario entrega su trabajo en Word/Excel. PDF queda como extra.                                                                                                           |
| D4  | Ecuaciones en Word como **ecuaciones nativas (OMML)**, editables                                         | Presentación profesional y editable después.                                                                                                                                 |
| D5  | Excel con **fórmulas reales**, no solo valores                                                           | Que las tablas se recalculen al modificarlas en Excel.                                                                                                                       |
| D6  | Gráficas en Excel como **imagen** + datos listos                                                         | Gráficos nativos de Excel no tienen buen soporte en librerías JS.                                                                                                            |
| D7  | Tamaño de página por defecto: **Carta**, configurable a A4                                               | Estándar en México.                                                                                                                                                          |
| D8  | **Costo $0**: solo librerías MIT / Apache-2.0                                                            | Uso personal; sin firma de Apple (99 USD/año) salvo que se distribuya a terceros.                                                                                            |
| D9  | Sección 23 (sensores externos) → **importar CSV** en su lugar                                            | Requiere hardware específico.                                                                                                                                                |
| D10 | Motor matemático **separado de la interfaz** y con pruebas                                               | Proyecto grande; facilita mantenimiento y verificación.                                                                                                                      |
| D11 | **Teclado en pantalla propio** + teclado físico de la Mac, usables a la vez                              | El usuario viene de una calculadora gráfica de bolsillo; flujo familiar (SHIFT/ALPHA, plantillas) con diseño propio, sin copiar la marca ni el aspecto de ningún fabricante. |
| D12 | **Interfaz en español**; acepta `sen` y `sin`, `tg` y `tan`; separador decimal configurable (punto/coma) | Costumbre del usuario con calculadora en español.                                                                                                                            |

## 2. Stack tecnológico (versiones verificadas 2026-12-14)

| Área                       | Librería                                                | Licencia                |
| -------------------------- | ------------------------------------------------------- | ----------------------- |
| App de escritorio          | electron 45, electron-builder 26, vite 8                | MIT                     |
| Lenguaje                   | typescript 6.0                                          | Apache-2.0              |
| Motor de cálculo           | mathjs 15                                               | Apache-2.0              |
| Entrada matemática natural | mathlive 0.111                                          | MIT                     |
| Render de fórmulas         | katex 0.19                                              | MIT                     |
| Gráficas 2D                | function-plot 1.26 / jsxgraph 1.14 (geometría, cónicas) | MIT / MIT o LGPL        |
| Gráficas 3D                | three 0.187 o plotly.js 4                               | MIT                     |
| Estadística y probabilidad | jstat 1.9                                               | MIT (confirmar en repo) |
| Exportar Word              | docx 9                                                  | MIT                     |
| Exportar Excel             | exceljs 4                                               | MIT                     |
| CAS opcional               | nerdamer 2 / algebrite 1                                | Apache-2.0 / MIT        |
| Pruebas                    | vitest                                                  | MIT                     |

Entorno: macOS 15 (Apple Silicon), **Node 24 vía nvm** (`.nvmrc`; el global del usuario sigue en Node 20), sin Xcode (no hace falta).

Notas de versiones (2026-12-14):

- TypeScript **6.0**, no 7: `typescript-eslint` aún exige TS < 6.1.
- Electron 45 requiere Node ≥ 22.12 para instalarse; descarga su binario la primera vez que se usa.
- El `.app` sin firma pesa ~259 MB (Electron + Chromium).
- **No usar acentos en `productName`**: con «Gráfica» la app empaquetada se cierra al abrir (SIGTRAP). Se usa `Calculadora Grafica` y el nombre con acento va en `CFBundleDisplayName`.
- `npm audit`: 0 vulnerabilidades en producción; las reportadas son de herramientas de empaquetado (dev).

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

| Comando                                                 | Qué hace                                                                             |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `npm run dev`                                           | Abre la app en modo desarrollo (recarga al guardar)                                  |
| `npm test`                                              | Pruebas automáticas (vitest)                                                         |
| `npm run typecheck` / `npm run lint` / `npm run format` | Revisión de tipos, lint, formato                                                     |
| `npm run dist`                                          | Genera `release/mac-arm64/Calculadora Grafica.app` (sin firma) + avisos de licencias |
| `CALC_SMOKE_SCREENSHOT=/ruta.png npx electron .`        | Prueba de humo: abre, guarda captura de la ventana y cierra                          |

### Fase 1 — Calculadora, gráficas, cuaderno y exportación (MVP)

Cálculo científico (spec §2)

- [ ] 1.1 Evaluador con math.js: aritmética, potencias, raíces, log, exp, %, abs, notación científica
- [ ] 1.2 Fracciones exactas ↔ decimal
- [ ] 1.3 Factorización prima, MCD, MCM, factorial, permutaciones, combinaciones
- [ ] 1.4 Variables almacenadas y respuesta anterior (`ans`)
- [ ] 1.5 Modo grados/radianes; trigonométricas e hiperbólicas (spec §10)
- [ ] 1.6 Entrada natural con MathLive y resultado renderizado con KaTeX
- [ ] 1.6a Teclado en pantalla (base: teclado virtual de MathLive, personalizado): números, operaciones, fracción, √, xⁿ, log, ln, trig, π, e, Ans, DEL/AC, flechas; capas SHIFT y ALPHA (variables A–Z)
- [ ] 1.6b Pestañas del teclado por aplicación: Cálculo · Funciones (x, θ, t) · Matrices/Vectores · Estadística · Base-N
- [ ] 1.6c Atajos de teclado físico: `/` fracción, `^` potencia, `sqrt` → √, `pi` → π, flechas para moverse en la plantilla, Enter = EXE, Esc = AC, ⌘Z deshacer
- [ ] 1.6d Español: funciones `sen`/`tg` además de `sin`/`tan`, separador decimal configurable, menús y mensajes en español
- [ ] 1.6e Opción mostrar/ocultar teclado en pantalla y ajustar su tamaño

Gráficas (spec §3, §7)

- [ ] 1.7 Graficar varias funciones y = f(x) con zoom y desplazamiento
- [ ] 1.8 Manejo de discontinuidades (tan x, 1/x)
- [ ] 1.9 Tabla de valores
- [ ] 1.10 Raíces, máximos, mínimos, cortes con ejes, intersecciones
- [ ] 1.11 Derivada numérica (1ª y 2ª) en un punto, tangente y normal
- [ ] 1.12 Integral definida y área sombreada; sumatorios

Cuaderno

- [ ] 1.13 Bloques: cálculo, gráfica, tabla, nota de texto, título
- [ ] 1.14 Reordenar y eliminar bloques
- [ ] 1.15 Guardar / abrir `.calcnb`

Exportación

- [ ] 1.16 Exportar cuaderno a **Word**: títulos, notas, ecuaciones OMML, gráficas en alta resolución, tablas nativas, tamaño Carta/A4
- [ ] 1.17 Exportar tablas a **Excel** con fórmulas reales, formato y gráfica como imagen
- [ ] 1.18 Exportar gráfica a SVG / PNG
- [ ] 1.19 Botón **Copiar** (tabla con formato / gráfica como imagen) para pegar en Office
- [ ] 1.20 Imprimir y exportar a PDF (extra)

Pruebas con ejemplos de la especificación

- [ ] 1.21 Intersección de y = x² − 4 y y = x + 2 → (−2, 0) y (3, 5)
- [ ] 1.22 ∫₀³ x² dx = 9
- [ ] 1.23 Tabla de energía cinética (m = 2; v = 5…25 → 25, 100, 225, 400, 625)

**Criterio de cierre:** puedo hacer un cálculo, graficar dos funciones, hallar sus intersecciones, agregarlo todo a un cuaderno y entregarlo como .docx y .xlsx presentables.

### Fase 2 — Álgebra (spec §4, §5, §6, §8, §9, §11, §20)

- [ ] 2.1 Ecuaciones lineales y polinómicas (todas las raíces, reales y complejas)
- [ ] 2.2 Solver numérico con multi-arranque en un intervalo (exp, log, trig)
- [ ] 2.3 Solver de fórmulas: despejar una incógnita numéricamente (ej. v en Ec = mv²/2)
- [ ] 2.4 Sistemas lineales de n incógnitas
- [ ] 2.5 Inecuaciones polinómicas → intervalos (ej. x² − 5x + 6 > 0 → (−∞,2) ∪ (3,+∞))
- [ ] 2.6 Matrices: operaciones, potencias, determinante, inversa, transpuesta, escalonada (con pasos por filas)
- [ ] 2.7 Vectores 2D/3D: operaciones, módulo, producto escalar y vectorial, ángulo, unitario
- [ ] 2.8 Números complejos: aritmética, módulo, argumento, conjugado, rectangular ↔ polar
- [ ] 2.9 Sistemas de numeración: dec/bin/oct/hex y AND, OR, XOR, NOT
- [ ] 2.10 Exportación a Word/Excel de matrices, sistemas y soluciones

### Fase 3 — Análisis, estadística y gráficas avanzadas (spec §3, §7, §14–§18)

- [ ] 3.1 Gráficas paramétricas y polares
- [ ] 3.2 Deslizadores de parámetros (ej. y = ax² + bx + c)
- [ ] 3.3 Límites por tabla de valores; optimización
- [ ] 3.4 Cónicas: gráfica + centro, radios, focos, vértices, ejes, directrices, asíntotas
- [ ] 3.5 Sucesiones aritméticas, geométricas y recurrentes (Fibonacci) con tabla y gráfica
- [ ] 3.6 Estadística descriptiva: media, mediana, cuartiles, varianza, desviación, frecuencias
- [ ] 3.7 Covarianza, correlación, regresiones (lineal, polinómica, exponencial, logarítmica)
- [ ] 3.8 Histogramas, diagramas de caja, dispersión
- [ ] 3.9 Distribuciones: normal, binomial, Poisson, t, χ², F
- [ ] 3.10 Intervalos de confianza y contrastes de hipótesis
- [ ] 3.11 Simulaciones aleatorias
- [ ] 3.12 Importar datos desde CSV / Excel (sustituye sensores, spec §23)

### Fase 4 — Herramientas de trabajo (spec §19, §21, §22)

- [ ] 4.1 Hoja de cálculo: celdas, fórmulas, referencias, rellenar series
- [ ] 4.2 Exportar hoja de cálculo a Excel conservando fórmulas
- [ ] 4.3 Matemáticas financieras: interés simple/compuesto, préstamos, tabla de amortización, anualidades, VPN/TIR
- [ ] 4.4 Constantes físicas (c, G, h, e, mₑ, Nₐ, k_B, R…)
- [ ] 4.5 Conversión de unidades: longitud, masa, temperatura, presión, energía

### Fase 5 — Avanzado (spec §12, §13, §25)

- [ ] 5.1 Gráficas 3D: superficies z = f(x,y), planos, esferas, cilindros, conos, rectas; rotar perspectiva
- [ ] 5.2 Geometría interactiva: puntos, segmentos, rectas, circunferencias, polígonos; medir ángulos y distancias; paralelismo y perpendicularidad
- [ ] 5.3 (Opcional) CAS: derivada simbólica, simplificación, integral indefinida, despeje algebraico

### Fase 6 — Pulido

- [ ] 6.1 Plantilla de reporte: encabezado con título, autor, fecha, logo
- [ ] 6.2 Atajos de teclado y menús nativos de macOS
- [ ] 6.3 Modo claro / oscuro
- [ ] 6.4 Icono de la app
- [ ] 6.5 Manual de usuario breve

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

| Fecha      | Qué se hizo                                                                                                                                                        | Siguiente paso |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- |
| 2026-12-14 | Análisis de viabilidad, decisiones (D1–D10), verificación de licencias y redacción de este plan                                                                    | Fase 0.1       |
| 2026-12-14 | Añadidas D11–D12 (teclado en pantalla, español) y tareas 1.6a–1.6e                                                                                                 | Fase 0.1       |
| 2026-12-14 | Fase 0 completa: git, Electron 45 + Vite 8 + TS 6, vitest/eslint/prettier, empaquetado .app verificado, script de licencias. Separador decimal: punto (confirmado) | 1.1            |
