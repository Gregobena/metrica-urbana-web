"""
Cálculos de la página Competencia (los mismos que pages/competencia.py),
devueltos como datos simples para que el navegador arme los gráficos.
"""

import numpy as np
import pandas as pd

COL_INMO = "publisher_name"
CANT_FILTRO_EXCLUIR = 25
CANT_EN_GRAFICOS = 10
CANT_EN_TABLAS = 5
MIN_AVISOS_PROMEDIO = 5

OPCIONES_TOTALES = [
    "Visitas (total)",
    "Market Share en Avisos",
    "M2 Publicados",
    "Cantidad a Estrenar",
    "Cantidad en Construcción",
    "Market Share en USD",
]

OPCIONES_PROMEDIOS = {
    "Visitas (promedio)": ("visitas", None),
    "M2 (promedio)": ("supTotal_value", None),
    "M2/USD (promedio)": ("precio_m2_tot", None),
    "Precio para 1 ambiente (promedio)": ("prices_amount", 1),
    "Precio para 2 ambientes (promedio)": ("prices_amount", 2),
    "Precio para 3 ambientes (promedio)": ("prices_amount", 3),
    "Precio para 4 ambientes (promedio)": ("prices_amount", 4),
    "Precio para 5 ambientes (promedio)": ("prices_amount", 5),
    "Antigüedad (promedio)": ("antiguedad", None),
}

TOTALES_ESPECIFICO = {
    "Cantidad Avisos": "Market Share en Avisos",
    "Visitas totales": "Visitas (total)",
    "Valor Total": "Market Share en USD",
}

VARIABLES_ESPECIFICO = list(OPCIONES_PROMEDIOS.keys()) + list(TOTALES_ESPECIFICO.keys())

EJES_DISPERSION = {
    "M2 totales": ("supCub_value", "M2"),
    "Antigüedad": ("antiguedad", "año"),
    "Ambientes": ("ambientes", "ambiente"),
    "Baños": ("baños", "baño"),
}


def _num(valor):
    """Convierte a float de JSON (NaN -> None)."""
    if valor is None or pd.isna(valor):
        return None
    return float(valor)


def _serie_a_lista(serie):
    return [{"nombre": str(k), "valor": _num(v)} for k, v in serie.items()]


def filtrar_estrenar(df):
    return df[df["antiguedad_info"].astype(str).str.contains("estrenar", case=False, na=False)]


def filtrar_construccion(df):
    return df[df["antiguedad_info"].astype(str).str.contains("construc", case=False, na=False)]


def calcular_totales(df, tipo):
    if tipo == "Visitas (total)":
        serie = df.groupby(COL_INMO)["visitas"].sum()
    elif tipo == "Market Share en Avisos":
        serie = df.groupby(COL_INMO).size()
    elif tipo == "M2 Publicados":
        serie = df.groupby(COL_INMO)["supTotal_value"].sum()
    elif tipo == "Cantidad a Estrenar":
        serie = filtrar_estrenar(df).groupby(COL_INMO).size()
    elif tipo == "Cantidad en Construcción":
        serie = filtrar_construccion(df).groupby(COL_INMO).size()
    else:
        serie = df.groupby(COL_INMO)["prices_amount"].sum()
    serie = serie[serie > 0]
    return serie.sort_values(ascending=False)


def calcular_promedios(df, tipo, min_avisos=MIN_AVISOS_PROMEDIO):
    columna, ambientes = OPCIONES_PROMEDIOS[tipo]
    datos = df if ambientes is None else df[df["ambientes"] == ambientes]
    agrupado = datos.groupby(COL_INMO)[columna]
    serie = agrupado.mean()
    cantidad = agrupado.count()
    serie = serie[cantidad >= min_avisos]
    return serie.dropna().sort_values(ascending=False)


def calcular_variable(df, variable):
    if variable in OPCIONES_PROMEDIOS:
        return calcular_promedios(df, variable)
    return calcular_totales(df, TOTALES_ESPECIFICO[variable])


# ---------------------------------------------------------------------
# Respuestas de la API
# ---------------------------------------------------------------------

