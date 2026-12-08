from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.errors import DuplicateKeyError

from app.dependencies import get_role_repository, get_user_repository
from app.models import UserCreate, UserUpdate
from app.repositories import public_user
from app.security import get_current_user, hash_password, require_roles

router = APIRouter()


@router.get("/roles")
async def list_roles(
    user=Depends(get_current_user),
    roles=Depends(get_role_repository),
):
    return {"data": await roles.list()}


@router.get("")
async def list_users(
    user=Depends(require_roles("Administrador")),
    users=Depends(get_user_repository),
):
    return {"data": [public_user(record) for record in await users.list()]}


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_user(
    payload: UserCreate,
    user=Depends(require_roles("Administrador")),
    users=Depends(get_user_repository),
    roles=Depends(get_role_repository),
):
    if not await roles.exists(payload.role):
        raise HTTPException(status_code=400, detail="El rol indicado no existe.")
    document = {
        "nombre": payload.nombre.strip(),
        "email": str(payload.email).strip().lower(),
        "password_hash": hash_password(payload.password),
        "role": payload.role,
        "created_at": datetime.now(timezone.utc),
    }
    try:
        created = await users.create(document)
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="El correo ya está registrado.") from exc
    return {"data": public_user(created)}


@router.patch("/{user_id}")
async def update_user(
    user_id: str,
    payload: UserUpdate,
    user=Depends(require_roles("Administrador")),
    users=Depends(get_user_repository),
    roles=Depends(get_role_repository),
):
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="Debes enviar campos para actualizar.")
    if any(value is None for value in changes.values()):
        raise HTTPException(status_code=400, detail="Los campos enviados no pueden ser nulos.")
    if "role" in changes and not await roles.exists(changes["role"]):
        raise HTTPException(status_code=400, detail="El rol indicado no existe.")
    if "email" in changes:
        changes["email"] = str(changes["email"]).strip().lower()
    if "nombre" in changes and changes["nombre"] is not None:
        changes["nombre"] = changes["nombre"].strip()
    if "password" in changes:
        changes["password_hash"] = hash_password(changes.pop("password"))
    try:
        updated = await users.update(user_id, changes)
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="El correo ya está registrado.") from exc
    if not updated:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")
    return {"data": public_user(updated)}


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: str,
    user=Depends(require_roles("Administrador")),
    users=Depends(get_user_repository),
):
    if await users.has_sales(user_id):
        raise HTTPException(
            status_code=409,
            detail="No se puede eliminar un usuario con ventas asociadas.",
        )
    if not await users.delete(user_id):
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")
