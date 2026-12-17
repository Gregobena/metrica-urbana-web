// Página Competencia: pide los datos a la API y dibuja con Plotly.js

const $ = id => document.getElementById(id);
let OPC = null;
let excluidas = [];

// ---------- Gráficos ----------
function limpiar(div) { Plotly.purge(div); $(div).innerHTML = ""; }

function torta(div, datos, titulo, resaltar = null) {
  limpiar(div);
  const items = [...datos.top];
  if (datos.otras) items.push({ nombre: "Otras", valor: datos.otras });
  Plotly.newPlot(div, [{
    type: "pie", labels: items.map(i => i.nombre), values: items.map(i => i.valor), sort: false,
    pull: items.map(i => i.nombre === resaltar ? 0.12 : 0), textinfo: "percent",
    hovertemplate: "%{label}: %{percent}<extra></extra>",
  }], { ...PLOTLY_LAYOUT, title: { text: titulo, font: { size: 14 } }, height: 420,
        legend: { title: { text: "Inmobiliaria" } } }, PLOTLY_CONFIG);
}

function barras(div, items, titulo, resaltar = null) {
  limpiar(div);
  const max = Math.max(...items.map(i => i.valor || 0));
  const formato = max < 100 ? ",.1f" : ",.0f";
  const orden = [...items].reverse();
  Plotly.newPlot(div, [{
    type: "bar", orientation: "h", x: orden.map(i => i.valor), y: orden.map(i => i.nombre),
    marker: { color: orden.map(i => i.nombre === resaltar ? COLOR_RESALTADO : COLOR_BARRAS) },
    texttemplate: "%{x:" + formato + "}", textposition: "outside", cliponaxis: false,
    hovertemplate: "%{y}: %{x:" + formato + "}<extra></extra>",
  }], { ...PLOTLY_LAYOUT, title: { text: titulo, font: { size: 14 } },
        height: 120 + 35 * items.length, margin: { l: 10, r: 70, t: 40, b: 30 },
        yaxis: { automargin: true }, xaxis: { automargin: true } }, PLOTLY_CONFIG);
}

function sinDatos(div, texto) {
  limpiar(div);
  $(div).innerHTML = `<p class="aviso">${esc(texto)}</p>`;
}

async function conCarga(id, fn) {
  $(id).classList.add("cargando");
  try { await fn(); } catch (e) { console.error(e); }
  finally { $(id).classList.remove("cargando"); }
}

// ---------- Secciones ----------
async function seccionTotales() {
  await conCarga("sec-totales", async () => {
    const variable = $("tot-variable").value;
    const d = await api("competencia/totales", { variable, excluir: excluidas });
    if (!d.top.length) { sinDatos("tot-torta", "No hay datos para esta opción."); limpiar("tot-barras"); return; }
    $("tot-nota").textContent = variable.startsWith("Cantidad")
      ? "Los porcentajes se calculan solo sobre los avisos de este tipo, no sobre todas las publicaciones."
      : "Clickeá los nombres de la leyenda para quitarlos del gráfico.";
    torta("tot-torta", d, `${variable}: participación de cada inmobiliaria`);
    barras("tot-barras", d.top, `${variable}: top ${OPC.cant_graficos} inmobiliarias`);
  });
}

async function seccionPromedios() {
  await conCarga("sec-promedios", async () => {
    const variable = $("prom-variable").value;
    const min = Math.max(1, parseInt($("prom-min").value) || 1);
    const d = await api("competencia/promedios", { variable, min_avisos: min, excluir: excluidas });
    if (!d.top.length) { sinDatos("prom-barras", `Ninguna inmobiliaria tiene ${min} avisos o más para esta opción.`); $("prom-nota").textContent = ""; return; }
    $("prom-nota").textContent = `Promedio = suma del valor / cantidad de avisos de cada inmobiliaria. Solo aparecen las que tienen al menos ${min} avisos para esta variable.`;
    barras("prom-barras", d.top, `${variable}: top ${OPC.cant_graficos} inmobiliarias`);
  });
}

function tablaRanking(id, filas, clase) {
  $(id).innerHTML = `<tr><th>Inmobiliaria</th><th class="num">Valor</th><th class="num">vs. promedio</th><th class="num">vs. promedio %</th></tr>` +
    filas.map(f => `<tr class="${clase}"><td>${esc(f.nombre)}</td><td class="num">${fmt(f.valor)}</td><td class="num">${fmt(f.dif, true)}</td><td class="num">${fmtPct(f.dif_pct)}</td></tr>`).join("");
}

async function seccionComparativa() {
  await conCarga("sec-comparativa", async () => {
    const d = await api("competencia/comparativa", { variable: $("comp-variable").value, excluir: excluidas });
    $("comp-prom").textContent = d.promedio === null ? "No hay datos para esta opción." : `Promedio entre inmobiliarias: ${fmt(d.promedio)}`;
    tablaRanking("comp-altos", d.altos, "verde");
    tablaRanking("comp-bajos", d.bajos, "rojo");
  });
}

