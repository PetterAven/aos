from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from zoneinfo import ZoneInfo

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse

from app.dependencies import get_products_client, get_sale_repository
from app.repositories import public_sale
from app.security import require_roles

router = APIRouter()
MEXICO_CITY = ZoneInfo("America/Mexico_City")


def _mexico_datetime(value):
    if hasattr(value, "astimezone"):
        return value.astimezone(MEXICO_CITY)
    return value


def _date(value: str | None, label: str):
    if not value:
        return None
    try:
        result = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"{label} debe ser ISO-8601.") from exc
    return result if result.tzinfo else result.replace(tzinfo=timezone.utc)


async def _filtered_sales(request, sales, products, user, desde, hasta, vendedor_id, categoria_id, producto_id, limit):
    start = _date(desde, "desde")
    end = _date(hasta, "hasta")
    if start and end and start > end:
        raise HTTPException(status_code=400, detail="El rango de fechas es inválido.")
    if user["role"] == "Vendedor":
        vendedor_id = user["id"]
    filters = {"desde": start, "hasta": end, "vendedor_id": vendedor_id, "producto_id": producto_id}
    if categoria_id:
        token = request.headers.get("Authorization", "").partition(" ")[2]
        try:
            catalog = await products.list_products(token, categoria_id=categoria_id, limit=100)
        except (httpx.HTTPError, KeyError, RuntimeError) as exc:
            raise HTTPException(status_code=502, detail="No se pudo filtrar por categoría.") from exc
        category_product_ids = [str(item["id"]) for item in catalog]
        if producto_id:
            category_product_ids = [item_id for item_id in category_product_ids if item_id == producto_id]
        filters.pop("producto_id")
        filters["producto_ids"] = category_product_ids
    return await sales.list(filters, limit=limit)


def _report_rows(documents):
    return [public_sale(document) for document in documents]


def _logo_path(request):
    configured = Path(request.app.state.settings.logo_path)
    if not configured.is_absolute():
        configured = (Path(__file__).resolve().parents[2] / configured).resolve()
    return configured if configured.exists() else None


def _pdf_report(title, sales, logo_path):
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import letter, landscape
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib.units import inch
    from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    output = BytesIO()
    document = SimpleDocTemplate(
        output, pagesize=landscape(letter), rightMargin=0.45 * inch, leftMargin=0.45 * inch
    )
    styles = getSampleStyleSheet()
    content = []
    if logo_path:
        content.append(Image(str(logo_path), width=1.2 * inch, height=0.6 * inch, kind="proportional"))
    content.extend([
        Paragraph(f"Omnimex — {title}", styles["Title"]),
        Paragraph(f"Generado: {_mexico_datetime(datetime.now(timezone.utc)).strftime('%Y-%m-%d %H:%M America/Mexico_City')}", styles["Normal"]),
        Spacer(1, 12),
    ])
    rows = [["Fecha", "Vendedor", "Productos", "Total", "Estado"]]
    grand_total = 0.0
    for sale in sales:
        lines = ", ".join(f"{line['nombre']} × {line['cantidad']}" for line in sale["items"])
        rows.append([
            _mexico_datetime(sale["fecha"]).strftime("%Y-%m-%d %H:%M") if hasattr(sale["fecha"], "strftime") else str(sale["fecha"]),
            sale.get("vendedor_nombre") or "Vendedor no disponible",
            Paragraph(lines, styles["BodyText"]),
            f"${sale['total']:.2f}",
            sale["estado"],
        ])
        grand_total += sale["total"]
    rows.append(["", "", "TOTAL", f"${grand_total:.2f}", ""])
    table = Table(rows, colWidths=[1.35 * inch, 1.0 * inch, 5.2 * inch, 1.0 * inch, 1.0 * inch], repeatRows=1)
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#153A5B")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -2), [colors.white, colors.HexColor("#EEF4F8")]),
        ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#C4D0DA")),
        ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
        ("ALIGN", (3, 1), (3, -1), "RIGHT"),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
    ]))
    content.append(table)
    def footer(canvas, report_document):
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(colors.HexColor("#718493"))
        canvas.drawRightString(landscape(letter)[0] - 0.45 * inch, 0.25 * inch, f"Omnimex · Página {report_document.page}")
        canvas.restoreState()

    document.build(content, onFirstPage=footer, onLaterPages=footer)
    output.seek(0)
    return output