def opciones(df):
    top = df[COL_INMO].value_counts().head(CANT_FILTRO_EXCLUIR)
    return {
        "totales": OPCIONES_TOTALES,
        "promedios": list(OPCIONES_PROMEDIOS),
        "especifico": VARIABLES_ESPECIFICO,
        "ejes_dispersion": list(EJES_DISPERSION),
        "top_inmobiliarias": [{"nombre": str(k), "avisos": int(v)} for k, v in top.items()],
        "inmobiliarias": sorted(df[COL_INMO].dropna().astype(str).unique().tolist()),
        "cant_graficos": CANT_EN_GRAFICOS,
        "min_avisos": MIN_AVISOS_PROMEDIO,
    }


def totales(df, tipo):
    serie = calcular_totales(df, tipo)
    top = serie.head(CANT_EN_GRAFICOS)
    resto = serie.drop(top.index).sum()
    return {"top": _serie_a_lista(top), "otras": _num(resto) if resto > 0 else None}


def promedios(df, tipo, min_avisos):
    serie = calcular_promedios(df, tipo, min_avisos)
    return {"top": _serie_a_lista(serie.head(CANT_EN_GRAFICOS))}


def comparativa(df, variable):
    serie = calcular_promedios(df, variable)
    if serie.empty:
        return {"promedio": None, "altos": [], "bajos": []}
    prom = serie.mean()

    def filas(s):
        return [{"nombre": str(k), "valor": _num(v), "dif": _num(v - prom),
                 "dif_pct": _num((v - prom) / prom * 100) if prom else None} for k, v in s.items()]

    return {
        "promedio": _num(prom),
        "altos": filas(serie.head(CANT_EN_TABLAS)),
        "bajos": filas(serie.tail(CANT_EN_TABLAS).sort_values()),
    }


def dispersion(df, eje, ocultar_extremos=True):
    columna_x, unidad = EJES_DISPERSION[eje]
    datos = df.dropna(subset=[columna_x, "prices_amount"])
    if ocultar_extremos and not datos.empty:
        lx = datos[columna_x].quantile(0.99)
        ly = datos["prices_amount"].quantile(0.99)
        datos = datos[(datos[columna_x] <= lx) & (datos["prices_amount"] <= ly)]

    tendencia = None
    if datos[columna_x].nunique() > 1:
        pendiente, ordenada = np.polyfit(datos[columna_x], datos["prices_amount"], 1)
        x0, x1 = float(datos[columna_x].min()), float(datos[columna_x].max())
        tendencia = {"pendiente": float(pendiente), "x": [x0, x1],
                     "y": [float(pendiente * x0 + ordenada), float(pendiente * x1 + ordenada)]}
    return {
        "x": datos[columna_x].astype(float).tolist(),
        "y": datos["prices_amount"].astype(float).tolist(),
        "inmo": datos[COL_INMO].fillna("s/d").astype(str).tolist(),
        "dir": datos["local_address"].fillna("s/d").astype(str).tolist(),
        "unidad": unidad,
        "tendencia": tendencia,
    }


def inmobiliaria(df, elegida, variable):
    avisos = calcular_totales(df, "Market Share en Avisos")
    visitas = calcular_totales(df, "Visitas (total)")
    valor = calcular_totales(df, "Market Share en USD")
    if elegida not in avisos.index:
        return {"existe": False}

    resumen = {
        "avisos": _num(avisos.get(elegida, 0)),
        "visitas": _num(visitas.get(elegida, 0)),
        "valor": _num(valor.get(elegida, 0)),
        "puesto": list(avisos.index).index(elegida) + 1,
        "de": int(len(avisos)),
    }

    serie = calcular_variable(df, variable)
    grafico = None
    if elegida in serie.index:
        top = serie.head(CANT_EN_GRAFICOS)
        if elegida not in top.index:
            top = pd.concat([top, serie[[elegida]]])
        resto = serie.drop(top.index).sum() if variable in TOTALES_ESPECIFICO else 0
        grafico = {"top": _serie_a_lista(top), "otras": _num(resto) if resto > 0 else None}

    tabla = []
    for var in VARIABLES_ESPECIFICO:
        s = calcular_variable(df, var)
        v = s.get(elegida, np.nan)
        p = s.mean()
        tabla.append({
            "variable": var, "valor": _num(v), "promedio": _num(p),
            "dif": _num(v - p), "dif_pct": _num((v - p) / p * 100) if p else None,
        })
    return {"existe": True, "resumen": resumen, "grafico": grafico, "tabla": tabla}
