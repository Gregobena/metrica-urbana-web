"""
Cálculos de la página Análisis General (equivalente a pages/analisis_general.py).
"""

import pandas as pd

GRUPOS_GENERAL = {
    "En construcción": "En construcción", "A estrenar": "A estrenar",
    "1-5": "Usados", "6-10": "Usados", "11-15": "Usados",
    "16-25": "Usados", "26-35": "Usados", "36 o más": "Usados",
}
ORDEN_GENERAL = ["Usados", "En construcción", "A estrenar"]

GRUPOS_USADOS = {
    "1-5": "1-10", "6-10": "1-10", "11-15": "11-25", "16-25": "11-25",
    "26-35": "26-35", "36 o más": "36 o más",
}
ORDEN_USADOS = ["1-10", "11-25", "26-35", "36 o más"]

AMBIENTES = [1, 2, 3, 4, 5]


def _num(v):
    return None if v is None or pd.isna(v) else float(v)


def agrupar_antiguedad(df, detallado):
    df = df.copy()
    mapa = GRUPOS_USADOS if detallado else GRUPOS_GENERAL
    df["grupo_edad"] = df["antiguedad_info"].astype(str).map(mapa)
    return df.dropna(subset=["grupo_edad"])


def matriz(df, detallado=False):
    """Una celda por (grupo de antigüedad, ambientes) con USD/m² medio, unidades y rango de precios."""
    df = agrupar_antiguedad(df, detallado)
    df = df[df["ambientes"].isin(AMBIENTES)]
    grupos = ORDEN_USADOS if detallado else ORDEN_GENERAL

    celdas = []
    for (grupo, amb), sub in df.groupby(["grupo_edad", "ambientes"]):
        precios = sub["prices_amount"].dropna()
        celdas.append({
            "grupo": grupo, "ambientes": int(amb),
            "mean_m2": _num(sub["precio_m2_tot"].mean()),
            "count": int(sub["precio_m2_tot"].count()),
            "mediana_total": _num(precios.median()) if len(precios) else None,
            "q1": _num(precios.quantile(0.20)) if len(precios) else None,
            "q3": _num(precios.quantile(0.80)) if len(precios) else None,
        })
    return {"grupos": grupos, "ambientes": AMBIENTES, "celdas": celdas}


def cocheras(df):
    """Precio mediano por ambientes con y sin cochera, y USD/m² promedio con y sin cochera."""
    df = df[df["ambientes"].isin(AMBIENTES)].copy()
    df["estado"] = (df["cochera"].fillna(0) > 0).map({True: "Con Cochera", False: "Sin Cochera"})
    agrupado = df.groupby(["ambientes", "estado"])["prices_amount"].median()
    barras = {}
    for estado in ["Con Cochera", "Sin Cochera"]:
        barras[estado] = [_num(agrupado.get((amb, estado))) for amb in AMBIENTES]
    con = df[df["cochera"].fillna(0) > 0]["precio_m2_tot"].mean()
    sin = df[df["cochera"].fillna(0) == 0]["precio_m2_tot"].mean()
    return {
        "ambientes": AMBIENTES, "barras": barras,
        "m2_con": _num(con), "m2_sin": _num(sin),
        "diferencia": _num(con - sin) if pd.notna(con) and pd.notna(sin) else None,
    }
