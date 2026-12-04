import re
from typing import Any, Dict, List, Optional, Tuple

# Normalized Prisma Unit enum values: PIECE, G, GRAM, KG, ML, L, TBSP, TSP, PACK
UNIT_ALIASES = {
    "l": "L",
    "ltr": "L",
    "litre": "L",
    "litres": "L",
    "liter": "L",
    "liters": "L",
    "ml": "ML",
    "kg": "KG",
    "kgs": "KG",
    "kilo": "KG",
    "g": "G",
    "gm": "G",
    "gms": "G",
    "gram": "GRAM",
    "grams": "GRAM",
    "pack": "PACK",
    "packs": "PACK",
    "pkt": "PACK",
    "pkts": "PACK",
    "packet": "PACK",
    "pc": "PIECE",
    "pcs": "PIECE",
    "piece": "PIECE",
    "pieces": "PIECE",
    "nos": "PIECE",
    "ea": "PIECE",
    "tbsp": "TBSP",
    "tsp": "TSP",
}

CATEGORY_KEYWORDS: List[Tuple[str, str, List[str]]] = [
    ("Dairy & Eggs", "Aisle 1 - Dairy", ["milk", "curd", "paneer", "butter", "cheese", "ghee", "egg", "yogurt", "amul"]),
    ("Produce", "Aisle 2 - Fresh Produce", ["tomato", "onion", "potato", "spinach", "banana", "apple", "coriander", "garlic", "ginger", "lemon"]),
    ("Grains & Staples", "Aisle 3 - Staples & Flour", ["rice", "atta", "wheat", "dal", "lentil", "oats", "flour", "sugar", "salt", "besan"]),
    ("Snacks & Bakery", "Aisle 4 - Bakery & Snacks", ["bread", "biscuit", "parle", "chips", "maggi", "noodles", "pasta", "bun", "cake"]),
    ("Beverages", "Aisle 5 - Beverages", ["tea", "coffee", "juice", "cola", "water", "soda", "bru", "red label"]),
    ("Oils & Condiments", "Aisle 6 - Oils & Spices", ["oil", "sunflower", "mustard", "ketchup", "sauce", "masala", "turmeric", "pepper"]),
]

BARCODE_CATALOG: Dict[str, Dict[str, Any]] = {
    "8901262010016": {"name": "Amul Taaza Toned Milk", "unit": "L", "defaultQty": 1.0, "category": "Dairy & Eggs", "preferredAisle": "Aisle 1 - Dairy", "estimatedPrice": 64.0},
    "8901058851234": {"name": "Maggi 2-Minute Noodles", "unit": "PACK", "defaultQty": 1.0, "category": "Snacks & Bakery", "preferredAisle": "Aisle 4 - Bakery & Snacks", "estimatedPrice": 14.0},
    "8901719110016": {"name": "Parle-G Gold Biscuits", "unit": "PACK", "defaultQty": 1.0, "category": "Snacks & Bakery", "preferredAisle": "Aisle 4 - Bakery & Snacks", "estimatedPrice": 10.0},
    "8901063141117": {"name": "Britannia Whole Wheat Bread", "unit": "PACK", "defaultQty": 1.0, "category": "Snacks & Bakery", "preferredAisle": "Aisle 4 - Bakery & Snacks", "estimatedPrice": 50.0},
    "8901725123456": {"name": "Aashirvaad Shudh Chakki Atta", "unit": "KG", "defaultQty": 5.0, "category": "Grains & Staples", "preferredAisle": "Aisle 3 - Staples & Flour", "estimatedPrice": 265.0},
    "8904043901015": {"name": "Tata Salt Iodized", "unit": "KG", "defaultQty": 1.0, "category": "Grains & Staples", "preferredAisle": "Aisle 3 - Staples & Flour", "estimatedPrice": 28.0},
    "8901396311119": {"name": "Fortune Sunlite Refined Oil", "unit": "L", "defaultQty": 1.0, "category": "Oils & Condiments", "preferredAisle": "Aisle 6 - Oils & Spices", "estimatedPrice": 145.0},
    "8901030654321": {"name": "Brooke Bond Red Label Tea", "unit": "G", "defaultQty": 250.0, "category": "Beverages", "preferredAisle": "Aisle 5 - Beverages", "estimatedPrice": 140.0},
    "0049000006346": {"name": "Coca-Cola Classic", "unit": "ML", "defaultQty": 750.0, "category": "Beverages", "preferredAisle": "Aisle 5 - Beverages", "estimatedPrice": 45.0},
    "5000159461122": {"name": "Quaker Rolled Oats", "unit": "KG", "defaultQty": 1.0, "category": "Grains & Staples", "preferredAisle": "Aisle 3 - Staples & Flour", "estimatedPrice": 195.0},
}

