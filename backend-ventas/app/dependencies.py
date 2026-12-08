from fastapi import HTTPException, Request

from app.repositories import RoleRepository, SaleRepository, UserRepository


def get_database(request: Request):
    database = request.app.state.database
    if database is None:
        raise HTTPException(
            status_code=503,
            detail="MongoDB no está conectado; configura MONGODB_URI.",
        )
    return database


def get_user_repository(request: Request):
    if request.app.state.user_repository is not None:
        return request.app.state.user_repository
    return UserRepository(get_database(request))


def get_role_repository(request: Request):
    if request.app.state.role_repository is not None:
        return request.app.state.role_repository
    return RoleRepository(get_database(request))


def get_sale_repository(request: Request):
    if request.app.state.sale_repository is not None:
        return request.app.state.sale_repository
    return SaleRepository(get_database(request))


def get_products_client(request: Request):
    client = request.app.state.products_client
    if client is None:
        raise HTTPException(
            status_code=503,
            detail="El servicio de productos no está configurado.",
        )
    return client
