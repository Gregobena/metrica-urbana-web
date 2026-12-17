"""
Usuarios (inmobiliarias clientes) que pueden entrar a la web.
Se guardan en usuarios.json con la contraseña "hasheada" (nunca en texto plano).

Para crear o cambiar un usuario, desde la carpeta web:
    python usuarios.py NOMBRE_DE_USUARIO CONTRASEÑA "Nombre visible"
Para borrar uno:
    python usuarios.py --borrar NOMBRE_DE_USUARIO
"""

import hashlib
import hmac
import json
import os
import secrets
import sys

ARCHIVO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "usuarios.json")


def _hash(contrasena, sal):
    return hashlib.pbkdf2_hmac("sha256", contrasena.encode(), bytes.fromhex(sal), 200_000).hex()


def cargar():
    if not os.path.exists(ARCHIVO):
        return {}
    with open(ARCHIVO, encoding="utf-8") as f:
        return json.load(f)


def guardar(usuarios):
    with open(ARCHIVO, "w", encoding="utf-8") as f:
        json.dump(usuarios, f, indent=2, ensure_ascii=False)


def crear(usuario, contrasena, nombre=None):
    usuarios = cargar()
    sal = secrets.token_hex(16)
    usuarios[usuario] = {"sal": sal, "hash": _hash(contrasena, sal), "nombre": nombre or usuario}
    guardar(usuarios)


def verificar(usuario, contrasena):
    """Devuelve el nombre visible si usuario y contraseña son correctos, si no None."""
    datos = cargar().get(usuario)
    if not datos:
        return None
    if hmac.compare_digest(datos["hash"], _hash(contrasena, datos["sal"])):
        return datos.get("nombre") or usuario
    return None


if __name__ == "__main__":
    args = sys.argv[1:]
    if len(args) == 2 and args[0] == "--borrar":
        u = cargar()
        if u.pop(args[1], None) is not None:
            guardar(u)
            print(f"Usuario '{args[1]}' borrado.")
        else:
            print(f"No existe el usuario '{args[1]}'.")
    elif len(args) in (2, 3):
        crear(*args)
        print(f"Usuario '{args[0]}' guardado.")
    else:
        print(__doc__)
