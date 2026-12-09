import asyncio
import getpass
import os
import sys
from datetime import datetime, timezone

from motor.motor_asyncio import AsyncIOMotorClient

from app.repositories import RoleRepository
from app.security import hash_password

ACCOUNTS = (
    ("admin@omnimex.test", "Administrador"),
    ("vendedor@omnimex.test", "Vendedor"),
    ("consultor@omnimex.test", "Consultor"),
)


async def main():
    uri = os.getenv("MONGODB_URI", "")
    if not uri:
        raise ValueError("Configura MONGODB_URI en el entorno antes de cargar usuarios.")

    client = AsyncIOMotorClient(uri, serverSelectionTimeoutMS=5000)
    try:
        database = client[os.getenv("MONGODB_DB", "omnimex")]
        await database["usuarios"].create_index("email", unique=True)
        await RoleRepository(database).ensure_defaults()
        for email, role in ACCOUNTS:
            if await database["usuarios"].find_one({"email": email}, {"_id": 1}):
                print(f"Se conserva la cuenta existente: {email} ({role}).")
                continue
            print(f"Crear cuenta {role}: {email}")
            password = getpass.getpass("Contraseña (mínimo 10 caracteres): ")
            confirmation = getpass.getpass("Confirmar contraseña: ")
            if len(password) < 10 or password != confirmation:
                raise ValueError("La contraseña debe tener 10 caracteres o más y ambas entradas deben coincidir.")
            await database["usuarios"].insert_one({
                "nombre": role,
                "email": email,
                "password_hash": hash_password(password),
                "role": role,
                "created_at": datetime.now(timezone.utc),
            })
            print(f"Cuenta creada: {email}. La contraseña no se imprime ni se guarda en claro.")
    finally:
        client.close()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except Exception as error:
        print(f"No se pudieron cargar las cuentas de prueba: {error}", file=sys.stderr)
        sys.exit(1)
