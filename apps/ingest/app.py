from typing import Optional
import httpx
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from parser import (
    SAMPLE_RECEIPT_LINES,
    classify_item,
    lookup_local_barcode,
    parse_receipt_lines,
)

app = FastAPI(title="Smart Pantry Ingest Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class ParseTextRequest(BaseModel):
    text: str


@app.get("/health")
def health():
    return {"status": "ok", "service": "ingest"}


@app.post("/ocr/parse-text")
def parse_text(payload: ParseTextRequest):
    lines = payload.text.splitlines()
    items = parse_receipt_lines(lines)
    return {"items": items, "engine": "line-ner-parser", "rawLines": len(lines)}


@app.post("/ocr/receipt")
async def ocr_receipt(
    file: Optional[UploadFile] = File(default=None),
    raw_text: Optional[str] = Form(default=None),
):
    if raw_text and raw_text.strip():
        lines = raw_text.splitlines()
        items = parse_receipt_lines(lines)
        return {"items": items, "engine": "form-text-parser", "filename": file.filename if file else None}

    if file is not None:
        raw_bytes = await file.read()
        content_type = (file.content_type or "").lower()
        filename = (file.filename or "").lower()

        if content_type.startswith("text/") or filename.endswith((".txt", ".csv")):
            text = raw_bytes.decode("utf-8", errors="ignore")
            items = parse_receipt_lines(text.splitlines())
            if items:
                return {"items": items, "engine": "text-file-ocr", "filename": file.filename}

        # Try optional pytesseract if installed in container/host
        try:
            import io
            from PIL import Image  # type: ignore
            import pytesseract  # type: ignore

            img = Image.open(io.BytesIO(raw_bytes))
            extracted = pytesseract.image_to_string(img)
            items = parse_receipt_lines(extracted.splitlines())
            if items:
                return {"items": items, "engine": "tesseract-ocr", "filename": file.filename}
        except Exception:
            pass

    # Deterministic demo receipt fallback for image uploads without local Tesseract binary
    items = parse_receipt_lines(SAMPLE_RECEIPT_LINES)
    return {
        "items": items,
        "engine": "smart-receipt-fallback",
        "filename": file.filename if file else "sample-receipt.txt",
    }


@app.get("/barcode/{code}")
async def by_barcode(code: str):
    local_hit = lookup_local_barcode(code)
    if local_hit and local_hit.get("source") == "local-catalog":
        return local_hit

    # Optional live lookup via OpenFoodFacts with a strict short timeout
    try:
        async with httpx.AsyncClient(timeout=2.5) as client:
            resp = await client.get(f"https://world.openfoodfacts.org/api/v0/product/{code}.json")
            if resp.status_code == 200:
                data = resp.json()
                if data.get("status") == 1 and data.get("product"):
                    product = data["product"]
                    name = product.get("product_name") or product.get("generic_name") or f"Item {code}"
                    category, aisle = classify_item(name)
                    return {
                        "barcode": code,
                        "source": "openfoodfacts",
                        "name": name,
                        "unit": "PACK",
                        "defaultQty": 1.0,
                        "category": category,
                        "preferredAisle": aisle,
                        "estimatedPrice": None,
                    }
    except Exception:
        pass

    if local_hit:
        return local_hit

    return {
        "barcode": code,
        "source": "fallback",
        "name": f"Unknown Item ({code})",
        "unit": "PIECE",
        "defaultQty": 1.0,
        "category": "Pantry Misc",
        "preferredAisle": "Aisle 7 - General",
        "estimatedPrice": None,
    }
