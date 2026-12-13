import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    mongodb_uri: str = ""
    mongodb_db: str = "omnimex"
    jwt_secret: str = ""
    jwt_issuer: str = "omnimex"
    jwt_expires_in_minutes: int = 480
    products_service_url: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.8-flash"
    groq_api_key: str = ""
    groq_model: str = "qwen/qwen3.8-27b"
    exchange_rate_base_url: str = "https://api.frankfurter.app"
    logo_path: str = "../assets/logo.png"
    cors_origins: tuple[str, ...] = ("http://localhost:5173", "http://localhost:8081")

    @classmethod
    def from_env(cls):
        origins = tuple(
            value.strip()
            for value in os.getenv(
                "CORS_ORIGINS",
                "http://localhost:5173,http://localhost:8081,http://localhost:19006",
            ).split(",")
            if value.strip()
        )
        return cls(
            mongodb_uri=os.getenv("MONGODB_URI", ""),
            mongodb_db=os.getenv("MONGODB_DB", "omnimex"),
            jwt_secret=os.getenv("JWT_SECRET", ""),
            jwt_issuer=os.getenv("JWT_ISSUER", "omnimex"),
            jwt_expires_in_minutes=int(os.getenv("JWT_EXPIRES_IN_MINUTES", "480")),
            products_service_url=os.getenv("PRODUCTS_SERVICE_URL", "").rstrip("/"),
            gemini_api_key=os.getenv("GEMINI_API_KEY", ""),
            gemini_model=os.getenv("GEMINI_MODEL", "gemini-3.8-flash"),
            groq_api_key=os.getenv("GROQ_API_KEY", ""),
            groq_model=os.getenv("GROQ_MODEL", "qwen/qwen3.8-27b"),
            exchange_rate_base_url=os.getenv(
                "EXCHANGE_RATE_BASE_URL", "https://api.frankfurter.app"
            ).rstrip("/"),
            logo_path=os.getenv("ASSETS_LOGO_PATH", "../assets/logo.png"),
            cors_origins=origins,
        )
