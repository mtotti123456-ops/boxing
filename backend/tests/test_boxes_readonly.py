# Read-only regression: box data integrity (no writes)
import os
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", os.environ.get("EXPO_BACKEND_URL", "")).rstrip("/")

EXPECTED = {"BOX4": 12, "BOX11": 27, "BOX12": 44, "BOX13": 9, "BOX14": 12,
            "BOX25": 18, "BOX29": 360, "BOX30": 31, "XOX54": 396}


@pytest.fixture(scope="module")
def boxes():
    assert BASE_URL, "backend url env missing"
    r = requests.get(f"{BASE_URL}/api/boxes", params={"role": "manager"}, timeout=20)
    assert r.status_code == 200, r.text
    return r.json()


def _list(data):
    return data if isinstance(data, list) else data.get("boxes", data.get("items", []))


def _total(b):
    for k in ("total", "total_quantity", "totalQuantity", "total_qty"):
        if k in b:
            return b[k]
    mats = b.get("materials", [])
    return sum(m.get("quantity", 0) for m in mats)


# Box list: count
def test_nine_boxes(boxes):
    assert len(_list(boxes)) == 9


# Box list: totals per box
def test_box_totals(boxes):
    got = {b.get("name"): _total(b) for b in _list(boxes)}
    print(got)
    assert got == EXPECTED


# No mongo _id leakage
def test_no_mongo_id(boxes):
    assert all("_id" not in b for b in _list(boxes))
