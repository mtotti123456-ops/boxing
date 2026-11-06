# Iteration 4: technician box-pick login, manager PIN auth, role gates (read-only + restored qty change)
import os
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", os.environ.get("EXPO_BACKEND_URL", "")).rstrip("/")


@pytest.fixture(scope="module")
def s():
    assert BASE_URL
    return requests.Session()


@pytest.fixture(scope="module")
def boxes(s):
    r = s.get(f"{BASE_URL}/api/boxes", params={"role": "technician"}, timeout=20)
    assert r.status_code == 200
    return {b["name"]: b for b in r.json()}


# Auth: technician login without name/pin
def test_tech_login(s):
    r = s.post(f"{BASE_URL}/api/auth/login", json={"role": "technician", "name": ""}, timeout=20)
    assert r.status_code == 200, r.text
    assert r.json() == {"name": "فني", "role": "technician"}


# Auth: technician login with no name field at all
def test_tech_login_no_name(s):
    r = s.post(f"{BASE_URL}/api/auth/login", json={"role": "technician"}, timeout=20)
    assert r.status_code == 200, r.text
    assert r.json()["name"] == "فني"


# Auth: manager PIN
def test_manager_wrong_pin(s):
    r = s.post(f"{BASE_URL}/api/auth/login", json={"role": "manager", "name": "المدير", "pin": "9999"}, timeout=20)
    assert r.status_code == 401


def test_manager_ok(s):
    r = s.post(f"{BASE_URL}/api/auth/login", json={"role": "manager", "name": "المدير", "pin": "1234"}, timeout=20)
    assert r.status_code == 200
    assert r.json()["role"] == "manager"


def test_bad_role(s):
    r = s.post(f"{BASE_URL}/api/auth/login", json={"role": "hacker"}, timeout=20)
    assert r.status_code == 400


# Technician box list: 9 boxes
def test_tech_box_list(boxes):
    assert set(boxes) == {"BOX4", "BOX11", "BOX12", "BOX13", "BOX14", "BOX25", "BOX29", "BOX30", "XOX54"}


# Technician box detail without code param
@pytest.mark.parametrize("name,total", [("BOX11", 27), ("XOX54", 396)])
def test_tech_detail_no_code(s, boxes, name, total):
    r = s.get(f"{BASE_URL}/api/boxes/{boxes[name]['id']}", params={"role": "technician", "name": "فني"}, timeout=20)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["name"] == name and d["total"] == total
    assert "_id" not in d
    if name == "BOX11":
        assert len(d["materials"]) == 14  # نقه 24F merged into دفعه 24F


# Role gates
def test_history_tech_forbidden(s):
    r = s.get(f"{BASE_URL}/api/history", params={"role": "technician"}, timeout=20)
    assert r.status_code == 403


def test_search_tech_forbidden(s):
    r = s.get(f"{BASE_URL}/api/search", params={"role": "technician", "q": "a"}, timeout=20)
    assert r.status_code == 403


def test_detail_bad_role(s, boxes):
    r = s.get(f"{BASE_URL}/api/boxes/{boxes['BOX11']['id']}", params={"role": "x"}, timeout=20)
    assert r.status_code == 403


# Technician qty inc then dec (restored), history user = فني
def test_tech_qty_roundtrip(s, boxes):
    bid = boxes["BOX11"]["id"]
    d = s.get(f"{BASE_URL}/api/boxes/{bid}", params={"role": "technician"}, timeout=20).json()
    m = next(x for x in d["materials"] if x["qty"] > 0)
    before = m["qty"]
    r1 = s.post(f"{BASE_URL}/api/boxes/{bid}/qty", json={"material": m["name"], "action": "inc", "value": 1, "user": "فني", "role": "technician", "code": "9999"}, timeout=20)
    r2 = s.post(f"{BASE_URL}/api/boxes/{bid}/qty", json={"material": m["name"], "action": "dec", "value": 1, "user": "فني", "role": "technician", "code": "9999"}, timeout=20)
    assert r1.status_code == 200 and r1.json()["qty"] == before + 1
    assert r2.status_code == 200 and r2.json()["qty"] == before
    h = s.get(f"{BASE_URL}/api/history", params={"role": "manager", "box_name": "BOX11", "limit": 2}, timeout=20).json()
    assert all(x["user"] == "فني" and x["role"] == "technician" for x in h[:2])
