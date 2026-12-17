// Página Mapa Buscador: propiedades dentro de un radio alrededor de un punto.

const $ = id => document.getElementById(id);

const LAT_MIN = -35.04, LAT_MAX = -34.83, LON_MIN = -58.12, LON_MAX = -57.84;
const FILAS_INICIALES = 10;

const guardado = JSON.parse(localStorage.getItem("mu_buscador") || "{}");
const estado = {
  lat: guardado.lat ?? -34.92145,
  lon: guardado.lon ?? -57.95453,
  radio: guardado.radio ?? 200,
};
let props = [];
let verTodas = false;

const mapa = new maplibregl.Map({
  container: "mapa", style: estiloGuardado(), center: [estado.lon, estado.lat], zoom: 15,
  attributionControl: { compact: true },
});
selectorEstilo(mapa, "estilo");
mapa.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");

// ---------- geometrías ----------
function circulo(lat, lon, radioM, n = 72) {
  const coords = [];
  for (let i = 0; i <= n; i++) {
    const ang = (i / n) * 2 * Math.PI;
    const dLat = (radioM / 111320) * Math.sin(ang);
    const dLon = (radioM / (111320 * Math.cos(lat * Math.PI / 180))) * Math.cos(ang);
    coords.push([lon + dLon, lat + dLat]);
  }
  return { type: "Feature", geometry: { type: "Polygon", coordinates: [coords] }, properties: {} };
}
const fc = features => ({ type: "FeatureCollection", features });
function datosCirculo() { return fc([circulo(estado.lat, estado.lon, estado.radio)]); }
function datosCentro() { return fc([{ type: "Feature", geometry: { type: "Point", coordinates: [estado.lon, estado.lat] }, properties: {} }]); }
function datosProps() {
  return fc(props.map((p, i) => ({ type: "Feature", geometry: { type: "Point", coordinates: [p.lon, p.lat] }, properties: { i } })));
}

function agregarCapas() {
  if (mapa.getSource("circulo")) return;
  mapa.addSource("circulo", { type: "geojson", data: datosCirculo() });
  mapa.addSource("centro", { type: "geojson", data: datosCentro() });
  mapa.addSource("props", { type: "geojson", data: datosProps() });
  mapa.addLayer({ id: "circulo-relleno", type: "fill", source: "circulo", paint: { "fill-color": "#4C78A8", "fill-opacity": 0.18 } });
  mapa.addLayer({ id: "circulo-borde", type: "line", source: "circulo", paint: { "line-color": "#F58518", "line-width": 2 } });
  mapa.addLayer({ id: "props", type: "circle", source: "props", paint: {
    "circle-color": "#4C78A8", "circle-radius": 6, "circle-stroke-color": "#fff", "circle-stroke-width": 1.2, "circle-opacity": 0.95 } });
  mapa.addLayer({ id: "centro", type: "circle", source: "centro", paint: {
    "circle-color": "#F58518", "circle-radius": 8, "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
}
mapa.on("style.load", agregarCapas);

function actualizarMapa() {
  mapa.getSource("circulo")?.setData(datosCirculo());
  mapa.getSource("centro")?.setData(datosCentro());
  mapa.getSource("props")?.setData(datosProps());
}

function encuadrar() {
  const c = circulo(estado.lat, estado.lon, estado.radio).geometry.coordinates[0];
  const lons = c.map(x => x[0]), lats = c.map(x => x[1]);
  mapa.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 40, duration: 400 });
}

// ---------- fichas ----------
function ficha(p) {
  return `<div class="ficha"><b class="dir">${esc(p.dir)}</b><br>
    <span class="gris">${esc(p.tipo)} · ${miles(p.precio, "USD ")} · ${miles(p.m2)} m² · ${miles(p.dist)} m del centro</span><br>
    🏛️ ${esc(p.inmo)}
    ${p.url ? `<br><a href="${esc(p.url)}" target="_blank" rel="noopener">Abrir en ZonaProp ↗</a>` : ""}</div>`;
}
const popupHover = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10 });
mapa.on("mousemove", "props", e => {
  mapa.getCanvas().style.cursor = "pointer";
  const p = props[e.features[0].properties.i];
  popupHover.setLngLat([p.lon, p.lat]).setHTML(ficha(p)).addTo(mapa);
});
mapa.on("mouseleave", "props", () => { mapa.getCanvas().style.cursor = ""; popupHover.remove(); });
mapa.on("click", "props", e => {
  popupHover.remove();
  const p = props[e.features[0].properties.i];
  new maplibregl.Popup({ offset: 10 }).setLngLat([p.lon, p.lat]).setHTML(ficha(p)).addTo(mapa);
});
// clic en cualquier otro lugar del mapa: mueve el centro de búsqueda
mapa.on("click", e => {
  if (mapa.getLayer("props") && mapa.queryRenderedFeatures(e.point, { layers: ["props"] }).length) return;
  moverCentro(e.lngLat.lat, e.lngLat.lng, false);
});

function moverCentro(lat, lon, centrarMapa) {
  estado.lat = +lat.toFixed(5); estado.lon = +lon.toFixed(5);
  $("coords").value = `${estado.lat.toFixed(5)}, ${estado.lon.toFixed(5)}`;
  $("coords-error").hidden = true;
  buscar();
  if (centrarMapa) encuadrar();
}

// ---------- búsqueda ----------
function ambientesElegidos() { return [...$("ambientes").querySelectorAll("input:checked")].map(i => +i.value); }

