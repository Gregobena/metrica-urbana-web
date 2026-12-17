"""
Cálculos de la página Mapa Buscador (equivalente a pages/mapa_buscador.py):
propiedades dentro de un radio alrededor de un punto, con filtros opcionales.
"""

import numpy as np
import pandas as pd

COL_M2 = "supTotal_value"
MARGEN_M2 = 0.25

LAT_MIN, LAT_MAX = -35.04, -34.83
LON_MIN, LON_MAX = -58.12, -57.84
LAT_INICIAL, LON_INICIAL = -34.92145, -57.95453


def _num(v):
    return None if v is None or pd.isna(v) else float(v)


def url_zonaprop(url):
    if url is None or pd.isna(url):
        return None
    texto = str(url).strip()
    if not texto:
        return None
    if texto.startswith(("http://", "https://")):
        return texto
    if not texto.startswith("/"):
        texto = "/" + texto
    return "https://www.zonaprop.com.ar" + texto


def distancia_m(lat1, lon1, lat2, lon2):
    r = 6_371_000.0
    lat1_r, lon1_r = np.radians(lat1), np.radians(lon1)
    lat2_r, lon2_r = np.radians(lat2), np.radians(lon2)
    a = np.sin((lat2_r - lat1_r) / 2) ** 2 + np.cos(lat1_r) * np.cos(lat2_r) * np.sin((lon2_r - lon1_r) / 2) ** 2
    return 2 * r * np.arcsin(np.sqrt(a))


def buscar(df, lat, lon, radio, ambientes=None, m2=None):
    """df ya viene filtrado por operación y tipo (filtros globales)."""
    df = df.dropna(subset=["latitud", "longitud"])
    df = df[df["latitud"].between(LAT_MIN, LAT_MAX) & df["longitud"].between(LON_MIN, LON_MAX)]
    dist = distancia_m(lat, lon, df["latitud"].to_numpy(), df["longitud"].to_numpy())
    mascara = dist <= radio
    if ambientes:
        mascara &= df["ambientes"].isin(ambientes).to_numpy()
    if m2:
        mascara &= df[COL_M2].between(m2 * (1 - MARGEN_M2), m2 * (1 + MARGEN_M2)).to_numpy()

    zona = df.loc[mascara].copy()
    zona["distancia_m"] = np.round(dist[mascara])
    zona = zona.sort_values("distancia_m")

    props = [{
        "lat": float(r.latitud), "lon": float(r.longitud),
        "tipo": r.realEstateType if isinstance(r.realEstateType, str) else "Sin dato",
        "precio": _num(r.prices_amount), "m2": _num(getattr(r, COL_M2)), "usd_m2": _num(r.precio_m2_tot),
        "inmo": r.publisher_name if isinstance(r.publisher_name, str) else "Sin dato",
        "dir": r.local_address if isinstance(r.local_address, str) else "Sin dato",
        "amb": _num(r.ambientes), "dist": float(r.distancia_m),
        "url": url_zonaprop(getattr(r, "url", None)),
    } for r in zona.itertuples(index=False)]

    resumen = {
        "cantidad": int(len(zona)),
        "usd_m2": _num(zona["precio_m2_tot"].mean()) if len(zona) else None,
        "m2": _num(zona[COL_M2].mean()) if len(zona) else None,
        "precio": _num(zona["prices_amount"].mean()) if len(zona) else None,
        "dias": _num(zona["posting_antiquity"].mean()) if len(zona) else None,
        "visitas": _num(zona["visitas"].mean()) if len(zona) else None,
    }
    return {"propiedades": props, "resumen": resumen,
            "rango_m2": [m2 * (1 - MARGEN_M2), m2 * (1 + MARGEN_M2)] if m2 else None}
