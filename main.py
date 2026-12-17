"""
Servidor web de Métrica Urbana (FastAPI).

Ejecutar desde la carpeta web:
    python -m uvicorn main:app --reload
y abrir http://127.0.0.1:8000
"""

import os
from typing import List, Optional

from fastapi import FastAPI, Form, Query, Request
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.sessions import SessionMiddleware

import analisis
import buscador
import competencia
import config
import datos
import mapa
import usuarios
import zona

CARPETA = os.path.dirname(os.path.abspath(__file__))
ESTATICOS = os.path.join(CARPETA, "static")

app = FastAPI(title="Métrica Urbana")

# Si todavía no hay usuarios, se crea uno de prueba: admin / metrica
if not usuarios.cargar():
    usuarios.crear("admin", "metrica", "Administrador")


# ---------------------------------------------------------------------
# Login
# ---------------------------------------------------------------------

def usuario_actual(request: Request):
    return request.session.get("usuario")


@app.middleware("http")
async def exigir_login(request: Request, call_next):
    ruta = request.url.path
    libres = ("/login", "/static/estilo.css")
    if ruta in libres or ruta == "/favicon.ico":
        return await call_next(request)
    if not request.scope.get("session", {}).get("usuario"):
        if ruta.startswith("/api/"):
            return JSONResponse({"error": "No autenticado"}, status_code=401)
        return RedirectResponse("/login")
    return await call_next(request)


# El middleware de sesión tiene que envolver al de login, por eso se agrega después.
app.add_middleware(SessionMiddleware, secret_key=config.CLAVE_SESION,
                   max_age=config.DURACION_SESION_SEGUNDOS, same_site="lax")


@app.get("/login")
def pagina_login():
    return FileResponse(os.path.join(ESTATICOS, "login.html"))


@app.post("/login")
def hacer_login(request: Request, usuario: str = Form(...), contrasena: str = Form(...)):
    nombre = usuarios.verificar(usuario.strip(), contrasena)
    if not nombre:
        return RedirectResponse("/login?error=1", status_code=303)
    request.session["usuario"] = usuario.strip()
    request.session["nombre"] = nombre
    return RedirectResponse("/", status_code=303)


@app.get("/logout")
def logout(request: Request):
    request.session.clear()
    return RedirectResponse("/login", status_code=303)


# ---------------------------------------------------------------------
# Páginas
# ---------------------------------------------------------------------

@app.get("/")
def inicio():
    return RedirectResponse("/analisis")


@app.get("/competencia")
def pagina_competencia():
    return FileResponse(os.path.join(ESTATICOS, "competencia.html"))


@app.get("/mapa")
def pagina_mapa():
    return FileResponse(os.path.join(ESTATICOS, "mapa.html"))


@app.get("/analisis")
def pagina_analisis():
    return FileResponse(os.path.join(ESTATICOS, "analisis.html"))


@app.get("/zona")
def pagina_zona():
    return FileResponse(os.path.join(ESTATICOS, "zona.html"))


@app.get("/buscador")
def pagina_buscador():
    return FileResponse(os.path.join(ESTATICOS, "buscador.html"))


app.mount("/static", StaticFiles(directory=ESTATICOS), name="static")


# ---------------------------------------------------------------------
# API de datos
# ---------------------------------------------------------------------

def _df(tipo, zona, operacion, excluir=None):
    df = datos.filtrar(tipo, zona, operacion)
    if excluir:
        df = df[~df["publisher_name"].isin(excluir)]
    return df


@app.get("/api/yo")
def yo(request: Request):
    return {"usuario": request.session.get("usuario"), "nombre": request.session.get("nombre")}


@app.get("/api/filtros")
def api_filtros():
    return datos.opciones_filtros()


@app.get("/api/competencia/opciones")
def api_comp_opciones(tipo: str = "Todas", zona: str = "Todas", operacion: Optional[str] = None):
    return competencia.opciones(_df(tipo, zona, operacion))


@app.get("/api/competencia/totales")
def api_comp_totales(variable: str, tipo: str = "Todas", zona: str = "Todas",
                     operacion: Optional[str] = None, excluir: List[str] = Query(default=[])):
    return competencia.totales(_df(tipo, zona, operacion, excluir), variable)


