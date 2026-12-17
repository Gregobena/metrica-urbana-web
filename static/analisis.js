// Página Análisis General

const $ = id => document.getElementById(id);
const COLORES_GRUPO = ["#4C78A8", "#E45756", "#F58518", "#54A24B"];

function limpiar(div) { Plotly.purge(div); $(div).innerHTML = ""; }

async function conCarga(id, fn) {
  $(id).classList.add("cargando");
  try { await fn(); } catch (e) { console.error(e); }
  finally { $(id).classList.remove("cargando"); }
}

function tituloGrupo(g) {
  return ["Usados", "En construcción", "A estrenar"].includes(g) ? g : `${g} años`;
}

// ---------- Matriz + rangos (usan los mismos datos) ----------
async function seccionMatriz() {
  await conCarga("sec-matriz", async () => {
    const d = await api("analisis/matriz", { detallado: $("detallado").checked });
    const celda = (g, a) => d.celdas.find(c => c.grupo === g && c.ambientes === a);
    const tipo = filtros.tipo && filtros.tipo !== "Todas" ? filtros.tipo : "Todos los tipos";

    let html = `<div class="matriz" style="grid-template-columns: 70px repeat(${d.grupos.length}, 1fr)"><div></div>`;
    d.grupos.forEach((g, i) => {
      html += `<div class="matriz-cab" style="border-color:${["En construcción", "A estrenar"].includes(g) ? "#E45756" : "#4C78A8"}">${esc(tipo)} · ${esc(tituloGrupo(g))}</div>`;
    });
    for (const a of d.ambientes) {
      html += `<div class="matriz-amb">${a} amb</div>`;
      for (const g of d.grupos) {
        const c = celda(g, a);
        if (!c || !c.count) { html += `<div class="matriz-celda vacia">Sin datos</div>`; continue; }
        let barra = "";
        if (c.q1 !== null && c.q3 !== null && c.mediana_total !== null) {
          const rango = c.q3 - c.q1;
          const pos = rango > 0 ? Math.min(1, Math.max(0, (c.mediana_total - c.q1) / rango)) : 0.5;
          barra = `<div class="rango"><div class="rango-barra"><span style="left:${pos * 100}%"></span></div>
            <div class="rango-txt"><span>${miles(c.q1, "USD ")}</span><span>${miles(c.q3, "USD ")}</span></div></div>`;
        }
        html += `<div class="matriz-celda"><div class="matriz-nums">
            <div><b>USD ${miles(c.mean_m2)}</b><small>Valor medio /m²</small></div>
            <div><b>${c.count}</b><small>Unidades</small></div></div>${barra}</div>`;
      }
    }
    $("matriz").innerHTML = html + "</div>";
    graficoRangos(d);
  });
}

function graficoRangos(d) {
  limpiar("rangos");
  const paso = 0.2;
  const trazas = d.grupos.map((g, i) => {
    const filas = d.celdas.filter(c => c.grupo === g && c.mediana_total !== null);
    return {
      type: "scatter", mode: "markers", name: tituloGrupo(g),
      x: filas.map(c => c.mediana_total),
      y: filas.map(c => c.ambientes + (i - (d.grupos.length - 1) / 2) * paso),
      error_x: { type: "data", symmetric: false, array: filas.map(c => Math.max(c.q3 - c.mediana_total, 0)),
                 arrayminus: filas.map(c => Math.max(c.mediana_total - c.q1, 0)), thickness: 2, width: 4 },
      marker: { size: 10, color: COLORES_GRUPO[i % COLORES_GRUPO.length] },
      customdata: filas.map(c => [c.ambientes, c.q1, c.q3, c.count]),
      hovertemplate: "<b>%{customdata[0]} amb · " + esc(tituloGrupo(g)) + "</b><br>Mediana: USD %{x:,.0f}<br>" +
        "Mínimo: USD %{customdata[1]:,.0f}<br>Máximo: USD %{customdata[2]:,.0f}<br>Unidades: %{customdata[3]}<extra></extra>",
    };
  });
  if (!trazas.some(t => t.x.length)) { $("rangos").innerHTML = `<p class="aviso">No hay datos para mostrar.</p>`; return; }
  Plotly.newPlot("rangos", trazas, {
    ...PLOTLY_LAYOUT, height: 560, xaxis: { title: "Precio medio (USD)", automargin: true },
    yaxis: { tickvals: d.ambientes, ticktext: d.ambientes.map(a => `${a} amb`), autorange: "reversed", automargin: true },
    legend: { title: { text: "Antigüedad" } },
  }, PLOTLY_CONFIG);
}