def _excel_report(title, sales, logo_path):
    from openpyxl import Workbook
    from openpyxl.drawing.image import Image as ExcelImage
    from openpyxl.styles import Alignment, Font, PatternFill

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Reporte"
    if logo_path:
        image = ExcelImage(str(logo_path))
        image.width, image.height = 140, 55
        sheet.add_image(image, "A1")
    sheet["A4"] = f"Omnimex — {title}"
    sheet["A4"].font = Font(size=16, bold=True, color="153A5B")
    sheet["A5"] = f"Generado: {_mexico_datetime(datetime.now(timezone.utc)).strftime('%Y-%m-%d %H:%M America/Mexico_City')}"
    headers = ["Fecha", "Vendedor", "Producto", "Cantidad", "Precio unitario", "Total", "Estado"]
    for column, heading in enumerate(headers, 1):
        cell = sheet.cell(row=7, column=column, value=heading)
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="153A5B")
        cell.alignment = Alignment(horizontal="center")
    row_index = 8
    grand_total = 0.0
    for sale in sales:
        for item in sale["items"]:
            sheet.cell(row_index, 1, _mexico_datetime(sale["fecha"]).strftime("%Y-%m-%d %H:%M") if hasattr(sale["fecha"], "strftime") else str(sale["fecha"]))
            sheet.cell(row_index, 2, sale.get("vendedor_nombre") or "Vendedor no disponible")
            sheet.cell(row_index, 3, item["nombre"])
            sheet.cell(row_index, 4, item["cantidad"])
            sheet.cell(row_index, 5, item["precio_unitario"])
            sheet.cell(row_index, 6, item["cantidad"] * item["precio_unitario"])
            sheet.cell(row_index, 7, sale["estado"])
            grand_total += item["cantidad"] * item["precio_unitario"]
            row_index += 1
    sheet.cell(row_index, 5, "TOTAL")
    sheet.cell(row_index, 6, grand_total)
    for cell in sheet[row_index]:
        cell.font = Font(bold=True)
    for column, width in enumerate([24, 28, 38, 12, 18, 18, 16], 1):
        sheet.column_dimensions[chr(64 + column)].width = width
    output = BytesIO()
    workbook.save(output)
    output.seek(0)
    return output


@router.get("/sales.pdf")
async def sales_pdf(
    request: Request,
    desde: str | None = None,
    hasta: str | None = None,
    vendedor_id: str | None = None,
    categoria_id: str | None = None,
    producto_id: str | None = None,
    limit: int = Query(default=500, ge=1, le=1000),
    user=Depends(require_roles("Administrador", "Consultor")),
    sales=Depends(get_sale_repository),
    products=Depends(get_products_client),
):
    records = await _filtered_sales(
        request, sales, products, user, desde, hasta, vendedor_id, categoria_id, producto_id, limit
    )
    stream = _pdf_report("Ventas por periodo", _report_rows(records), _logo_path(request))
    return StreamingResponse(stream, media_type="application/pdf", headers={"Content-Disposition": 'attachment; filename="omnimex-ventas.pdf"'})


@router.get("/sales.xlsx")
async def sales_excel(
    request: Request,
    desde: str | None = None,
    hasta: str | None = None,
    vendedor_id: str | None = None,
    categoria_id: str | None = None,
    producto_id: str | None = None,
    limit: int = Query(default=500, ge=1, le=1000),
    user=Depends(require_roles("Administrador", "Consultor")),
    sales=Depends(get_sale_repository),
    products=Depends(get_products_client),
):
    records = await _filtered_sales(
        request, sales, products, user, desde, hasta, vendedor_id, categoria_id, producto_id, limit
    )
    stream = _excel_report("Ventas por periodo", _report_rows(records), _logo_path(request))
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="omnimex-ventas.xlsx"'},
    )


