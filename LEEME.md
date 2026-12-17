# Métrica Urbana Web

Versión web (sin Streamlit) de Métrica Urbana, con inicio de sesión.

- `main.py`: servidor (FastAPI). Login, páginas y API de datos.
- `config.py`: URI de MongoDB (temporal, en el código), clave de sesión, zonas del casco.
- `datos.py`: lee MongoDB con caché de 2 horas y aplica los filtros globales (operación, tipo, zona).
- `analisis.py`, `competencia.py`, `mapa.py`, `zona.py`, `buscador.py`: los cálculos de cada página (los mismos de la versión Streamlit).
- `usuarios.py`: crea, cambia o borra usuarios (contraseñas guardadas con hash en `usuarios.json`).
- `static/`: lo que ve el navegador (HTML, CSS, JS, Plotly.js y MapLibre GL JS incluidos).
- Fondos de mapa: OpenFreeMap (gratis, sin clave). Se cambian en `ESTILOS_MAPA` de `static/comun.js`.

## Ejecutar en Windows

1. Abrir una terminal (PowerShell) en esta carpeta `web`.
2. Primera vez: `python -m pip install -r requirements.txt`
3. Arrancar: `python -m uvicorn main:app --reload`
4. Abrir http://127.0.0.1:8000 en el navegador.
5. Usuario de prueba: `admin` / contraseña `metrica`.

Para probar sin conexión a Mongo (datos inventados):
`$env:METRICA_DEMO="1"; python -m uvicorn main:app --reload`

## Usuarios

- Crear o cambiar: `python usuarios.py inmo_perez Clave123 "Inmobiliaria Pérez"`
- Borrar: `python usuarios.py --borrar admin`
