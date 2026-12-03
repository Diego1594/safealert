"use strict";
/* ============ UTILIDADES ============ */
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

async function api(path, { method = "GET", body } = {}) {
  const res = await fetch("/api" + path, {
    method,
    credentials: "same-origin",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && S.user && !path.startsWith("/auth/")) {
      S.user = null;
      go("login");
    }
    throw Object.assign(new Error(data.error || "Error del servidor"), {
      status: res.status,
    });
  }
  return data;
}

const hav = (a, b) => {
  const R = 6371000,
    r = (x) => (x * Math.PI) / 180,
    dLat = r(b.lat - a.lat),
    dLng = r(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const dist = (m) =>
  m >= 1000
    ? (m / 1000).toFixed(1).replace(/\.0$/, "") + " km"
    : Math.round(m) + " m";
const walk = (m) => Math.max(1, Math.round(m / 75));
const when = (d) =>
  new Date(d).toLocaleString("es-PE", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "short",
  });
const ago = (d) => {
  const m = Math.floor((Date.now() - new Date(d)) / 60000);
  return m < 1
    ? "ahora"
    : m < 60
      ? `hace ${m} min`
      : m < 1440
        ? `hace ${Math.floor(m / 60)} h`
        : `hace ${Math.floor(m / 1440)} d`;
};
const badge = (c, t) => `<span class="badge bg-${c}">${esc(t)}</span>`;
const opts = (o, sel) =>
  Object.entries(o)
    .map(
      ([k, v]) =>
        `<option value="${k}" ${k === sel ? "selected" : ""}>${esc(Array.isArray(v) ? v[0] : v)}</option>`,
    )
    .join("");

/* ============ CATÁLOGOS ============ */
const LV = {
  critico: ["Emergencia", "red", 3, "#b72b40"],
  alto: ["Riesgo alto", "orange", 2, "#c84c05"],
  medio: ["Precaución", "yellow", 1, "#8a5a00"],
  info: ["Informativo", "blue", 0, "#1f6f95"],
};
const KIND = {
  huaico: "Huaico",
  sismo: "Sismo",
  inundacion: "Inundación",
  lluvia: "Lluvia intensa",
  gas: "Fuga de gas",
  incendio: "Incendio",
  otro: "Otra emergencia",
};
const ICON = {
  huaico: "🌊",
  sismo: "🌍",
  inundacion: "💧",
  lluvia: "🌧️",
  gas: "⚠️",
  incendio: "🔥",
  otro: "🚨",
};
const RT = {
  bloqueo: "Bloqueo de vía",
  derrumbe: "Derrumbe",
  inundacion: "Inundación",
  heridos: "Heridos",
  incendio: "Incendio",
  otro: "Otro",
};
const ESTADO = {
  a_salvo: ["green", "A salvo"],
  evacuando: ["orange", "Evacuando"],
  sin_confirmar: ["yellow", "Sin confirmar"],
};
const REP = {
  pendiente: ["yellow", "Pendiente"],
  revision: ["blue", "En revisión"],
  verificado: ["green", "Verificado"],
  rechazado: ["gray", "Rechazado"],
};
const ROLE = {
  residente: "Residente",
  visitante: "Visitante",
  serenazgo: "Serenazgo",
};
const NAV = {
  residente: [
    ["dashboard", "Inicio"],
    ["alertas", "Alertas"],
    ["mapa", "Mapa y ruta"],
    ["refugios", "Refugios"],
    ["familia", "Familia"],
    ["reportar", "Reportar"],
    ["sos", "SOS"],
  ],
  visitante: [
    ["dashboard", "Inicio"],
    ["alertas", "Alertas"],
    ["mapa", "Mapa y ruta"],
    ["refugios", "Refugios"],
    ["familia", "Familia"],
    ["reportar", "Reportar"],
    ["sos", "SOS"],
  ],
  serenazgo: [
    ["dashboard", "Panel operativo"],
    ["mapa", "Mapa táctico"],
    ["alertas", "Alertas"],
    ["triaje", "Triaje de reportes"],
    ["sos", "SOS / Rescate"],
    ["refugios", "Refugios"],
    ["stats", "Estadísticas"],
  ],
};

/* ============ ESTADO ============ */
const S = {
  config: {},
  user: null,
  view: "login",
  page: "dashboard",
  loaded: false,
  alerts: [],
  reports: [],
  shelters: [],
  sos: [],
  mySos: null,
  stats: null,
  family: { linked: [], incoming: [], outgoing: [] },
  tab: {},
  pos: null,
  routeTo: null,
  pick: null,
};
const MAPS = [];
const isSz = () => S.user?.rol === "serenazgo";
const here = () =>
  S.pos ||
  (S.user?.ubicacion?.lat != null ? S.user.ubicacion : null) ||
  S.config.defaultCenter || { lat: -12.0262, lng: -76.9051 };
const act = () => S.alerts.filter((a) => a.estado === "activa");
const topAlert = () =>
  [...act()].sort(
    (a, b) =>
      LV[b.nivel][2] - LV[a.nivel][2] ||
      new Date(b.createdAt) - new Date(a.createdAt),
  )[0];
const okShelters = () =>
  S.shelters
    .filter((s) => !s.cerrado && s.ocupacion < s.capacidad)
    .map((s) => ({ ...s, d: hav(here(), s) }))
    .sort((a, b) => a.d - b.d);
const shBadge = (s) =>
  s.cerrado
    ? ["gray", "Cerrado"]
    : s.ocupacion >= s.capacidad
      ? ["red", "Lleno"]
      : s.ocupacion / s.capacidad >= 0.7
        ? ["orange", "Casi lleno"]
        : ["green", "Disponible"];
const lvBadge = (l) => badge(LV[l][1], "● " + LV[l][0].toUpperCase());

/* ============ CARGA DE DATOS (MongoDB vía API) ============ */
async function loadAll() {
  const [a, r, s] = await Promise.all([
    api("/alerts"),
    api("/reports"),
    api("/shelters"),
  ]);
  S.alerts = a.alerts;
  S.reports = r.reports;
  S.shelters = s.shelters;
  if (isSz()) {
    [S.sos, S.stats] = await Promise.all([
      api("/sos").then((x) => x.sos),
      api("/stats"),
    ]);
  } else {
    [S.family, S.mySos] = await Promise.all([
      api("/family"),
      api("/sos/mine").then((x) => x.sos),
    ]);
  }
  S.loaded = true;
}
async function refresh() {
  try {
    await loadAll();
    render();
  } catch (e) {
    toast(e.message, "err");
  }
}
async function softRefresh() {
  try {
    await loadAll();
  } catch {
    return;
  }
  const t = document.activeElement;
  if ((t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) || $("#modal").open)
    return; // no pisar lo que la persona escribe
  render();
}

/* ============ UI BASE ============ */
function toast(m, t = "") {
  const e = document.createElement("div");
  e.className = "toast " + t;
  e.textContent = m;
  $("#toasts").append(e);
  setTimeout(() => e.remove(), 5000);
}
function modal(title, html) {
  const d = $("#modal");
  d.innerHTML = `<div class="md"><h3 id="modal-title">${esc(title)}</h3>${html}</div>`;
  if (!d.open) d.showModal();
}
const closeModal = () => {
  const d = $("#modal");
  if (d.open) d.close();
};
const go = (p) => {
  const h = "#/" + p;
  if (location.hash === h) route();
  else location.hash = h;
};
const formErr = (f, m) => {
  const p = $(".form-err", f);
  if (p) {
    p.textContent = m || "";
    p.hidden = !m;
  }
};
async function submit(f, fn) {
  const btn = $("[type=submit]", f);
  formErr(f, "");
  if (btn) btn.disabled = true;
  try {
    await fn();
  } catch (e) {
    formErr(f, e.message);
  } finally {
    if (btn) btn.disabled = false;
  }
}
const kpi = (ic, bg, v, l, sub, col = "") =>
  `<div class="card kpi"><div class="ic" style="background:${bg}" aria-hidden="true">${ic}</div><div class="v ${col}">${v}</div><div class="l">${l}</div>${sub ? `<div class="xs muted">${sub}</div>` : ""}</div>`;
const tabsHTML = (key, list, def) => {
  const cur = S.tab[key] || def;
  return `<div class="tabs" role="group">${list.map(([v, l]) => `<button class="tab ${cur === v ? "on" : ""}" aria-pressed="${cur === v}" data-a="tab" data-k="${key}" data-v="${v}">${l}</button>`).join("")}</div>`;
};
const bar = (s) =>
  `<div class="prog" role="img" aria-label="${s.ocupacion} de ${s.capacidad}"><i style="width:${Math.min(100, (s.ocupacion / s.capacidad) * 100)}%;background:${s.ocupacion >= s.capacidad ? "#b72b40" : s.ocupacion / s.capacidad >= 0.7 ? "#c84c05" : "#17714f"}"></i></div>`;

/* ============ MAPAS (Leaflet + OpenStreetMap, sin clave ni cuenta) ============ */
const maps = [];
let pickMarker;
function mapBox(
  layers,
  { route = false, pick = false, cls = "", label = "Mapa interactivo" } = {},
) {
  const id = "map" + (MAPS.length + 1);
  MAPS.push({ id, layers, route, pick });
  return `<div class="gmap ${cls}" id="${id}" role="region" aria-label="${esc(label)}"><p class="muted sm">Cargando mapa…</p></div>`;
}
function initMaps() {
  maps.splice(0).forEach((m) => {
    try {
      m.remove();
    } catch {
      /* el contenedor ya no existe */
    }
  });
  if (!MAPS.length) return;
  if (typeof L === "undefined") {
    MAPS.forEach((m) => {
      const el = document.getElementById(m.id);
      if (el)
        el.innerHTML =
          '<p class="sm">No se pudo cargar el mapa. Revisa tu conexión a internet.</p>';
    });
    return;
  }
  MAPS.forEach(buildMap);
}
const pinIcon = (bg, txt) =>
  L.divIcon({
    className: "",
    html: `<span class="pin" style="background:${bg}">${esc(txt)}</span>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
function buildMap(cfg) {
  const el = document.getElementById(cfg.id);
  if (!el) return;
  el.innerHTML = "";
  const c = here(),
    layers = new Set(cfg.layers),
    bounds = L.latLngBounds([[c.lat, c.lng]]);
  const map = L.map(el, { center: [c.lat, c.lng], zoom: 15 });
  maps.push(map);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(map);
  const pin = (pos, bg, txt, title) => {
    L.marker([pos.lat, pos.lng], {
      icon: pinIcon(bg, txt),
      title,
      keyboard: true,
    })
      .addTo(map)
      .bindTooltip(title);
    bounds.extend([pos.lat, pos.lng]);
  };
  if (layers.has("me")) pin(c, "#1f6f95", "Tú", "Tu ubicación");
  if (layers.has("alerts"))
    act().forEach((a) => {
      const col = LV[a.nivel][3];
      const circle = L.circle([a.centro.lat, a.centro.lng], {
        radius: a.radioM,
        color: col,
        weight: 2,
        fillColor: col,
        fillOpacity: 0.15,
      }).addTo(map);
      bounds.extend(circle.getBounds());
      pin(a.centro, col, "!", a.titulo);
    });
  if (layers.has("shelters"))
    S.shelters.forEach((s) =>
      pin(
        s,
        s.cerrado || s.ocupacion >= s.capacidad ? "#5e7180" : "#17714f",
        "R",
        `${s.nombre} · ${shBadge(s)[1]}`,
      ),
    );
  if (layers.has("reports"))
    S.reports
      .filter((r) => r.estado !== "rechazado")
      .forEach((r) =>
        pin(r, "#8a5a00", "!", `${RT[r.tipo]} · ${r.referencia}`),
      );
  if (layers.has("sos"))
    S.sos.forEach((o) => pin(o, "#b72b40", "SOS", `SOS · ${o.nombre || ""}`));
  if (layers.has("family"))
    S.family.linked
      .filter((f) => f.user.ubicacion)
      .forEach((f) =>
        pin(
          f.user.ubicacion,
          "#6b3fa0",
          f.user.nombre[0],
          `${f.user.nombre} ${f.user.apellido}`,
        ),
      );
  if (cfg.pick) {
    const mark = (p) => {
      if (pickMarker) {
        try {
          pickMarker.remove();
        } catch {
          /* sin marcador previo */
        }
      }
      pickMarker = L.marker([p.lat, p.lng], {
        icon: pinIcon("#102e49", "⚑"),
        title: "Ubicación de la próxima alerta",
      }).addTo(map);
    };
    if (S.pick) mark(S.pick);
    map.on("click", (e) => {
      S.pick = { lat: e.latlng.lat, lng: e.latlng.lng };
      mark(S.pick);
      toast("Punto elegido. Se usará al crear la próxima alerta.");
    });
  }
  if (cfg.route && S.routeTo) {
    const sh = S.shelters.find((x) => x.id === S.routeTo);
    if (sh) drawRoute(map, sh, bounds);
  }
  if (
    bounds.isValid() &&
    bounds.getNorthEast().distanceTo(bounds.getSouthWest()) > 1
  )
    map.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });
}
// Ruta peatonal por calles (OpenStreetMap, servidor FOSSGIS, gratuito y sin clave).
// Si el servicio no responde, se muestra la línea recta como referencia.
const ROUTE_API = "https://routing.openstreetmap.de/routed-foot/route/v1/foot/";
const MOD = {
  left: "a la izquierda",
  right: "a la derecha",
  "slight left": "ligeramente a la izquierda",
  "slight right": "ligeramente a la derecha",
  "sharp left": "cerrado a la izquierda",
  "sharp right": "cerrado a la derecha",
  straight: "de frente",
};
function stepText(s) {
  const { type, modifier } = s.maneuver || {};
  const via = s.name ? ` por ${s.name}` : "";
  if (type === "depart") return `Empieza a caminar${via}`;
  if (type === "arrive") return "Llegaste al refugio";
  if (type === "roundabout" || type === "rotary")
    return `Entra a la rotonda y sigue${via}`;
  if (modifier === "uturn") return `Da la vuelta${via}`;
  if (type === "continue" || type === "new name" || modifier === "straight")
    return `Sigue de frente${via}`;
  return `Gira ${MOD[modifier] || "hacia el destino"}${via}`;
}
function routeBoxHTML(m, note, steps) {
  return (
    `<p class="sm">${note}</p>` +
    (steps
      ? `<ol class="route-steps xs">${steps
          .map(
            (s) =>
              `<li>${esc(stepText(s))}${s.distance >= 10 ? ` <span class="muted">(${dist(s.distance)})</span>` : ""}</li>`,
          )
          .join("")}</ol>`
      : "") +
    `<p class="xs muted">Es una guía de apoyo: no evita zonas de peligro por sí sola. Sigue las señales y las indicaciones de Serenazgo y Defensa Civil.</p>`
  );
}
function drawRoute(map, sh, bounds) {
  const o = here(),
    d = { lat: sh.lat, lng: sh.lng },
    m = hav(o, d),
    box = $("#route-box");
  // 1) Referencia inmediata en línea recta (se reemplaza si llega la ruta por calles).
  const fallback = L.polyline(
    [
      [o.lat, o.lng],
      [d.lat, d.lng],
    ],
    { color: "#17714f", weight: 5, dashArray: "8 8" },
  ).addTo(map);
  bounds.extend([d.lat, d.lng]);
  if (box)
    box.innerHTML = routeBoxHTML(
      m,
      "Calculando la ruta a pie por las calles…",
      null,
    );
  // 2) Ruta por calles. Se ignora la respuesta si el usuario ya cambió de refugio o de pantalla.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  const url = `${ROUTE_API}${o.lng},${o.lat};${d.lng},${d.lat}?overview=full&geometries=geojson&steps=true`;
  fetch(url, { signal: ctrl.signal })
    .then((r) =>
      r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status)),
    )
    .then((data) => {
      const rt = data.code === "Ok" && data.routes && data.routes[0];
      if (!rt) throw new Error("sin ruta");
      if (!maps.includes(map) || S.routeTo !== sh.id) return;
      map.removeLayer(fallback);
      const line = L.geoJSON(rt.geometry, {
        style: { color: "#17714f", weight: 6, opacity: 0.9 },
      }).addTo(map);
      map.fitBounds(line.getBounds().extend([o.lat, o.lng]), {
        padding: [30, 30],
        maxZoom: 17,
      });
      const steps = (rt.legs || []).flatMap((l) => l.steps || []);
      if (box)
        box.innerHTML = routeBoxHTML(
          rt.distance,
          `Ruta a pie: <b>${dist(rt.distance)}</b> (~${Math.max(1, Math.round(rt.duration / 60))} min).`,
          steps,
        );
    })
    .catch(() => {
      if (box && maps.includes(map) && S.routeTo === sh.id)
        box.innerHTML = routeBoxHTML(
          m,
          `No pudimos calcular la ruta por calles. Distancia en línea recta: <b>${dist(m)}</b> (~${walk(m)} min a pie).`,
          null,
        );
    })
    .finally(() => clearTimeout(timer));
}

/* ============ VISTAS DE ACCESO ============ */
const loginView =
  () => `<div class="login"><div class="lp"><div class="logo"><i><img src="assets/safealert.svg" width="26" height="30" alt=""></i>SafeAlert</div><div class="sp"></div>
<h1>Protección para tu comunidad</h1><p style="color:#bcd6ff">Alertas por zona, rutas de evacuación y conexión con tu familia.</p>
<ul><li>🔴 Alertas de Serenazgo en tu zona</li><li>📍 Refugios y rutas en el mapa</li><li>👨‍👩‍👧 Estado de tus familiares</li></ul><div class="sp"></div><a class="xs" style="color:var(--cyan)" href="index.html">← Volver a la página principal</a></div>
<main class="rp" id="main"><div class="in"><h1 tabindex="-1" style="font-size:1.9rem;text-align:center">Iniciar sesión</h1><p class="muted" style="text-align:center;margin-bottom:1.2rem">Ingresa con tu cuenta de SafeAlert</p>
<form class="card" data-form="login" novalidate><label for="em" style="margin-top:0">Correo electrónico</label><input id="em" name="email" type="email" required autocomplete="email">
<label for="pw">Contraseña</label><input id="pw" name="password" type="password" required autocomplete="current-password">
<p class="form-err" role="alert" hidden></p><button class="btn navy full mt" type="submit">Iniciar sesión →</button>
<div class="auth-alt"><button type="button" class="text-btn" data-a="recover">Recuperar cuenta</button></div>
<a class="btn ghost full" style="margin-top:.6rem" href="#/registro">Crear cuenta</a></form></div></main></div>`;

const registerView =
  () => `<div class="login"><div class="lp"><div class="logo"><i><img src="assets/safealert.svg" width="26" height="30" alt=""></i>SafeAlert</div><div class="sp"></div>
<h1>Crea tu cuenta</h1><p style="color:#bcd6ff">Elige tu segmento para ver la información que necesitas. Tu <b>usuario</b> es el que usará tu familia para conectarse contigo.</p><div class="sp"></div><a class="xs" style="color:var(--cyan)" href="index.html">← Volver a la página principal</a></div>
<main class="rp" id="main"><div class="in"><h1 tabindex="-1" style="font-size:1.9rem;text-align:center">Crear cuenta</h1><p class="muted" style="text-align:center;margin-bottom:1.2rem">Es gratis y toma un minuto</p>
<form class="card" data-form="registro" novalidate><div class="form-grid">
<div class="two"><div><label for="r-n" style="margin-top:0">Nombre</label><input id="r-n" name="nombre" required maxlength="40" autocomplete="given-name"></div><div><label for="r-a" style="margin-top:0">Apellido</label><input id="r-a" name="apellido" required maxlength="40" autocomplete="family-name"></div></div>
<div><label for="r-u" style="margin-top:0">Usuario (para vínculo familiar)</label><input id="r-u" name="usuario" required maxlength="24" autocomplete="username" autocapitalize="none" aria-describedby="r-uh"><span class="xs muted" id="r-uh">3 a 24 caracteres: letras, números, punto o guion bajo.</span></div>
<div><label for="r-e" style="margin-top:0">Correo electrónico</label><input id="r-e" name="email" type="email" required autocomplete="email"></div>
<div><label for="r-t" style="margin-top:0">Celular (opcional)</label><input id="r-t" name="telefono" type="tel" autocomplete="tel" placeholder="987 654 321"></div>
<div><label for="r-p" style="margin-top:0">Contraseña (mínimo 8 caracteres)</label><input id="r-p" name="password" type="password" required minlength="8" autocomplete="new-password"></div>
<fieldset style="border:0;padding:0;margin:0"><legend class="b sm" style="margin-bottom:.4rem">Tu segmento</legend><div class="role-radio">
<input type="radio" name="rol" id="ro-r" value="residente" checked><label for="ro-r">🏘️ Residente</label>
<input type="radio" name="rol" id="ro-v" value="visitante"><label for="ro-v">🧭 Visitante</label>
<input type="radio" name="rol" id="ro-s" value="serenazgo"><label for="ro-s">🚓 Serenazgo</label></div></fieldset>
<div id="codeField" hidden><label for="r-c" style="margin-top:0">Código de Serenazgo</label><input id="r-c" name="codigoSerenazgo" type="password" autocomplete="off"><span class="xs muted">Te lo entrega tu institución.</span></div>
<p class="form-err" role="alert" hidden></p><button class="btn navy full" type="submit">Crear cuenta</button></div>
<div class="auth-alt">¿Ya tienes cuenta? <a href="#/login">Iniciar sesión</a></div></form></div></main></div>`;

/* ============ SHELL ============ */
function shell() {
  const u = S.user,
    P = PAGES[u.rol][S.page](),
    n = act().length;
  return `<div class="app"><aside class="sb" id="sidebar"><div class="brand"><i><img src="assets/safealert.svg" width="24" height="28" alt=""></i><div><b>SafeAlert</b><div class="xs" style="color:var(--cyan)">Sistema de alertas</div></div></div>
<div class="sess s-${u.rol}">Sesión como<b>${esc(u.nombre)} ${esc(u.apellido)}</b><span class="xs">${ROLE[u.rol]} · @${esc(u.usuario)}</span></div>
<nav aria-label="Principal">${NAV[u.rol].map(([k, l]) => `<a class="ni ${S.page === k ? "on" : ""}" href="#/app/${k}" ${S.page === k ? 'aria-current="page"' : ""}>${l}${k === "alertas" && n ? `<span class="n">${n}</span>` : ""}</a>`).join("")}</nav>
<div class="sbf"><button class="lo" data-a="logout">← Cerrar sesión</button></div></aside><div class="scrim" data-a="menu"></div>
<div class="main"><header class="top"><button class="burger" data-a="menu" aria-label="Abrir menú" aria-expanded="false">☰</button><div><h2>${P.t}</h2><div class="xs muted">SafeAlert · Lima, Perú</div></div><div class="sp"></div>
<span class="chip">● ${S.pos ? "GPS activo" : "Ubicación aproximada"}</span><a class="bell" href="#/app/alertas" aria-label="Alertas activas: ${n}">🔔${n ? "<i></i>" : ""}</a>
<div class="row who"><div class="av" style="width:2.2rem" aria-hidden="true">${esc(u.nombre[0])}</div><div style="line-height:1.15"><div class="sm b">${esc(u.nombre)} ${esc(u.apellido)}</div><div class="xs muted">${ROLE[u.rol]}</div></div></div></header>
<main class="page ${P.w || ""}" id="main">${P.h}</main></div></div>`;
}

/* ============ PÁGINAS ============ */
const alertRow = (a) =>
  `<div><div class="aic" aria-hidden="true">${ICON[a.tipo] || "🚨"}</div><div class="sp"><button class="link" data-a="alertView" data-v="${a.id}"><b>${esc(a.titulo)}</b></button><div class="xs muted">🕒 ${when(a.createdAt)} · ${esc(a.zona)} · ${esc(a.fuente)}</div></div>${lvBadge(a.nivel)}${a.estado === "resuelta" ? badge("gray", "Resuelta") : ""}${isSz() && a.estado === "activa" ? `<button class="sm-btn green" data-a="alertResolve" data-v="${a.id}">Resolver</button>` : ""}</div>`;

const shelterCard = (s) => {
  const [c, t] = shBadge(s),
    d = hav(here(), s),
    full = s.cerrado || s.ocupacion >= s.capacidad;
  const actions = isSz()
    ? `<div class="row wrap"><button class="sm-btn ghost" data-a="shAdj" data-v="${s.id}" data-d="-10">− 10</button><button class="sm-btn ghost" data-a="shAdj" data-v="${s.id}" data-d="10">+ 10</button><div class="sp"></div><button class="sm-btn ${s.cerrado ? "green" : "ghost"}" data-a="shClose" data-v="${s.id}">${s.cerrado ? "Reabrir" : "Cerrar refugio"}</button></div>`
    : `<div class="g2 mt" style="gap:.6rem"><button class="btn navy" data-a="howto" data-v="${s.id}" ${full ? "disabled" : ""}>🗺️ Cómo llegar</button><button class="btn out-g" data-a="arrive" data-v="${s.id}" ${full ? "disabled" : ""}>✅ Confirmar llegada</button></div>`;
  return `<div class="card"><div class="row"><b>🏫 ${esc(s.nombre)}</b><div class="sp"></div>${badge(c, t)}</div><div class="sm muted" style="margin:.2rem 0 .6rem">📍 ${dist(d)} · ${esc(s.direccion)}</div><div class="row"><div class="sp">${bar(s)}</div><span class="sm b">${s.ocupacion}/${s.capacidad}</span></div>${actions}</div>`;
};

const COMMON = {
  alertas: () => {
    const tab = S.tab.alr || "activas";
    const l = S.alerts.filter((a) =>
      tab === "activas"
        ? a.estado === "activa"
        : tab === "historial"
          ? a.estado === "resuelta"
          : true,
    );
    return {
      t: "Alertas",
      w: "m",
      h: `<div class="ph"><div><h1 tabindex="-1">${isSz() ? "Gestión de alertas" : "Centro de alertas"}</h1><div class="muted sm">${isSz() ? "Las alertas llegan a residentes y visitantes dentro de su radio." : "Alertas de Serenazgo que cubren tu ubicación actual."}</div></div><div class="sp"></div>${isSz() ? '<button class="btn red" data-a="alertNew">+ Crear alerta</button>' : ""}${tabsHTML(
        "alr",
        [
          ["activas", "Activas"],
          ["historial", "Historial"],
          ["todas", "Todas"],
        ],
        "activas",
      )}</div>
<div class="card list" style="padding:.4rem .8rem">${l.length ? l.map(alertRow).join("") : '<div class="muted">No hay alertas para mostrar.</div>'}</div>`,
    };
  },
  refugios: () => ({
    t: "Refugios",
    w: isSz() ? "m" : "n",
    h: `<h1 class="mb" tabindex="-1">${isSz() ? "Control de refugios" : "Refugios cercanos"}</h1><div class="${isSz() ? "g2" : "act"}" style="gap:1rem">${
      S.shelters.length
        ? [...S.shelters]
            .sort((a, b) => hav(here(), a) - hav(here(), b))
            .map(shelterCard)
            .join("")
        : '<div class="card muted">Aún no hay refugios registrados. Ejecuta <code>npm run seed</code> o agrégalos en MongoDB.</div>'
    }</div>`,
  }),
};

const CIT = {
  dashboard: () => {
    const a = topAlert(),
      n = okShelters()[0],
      fam = S.family.linked,
      salvo = fam.filter((f) => f.user.estado === "a_salvo").length;
    const [rk, rc] = a
      ? LV[a.nivel][2] >= 2
        ? ["ALTO", "red"]
        : ["MEDIO", "yellow"]
      : ["BAJO", "blue"];
    const [ec, et] = ESTADO[S.user.estado];
    return {
      t: "Inicio",
      h: `<h1 class="sr-only" tabindex="-1">Inicio</h1><div class="split2 g2" style="grid-template-columns:2fr 1fr"><div class="card hi"><div class="sm" style="color:var(--cyan)">${new Date().getHours() < 12 ? "Buenos días," : "Buenas tardes,"}</div><div style="font-size:1.9rem;font-weight:800;margin:.2rem 0">${esc(S.user.nombre)} ${esc(S.user.apellido)}</div><div class="sm" style="color:var(--cyan)">Tu estado: ${badge(ec, et)}</div><div class="row wrap mt"><a class="btn" href="#/app/alertas">🚨 Ver alertas</a><a class="btn" href="#/app/mapa">🗺️ Mapa y ruta</a></div></div>
<div class="card"><div class="row"><span class="badge bg-${rc}">● RIESGO ${rk}</span><div class="sp"></div><span class="xs muted">${a ? ago(a.createdAt) : ""}</span></div><h2 class="c-${rc}" style="margin:.5rem 0 .2rem">RIESGO ${rk}</h2><div class="sm muted">${a ? "Hay una alerta activa que cubre tu zona." : "Sin alertas activas en tu zona."}</div>
<div class="row sm mt"><span class="muted">Refugio más cercano</span><div class="sp"></div><b>${n ? dist(n.d) : "—"}</b></div><div class="row sm" style="margin:.3rem 0 .8rem"><span class="muted">A pie</span><div class="sp"></div><b>${n ? walk(n.d) + " min" : "—"}</b></div><a class="btn orange full" href="#/app/mapa">🏃 Ver ruta de evacuación</a></div></div>
<div class="g4 mt">${kpi("🚨", "#fde4e6", act().length, "Alertas activas", "en tu zona", "c-red")}${kpi("🏫", "#dcfce7", okShelters().length, "Refugios disponibles", `de ${S.shelters.length}`, "c-green")}${kpi("👨‍👩‍👧", "#fef3c7", `${salvo}/${fam.length}`, "Familiares a salvo", "vinculados", "c-orange")}${kpi("📋", "#dbeafe", S.reports.filter((r) => r.estado === "verificado").length, "Reportes verificados", "cerca de ti", "c-blue")}</div>
<div class="split mt" style="grid-template-columns:1.7fr 1fr"><div><div class="row mb"><h2 style="font-size:1.1rem">Mapa de riesgo</h2><div class="sp"></div><a class="c-blue sm b" href="#/app/mapa">Ver completo →</a></div>${mapBox(["me", "alerts", "shelters"], { label: "Mapa de riesgo de tu zona" })}</div>
<div><h2 class="mb" style="font-size:1.1rem">Acciones rápidas</h2><div class="act"><button class="btn green" data-a="status" data-v="a_salvo">✅ Estoy a salvo</button><button class="btn orange" data-a="status" data-v="evacuando">🏃 Estoy evacuando</button><a class="btn navy" href="#/app/reportar">📝 Reportar incidente</a><a class="btn ghost" href="#/app/sos">🆘 Necesito ayuda</a></div></div></div>
${a ? `<div class="banner b-warn mt2"><span style="font-size:1.6rem" aria-hidden="true">⚠️</span><div class="sp"><b>${esc(a.titulo)}</b><div class="sm">${esc(a.mensaje)}</div><div class="xs mt">🕒 ${when(a.createdAt)} · Fuente: ${esc(a.fuente)}</div></div><button class="btn ghost" data-a="alertView" data-v="${a.id}">Ver →</button></div>` : ""}`,
    };
  },
  mapa: () => {
    const ok = okShelters();
    if (!S.routeTo || !ok.some((s) => s.id === S.routeTo))
      S.routeTo = ok[0]?.id || null;
    return {
      t: "Mapa y ruta",
      w: "m",
      h: `<h1 tabindex="-1">Mapa y ruta de evacuación</h1><div class="muted sm mb">Alertas de tu zona, refugios y reportes verificados.</div>
<div class="split">${mapBox(["me", "alerts", "shelters", "reports"], { route: true, cls: "tall", label: "Mapa con ruta al refugio" })}<div class="act" style="gap:1rem"><div class="card"><label for="routeSel" style="margin-top:0">Refugio de destino</label>${ok.length ? `<select id="routeSel" data-a="routeTo">${ok.map((s) => `<option value="${s.id}" ${s.id === S.routeTo ? "selected" : ""}>${esc(s.nombre)} · ${dist(s.d)}</option>`).join("")}</select><div id="route-box" class="mt" aria-live="polite"></div><button class="btn green full mt" data-a="arrive" data-v="${S.routeTo}">✅ Confirmar llegada</button>` : '<p class="sm muted mt">No hay refugios disponibles ahora.</p>'}</div></div></div>`,
    };
  },
  reportar: () => {
    const mine = S.reports.filter((r) => r.creadoPor === S.user.id);
    return {
      t: "Reportar",
      w: "n",
      h: `<h1 class="mb" tabindex="-1">Reportar incidente</h1>
<form class="card form-grid" data-form="report" novalidate><div><label for="rp-t" style="margin-top:0">Tipo de incidente *</label><select id="rp-t" name="tipo" required><option value="">Selecciona una opción</option>${opts(RT)}</select></div>
<div><label for="rp-r" style="margin-top:0">Ubicación de referencia *</label><input id="rp-r" name="referencia" required maxlength="120" placeholder="Ej. Jr. Los Álamos, cuadra 3"></div>
<div><label for="rp-d" style="margin-top:0">Descripción *</label><textarea id="rp-d" name="descripcion" rows="4" required minlength="10" maxlength="500" aria-describedby="rp-h"></textarea><span class="xs muted" id="rp-h">Entre 10 y 500 caracteres. No incluyas datos personales.</span></div>
<p class="xs muted">Se adjunta tu ubicación (${S.pos ? "GPS" : "aproximada"}). Serenazgo revisará el reporte y, si lo verifica, aparecerá para las personas cercanas.</p><p class="form-err" role="alert" hidden></p><button class="btn navy" type="submit">📤 Enviar reporte</button></form>
<div class="card mt"><b>Mis reportes</b>${mine.length ? `<div class="list">${mine.map((r) => `<div><div class="sp"><b>${RT[r.tipo]} · ${esc(r.referencia)}</b><div class="xs muted">${ago(r.createdAt)}</div></div>${badge(...REP[r.estado])}</div>`).join("")}</div>` : '<p class="sm muted mt">Aún no enviaste reportes.</p>'}</div>`,
    };
  },
  sos: () => {
    const o = S.mySos;
    return {
      t: "SOS",
      w: "n",
      h: `<div style="text-align:center" class="mb"><h1 tabindex="-1">Emergencia SOS</h1><div class="muted sm">Avisa a Serenazgo con tu ubicación</div></div>
${
  o
    ? `<div class="card" style="border:2px solid var(--green);text-align:center"><div style="font-size:3rem" aria-hidden="true">✅</div><h2>SOS enviado</h2><p class="muted sm" style="margin:.5rem 0 1rem">Serenazgo recibió tu ubicación (${o.lat.toFixed(5)}, ${o.lng.toFixed(5)}). Mantén la calma y permanece en un lugar seguro.</p>${badge(o.estado === "pendiente" ? "yellow" : "blue", "Estado: " + o.estado)}<div class="mt"><button class="btn ghost" data-a="sosCancel">Cancelar SOS</button></div></div>`
    : `<form class="card" data-form="sos" style="border:2px solid #f3c6cd;text-align:center" novalidate><div style="font-size:3rem" aria-hidden="true">🆘</div><h2>¿Necesitas ayuda?</h2><p class="muted sm" style="margin:.4rem 0 1rem">Se enviará tu ubicación (${S.pos ? "GPS" : "aproximada"}) a Serenazgo.</p><label for="sos-m" class="sr-only">Mensaje (opcional)</label><textarea id="sos-m" name="mensaje" rows="2" maxlength="300" placeholder="Mensaje adicional (opcional)"></textarea><p class="form-err" role="alert" hidden></p><button class="btn red full mt" type="submit">🆘 ENVIAR SOS</button></form>`
}
<div class="card mt"><b>Líneas de emergencia</b><div class="g2 mt" style="gap:.6rem">${[
        ["105", "Policía (PNP)"],
        ["116", "Bomberos"],
        ["106", "SAMU"],
        ["115", "Defensa Civil"],
      ]
        .map(
          (x) =>
            `<a class="btn ghost" href="tel:${x[0]}">📞 ${x[0]} · ${x[1]}</a>`,
        )
        .join("")}</div></div>`,
    };
  },
  familia: () => {
    const F = S.family,
      rel = ["padre", "madre", "hermano/a", "hijo/a", "pareja", "otro"];
    const who = (u) =>
      `<b>${esc(u.nombre)} ${esc(u.apellido)}</b> <span class="xs muted">@${esc(u.usuario)}</span>`;
    return {
      t: "Familia",
      w: "n",
      h: `<h1 tabindex="-1">Tu red familiar</h1><div class="muted sm mb">Conecta con tu familia usando su nombre de usuario.</div>
<div class="row wrap"><button class="btn green" data-a="status" data-v="a_salvo">✅ Estoy a salvo</button><button class="btn ghost" data-a="share">${S.user.compartirUbicacion ? "📍 Dejar de compartir mi ubicación" : "📍 Compartir mi ubicación con mi familia"}</button></div>
<div class="card mt"><b>Conectar a un familiar</b><p class="xs muted">Busca por usuario, nombre o apellido. Solo verás nombre y usuario.</p>
<form data-form="famSearch" class="row wrap mt" novalidate><label for="fq" class="sr-only">Buscar</label><input id="fq" name="q" minlength="3" maxlength="40" required placeholder="Ej. quispe o rosa.q" style="flex:1;min-width:10rem"><label for="famRel" class="sr-only">Relación</label><select id="famRel" style="width:auto">${rel.map((r) => `<option>${r}</option>`).join("")}</select><button class="btn navy" type="submit">Buscar</button></form><p class="form-err" role="alert" hidden></p><div id="famResults" aria-live="polite"></div></div>
${F.incoming.length ? `<div class="card mt"><b>Solicitudes recibidas</b><div class="list">${F.incoming.map((x) => `<div><div class="sp">${who(x.user)}<div class="xs muted">Dice ser tu ${esc(x.relacion)}</div></div><button class="sm-btn green" data-a="famAccept" data-v="${x.id}">Aceptar</button><button class="sm-btn ghost" data-a="famRemove" data-v="${x.id}">Rechazar</button></div>`).join("")}</div></div>` : ""}
${F.outgoing.length ? `<div class="card mt"><b>Solicitudes enviadas</b><div class="list">${F.outgoing.map((x) => `<div><div class="sp">${who(x.user)}<div class="xs muted">Esperando respuesta</div></div><button class="sm-btn ghost" data-a="famRemove" data-v="${x.id}">Cancelar</button></div>`).join("")}</div></div>` : ""}
<div class="card mt"><b>Familiares vinculados</b>${
        F.linked.length
          ? `<div class="list">${F.linked
              .map((x) => {
                const u = x.user,
                  loc = u.ubicacion;
                return `<div><div class="aic" aria-hidden="true">${esc(u.nombre[0])}</div><div class="sp">${who(u)}<div class="xs muted">${esc(x.relacion)} · ${loc ? `📍 a ${dist(hav(here(), loc))} · ${ago(loc.actualizada)} · <a class="c-blue" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${loc.lat},${loc.lng}">Ver en Google Maps</a>` : "ubicación no compartida"}</div></div>${badge(...ESTADO[u.estado])}<button class="sm-btn ghost" data-a="famRemove" data-v="${x.id}" aria-label="Desvincular a ${esc(u.nombre)}">Quitar</button></div>`;
              })
              .join("")}</div>`
          : '<p class="sm muted mt">Aún no tienes familiares vinculados.</p>'
      }</div>
${F.linked.some((x) => x.user.ubicacion) ? `<div class="mt">${mapBox(["me", "family", "alerts"], { label: "Mapa de tu familia" })}</div>` : ""}`,
    };
  },
};

const SZ = {
  dashboard: () => {
    const st = S.stats,
      rep = [...S.reports].slice(0, 3);
    return {
      t: "Panel operativo",
      w: "m",
      h: `<div class="ph"><div><h1 tabindex="-1">Centro de Operaciones</h1><div class="muted sm">Datos en tiempo real desde MongoDB</div></div><div class="sp"></div><span class="b sm"><span class="c-green">●</span> Sistema operativo</span></div>
<div class="g4" style="grid-template-columns:repeat(5,1fr)">${kpi("🚨", "#fde4e6", st.alertasActivas, "Alertas activas", "", "c-red")}${kpi("📋", "#ffe9d9", (st.reportes.porEstado.pendiente || 0) + (st.reportes.porEstado.revision || 0), "Reportes por revisar", "", "c-orange")}${kpi("🆘", "#fde4e6", st.sosActivos, "SOS activos", "", "c-red")}${kpi("🏫", "#dcfce7", `${st.refugios.disponibles}/${st.refugios.total}`, "Refugios disp.", "", "c-green")}${kpi("👥", "#dbeafe", (st.usuarios.residente || 0) + (st.usuarios.visitante || 0), "Usuarios", `${st.usuarios.serenazgo || 0} agentes`, "c-blue")}</div>
<div class="split mt" style="grid-template-columns:1.8fr 1fr"><div><div class="row mb"><h2 style="font-size:1.1rem">Mapa táctico</h2><div class="sp"></div><a class="c-blue sm b" href="#/app/mapa">Ver completo →</a></div>${mapBox(["alerts", "shelters", "reports", "sos"], { label: "Mapa táctico" })}</div>
<div class="act" style="gap:1rem"><div class="card"><div class="row"><b>🆘 SOS activos</b><div class="sp"></div>${badge("red", S.sos.length)}</div>${
        S.sos
          .slice(0, 3)
          .map(
            (o) =>
              `<div class="row mt"><div class="sp"><b class="sm">${esc(o.nombre)}</b><div class="xs muted">${ago(o.createdAt)} · ${esc(o.mensaje)}</div></div><a class="sm-btn red" href="#/app/sos">Atender</a></div>`,
          )
          .join("") || '<div class="sm muted mt">Sin SOS activos</div>'
      }</div>
<div class="card"><div class="row"><b>📋 Reportes recientes</b><div class="sp"></div><a class="c-blue xs b" href="#/app/triaje">Ver todos</a></div>${rep.map((r) => `<div class="row mt"><div class="sp"><b class="sm">${RT[r.tipo]}</b><div class="xs muted">📍 ${esc(r.referencia)} · ${ago(r.createdAt)}</div></div>${badge(...REP[r.estado])}</div>`).join("") || '<div class="sm muted mt">Sin reportes</div>'}</div>
<button class="btn red" data-a="alertNew">🚨 Crear alerta</button></div></div>`,
    };
  },
  mapa: () => ({
    t: "Mapa táctico",
    w: "m",
    h: `<div class="ph"><div><h1 tabindex="-1">Mapa táctico</h1><div class="muted sm">Haz clic en el mapa para elegir dónde lanzar la próxima alerta.</div></div><div class="sp"></div><button class="btn red" data-a="alertNew">+ Crear alerta</button></div>${mapBox(["alerts", "shelters", "reports", "sos"], { pick: true, cls: "tall", label: "Mapa táctico (clic para elegir punto)" })}`,
  }),
  triaje: () => {
    const tab = S.tab.tri || "pendiente";
    const P = { alta: 0, media: 1, baja: 2 };
    const l = S.reports
      .filter((r) => tab === "todos" || r.estado === tab)
      .sort(
        (a, b) =>
          P[a.prioridad] - P[b.prioridad] ||
          new Date(a.createdAt) - new Date(b.createdAt),
      );
    return {
      t: "Triaje de reportes",
      w: "m",
      h: `<div class="ph"><h1 tabindex="-1">Triaje de reportes</h1><div class="sp"></div>${tabsHTML(
        "tri",
        [
          ["todos", "Todos"],
          ["pendiente", "Pendiente"],
          ["revision", "Revisión"],
          ["verificado", "Verificado"],
          ["rechazado", "Rechazado"],
        ],
        "pendiente",
      )}</div>
<div class="card tw" style="padding:.3rem"><table><caption class="sr-only">Reportes ciudadanos</caption><tr><th>TIPO</th><th>UBICACIÓN</th><th>AUTOR</th><th>HORA</th><th>PRIORIDAD</th><th>ESTADO</th><th>ACCIONES</th></tr>${l.map((r) => `<tr><td><b>${RT[r.tipo]}</b><div class="xs muted">${esc(r.descripcion)}</div></td><td>📍 ${esc(r.referencia)}</td><td>${esc(r.autor || "—")}</td><td class="muted">${ago(r.createdAt)}</td><td>${badge({ alta: "red", media: "orange", baja: "blue" }[r.prioridad], r.prioridad)}</td><td>${badge(...REP[r.estado])}</td><td>${["pendiente", "revision"].includes(r.estado) ? `<button class="sm-btn green" data-a="repSet" data-v="${r.id}" data-s="verificado">✓ Verificar</button><button class="sm-btn red" data-a="repSet" data-v="${r.id}" data-s="rechazado">✗ Rechazar</button>${r.estado === "pendiente" ? `<button class="sm-btn blue" data-a="repSet" data-v="${r.id}" data-s="revision">En revisión</button>` : ""}` : ""}</td></tr>`).join("") || '<tr><td colspan="7" class="muted">No hay reportes en este estado.</td></tr>'}</table></div>`,
    };
  },
  sos: () => ({
    t: "SOS / Rescate",
    w: "n",
    h: `<div class="ph"><h1 tabindex="-1">Panel SOS / Rescate</h1><div class="sp"></div><b class="c-red sm">● ${S.sos.length} solicitudes activas</b></div>${
      S.sos
        .map(
          (
            o,
          ) => `<div class="sosb mb" style="border-color:var(--red);background:var(--card)"><div class="row"><div class="ic" style="margin:0;background:#fde4e6" aria-hidden="true">🆘</div><div class="sp"><b>${esc(o.nombre)}</b><div class="xs muted">🕒 ${when(o.createdAt)} (${ago(o.createdAt)})</div></div>${badge(o.estado === "pendiente" ? "yellow" : "blue", o.estado)}</div>
<div class="card mt" style="background:var(--soft);box-shadow:none;padding:.6rem .9rem">💬 “${esc(o.mensaje)}”</div><div class="row wrap xs muted mt"><span>🌐 ${o.lat.toFixed(5)}, ${o.lng.toFixed(5)}</span><a class="c-blue b" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${o.lat},${o.lng}">Abrir en Google Maps</a>${o.telefono ? `<a class="c-blue b" href="tel:${esc(o.telefono)}">📞 ${esc(o.telefono)}</a>` : ""}</div>
<div class="g2 mt" style="gap:.6rem"><button class="btn blue" data-a="sosSet" data-v="${o.id}" data-s="asignado" ${o.estado === "asignado" ? "disabled" : ""}>🚓 Tomar caso</button><button class="btn ghost" data-a="sosSet" data-v="${o.id}" data-s="atendido">✓ Atendido</button></div></div>`,
        )
        .join("") ||
      '<div class="card muted" style="text-align:center">No hay solicitudes SOS activas.</div>'
    }`,
  }),
  stats: () => {
    const st = S.stats,
      bars = (d, mx) =>
        `<div class="bars">${d.map((x) => `<div class="bc"><b>${x[1]}</b><div class="ba"><i style="height:${Math.max(3, (x[1] / mx) * 100)}%;background:${x[2] || "var(--navy)"}"></i></div><span class="muted">${x[0]}</span></div>`).join("")}</div>`;
    const tipos = Object.keys(RT).map((k) => [
      RT[k].split(" ")[0],
      st.reportes.porTipo[k] || 0,
    ]);
    const e = st.reportes.porEstado,
      ver = e.verificado || 0,
      rej = e.rechazado || 0;
    return {
      t: "Estadísticas",
      w: "m",
      h: `<h1 class="mb" tabindex="-1">Estadísticas operativas</h1><div class="g4">${kpi("📊", "#dcfce7", st.reportes.total, "Reportes recibidos", "")}${kpi("📡", "#e0e7ff", st.alertasActivas, "Alertas activas", "", "c-blue")}${kpi("🏃", "#dcfce7", st.refugios.evacuados, "Personas en refugios", "", "c-green")}${kpi("✅", "#dcfce7", (ver + rej ? Math.round((ver / (ver + rej)) * 100) : 0) + "%", "Reportes verificados", "de los revisados", "c-green")}</div>
<div class="g2 mt"><div class="card"><b>Reportes por tipo</b><div class="mt">${bars(tipos, Math.max(1, ...tipos.map((t) => t[1])))}</div></div><div class="card"><b>Capacidad de refugios</b>${S.shelters.map((s) => `<div class="mt"><div class="row sm"><span>${esc(s.nombre)}</span><div class="sp"></div><b>${s.ocupacion}/${s.capacidad}</b></div>${bar(s)}</div>`).join("") || '<p class="sm muted mt">Sin refugios.</p>'}</div></div>`,
    };
  },
};
const PAGES = {
  residente: { ...COMMON, ...CIT },
  visitante: { ...COMMON, ...CIT },
  serenazgo: { ...COMMON, ...SZ },
};

/* ============ ACCIONES ============ */
function alertModal() {
  const p = S.pick || here();
  modal(
    "Crear alerta",
    `<form data-form="alertCreate" class="form-grid" novalidate>
<div class="two"><div><label for="na-t" style="margin-top:0">Tipo</label><select id="na-t" name="tipo">${opts(KIND)}</select></div><div><label for="na-n" style="margin-top:0">Nivel</label><select id="na-n" name="nivel">${opts(LV, "alto")}</select></div></div>
<div><label for="na-z" style="margin-top:0">Zona (texto visible)</label><input id="na-z" name="zona" required maxlength="80" placeholder="Ej. Ate · Quebrada Huaycán"></div>
<div><label for="na-m" style="margin-top:0">Mensaje para los ciudadanos</label><textarea id="na-m" name="mensaje" rows="3" required maxlength="500" placeholder="Qué ocurre y qué deben hacer…"></textarea></div>
<div class="two"><div><label for="na-la" style="margin-top:0">Latitud</label><input id="na-la" name="lat" type="number" step="any" required value="${p.lat.toFixed(6)}"></div><div><label for="na-lo" style="margin-top:0">Longitud</label><input id="na-lo" name="lng" type="number" step="any" required value="${p.lng.toFixed(6)}"></div></div>
<div><label for="na-r" style="margin-top:0">Radio de cobertura (m)</label><input id="na-r" name="radioM" type="number" min="100" max="20000" required value="1500"></div>
<p class="xs muted">Solo la verán residentes y visitantes ubicados dentro de ese radio. Esta acción los notifica de inmediato.</p><p class="form-err" role="alert" hidden></p>
<div class="mf"><button type="button" class="btn ghost" data-a="mclose">Cancelar</button><button class="btn red" type="submit">🚨 Enviar alerta</button></div></form>`,
  );
}
function alertView(a) {
  const n = okShelters()[0];
  modal(
    a.titulo,
    `<div class="xs muted">🕒 ${when(a.createdAt)} · ${esc(a.fuente)} · ${esc(a.zona)} · radio ${dist(a.radioM)}</div><div class="mt">${lvBadge(a.nivel)} ${badge(a.estado === "activa" ? "red" : "green", a.estado)}</div><p class="mt">${esc(a.mensaje)}</p>
${a.estado === "activa" && n && !isSz() ? `<div class="card mt" style="background:var(--soft);box-shadow:none">🏫 Refugio más cercano: <b>${esc(n.nombre)}</b> · ${dist(n.d)} · ${walk(n.d)} min</div>` : ""}
<div class="mf"><button class="btn ghost" data-a="mclose">Cerrar</button>${a.estado === "activa" && !isSz() ? '<a class="btn orange" href="#/app/mapa" data-a="mclose">🏃 Ver ruta</a>' : ""}</div>`,
  );
}
const find = (list, el) => list.find((x) => x.id === el.dataset.v);
const ACT = {
  logout: async () => {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    stopStream();
    Object.assign(S, { user: null, loaded: false, pos: null, pick: null });
    go("login");
  },
  menu: (el) => {
    const o = $("#sidebar").classList.toggle("open");
    const b = $(".burger");
    if (b) b.setAttribute("aria-expanded", String(o));
  },
  recover: () =>
    modal(
      "Recuperar cuenta",
      '<p class="mt">La recuperación automática de contraseña todavía no está habilitada en esta versión. Comunícate con el administrador de SafeAlert para restablecerla.</p><div class="mf"><button class="btn navy" data-a="mclose">Entendido</button></div>',
    ),
  mclose: () => closeModal(),
  tab: (el) => {
    S.tab[el.dataset.k] = el.dataset.v;
    render();
  },
  alertView: (el) => {
    const a = find(S.alerts, el);
    if (a) alertView(a);
  },
  alertNew: () => alertModal(),
  alertResolve: async (el) => {
    await api(`/alerts/${el.dataset.v}/resolve`, { method: "PATCH" });
    toast("Alerta resuelta", "ok");
    await refresh();
  },
  status: async (el) => {
    const d = await api("/me/status", {
      method: "PATCH",
      body: { estado: el.dataset.v },
    });
    S.user = d.user;
    toast("Estado actualizado. Tu familia fue notificada.", "ok");
    render();
  },
  share: async () => {
    const d = await api("/me/settings", {
      method: "PATCH",
      body: { compartirUbicacion: !S.user.compartirUbicacion },
    });
    S.user = d.user;
    toast(
      d.user.compartirUbicacion
        ? "Tus familiares ya pueden ver tu ubicación."
        : "Dejaste de compartir tu ubicación.",
      "ok",
    );
    render();
  },
  repSet: async (el) => {
    await api(`/reports/${el.dataset.v}`, {
      method: "PATCH",
      body: { estado: el.dataset.s },
    });
    toast("Reporte actualizado", "ok");
    await refresh();
  },
  sosSet: async (el) => {
    await api(`/sos/${el.dataset.v}`, {
      method: "PATCH",
      body: { estado: el.dataset.s },
    });
    toast("SOS actualizado", "ok");
    await refresh();
  },
  sosCancel: async () => {
    await api("/sos/mine/cancel", { method: "PATCH" });
    toast("SOS cancelado");
    await refresh();
  },
  routeTo: (el) => {
    S.routeTo = el.value;
    render();
  },
  howto: (el) => {
    S.routeTo = el.dataset.v;
    go("app/mapa");
  },
  arrive: async (el) => {
    const d = await api(`/shelters/${el.dataset.v}/arrive`, { method: "POST" });
    S.user = d.user;
    toast(
      `Llegada confirmada en ${d.shelter.nombre}. Tu familia fue notificada.`,
      "ok",
    );
    await refresh();
  },
  shAdj: async (el) => {
    await api(`/shelters/${el.dataset.v}`, {
      method: "PATCH",
      body: { delta: Number(el.dataset.d) },
    });
    await refresh();
  },
  shClose: async (el) => {
    const s = find(S.shelters, el);
    await api(`/shelters/${s.id}`, {
      method: "PATCH",
      body: { cerrado: !s.cerrado },
    });
    await refresh();
  },
  famRequest: async (el) => {
    await api("/family/request", {
      method: "POST",
      body: { userId: el.dataset.v, relacion: $("#famRel").value },
    });
    toast("Solicitud enviada", "ok");
    await refresh();
  },
  famAccept: async (el) => {
    await api(`/family/${el.dataset.v}/accept`, { method: "POST" });
    toast("Vínculo familiar creado", "ok");
    await refresh();
  },
  famRemove: async (el) => {
    await api(`/family/${el.dataset.v}`, { method: "DELETE" });
    await refresh();
  },
};
const FORMS = {
  login: (f) =>
    submit(f, async () =>
      enter(
        (
          await api("/auth/login", {
            method: "POST",
            body: Object.fromEntries(new FormData(f)),
          })
        ).user,
      ),
    ),
  registro: (f) =>
    submit(f, async () => {
      const b = Object.fromEntries(new FormData(f));
      if (b.rol !== "serenazgo") delete b.codigoSerenazgo;
      enter((await api("/auth/register", { method: "POST", body: b })).user);
    }),
  alertCreate: (f) =>
    submit(f, async () => {
      await api("/alerts", {
        method: "POST",
        body: Object.fromEntries(new FormData(f)),
      });
      S.pick = null;
      closeModal();
      toast("Alerta enviada a las personas de la zona", "ok");
      await refresh();
    }),
  report: (f) =>
    submit(f, async () => {
      const p = here();
      await api("/reports", {
        method: "POST",
        body: {
          ...Object.fromEntries(new FormData(f)),
          lat: p.lat,
          lng: p.lng,
        },
      });
      toast("Reporte enviado. ¡Gracias por ayudar!", "ok");
      await refresh();
    }),
  sos: (f) =>
    submit(f, async () => {
      const p = here();
      await api("/sos", {
        method: "POST",
        body: {
          mensaje: new FormData(f).get("mensaje"),
          lat: p.lat,
          lng: p.lng,
        },
      });
      toast("🆘 SOS enviado a Serenazgo", "ok");
      await refresh();
    }),
  famSearch: (f) =>
    submit(f, async () => {
      const q = new FormData(f).get("q");
      const { users } = await api("/family/search?q=" + encodeURIComponent(q));
      $("#famResults").innerHTML = users.length
        ? `<div class="list">${users.map((u) => `<div><div class="sp"><b>${esc(u.nombre)} ${esc(u.apellido)}</b> <span class="xs muted">@${esc(u.usuario)}</span></div><button class="sm-btn navy" data-a="famRequest" data-v="${u.id}">Conectar</button></div>`).join("")}</div>`
        : '<p class="sm muted mt">No encontramos a nadie con ese dato.</p>';
    }),
};
function enter(user) {
  S.user = user;
  S.loaded = false;
  go("app/dashboard");
}

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-a]");
  if (!el || el.tagName === "SELECT") return;
  const fn = ACT[el.dataset.a];
  if (fn) Promise.resolve(fn(el, e)).catch((err) => toast(err.message, "err"));
});
document.addEventListener("change", (e) => {
  const el = e.target;
  if (el.matches("select[data-a]") && ACT[el.dataset.a]) ACT[el.dataset.a](el);
  if (el.name === "rol") {
    const c = $("#codeField");
    if (c) c.hidden = el.value !== "serenazgo";
  }
});
document.addEventListener("submit", (e) => {
  const f = e.target.closest("form[data-form]");
  if (f && FORMS[f.dataset.form]) {
    e.preventDefault();
    FORMS[f.dataset.form](f);
  }
});
$("#modal").addEventListener("click", (e) => {
  if (e.target === e.currentTarget) closeModal();
});

/* ============ TIEMPO REAL (SSE) ============ */
let es;
function startStream() {
  if (es || !S.user) return;
  es = new EventSource("/api/stream");
  const on = (ev, fn) =>
    es.addEventListener(ev, (e) => {
      try {
        fn(JSON.parse(e.data));
      } catch {
        /* ignorar */
      }
    });
  on("alert", (a) => {
    toast(`🚨 ${LV[a.nivel][0]}: ${a.titulo}`, "err");
    softRefresh();
  });
  on("report", (r) => {
    toast(`📋 Nuevo reporte: ${RT[r.tipo]} · ${r.referencia}`);
    softRefresh();
  });
  on("sos", (o) => {
    toast(`🆘 Nuevo SOS: ${o.nombre}`, "err");
    softRefresh();
  });
  on("family", (d) => {
    toast(d.msg);
    softRefresh();
  });
  on("refresh", () => softRefresh());
}
function stopStream() {
  if (es) {
    es.close();
    es = null;
  }
  if (watchId != null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
  clearInterval(poll);
  poll = null;
}

/* ============ UBICACIÓN (alertas por zona) ============ */
let watchId = null,
  lastSent = 0,
  firstFix = true,
  poll = null;
function startLocation() {
  if (watchId != null || !navigator.geolocation) return;
  watchId = navigator.geolocation.watchPosition(
    (p) => {
      const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
      const moved = !S.pos || hav(S.pos, pos) > 50;
      S.pos = pos;
      if (moved && Date.now() - lastSent > 30000) {
        lastSent = Date.now();
        api("/me/location", { method: "PATCH", body: pos })
          .then(() => {
            if (firstFix) {
              firstFix = false;
              softRefresh();
            }
          })
          .catch(() => {});
      }
    },
    () =>
      toast(
        "No pudimos acceder a tu ubicación. Usamos tu última ubicación conocida; las alertas por zona dependen de ella.",
      ),
    { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 },
  );
}

/* ============ RENDER Y RUTEO ============ */
function render(focus = false) {
  MAPS.length = 0;
  const a = $("#app");
  a.innerHTML =
    S.view === "login"
      ? loginView()
      : S.view === "registro"
        ? registerView()
        : shell();
  document.title =
    (S.view === "app"
      ? NAV[S.user.rol].find((n) => n[0] === S.page)?.[1] || "Panel"
      : S.view === "login"
        ? "Iniciar sesión"
        : "Crear cuenta") + " · SafeAlert";
  initMaps();
  if (focus) $("#main h1")?.focus({ preventScroll: true });
}
async function route() {
  const p = location.hash.replace(/^#\/?/, "").split("/");
  if (p[0] === "login" || p[0] === "registro") {
    if (S.user) return go("app/dashboard");
    S.view = p[0];
    return render(true);
  }
  if (!S.user) return go("login");
  S.view = "app";
  S.page = Object.hasOwn(PAGES[S.user.rol], p[1]) ? p[1] : "dashboard";
  closeModal();
  if (!S.loaded) {
    try {
      await loadAll();
    } catch (e) {
      toast(e.message, "err");
    }
  }
  render(true);
  window.scrollTo(0, 0);
  startStream();
  startLocation();
  if (!poll) poll = setInterval(softRefresh, 60000); // respaldo por si se corta la conexión en vivo
}
async function boot() {
  S.config = await api("/config").catch(() => ({}));
  try {
    S.user = (await api("/auth/me")).user;
  } catch {
    S.user = null;
  }
  window.addEventListener("hashchange", route);
  if (!location.hash) location.hash = S.user ? "#/app/dashboard" : "#/login";
  else route();
}
boot();