@router.get("/inventory-low")
async def low_inventory(
    request: Request,
    threshold: int = Query(default=10, ge=0, le=100000),
    user=Depends(require_roles("Administrador", "Consultor")),
    products=Depends(get_products_client),
):
    token = request.headers.get("Authorization", "").partition(" ")[2]
    try:
        items = await products.list_products(token, limit=100)
    except (httpx.HTTPError, KeyError, RuntimeError) as exc:
        raise HTTPException(status_code=502, detail="No se pudo obtener el inventario.") from exc
    return {"data": [item for item in items if item["stock"] <= threshold]}


def _pdf_table(title, headers, rows, logo_path):
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import landscape, letter
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib.units import inch
    from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    output = BytesIO()
    document = SimpleDocTemplate(output, pagesize=landscape(letter), rightMargin=0.4 * inch, leftMargin=0.4 * inch)
    styles = getSampleStyleSheet()
    content = []
    if logo_path:
        content.append(Image(str(logo_path), width=1.2 * inch, height=0.6 * inch, kind="proportional"))
    content.extend([
        Paragraph(f"Omnimex — {title}", styles["Title"]),
        Paragraph(f"Generado: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}", styles["Normal"]),
        Spacer(1, 12),
    ])
    cells = [headers] + [[Paragraph(str(value), styles["BodyText"]) for value in row] for row in rows]
    widths = [9.6 * inch / len(headers)] * len(headers)
    table = Table(cells, colWidths=widths, repeatRows=1)
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#153A5B")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#EEF4F8")]),
        ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#C4D0DA")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
    ]))
    content.append(table)
    def footer(canvas, report_document):
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(colors.HexColor("#718493"))
        canvas.drawRightString(landscape(letter)[0] - 0.4 * inch, 0.25 * inch, f"Omnimex · Página {report_document.page}")
        canvas.restoreState()

    document.build(content, onFirstPage=footer, onLaterPages=footer)
    output.seek(0)
    return output


def _excel_table(title, headers, rows, logo_path):
    from openpyxl import Workbook
    from openpyxl.drawing.image import Image as ExcelImage
    from openpyxl.styles import Font, PatternFill

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Reporte"
    if logo_path:
        image = ExcelImage(str(logo_path))
        image.width, image.height = 140, 55
        sheet.add_image(image, "A1")
    sheet["A4"] = f"Omnimex — {title}"
    sheet["A4"].font = Font(size=16, bold=True, color="153A5B")
    sheet["A5"] = f"Generado: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}"
    for column, heading in enumerate(headers, 1):
        cell = sheet.cell(row=7, column=column, value=heading)
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="153A5B")
    for row_index, row in enumerate(rows, 8):
        for column, value in enumerate(row, 1):
            sheet.cell(row_index, column, value)
    for column, heading in enumerate(headers, 1):
        letter = sheet.cell(row=7, column=column).column_letter
        sheet.column_dimensions[letter].width = min(max(len(str(heading)) + 6, 14), 36)
    output = BytesIO()
    workbook.save(output)
    output.seek(0)
    return output