let pedido = 0;
async function buscar() {
  localStorage.setItem("mu_buscador", JSON.stringify(estado));
  actualizarMapa();
  const m2 = parseFloat($("m2").value) || null;
  $("m2-rango").innerHTML = m2 ? `Rango aplicado (±25%): <b>${miles(m2 * 0.75)} m²</b> a <b>${miles(m2 * 1.25)} m²</b>` : "";
  const nro = ++pedido;
  $("resultados").classList.add("cargando");
  try {
    const d = await api("buscador", { lat: estado.lat, lon: estado.lon, radio: estado.radio, ambientes: ambientesElegidos(), m2 });
    if (nro !== pedido) return;
    props = d.propiedades;
    actualizarMapa();
    mostrarResultados(d.resumen);
  } finally { $("resultados").classList.remove("cargando"); }
}

function mostrarResultados(r) {
  $("resumen-busqueda").innerHTML = `Centro actual: <b>${estado.lat.toFixed(5)}, ${estado.lon.toFixed(5)}</b> | Radio: <b>${miles(estado.radio)} m</b> | Propiedades encontradas: <b>${miles(r.cantidad)}</b>`;
  if (!props.length) {
    $("tabla").innerHTML = `<tr><td><p class="aviso">No se encontraron propiedades dentro de este radio con los filtros aplicados. Probá ampliar el radio o relajar los filtros.</p></td></tr>`;
    $("ver-todas").hidden = true; $("metricas").innerHTML = ""; $("nota-analisis").textContent = "";
    return;
  }
  const visibles = verTodas ? props : props.slice(0, FILAS_INICIALES);
  $("tabla").innerHTML = `<tr><th>Tipo</th><th class="num">Precio (USD)</th><th class="num">Metros²</th><th class="num">USD/m²</th>
    <th>Inmobiliaria</th><th>Dirección</th><th class="num">Amb.</th><th class="num">Distancia</th><th>Link</th></tr>` +
    visibles.map((p, i) => `<tr class="clic" data-i="${i}"><td>${esc(p.tipo)}</td><td class="num">${miles(p.precio)}</td><td class="num">${miles(p.m2)}</td>
      <td class="num">${miles(p.usd_m2)}</td><td>${esc(p.inmo)}</td><td>${esc(p.dir)}</td><td class="num">${miles(p.amb)}</td>
      <td class="num">${miles(p.dist)} m</td><td>${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">Ver ↗</a>` : ""}</td></tr>`).join("");
  $("ver-todas").hidden = props.length <= FILAS_INICIALES;
  $("ver-todas").textContent = verTodas ? `Mostrar solo las primeras ${FILAS_INICIALES}` : `Mostrar las ${miles(props.length)} propiedades encontradas`;

  $("metricas").innerHTML = [
    ["Precio por m² promedio", miles(r.usd_m2, "USD ") + "/m²"], ["Metros cuadrados promedio", miles(r.m2) + " m²"],
    ["Precio promedio", miles(r.precio, "USD ")], ["Cantidad de publicaciones", miles(r.cantidad)],
    ["Tiempo en mercado promedio", miles(r.dias) + " días"],
    ["Visitas promedio", r.visitas === null ? "s/d" : r.visitas.toFixed(1).replace(".", ",")],
  ].map(([t, v]) => `<div class="metrica"><div class="t">${t}</div><div class="v">${v}</div></div>`).join("");
  $("nota-analisis").textContent = `Resumen de las ${miles(r.cantidad)} publicaciones activas dentro de un radio de ${miles(estado.radio)} m del punto elegido, con los filtros aplicados. ` +
    "El tiempo en mercado y las visitas promedio ayudan a estimar el ritmo de rotación y el interés en la zona.";
}

// clic en una fila de la tabla: centra el mapa en esa propiedad
$("tabla").addEventListener("click", e => {
  const fila = e.target.closest("tr.clic");
  if (!fila || e.target.tagName === "A") return;
  const p = props[+fila.dataset.i];
  mapa.flyTo({ center: [p.lon, p.lat], zoom: 17 });
  new maplibregl.Popup({ offset: 10 }).setLngLat([p.lon, p.lat]).setHTML(ficha(p)).addTo(mapa);
  $("mapa").scrollIntoView({ behavior: "smooth", block: "center" });
});

// ---------- controles ----------
$("ambientes").innerHTML = [1, 2, 3, 4, 5, 6, 7].map(a => `<label><input type="checkbox" value="${a}"> ${a}</label>`).join("");
$("ambientes").addEventListener("change", buscar);
$("m2").addEventListener("change", buscar);
$("radio").value = estado.radio; $("radio-txt").textContent = estado.radio;
$("radio").addEventListener("input", () => { estado.radio = +$("radio").value; $("radio-txt").textContent = estado.radio; actualizarMapa(); });
$("radio").addEventListener("change", () => { buscar(); encuadrar(); });
$("coords").value = `${estado.lat.toFixed(5)}, ${estado.lon.toFixed(5)}`;
$("coords").addEventListener("change", () => {
  const partes = $("coords").value.split(",").map(x => parseFloat(x.trim()));
  const ok = partes.length === 2 && partes[0] >= LAT_MIN && partes[0] <= LAT_MAX && partes[1] >= LON_MIN && partes[1] <= LON_MAX;
  if (!ok) { $("coords-error").hidden = false; return; }
  moverCentro(partes[0], partes[1], true);
});
$("ver-todas").addEventListener("click", () => { verTodas = !verTodas; buscar(); });

mapa.once("load", encuadrar);
iniciarPagina(buscar, { sinZona: true });
