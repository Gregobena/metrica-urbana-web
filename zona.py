"""
Cálculos de la página Análisis por Zona (equivalente a pages/zona_especifica.py).
Arma una tabla con una fila por zona (censo + avisos) y responde por la zona elegida.
"""

import numpy as np
import pandas as pd

MIN_AVISOS = 10
CUARTIL_BAJO, CUARTIL_ALTO = 0.25, 0.75

COL_POBLACION = "Población total (en hogares familiares)"
COL_HOGARES = "Total de hogares"

PORCENTAJES_CENSO = {
    "edad_0_17": ["Población de 0 a 17 años"],
    "edad_18_29": ["Población de 18 a 29 años"],
    "edad_30_54": ["Población de 30 a 54 años"],
    "edad_55_69": ["Población de 55 a 69 años"],
    "edad_70_mas": ["Población de 70 años y más"],
    "jubilados": ["Personas que reciben jubilación (65 años y más)"],
    "universitarios": ["Población de 18 y más con universitario completo o más"],
    "sec_incompleto": ["Población de 18 y más con primaria incompleta o menos",
                       "Población de 18 y más con primaria completa sin secundario completo"],
    "obra_social": ["Obra social o prepaga (incluye PAMI)"],
    "planes_estatales": ["Programas o planes estatales de salud"],
    "solo_publica": ["Solo salud pública"],
}

GRUPOS_EDAD = [("0 a 17", "edad_0_17"), ("18 a 29", "edad_18_29"), ("30 a 54", "edad_30_54"),
               ("55 a 69", "edad_55_69"), ("70 o más", "edad_70_mas")]

TOP5_CENSO = [
    ("Jubilados", "jubilados", "% de la población que cobra jubilación (65 años y más)"),
    ("Universitarios recibidos", "universitarios", "% de la población de 18 y más con universitario completo o más"),
    ("Secundario incompleto", "sec_incompleto", "% de la población de 18 y más sin secundario completo"),
]

OBRA_SOCIAL = [("Obra social o prepaga (incluye PAMI)", "obra_social"),
               ("Programas o planes estatales", "planes_estatales"),
               ("Solo salud pública", "solo_publica")]

# ascendente=True -> verde cuando el valor es bajo; False -> verde cuando es alto
INDICADORES = [
    dict(titulo="Personas por hogar", columna="personas_hogar", ascendente=True, decimales=2, usa_minimo=False),
    dict(titulo="Precio por m² (USD)", columna="precio_m2", ascendente=False, decimales=0, usa_minimo=True),
    dict(titulo="Publicaciones cada 1.000 hab.", columna="avisos_x_mil", ascendente=True, decimales=1, usa_minimo=False),
    dict(titulo="Días en el mercado (promedio)", columna="dias", ascendente=True, decimales=0, usa_minimo=True),
]

VARIABLES_GLOBALES = {
    "Dinero en mercado (USD publicados)": dict(columna="usd_total", porcentaje=True),
    "Cantidad de avisos": dict(columna="n_avisos", porcentaje=True),
    "Metros cuadrados publicados": dict(columna="m2_total", porcentaje=True),
    "Precio por m² (USD)": dict(columna="precio_m2", porcentaje=False, unidad=" USD/m²", decimales=0),
    "Tiempo en el mercado (días promedio)": dict(columna="dias", porcentaje=False, unidad=" días", decimales=0),
    "Visitas promedio por aviso": dict(columna="visitas_prom", porcentaje=False, unidad=" visitas", decimales=1),
    "Visitas totales": dict(columna="visitas_total", porcentaje=False, unidad=" visitas", decimales=0),
}


def _num(v):
    return None if v is None or pd.isna(v) else float(v)


def tabla_censo(df_censo):
    columnas = {COL_POBLACION, COL_HOGARES}
    for cols in PORCENTAJES_CENSO.values():
        columnas.update(cols)
    columnas = sorted(columnas)
    base = df_censo.reindex(columns=["zona"] + columnas).dropna(subset=["zona"]).copy()
    base[columnas] = base[columnas].apply(pd.to_numeric, errors="coerce")
    por_zona = base.groupby("zona")[columnas].sum(min_count=1)
    tabla = pd.DataFrame({
        "poblacion": por_zona[COL_POBLACION],
        "hogares": por_zona[COL_HOGARES],
        "radios": base.groupby("zona").size(),
    })
    poblacion = tabla["poblacion"].replace(0, np.nan)
    for clave, cols in PORCENTAJES_CENSO.items():
        tabla[f"pct_{clave}"] = por_zona[cols].sum(axis=1, min_count=1) / poblacion * 100
    return tabla


def tabla_avisos(df):
    g = df.groupby("zona")
    tabla = pd.DataFrame({
        "n_avisos": g.size(),
        "usd_total": g["prices_amount"].sum(),
        "m2_total": g["supTotal_value"].sum(),
        "visitas_total": g["visitas"].sum(),
    })
    tabla["precio_m2"] = g["precio_m2_tot"].median().where(g["precio_m2_tot"].count() >= MIN_AVISOS)
    tabla["dias"] = g["posting_antiquity"].mean().where(g["posting_antiquity"].count() >= MIN_AVISOS)
    tabla["visitas_prom"] = g["visitas"].mean().where(g["visitas"].count() >= MIN_AVISOS)
    return tabla