async def _summary_rows(kind, request, sales, products, user, desde, hasta, vendedor_id, categoria_id, producto_id, limit, threshold):
    if kind == "inventory":
        token = request.headers.get("Authorization", "").partition(" ")[2]
        try:
            items = await products.list_products(token, categoria_id=categoria_id, limit=500)
        except (httpx.HTTPError, KeyError, RuntimeError) as exc:
            raise HTTPException(status_code=502, detail="No se pudo obtener el inventario.") from exc
        selected = [
            item for item in items
            if item["stock"] <= threshold and (not producto_id or str(item["id"]) == producto_id)
        ]
        return (
            ["Producto", "SKU", "Categoría", "Proveedor", "Stock", "Precio"],
            [[item["nombre"], item["sku"], item.get("categoria", ""), item.get("proveedor", ""),
              item["stock"], item["precio"]] for item in selected]
            + [["TOTAL", "", "", "", sum(item["stock"] for item in selected),
                round(sum(item["stock"] * item["precio"] for item in selected), 2)]],
        )

    records = await _filtered_sales(
        request, sales, products, user, desde, hasta, vendedor_id, categoria_id, producto_id, limit
    )
    if kind == "top-products":
        totals = Counter()
        names = {}
        for sale in records:
            for item in sale["items"]:
                product_id = item["producto_id"]
                totals[product_id] += item["cantidad"]
                names[product_id] = item["nombre"]
        rows = [[names[key], key, count] for key, count in totals.most_common(50)]
        rows.append(["TOTAL", "", sum(totals.values())])
        return ["Producto", "ID producto", "Unidades vendidas"], rows
    if kind == "sales-by-vendor":
        totals = Counter()
        names = {}
        for sale in records:
            totals[sale["vendedor_id"]] += sale["total"]
            names[sale["vendedor_id"]] = sale.get("vendedor_nombre") or "Vendedor no disponible"
        rows = [[names[vendor], round(total, 2)] for vendor, total in totals.most_common()]
        rows.append(["TOTAL", round(sum(totals.values()), 2)])
        return ["Vendedor", "Total vendido"], rows
    rows = []
    for sale in records:
        for item in sale["items"]:
            rows.append([
                str(sale["fecha"]), sale.get("vendedor_nombre") or "Vendedor no disponible", item["nombre"], item["cantidad"],
                item["precio_unitario"], round(item["precio_unitario"] * item["cantidad"], 2),
            ])
    rows.append(["", "", "TOTAL", "", "", round(sum(sale["total"] for sale in records), 2)])
    return ["Fecha", "Vendedor", "Producto", "Cantidad", "Precio unitario", "Subtotal"], rows


@router.get("/overview.pdf")
async def overview_pdf(
    request: Request,
    tipo: str = Query(default="sales", pattern="^(sales|inventory|top-products|sales-by-vendor)$"),
    desde: str | None = None,
    hasta: str | None = None,
    vendedor_id: str | None = None,
    categoria_id: str | None = None,
    producto_id: str | None = None,
    threshold: int = Query(default=10, ge=0, le=100000),
    limit: int = Query(default=500, ge=1, le=1000),
    user=Depends(require_roles("Administrador", "Consultor")),
    sales=Depends(get_sale_repository),
    products=Depends(get_products_client),
):
    headers, rows = await _summary_rows(
        tipo, request, sales, products, user, desde, hasta, vendedor_id, categoria_id,
        producto_id, limit, threshold
    )
    stream = _pdf_table(f"Reporte de {tipo}", headers, rows, _logo_path(request))
    return StreamingResponse(
        stream, media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="omnimex-{tipo}.pdf"'},
    )


@router.get("/overview.xlsx")
async def overview_excel(
    request: Request,
    tipo: str = Query(default="sales", pattern="^(sales|inventory|top-products|sales-by-vendor)$"),
    desde: str | None = None,
    hasta: str | None = None,
    vendedor_id: str | None = None,
    categoria_id: str | None = None,
    producto_id: str | None = None,
    threshold: int = Query(default=10, ge=0, le=100000),
    limit: int = Query(default=500, ge=1, le=1000),
    user=Depends(require_roles("Administrador", "Consultor")),
    sales=Depends(get_sale_repository),
    products=Depends(get_products_client),
):
    headers, rows = await _summary_rows(
        tipo, request, sales, products, user, desde, hasta, vendedor_id, categoria_id,
        producto_id, limit, threshold
    )
    stream = _excel_table(f"Reporte de {tipo}", headers, rows, _logo_path(request))
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="omnimex-{tipo}.xlsx"'},
    )
