require("dotenv").config();
const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");

const categories = [
  { code: "AB", name: "Abarrotes", products: ["Arroz extra de grano largo 1 kg", "Frijol negro 1 kg", "Frijol pinto 1 kg", "Azúcar estándar 1 kg", "Harina de trigo 1 kg", "Pasta de codito 200 g", "Espagueti 200 g", "Avena tradicional 500 g", "Lenteja 500 g", "Sal yodada 1 kg"] },
  { code: "BE", name: "Bebidas", products: ["Agua natural 1 L", "Agua mineral 600 ml", "Refresco de cola 600 ml", "Refresco de naranja 2 L", "Jugo de naranja 1 L", "Néctar de durazno 1 L", "Té helado de limón 500 ml", "Bebida isotónica 600 ml", "Café soluble 120 g", "Chocolate en polvo 400 g"] },
  { code: "LA", name: "Lácteos y huevo", products: ["Leche entera 1 L", "Leche deslactosada 1 L", "Leche semidescremada 1 L", "Yogur natural 1 kg", "Yogur de fresa 1 kg", "Queso panela 400 g", "Queso manchego 400 g", "Crema ácida 450 ml", "Mantequilla sin sal 90 g", "Huevo blanco docena"] },
  { code: "PA", name: "Panadería", products: ["Pan de caja blanco 680 g", "Pan de caja integral 680 g", "Bolillo pieza", "Telera pieza", "Pan para hamburguesa 8 piezas", "Pan para hot dog 8 piezas", "Tostadas de maíz 20 piezas", "Galletas saladas 186 g", "Galletas marías 170 g", "Pan dulce concha pieza"] },
  { code: "BO", name: "Botanas", products: ["Papas fritas clásicas 45 g", "Papas fritas adobadas 45 g", "Totopos de maíz 280 g", "Palomitas para microondas 3 piezas", "Cacahuate salado 100 g", "Cacahuate japonés 100 g", "Chicharrón de harina 100 g", "Nachos de maíz 200 g", "Semillas de girasol 100 g", "Pretzels salados 120 g"] },
  { code: "EN", name: "Enlatados y conservas", products: ["Atún en agua 140 g", "Atún en aceite 140 g", "Sardinas en tomate 425 g", "Elote en grano en lata 220 g", "Chícharos en lata 220 g", "Frijoles bayos refritos 430 g", "Duraznos en almíbar 820 g", "Piña en rebanadas 800 g", "Champiñones rebanados 380 g", "Chiles jalapeños en escabeche 220 g"] },
  { code: "LI", name: "Limpieza del hogar", products: ["Detergente en polvo 1 kg", "Detergente líquido 1 L", "Suavizante de telas 850 ml", "Blanqueador 1 L", "Limpiador multiusos 1 L", "Limpiador para pisos 1 L", "Lavatrastes líquido 750 ml", "Esponja para trastes 2 piezas", "Fibra metálica 2 piezas", "Limpiavidrios 650 ml"] },
  { code: "HI", name: "Higiene personal", products: ["Jabón de tocador neutro 150 g", "Shampoo cabello normal 750 ml", "Acondicionador 750 ml", "Pasta dental 100 ml", "Cepillo dental suave pieza", "Desodorante aerosol 150 ml", "Papel higiénico 4 rollos", "Toallas femeninas 10 piezas", "Rastrillo desechable 2 piezas", "Gel antibacterial 250 ml"] },
  { code: "FR", name: "Frutas", products: ["Aguacate kg", "Plátano kg", "Limón kg", "Manzana kg", "Naranja para jugo kg", "Pera de Anjou kg", "Uva roja sin semilla 500 g", "Fresa 500 g", "Papaya maradol kg", "Sandía personal kg"] },
  { code: "VE", name: "Verduras", products: ["Jitomate kg", "Cebolla kg", "Papa blanca kg", "Zanahoria kg", "Lechuga romana pieza", "Pepino kg", "Calabacita italiana kg", "Chile serrano kg", "Ajo cabeza pieza", "Brócoli pieza"] },
  { code: "CA", name: "Carnes y embutidos", products: ["Pechuga de pollo kg", "Pierna de pollo kg", "Carne molida de res kg", "Bistec de res kg", "Chuleta de cerdo kg", "Jamón de pavo 250 g", "Salchicha de pavo 500 g", "Tocino ahumado 250 g", "Chorizo de cerdo 250 g", "Carne para asar kg"] },
  { code: "CO", name: "Congelados", products: ["Verduras mixtas congeladas 500 g", "Papas a la francesa 750 g", "Nuggets de pollo 500 g", "Pizza de queso congelada 400 g", "Helado de vainilla 1 L", "Helado de chocolate 1 L", "Filete de pescado congelado 500 g", "Moras mixtas congeladas 500 g", "Hamburguesas de res 4 piezas", "Hielo en bolsa 5 kg"] },
  { code: "COA", name: "Condimentos y salsas", products: ["Aceite vegetal 850 ml", "Aceite de oliva 250 ml", "Mayonesa 390 g", "Catsup 397 g", "Mostaza clásica 220 g", "Salsa verde 250 g", "Salsa roja taquera 250 g", "Vinagre blanco 1 L", "Consomé de pollo 100 g", "Pimienta negra molida 50 g"] },
  { code: "DE", name: "Desayuno y cereales", products: ["Cereal de maíz 500 g", "Cereal de avena y miel 450 g", "Granola con frutos secos 400 g", "Mermelada de fresa 270 g", "Miel de abeja 330 g", "Crema de cacahuate 340 g", "Cajeta de leche 350 g", "Jarabe para hot cakes 700 ml", "Harina para hot cakes 800 g", "Tortillas de harina 10 piezas"] },
  { code: "MA", name: "Mascotas", products: ["Alimento seco para perro adulto 2 kg", "Alimento seco para cachorro 2 kg", "Alimento seco para gato adulto 1 kg", "Alimento húmedo para perro 100 g", "Alimento húmedo para gato 85 g", "Arena sanitaria para gato 5 kg", "Premios para perro 100 g", "Premios para gato 60 g", "Shampoo para perro 350 ml", "Plato plástico para mascota pieza"] },
  { code: "BB", name: "Bebés", products: ["Pañales etapa 3 40 piezas", "Pañales etapa 4 38 piezas", "Toallitas húmedas 80 piezas", "Fórmula infantil etapa 1 400 g", "Fórmula infantil etapa 2 400 g", "Papilla de manzana 113 g", "Papilla de verduras 113 g", "Shampoo para bebé 400 ml", "Crema para rozaduras 100 g", "Biberón plástico 250 ml"] },
  { code: "PAE", name: "Papelería y electrónica", products: ["Cuaderno profesional cuadro grande 100 hojas", "Cuaderno profesional raya 100 hojas", "Lápiz de grafito número 2 pieza", "Bolígrafo azul punto mediano pieza", "Bolígrafo negro punto mediano pieza", "Laptop 14 pulgadas", "Mouse inalámbrico USB", "Teclado USB", "Monitor LED 24 pulgadas", "Audífonos con micrófono"] },
  { code: "DEU", name: "Desechables", products: ["Vasos de plástico 20 piezas", "Platos de plástico 20 piezas", "Cubiertos desechables 24 piezas", "Servilletas 250 piezas", "Papel aluminio 7 m", "Película plástica para alimentos 30 m", "Bolsas para basura medianas 20 piezas", "Contenedores con tapa 5 piezas", "Popotes flexibles 25 piezas", "Charola de aluminio pieza"] },
  { code: "DU", name: "Dulces y chocolates", products: ["Chocolate con leche barra 40 g", "Chocolate amargo barra 40 g", "Caramelos surtidos 100 g", "Gomitas enchiladas 100 g", "Paleta de caramelo pieza", "Malvaviscos 180 g", "Chicle de menta 12 piezas", "Mazapán de cacahuate pieza", "Dulce de tamarindo 100 g", "Galleta cubierta de chocolate 6 piezas"] },
  { code: "FA", name: "Farmacia básica", products: ["Paracetamol 500 mg 10 tabletas", "Ibuprofeno 400 mg 10 tabletas", "Alcohol etílico 250 ml", "Agua oxigenada 250 ml", "Curitas adhesivas 20 piezas", "Gasas estériles 10 piezas", "Suero oral sabor naranja 500 ml", "Termómetro digital pieza", "Algodón plisado 100 g", "Gel para golpes 60 g"] }
];