let pedidoInmo = 0;
async function seccionInmobiliaria() {
  const nro = ++pedidoInmo;
  const nombre = $("inmo-buscar").value.trim();
  if (!OPC || !OPC.inmobiliarias.includes(nombre)) {
    $("inmo-vacio").hidden = false; $("inmo-contenido").hidden = true; return;
  }
  const variable = $("inmo-variable").value;
  const d = await api("competencia/inmobiliaria", { nombre, variable });
  if (nro !== pedidoInmo) return;  // llegó una respuesta vieja: se ignora
  if (!d.existe) { $("inmo-vacio").hidden = false; $("inmo-contenido").hidden = true; return; }
  $("inmo-vacio").hidden = true; $("inmo-contenido").hidden = false;

  const r = d.resumen;
  $("inmo-metricas").innerHTML = [
    ["Cantidad de avisos", fmt(r.avisos)], ["Visitas totales", fmt(r.visitas)],
    ["Valor total (USD)", fmt(r.valor)], ["Puesto por cantidad de avisos", `${r.puesto} de ${r.de}`],
  ].map(([t, v]) => `<div class="metrica"><div class="t">${t}</div><div class="v">${v}</div></div>`).join("");

  if (!d.grafico) {
    sinDatos("inmo-grafico", `${nombre} no tiene avisos para «${variable}».`); $("inmo-nota").textContent = "";
  } else if ($("inmo-tipo").value === "Barras") {
    barras("inmo-grafico", d.grafico.top, `${variable}: ${nombre} frente al top ${OPC.cant_graficos}`, nombre);
    $("inmo-nota").textContent = "La inmobiliaria elegida aparece en naranja.";
  } else {
    torta("inmo-grafico", d.grafico, `${variable}: ${nombre} frente al top ${OPC.cant_graficos}`, nombre);
    $("inmo-nota").textContent = "La porción de la inmobiliaria elegida aparece separada.";
  }

  $("inmo-tabla").innerHTML = `<tr><th>Variable</th><th class="num">${esc(nombre)}</th><th class="num">Promedio del mercado</th><th class="num">Diferencia</th><th class="num">Diferencia %</th></tr>` +
    d.tabla.map(f => {
      const clase = f.valor === null ? "" : (f.valor > f.promedio ? "verde" : (f.valor < f.promedio ? "rojo" : ""));
      return `<tr><td>${esc(f.variable)}</td><td class="num ${clase}">${fmt(f.valor)}</td><td class="num">${fmt(f.promedio)}</td><td class="num">${fmt(f.dif, true)}</td><td class="num">${fmtPct(f.dif_pct)}</td></tr>`;
    }).join("");
}

function seccionesMercado() {
  seccionTotales(); seccionPromedios(); seccionComparativa();
}

// ---------- Carga inicial y cuando cambian los filtros globales ----------
async function recargar() {
  OPC = await api("competencia/opciones");
  if (!$("tot-variable").options.length) {
    opcionesSelect($("tot-variable"), OPC.totales);
    opcionesSelect($("prom-variable"), OPC.promedios);
    opcionesSelect($("comp-variable"), OPC.promedios);
    opcionesSelect($("inmo-variable"), OPC.especifico);
    $("prom-min").value = OPC.min_avisos;
  }
  excluidas = excluidas.filter(n => OPC.top_inmobiliarias.some(t => t.nombre === n));
  $("excluir").innerHTML = OPC.top_inmobiliarias.map(t =>
    `<label><input type="checkbox" value="${esc(t.nombre)}" ${excluidas.includes(t.nombre) ? "checked" : ""}> ${esc(t.nombre)} (${t.avisos} avisos)</label>`).join("");
  $("excluidas-txt").textContent = excluidas.length ? "Sin contar: " + excluidas.join(", ") : "";
  $("inmo-lista").innerHTML = OPC.inmobiliarias.map(n => `<option value="${esc(n)}">`).join("");
  seccionesMercado();
  seccionInmobiliaria();
}

$("excluir").addEventListener("change", () => {
  excluidas = [...$("excluir").querySelectorAll("input:checked")].map(i => i.value);
  $("excluidas-txt").textContent = excluidas.length ? "Sin contar: " + excluidas.join(", ") : "";
  seccionesMercado();
});
$("tot-variable").addEventListener("change", seccionTotales);
$("prom-variable").addEventListener("change", seccionPromedios);
$("prom-min").addEventListener("change", seccionPromedios);
$("comp-variable").addEventListener("change", seccionComparativa);
$("inmo-variable").addEventListener("change", seccionInmobiliaria);
$("inmo-tipo").addEventListener("change", seccionInmobiliaria);
$("inmo-buscar").addEventListener("input", seccionInmobiliaria);
iniciarPagina(recargar);
