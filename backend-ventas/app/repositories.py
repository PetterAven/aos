from bson import ObjectId


class RoleRepository:
    NAMES = ("Administrador", "Vendedor", "Consultor")

    def __init__(self, database):
        self.collection = database["roles"]

    async def ensure_defaults(self):
        await self.collection.create_index("nombre", unique=True)
        for name in self.NAMES:
            await self.collection.update_one(
                {"nombre": name},
                {"$setOnInsert": {"nombre": name, "descripcion": f"Rol {name}"}},
                upsert=True,
            )

    async def exists(self, name: str) -> bool:
        return await self.collection.find_one({"nombre": name}) is not None

    async def list(self):
        cursor = self.collection.find({}, {"_id": 0, "nombre": 1, "descripcion": 1}).sort("nombre", 1)
        return await cursor.to_list(length=20)


class UserRepository:
    def __init__(self, database):
        self.collection = database["usuarios"]
        self.sales = database["ventas"]

    async def ensure_indexes(self):
        await self.collection.create_index("email", unique=True)
        await self.collection.create_index("role")

    async def list(self):
        cursor = self.collection.find({}, {"password_hash": 0}).sort("nombre", 1)
        return await cursor.to_list(length=500)

    async def get_by_id(self, user_id: str):
        if not ObjectId.is_valid(user_id):
            return None
        return await self.collection.find_one({"_id": ObjectId(user_id)})

    async def get_by_email(self, email: str):
        return await self.collection.find_one({"email": email.strip().lower()})

    async def create(self, document: dict):
        result = await self.collection.insert_one(document)
        return await self.collection.find_one({"_id": result.inserted_id})

    async def update(self, user_id: str, changes: dict):
        if not ObjectId.is_valid(user_id):
            return None
        return await self.collection.find_one_and_update(
            {"_id": ObjectId(user_id)},
            {"$set": changes},
            return_document=True,
            projection={"password_hash": 0},
        )

    async def has_sales(self, user_id: str) -> bool:
        return await self.sales.find_one({"vendedor_id": user_id}, {"_id": 1}) is not None

    async def delete(self, user_id: str):
        if not ObjectId.is_valid(user_id):
            return False
        result = await self.collection.delete_one({"_id": ObjectId(user_id)})
        return result.deleted_count == 1


class SaleRepository:
    def __init__(self, database):
        self.collection = database["ventas"]

    async def ensure_indexes(self):
        await self.collection.create_index([("vendedor_id", 1), ("fecha", -1)])
        await self.collection.create_index([("fecha", -1)])
        await self.collection.create_index([("items.producto_id", 1)])

    async def create(self, document: dict):
        await self.collection.insert_one(document)
        return document

    async def get_by_id(self, sale_id: str):
        if not ObjectId.is_valid(sale_id):
            return None
        return await self.collection.find_one({"_id": ObjectId(sale_id)})

    async def list(self, filters: dict, limit: int = 100):
        query = {}
        if filters.get("vendedor_id"):
            query["vendedor_id"] = filters["vendedor_id"]
        if filters.get("desde") or filters.get("hasta"):
            query["fecha"] = {}
            if filters.get("desde"):
                query["fecha"]["$gte"] = filters["desde"]
            if filters.get("hasta"):
                query["fecha"]["$lte"] = filters["hasta"]
        if filters.get("producto_id"):
            query["items.producto_id"] = filters["producto_id"]
        if filters.get("producto_ids") is not None:
            query["items.producto_id"] = {"$in": filters["producto_ids"]}
        cursor = self.collection.find(query).sort("fecha", -1).limit(limit)
        return await cursor.to_list(length=limit)


def public_user(document: dict) -> dict:
    return {
        "id": str(document["_id"]),
        "nombre": document["nombre"],
        "email": document["email"],
        "role": document["role"],
        "created_at": document.get("created_at"),
    }


def public_sale(document: dict) -> dict:
    return {
        "id": str(document["_id"]),
        "vendedor_id": document["vendedor_id"],
        "vendedor_nombre": document.get("vendedor_nombre", document["vendedor_id"]),
        "items": document["items"],
        "total": document["total"],
        "fecha": document["fecha"],
        "estado": document["estado"],
    }
