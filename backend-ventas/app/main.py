import logging
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from motor.motor_asyncio import AsyncIOMotorClient

from app.products_client import ProductsClient
from app.repositories import RoleRepository, SaleRepository, UserRepository
from app.routes import auth, external, forecast, reports, sales, users
from app.settings import Settings

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("omnimex.backend_ventas")
load_dotenv()


def create_app(settings: Settings | None = None, database=None, products_client=None):
    resolved_settings = settings or Settings.from_env()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        mongo_client = None
        if not resolved_settings.products_service_url:
            raise RuntimeError(
                "PRODUCTS_SERVICE_URL no está configurado. "
                "Configúralo antes de iniciar backend-ventas."
            )
        if app.state.database is None and resolved_settings.mongodb_uri:
            if len(resolved_settings.jwt_secret) < 32:
                raise RuntimeError("JWT_SECRET debe tener al menos 32 caracteres.")
            mongo_client = AsyncIOMotorClient(
                resolved_settings.mongodb_uri, serverSelectionTimeoutMS=5000
            )
            try:
                await mongo_client.admin.command("ping")
            except Exception:
                mongo_client.close()
                raise
            app.state.database = mongo_client[resolved_settings.mongodb_db]
        if app.state.database is not None:
            await UserRepository(app.state.database).ensure_indexes()
            await SaleRepository(app.state.database).ensure_indexes()
            await RoleRepository(app.state.database).ensure_defaults()
        app.state.mongo_client = mongo_client
        yield
        if mongo_client is not None:
            mongo_client.close()

    app = FastAPI(
        title="Omnimex - API de ventas",
        version="1.0.0",
        description="Usuarios, roles, ventas, reportes, servicios externos y agentes de IA.",
        lifespan=lifespan,
    )
    app.state.settings = resolved_settings
    app.state.database = database
    app.state.products_client = products_client or (
        ProductsClient(resolved_settings.products_service_url, resolved_settings)
        if resolved_settings.products_service_url and resolved_settings.jwt_secret
        else None
    )
    app.state.mongo_client = None
    app.state.user_repository = None
    app.state.role_repository = None
    app.state.sale_repository = None

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(resolved_settings.cors_origins),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.get("/health", tags=["health"])
    async def health():
        database = app.state.database
        if database is None:
            return JSONResponse(
                status_code=503,
                content={"status": "error", "service": "backend-ventas", "database": "unavailable"},
            )
        try:
            await database.command("ping")
        except Exception:
            logger.exception("Health check de MongoDB falló.")
            return JSONResponse(
                status_code=503,
                content={"status": "error", "service": "backend-ventas", "database": "unavailable"},
            )
        return {"status": "ok", "service": "backend-ventas", "database": "ok"}

    app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
    app.include_router(users.router, prefix="/api/users", tags=["users"])
    app.include_router(sales.router, prefix="/api/sales", tags=["sales"])
    app.include_router(reports.router, prefix="/api/reports", tags=["reports"])
    app.include_router(external.router, prefix="/api/external", tags=["external"])
    app.include_router(forecast.router, prefix="/api/ai", tags=["ai"])
    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, error: Exception):
        logger.exception("Error no controlado en %s %s", request.method, request.url.path)
        return JSONResponse(status_code=500, content={"detail": "Error interno del servidor."})

    return app


app = create_app()
