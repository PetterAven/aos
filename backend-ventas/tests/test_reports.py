from app.routes.reports import _excel_table, _pdf_table


def test_sales_pdf_report_has_pdf_signature():
    stream = _pdf_table("Ventas", ["Fecha", "Total"], [["2026-01-01", 20.5], ["TOTAL", 20.5]], None)
    assert stream.read(4) == b"%PDF"


def test_inventory_spreadsheet_has_xlsx_signature():
    stream = _excel_table("Stock bajo", ["SKU", "Stock"], [["OMX-AB-001", 2], ["TOTAL", 2]], None)
    assert stream.read(2) == b"PK"
