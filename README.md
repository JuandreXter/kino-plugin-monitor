# Kino Monitor

Plugin con pantalla interactiva (`screen`) para **Kino** (Android TV y Móvil) que monitoriza en tiempo real la popularidad, confiabilidad, calificaciones y métricas de rendimiento de todo el ecosistema de plugins de Kino.

Consume directamente los datos oficiales de `reliability.json` y `community-blocklist.json` de Kino.

## Características

- **Catálogo completo de plugins**: Métricas detalladas de más de 200 plugins de Kino.
- **Plugins baneados**: Pantalla dedicada que lista los repos bloqueados por la comunidad (`community-blocklist.json`), con motivo (reglas, roto, pedido del autor), fecha y referencia opcional, además de los overrides de contenido (ej. adulto). Búsqueda por repo y filtro por motivo. Se accede con el botón de la barra superior.
- **Métricas completas por plugin**:
  - Posición de popularidad (Rank)
  - Puntuación de confiabilidad (Score / 100)
  - Calificación oficial (Grade A, B, C, D)
  - Nivel de confianza de datos (alta, media, baja)
  - Usuarios activos totales y usuarios experimentando fallos
  - Tasa de fallo porcentual
  - Tendencia de estabilidad (mejora, empeora, estable) con delta
  - **Top de fallos detallados**: desglose por tipo de error (`timeout`, `network`, `load`, `runtime`), función afectada y usuarios impactados
- **Búsqueda en vivo**: Búsqueda por nombre de plugin, ID o repositorio
- **Filtros rápidos**: Filtrado por calificación Grade (A, B, C, D o Todos)
- **Ordenación dinámica**: Por popularidad (Rank), número de usuarios activos, mayor tasa de fallo y orden alfabético
- **Paginación optimizada**: Navegación fluida respetando el presupuesto estricto de nodos de la app
- **Soporte TV y Móvil**: Adaptado para mando a distancia en Android TV y control táctil en teléfonos y tablets
- **Barra nativa unificada**: Integración con `mergeWithKinoBar` (apiVersion 19)

## Instalación en Kino

1. En la app Kino, ve a **Ajustes** ▸ **Plugins** ▸ **Instalar**.
2. Introduce la dirección del repositorio:
   ```text
   JuanDEVYT/kino-plugin-monitor
   ```
3. Pulsa en **Instalar**.
4. Accede a **Kino Monitor** desde la barra lateral de navegación o desde los ajustes del plugin.

## Estructura

- `kino-plugin.json`: Manifiesto del plugin (`screen`, `apiVersion: 14`, `enhancements: {"19": ...}`).
- `plugin.js`: Lógica de obtención (`kino.fetch`), almacenamiento optimizado (`kino.storage`) y renderizado del árbol de interfaz declarativa.
