"""
Lectura de datos desde MongoDB (con caché en memoria) y filtros globales.
Equivale a utils/backend.py de la versión Streamlit, sin Streamlit.
"""

import os
import threading
import time

import numpy as np
import pandas as pd

import config

_cache = {"df": None, "hora": 0.0, "censo": None, "hora_censo": 0.0}
_lock = threading.Lock()
_cliente = None


def modo_demo():
    return config.MODO_DEMO or os.environ.get("METRICA_DEMO") == "1"


def _conectar():
    global _cliente
    if _cliente is None:
        import certifi
        from pymongo import MongoClient
        _cliente = MongoClient(config.MONGO_URI, tlsCAFile=certifi.where())
    return _cliente


def _leer_mongo():
    cliente = _conectar()
    coleccion = cliente[config.MONGO_DB][config.COLECCION_INMUEBLES]
    datos = list(coleccion.find({"status": "ONLINE"}))
    df = pd.DataFrame(datos)
    if "_id" in df.columns:
        df["_id"] = df["_id"].astype(str)
    return df


def _datos_demo(n=2500, semilla=7):
    """Datos inventados con las mismas columnas que la colección real."""
    rng = np.random.default_rng(semilla)
    zonas = config.ZONAS_CASCO + ["City Bell", "Gonnet", "Villa Elisa", "Tolosa", "Los Hornos", "Berisso"]
    inmos = [f"Inmobiliaria {letra}" for letra in "ABCDEFGHIJKLMNOPQRSTUVWXYZ"] + ["Dueño directo"]
    tipos = ["Departamento", "Casa", "PH", "Terreno", "Local comercial"]
    antig = ["En construcción", "A estrenar", "1-5", "6-10", "11-15", "16-25", "26-35", "36 o más"]
    antig_num = {"En construcción": 0, "A estrenar": 0, "1-5": 3, "6-10": 8, "11-15": 13,
                 "16-25": 20, "26-35": 30, "36 o más": 45}
    sup = rng.gamma(4, 18, n).round() + 20
    m2 = rng.normal(1700, 350, n).clip(600, 4000)
    ant = rng.choice(antig, n)
    op = rng.choice(["venta", "alquiler"], n, p=[0.8, 0.2])
    precio = np.where(op == "venta", sup * m2, rng.normal(450, 120, n).clip(150)).round()
    return pd.DataFrame({
        "_id": [str(i) for i in range(n)],
        "status": "ONLINE",
        "operationType": op,
        "realEstateType": rng.choice(tipos, n, p=[0.55, 0.25, 0.1, 0.07, 0.03]),
        "zona": rng.choice(zonas, n),
        "publisher_name": rng.choice(inmos, n, p=np.r_[np.linspace(3, 0.5, 26), 1] / np.r_[np.linspace(3, 0.5, 26), 1].sum()),
        "prices_amount": precio,
        "precio_m2_tot": (precio / sup).round(1),
        "supTotal_value": sup,
        "supCub_value": (sup * rng.uniform(0.7, 1, n)).round(),
        "ambientes": rng.integers(1, 6, n),
        "baños": rng.integers(1, 3, n),
        "cochera": rng.integers(0, 2, n),
        "antiguedad_info": ant,
        "antiguedad": [antig_num[a] for a in ant],
        "expenses": rng.choice([0, 25000, 40000, 60000], n),
        "visitas": rng.poisson(120, n),
        "posting_antiquity": rng.integers(1, 200, n),
        "latitud": -34.921 + rng.normal(0, 0.025, n),
        "longitud": -57.955 + rng.normal(0, 0.03, n),
        "local_address": [f"Calle {rng.integers(1, 140)} N° {rng.integers(100, 2000)}" for _ in range(n)],
        "url": "",
    })


def obtener_df():
    """DataFrame completo de inmuebles ONLINE (cacheado CACHE_SEGUNDOS)."""
    with _lock:
        vencido = time.time() - _cache["hora"] > config.CACHE_SEGUNDOS
        if _cache["df"] is None or vencido:
            df = _datos_demo() if modo_demo() else _leer_mongo()
            df = _normalizar(df)
            _cache["df"] = df
            _cache["hora"] = time.time()
        return _cache["df"]