const suppliers = [
  "Distribuidora de Abarrotes Centro",
  "Comercializadora del Valle",
  "Frutas y Verduras La Huerta",
  "Lácteos del Norte",
  "Distribuciones La Canasta",
  "Mayorista San Miguel",
  "Congelados del Pacífico",
  "Suministros y Limpieza MX"
];

function productSku(categoryCode, itemIndex) {
  return `OMX-${categoryCode}-${String(itemIndex + 1).padStart(3, "0")}`;
}

function suggestSeedPrice(categoryCode, index) {
  const ranges = {
    FR: [18, 75], VE: [12, 58], LA: [18, 95], CA: [45, 220],
    AB: [12, 72], BE: [12, 55], PA: [8, 48], BO: [12, 65],
    EN: [14, 70], LI: [18, 95], HI: [14, 120], CO: [35, 180],
    COA: [18, 130], DE: [22, 110], MA: [30, 280], BB: [25, 450],
    PAE: [10, 850], DEU: [10, 85], DU: [8, 55], FA: [15, 180],
  };
  const [minimum, maximum] = ranges[categoryCode] || [15, 100];
  const cents = ((index * 37.73) % 100) / 100;
  const value = minimum + ((index * 13.27) % (maximum - minimum + 1)) + cents;
  return Math.max(minimum, Math.min(maximum, value)).toFixed(2);
}

