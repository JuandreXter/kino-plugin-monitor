const DATA_URL = "https://raw.githubusercontent.com/kinotvapp/kino-plugins/main/reliability.json";
const FALLBACK_URL = "https://cdn.jsdelivr.net/gh/kinotvapp/kino-plugins@main/reliability.json";
const STORAGE_KEY = "kino_reliability_data";
const BLOCKLIST_URL = "https://raw.githubusercontent.com/kinotvapp/kino-plugins/main/community-blocklist.json";
const BLOCKLIST_FALLBACK_URL = "https://cdn.jsdelivr.net/gh/kinotvapp/kino-plugins@main/community-blocklist.json";
const BLOCKLIST_STORAGE_KEY = "kino_blocklist_data";
const ITEMS_PER_PAGE = 15;

let memoryCache = null;
let blocklistMemoryCache = null;

function fmtNumber(n) {
  if (n == null || isNaN(n)) return "0";
  if (n >= 1000000) return (n / 1000000).toFixed(1) + "M";
  if (n >= 1000) return (n / 1000).toFixed(1) + "k";
  return String(n);
}

function fmtPercent(p) {
  if (p == null || isNaN(p)) return "—";
  return (p * 100).toFixed(2) + "%";
}

function trendText(trend) {
  if (!trend) return "— Estable";
  const dir = trend.direction || "estable";
  const delta = trend.delta != null ? (trend.delta > 0 ? "+" + trend.delta.toFixed(1) : trend.delta.toFixed(1)) : "";
  if (dir === "mejora") return "↑ Mejora " + delta;
  if (dir === "empeora") return "↓ Empeora " + delta;
  return "— Estable " + delta;
}

function gradeColorRole(grade) {
  if (grade === "A") return "primary";
  if (grade === "B" || grade === "C") return "warning";
  if (grade === "D") return "error";
  return "muted";
}

function reasonLabel(reason, isEn) {
  if (reason === "rules") return isEn ? "Rule violation" : "Incumple reglas";
  if (reason === "broken") return isEn ? "Broken" : "Roto";
  if (reason === "author_request") return isEn ? "Author request" : "Pedido del autor";
  return isEn ? "Blocked" : "Bloqueado";
}

function reasonColorRole(reason) {
  if (reason === "rules") return "error";
  if (reason === "broken") return "warning";
  if (reason === "author_request") return "muted";
  return "muted";
}

async function fetchReliabilityData() {
  const sources = [DATA_URL, FALLBACK_URL];
  for (const url of sources) {
    try {
      const res = await kino.fetch(url);
      if (res && res.ok) {
        const json = res.json();
        if (json && Array.isArray(json.plugins)) {
          return json;
        }
      }
    } catch (_) {}
  }
  return null;
}

async function getStoredData() {
  if (memoryCache && Array.isArray(memoryCache.plugins)) {
    return memoryCache;
  }
  try {
    if (typeof kino !== "undefined" && kino.storage) {
      const stored = await kino.storage.get(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && Array.isArray(parsed.plugins)) {
          memoryCache = parsed;
          return parsed;
        }
      }
    }
  } catch (_) {}
  return null;
}

async function saveStoredData(data) {
  memoryCache = data;
  try {
    if (typeof kino !== "undefined" && kino.storage) {
      await kino.storage.set(STORAGE_KEY, JSON.stringify(data));
    }
  } catch (_) {}
}

async function fetchBlocklistData() {
  const sources = [BLOCKLIST_URL, BLOCKLIST_FALLBACK_URL];
  for (const url of sources) {
    try {
      const res = await kino.fetch(url);
      if (res && res.ok) {
        const json = res.json();
        if (json && Array.isArray(json.entries)) {
          return json;
        }
      }
    } catch (_) {}
  }
  return null;
}

async function getStoredBlocklist() {
  if (blocklistMemoryCache && Array.isArray(blocklistMemoryCache.entries)) {
    return blocklistMemoryCache;
  }
  try {
    if (typeof kino !== "undefined" && kino.storage) {
      const stored = await kino.storage.get(BLOCKLIST_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && Array.isArray(parsed.entries)) {
          blocklistMemoryCache = parsed;
          return parsed;
        }
      }
    }
  } catch (_) {}
  return null;
}

async function saveStoredBlocklist(data) {
  blocklistMemoryCache = data;
  try {
    if (typeof kino !== "undefined" && kino.storage) {
      await kino.storage.set(BLOCKLIST_STORAGE_KEY, JSON.stringify(data));
    }
  } catch (_) {}
}

function filterAndSortBlocklist(entries, { query, reason }) {
  let list = Array.isArray(entries) ? [...entries] : [];

  if (reason) {
    list = list.filter((e) => (e.reason || "") === reason);
  }

  if (query) {
    const q = query.trim().toLowerCase();
    list = list.filter((e) => (e.repo || "").toLowerCase().includes(q));
  }

  list.sort((a, b) => (b.date || "").localeCompare(a.date || ""));

  return list;
}