def _leer_censo_mongo():
    cliente = _conectar()
    df = pd.DataFrame(list(cliente[config.MONGO_DB][config.COLECCION_CENSOS].find()))
    if "_id" in df.columns:
        df["_id"] = df["_id"].astype(str)
    return df


def _censo_demo(semilla=11):
    """Censo inventado: varios radios censales por zona con las columnas de conteo reales."""
    rng = np.random.default_rng(semilla)
    zonas = config.ZONAS_CASCO + ["City Bell", "Gonnet", "Villa Elisa", "Tolosa", "Los Hornos", "Berisso"]
    filas = []
    for zona in zonas:
        for _ in range(rng.integers(4, 12)):
            pob = int(rng.integers(600, 1500))
            reparto = rng.dirichlet([3, 2.5, 4, 2, 1.5]) * pob
            filas.append({
                "zona": zona,
                "Población total (en hogares familiares)": pob,
                "Total de hogares": int(pob / rng.uniform(2, 3.4)),
                "Población de 0 a 17 años": int(reparto[0]),
                "Población de 18 a 29 años": int(reparto[1]),
                "Población de 30 a 54 años": int(reparto[2]),
                "Población de 55 a 69 años": int(reparto[3]),
                "Población de 70 años y más": int(reparto[4]),
                "Personas que reciben jubilación (65 años y más)": int(pob * rng.uniform(0.05, 0.2)),
                "Población de 18 y más con universitario completo o más": int(pob * rng.uniform(0.05, 0.35)),
                "Población de 18 y más con primaria incompleta o menos": int(pob * rng.uniform(0.01, 0.08)),
                "Población de 18 y más con primaria completa sin secundario completo": int(pob * rng.uniform(0.05, 0.25)),
                "Obra social o prepaga (incluye PAMI)": int(pob * rng.uniform(0.5, 0.85)),
                "Programas o planes estatales de salud": int(pob * rng.uniform(0.01, 0.08)),
                "Solo salud pública": int(pob * rng.uniform(0.1, 0.4)),
            })
    return pd.DataFrame(filas)


def obtener_censo():
    """DataFrame del censo (una fila por radio censal), cacheado CACHE_SEGUNDOS."""
    with _lock:
        vencido = time.time() - _cache["hora_censo"] > config.CACHE_SEGUNDOS
        if _cache["censo"] is None or vencido:
            _cache["censo"] = _censo_demo() if modo_demo() else _leer_censo_mongo()
            _cache["hora_censo"] = time.time()
        return _cache["censo"]


def _normalizar(df):
    df = df.copy()
    numericas = ["prices_amount", "precio_m2_tot", "supTotal_value", "supCub_value", "ambientes",
                 "baños", "cochera", "antiguedad", "expenses", "visitas", "posting_antiquity",
                 "latitud", "longitud"]
    for col in numericas:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")
        else:
            df[col] = np.nan
    for col in ["operationType", "realEstateType", "zona", "publisher_name", "antiguedad_info",
                "local_address"]:
        if col not in df.columns:
            df[col] = None
    df["operationType"] = df["operationType"].astype("string").str.lower()
    df.loc[df["baños"] == 0, "baños"] = 1
    return df


def opciones_filtros():
    df = obtener_df()
    zonas = sorted(z for z in df["zona"].dropna().unique() if z != "Casco Urbano")
    return {
        "tipos": ["Todas"] + sorted(df["realEstateType"].dropna().unique().tolist()),
        "zonas": ["Todas", "Casco Urbano"] + zonas,
        "operaciones": ["Todas"] + sorted(df["operationType"].dropna().unique().tolist()),
        "operacion_defecto": config.OPERACION_POR_DEFECTO,
        "total_avisos": int(len(df)),
        "demo": modo_demo(),
    }


def filtrar(tipo="Todas", zona="Todas", operacion=None):
    """Mismo filtro global que la versión Streamlit, más el filtro de operación."""
    df = obtener_df()
    if operacion is None:
        operacion = config.OPERACION_POR_DEFECTO
    if operacion and operacion != "Todas":
        df = df[df["operationType"] == operacion.lower()]
    if tipo and tipo != "Todas":
        df = df[df["realEstateType"] == tipo]
    if zona == "Casco Urbano":
        df = df[df["zona"].isin(config.ZONAS_CASCO)]
    elif zona and zona != "Todas":
        df = df[df["zona"] == zona]
    return df
