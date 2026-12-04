from fastapi.testclient import TestClient
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import app

client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_parse_receipt_text():
    sample = """
    FRESH MART SUPERMARKET
    Amul Milk 1L 64.00
    Tomato 1.5kg 48.00
    Parle-G 2 pack 20.00
    TOTAL 132.00
    """
    res = client.post("/ocr/parse-text", json={"text": sample})
    assert res.status_code == 200
    items = res.json()["items"]
    assert len(items) == 3
    assert items[0]["name"] == "Amul Milk"
    assert items[0]["unit"] == "L"
    assert items[0]["price"] == 64.0
    assert items[1]["qty"] == 1.5
    assert items[1]["unit"] == "KG"
    assert items[2]["unit"] == "PACK"


def test_barcode_catalog_hit():
    res = client.get("/barcode/8901262010016")
    assert res.status_code == 200
    data = res.json()
    assert data["name"] == "Amul Taaza Toned Milk"
    assert data["unit"] == "L"
    assert data["category"] == "Dairy & Eggs"