@app.get("/api/competencia/promedios")
def api_comp_promedios(variable: str, min_avisos: int = competencia.MIN_AVISOS_PROMEDIO,
                       tipo: str = "Todas", zona: str = "Todas", operacion: Optional[str] = None,
                       excluir: List[str] = Query(default=[])):
    return competencia.promedios(_df(tipo, zona, operacion, excluir), variable, max(1, min_avisos))


@app.get("/api/competencia/comparativa")
def api_comp_comparativa(variable: str, tipo: str = "Todas", zona: str = "Todas",
                         operacion: Optional[str] = None, excluir: List[str] = Query(default=[])):
    return competencia.comparativa(_df(tipo, zona, operacion, excluir), variable)


@app.get("/api/competencia/dispersion")
def api_comp_dispersion(eje: str, ocultar_extremos: bool = True, tipo: str = "Todas",
                        zona: str = "Todas", operacion: Optional[str] = None,
                        excluir: List[str] = Query(default=[])):
    return competencia.dispersion(_df(tipo, zona, operacion, excluir), eje, ocultar_extremos)


@app.get("/api/competencia/inmobiliaria")
def api_comp_inmo(nombre: str, variable: str, tipo: str = "Todas", zona: str = "Todas",
                  operacion: Optional[str] = None):
    return competencia.inmobiliaria(_df(tipo, zona, operacion), nombre, variable)


@app.get("/api/mapa/opciones")
def api_mapa_opciones(tipo: str = "Todas", zona: str = "Todas", operacion: Optional[str] = None):
    return mapa.opciones(_df(tipo, zona, operacion))


@app.get("/api/mapa/puntos")
def api_mapa_puntos(tipo: str = "Todas", zona: str = "Todas", operacion: Optional[str] = None,
                    antiguedad: List[str] = Query(default=[]), inmo: List[str] = Query(default=[])):
    df = mapa.preparar(_df(tipo, zona, operacion), antiguedad, inmo)
    return mapa.puntos(df)


# ---------- Análisis General ----------

@app.get("/api/analisis/matriz")
def api_analisis_matriz(detallado: bool = False, tipo: str = "Todas", zona: str = "Todas",
                        operacion: Optional[str] = None):
    return analisis.matriz(_df(tipo, zona, operacion), detallado)


@app.get("/api/analisis/dispersion")
def api_analisis_dispersion(eje: str, ocultar_extremos: bool = True, tipo: str = "Todas",
                            zona: str = "Todas", operacion: Optional[str] = None):
    return competencia.dispersion(_df(tipo, zona, operacion), eje, ocultar_extremos)


@app.get("/api/analisis/cocheras")
def api_analisis_cocheras(tipo: str = "Todas", zona: str = "Todas", operacion: Optional[str] = None):
    return analisis.cocheras(_df(tipo, zona, operacion))


# ---------- Análisis por Zona (usa operación y tipo; la zona se elige en la página) ----------

@app.get("/api/zona/lista")
def api_zona_lista():
    return {"zonas": zona.lista_zonas(datos.obtener_censo()),
            "variables_globales": list(zona.VARIABLES_GLOBALES)}


@app.get("/api/zona/analisis")
def api_zona_analisis(nombre: str, tipo: str = "Todas", zona_filtro: str = Query("Todas", alias="zona"),
                      operacion: Optional[str] = None):
    avisos = datos.filtrar(tipo, "Todas", operacion)
    avisos_todos = datos.filtrar("Todas", "Todas", operacion)
    return zona.analisis_zona(datos.obtener_censo(), avisos, avisos_todos, nombre)


@app.get("/api/zona/ranking")
def api_zona_ranking(variable: str, tipo: str = "Todas", zona_filtro: str = Query("Todas", alias="zona"),
                     operacion: Optional[str] = None):
    return zona.ranking_global(datos.obtener_censo(), datos.filtrar(tipo, "Todas", operacion), variable)


# ---------- Mapa Buscador (usa operación y tipo; el lugar se elige en el mapa) ----------

@app.get("/api/buscador")
def api_buscador(lat: float = buscador.LAT_INICIAL, lon: float = buscador.LON_INICIAL, radio: int = 200,
                 ambientes: List[int] = Query(default=[]), m2: Optional[float] = None,
                 tipo: str = "Todas", zona_filtro: str = Query("Todas", alias="zona"),
                 operacion: Optional[str] = None):
    df = datos.filtrar(tipo, "Todas", operacion)
    return buscador.buscar(df, lat, lon, max(50, min(radio, 5000)), ambientes, m2)
