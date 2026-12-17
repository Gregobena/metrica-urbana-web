// Página Mapa General: MapLibre GL JS con un punto por propiedad.

const $ = id => document.getElementById(id);

const PALETA_PRECIO = [[44, 123, 182], [171, 217, 233], [255, 255, 191], [253, 174, 97], [215, 25, 28]];
const PALETA_INTERES = [[215, 25, 28], [253, 174, 97], [255, 255, 191], [166, 217, 106], [26, 150, 65]];

const mapa = new maplibregl.Map({
  container: "mapa",
  style: estiloGuardado(),
  center: [-57.955, -34.921],
  zoom: 12.5,
  attributionControl: { compact: true },
});
selectorEstilo(mapa, "estilo");
mapa.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");

let puntos = [];
let geojson = { type: "FeatureCollection", features: [] };
let primeraVez = true;

// ---------- ficha de cada propiedad ----------
function urlZonaprop(u) {
  if (!u) return null;
  u = String(u).trim();
  if (!u) return null;
  if (/^https?:\/\//.test(u)) return u;
  return "https://www.zonaprop.com.ar" + (u.startsWith("/") ? u : "/" + u);
}
function ficha(p, conLink) {
  const ant = !p.ant ? "s/d" : (["En construcción", "A estrenar"].includes(p.ant) ? p.ant : p.ant + " años");
  const op = p.op ? p.op[0].toUpperCase() + p.op.slice(1) : "s/d";
  const link = urlZonaprop(p.url);
  return `<div class="ficha"><b class="dir">${esc(p.dir || "s/d")}</b><br>
    <span class="gris">${esc(p.zona || "s/d")} | ${esc(p.tipo || "s/d")} | ${esc(op)}</span><hr>
    💰 <b>${miles(p.precio, "USD ")}</b> (${miles(p.m2, "USD ")}/m²)<br>
    🏢 Expensas: ${p.exp ? miles(p.exp, "$ ") : "s/d"}<br>
    📐 ${miles(p.cub)} m² cub. / ${miles(p.sup)} m² tot.<br>
    🛏️ ${miles(p.amb)} amb | ${miles(p.ban)} baños | ${miles(p.coch)} coch.<br>
    🏗️ ${esc(ant)}<hr>
    <small class="gris">🏛️ ${esc(p.inmo || "s/d")}<br>
    ⏱️ Publicada hace ${miles(p.dias || 1)} días | ${miles(p.vis || 0)} visitas (${(p.vdia || 0).toFixed(1).replace(".", ",")}/día)</small>
    ${conLink && link ? `<br><a href="${esc(link)}" target="_blank" rel="noopener">Abrir en ZonaProp ↗</a>` : ""}</div>`;
}

function leyenda(paleta, min, max) {
  const g = paleta.map(([r, g, b]) => `rgb(${r},${g},${b})`).join(",");
  $("leyenda").innerHTML = `<span>${esc(min)}</span><div class="barra" style="background:linear-gradient(to right,${g})"></div><span>${esc(max)}</span>`;
}

// ---------- capa de puntos ----------
function armarGeojson() {
  const porInteres = $("color-por").value.startsWith("Interés");
  const campo = porInteres ? "vdia" : "m2";
  const paleta = porInteres ? PALETA_INTERES : PALETA_PRECIO;
  const vals = puntos.map(p => p[campo]);
  const vmin = cuantil(vals, 0.05), vmax = cuantil(vals, 0.95);
  porInteres ? leyenda(paleta, "Poco interés (posible sobrevaluada)", "Mucho interés (se mueve rápido)")
             : leyenda(paleta, "Más barato", "Más caro");

  const campoTam = { "Superficie total": "sup", "Precio total": "precio", "Visitas": "vis" }[$("tam-por").value];
  let tmin, tmax;
  if (campoTam) { const t = puntos.map(p => p[campoTam]); tmin = cuantil(t, 0.05); tmax = cuantil(t, 0.95); }

  geojson = {
    type: "FeatureCollection",
    features: puntos.map((p, i) => {
      let radio = 6;
      if (campoTam && tmax > tmin) {
        const v = p[campoTam] ?? (tmin + tmax) / 2;
        radio = 3.5 + Math.min(1, Math.max(0, (v - tmin) / (tmax - tmin))) * 10;
      }
      return { type: "Feature", geometry: { type: "Point", coordinates: [p.lon, p.lat] },
               properties: { i, color: colorEscala(p[campo], vmin, vmax, paleta), radio } };
    }),
  };
  const fuente = mapa.getSource("props");
  if (fuente) fuente.setData(geojson);
}

function agregarCapas() {
  if (mapa.getSource("props")) return;
  mapa.addSource("props", { type: "geojson", data: geojson });
  mapa.addLayer({
    id: "props", type: "circle", source: "props",
    paint: {
      "circle-color": ["get", "color"],
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, ["*", ["get", "radio"], 0.6], 15, ["get", "radio"], 18, ["*", ["get", "radio"], 1.8]],
      "circle-opacity": 0.85,
      "circle-stroke-color": "rgba(255,255,255,0.45)",
      "circle-stroke-width": 1,
    },
  });
}
mapa.on("style.load", agregarCapas);