function filterAndSortPlugins(plugins, { query, grade, sort }) {
  let list = Array.isArray(plugins) ? [...plugins] : [];

  if (grade) {
    list = list.filter((p) => (p.grade || "").toUpperCase() === grade.toUpperCase());
  }

  if (query) {
    const q = query.trim().toLowerCase();
    list = list.filter((p) => {
      const name = (p.name || "").toLowerCase();
      const id = (p.id || "").toLowerCase();
      const addr = (p.address || "").toLowerCase();
      return name.includes(q) || id.includes(q) || addr.includes(q);
    });
  }

  const s = sort || "rank";
  list.sort((a, b) => {
    if (s === "rank") return (b.rank || 0) - (a.rank || 0);
    if (s === "users") return (b.active_users || 0) - (a.active_users || 0);
    if (s === "fail") return (b.fail_rate || 0) - (a.fail_rate || 0);
    if (s === "name") return (a.name || "").localeCompare(b.name || "");
    return 0;
  });

  return list;
}

export async function screen({ state, lang }) {
  const isEn = lang === "en";
  const data = await getStoredData();
  const blocklist = await getStoredBlocklist();

  // VISTA DE PLUGINS BANEADOS/BLOQUEADOS
  if (state.view === "blocked") {
    if (!blocklist && state.loading !== false) {
      return renderBlockedLoading(isEn);
    }
    if (!blocklist && state.error) {
      return renderBlockedError(state.error, isEn);
    }
    return renderBlockedScreen(state, blocklist || { entries: [], overrides: [], updated: null }, isEn);
  }

  // Estado de carga inicial si no hay datos almacenados ni en caché
  if (!data && state.loading !== false) {
    return {
      type: "Scaffold",
      appBar: {
        type: "AppBar",
        dense: true,
        mergeWithKinoBar: true,
        title: "Kino Monitor",
        titleEn: "Kino Monitor",
        leading: {
          type: "IconButton",
          icon: "close",
          labelText: "Cerrar",
          labelTextEn: "Close",
          onPressed: { close: true },
        },
      },
      body: {
        type: "Column",
        padding: 32,
        gap: 16,
        crossAxisAlignment: "center",
        children: [
          {
            type: "CircularProgressIndicator",
            text: isEn ? "Loading reliability metrics..." : "Cargando métricas de popularidad...",
            textEn: "Loading reliability metrics...",
          },
        ],
      },
    };
  }

  // Estado de error si la carga falló y no hay datos previos
  if (!data && state.error) {
    return {
      type: "Scaffold",
      appBar: {
        type: "AppBar",
        dense: true,
        mergeWithKinoBar: true,
        title: "Kino Monitor",
        titleEn: "Kino Monitor",
        leading: {
          type: "IconButton",
          icon: "close",
          labelText: "Cerrar",
          labelTextEn: "Close",
          onPressed: { close: true },
        },
        actions: [
          {
            type: "IconButton",
            icon: "refresh",
            labelText: "Reintentar",
            labelTextEn: "Retry",
            onPressed: "refresh",
          },
        ],
      },
      body: {
        type: "Column",
        padding: 24,
        gap: 16,
        crossAxisAlignment: "center",
        children: [
          {
            type: "Icon",
            name: "error",
            color: "error",
          },
          {
            type: "Text",
            text: state.error,
            style: "h4",
            color: "error",
          },
          {
            type: "ElevatedButton",
            icon: "refresh",
            labelText: isEn ? "Retry" : "Reintentar",
            labelTextEn: "Retry",
            onPressed: "refresh",
          },
        ],
      },
    };
  }

  const safeData = data || { plugins: [], windowDays: 7, generatedAt: Date.now() };
  const allPlugins = safeData.plugins || [];

  // VISTA DE DETALLE: Si hay un plugin seleccionado
  if (state.selectedId) {
    const p = allPlugins.find((item) => item.id === state.selectedId);
    if (!p) {
      return renderNotFound(isEn);
    }
    return renderDetailScreen(p, safeData, isEn);
  }

  // VISTA PRINCIPAL: Lista filtrada y paginada
  return renderListScreen(state, allPlugins, safeData, isEn);
}

function renderNotFound(isEn) {
  return {
    type: "Scaffold",
    appBar: {
      type: "AppBar",
      dense: true,
      mergeWithKinoBar: true,
      title: "Plugin no encontrado",
      titleEn: "Plugin not found",
      leading: {
        type: "IconButton",
        icon: "arrow_back",
        labelText: "Volver",
        labelTextEn: "Back",
        onPressed: "backToList",
      },
    },
    body: {
      type: "Column",
      padding: 24,
      gap: 12,
      children: [
        {
          type: "Text",
          text: isEn ? "Plugin not found in current dataset." : "El plugin seleccionado no existe en el catálogo actual.",
          style: "p",
        },
        {
          type: "ElevatedButton",
          icon: "arrow_back",
          labelText: isEn ? "Back to list" : "Volver a la lista",
          labelTextEn: "Back to list",
          onPressed: "backToList",
        },
      ],
    },
  };
}

