"""
Cálculos de la página Mapa del Mercado (equivalente a pages/mapa_general.py).
El navegador dibuja el mapa con MapLibre; acá se preparan los puntos.
"""

import numpy as np
import pandas as pd

import config

ORDEN_ANTIGUEDAD = ["En construcción", "A estrenar", "1-5", "6-10",
                    "11-15", "16-25", "26-35", "36 o más"]


def _limpio(valor):
    if valor is None or (isinstance(valor, float) and np.isnan(valor)):
        return None
    if isinstance(valor, (np.integer,)):
        return int(valor)
    if isinstance(valor, (np.floating,)):
        return None if np.isnan(valor) else float(valor)
    return valor


def preparar(df, antiguedades=None, inmobiliarias=None):
    df = df.dropna(subset=["latitud", "longitud", "precio_m2_tot"])
    df = df[
        (df["precio_m2_tot"] > 0)
        & df["latitud"].between(config.LAT_MIN, config.LAT_MAX)
        & df["longitud"].between(config.LON_MIN, config.LON_MAX)
    ].copy()
    if antiguedades:
        df = df[df["antiguedad_info"].isin(antiguedades)]
    if inmobiliarias:
        df = df[df["publisher_name"].isin(inmobiliarias)]
    dias = df["posting_antiquity"].fillna(1).clip(lower=1)
    df["visitas_dia"] = df["visitas"].fillna(0) / dias
    return df


def opciones(df):
    df = preparar(df)
    return {
        "antiguedades": [a for a in ORDEN_ANTIGUEDAD if a in set(df["antiguedad_info"].dropna())],
        "inmobiliarias": sorted(df["publisher_name"].dropna().astype(str).unique().tolist()),
    }


def puntos(df):
    cols = {
        "latitud": "lat", "longitud": "lon", "local_address": "dir", "zona": "zona",
        "realEstateType": "tipo", "operationType": "op", "publisher_name": "inmo",
        "prices_amount": "precio", "precio_m2_tot": "m2", "expenses": "exp",
        "supTotal_value": "sup", "supCub_value": "cub", "ambientes": "amb", "baños": "ban",
        "cochera": "coch", "antiguedad_info": "ant", "posting_antiquity": "dias",
        "visitas": "vis", "visitas_dia": "vdia", "url": "url",
    }
    presentes = [c for c in cols if c in df.columns]
    sub = df[presentes].rename(columns=cols)
    registros = []
    for fila in sub.itertuples(index=False):
        registros.append({k: _limpio(v) for k, v in fila._asdict().items()})
    return {
        "puntos": registros,
        "resumen": {
            "cantidad": int(len(df)),
            "mediana_m2": _limpio(df["precio_m2_tot"].median()) if len(df) else None,
            "mediana_precio": _limpio(df["prices_amount"].median()) if len(df) else None,
            "mediana_vdia": _limpio(df["visitas_dia"].median()) if len(df) else None,
        },
    }
