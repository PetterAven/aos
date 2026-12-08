CREATE TABLE IF NOT EXISTS categorias (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre varchar(100) NOT NULL UNIQUE,
    descripcion text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS proveedores (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre varchar(150) NOT NULL UNIQUE,
    email varchar(254),
    telefono varchar(40),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS productos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre varchar(180) NOT NULL,
    sku varchar(64) NOT NULL UNIQUE,
    precio numeric(12, 2) NOT NULL CHECK (precio >= 0),
    stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
    categoria_id uuid NOT NULL REFERENCES categorias(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    proveedor_id uuid NOT NULL REFERENCES proveedores(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_productos_categoria_id ON productos(categoria_id);
CREATE INDEX IF NOT EXISTS idx_productos_proveedor_id ON productos(proveedor_id);
CREATE INDEX IF NOT EXISTS idx_productos_nombre_lower ON productos(lower(nombre));
CREATE INDEX IF NOT EXISTS idx_productos_stock ON productos(stock);