def tabla_zonas(df_censo, df_avisos):
    censo = tabla_censo(df_censo)
    zonas = censo.join(tabla_avisos(df_avisos), how="outer")
    for col in ["n_avisos", "usd_total", "m2_total", "visitas_total"]:
        zonas[col] = zonas[col].fillna(0)
    poblacion = zonas["poblacion"].replace(0, np.nan)
    zonas["personas_hogar"] = poblacion / zonas["hogares"].replace(0, np.nan)
    zonas["avisos_x_mil"] = zonas["n_avisos"] / poblacion * 1000
    return censo, zonas


def _top5(serie, zona):
    serie = serie.dropna().sort_values(ascending=False)
    top = serie.head(5)
    if zona not in top.index and zona in serie.index:
        top = pd.concat([top, serie.loc[[zona]]])
    puestos = {z: i + 1 for i, z in enumerate(serie.index)}
    return [{"zona": str(z), "valor": _num(v), "puesto": puestos[z], "elegida": z == zona}
            for z, v in top.items()]


def lista_zonas(df_censo):
    return sorted(tabla_censo(df_censo).index.astype(str).tolist())


def analisis_zona(df_censo, df_avisos, df_avisos_todos_tipos, zona):
    censo, zonas = tabla_zonas(df_censo, df_avisos)
    if censo.empty:
        return {"error": "No se encontraron datos de censo para armar el análisis."}
    if zona not in zonas.index:
        return {"error": "Zona sin datos."}
    fila = zonas.loc[zona]
    avisos_zona = df_avisos[df_avisos["zona"] == zona]
    avisos_zona_todos = df_avisos_todos_tipos[df_avisos_todos_tipos["zona"] == zona]

    indicadores = []
    for ind in INDICADORES:
        valores = zonas[ind["columna"]].dropna()
        valor = fila[ind["columna"]]
        item = {"titulo": ind["titulo"], "decimales": ind["decimales"], "valor": _num(valor),
                "nivel": None, "color": None, "q1": None, "q3": None,
                "nota": f"Se necesitan al menos {MIN_AVISOS} avisos en la zona." if ind["usa_minimo"] else ""}
        if pd.notna(valor) and not valores.empty:
            q1, q3 = valores.quantile([CUARTIL_BAJO, CUARTIL_ALTO])
            nivel = 0 if valor < q1 else (2 if valor > q3 else 1)
            colores = ["verde", "amarillo", "rojo"] if ind["ascendente"] else ["rojo", "amarillo", "verde"]
            item.update(nivel=["Bajo", "Medio", "Alto"][nivel], color=colores[nivel], q1=_num(q1), q3=_num(q3))
        indicadores.append(item)

    conteo_inmo = avisos_zona["publisher_name"].fillna("Sin dato").value_counts().head(5)
    conteo_tipos = avisos_zona_todos["realEstateType"].fillna("Sin dato").value_counts()

    return {
        "zona": zona,
        "poblacion": _num(fila["poblacion"]), "radios": _num(fila["radios"]), "n_avisos": _num(fila["n_avisos"]),
        "edades": [{"nombre": n, "valor": _num(fila[f"pct_{c}"])} for n, c in GRUPOS_EDAD],
        "top5": [{"titulo": t, "descripcion": d, "sin_dato": pd.isna(fila[f"pct_{c}"]),
                  "filas": _top5(zonas[f"pct_{c}"], zona)} for t, c, d in TOP5_CENSO],
        "salud": [{"nombre": n, "valor": _num(fila[f"pct_{c}"])} for n, c in OBRA_SOCIAL],
        "indicadores": indicadores,
        "inmobiliarias": {"total": int(len(avisos_zona)),
                          "filas": [{"nombre": str(k), "valor": int(v)} for k, v in conteo_inmo.items()]},
        "tipos": {"total": int(conteo_tipos.sum()),
                  "filas": [{"nombre": str(k), "valor": int(v)} for k, v in conteo_tipos.items()]},
    }


def ranking_global(df_censo, df_avisos, variable):
    _, zonas = tabla_zonas(df_censo, df_avisos)
    cfg = VARIABLES_GLOBALES[variable]
    serie = zonas[cfg["columna"]]
    if cfg["porcentaje"]:
        total = serie.sum()
        serie = serie / total * 100 if total else serie * np.nan
    serie = serie.dropna()
    serie = serie[serie > 0]
    a_lista = lambda s: [{"nombre": str(k), "valor": _num(v)} for k, v in s.items()]
    return {
        "porcentaje": cfg["porcentaje"], "unidad": cfg.get("unidad", " %"),
        "decimales": cfg.get("decimales", 2),
        "mas": a_lista(serie.nlargest(5)), "menos": a_lista(serie.nsmallest(5)),
    }
