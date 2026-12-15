# Calculadora Gráfica

Calculadora científica y graficadora para macOS, en español, pensada para entregar el trabajo en **Word**, **Excel** o **PDF**.

![Ícono](build/icon.png)

**Página y descarga:** https://gerardohmx.github.io/caluladora-graph-math/

## Qué incluye

- **Cálculo** con escritura natural, fracciones exactas, variables, matrices, vectores, complejos y probabilidad.
- **Gráficas** de funciones, paramétricas y polares, con deslizadores, raíces, extremos, intersecciones, derivadas, integrales y límites.
- **Álgebra**: ecuaciones, sistemas con pasos, inecuaciones, solver de fórmulas, matrices, sucesiones, cónicas, cálculo simbólico y base N.
- **Estadística**: descriptiva, regresiones, gráficos, distribuciones, intervalos y contrastes, simulación e importación de CSV/Excel.
- **Geometría**: espacio 3D y construcciones interactivas en el plano.
- **Hoja** de cálculo con fórmulas que se exportan a Excel.
- **Herramientas**: finanzas, constantes físicas y conversión de unidades.
- **Cuaderno** de trabajo exportable a Word (ecuaciones editables), Excel (fórmulas reales) y PDF.

Consulta el [manual de usuario](docs/MANUAL.md) y el [plan del proyecto](PLAN.md).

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

La app no está notarizada por Apple: la primera vez hay que autorizarla en Ajustes del Sistema → Privacidad y seguridad → «Abrir igualmente» (ver `build/LEEME.txt`, que va dentro del .dmg).

## Licencia

MIT. Las licencias de las dependencias se recopilan en `THIRD_PARTY_NOTICES.txt` al empaquetar.