function renderDetailScreen(p, data, isEn) {
  const gradeColor = gradeColorRole(p.grade);
  const trend = p.trend || {};
  const fails = Array.isArray(p.top_failures) ? p.top_failures : [];

  const failureNodes = fails.length === 0
    ? [
        {
          type: "Text",
          text: isEn ? "No failures recorded in the analyzed period." : "Sin fallos registrados en el periodo analizado.",
          style: "p",
          color: "muted",
        },
      ]
    : fails.map((f, idx) => ({
        type: "Card",
        key: "fail-" + idx,
        variant: "filled",
        children: [
          {
            type: "Column",
            padding: 12,
            gap: 8,
            children: [
              {
                type: "Row",
                gap: 8,
                crossAxisAlignment: "center",
                children: [
                  {
                    type: "Badge",
                    text: String(f.kind || "error").toUpperCase(),
                  },
                  {
                    type: "Text",
                    text: "Función: " + (f.function || "desconocida"),
                    textEn: "Function: " + (f.function || "unknown"),
                    style: "p",
                    bold: true,
                  },
                ],
              },
              {
                type: "Text",
                text: `${fmtNumber(f.events)} eventos · ${fmtNumber(f.users)} usuarios afectados`,
                textEn: `${fmtNumber(f.events)} events · ${fmtNumber(f.users)} users affected`,
                style: "caption",
                color: "muted",
              },
            ],
          },
        ],
      }));

  return {
    type: "Scaffold",
    appBar: {
      type: "AppBar",
      dense: true,
      mergeWithKinoBar: true,
      title: p.name || p.id,
      titleEn: p.name || p.id,
      leading: {
        type: "IconButton",
        icon: "arrow_back",
        labelText: "Volver",
        labelTextEn: "Back",
        onPressed: "backToList",
      },
      actions: [
        {
          type: "IconButton",
          icon: "close",
          labelText: "Cerrar",
          labelTextEn: "Close",
          onPressed: { close: true },
        },
      ],
    },
    body: {
      type: "SingleChildScrollView",
      children: [
        {
          type: "Column",
          padding: 16,
          gap: 16,
          crossAxisAlignment: "stretch",
          children: [
            // Tarjeta 1: Encabezado del Plugin
            {
              type: "Card",
              variant: "outlined",
              children: [
                {
                  type: "Column",
                  padding: 16,
                  gap: 8,
                  children: [
                    {
                      type: "Row",
                      gap: 8,
                      crossAxisAlignment: "center",
                      children: [
                        {
                          type: "Text",
                          text: p.name || p.id,
                          style: "h2",
                          bold: true,
                        },
                        {
                          type: "Badge",
                          text: "Grade " + (p.grade || "?"),
                        },
                      ],
                    },
                    {
                      type: "Text",
                      text: `ID: ${p.id} · v${p.version || "—"}`,
                      style: "caption",
                      color: "muted",
                    },
                    {
                      type: "Text",
                      text: `Dirección / Repo: ${p.address || p.id}`,
                      textEn: `Address / Repo: ${p.address || p.id}`,
                      style: "caption",
                      color: "muted",
                    },
                  ],
                },
              ],
            },

            // Tarjeta 2: Métricas de Confiabilidad
            {
              type: "Card",
              variant: "outlined",
              children: [
                {
                  type: "Column",
                  padding: 16,
                  gap: 12,
                  crossAxisAlignment: "stretch",
                  children: [
                    {
                      type: "Text",
                      text: isEn ? "Reliability Metrics" : "Métricas de Confiabilidad",
                      style: "h3",
                      bold: true,
                    },
                    {
                      type: "Row",
                      gap: 8,
                      children: [
                        {
                          type: "Column",
                          gap: 4,
                          children: [
                            { type: "Text", text: "Popularidad (Rank)", textEn: "Popularity (Rank)", style: "caption", color: "muted" },
                            { type: "Text", text: p.rank != null ? p.rank.toFixed(1) : "—", style: "h3", bold: true, color: gradeColor },
                          ],
                        },
                        {
                          type: "Column",
                          gap: 4,
                          children: [
                            { type: "Text", text: "Score Confiabilidad", textEn: "Reliability Score", style: "caption", color: "muted" },
                            { type: "Text", text: p.score != null ? p.score.toFixed(1) + "/100" : "—", style: "h3", bold: true },
                          ],
                        },
                      ],
                    },
                    { type: "Divider" },
                    {
                      type: "Row",
                      gap: 8,
                      children: [
                        {
                          type: "Column",
                          gap: 4,
                          children: [
                            { type: "Text", text: "Usuarios Activos", textEn: "Active Users", style: "caption", color: "muted" },
                            { type: "Text", text: fmtNumber(p.active_users), style: "h4", bold: true },
                          ],
                        },
                        {
                          type: "Column",
                          gap: 4,
                          children: [
                            { type: "Text", text: "Usuarios con Fallos", textEn: "Failing Users", style: "caption", color: "muted" },
                            { type: "Text", text: `${fmtNumber(p.users_failing)} (${fmtPercent(p.fail_rate)})`, style: "h4", bold: true, color: p.users_failing > 0 ? "error" : "primary" },
                          ],
                        },
                      ],
                    },
                    { type: "Divider" },
                    {
                      type: "Row",
                      gap: 8,
                      children: [
                        {
                          type: "Column",
                          gap: 4,
                          children: [
                            { type: "Text", text: "Confianza de Datos", textEn: "Data Confidence", style: "caption", color: "muted" },
                            { type: "Text", text: String(p.confidence || "—").toUpperCase(), style: "p", bold: true },
                          ],
                        },
                        {
                          type: "Column",
                          gap: 4,
                          children: [
                            { type: "Text", text: "Tendencia", textEn: "Trend", style: "caption", color: "muted" },
                            { type: "Text", text: trendText(trend), style: "p", bold: true },
                          ],
                        },
                      ],
                    },
                  ],
                },
              ],
            },

            // Tarjeta 3: Top Fallos
            {
              type: "Card",
              variant: "outlined",
              children: [
                {
                  type: "Column",
                  padding: 16,
                  gap: 12,
                  crossAxisAlignment: "stretch",
                  children: [
                    {
                      type: "Text",
                      text: isEn ? `Top Failures (Last ${data.windowDays || 7} days)` : `Top Fallos (Últimos ${data.windowDays || 7} días)`,
                      style: "h3",
                      bold: true,
                    },
                    ...failureNodes,
                  ],
                },
              ],
            },

            // Botón inferior para regresar
            {
              type: "ElevatedButton",
              icon: "arrow_back",
              labelText: isEn ? "Back to list" : "Volver al listado",
              labelTextEn: "Back to list",
              onPressed: "backToList",
            },
          ],
        },
      ],
    },
  };
}

