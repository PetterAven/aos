from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

RoleName = Literal["Administrador", "Vendedor", "Consultor"]


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)


class UserCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nombre: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=10, max_length=72)
    role: RoleName

    @field_validator("nombre")
    @classmethod
    def nombre_no_vacio(cls, value: str):
        value = value.strip()
        if not value:
            raise ValueError("El nombre no puede estar vacío.")
        return value

    @field_validator("password")
    @classmethod
    def bcrypt_password_limit(cls, value: str):
        if len(value.encode("utf-8")) > 72:
            raise ValueError("La contraseña no puede exceder 72 bytes.")
        return value


class UserUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nombre: str | None = Field(default=None, min_length=1, max_length=120)
    email: EmailStr | None = None
    password: str | None = Field(default=None, min_length=10, max_length=72)
    role: RoleName | None = None

    @field_validator("nombre")
    @classmethod
    def nombre_no_vacio(cls, value: str | None):
        if value is None:
            return value
        value = value.strip()
        if not value:
            raise ValueError("El nombre no puede estar vacío.")
        return value

    @field_validator("password")
    @classmethod
    def bcrypt_password_limit(cls, value: str | None):
        if value is not None and len(value.encode("utf-8")) > 72:
            raise ValueError("La contraseña no puede exceder 72 bytes.")
        return value


class SaleItemInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    producto_id: UUID
    cantidad: int = Field(gt=0)


class SaleCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[SaleItemInput] = Field(min_length=1, max_length=100)


class SaleItem(BaseModel):
    producto_id: str
    nombre: str
    cantidad: int
    precio_unitario: Decimal


class SaleResponse(BaseModel):
    id: str
    vendedor_id: str
    items: list[SaleItem]
    total: Decimal
    fecha: datetime
    estado: str


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    message: str = Field(min_length=1, max_length=1000)


class ExchangeResponse(BaseModel):
    base: str
    date: str
    rates: dict[str, float]


class ForecastProduct(BaseModel):
    producto_id: str
    nombre: str
    unidades_vendidas: int
    promedio_diario: float
    dias_hasta_agotarse: float | None
    recomendacion: str