// ---------- Dispersión ----------
async function seccionDispersion() {
  await conCarga("sec-dispersion", async () => {
    const eje = $("disp-eje").value;
    const d = await api("analisis/dispersion", { eje, ocultar_extremos: $("disp-extremos").checked });
    limpiar("disp-grafico");
    const trazas = [{
      type: "scattergl", mode: "markers", x: d.x, y: d.y, name: "Avisos",
      marker: { color: COLOR_BARRAS, opacity: 0.5, size: 7 },
      customdata: d.inmo.map((n, i) => [n, d.dir[i]]),
      hovertemplate: "<b>%{customdata[0]}</b><br>%{customdata[1]}<br>" + eje + ": %{x}<br>Precio: USD %{y:,.0f}<extra></extra>",
    }];
    if (d.tendencia) trazas.push({ type: "scatter", mode: "lines", x: d.tendencia.x, y: d.tendencia.y, name: "Tendencia", line: { color: COLOR_RESALTADO, width: 3 } });
    Plotly.newPlot("disp-grafico", trazas, { ...PLOTLY_LAYOUT, height: 480, xaxis: { title: eje }, yaxis: { title: "Precio (USD)", automargin: true }, legend: { orientation: "h" } }, PLOTLY_CONFIG);
    $("disp-nota").textContent = d.tendencia
      ? `Según la tendencia, por cada ${d.unidad} más el precio cambia en promedio USD ${fmt(d.tendencia.pendiente, true)}.` : "";
  });
}

// ---------- Cocheras ----------
async function seccionCocheras() {
  await conCarga("sec-cocheras", async () => {
    const d = await api("analisis/cocheras");
    $("coch-metricas").innerHTML = [
      ["Valor USD/m² con cochera", miles(d.m2_con, "USD ")],
      ["Valor USD/m² sin cochera", miles(d.m2_sin, "USD ")],
      ["Diferencia por tener cochera", d.diferencia === null ? "s/d" : (d.diferencia >= 0 ? "+" : "-") + miles(Math.abs(d.diferencia), "USD ") + "/m²"],
    ].map(([t, v]) => `<div class="metrica"><div class="t">${t}</div><div class="v">${v}</div></div>`).join("");
    limpiar("coch-grafico");
    const x = d.ambientes.map(a => `${a} amb`);
    Plotly.newPlot("coch-grafico", [
      { type: "bar", name: "Con cochera", x, y: d.barras["Con Cochera"], marker: { color: "#1f77b4" }, texttemplate: "%{y:.3s}", textposition: "outside", hovertemplate: "%{x} con cochera: USD %{y:,.0f}<extra></extra>" },
      { type: "bar", name: "Sin cochera", x, y: d.barras["Sin Cochera"], marker: { color: "#ff7f0e" }, texttemplate: "%{y:.3s}", textposition: "outside", hovertemplate: "%{x} sin cochera: USD %{y:,.0f}<extra></extra>" },
    ], { ...PLOTLY_LAYOUT, barmode: "group", height: 420, title: { text: "Precio mediano según ambientes y cochera", font: { size: 14 } },
         yaxis: { title: "Precio mediano (USD)", automargin: true }, legend: { orientation: "h", y: -0.15 } }, PLOTLY_CONFIG);
  });
}

function recargar() {
  const tipo = filtros.tipo && filtros.tipo !== "Todas" ? filtros.tipo : "todos los tipos de propiedad";
  $("bajada").textContent = `Precios del mercado según antigüedad y ambientes (${tipo.toLowerCase()}).`;
  seccionMatriz(); seccionDispersion(); seccionCocheras();
}

$("detallado").addEventListener("change", seccionMatriz);
$("disp-eje").addEventListener("change", seccionDispersion);
$("disp-extremos").addEventListener("change", seccionDispersion);

iniciarPagina(recargar);
