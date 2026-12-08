import asyncio
import getpass
import os
import sys
from datetime import datetime, timezone

from motor.motor_asyncio import AsyncIOMotorClient

from app.repositories import RoleRepository
from app.security import hash_password


async def main():
    uri = os.getenv("MONGODB_URI", "")
    database_name = os.getenv("MONGODB_DB", "omnimex")
    email = input("Correo del administrador: ").strip().lower()
    name = input("Nombre del administrador: ").strip()
    password = getpass.getpass("Contraseña (mínimo 10 caracteres): ")
    if not uri:
        raise ValueError("Configura MONGODB_URI en el entorno antes de crear el administrador.")
    if not email or not name or len(password) < 10:
        raise ValueError("Correo, nombre y contraseña de al menos 10 caracteres son obligatorios.")

    client = AsyncIOMotorClient(uri, serverSelectionTimeoutMS=5000)
    try:
        database = client[database_name]
        await database["usuarios"].create_index("email", unique=True)
        await RoleRepository(database).ensure_defaults()
        await database["usuarios"].insert_one({
            "nombre": name,
            "email": email,
            "password_hash": hash_password(password),
            "role": "Administrador",
            "created_at": datetime.now(timezone.utc),
        })
        print("Administrador creado. Guarda el acceso de forma segura.")
    finally:
        client.close()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except Exception as error:
        print(f"No se pudo crear el administrador: {error}", file=sys.stderr)
        sys.exit(1)
