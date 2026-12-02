import re
from app.models.schemas import (
    BoundingBox,
    ExtractedTable,
    InvoiceReceiptFields,
    OcrBlock,
)


def reconstruct_reading_order(blocks: list[OcrBlock], page_width: int) -> list[OcrBlock]:
    if len(blocks) <= 1:
        return blocks

    half = page_width * 0.5
    for b in blocks:
        w = b.bbox.x1 - b.bbox.x0
        center = (b.bbox.x0 + b.bbox.x1) / 2.0
        b.columnIndex = 0 if (w > page_width * 0.65 or center < half) else 1

    has_multi_col = any(b.columnIndex == 0 for b in blocks) and any(
        b.columnIndex == 1 for b in blocks
    )

    def sort_key(b: OcrBlock):
        if has_multi_col:
            is_full = (b.bbox.x1 - b.bbox.x0) > page_width * 0.65
            return (0 if is_full else 1, b.columnIndex, b.bbox.y0)
        return (0, 0, b.bbox.y0)

    blocks.sort(key=sort_key)
    for idx, b in enumerate(blocks):
        b.readingOrder = idx
        b.category = classify_block(b.text)
    return blocks


def classify_block(text: str) -> str:
    t = text.strip()
    if not t:
        return "unknown"
    lines = [l for l in t.split("\n") if l.strip()]
    if len(lines) == 1 and len(t) < 70 and not t.endswith(".") and len(t.split()) <= 8:
        return "heading"
    if all(re.match(r"^([•\-*]|\d+[.)])\s+", l.strip()) for l in lines):
        return "list"
    if len(lines) >= 2 and sum(1 for l in lines if re.search(r":\s+\S+", l)) >= 2:
        return "key_value"
    return "paragraph"


def extract_tables_from_blocks(blocks: list[OcrBlock], page_number: int) -> list[ExtractedTable]:
    if len(blocks) < 2:
        return []
    # Group blocks sharing similar Y coordinates into rows
    sorted_by_y = sorted(blocks, key=lambda b: b.bbox.y0)
    rows_blocks: list[list[OcrBlock]] = []
    for b in sorted_by_y:
        if not rows_blocks or abs(b.bbox.y0 - rows_blocks[-1][0].bbox.y0) > 14:
            rows_blocks.append([b])
        else:
            rows_blocks[-1].append(b)

    multi_col_rows = [sorted(r, key=lambda b: b.bbox.x0) for r in rows_blocks if len(r) >= 3]
    if len(multi_col_rows) < 2:
        return []

    max_cols = max(len(r) for r in multi_col_rows)
    str_rows = [[b.text for b in r] + [""] * (max_cols - len(r)) for r in multi_col_rows]

    all_b = [b for r in multi_col_rows for b in r]
    bbox = BoundingBox(
        x0=min(b.bbox.x0 for b in all_b),
        y0=min(b.bbox.y0 for b in all_b),
        x1=max(b.bbox.x1 for b in all_b),
        y1=max(b.bbox.y1 for b in all_b),
    )

    return [
        ExtractedTable(
            id=f"tbl-p{page_number}-1",
            pageNumber=page_number,
            bbox=bbox,
            headers=str_rows[0],
            rows=str_rows[1:],
        )
    ]


def detect_document_type(full_text: str, tables: list[ExtractedTable]) -> str:
    lower = full_text.lower()
    if re.search(r"(invoice|bill to|invoice\s*#|gst|vat|subtotal|amount due)", lower):
        return "invoice"
    if re.search(r"(receipt|thank you for shopping|cashier|change due)", lower):
        return "receipt"
    if tables and len(full_text.splitlines()) < 40:
        return "table"
    if re.search(r"(dear\s+[a-z]+,|sincerely,|regards,)", lower):
        return "letter"
    if re.search(r"(name:|date of birth|signature:|address:)", lower):
        return "form"
    if len(full_text) > 600:
        return "article"
    return "general"


def extract_invoice_fields(full_text: str) -> InvoiceReceiptFields | None:
    lines = [l.strip() for l in full_text.splitlines() if l.strip()]
    if not lines:
        return None
    currency = re.search(r"(\$|₹|€|£|USD|INR|EUR|GBP)", full_text)
    date_m = re.search(
        r"\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}[/-]\d{1,2}[/-]\d{1,2})\b", full_text
    )
    inv_m = re.search(
        r"(?:invoice|inv|receipt|bill)\s*(?:#|no\.?|number)?\s*[:#-]?\s*([A-Z0-9-]{3,20})",
        full_text,
        re.I,
    )
    total_m = re.search(
        r"\b(?:grand\s*total|total\s*due|total\s*amount|total)\b\s*[:\-]?\s*([₹$€£]?\s*\d[\d,]*\.?\d*)",
        full_text,
        re.I,
    )
    tax_m = re.search(
        r"(?:tax|gst|vat)\s*(?:\(\d+%\))?\s*[:\-]?\s*([₹$€£]?\s*\d[\d,]*\.?\d*)",
        full_text,
        re.I,
    )
    sub_m = re.search(
        r"(?:subtotal|sub-total)\s*[:\-]?\s*([₹$€£]?\s*\d[\d,]*\.?\d*)", full_text, re.I
    )

    fields = InvoiceReceiptFields(
        vendor=lines[0][:60],
        date=date_m.group(1) if date_m else None,
        invoiceNumber=inv_m.group(1) if inv_m else None,
        subtotal=sub_m.group(1).strip() if sub_m else None,
        tax=tax_m.group(1).strip() if tax_m else None,
        total=total_m.group(1).strip() if total_m else None,
        currency=currency.group(1) if currency else None,
    )
    if any([fields.date, fields.invoiceNumber, fields.total, fields.tax]):
        return fields
    return None
