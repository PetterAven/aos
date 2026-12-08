from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.dependencies import get_user_repository
from app.models import LoginRequest
from app.repositories import public_user
from app.security import create_access_token, verify_password
from app.settings import Settings

router = APIRouter()


@router.post("/login")
async def login(
    payload: LoginRequest,
    request: Request,
    users=Depends(get_user_repository),
):
    settings: Settings = request.app.state.settings
    user = await users.get_by_email(str(payload.email).lower())
    if not user or not verify_password(payload.password, user.get("password_hash", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Correo o contraseña incorrectos.",
        )
    token = create_access_token(str(user["_id"]), user["role"], settings)
    return {
        "access_token": token,
        "token_type": "Bearer",
        "user": public_user(user),
    }