// hover: ficha flotante; click: ficha fija con link al aviso
const popupHover = new maplibregl.Popup({ closeButton: false, closeOnClick: false, maxWidth: "300px", offset: 10 });
mapa.on("mousemove", "props", e => {
  mapa.getCanvas().style.cursor = "pointer";
  const p = puntos[e.features[0].properties.i];
  popupHover.setLngLat([p.lon, p.lat]).setHTML(ficha(p, false)).addTo(mapa);
});
mapa.on("mouseleave", "props", () => { mapa.getCanvas().style.cursor = ""; popupHover.remove(); });
mapa.on("click", "props", e => {
  popupHover.remove();
  const p = puntos[e.features[0].properties.i];
  new maplibregl.Popup({ maxWidth: "300px", offset: 10 }).setLngLat([p.lon, p.lat]).setHTML(ficha(p, true)).addTo(mapa);
});

// ---------- carga ----------
function seleccion(id) { return [...$(id).selectedOptions].map(o => o.value); }
let listaInmos = [];
function inmoElegida() {
  const v = $("f-inmo").value.trim();
  return listaInmos.includes(v) ? [v] : [];
}
async function cargarPuntos() {
  $("mapa").classList.add("cargando");
  try {
    const d = await api("mapa/puntos", { antiguedad: seleccion("f-ant"), inmo: inmoElegida() });
    puntos = d.puntos;
    const r = d.resumen;
    $("bajada").innerHTML = `Tipo de propiedad: <b>${esc(filtros.tipo || "Todas")}</b> | Mostrando <b>${miles(r.cantidad)}</b> propiedades con ubicación.`;
    $("metricas").innerHTML = [
      ["Mediana USD/m²", miles(r.mediana_m2)], ["Mediana de precio", miles(r.mediana_precio, "USD ")],
      ["Interés mediano (visitas/día)", r.mediana_vdia === null ? "s/d" : r.mediana_vdia.toFixed(1).replace(".", ",")],
    ].map(([t, v]) => `<div class="metrica"><div class="t">${t}</div><div class="v">${v}</div></div>`).join("");
    $("nota-mapa").textContent = puntos.length
      ? "Pasá el mouse sobre un punto para ver la ficha. Clickealo para fijarla y abrir el aviso en ZonaProp."
      : "No hay propiedades con coordenadas para los filtros elegidos.";
    armarGeojson();
    if (primeraVez && puntos.length) {
      // se encuadra el 96% central de los puntos (los extremos no alejan el zoom)
      const lats = puntos.map(p => p.lat), lons = puntos.map(p => p.lon);
      mapa.fitBounds([[cuantil(lons, 0.02), cuantil(lats, 0.02)], [cuantil(lons, 0.98), cuantil(lats, 0.98)]],
                     { padding: 30, maxZoom: 15, duration: 0 });
      primeraVez = false;
    }
  } finally { $("mapa").classList.remove("cargando"); }
}

async function recargar() {
  const o = await api("mapa/opciones");
  const antSel = seleccion("f-ant");
  $("f-ant").innerHTML = o.antiguedades.map(a => `<option ${antSel.includes(a) ? "selected" : ""}>${esc(a)}</option>`).join("");
  listaInmos = o.inmobiliarias;
  $("inmo-lista").innerHTML = listaInmos.map(a => `<option value="${esc(a)}">`).join("");
  await cargarPuntos();
}

$("color-por").addEventListener("change", armarGeojson);
$("tam-por").addEventListener("change", armarGeojson);
$("f-ant").addEventListener("change", cargarPuntos);
$("f-inmo").addEventListener("input", () => {
  const v = $("f-inmo").value.trim();
  if (v === "" || listaInmos.includes(v)) cargarPuntos();
});
$("limpiar").addEventListener("click", () => {
  [...$("f-ant").options].forEach(o => o.selected = false);
  $("f-inmo").value = "";
  cargarPuntos();
});

iniciarPagina(recargar);
