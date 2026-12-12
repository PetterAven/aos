import asyncio
import getpass
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

from app.repositories import RoleRepository
from app.security import hash_password

ACCOUNTS = (
    ("admin@omnimex.com", "Administrador", "OMNIMEX_ADMIN_PASSWORD"),
    ("vendedor@omnimex.com", "Vendedor", "OMNIMEX_VENDEDOR_PASSWORD"),
    ("consultor@omnimex.com", "Consultor", "OMNIMEX_CONSULTOR_PASSWORD"),
)


async def main():
    load_dotenv(Path(__file__).resolve().parents[1] / ".env")
    uri = os.getenv("MONGODB_URI", "")
    if not uri:
        raise ValueError("Configura MONGODB_URI en el entorno antes de cargar usuarios.")

    client = AsyncIOMotorClient(uri, serverSelectionTimeoutMS=5000)
    try:
        database = client[os.getenv("MONGODB_DB", "omnimex")]
        users = database["usuarios"]
        await users.create_index("email", unique=True)
        await RoleRepository(database).ensure_defaults()
        for email, role, password_variable in ACCOUNTS:
            password = os.getenv(password_variable)
            if password is None:
                print(f"Configurar cuenta {role}: {email}")
                password = getpass.getpass("Contraseña (mínimo 10 caracteres): ")
                confirmation = getpass.getpass("Confirmar contraseña: ")
                if password != confirmation:
                    raise ValueError("Ambas entradas de contraseña deben coincidir.")
            if len(password) < 10:
                raise ValueError("La contraseña debe tener al menos 10 caracteres.")
            if len(password.encode("utf-8")) > 72:
                raise ValueError("La contraseña no puede exceder 72 bytes.")
            document = {
                "nombre": role,
                "email": email,
                "password_hash": hash_password(password),
                "role": role,
                "created_at": datetime.now(timezone.utc),
            }
            existing = await users.find_one({"email": email}, {"_id": 1})
            if existing:
                document.pop("created_at")
                await users.update_one({"_id": existing["_id"]}, {"$set": document})
                print(f"Cuenta actualizada: {email}. Contraseña almacenada con hash.")
            else:
                await users.insert_one(document)
                print(f"Cuenta creada: {email}. Contraseña almacenada con hash.")
    finally:
        client.close()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except Exception as error:
        print(f"No se pudieron cargar las cuentas de prueba: {error}", file=sys.stderr)
        sys.exit(1)
