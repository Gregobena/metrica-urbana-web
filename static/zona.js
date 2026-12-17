// Página Análisis por Zona

const $ = id => document.getElementById(id);

const num = (v, dec = 0, suf = "") => (v === null || v === undefined) ? "s/d"
  : v.toLocaleString("es-AR", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + suf;

function limpiar(div) { Plotly.purge(div); $(div).innerHTML = ""; }

function barrasVerticales(div, etiquetas, valores, textos, ejeY) {
  limpiar(div);
  const max = Math.max(...valores.filter(v => v !== null), 1);
  Plotly.newPlot(div, [{
    type: "bar", x: etiquetas, y: valores, text: textos, textposition: "outside", cliponaxis: false,
    marker: { color: COLOR_BARRAS }, hovertemplate: "%{x}: %{text}<extra></extra>",
  }], { ...PLOTLY_LAYOUT, height: 360, bargap: 0.35, yaxis: { title: ejeY, range: [0, max * 1.2], automargin: true },
        xaxis: { automargin: true } }, PLOTLY_CONFIG);
}

// filas: [{etiqueta, valor, texto, color}] — la primera queda arriba
function barrasHorizontales(div, filas, ejeX, altura = 300) {
  limpiar(div);
  if (!filas.length) { $(div).innerHTML = `<p class="aviso">No hay datos.</p>`; return; }
  const max = Math.max(...filas.map(f => f.valor || 0), 1);
  Plotly.newPlot(div, [{
    type: "bar", orientation: "h", x: filas.map(f => f.valor), y: filas.map(f => f.etiqueta),
    text: filas.map(f => f.texto), textposition: "outside", cliponaxis: false,
    marker: { color: filas.map(f => f.color || COLOR_BARRAS) }, hovertemplate: "%{y}: %{text}<extra></extra>",
  }], { ...PLOTLY_LAYOUT, height: altura, bargap: 0.3, margin: { l: 10, r: 80, t: 10, b: 40 },
        yaxis: { autorange: "reversed", automargin: true }, xaxis: { title: ejeX, range: [0, max * 1.3], automargin: true } }, PLOTLY_CONFIG);
}

// ---------- Zona elegida ----------
let pedido = 0;
async function cargarZona() {
  const nombre = $("zona").value;
  if (!nombre) return;
  const nro = ++pedido;
  $("contenido").classList.add("cargando");
  try {
    const d = await api("zona/analisis", { nombre });
    if (nro !== pedido) return;
    if (d.error) { $("error").textContent = d.error; $("error").hidden = false; $("contenido").hidden = true; return; }
    $("error").hidden = true; $("contenido").hidden = false;
    const tipo = filtros.tipo && filtros.tipo !== "Todas" ? filtros.tipo.toLowerCase() : "todos los tipos";
    $("zona-resumen").innerHTML = `<b>${esc(d.zona)}</b> | ${num(d.poblacion)} habitantes | ${num(d.radios)} radios censales | ${num(d.n_avisos)} avisos (${esc(tipo)})`;

    if (d.edades.every(e => e.valor === null)) $("g-edades").innerHTML = `<p class="aviso">Esta zona no tiene datos de edades en el censo.</p>`;
    else barrasVerticales("g-edades", d.edades.map(e => e.nombre), d.edades.map(e => e.valor), d.edades.map(e => num(e.valor, 1, " %")), "% de la población");

    // top 5 del censo: un gráfico por variable
    $("g-top5").innerHTML = d.top5.map((t, i) => `<div style="margin-top:14px"><b>${esc(t.titulo)}</b>
      ${t.sin_dato ? '<p class="nota">La zona elegida no tiene este dato en el censo; se muestra solo el top 5.</p>' : ""}<div id="g-top5-${i}"></div></div>`).join("");
    d.top5.forEach((t, i) => barrasHorizontales(`g-top5-${i}`, t.filas.map(f => ({
      etiqueta: `${f.puesto}. ${f.zona}`, valor: f.valor, texto: num(f.valor, 1, " %"), color: f.elegida ? COLOR_RESALTADO : COLOR_BARRAS,
    })), t.descripcion, 90 + 38 * t.filas.length));

    if (d.salud.every(e => e.valor === null)) $("g-salud").innerHTML = `<p class="aviso">Esta zona no tiene datos de cobertura de salud en el censo.</p>`;
    else barrasVerticales("g-salud", d.salud.map(e => e.nombre), d.salud.map(e => e.valor), d.salud.map(e => num(e.valor, 1, " %")), "% de la población");

    $("indicadores").innerHTML = d.indicadores.map(ind => {
      if (ind.nivel === null) return `<div class="metrica"><div class="t">${esc(ind.titulo)}</div><div class="v">s/d</div>
        <span class="insignia gris">Sin datos suficientes</span>${ind.nota ? `<p class="nota">${esc(ind.nota)}</p>` : ""}</div>`;
      return `<div class="metrica"><div class="t">${esc(ind.titulo)}</div><div class="v">${num(ind.valor, ind.decimales)}</div>
        <span class="insignia ${ind.color}">${ind.nivel}</span>
        <p class="nota">Entre zonas: Q1 ${num(ind.q1, ind.decimales)} | Q3 ${num(ind.q3, ind.decimales)}</p></div>`;
    }).join("");

    const inm = d.inmobiliarias;
    if (!inm.total) { limpiar("g-inmo"); $("g-inmo").innerHTML = `<p class="aviso">No hay avisos en esta zona con los filtros elegidos.</p>`; $("inmo-nota").textContent = ""; }
    else {
      $("inmo-nota").textContent = `Cantidad de avisos de cada inmobiliaria (entre paréntesis, % de los ${num(inm.total)} avisos de la zona).`;
      barrasHorizontales("g-inmo", inm.filas.map(f => ({ etiqueta: f.nombre, valor: f.valor, texto: `${num(f.valor)} (${num(f.valor / inm.total * 100, 0, " %")})` })), "Cantidad de avisos");
    }

    const tp = d.tipos;
    if (!tp.total) { limpiar("g-tipos"); $("g-tipos").innerHTML = `<p class="aviso">No hay avisos en esta zona.</p>`; }
    else barrasVerticales("g-tipos", tp.filas.map(f => f.nombre), tp.filas.map(f => f.valor), tp.filas.map(f => `${num(f.valor)} (${num(f.valor / tp.total * 100, 0, " %")})`), "Cantidad de avisos");
  } finally { $("contenido").classList.remove("cargando"); }
}

// ---------- Ranking global ----------
async function cargarRanking() {
  $("sec-ranking").classList.add("cargando");
  try {
    const variable = $("variable-global").value;
    const d = await api("zona/ranking", { variable });
    const texto = v => d.porcentaje ? num(v, 2, " %") : num(v, d.decimales, d.unidad);
    const filas = l => l.map(f => ({ etiqueta: f.nombre, valor: f.valor, texto: texto(f.valor) }));
    barrasHorizontales("g-mas", filas(d.mas), variable);
    barrasHorizontales("g-menos", filas(d.menos), variable);
  } finally { $("sec-ranking").classList.remove("cargando"); }
}

async function recargar() {
  if (!$("zona").options.length) {
    const l = await api("zona/lista");
    const guardada = localStorage.getItem("mu_zona_analisis");
    opcionesSelect($("zona"), l.zonas, guardada);
    opcionesSelect($("variable-global"), l.variables_globales);
    if (!l.zonas.length) { $("error").textContent = "No se encontraron datos de censo para armar el análisis."; $("error").hidden = false; return; }
  }
  cargarZona(); cargarRanking();
}

$("zona").addEventListener("change", () => { localStorage.setItem("mu_zona_analisis", $("zona").value); cargarZona(); });
$("variable-global").addEventListener("change", cargarRanking);

iniciarPagina(recargar, { sinZona: true });