function renderBlockedLoading(isEn) {
  return {
    type: "Scaffold",
    appBar: {
      type: "AppBar",
      dense: true,
      mergeWithKinoBar: true,
      title: "Plugins Baneados",
      titleEn: "Banned Plugins",
      leading: {
        type: "IconButton",
        icon: "arrow_back",
        labelText: "Volver",
        labelTextEn: "Back",
        onPressed: "toggleView",
      },
    },
    body: {
      type: "Column",
      padding: 32,
      gap: 16,
      crossAxisAlignment: "center",
      children: [
        {
          type: "CircularProgressIndicator",
          text: isEn ? "Loading blocklist..." : "Cargando lista de baneados...",
          textEn: "Loading blocklist...",
        },
      ],
    },
  };
}

function renderBlockedError(error, isEn) {
  return {
    type: "Scaffold",
    appBar: {
      type: "AppBar",
      dense: true,
      mergeWithKinoBar: true,
      title: "Plugins Baneados",
      titleEn: "Banned Plugins",
      leading: {
        type: "IconButton",
        icon: "arrow_back",
        labelText: "Volver",
        labelTextEn: "Back",
        onPressed: "toggleView",
      },
      actions: [
        {
          type: "IconButton",
          icon: "refresh",
          labelText: "Reintentar",
          labelTextEn: "Retry",
          onPressed: "refresh",
        },
      ],
    },
    body: {
      type: "Column",
      padding: 24,
      gap: 16,
      crossAxisAlignment: "center",
      children: [
        { type: "Icon", name: "error", color: "error" },
        { type: "Text", text: error, style: "h4", color: "error" },
        {
          type: "ElevatedButton",
          icon: "refresh",
          labelText: isEn ? "Retry" : "Reintentar",
          labelTextEn: "Retry",
          onPressed: "refresh",
        },
      ],
    },
  };
}

