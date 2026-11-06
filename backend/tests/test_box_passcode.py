# Box passcode lock: auto codes, qty code gate, verify-code, master code change, auto code on create/rename
import os
import pytest
import requests
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")
BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", os.environ.get("EXPO_BACKEND_URL")).rstrip("/")
API = f"{BASE_URL}/api"

EXPECTED = {
    "BOX4": ("44", 12), "BOX11": ("1111", 27), "BOX12": ("1212", 44), "BOX13": ("1313", 9),
    "BOX14": ("1414", 12), "BOX25": ("2525", 18), "BOX29": ("2929", 360), "BOX30": ("3030", 31),
    "XOX54": ("5454", 396),
}


@pytest.fixture(scope="module")
def s():
    x = requests.Session()
    x.headers.update({"Content-Type": "application/json"})
    return x


@pytest.fixture(scope="module")
def boxes(s):
    r = s.get(f"{API}/boxes", params={"role": "manager"})
    assert r.status_code == 200
    return {b["name"]: b for b in r.json()}


def detail(s, bid):
    r = s.get(f"{API}/boxes/{bid}", params={"role": "technician", "name": "فني"})
    assert r.status_code == 200
    return r.json()


def qty_of(s, bid, mat):
    return next(m["qty"] for m in detail(s, bid)["materials"] if m["name"] == mat)


def qty(s, bid, mat, action, value=1, code=None):
    body = {"material": mat, "action": action, "value": value, "user": "فني", "role": "technician"}
    if code is not None:
        body["code"] = code
    return s.post(f"{API}/boxes/{bid}/qty", json=body)


# --- Codes & totals
def test_codes_and_totals(boxes):
    db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    for name, (code, total) in EXPECTED.items():
        assert name in boxes, name
        assert "code" not in boxes[name], "passcodes must never be sent to the app"
        assert db.boxes.find_one({"name": name})["code"] == code, name
        assert boxes[name]["total"] == total, (name, boxes[name]["total"])


# --- Qty gate
def test_qty_wrong_or_missing_code_blocked(s, boxes):
    bid = boxes["BOX29"]["id"]
    mat = detail(s, bid)["materials"][0]["name"]
    before = qty_of(s, bid, mat)
    for c in [None, "", "29", "1234", "2930"]:
        for act in ["inc", "dec", "set"]:
            r = qty(s, bid, mat, act, 5 if act == "set" else 1, c)
            assert r.status_code == 403, (c, act, r.status_code)
            assert r.json()["detail"] == "الرمز خطأ"
    assert qty_of(s, bid, mat) == before


def test_other_box_code_rejected(s, boxes):
    bid = boxes["BOX29"]["id"]
    mat = detail(s, bid)["materials"][0]["name"]
    assert qty(s, bid, mat, "inc", 1, "1111").status_code == 403


@pytest.mark.parametrize("code", ["2929", "9999"])
def test_qty_valid_code_inc_dec_set(s, boxes, code):
    bid = boxes["BOX29"]["id"]
    mat = detail(s, bid)["materials"][0]["name"]
    before = qty_of(s, bid, mat)
    try:
        r = qty(s, bid, mat, "inc", 1, code)
        assert r.status_code == 200 and r.json()["qty"] == before + 1
        r = qty(s, bid, mat, "dec", 1, code)
        assert r.status_code == 200 and r.json()["qty"] == before
        r = qty(s, bid, mat, "set", before + 3, code)
        assert r.status_code == 200 and r.json()["qty"] == before + 3
        assert qty_of(s, bid, mat) == before + 3
    finally:
        qty(s, bid, mat, "set", before, "2929")
    assert qty_of(s, bid, mat) == before


# --- verify-code
@pytest.mark.parametrize("code,status", [("2929", 200), ("9999", 200), ("29", 403), ("", 403), ("1111", 403)])
def test_verify_code(s, boxes, code, status):
    r = s.post(f"{API}/boxes/{boxes['BOX29']['id']}/verify-code", json={"code": code})
    assert r.status_code == status
    if status == 403:
        assert r.json()["detail"] == "الرمز خطأ"


def test_verify_short_box_code(s, boxes):
    assert s.post(f"{API}/boxes/{boxes['BOX4']['id']}/verify-code", json={"code": "44"}).status_code == 200


# --- Master code change (always restored to 9999)
def test_master_code_change_and_restore(s, boxes):
    url = f"{API}/settings/master-code"
    bid = boxes["BOX29"]["id"]
    vurl = f"{API}/boxes/{bid}/verify-code"
    r = s.put(url, params={"role": "manager"}, json={"current": "0000", "new": "8888"})
    assert r.status_code == 403 and r.json()["detail"] == "الرمز الحالي خطأ"
    assert s.put(url, params={"role": "technician"}, json={"current": "9999", "new": "8888"}).status_code == 403
    for bad in ["12", "abcd", "12a4", "123456789", ""]:
        assert s.put(url, params={"role": "manager"}, json={"current": "9999", "new": bad}).status_code == 400, bad
    try:
        r = s.put(url, params={"role": "manager"}, json={"current": "9999", "new": "8888"})
        assert r.status_code == 200
        db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
        assert db.settings.find_one({"key": "master_code"})["value"] == "8888"
        assert s.post(vurl, json={"code": "8888"}).status_code == 200
        assert s.post(vurl, json={"code": "9999"}).status_code == 403
    finally:
        r = s.put(url, params={"role": "manager"}, json={"current": "8888", "new": "9999"})
    assert r.status_code == 200
    assert s.post(vurl, json={"code": "9999"}).status_code == 200
    assert s.post(vurl, json={"code": "8888"}).status_code == 403


# --- Auto code on create / rename. The test box is removed from the DB afterwards.
def test_create_and_rename_auto_code(s):
    db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    db.boxes.delete_many({"name": {"$in": ["BOX77", "BOX78"]}})
    try:
        r = s.post(f"{API}/boxes", json={"name": "BOX77"})
        assert r.status_code == 200, r.text
        b = r.json()
        assert "code" not in b
        assert db.boxes.find_one({"name": "BOX77"})["code"] == "7777"
        assert b["id"], "POST /boxes must return the new id"
        r = s.patch(f"{API}/boxes/{b['id']}", json={"name": "BOX78"})
        assert r.status_code == 200 and db.boxes.find_one({"name": "BOX78"})["code"] == "7878"
        assert s.post(f"{API}/boxes/{b['id']}/verify-code", json={"code": "7878"}).status_code == 200
        assert s.post(f"{API}/boxes/{b['id']}/verify-code", json={"code": "7777"}).status_code == 403
    finally:
        db.boxes.delete_many({"name": {"$in": ["BOX77", "BOX78"]}})