SAMPLE_RECEIPT_LINES = [
    "Amul Milk 1 L 64.00",
    "Tomato 1 kg 32.00",
    "Parle-G 1 pack 10.00",
    "Aashirvaad Atta 5 kg 265.00",
    "Red Onions 2 kg 70.00",
]

SKIP_LINE_PATTERNS = re.compile(
    r"\b(total|subtotal|gst|cgst|sgst|tax|discount|round\s*off|cash|upi|card|change|thank\s*you|invoice|bill\s*no|date|time|store|supermarket)\b",
    re.IGNORECASE,
)

QTY_UNIT_RE = re.compile(
    r"(\d+(?:\.\d+)?)\s*(litres?|liters?|ltr|ml|l|kgs?|kg|grams?|gms|gm|g|packs?|pkts?|pkt|packet|pieces?|pcs|pc|nos|ea|tbsp|tsp)\b",
    re.IGNORECASE,
)

PRICE_TAIL_RE = re.compile(r"(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d{1,2})?)\s*$", re.IGNORECASE)


def classify_item(name: str) -> Tuple[str, str]:
    lower = name.lower()
    for category, aisle, keywords in CATEGORY_KEYWORDS:
        if any(kw in lower for kw in keywords):
            return category, aisle
    return "Pantry Misc", "Aisle 7 - General"


def parse_receipt_lines(lines: List[str]) -> List[Dict[str, Any]]:
    parsed: List[Dict[str, Any]] = []
    for raw in lines:
        line = re.sub(r"\s+", " ", raw).strip()
        if not line or len(line) < 3:
            continue
        if SKIP_LINE_PATTERNS.search(line):
            continue

        price_match = PRICE_TAIL_RE.search(line)
        if not price_match:
            continue

        price = float(price_match.group(1))
        if price <= 0 or price > 50000:
            continue

        head = line[: price_match.start()].strip(" -:\t")
        if not head:
            continue

        qty = 1.0
        unit = "PIECE"
        qty_match = QTY_UNIT_RE.search(head)
        if qty_match:
            qty = float(qty_match.group(1))
            unit = UNIT_ALIASES.get(qty_match.group(2).lower(), "PIECE")
            name = (head[: qty_match.start()] + " " + head[qty_match.end() :]).strip(" -x*@")
        else:
            # Check trailing bare quantity before price like "Banana 6 42.00"
            bare_qty = re.search(r"\s+(\d+(?:\.\d+)?)$", head)
            if bare_qty:
                qty = float(bare_qty.group(1))
                name = head[: bare_qty.start()].strip(" -x*@")
            else:
                name = head

        name = re.sub(r"\s+", " ", name).strip()
        if not name or name.isdigit():
            continue

        category, aisle = classify_item(name)
        parsed.append(
            {
                "name": name,
                "qty": qty,
                "unit": unit,
                "price": round(price, 2),
                "category": category,
                "preferredAisle": aisle,
            }
        )
    return parsed


def lookup_local_barcode(code: str) -> Optional[Dict[str, Any]]:
    cleaned = re.sub(r"\D", "", code)
    if cleaned in BARCODE_CATALOG:
        return {"barcode": cleaned, "source": "local-catalog", **BARCODE_CATALOG[cleaned]}
    if cleaned.startswith("890"):
        return {
            "barcode": cleaned,
            "source": "ean-india-prefix",
            "name": f"Indian Grocery Item ({cleaned[-4:]})",
            "unit": "PACK",
            "defaultQty": 1.0,
            "category": "Pantry Misc",
            "preferredAisle": "Aisle 7 - General",
            "estimatedPrice": None,
        }
    return None