async function seed() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL es obligatorio para cargar el seed.");
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSLMODE === "require" ? { rejectUnauthorized: false } : undefined
  });
  const client = await pool.connect();
  try {
    const schema = fs.readFileSync(path.join(__dirname, "../../database/schema.sql"), "utf8");
    await client.query(schema);
    await client.query("BEGIN");
    const categoryIds = new Map();
    for (const category of categories) {
      const result = await client.query(
        `INSERT INTO categorias (nombre, descripcion) VALUES ($1, $2)
         ON CONFLICT (nombre) DO UPDATE SET descripcion = EXCLUDED.descripcion RETURNING id`,
        [category.name, `Productos de ${category.name.toLowerCase()}.`]
      );
      categoryIds.set(category.code, result.rows[0].id);
    }
    const supplierIds = [];
    for (const supplier of suppliers) {
      const result = await client.query(
        `INSERT INTO proveedores (nombre) VALUES ($1)
         ON CONFLICT (nombre) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
        [supplier]
      );
      supplierIds.push(result.rows[0].id);
    }

    let index = 0;
    for (const category of categories) {
      for (let itemIndex = 0; itemIndex < category.products.length; itemIndex += 1) {
        index += 1;
        const name = category.products[itemIndex].replace(/\s{2,}/g, " ");
        const sku = productSku(category.code, itemIndex);
        const price = name === "Aguacate kg" ? "58.90" : suggestSeedPrice(category.code, index);
        const stock = ((index * 29) % 150) + 1;
        await client.query(
            `INSERT INTO productos (nombre, sku, precio, stock, categoria_id, proveedor_id)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (sku) DO UPDATE SET nombre = EXCLUDED.nombre, precio = EXCLUDED.precio,
               categoria_id = EXCLUDED.categoria_id,
             proveedor_id = EXCLUDED.proveedor_id, updated_at = now()`,
          [name, sku, price, stock, categoryIds.get(category.code), supplierIds[index % supplierIds.length]]
        );
      }
    }
    if (index !== 200) throw new Error(`El catálogo debe tener exactamente 200 productos; encontrados: ${index}.`);
    await client.query("COMMIT");
    console.log(`Seed completado: ${index} productos, ${categories.length} categorías y ${suppliers.length} proveedores.`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  seed().catch((error) => {
    console.error("No se pudo cargar el catálogo:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { categories, suppliers, productSku, suggestSeedPrice };