function renderBlockedScreen(state, blocklist, isEn) {
  const currentQuery = state.blockedQuery || "";
  const currentReason = state.blockedReason || "";
  const entries = Array.isArray(blocklist.entries) ? blocklist.entries : [];
  const overrides = Array.isArray(blocklist.overrides) ? blocklist.overrides : [];

  const filtered = filterAndSortBlocklist(entries, {
    query: currentQuery,
    reason: currentReason,
  });

  const reasonButtons = [
    { label: isEn ? "All" : "Todos", labelEs: "Todos", reason: "" },
    { label: isEn ? "Rules" : "Reglas", labelEs: "Reglas", reason: "rules" },
    { label: isEn ? "Broken" : "Rotos", labelEs: "Rotos", reason: "broken" },
    { label: isEn ? "Author req." : "Pedido autor", labelEs: "Pedido autor", reason: "author_request" },
  ].map((btn) => ({
    type: currentReason === btn.reason ? "ElevatedButton" : "TextButton",
    labelText: btn.labelEs,
    labelTextEn: btn.label,
    onPressed: "setBlockedReason",
    arg: btn.reason,
  }));

  const entryCards = filtered.map((e, idx) => ({
    type: "Card",
    key: "ban-" + idx + "-" + (e.repo || ""),
    variant: "outlined",
    children: [
      {
        type: "Column",
        padding: 12,
        gap: 6,
        crossAxisAlignment: "stretch",
        children: [
          {
            type: "Row",
            gap: 8,
            crossAxisAlignment: "center",
            children: [
              {
                type: "Text",
                text: e.repo || "—",
                style: "h4",
                bold: true,
                maxLines: 1,
              },
              {
                type: "Badge",
                text: reasonLabel(e.reason, false).toUpperCase(),
                color: reasonColorRole(e.reason),
              },
            ],
          },
          {
            type: "Text",
            text: isEn
              ? `Reason: ${reasonLabel(e.reason, true)} · ${e.date || "—"}`
              : `Motivo: ${reasonLabel(e.reason, false)} · ${e.date || "—"}`,
            style: "caption",
            color: "muted",
          },
          ...(e.ref
            ? [
                {
                  type: "Text",
                  text: isEn ? `Reference: ${e.ref}` : `Referencia: ${e.ref}`,
                  style: "caption",
                  color: "muted",
                  maxLines: 1,
                },
              ]
            : []),
        ],
      },
    ],
  }));

  const overrideCards = overrides.map((o, idx) => ({
    type: "Card",
    key: "ovr-" + idx + "-" + (o.repo || ""),
    variant: "filled",
    children: [
      {
        type: "Row",
        padding: 12,
        gap: 8,
        crossAxisAlignment: "center",
        children: [
          { type: "Icon", name: "visibility_off", color: "warning" },
          {
            type: "Text",
            text: o.repo || "—",
            style: "p",
            bold: true,
            maxLines: 1,
          },
          {
            type: "Badge",
            text: o.adult ? (isEn ? "ADULT" : "ADULTO") : (isEn ? "FLAGGED" : "MARCADO"),
            color: "warning",
          },
        ],
      },
    ],
  }));

  return {
    type: "Scaffold",
    appBar: {
      type: "AppBar",
      dense: true,
      mergeWithKinoBar: true,
      title: "Plugins Baneados",
      titleEn: "Banned Plugins",
      leading: {
        type: "IconButton",
        icon: "arrow_back",
        labelText: "Volver",
        labelTextEn: "Back",
        onPressed: "toggleView",
      },
      actions: [
        {
          type: "IconButton",
          icon: "refresh",
          labelText: "Actualizar",
          labelTextEn: "Refresh",
          onPressed: "refresh",
        },
      ],
    },
    body: {
      type: "SingleChildScrollView",
      children: [
        {
          type: "Column",
          padding: 16,
          gap: 12,
          crossAxisAlignment: "stretch",
          children: [
            {
              type: "Card",
              variant: "filled",
              children: [
                {
                  type: "Column",
                  padding: 12,
                  gap: 4,
                  children: [
                    {
                      type: "Row",
                      gap: 8,
                      crossAxisAlignment: "center",
                      children: [
                        { type: "Icon", name: "block", color: "error" },
                        {
                          type: "Text",
                          text: isEn
                            ? `${entries.length} blocked repos · ${overrides.length} content overrides`
                            : `${entries.length} repos bloqueados · ${overrides.length} overrides de contenido`,
                          style: "label",
                          bold: true,
                        },
                      ],
                    },
                    {
                      type: "Text",
                      text: isEn
                        ? `Matching: ${filtered.length} entries${blocklist.updated ? " · Updated " + blocklist.updated : ""}`
                        : `Filtrados: ${filtered.length} entradas${blocklist.updated ? " · Actualizado " + blocklist.updated : ""}`,
                      style: "caption",
                      color: "muted",
                    },
                  ],
                },
              ],
            },
            {
              type: "TextField",
              key: "blockedSearchInput",
              kind: "search",
              value: currentQuery,
              labelText: isEn ? "Search repo..." : "Buscar repositorio...",
              labelTextEn: "Search repo...",
              onSubmitted: "onBlockedSearch",
              trailingIcon: "search",
              trailingLabel: "Buscar",
              trailingLabelEn: "Search",
              onTrailingTap: "onBlockedSearch",
            },
            ...(currentQuery
              ? [
                  {
                    type: "Row",
                    gap: 8,
                    crossAxisAlignment: "center",
                    children: [
                      {
                        type: "Text",
                        text: `Filtro activo: "${currentQuery}"`,
                        style: "caption",
                        color: "primary",
                      },
                      {
                        type: "TextButton",
                        labelText: "Limpiar búsqueda",
                        labelTextEn: "Clear search",
                        onPressed: "clearBlockedSearch",
                      },
                    ],
                  },
                ]
              : []),
            {
              type: "Column",
              gap: 4,
              children: [
                {
                  type: "Text",
                  text: isEn ? "Filter by reason:" : "Filtrar por motivo:",
                  style: "caption",
                  color: "muted",
                },
                {
                  type: "Row",
                  gap: 8,
                  children: reasonButtons,
                },
              ],
            },
            { type: "Divider" },
            ...(entryCards.length > 0
              ? entryCards
              : [
                  {
                    type: "Column",
                    padding: 32,
                    gap: 8,
                    crossAxisAlignment: "center",
                    children: [
                      { type: "Icon", name: "info", color: "muted" },
                      {
                        type: "Text",
                        text: isEn ? "No blocked plugins match the criteria." : "No hay plugins baneados con estos filtros.",
                        style: "p",
                        color: "muted",
                      },
                    ],
                  },
                ]),
            ...(overrideCards.length > 0
              ? [
                  { type: "Divider" },
                  {
                    type: "Text",
                    text: isEn ? "Content overrides" : "Overrides de contenido",
                    style: "h4",
                    bold: true,
                  },
                  {
                    type: "Text",
                    text: isEn
                      ? "Not blocked, but flagged for content (e.g. adult)."
                      : "No bloqueados, pero marcados por contenido (ej. adulto).",
                    style: "caption",
                    color: "muted",
                  },
                  ...overrideCards,
                ]
              : []),
          ],
        },
      ],
    },
  };
}

