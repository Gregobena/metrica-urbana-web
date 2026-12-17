// Código compartido por todas las páginas: menú lateral, filtros globales,
// pedidos a la API y formato de números.

const COLOR_BARRAS = "#4C78A8";
const COLOR_RESALTADO = "#F58518";

const MENU = [
  { grupo: "Mercado", items: [
    { href: "/analisis", texto: "📊 Análisis General" },
    { href: "/competencia", texto: "🎯 Competencia" },
    { href: "/mapa", texto: "🗺️ Mapa General" },
  ]},
  { grupo: "Zonas", items: [
    { href: "/zona", texto: "📍 Análisis por Zona" },
    { href: "/buscador", texto: "🔍 Mapa Buscador" },
  ]},
  { grupo: "Evolución", items: [{ texto: "📈 Evolución del Mercado (próximamente)" }] },
];

// ---------- Formato (estilo argentino: 1.234.567,8) ----------
function fmt(valor, conSigno = false) {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return "Sin datos";
  const dec = Math.abs(valor) < 100 ? 1 : 0;
  const txt = Math.abs(valor).toLocaleString("es-AR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const signo = valor < 0 ? "-" : (conSigno ? "+" : "");
  return signo + txt;
}
function fmtPct(valor) {
  if (valor === null || valor === undefined) return "Sin datos";
  return (valor >= 0 ? "+" : "-") + Math.abs(valor).toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " %";
}
function esc(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---------- Filtros globales (se recuerdan entre páginas) ----------
let SIN_ZONA = false;
const filtros = JSON.parse(localStorage.getItem("mu_filtros") || "{}");

function paramsFiltros(extra = {}) {
  const p = new URLSearchParams();
  for (const k of ["tipo", "zona", "operacion"]) if (filtros[k] && !(k === "zona" && SIN_ZONA)) p.set(k, filtros[k]);
  for (const [k, v] of Object.entries(extra)) {
    if (Array.isArray(v)) v.forEach(x => p.append(k, x));
    else if (v !== undefined && v !== null) p.set(k, v);
  }
  return p.toString();
}

async function api(ruta, extra = {}) {
  const r = await fetch(`/api/${ruta}?${paramsFiltros(extra)}`);
  if (r.status === 401) { location.href = "/login"; throw new Error("sin sesión"); }
  if (!r.ok) throw new Error(`Error ${r.status} en ${ruta}`);
  return r.json();
}

// ---------- Armado del menú lateral ----------
// opciones.sinZona = true: la página elige la zona por su cuenta y no usa ese filtro global
async function iniciarPagina(alCambiarFiltros, opciones = {}) {
  SIN_ZONA = !!opciones.sinZona;
  const lateral = document.getElementById("lateral");
  let html = `<div class="marca">Métrica Urbana<small>Mercado inmobiliario · La Plata</small></div><nav class="nav">`;
  for (const g of MENU) {
    html += `<div class="nav-grupo">${g.grupo}</div>`;
    for (const it of g.items) {
      if (it.href) html += `<a href="${it.href}" class="${location.pathname === it.href ? "activo" : ""}">${it.texto}</a>`;
      else html += `<span class="pronto" title="Próximamente">${it.texto}</span>`;
    }
  }
  html += `</nav><div class="filtros"><div class="nav-grupo">Filtros globales</div>
    <label>Operación</label><select id="f-operacion"></select>
    <label>Tipo de propiedad</label><select id="f-tipo"></select>
    <label ${opciones.sinZona ? "hidden" : ""}>Zona de La Plata</label><select id="f-zona" ${opciones.sinZona ? "hidden" : ""}></select>
    <div id="demo"></div></div>
    <div class="usuario" id="usuario"></div>`;
  lateral.innerHTML = html;

  const [opc, yo] = await Promise.all([api("filtros"), api("yo")]);
  document.getElementById("usuario").innerHTML = `Sesión: <b>${esc(yo.nombre)}</b><br><a href="/logout">Cerrar sesión</a>`;
  if (opc.demo) document.getElementById("demo").innerHTML = `<p class="demo">Modo demo: datos inventados</p>`;

  if (!filtros.operacion) filtros.operacion = opc.operacion_defecto;
  llenarSelect("f-operacion", opc.operaciones, "operacion", o => o === "Todas" ? "Todas" : o[0].toUpperCase() + o.slice(1));
  llenarSelect("f-tipo", opc.tipos, "tipo");
  llenarSelect("f-zona", opc.zonas, "zona");

  for (const k of ["operacion", "tipo", "zona"]) {
    document.getElementById(`f-${k}`).addEventListener("change", e => {
      filtros[k] = e.target.value;
      localStorage.setItem("mu_filtros", JSON.stringify(filtros));
      alCambiarFiltros();
    });
  }
  alCambiarFiltros();
}

function llenarSelect(id, opciones, clave, etiqueta = x => x) {
  const sel = document.getElementById(id);
  if (!opciones.includes(filtros[clave])) filtros[clave] = opciones[0];
  sel.innerHTML = opciones.map(o => `<option value="${esc(o)}">${esc(etiqueta(o))}</option>`).join("");
  sel.value = filtros[clave];
}

function opcionesSelect(sel, lista, valor) {
  sel.innerHTML = lista.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join("");
  if (valor && lista.includes(valor)) sel.value = valor;
}

const PLOTLY_CONFIG = { displaylogo: false, responsive: true };
const PLOTLY_LAYOUT = {
  separators: ",.", margin: { l: 10, r: 30, t: 40, b: 40 },
  font: { family: "Inter, system-ui, sans-serif", size: 12 },
  paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)",
};

// ---------- Mapas (MapLibre GL JS + OpenFreeMap: gratis, sin clave) ----------
const ESTILOS_MAPA = {
  "Oscuro": "https://tiles.openfreemap.org/styles/dark",
  "Claro": "https://tiles.openfreemap.org/styles/positron",
  "Calles": "https://tiles.openfreemap.org/styles/liberty",
};

function estiloGuardado() {
  return ESTILOS_MAPA[localStorage.getItem("mu_estilo_mapa")] || ESTILOS_MAPA["Oscuro"];
}

function selectorEstilo(mapa, contenedorId) {
  const sel = document.getElementById(contenedorId);
  const guardado = ESTILOS_MAPA[localStorage.getItem("mu_estilo_mapa")] ? localStorage.getItem("mu_estilo_mapa") : "Oscuro";
  sel.innerHTML = Object.keys(ESTILOS_MAPA).map(n => `<option ${n === guardado ? "selected" : ""}>${n}</option>`).join("");
  sel.addEventListener("change", () => {
    localStorage.setItem("mu_estilo_mapa", sel.value);
    mapa.setStyle(ESTILOS_MAPA[sel.value]);
  });
}

function colorEscala(valor, vmin, vmax, paleta) {
  let t = (vmax > vmin && valor !== null && valor !== undefined) ? (valor - vmin) / (vmax - vmin) : 0.5;
  t = Math.min(1, Math.max(0, t));
  const pos = t * (paleta.length - 1), i = Math.min(Math.floor(pos), paleta.length - 2), f = pos - i;
  const c = paleta[i].map((x, k) => Math.round(x + f * (paleta[i + 1][k] - x)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function cuantil(valores, q) {
  const v = valores.filter(x => x !== null && x !== undefined && !Number.isNaN(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const pos = (v.length - 1) * q, base = Math.floor(pos);
  return v[base + 1] !== undefined ? v[base] + (pos - base) * (v[base + 1] - v[base]) : v[base];
}

const miles = (v, pre = "") => (v === null || v === undefined) ? "s/d" : pre + Math.round(v).toLocaleString("es-AR");
