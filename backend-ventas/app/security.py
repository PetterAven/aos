from datetime import datetime, timedelta, timezone

import bcrypt
from fastapi import Depends, HTTPException, Request, status
from jose import JWTError, jwt

from app.settings import Settings

ROLES = ("Administrador", "Vendedor", "Consultor")
ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(subject: str, role: str, settings: Settings) -> str:
    if not settings.jwt_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="JWT_SECRET no está configurado.",
        )
    now = datetime.now(timezone.utc)
    claims = {
        "sub": subject,
        "role": role,
        "iss": settings.jwt_issuer,
        "iat": now,
        "exp": now + timedelta(minutes=settings.jwt_expires_in_minutes),
    }
    return jwt.encode(claims, settings.jwt_secret, algorithm=ALGORITHM)


def require_roles(*roles: str):
    async def role_guard(user=Depends(get_current_user)):
        if user["role"] not in roles:
            raise HTTPException(status_code=403, detail="No tienes permisos para esta operación.")
        return user

    return role_guard


async def get_current_user(request: Request):
    settings: Settings = request.app.state.settings
    authorization = request.headers.get("Authorization", "")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(status_code=401, detail="Se requiere un token Bearer.")
    if not settings.jwt_secret:
        raise HTTPException(status_code=503, detail="JWT_SECRET no está configurado.")
    try:
        claims = jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[ALGORITHM],
            issuer=settings.jwt_issuer,
        )
    except JWTError as exc:
        raise HTTPException(status_code=401, detail="Token inválido o expirado.") from exc
    if not claims.get("sub") or claims.get("role") not in ROLES:
        raise HTTPException(status_code=401, detail="Token sin identidad o rol válido.")
    return {"id": claims["sub"], "role": claims["role"], "email": claims.get("email")}


def create_service_token(settings: Settings, scope: str) -> str:
    now = datetime.now(timezone.utc)
    claims = {
        "sub": "backend-ventas",
        "role": "Vendedor",
        "service": "backend-ventas",
        "scope": [scope],
        "iss": settings.jwt_issuer,
        "iat": now,
        "exp": now + timedelta(minutes=5),
    }
    return jwt.encode(claims, settings.jwt_secret, algorithm=ALGORITHM)