function renderListScreen(state, allPlugins, data, isEn) {
  const currentGrade = state.grade || "";
  const currentSort = state.sort || "rank";
  const currentQuery = state.query || "";

  const filtered = filterAndSortPlugins(allPlugins, {
    query: currentQuery,
    grade: currentGrade,
    sort: currentSort,
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const currentPage = Math.min(Math.max(0, state.page || 0), totalPages - 1);
  const startIdx = currentPage * ITEMS_PER_PAGE;
  const pageItems = filtered.slice(startIdx, startIdx + ITEMS_PER_PAGE);

  // Chips o botones de filtro por Calificación
  const gradeButtons = [
    { label: "Todos", grade: "" },
    { label: "Grade A", grade: "A" },
    { label: "Grade B", grade: "B" },
    { label: "Grade C", grade: "C" },
    { label: "Grade D", grade: "D" },
  ].map((btn) => ({
    type: currentGrade === btn.grade ? "ElevatedButton" : "TextButton",
    labelText: btn.label,
    labelTextEn: btn.label,
    onPressed: "setGrade",
    arg: btn.grade,
  }));

  // Chips o botones de ordenación
  const sortButtons = [
    { label: "Popularidad", sort: "rank" },
    { label: "Usuarios", sort: "users" },
    { label: "Mayor Fallo", sort: "fail" },
    { label: "Nombre", sort: "name" },
  ].map((btn) => ({
    type: currentSort === btn.sort ? "ElevatedButton" : "TextButton",
    labelText: btn.label,
    labelTextEn: btn.label,
    onPressed: "setSort",
    arg: btn.sort,
  }));

  // Renderizar las filas de los plugins actuales
  const pluginCards = pageItems.map((p, idx) => {
    const globalRank = startIdx + idx + 1;
    const gradeColor = gradeColorRole(p.grade);
    const trend = p.trend || {};

    return {
      type: "Card",
      key: "card-" + p.id,
      variant: "outlined",
      onTap: "selectPlugin",
      arg: p.id,
      children: [
        {
          type: "Column",
          padding: 12,
          gap: 8,
          crossAxisAlignment: "stretch",
          children: [
            // Fila superior: Rank + Nombre + Badge
            {
              type: "Row",
              gap: 8,
              crossAxisAlignment: "center",
              children: [
                {
                  type: "Text",
                  text: `#${globalRank}`,
                  style: "h4",
                  bold: true,
                  color: "muted",
                },
                {
                  type: "Text",
                  text: p.name || p.id,
                  style: "h4",
                  bold: true,
                  maxLines: 1,
                },
                {
                  type: "Badge",
                  text: p.grade || "?",
                },
              ],
            },
            // Fila intermedia: ID/repo + version
            {
              type: "Text",
              text: `${p.address || p.id} · v${p.version || "—"}`,
              style: "caption",
              color: "muted",
            },
            // Fila inferior: Score, Usuarios, Fallos, Tendencia
            {
              type: "Row",
              gap: 12,
              crossAxisAlignment: "center",
              children: [
                {
                  type: "Text",
                  text: `Score: ${p.score != null ? p.score.toFixed(1) : "—"}`,
                  style: "label",
                  bold: true,
                  color: gradeColor,
                },
                {
                  type: "Text",
                  text: `${fmtNumber(p.active_users)} usu.`,
                  style: "label",
                  color: "muted",
                },
                {
                  type: "Text",
                  text: `Fallo: ${fmtPercent(p.fail_rate)}`,
                  style: "label",
                  color: p.fail_rate > 0.05 ? "error" : "muted",
                },
                {
                  type: "Text",
                  text: trendText(trend),
                  style: "label",
                  color: "muted",
                },
              ],
            },
          ],
        },
      ],
    };
  });

  return {
    type: "Scaffold",
    appBar: {
      type: "AppBar",
      dense: true,
      mergeWithKinoBar: true,
      title: "Kino Monitor",
      titleEn: "Kino Monitor",
      leading: {
        type: "IconButton",
        icon: "close",
        labelText: "Cerrar",
        labelTextEn: "Close",
        onPressed: { close: true },
      },
      actions: [
        {
          type: "IconButton",
          icon: "block",
          labelText: "Plugins baneados",
          labelTextEn: "Banned plugins",
          onPressed: "toggleView",
        },
        {
          type: "IconButton",
          icon: "refresh",
          labelText: "Actualizar",
          labelTextEn: "Refresh",
          onPressed: "refresh",
        },
      ],
    },
    body: {
      type: "SingleChildScrollView",
      children: [
        {
          type: "Column",
          padding: 16,
          gap: 12,
          crossAxisAlignment: "stretch",
          children: [
            // Cabecera Resumen General
            {
              type: "Card",
              variant: "filled",
              children: [
                {
                  type: "Column",
                  padding: 12,
                  gap: 4,
                  children: [
                    {
                      type: "Row",
                      gap: 8,
                      crossAxisAlignment: "center",
                      children: [
                        {
                          type: "Icon",
                          name: "bolt",
                          color: "primary",
                        },
                        {
                          type: "Text",
                          text: `${allPlugins.length} plugins analizados · Ventana de ${data.windowDays || 7} días`,
                          textEn: `${allPlugins.length} plugins monitored · ${data.windowDays || 7} days window`,
                          style: "label",
                          bold: true,
                        },
                      ],
                    },
                    {
                      type: "Text",
                      text: `Filtrados: ${filtered.length} plugins | Toca cualquier tarjeta para ver métricas completas y fallos.`,
                      textEn: `Matching: ${filtered.length} plugins | Tap any card for full metrics and failures.`,
                      style: "caption",
                      color: "muted",
                    },
                  ],
                },
              ],
            },

            // Buscador
            {
              type: "TextField",
              key: "searchInput",
              kind: "search",
              value: currentQuery,
              labelText: isEn ? "Search plugin..." : "Buscar plugin por nombre o id...",
              labelTextEn: "Search plugin...",
              onSubmitted: "onSearch",
              trailingIcon: "search",
              trailingLabel: "Buscar",
              trailingLabelEn: "Search",
              onTrailingTap: "onSearch",
            },

            // Botón para limpiar filtro si hay búsqueda activa
            ...(currentQuery
              ? [
                  {
                    type: "Row",
                    gap: 8,
                    crossAxisAlignment: "center",
                    children: [
                      {
                        type: "Text",
                        text: `Filtro activo: "${currentQuery}"`,
                        style: "caption",
                        color: "primary",
                      },
                      {
                        type: "TextButton",
                        labelText: "Limpiar búsqueda",
                        labelTextEn: "Clear search",
                        onPressed: "clearSearch",
                      },
                    ],
                  },
                ]
              : []),

            // Filtro por Calificación (Grade)
            {
              type: "Column",
              gap: 4,
              children: [
                {
                  type: "Text",
                  text: isEn ? "Filter by Grade:" : "Filtrar por Calificación:",
                  style: "caption",
                  color: "muted",
                },
                {
                  type: "Row",
                  gap: 8,
                  children: gradeButtons,
                },
              ],
            },

            // Ordenación
            {
              type: "Column",
              gap: 4,
              children: [
                {
                  type: "Text",
                  text: isEn ? "Sort by:" : "Ordenar por:",
                  style: "caption",
                  color: "muted",
                },
                {
                  type: "Row",
                  gap: 8,
                  children: sortButtons,
                },
              ],
            },

            { type: "Divider" },

            // Tarjetas de plugins
            ...(pageItems.length > 0
              ? pluginCards
              : [
                  {
                    type: "Column",
                    padding: 32,
                    gap: 8,
                    crossAxisAlignment: "center",
                    children: [
                      { type: "Icon", name: "info", color: "muted" },
                      {
                        type: "Text",
                        text: isEn ? "No plugins match the criteria." : "No se encontraron plugins con estos filtros.",
                        style: "p",
                        color: "muted",
                      },
                    ],
                  },
                ]),

            // Controles de Paginación
            {
              type: "Row",
              gap: 8,
              crossAxisAlignment: "center",
              children: [
                {
                  type: "ElevatedButton",
                  icon: "arrow_back",
                  labelText: isEn ? "Prev" : "Anterior",
                  labelTextEn: "Prev",
                  onPressed: "prevPage",
                  enabled: currentPage > 0,
                },
                {
                  type: "Text",
                  text: `Pág. ${currentPage + 1} / ${totalPages}`,
                  textEn: `Page ${currentPage + 1} / ${totalPages}`,
                  style: "label",
                  bold: true,
                },
                {
                  type: "ElevatedButton",
                  icon: "arrow_forward",
                  labelText: isEn ? "Next" : "Siguiente",
                  labelTextEn: "Next",
                  onPressed: "nextPage",
                  enabled: currentPage < totalPages - 1,
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

export async function screenEvent({ name, arg, state, lang }) {
  const isEn = lang === "en";

  // Evento reservado "open": Carga inicial de datos
  if (name === "open") {
    const [data, blocklist] = await Promise.all([fetchReliabilityData(), fetchBlocklistData()]);
    if (blocklist) {
      await saveStoredBlocklist(blocklist);
    }
    if (!data) {
      return {
        state: {
          loading: false,
          error: isEn
            ? "Could not fetch reliability metrics. Please check your connection."
            : "No se pudieron obtener las métricas de confiabilidad. Comprueba tu conexión.",
        },
      };
    }
    await saveStoredData(data);
    return {
      state: {
        loading: false,
        error: null,
        page: 0,
        query: "",
        grade: "",
        sort: "rank",
        selectedId: null,
        view: "reliability",
        blockedQuery: "",
        blockedReason: "",
        lastUpdated: Date.now(),
      },
    };
  }

  // Evento "refresh": Recargar datos (de la vista activa)
  if (name === "refresh") {
    if (state.view === "blocked") {
      const blocklist = await fetchBlocklistData();
      if (!blocklist) {
        return {
          toast: isEn ? "Failed to refresh blocklist" : "Error al actualizar la lista de baneados",
        };
      }
      await saveStoredBlocklist(blocklist);
      return {
        state: { error: null, lastUpdated: Date.now() },
        toast: isEn ? "Blocklist updated" : "Lista de baneados actualizada",
      };
    }
    const data = await fetchReliabilityData();
    if (!data) {
      return {
        toast: isEn ? "Failed to refresh data" : "Error al actualizar los datos",
      };
    }
    await saveStoredData(data);
    return {
      state: {
        error: null,
        lastUpdated: Date.now(),
      },
      toast: isEn ? "Metrics updated" : "Métricas actualizadas",
    };
  }

  // Evento "toggleView": Cambiar entre confiabilidad y plugins baneados
  if (name === "toggleView") {
    const nextView = state.view === "blocked" ? "reliability" : "blocked";
    const patch = { view: nextView, error: null };
    const existingBlocklist = nextView === "blocked" ? await getStoredBlocklist() : null;
    if (nextView === "blocked" && !existingBlocklist) {
      const blocklist = await fetchBlocklistData();
      if (blocklist) {
        await saveStoredBlocklist(blocklist);
      } else {
        patch.error = isEn
          ? "Could not fetch the blocklist. Please check your connection."
          : "No se pudo obtener la lista de baneados. Comprueba tu conexión.";
      }
    }
    return { state: patch };
  }

  // Evento "onBlockedSearch": Búsqueda por texto en baneados
  if (name === "onBlockedSearch") {
    const text = String((state.inputs && state.inputs.blockedSearchInput) || "").trim();
    return {
      state: { blockedQuery: text },
    };
  }

  // Evento "clearBlockedSearch": Limpiar búsqueda de baneados
  if (name === "clearBlockedSearch") {
    return {
      state: { blockedQuery: "" },
    };
  }

  // Evento "setBlockedReason": Filtrar baneados por motivo
  if (name === "setBlockedReason") {
    return {
      state: { blockedReason: arg || "" },
    };
  }

  // Evento "onSearch": Búsqueda por texto
  if (name === "onSearch") {
    const text = String((state.inputs && state.inputs.searchInput) || "").trim();
    return {
      state: {
        query: text,
        page: 0,
      },
    };
  }

  // Evento "clearSearch": Limpiar búsqueda
  if (name === "clearSearch") {
    return {
      state: {
        query: "",
        page: 0,
      },
    };
  }

  // Evento "setGrade": Filtrar por calificación
  if (name === "setGrade") {
    return {
      state: {
        grade: arg || "",
        page: 0,
      },
    };
  }

  // Evento "setSort": Cambiar orden
  if (name === "setSort") {
    return {
      state: {
        sort: arg || "rank",
        page: 0,
      },
    };
  }

  // Eventos de Paginación
  if (name === "nextPage") {
    const p = (state.page || 0) + 1;
    return {
      state: { page: p },
    };
  }

  if (name === "prevPage") {
    const p = Math.max(0, (state.page || 0) - 1);
    return {
      state: { page: p },
    };
  }

  // Navegación a Detalle
  if (name === "selectPlugin") {
    return {
      state: {
        selectedId: arg,
      },
    };
  }

  // Volver al listado
  if (name === "backToList") {
    return {
      state: {
        selectedId: null,
      },
    };
  }

  return null;
}
