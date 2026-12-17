"""
Configuración general de la web de Métrica Urbana.
Todo lo que haya que cambiar "a mano" está acá.
"""
import os
MONGO_URI = os.environ["MONGO_URI"]
CLAVE_SESION = os.environ["CLAVE_SESION"]

# ---------------------------------------------------------------------
# MongoDB
# AVISO: la URI está en el código de forma TEMPORAL (pedido del dueño).
# Más adelante conviene moverla a una variable de entorno y usar un
# usuario de Mongo de solo lectura.
# ---------------------------------------------------------------------
MONGO_URI = "mongodb+srv://pc_grego:8s8X2sj6cFxEXgt7@metrica.9fsxkgg.mongodb.net/metrica_urbana?retryWrites=true&w=majority"
MONGO_DB = "metrica_urbana"
COLECCION_INMUEBLES = "inmuebles"
COLECCION_CENSOS = "censos"

# Cada cuántos segundos se vuelven a leer los datos de Mongo (2 horas)
CACHE_SEGUNDOS = 7200

# Modo demo: si es True la web NO se conecta a Mongo y usa datos inventados.
# Sirve para probar la interfaz sin internet. Se puede activar también con
# la variable de entorno METRICA_DEMO=1
MODO_DEMO = False

# ---------------------------------------------------------------------
# Sesiones (login)
# Clave para firmar la cookie de sesión. Cambiala por cualquier texto largo.
# ---------------------------------------------------------------------
CLAVE_SESION = "cambiame-por-un-texto-largo-y-secreto-metrica-urbana"
DURACION_SESION_SEGUNDOS = 60 * 60 * 12  # 12 horas

# ---------------------------------------------------------------------
# Mercado
# ---------------------------------------------------------------------
OPERACION_POR_DEFECTO = "venta"

ZONAS_CASCO = [
    "Plaza San Martin - 1, 7, 44 y 60", "Parque Alberti - 19, 31, 32 y 44",
    "Barrio Hipodromo - 122, 1, 32 y 44", "Parque Saveedra - 7, 19, 60 y 72",
    "Plaza Moreno Sur - 13, 19, 44 y 60", "Barrio Mondongo - 122, 1 60 y 72",
    "Parque Castelli - 19, 31, 60 y 72", "Plaza Belgrano - 7, 19, 32 y 44",
    "Plaza Alsina - 1, 7, 32 y 44", "Plaza Moreno Norte - 8, 13, 44 y 60",
    "El Bosque", "Parque Vucetich - 19, 31, 44 y 60", "Plaza España - 1, 7, 60 y 72",
]

# Límites geográficos de La Plata (descarta errores de geolocalización)
LAT_MIN, LAT_MAX = -35.3, -34.6
LON_MIN, LON_MAX = -58.4, -57.5
