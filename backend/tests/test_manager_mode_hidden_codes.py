# Iteration 7: passcodes hidden in API responses + Manager Mode master-code login + qty code gating
import os
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", os.environ.get("EXPO_BACKEND_URL")).rstrip("/")
API = f"{BASE_URL}/api"

EXPECTED_TOTALS = {"BOX4": 12, "BOX11": 27, "BOX12": 44, "BOX13": 9, "BOX14": 12,
                   "BOX25": 18, "BOX29": 360, "BOX30": 31, "XOX54": 396}


@pytest.fixture(scope="module")
def s():
    x = requests.Session()
    x.headers.update({"Content-Type": "application/json"})
    return x


@pytest.fixture(scope="module")
def boxes(s):
    r = s.get(f"{API}/boxes", params={"role": "manager", "name": "المدير"})
    assert r.status_code == 200
    return {b["name"]: b for b in r.json()}


def first_material(s, box_id):
    d = s.get(f"{API}/boxes/{box_id}", params={"role": "manager", "name": "المدير"}).json()
    return d["materials"][0]


# --- Hidden codes ---
class TestNoCodeInResponses:
    def test_list_manager_no_code(self, s):
        r = s.get(f"{API}/boxes", params={"role": "manager", "name": "المدير"})
        assert r.status_code == 200
        for b in r.json():
            assert "code" not in b, b

    def test_list_technician_no_code(self, s):
        r = s.get(f"{API}/boxes", params={"role": "technician", "name": "BOX29"})
        assert r.status_code == 200
        for b in r.json():
            assert "code" not in b

    def test_detail_no_code(self, s, boxes):
        for role in ("manager", "technician"):
            r = s.get(f"{API}/boxes/{boxes['BOX29']['id']}", params={"role": role, "name": "BOX29"})
            assert r.status_code == 200
            assert "code" not in r.json()
            assert "2929" not in r.text


# --- Manager Mode master login ---
class TestMasterLogin:
    def test_master_ok(self, s):
        r = s.post(f"{API}/auth/master", json={"code": "9999"})
        assert r.status_code == 200

    @pytest.mark.parametrize("code", ["1111", "", "2929", "99999"])
    def test_master_wrong(self, s, code):
        r = s.post(f"{API}/auth/master", json={"code": code})
        assert r.status_code == 403
        assert r.json()["detail"] == "الرمز خطأ"


# --- qty gating ---
class TestQtyGating:
    def _qty(self, s, box_id, mat, action, code=None, role="technician", user="BOX29"):
        body = {"material": mat, "action": action, "value": 1, "user": user, "role": role}
        if code is not None:
            body["code"] = code
        return s.post(f"{API}/boxes/{box_id}/qty", json=body)

    def test_no_code_403(self, s, boxes):
        m = first_material(s, boxes["BOX29"]["id"])
        r = self._qty(s, boxes["BOX29"]["id"], m["name"], "inc")
        assert r.status_code == 403

    def test_wrong_code_403(self, s, boxes):
        m = first_material(s, boxes["BOX29"]["id"])
        r = self._qty(s, boxes["BOX29"]["id"], m["name"], "inc", "1234")
        assert r.status_code == 403
        assert first_material(s, boxes["BOX29"]["id"])["qty"] == m["qty"]

    def test_other_box_code_403(self, s, boxes):
        m = first_material(s, boxes["BOX29"]["id"])
        r = self._qty(s, boxes["BOX29"]["id"], m["name"], "inc", "1212")
        assert r.status_code == 403

    def test_box_code_roundtrip(self, s, boxes):
        bid = boxes["BOX29"]["id"]
        m = first_material(s, bid)
        assert self._qty(s, bid, m["name"], "inc", "2929").status_code == 200
        assert first_material(s, bid)["qty"] == m["qty"] + 1
        assert self._qty(s, bid, m["name"], "dec", "2929").status_code == 200
        assert first_material(s, bid)["qty"] == m["qty"]

    def test_master_code_roundtrip_manager(self, s, boxes):
        bid = boxes["XOX54"]["id"]
        m = first_material(s, bid)
        assert self._qty(s, bid, m["name"], "inc", "9999", "manager", "المدير").status_code == 200
        assert first_material(s, bid)["qty"] == m["qty"] + 1
        assert self._qty(s, bid, m["name"], "dec", "9999", "manager", "المدير").status_code == 200
        assert first_material(s, bid)["qty"] == m["qty"]


# --- Data integrity ---
class TestDataIntact:
    def test_totals(self, s):
        r = s.get(f"{API}/boxes", params={"role": "manager", "name": "المدير"})
        totals = {b["name"]: b["total"] for b in r.json()}
        assert totals == EXPECTED_TOTALS
